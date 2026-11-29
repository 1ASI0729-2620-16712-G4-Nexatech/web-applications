<script setup>
import { computed, inject, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { Roles } from '../../../iam/domain/user.entity.js';
import { useWorkflow } from '../../../shared/application/use-workflow.js';
import WorkflowFeedback from '../../../shared/presentation/components/WorkflowFeedback.vue';
import TourSummary from './TourSummary.vue';

const { group, routeEntity, prep, closure, incidents, execution, checkpoints, iam, trackingSession, offline, refresh }
    = inject('expedition-workspace');
const { t } = useI18n();
const { busy, error, message, execute } = useWorkflow();
const returns = reactive({});
const confirmations = reactive({ incidents: false, incomplete: false });
const notes = ref('');
const assigned = computed(() => prep.preparations.filter((preparation) => preparation.expeditionGroupId === group.value.id
    && preparation.wearableId && !preparation.returnedAt));
const openIncidents = computed(() => incidents.incidents.filter((incident) => incident.expeditionGroupId === group.value.id
    && incident.isOpen).length);
const pendingCount = computed(() => execution.pendingRecords(group.value).length
    + incidents.outbox().filter((record) => record.expeditionGroupId === group.value.id).length);
const confirmIncidents = computed(() => openIncidents.value > 0 || error.value === 'workflow.errors.openIncidents');
const summary = computed(() => closure.summaries.find((item) => item.expeditionGroupId === group.value.id));
const canFinish = computed(() => group.value.status === 'active'
    && [Roles.ADMIN, Roles.GUIDE].includes(iam.user?.role));

async function finish() {
    await execute(async () => {
        await closure.finish(group.value, {
            trackingSessionId: trackingSession.value?.sessionId ?? null,
            returns: assigned.value.map((preparation) => ({
                wearableId: preparation.wearableId,
                condition: returns[preparation.wearableId],
            })),
            notes: notes.value.trim(),
            pendingLocalRecordCount: pendingCount.value,
            acknowledgeOpenIncidents: confirmations.incidents,
            acknowledgeIncomplete: confirmations.incomplete,
        });
        await refresh();
    });
}
</script>

<template>
  <div class="vt-stack">
    <WorkflowFeedback :busy="busy" :error="error" :message="message" />
    <TourSummary v-if="summary" :summary="summary" :group="group" :route="routeEntity" :checkpoints="checkpoints" />
    <section v-else class="vt-panel">
      <h2>{{ t('workflow.closure') }}</h2>
      <p>{{ t('workflow.closureDescription') }}</p>
      <p>{{ t('workflow.openIncidentCount', { count: openIncidents }) }}</p>
      <p>{{ t('workflow.queuedCount', { count: pendingCount }) }}</p>

      <form v-if="canFinish" class="vt-form" @submit.prevent="finish">
        <label v-for="preparation in assigned" :key="preparation.id">
          {{ prep.wearables.find((wearable) => wearable.id === preparation.wearableId)?.code ?? preparation.wearableId }}
          <select v-model="returns[preparation.wearableId]" required>
            <option :value="undefined" disabled>{{ t('workflow.select') }}</option>
            <option v-for="condition in ['good', 'maintenance', 'lost']" :key="condition" :value="condition">
              {{ t(`workflow.${condition}`) }}
            </option>
          </select>
        </label>
        <label v-if="confirmIncidents || confirmations.incidents" class="vt-check">
          <input v-model="confirmations.incidents" type="checkbox" :required="confirmIncidents">
          {{ t('workflow.confirmOpenIncidents') }}
        </label>
        <label v-if="pendingCount || confirmations.incomplete" class="vt-check">
          <input v-model="confirmations.incomplete" type="checkbox" :required="pendingCount > 0">
          {{ t('workflow.confirmIncomplete') }}
        </label>
        <label>
          {{ t('workflow.closureReason') }}
          <textarea v-model="notes" maxlength="1000" rows="3" :required="confirmIncidents || pendingCount > 0" />
        </label>
        <button class="vt-button" :disabled="busy || offline">{{ t('workflow.finish') }}</button>
      </form>
      <p v-else>{{ t('workflow.summaryAfterFinish') }}</p>
    </section>
  </div>
</template>
