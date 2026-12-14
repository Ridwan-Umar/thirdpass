import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from '../examples/benchmark.mjs';
import { simulate } from '../src/simulation.mjs';

async function run({event,schedule}, departure) {
  const rows = [];
  for await (const row of simulate(event, schedule, departure)) {
    for (const result of [row.firstAvailable,row.thirdpass]) {
      assert.ok(Number.isFinite(result.ms) && result.ms >= 0);
      delete result.ms;
      assert.equal(result.scheduled, schedule.visits.length - result.dropped + result.added);
    }
    rows.push(row);
  }
  return rows;
}

test('each judge leaves independently and the optimizer can repair a first-fit shortfall', async () => {
  const input = fixture(8,4,7);
  const before = structuredClone(input);
  const rows = await run(input,'14:15');
  assert.deepEqual(rows.map(r=>r.judge),['Judge 1','Judge 2','Judge 3','Judge 4']);
  const row = rows[0];
  assert.equal(row.affected,3);
  assert.deepEqual(row.firstAvailable, {
    covered:7,scheduled:23,moved:2,dropped:1,added:0,
    shortfalls:[{team:'Team 5',missing:1,newlyShort:true}]
  });
  assert.deepEqual(row.thirdpass, {
    covered:8,scheduled:24,moved:4,dropped:0,added:0,shortfalls:[],optimal:true
  });
  assert.deepEqual(await run(input,'14:15'),rows);
  assert.deepEqual(input,before);
});

test('different departure times change capacity and both methods can tie', async () => {
  const input = fixture(8,4,7);
  const early = await run(input,'14:00');
  assert.ok(early.every(r => r.thirdpass.scheduled === 21 && r.firstAvailable.scheduled === 21));
  const later = await run(input,'14:20');
  assert.ok(later.every(r => r.thirdpass.covered === 8 && r.firstAvailable.covered === 8));
});

test('earlier, active and completed reviews stay protected and previous departures stay out', async () => {
  const input = fixture(9,3,3,1);
  const visits = input.schedule.visits.filter(v => v.judge === 'Judge 1');
  visits[1].startedAt = 'active';
  visits[2].completedAt = 'done';
  input.event.roster.push({type:'judge',name:'Judge 4',from:'14:00',until:'14:15'});
  input.schedule.unavailable = [{judge:'Judge 4',from:'14:00'}];
  const rows = await run(input,'14:01');
  assert.equal(rows.length,3);
  assert.equal(rows[1].thirdpass.dropped,2);
  assert.equal(rows[0].affected,0);
  assert.equal(rows[0].thirdpass.moved,0);
  assert.equal(rows[0].firstAvailable.dropped,0);
});

test('teams already missing reviews are distinguished from new gaps', async () => {
  const input = fixture(3,1,3);
  const [row] = await run(input,'14:00');
  assert.equal(row.thirdpass.covered,0);
  assert.equal(row.thirdpass.dropped,3);
  assert.ok(row.thirdpass.shortfalls.every(s=>!s.newlyShort && s.missing === 3));
});

test('an oversized repair reports the fallback and preserves first-available results', async () => {
  // Two remaining judges each have an extra time slot but cannot repeat a team.
  // 125 teams × 2 judges × 126 slots exceeds the 30,000 variable limit.
  const input = fixture(125,3,126);
  const rows = await run(input,'14:00');
  for (const row of rows) {
    const {optimal,...outcome} = row.thirdpass;
    assert.equal(optimal,false);
    assert.equal(outcome.scheduled,250);
    assert.deepEqual(outcome,row.firstAvailable);
  }
});
