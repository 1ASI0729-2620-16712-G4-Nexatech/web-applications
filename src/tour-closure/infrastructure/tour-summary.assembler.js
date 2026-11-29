import { TourSummary } from '../domain/model/tour-summary.entity.js';

export class TourSummaryAssembler {
    static toEntityFromResource(resource) {
        if (!Number.isInteger(resource?.id) || !Number.isInteger(resource.expeditionGroupId)
            || !Number.isInteger(resource.checkpointsReached)) return null;
        const startedAt = Date.parse(resource.startedAt);
        const finishedAt = Date.parse(resource.closedAt);
        return new TourSummary({
            id: resource.id,
            expeditionGroupId: resource.expeditionGroupId,
            startedAt: resource.startedAt,
            finishedAt: resource.closedAt,
            durationMinutes: Number.isFinite(startedAt) && Number.isFinite(finishedAt)
                ? Math.max(0, Math.round((finishedAt - startedAt) / 60000)) : null,
            totalParticipants: resource.totalParticipants,
            checkpointsReached: resource.checkpointsReached,
            totalCheckpoints: resource.totalRouteCheckpoints ?? null,
            confirmedCheckpointIds: resource.confirmedCheckpointIds ?? [],
            alertCount: resource.alertsRaised,
            incidentCount: resource.incidentsReported,
            openIncidentCount: resource.openIncidentsAtClosure ?? 0,
            acknowledgedAlertCount: resource.acknowledgedAlertsAtClosure ?? 0,
            pendingRecordCount: resource.pendingLocalRecordCount ?? 0,
            notes: resource.notes ?? null,
        });
    }
}
