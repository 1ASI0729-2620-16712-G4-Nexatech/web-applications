import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { createPinia } from 'pinia';
import { createServer as createViteServer } from 'vite';

function memoryStorage() {
    const values = new Map();
    return {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, String(value)),
        removeItem: (key) => values.delete(key),
    };
}

test('closure sends one real command and replays the persisted summary, with separate tourist access', async (t) => {
    globalThis.localStorage = memoryStorage();
    globalThis.sessionStorage = memoryStorage();
    globalThis.document = { documentElement: {} };
    const requests = [];
    const summaryResource = {
        id: 80, expeditionGroupId: 101, startedAt: '2026-11-28T13:00:00Z', closedAt: '2026-11-28T15:00:00Z',
        totalParticipants: 2, checkpointsReached: 2, totalRouteCheckpoints: 3, confirmedCheckpointIds: [19, 20],
        alertsRaised: 1, incidentsReported: 1, openIncidentsAtClosure: 1, pendingLocalRecordCount: 2,
        notes: 'Recorded by the guide',
    };
    let stored = false;
    const server = createServer(async (request, response) => {
        const reply = (status, payload) => {
            response.writeHead(status, { 'Content-Type': 'application/json' });
            response.end(JSON.stringify(payload));
        };
        requests.push([request.method, request.url]);
        if (request.method === 'POST' && request.url === '/api/v1/tour-summaries') {
            let body = '';
            for await (const chunk of request) body += chunk;
            const resource = JSON.parse(body);
            if (resource.expeditionGroupId !== 101 || 'totalParticipants' in resource)
                return reply(400, {});
            if (!resource.acknowledgeIncomplete)
                return reply(409, { code: 'TourClosure.PendingLocalRecords' });
            if (resource.returns.length !== 1 || resource.returns[0].condition !== 'maintenance')
                return reply(400, { code: 'TourClosure.InvalidReturns' });
            if (!stored) {
                stored = true;
                return reply(502, {});
            }
            return reply(200, summaryResource);
        }
        if (request.method === 'GET' && request.url === '/api/v1/tour-summaries/group/101'
            && request.headers.authorization === 'Bearer tourist-test') {
            const { notes: _private, ...publicSummary } = summaryResource;
            return reply(200, publicSummary);
        }
        return reply(404, {});
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const originalApi = process.env.VITE_VITALTREK_API_URL;
    process.env.VITE_VITALTREK_API_URL = `http://127.0.0.1:${server.address().port}/api/v1`;
    let vite;
    t.after(async () => {
        try { await vite?.close(); }
        finally {
            await new Promise((resolve) => server.close(resolve));
            if (originalApi === undefined) delete process.env.VITE_VITALTREK_API_URL;
            else process.env.VITE_VITALTREK_API_URL = originalApi;
        }
    });
    vite = await createViteServer({ configFile: false, appType: 'custom', logLevel: 'error',
        server: { middlewareMode: true, watch: null, ws: false } });
    const [closureModule, iamModule, session, { Roles }] = await Promise.all([
        vite.ssrLoadModule('/src/tour-closure/application/tour-closure.store.js'),
        vite.ssrLoadModule('/src/iam/application/iam.store.js'),
        vite.ssrLoadModule('/src/iam/infrastructure/iam-session.js'),
        vite.ssrLoadModule('/src/iam/domain/user.entity.js'),
    ]);
    const group = { id: 101, agencyId: 4, fieldGuideId: 7, status: 'active' };
    const guide = { id: 5, agencyId: 4, role: Roles.GUIDE, fieldGuideId: 7 };
    session.saveSession({ user: guide, token: 'guide-test', expiresAt: Date.now() + 60_000 });
    const pinia = createPinia();
    const closure = closureModule.default(pinia);
    const command = { returns: [{ wearableId: 10, condition: 'maintenance' }], notes: 'Reviewed pending readings',
        pendingLocalRecordCount: 2, acknowledgeOpenIncidents: true, acknowledgeIncomplete: false };

    await assert.rejects(closure.finish(group, command), { code: 'workflow.errors.pendingSync' });
    command.acknowledgeIncomplete = true;
    await assert.rejects(closure.finish(group, command));
    assert.equal(closure.summaries.length, 0);
    const confirmed = await closure.finish(group, command);
    assert.equal(confirmed.id, 80);
    assert.equal(confirmed.durationMinutes, 120);
    assert.equal(confirmed.pendingRecordCount, 2);
    assert.deepEqual(confirmed.confirmedCheckpointIds, [19, 20]);

    const tourist = { id: 6, agencyId: 4, role: Roles.TOURIST, identityDocument: 'DOC-6' };
    const touristSession = { user: tourist, token: 'tourist-test', expiresAt: Date.now() + 60_000 };
    session.saveSession(touristSession);
    iamModule.default(pinia).session = touristSession;
    assert.equal(closure.summaries.length, 0);
    await assert.rejects(closure.load(group, []), { code: 'workflow.errors.forbidden' });
    const publicSummary = await closure.load(group, [{ expeditionGroupId: 101, identityDocument: 'DOC-6' }]);
    assert.equal(publicSummary.id, confirmed.id);
    assert.equal(publicSummary.notes, null);
    assert.deepEqual(requests, [
        ['POST', '/api/v1/tour-summaries'], ['POST', '/api/v1/tour-summaries'], ['POST', '/api/v1/tour-summaries'],
        ['GET', '/api/v1/tour-summaries/group/101'],
    ]);
});
