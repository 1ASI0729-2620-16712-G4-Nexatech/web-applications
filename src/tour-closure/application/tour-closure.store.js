import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { TourClosureApi } from '../infrastructure/tour-closure-api.js';
import { TourSummaryAssembler } from '../infrastructure/tour-summary.assembler.js';
import { createActionState } from '../../shared/application/action-state.js';
import { ApplicationError, requireCondition } from '../../shared/domain/application-error.js';
import useIamStore from '../../iam/application/iam.store.js';
import { Roles, canAccessGroup } from '../../iam/domain/user.entity.js';

const api = new TourClosureApi();
const closeErrors = {
    'TourClosure.CurrentSessionRequired': 'workflow.errors.closureSession',
    'TourClosure.GroupNotActive': 'workflow.errors.notActive',
    'TourClosure.OpenAlerts': 'workflow.errors.closureAlerts',
    'TourClosure.OpenIncidents': 'workflow.errors.openIncidents',
    'TourClosure.PendingLocalRecords': 'workflow.errors.pendingSync',
    'TourClosure.ReasonRequired': 'workflow.errors.closureReason',
    'TourClosure.InvalidReturns': 'workflow.errors.returns',
    'TourClosure.ConcurrentChange': 'workflow.errors.closureConflict',
};

export default defineStore('tourClosure', () => {
    const iam = useIamStore();
    const currentOwner = computed(() => iam.user ? `${iam.user.agencyId}:${iam.user.id}:${iam.user.role}` : null);
    const owner = ref(null);
    const entries = ref([]);
    const summaries = computed(() => currentOwner.value === owner.value ? entries.value : []);
    const state = createActionState();

    function replace(groupId, summary, actor) {
        if (!actor || currentOwner.value !== actor) return null;
        const previous = summaries.value.filter((item) => item.expeditionGroupId !== groupId);
        owner.value = actor;
        entries.value = summary ? [...previous, summary] : previous;
        return summary;
    }

    function assemble(response, groupId) {
        const summary = TourSummaryAssembler.toEntityFromResource(response.data);
        requireCondition(summary?.expeditionGroupId === groupId, 'workflow.errors.requestFailed');
        return summary;
    }

    async function load(group, members = []) {
        requireCondition(canAccessGroup(iam.user, group, members), 'workflow.errors.forbidden');
        const actor = currentOwner.value;
        try {
            const response = await api.getByGroup(group.id);
            return replace(group.id, assemble(response, group.id), actor);
        } catch (error) {
            if (error?.response?.status === 404) return replace(group.id, null, actor);
            throw error;
        }
    }

    function restore(snapshots) {
        const actor = currentOwner.value;
        for (const snapshot of snapshots ?? []) {
            if (Number.isInteger(snapshot.checkpointsReached)) replace(snapshot.expeditionGroupId, snapshot, actor);
        }
    }

    async function finish(group, details) {
        return state.run(async () => {
            requireCondition([Roles.ADMIN, Roles.GUIDE].includes(iam.user?.role) && canAccessGroup(iam.user, group),
                'workflow.errors.forbidden');
            const actor = currentOwner.value;
            let response;
            try {
                response = await api.close({ ...details, expeditionGroupId: group.id });
            } catch (error) {
                const code = closeErrors[error?.response?.data?.code];
                if (code) throw new ApplicationError(code);
                throw error;
            }
            return replace(group.id, assemble(response, group.id), actor);
        });
    }

    return { summaries, load, restore, finish, pending: state.pending, error: state.error };
});
