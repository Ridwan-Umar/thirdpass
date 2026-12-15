import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import pg from 'pg';
import { benchmarkEvent } from '../examples/benchmark.mjs';
import { startTestServer } from './isolated-server.mjs';
import { asOrganizer, register } from './fixture-account.mjs';

if (existsSync('.env')) process.loadEnvFile('.env');
const connection = process.env.THIRDPASS_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!connection) throw new Error('Start PostgreSQL before running the portal benchmark.');
const url = new URL(connection);
if (!process.env.THIRDPASS_TEST_DATABASE_URL && !['127.0.0.1','localhost','[::1]'].includes(url.hostname)) {
  throw new Error('Supply a dedicated THIRDPASS_TEST_DATABASE_URL for a remote benchmark.');
}
const schema = 'thirdpass_bench_' + randomUUID().replaceAll('-','');
const db = new pg.Client({connectionString:url.href,connectionTimeoutMillis:5000});
await db.connect();
try {
  await db.query('CREATE SCHEMA ' + schema);
  url.searchParams.set('options','-c search_path=' + schema);
  let server;
  try {
    server = await startTestServer(url.href,resolve(process.argv[2] || '.'));
    const event = {...benchmarkEvent(180,24,24),id:randomUUID(),date:'2027-01-17'};
    const api = server.organizer+'/api/events';
    const path = api+'/'+event.id;
    const organizer = asOrganizer((await register(server.organizer)).cookie);
    const created = await organizer(api,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(event)});
    assert.equal(created.status,201);
    const generated = await (await organizer(path+'/schedule',{method:'POST'})).json();
    assert.equal(generated.schedule.visits.length,540);
    const {links} = await (await organizer(path+'/links')).json();
    assert.equal(links.length,204);
    const times = [];
    async function read(link) {
      const begin = performance.now();
      const response = await fetch(server.portalOrigin+'/api/events/portal',{
        headers:{Authorization:'Bearer '+link.token},signal:AbortSignal.timeout(10000)
      });
      const view = await response.json();
      times.push(performance.now()-begin);
      assert.equal(view.name,link.name);
      assert.equal(view.role,link.role);
      if (link.role === 'team') assert.equal(view.visits.length,3);
      assert.ok(view.visits.every(v=>v[link.role]===link.name));
    }
    async function sweep() {
      for (let i=0;i<links.length;i+=12) await Promise.all(links.slice(i,i+12).map(read));
    }
    await sweep();
    times.length = 0;
    for (let i=0;i<5;i++) await sweep();
    times.sort((a,b)=>a-b);
    const percentile = q => times[Math.ceil(q*times.length)-1].toFixed(2);
    console.log({reads:times.length,batch:12,medianMs:percentile(.5),p95Ms:percentile(.95)});
  } finally {
    try { await server?.stop(); }
    finally { await db.query('DROP SCHEMA '+schema+' CASCADE'); }
  }
} finally { await db.end(); }
