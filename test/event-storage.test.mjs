import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';
import test from 'node:test';
import pg from 'pg';

// Explicit opt-in. Exercise real API processes in a disposable database schema.
test('events persist across restarts and concurrent retries commit one roster', {
  skip: !process.env.THIRDPASS_TEST_DATABASE_URL, timeout: 30000
}, async t => {
  const schema = 'thirdpass_test_' + randomUUID().replaceAll('-', '');
  const url = new URL(process.env.THIRDPASS_TEST_DATABASE_URL);
  const db = new pg.Client({connectionString: url.href});
  await db.connect();
  let child;
  async function stop() {
    if (child && child.exitCode === null && child.signalCode === null) {
      const ended = once(child, 'exit');
      child.kill();
      await ended;
    }
  }
  t.after(async () => {
    await stop();
    try { await db.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE'); }
    finally { await db.end(); }
  });
  await db.query('CREATE SCHEMA ' + schema);
  url.searchParams.set('options','-c search_path=' + schema);
  async function start() {
    child = spawn(process.execPath, ['server.mjs'], {env:{...process.env,DATABASE_URL:url.href,PORT:'0'},stdio:['ignore','pipe','inherit']});
    const output = createInterface({input:child.stdout});
    for await (const line of output) {
      const match = /http:\/\/127\.0\.0\.1:\d+/.exec(line);
      if (match) return match[0] + '/api/events';
    }
    throw new Error('Test server did not start.');
  }
  let api = await start();
  const input = {id:randomUUID(),name:'Persistence check',date:'2027-01-17',start:'13:00',end:'16:00',minutes:5,reviews:3,
    roster:[{type:'team',name:'Team One'},{type:'judge',name:'Judge One',from:'14:00',until:'15:00'}]};
  const post = data => fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const attempts = await Promise.all([post(input),post(input)]);
  assert.deepEqual(attempts.map(r=>r.status).sort(),[200,201]);
  assert.equal((await post({...input,name:'Changed'})).status,409);
  const invalid = {...input,id:randomUUID(),roster:[...input.roster,{type:'judge',name:'Judge Two',until:'12:00'}]};
  assert.equal((await post(invalid)).status,400);
  const scheduleUrl = () => api + '/' + input.id + '/schedule';
  assert.deepEqual(await (await fetch(scheduleUrl())).json(), {schedule:null});
  const generation = await Promise.all([fetch(scheduleUrl(),{method:'POST'}),fetch(scheduleUrl(),{method:'POST'})]);
  assert.deepEqual(generation.map(response=>response.status).sort(), [200,201]);
  const [{ schedule }, retry] = await Promise.all(generation.map(response=>response.json()));
  assert.deepEqual(schedule,retry.schedule);
  assert.equal(schedule.visits.length,1);
  assert.equal(schedule.requested,3);
  assert.deepEqual(schedule.shortfalls,[{team:'Team One',assigned:1,missing:2}]);
  assert.equal(schedule.visits[0].start,'14:00');
  await stop();
  api = await start();
  assert.deepEqual(await (await fetch(api+'/'+input.id)).json(), input);
  assert.equal((await fetch(api+'/'+invalid.id)).status,404);
  assert.deepEqual((await (await fetch(scheduleUrl())).json()).schedule,schedule);
  assert.equal((await fetch(api+'/'+invalid.id+'/schedule',{method:'POST'})).status,404);
  const list = await (await fetch(api)).json();
  assert.equal(list.length,1);
  assert.deepEqual([list[0].teams,list[0].judges],[1,1]);
});
