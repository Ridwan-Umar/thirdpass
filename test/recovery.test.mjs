import test from 'node:test';
import assert from 'node:assert/strict';
import { planRecovery } from '../src/recovery.mjs';

const team = name => ({type:'team',name});
const judge = (name,from='14:00',until='14:10') => ({type:'judge',name,from,until});
const event = {start:'14:00',end:'14:10',minutes:5,reviews:1,
  roster:[team('Alpha'),team('Beta'),judge('Asha'),judge('Dev'),judge('Noor','14:00','14:05')]};
const first = {id:'1',team:'Alpha',judge:'Asha',round:1,start:'14:00',end:'14:05'};
const second = {id:'2',team:'Beta',judge:'Dev',round:1,start:'14:00',end:'14:05'};
const schedule = {visits:[first,second],unavailable:[]};

test('replaces the absent judge with a free judge and leaves the other visit in place', async () => {
  const result = await planRecovery(event,schedule,'Asha','14:00');
  assert.equal(result.changes.length,1);
  assert.equal(result.scheduled,2);
  assert.equal(result.keptCount,1);
  assert.equal(result.changes[0].after.judge,'Noor');
});

test('repairs a blocked assignment by moving a second team while respecting previous reviews',async () => {
  const earlier = {id:'3',team:'Alpha',judge:'Noor',round:1,start:'13:55',end:'14:00',completedAt:'done'};
  const prior = {...earlier,id:'4',team:'Beta',judge:'Asha'};
  const input = {...event,start:'13:55',reviews:2,roster:[team('Alpha'),team('Beta'),judge('Asha'),judge('Dev','14:00','14:05'),judge('Noor')]};
  const before = {visits:[earlier,prior,{...first,round:2},{...second,round:2}],unavailable:[]};
  const plan = await planRecovery(input,before,'Asha','14:00');
  assert.equal(plan.scheduled,4);
  assert.equal(plan.protectedCount,2);
  assert.equal(plan.changes.length,2);
  assert.equal(plan.future.find(v=>v.team==='Alpha').judge,'Dev');
  assert.equal(plan.future.find(v=>v.team==='Beta').judge,'Noor');
});

test('an ongoing visit stays put and prior departures still apply', async () => {
  const input = {visits:[{...first,startedAt:'active'},second],unavailable:[{judge:'Noor'}]};
  const result = await planRecovery({...event,end:'14:05'},input,'Dev','14:00');
  assert.deepEqual(result.pendingIds,['2']);
  assert.deepEqual(result.shortfalls,[{team:'Beta',missing:1}]);
});

test('respects the departure boundary and never repeats a judge', async () => {
  const input = {...event,reviews:2,roster:[team('Alpha'),judge('Dev'),judge('Asha')]};
  const before = {visits:[{...first,judge:'Dev'},{...first,id:'2',round:2,start:'14:05',end:'14:10'}],unavailable:[]};
  const plan = await planRecovery(input,before,'Asha','14:05');
  assert.equal(plan.protectedCount,1);
  assert.equal(plan.changes[0].after,null);
  assert.equal(plan.scheduled,1);
});
