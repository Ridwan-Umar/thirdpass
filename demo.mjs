import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { scheduleFinalRound } from './src/schedule.mjs';

const event = JSON.parse(readFileSync(new URL('./examples/final-round.json', import.meta.url), 'utf8'));
const { values } = parseArgs({ options: { absent: { type: 'string' } } });
if (values.absent !== undefined && !event.judges.includes(values.absent)) {
  console.error('Choose an absent judge from ' + event.judges.join(', ') + '.');
  process.exit(1);
}

const judges = event.judges.filter(judge => judge !== values.absent);
const { slots, waiting } = scheduleFinalRound({ ...event, judges });
const rows = event.startTimes.map(time => {
  const row = { Time: time };
  for (const slot of slots.filter(slot => slot.time === time)) {
    row[slot.judge] = slot.teamId === null ? 'Free' : 'Team ' + slot.teamId;
  }
  return row;
});
console.table(rows);
console.log(`${event.teams.length - waiting.length} of ${event.teams.length} teams have a final visit.`);
for (const id of waiting) {
  const team = event.teams.find(team => team.id === id);
  const eligible = judges.filter(judge => !team.previousJudges.includes(judge));
  console.log(`Team ${id} is waiting. Eligible judges: ${eligible.join(', ') || 'none'}. No eligible slot is free.`);
}
