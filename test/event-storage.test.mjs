import { register, asOrganizer } from '../scripts/fixture-account.mjs';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { startTestServer } from '../scripts/isolated-server.mjs';
import test from 'node:test';
import pg from 'pg';
import WebSocket from 'ws';
import { fixture } from '../examples/benchmark.mjs';

// Explicit opt-in. Exercise real API processes in a disposable database schema.
test('events persist across restarts and concurrent retries commit one roster', {
  skip: !process.env.THIRDPASS_TEST_DATABASE_URL, timeout: 30000
}, async t => {
  const schema = 'thirdpass_test_' + randomUUID().replaceAll('-', '');
  const url = new URL(process.env.THIRDPASS_TEST_DATABASE_URL);
  const db = new pg.Client({connectionString: url.href});
  await db.connect();
  let server;
  async function stop() {
    await server?.stop();
    server = null;
  }
  t.after(async () => {
    await stop();
    try { await db.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE'); }
    finally { await db.end(); }
  });
  await db.query('CREATE SCHEMA ' + schema);
  url.searchParams.set('options','-c search_path=' + schema);
  async function start() {
    server = await startTestServer(url.href);
    return server.organizer + '/api/events';
  }
  let api = await start();
  const account = await register(server.organizer);
  const fetch = asOrganizer(account.cookie);
  const auth = (action,body) => globalThis.fetch(api+'/auth/'+action,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
  });
  await t.test('organizer sessions rotate, expire, and can be revoked',async ()=>{
    assert.equal((await globalThis.fetch(api)).status,401);
    assert.equal((await fetch(api,{headers:{Origin:'https://other.example'}})).status,403);
    assert.equal((await auth('register',{name:'Second',email:account.email.toUpperCase(),password:account.password})).status,409);
    assert.equal((await auth('register',{name:'Bad',email:'bad',password:'short'})).status,400);
    assert.equal((await auth('login',{email:account.email,password:randomUUID()})).status,401);
    const login = () => auth('login',{email:account.email.toUpperCase(),password:account.password});
    const signedIn = await login();
    assert.equal(signedIn.status,200);
    const cookie = signedIn.headers.get('set-cookie');
    assert.match(cookie,/HttpOnly/);
    assert.match(cookie,/SameSite=Strict/);
    const token = cookie.split(';')[0];
    assert.notEqual(token,account.cookie);
    const second = asOrganizer(token);
    const {user} = await (await second(api+'/auth/session')).json();
    assert.deepEqual(Object.keys(user).sort(),['email','id','name']);
    assert.equal(user.email,account.email);
    assert.equal((await second(api+'/auth/logout',{method:'POST'})).status,204);
    assert.equal((await second(api)).status,401);
    const expired = (await login()).headers.get('set-cookie').split(';')[0];
    const {createHash} = await import('node:crypto');
    await db.query('UPDATE '+schema+'.organizer_sessions SET expires_at=now() WHERE token_hash=$1',
      [createHash('sha256').update(expired.split('=')[1]).digest('hex')]);
    assert.equal((await asOrganizer(expired)(api)).status,401);
  });
  const input = {id:randomUUID(),name:'Persistence check',date:'2027-01-17',start:'13:00',end:'16:00',minutes:5,reviews:3,
    roster:[{type:'team',name:'Team One'},{type:'judge',name:'Judge One',from:'14:00',until:'15:00'}]};
  const post = data => fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const attempts = await Promise.all([post(input),post(input)]);
  assert.deepEqual(attempts.map(r=>r.status).sort(),[200,201]);
  assert.equal((await post({...input,name:'Changed'})).status,409);
  await t.test('another organizer cannot read or change an event even knowing its UUID',async ()=>{
    const other = asOrganizer((await register(server.organizer)).cookie);
    assert.deepEqual(await (await other(api)).json(),[]);
    for (const path of ['','/links','/schedule']) assert.equal((await other(api+'/'+input.id+path)).status,404);
    assert.equal((await other(api+'/'+input.id+'/schedule',{method:'POST'})).status,404);
    assert.equal((await other(api,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)})).status,409);
  });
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
  const linkList = await (await fetch(api+'/'+input.id+'/links')).json();
  const judgeKey = linkList.links.find(link=>link.role==='judge').token;
  const teamKey = linkList.links.find(link=>link.role==='team').token;
  const portal = (token, suffix='', method='GET') => globalThis.fetch(api+'/portal'+suffix, {
    method, headers:{Authorization:'Bearer '+token}
  });
  const visitId = schedule.visits[0].id;
  const action = '/visits/'+visitId;
  const portalResponse = await portal(teamKey);
  const channel = portalResponse.headers.get('x-live-topic');
  assert.ok(channel);
  const live = new WebSocket(new URL('/live',api.replace('http:','ws:')));
  await once(live,'open');
  t.after(() => live.terminate());
  const subscribed = once(live,'message');
  live.send(channel);
  assert.equal((await subscribed)[0].toString(),'refresh');
  assert.equal((await portal(randomUUID())).status,401);
  assert.equal((await portal(teamKey,action+'/complete','POST')).status,403);
  const changed = once(live,'message');
  assert.equal((await portal(judgeKey,action+'/delay','POST')).status,200);
  assert.equal((await changed)[0].toString(),'refresh');
  live.close();
  const other = {...input,id:randomUUID(),name:'Other event'};
  assert.equal((await post(other)).status,201);
  const otherLinks = await (await fetch(api+'/'+other.id+'/links')).json();
  const otherJudge = otherLinks.links.find(row=>row.role==='judge').token;
  const otherTeam = otherLinks.links.find(row=>row.role==='team').token;
  const pendingTeam = await (await portal(otherTeam)).json();
  assert.equal(pendingTeam.tableNumber,1);
  assert.equal(pendingTeam.event.name,other.name);
  assert.equal(pendingTeam.event.scheduled,false);
  assert.equal((await (await portal(otherJudge)).json()).tableNumber,null);
  assert.deepEqual((await (await portal(otherJudge)).json()).visits,[]);
  assert.equal((await portal(otherJudge,action+'/complete','POST')).status,404);
  const completed = await Promise.all([portal(judgeKey,action+'/complete','POST'),portal(judgeKey,action+'/complete','POST')]);
  assert.deepEqual(completed.map(response=>response.status),[200,200]);
  const [first,second] = await Promise.all(completed.map(response=>response.json()));
  assert.ok(first.completedAt);
  assert.equal(first.completedAt,second.completedAt);
  await stop();
  api = await start();
  for (const token of [judgeKey,teamKey]) {
    const view = await (await portal(token)).json();
    assert.equal(view.visits.length,1);
    assert.equal(view.visits[0].completedAt,first.completedAt);
    assert.equal(view.visits[0].tableNumber,1);
  }
  assert.equal((await fetch(api+'/'+invalid.id+'/schedule',{method:'POST'})).status,404);
  const list = await (await fetch(api)).json();
  assert.equal(list.length,2);
  assert.deepEqual(list.map(row=>[row.scheduled,row.visits,row.completed]),[[false,0,0],[true,1,1]]);
  assert.deepEqual([list[0].teams,list[0].judges],[1,1]);

  await t.test('simulations stream one comparison per judge without changing the event or creating previews', async () => {
    const demo = {...fixture(8,4,7).event,id:randomUUID(),date:input.date};
    assert.equal((await post(demo)).status,201);
    const path = api+'/'+demo.id;
    const run = (departure,version) => fetch(path+'/simulations',{
      method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify({departure,version})
    });
    assert.equal((await run('14:15')).status,409);
    const {schedule} = await (await fetch(path+'/schedule',{method:'POST'})).json();
    for (const invalid of ['13:59','14:35','14:xx',null]) {
      assert.equal((await run(invalid,schedule.version)).status,400);
    }
    assert.equal((await run('14:15','stale')).status,409);
    const response = await run('14:15',schedule.version);
    assert.equal(response.status,200);
    assert.match(response.headers.get('content-type'),/ndjson/);
    const lines = (await response.text()).trim().split('\n').map(line=>JSON.parse(line));
    assert.deepEqual(lines.pop(),{done:true,version:schedule.version});
    assert.equal(lines.length,4);
    assert.equal(lines[0].row.firstAvailable.covered,7);
    assert.equal(lines[0].row.thirdpass.covered,8);
    assert.deepEqual((await (await fetch(path+'/schedule')).json()).schedule,schedule);
    const plans = await db.query('SELECT id FROM '+schema+'.recovery_plans WHERE event_id=$1',[demo.id]);
    assert.equal(plans.rowCount,0);
  });

  await t.test('recovery detects stale previews and commits a replacement exactly once', async () => {
    const demo = {...input,id:randomUUID(),reviews:1,roster:[
      {type:'team',name:'Alpha'}, {type:'team',name:'Beta'}, {type:'team',name:'Gamma'},
      {type:'judge',name:'Asha'}, {type:'judge',name:'Dev'}, {type:'judge',name:'Noor'}
    ]};
    assert.equal((await post(demo)).status,201);
    const path = api+'/'+demo.id;
    const read = async () => (await (await fetch(path+'/schedule')).json()).schedule;
    await fetch(path+'/schedule',{method:'POST'});
    const before = await read();
    const links = (await (await fetch(path+'/links')).json()).links;
    const key = name => links.find(row=>row.name===name).token;
    const preview = async (absent='Asha') => {
      const response = await fetch(path+'/recovery',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({absent,departure:'13:00'})});
      assert.equal(response.status,200);
      return response.json();
    };
    const publish = plan => fetch(path+'/recovery/'+plan.id+'/publish',{method:'POST'});
    const stale = await preview();
    assert.deepEqual(await read(),before);
    const active = before.visits.find(v=>v.judge==='Dev');
    const finished = before.visits.find(v=>v.judge==='Noor');
    const former = before.visits.find(v=>v.judge==='Asha');
    assert.equal((await portal(key('Dev'),'/visits/'+active.id+'/start','POST')).status,200);
    assert.equal((await publish(stale)).status,409);
    const next = await preview();
    await portal(key('Noor'),'/visits/'+finished.id+'/complete','POST');
    assert.equal((await publish(next)).status,409);
    const plan = await preview();
    assert.equal(plan.protectedCount,2);
    assert.equal(plan.changes.length,1);
    assert.equal(plan.scheduled,3);
    const writes = await Promise.all([publish(plan),publish(plan)]);
    assert.deepEqual(writes.map(r=>r.status),[200,200]);
    const after = await read();
    assert.equal(after.visits.length,3);
    assert.deepEqual(after.unavailable,[{judge:'Asha',from:'13:00'}]);
    assert.ok(after.visits.find(v=>v.id===active.id).startedAt);
    assert.ok(after.visits.find(v=>v.id===finished.id).completedAt);
    assert.ok(!after.visits.some(v=>v.judge==='Asha'));
    assert.equal((await portal(key('Asha'),'/visits/'+former.id+'/complete','POST')).status,404);
    const updated = await (await portal(key(former.team))).json();
    assert.equal(updated.visits[0].judge,plan.changes[0].after.judge);
    const secondPlan = await preview(updated.visits[0].judge);
    assert.ok(secondPlan.changes.every(row => row.after?.judge !== 'Asha'));
    assert.equal((await publish(secondPlan)).status,200);
  });
});
