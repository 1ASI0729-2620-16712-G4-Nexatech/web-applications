<script setup>
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps({
    summary: { type: Object, required: true },
    group: { type: Object, default: null },
    route: { type: Object, default: null },
    checkpoints: { type: Array, default: () => [] },
});
const { t, locale } = useI18n();
const reached = computed(() => (props.summary.confirmedCheckpointIds ?? []).map((id) => ({
    id,
    location: props.checkpoints.find((checkpoint) => checkpoint.id === id)?.location ?? String(id),
})));
function dateTime(value) {
    return value ? new Date(value).toLocaleString(locale.value) : '—';
}
</script>

<template>
  <section class="vt-panel">
    <p class="vt-eyebrow">{{ t('workflow.summary') }}</p>
    <h2>{{ group?.name ?? t('workflow.summary') }}</h2>
    <p v-if="route?.name">{{ route.name }}</p>
    <div class="vt-stats">
      <div><strong>{{ summary.durationMinutes ?? '—' }}</strong><span>{{ t('workflow.minutes') }}</span></div>
      <div v-if="route?.distanceKm != null"><strong>{{ route.distanceKm }} km</strong><span>{{ t('workflow.plannedDistance') }}</span></div>
      <div><strong>{{ summary.totalParticipants }}</strong><span>{{ t('workflow.closureParticipants') }}</span></div>
      <div>
        <strong>{{ summary.checkpointsReached }}{{ summary.totalCheckpoints != null ? `/${summary.totalCheckpoints}` : '' }}</strong>
        <span>{{ t('workflow.checkpoints') }}</span>
      </div>
      <div><strong>{{ summary.alertCount }}</strong><span>{{ t('workflow.alerts') }}</span></div>
      <div><strong>{{ summary.incidentCount }}</strong><span>{{ t('workflow.incidents') }}</span></div>
    </div>
    <p>{{ dateTime(summary.startedAt) }} → {{ dateTime(summary.finishedAt) }}</p>
    <p v-if="summary.pendingRecordCount" class="vt-notice">{{ t('workflow.incompleteSummary', { count: summary.pendingRecordCount }) }}</p>
    <p v-if="summary.openIncidentCount" class="vt-notice">{{ t('workflow.openIncidentCount', { count: summary.openIncidentCount }) }}</p>
    <p v-if="summary.acknowledgedAlertCount" class="vt-notice">{{ t('workflow.closureAcknowledgedAlerts', { count: summary.acknowledgedAlertCount }) }}</p>
    <p v-if="summary.notes" class="vt-preserve">{{ summary.notes }}</p>
    <ol v-if="reached.length"><li v-for="checkpoint in reached" :key="checkpoint.id">{{ checkpoint.location }}</li></ol>
  </section>
</template>
