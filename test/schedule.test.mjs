import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { scheduleFinalRound } from '../src/schedule.mjs';

const event = JSON.parse(readFileSync(new URL('../examples/final-round.json', import.meta.url), 'utf8'));

function checkSchedule(scenario, expectedCoverage) {
  const { slots, waiting } = scheduleFinalRound(scenario);
  const assigned = slots.filter(slot => slot.teamId !== null);
  assert.equal(assigned.length, expectedCoverage);
  assert.equal(new Set(assigned.map(slot => slot.teamId)).size, assigned.length);
  assert.equal(new Set(assigned.map(slot => [slot.time, slot.judge].join('/'))).size, assigned.length);
  assert.deepEqual([...assigned.map(slot => slot.teamId), ...waiting].sort(), scenario.teams.map(team => team.id).sort());
  for (const slot of assigned) {
    const team = scenario.teams.find(team => team.id === slot.teamId);
    assert.ok(scenario.judges.includes(slot.judge));
    assert.ok(scenario.startTimes.includes(slot.time));
    assert.ok(!team.previousJudges.includes(slot.judge));
  }
}

test('all eight teams get a third distinct judge with full attendance', () => {
  checkSchedule(event, 8);
});

test('all eight teams fit after Asha leaves if Dev can give Team 01 its final review', () => {
  const scenario = structuredClone(event);
  scenario.judges = scenario.judges.filter(judge => judge !== 'Asha');
  checkSchedule(scenario, 7);

  scenario.teams.find(team => team.id === '01').previousJudges = ['Asha', 'Noor'];
  checkSchedule(scenario, 8);
});

test('any single absence leaves one team waiting until another slot is added', () => {
  for (const absent of event.judges) {
    const scenario = { ...event, judges: event.judges.filter(judge => judge !== absent) };
    checkSchedule(scenario, 7);
    checkSchedule({ ...scenario, startTimes: [...scenario.startTimes, '17:00'] }, 8);
  }
});

test('reassigns a flexible team to make room for one with only one eligible judge', () => {
  checkSchedule({
    startTimes: ['16:45'],
    judges: ['Asha', 'Kabir'],
    teams: [
      { id: '01', previousJudges: ['Dev', 'Noor'] },
      { id: '02', previousJudges: ['Kabir', 'Noor'] }
    ]
  }, 2);
});
