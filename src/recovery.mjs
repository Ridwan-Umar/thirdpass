import loadHighs from 'highs';
import { clock, minutes } from './event-schedule.mjs';

// The optimizer sees only integer variable names. Team and judge names stay in JS.
let solver;
async function optimize(candidates, capacity, keepWeight) {
  if (!candidates.length) return [];
  const constraints = new Map();
  function add(key, variable, limit = 1) {
    if (!constraints.has(key)) constraints.set(key, { variables: [], limit });
    constraints.get(key).variables.push(variable);
  }
  const objective = [];
  const variables = [];
  for (const [index, option] of candidates.entries()) {
    const { team, judge, start, original } = option;
    const variable = 'x' + index;
    variables.push(variable);
    // One extra review outweighs keeping every existing assignment.
    objective.push((keepWeight + Number(Boolean(original))) + ' ' + variable);
    add(JSON.stringify([team]), variable, capacity.get(team));
    add(JSON.stringify(['pair', team, judge]), variable);
    add(JSON.stringify(['team', team, start]), variable);
    add(JSON.stringify(['judge', judge, start]), variable);
  }
  const rows = Array.from(constraints.values(), row => row.variables.join(' + ') + ' <= ' + row.limit);
  const model = ['Maximize', objective.join(' + '), 'Subject To', ...rows, 'Binary', variables.join(' '), 'End'].join('\n');
  solver ??= loadHighs();
  const solution = (await solver).solve(model, { output_flag:false, mip_rel_gap:0, time_limit:5 });
  if (solution.Status !== 'Optimal') return null;
  return candidates.filter((_,i) => solution.Columns[variables[i]].Primal > 0.5);
}

const pairKey = (a,b) => JSON.stringify([a,b]);
const visitKey = v => JSON.stringify([v.team,v.judge,v.start]);

export function planRecovery(event, schedule, absent, departure) {
  return buildPlan(event, schedule, absent, departure, true);
}

export function firstAvailable(event, schedule, absent, departure) {
  return buildPlan(event, schedule, absent, departure, false);
}

async function buildPlan(event, schedule, absent, departure, allowMoves) {
  const fixed = [], pending = [];
  for (const visit of schedule.visits) {
    if (visit.completedAt || visit.startedAt || visit.start < departure) fixed.push(visit);
    else pending.push(visit);
  }
  const teams = event.roster.filter(row => row.type === 'team').map(row => row.name);
  const unavailable = new Set([...schedule.unavailable.map(row => row.judge), absent]);
  const judges = event.roster.filter(row => row.type === 'judge' && !unavailable.has(row.name));
  const capacity = new Map(teams.map(name => [name,event.reviews]));
  const seen = new Set();
  const occupied = new Set();
  const teamFree = new Map();
  for (const v of fixed) {
    capacity.set(v.team,capacity.get(v.team)-1);
    seen.add(pairKey(v.team,v.judge));
    occupied.add(pairKey(v.judge,v.start));
    if (!teamFree.has(v.team) || teamFree.get(v.team) < v.end) teamFree.set(v.team,v.end);
  }

  const originals = new Map(pending.map(v => [visitKey(v),v]));
  const slots = [];
  for (let t = minutes(event.start); t + event.minutes <= minutes(event.end); t += event.minutes) {
    const start = clock(t), end = clock(t + event.minutes);
    if (start < departure) continue;
    for (const {name:judge,from,until} of judges) {
      if (from <= start && end <= until && !occupied.has(pairKey(judge,start))) slots.push({judge,start,end});
    }
  }

  // A valid baseline keeps every possible original, then fills free slots. It is
  // also a safe preview if the solver hits its time or memory budget.
  const usedTeams = new Set();
  const usedJudges = new Set();
  const usedPairs = new Set();
  const remaining = new Map(capacity);
  const baseline = [];
  function tryPlace(option) {
    const {team, judge, start} = option;
    if (!remaining.get(team) || usedTeams.has(pairKey(team,start)) ||
        usedJudges.has(pairKey(judge,start)) || usedPairs.has(pairKey(team,judge))) return;
    usedTeams.add(pairKey(team,start));
    usedJudges.add(pairKey(judge,start));
    usedPairs.add(pairKey(team,judge));
    remaining.set(team,remaining.get(team)-1);
    baseline.push(option);
  }
  for (const v of pending) {
    if (!unavailable.has(v.judge) && !(teamFree.get(v.team) > v.start)) tryPlace({...v, original:v});
  }
  const eligible = (team, slot) => !(teamFree.get(team) > slot.start) && !seen.has(pairKey(team,slot.judge));
  for (const team of teams) {
    if (!remaining.get(team)) continue;
    for (const slot of slots) {
      if (eligible(team,slot)) tryPlace({team,...slot});
      if (!remaining.get(team)) break;
    }
  }
  const bound = Math.min(slots.length, teams.length * event.reviews - fixed.length);
  let solved = baseline.length === bound ? baseline : null;
  // Both strategies can stop here if the cheap pass filled all possible slots.
  // Only ThirdPass can displace another pending assignment to make room.
  if (!solved && allowMoves) {
    const candidates = [];
    const maxVariables = 30000;
    collect: for (const team of teams) {
      if (!capacity.get(team)) continue;
      for (const slot of slots) {
        if (!eligible(team,slot)) continue;
        const option = {team,...slot};
        option.original = originals.get(visitKey(option));
        candidates.push(option);
        if (candidates.length > maxVariables) break collect;
      }
    }
    if (candidates.length <= maxVariables) solved = await optimize(candidates, capacity, pending.length + 1);
  }
  const selected = solved ?? baseline;
  selected.sort((a,b) => a.start.localeCompare(b.start) || a.team.localeCompare(b.team));
  const counts = new Map(teams.map(team => [team, event.reviews - capacity.get(team)]));
  const rounds = new Map(teams.map(team => [team,new Set()]));
  for (const visit of fixed) rounds.get(visit.team).add(visit.round);
  const future = selected.map(({ team, judge, start, end, original }) => {
    const assigned = rounds.get(team);
    let round = 1;
    while (assigned.has(round)) round++;
    assigned.add(round);
    counts.set(team, counts.get(team)+1);
    return {team,judge,start,end,round,originalId:original?.id ?? null};
  });
  const kept = new Set(future.map(v => v.originalId));
  const old = pending.filter(v => !kept.has(v.id));
  const added = future.filter(v => !v.originalId);
  const changes = old.map(before => {
    const index = added.findIndex(v => v.team === before.team);
    const after = index < 0 ? null : added.splice(index,1)[0];
    return { team:before.team, before, after };
  });
  for (const after of added) changes.push({team:after.team,before:null,after});
  const shortfalls = Array.from(counts, ([team,count]) => ({team,missing:event.reviews-count})).filter(row => row.missing);
  return {
    absent, departure, changes, shortfalls, optimal: solved !== null,
    protectedCount: fixed.length, keptCount: pending.length - old.length,
    requested: teams.length * event.reviews, scheduled: fixed.length + future.length,
    pendingIds: pending.map(v => v.id), future
  };
}
