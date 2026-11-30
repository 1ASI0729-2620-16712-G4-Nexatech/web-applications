<script setup>
import { inject, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useWorkflow } from '../../../shared/application/use-workflow.js';
import WorkflowFeedback from '../../../shared/presentation/components/WorkflowFeedback.vue';
const { prep, iam, group, members, notes, protocol, execution, refresh, showTracking } = inject('expedition-workspace');
const { t } = useI18n(), { busy, error, message, execute } = useWorkflow();
const devices = reactive({}), content = reactive({ note: notes.value.map((n) => n.content).join('\n'), instructions: protocol.value?.instructions ?? '' });
const startConflict = ref('');
const registeringWearable = ref(false);
const wearableCode = ref('');

async function registerWearable() {
    startConflict.value = '';
    const device = await execute(() => prep.registerWearable(wearableCode.value), 'workflow.wearableRegistered');
    if (device) {
        wearableCode.value = '';
        registeringWearable.value = false;
    }
}

async function assign(member) {
    startConflict.value = '';
    await execute(async () => {
        await prep.saveParticipant(group.value, member, { wearableId: devices[member.id] }, members.value);
        await refresh();
    });
}
async function start() {
    startConflict.value = '';
    const session = await execute(async () => {
        try {
            return await execution.start(group.value);
        } catch (cause) {
            const { status, data } = cause.response ?? {};
            if (status === 409 && typeof data === 'string') startConflict.value = data;
            throw cause;
        }
    }, 'workflow.trackingStarted');
    if (session) await showTracking();
}
</script>
<template>
  <div class="vt-stack">
    <WorkflowFeedback :busy="busy" :error="startConflict ? '' : error" :message="message" />
    <p v-if="startConflict" class="vt-notice" role="alert">{{ startConflict }}</p>
    <section class="vt-panel"><div class="vt-page-header"><div><h2>{{ t('workflow.preparation') }}</h2><p>{{ t('workflow.preparationDescription') }}</p></div><RouterLink v-if="group.status === 'scheduled'" :to="`${iam.isAdmin ? '/operations' : '/field-guide'}/groups/${group.id}/manifest`" class="vt-button secondary">{{ t('workflow.manifest') }}</RouterLink></div>
      <div class="vt-table-wrap">
        <table class="vt-table">
          <thead><tr><th>{{ t('auth.name') }}</th><th>{{ t('workflow.wearable') }}</th><th>{{ t('workflow.consent') }}</th><th>{{ t('workflow.activation') }}</th><th>{{ t('workflow.actions') }}</th></tr></thead>
          <tbody>
            <tr v-for="member in members" :key="member.id">
              <td>{{ member.fullName }}</td>
              <td>{{ prep.wearables.find((w) => w.id === prep.forMember(member.id)?.wearableId)?.code ?? '—' }}</td>
              <td>{{ t(prep.forMember(member.id)?.consent ? 'workflow.accepted' : 'workflow.pending') }}</td>
              <td>{{ t(prep.forMember(member.id)?.activated ? 'workflow.ready' : 'workflow.pending') }}</td>
              <td>
                <form v-if="group.status === 'scheduled'" class="vt-actions" @submit.prevent="assign(member)">
                  <select v-model="devices[member.id]" required :aria-label="`${t('workflow.wearable')} — ${member.fullName}`">
                    <option :value="undefined" disabled>{{ t('workflow.select') }}</option>
                    <option v-for="device in prep.wearables.filter((w) => w.status === 'available' || w.id === prep.forMember(member.id)?.wearableId)"
                            :key="device.id" :value="device.id">{{ device.code }}</option>
                  </select>
                  <button class="vt-button secondary" :disabled="busy || !devices[member.id]">{{ t('workflow.assign') }}</button>
                </form>
                <span v-else>—</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="!members.length">{{ t('workflow.empty') }}</p>
      <p v-else-if="group.status === 'scheduled' && !prep.wearables.some((device) => device.status === 'available')" class="vt-muted">
        {{ t('workflow.noAvailableWearables') }}
      </p>
      <div v-if="iam.isAdmin && group.status === 'scheduled'">
        <button type="button" class="vt-button secondary" :disabled="busy" :aria-expanded="registeringWearable"
                @click="registeringWearable = !registeringWearable">{{ t('workflow.registerWearable') }}</button>
        <form v-if="registeringWearable" class="vt-actions" @submit.prevent="registerWearable">
          <label>{{ t('workflow.wearableCode') }}<input v-model="wearableCode" required maxlength="40"></label>
          <button class="vt-button" :disabled="busy || !wearableCode.trim()">{{ t('workflow.save') }}</button>
        </form>
      </div>
      <button v-if="execution.isGuide(group) && group.status === 'scheduled' && !execution.canCapture(group)" class="vt-button" :disabled="busy" @click="start">{{ t('workflow.start') }}</button>
    </section>
    <section class="vt-panel"><h2>{{ t('workflow.routeContent') }}</h2>
      <form v-if="iam.isAdmin" class="vt-form" @submit.prevent="execute(async () => { await prep.saveRouteContent(group.routeId, content.note, content.instructions); await refresh(); })"><label>{{ t('workflow.notes') }}<textarea v-model="content.note" required rows="4" maxlength="5000" /></label><label>{{ t('workflow.protocol') }}<textarea v-model="content.instructions" required rows="4" maxlength="5000" /></label><button class="vt-button" :disabled="busy">{{ t('workflow.save') }}</button></form>
      <template v-else><h3>{{ t('workflow.notes') }}</h3><p v-for="note in notes" :key="note.id" class="vt-preserve">{{ note.content }}</p><h3>{{ t('workflow.protocol') }}</h3><p class="vt-preserve">{{ protocol?.instructions ?? t('workflow.empty') }}</p></template>
    </section>
  </div>
</template>
