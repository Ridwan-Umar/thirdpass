import test from 'node:test';
import assert from 'node:assert/strict';
import { serverConfig } from '../src/config.mjs';
import { startTestServer } from '../scripts/isolated-server.mjs';

test('a separate portal needs its own port and an explicit origin off loopback', () => {
  assert.deepEqual(serverConfig({}),{organizerPort:4317});
  assert.throws(() => serverConfig({PORTAL_ORIGIN:'https://example.test'}));
  assert.throws(() => serverConfig({PORTAL_HOST:'0.0.0.0'}));
  assert.throws(() => serverConfig({PORTAL_HOST:'127.0.0.1',PORTAL_PORT:'4317'}));
  assert.throws(() => serverConfig({PORT:'70000'}));
  for (const origin of ['file:///tmp','https://example.test/path','https://a:b@example.test']) {
    assert.throws(() => serverConfig({PORTAL_HOST:'0.0.0.0',PORTAL_ORIGIN:origin}));
  }
  assert.equal(serverConfig({PORTAL_HOST:'0.0.0.0',PORTAL_ORIGIN:'https://example.test/'}).portal.origin,
    'https://example.test');
});

test('a running server without a database reports unavailable and keeps organizer routes off the phone port', async t => {
  const server = await startTestServer('');
  t.after(() => server.stop());
  for (const base of [server.organizer,server.portalOrigin]) {
    assert.equal((await fetch(base+'/healthz')).status,200);
    const response = await fetch(base+'/readyz');
    assert.equal(response.status,503);
    assert.deepEqual(await response.json(),{status:'unavailable'});
  }
  assert.equal((await fetch(server.organizer+'/api/events')).status,503);
  assert.equal((await fetch(server.portalOrigin+'/api/events')).status,404);
  assert.equal((await fetch(server.portalOrigin+'/api/rehearsal')).status,404);
  assert.equal((await fetch(server.portalOrigin+'/api/demo')).status,404);
  const {schedule,repaired,changes} = await (await fetch(server.organizer+'/api/demo')).json();
  assert.equal(changes.length,4);
  assert.equal(repaired.visits.length,24);
  assert.deepEqual(repaired.visits.filter(v=>v.completedAt),schedule.visits.filter(v=>v.completedAt));
  assert.ok(repaired.visits.every(v=>v.completedAt || v.judge!=='Asha'));
  assert.equal(new Set(repaired.visits.map(v=>[v.team,v.judge].join('/'))).size,24);
  assert.equal((await fetch(server.portalOrigin+'/api/events/portal')).status,503);
  const landing = await fetch(server.portalOrigin+'/',{redirect:'manual'});
  assert.equal(landing.status,302);
  assert.equal(landing.headers.get('location'),'/portal-app');
  assert.equal((await fetch(server.portalOrigin+'/portal-app')).status,200);
});
