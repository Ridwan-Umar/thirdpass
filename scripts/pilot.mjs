import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import pg from 'pg';
import WebSocket from 'ws';
import { benchmarkEvent } from '../examples/benchmark.mjs';
import { startTestServer } from './isolated-server.mjs';
import { register } from './fixture-account.mjs';

if (existsSync('.env')) process.loadEnvFile('.env');
const connection = process.env.THIRDPASS_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!connection) throw new Error('Start local PostgreSQL or configure THIRDPASS_TEST_DATABASE_URL before running the pilot.');
const url = new URL(connection);
if (!process.env.THIRDPASS_TEST_DATABASE_URL && !['127.0.0.1','localhost','[::1]'].includes(url.hostname)) {
  throw new Error('For a remote rehearsal, supply a dedicated THIRDPASS_TEST_DATABASE_URL.');
}
const schema = 'thirdpass_pilot_' + randomUUID().replaceAll('-','');
const db = new pg.Client({connectionString:url.href,connectionTimeoutMillis:5000});
const root = resolve(process.argv[2] || '.');
const sockets = new Set();
let server, cookie;
const event = {...benchmarkEvent(8,4,7),id:randomUUID(),date:'2027-01-17'};
const path = '/api/events/' + event.id;

async function request(base, route, {method='GET', body, token, status=200} = {}) {
  const headers = {};
  if (cookie && base===server.organizer) headers.cookie = cookie;
  if (body) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  const response = await fetch(base + route,{
    method, headers, body:JSON.stringify(body), signal:AbortSignal.timeout(15000)
  });
  assert.equal(response.status,status,method + ' ' + route + ' returned ' + response.status);
  return response;
}
const organizer = async (suffix,opts) => (await request(server.organizer,path+suffix,opts)).json();
const portal = (token,suffix='',opts={}) => request(server.portalOrigin,'/api/events/portal'+suffix,{...opts,token});
const schedule = async () => (await organizer('/schedule')).schedule;

async function refresh(socket) {
  const [message] = await once(socket,'message',{signal:AbortSignal.timeout(5000)});
  assert.equal(message.toString(),'refresh');
}

async function subscribe({name,role,token}) {
  const response = await portal(token);
  const view = await response.json();
  assert.equal(view.name,name);
  assert.equal(view.role,role);
  const socket = new WebSocket(server.portalOrigin.replace('http:','ws:') + '/live');
  sockets.add(socket);
  socket.on('error',() => socket.terminate());
  await once(socket,'open',{signal:AbortSignal.timeout(5000)});
  const subscribed = refresh(socket);
  socket.send(response.headers.get('x-live-topic'));
  await subscribed;
}

async function start() {
  server = await startTestServer(url.href,root);
  for (const base of [server.organizer,server.portalOrigin]) {
    await request(base,'/readyz');
    const page = await request(base,'/');
    assert.equal(new URL(page.url).pathname,base === server.organizer ? '/' : '/portal-app');
    assert.match(await page.text(),/src="\/assets\/main\.js"/);
    await request(base,'/portal-app');
    await request(base,'/portal-worker.js');
    await request(base,'/portal.webmanifest');
    for (const asset of ['/assets/main.js','/assets/main.css']) {
      assert.ok((await (await request(base,asset)).text()).length > 0);
    }
  }
}

async function rehearse() {
  await start();
  ({cookie} = await register(server.organizer));
  const demo = await (await request(server.organizer,'/api/demo')).json();
  assert.equal(demo.repaired.visits.length,24);
  assert.equal(demo.changes.length,4);
  assert.equal(demo.repaired.shortfalls.length,0);
  await request(server.organizer,'/api/events',{method:'POST',status:201,body:event});
  const initial = (await organizer('/schedule',{method:'POST',status:201})).schedule;
  assert.equal(initial.visits.length,24);
  const {links,origin} = await organizer('/links');
  assert.equal(origin,server.portalOrigin);
  assert.equal(links.length,12);
  await request(origin,path+'/links',{status:404});
  await request(origin,path+'/schedule',{status:404});
  await request(origin,'/api/events/portal',{status:401});
  await Promise.all(links.map(subscribe));
  const key = name => links.find(link=>link.name===name).token;
  const action = (v,verb) => portal(key(v.judge),'/visits/'+v.id+'/'+verb,{method:'POST'});
  const first = initial.visits[0];
  await portal(key(first.team),'/visits/'+first.id+'/complete',{method:'POST',status:403});
  await Promise.all([...Array.from(sockets,refresh),action(first,'delay')]);
  const delayed = await (await portal(key(first.team))).json();
  assert.ok(delayed.visits.find(v=>v.id===first.id).delayedAt);

  // Preserve the order of time slots while judges act concurrently within each slot.
  async function finish(visits) {
    for (const start of new Set(visits.map(v=>v.start))) {
      const group = visits.filter(v=>v.start===start);
      await Promise.all(group.map(v=>action(v,'start')));
      await Promise.all(group.map(v=>action(v,'complete')));
    }
  }
  const departure = '14:15';
  const early = initial.visits.filter(v=>v.start<departure);
  await finish(early);
  const plan = await organizer('/recovery',{method:'POST',body:{absent:'Judge 1',departure}});
  assert.equal(plan.protectedCount,early.length);
  assert.equal(plan.scheduled,24);
  assert.equal(plan.changes.length,4);
  assert.ok(plan.changes.every(change => change.before && change.after));
  await organizer('/recovery/'+plan.id+'/publish',{method:'POST'});
  const repaired = await schedule();
  for (const v of early) assert.ok(repaired.visits.find(row=>row.id===v.id)?.completedAt);
  const remaining = repaired.visits.filter(v=>!v.completedAt);
  assert.ok(remaining.every(v=>v.judge!=='Judge 1'));
  for (const link of links) {
    const view = await (await portal(link.token)).json();
    const expected = repaired.visits.filter(v=>v[link.role]===link.name);
    assert.deepEqual(view.visits.map(v=>v.id),expected.map(v=>v.id));
  }
  await finish(remaining);
  const complete = await schedule();
  assert.equal(complete.visits.length,24);
  assert.ok(complete.visits.every(v=>v.completedAt));
  for (const socket of sockets) socket.terminate();
  await server.stop();
  server = null;
  await start();
  assert.deepEqual(await schedule(),complete);
  const teams = links.filter(link=>link.role==='team');
  for (const team of teams) {
    const view = await (await portal(team.token)).json();
    assert.equal(new Set(view.visits.filter(v=>v.completedAt).map(v=>v.judge)).size,3);
  }
  return {
    mode:'Automated local pilot', teams:teams.length, judges:links.length-teams.length,
    liveClientsNotified:sockets.size, protectedVisits:early.length,
    movedVisits:plan.changes.length, completedVisits:complete.visits.length,
    missingReviews:complete.shortfalls.reduce((n,row)=>n+row.missing,0), restartVerified:true
  };
}

await db.connect();
let report;
try {
  await db.query('CREATE SCHEMA ' + schema);
  url.searchParams.set('options','-c search_path=' + schema);
  try {
    report = await rehearse();
  } finally {
    for (const socket of sockets) socket.terminate();
    try { await server?.stop(); }
    finally { await db.query('DROP SCHEMA ' + schema + ' CASCADE'); }
  }
} finally { await db.end(); }
mkdirSync('.local',{recursive:true});
writeFileSync('.local/pilot.json',JSON.stringify(report,null,2)+'\n');
console.log(report);
