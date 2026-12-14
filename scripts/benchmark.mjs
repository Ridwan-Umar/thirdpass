import { readFile } from 'node:fs/promises';
import { fixture } from '../examples/benchmark.mjs';
import { validateEvent } from '../src/event-input.mjs';
import { simulate } from '../src/simulation.mjs';

const file = process.argv[2];
const cases = [];
if (file) {
  const {event, schedule, departure} = JSON.parse(await readFile(file, 'utf8'));
  cases.push({event:validateEvent(event), schedule, departure});
} else {
  for (const [teams, judges, slots, departures] of [
    [8, 4, 7, ['14:00','14:15','14:20']],
    [30, 10, 10, ['14:00','14:25','14:35']],
    [180, 24, 24, ['14:00','15:00','15:45']]
  ]) {
    const input = fixture(teams, judges, slots);
    for (const departure of departures) cases.push({...input, departure});
  }
}

console.log('Node',process.version,process.platform,process.arch);
const results = [];
let total = 0, fallbacks = 0;
const fullCoverage = {firstAvailable:0,thirdpass:0};
for (const {event, schedule, departure} of cases) {
  const teams = event.roster.filter(row => row.type === 'team').length;
  const rows = [];
  for await (const row of simulate(event, schedule, departure)) rows.push(row);
  if (!rows.length) continue;
  total += rows.length;
  fallbacks += rows.filter(row => !row.thirdpass.optimal).length;
  for (const method of Object.keys(fullCoverage)) {
    const plans = rows.map(row => row[method]);
    const full = plans.filter(p => p.covered === teams).length;
    fullCoverage[method] += full;
    const sum = key => plans.reduce((acc,p) => acc + p[key], 0);
    results.push({
      event:event.name, departure, method,
      'all covered':full + '/' + plans.length,
      'min teams':Math.min(...plans.map(p => p.covered)),
      moved:sum('moved'), dropped:sum('dropped'),
      'mean ms':(sum('ms') / plans.length).toFixed(2),
      'max ms':Math.max(...plans.map(p => p.ms)).toFixed(2)
    });
  }
}
console.table(results);
console.log(total, 'single-judge departures per method.', fallbacks, 'ThirdPass fallbacks.');
console.log('Departures with all teams covered:',fullCoverage);
