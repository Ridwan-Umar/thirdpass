import { firstAvailable, planRecovery } from './recovery.mjs';

export function availableJudges(event, schedule) {
  const out = new Set(schedule.unavailable.map(row => row.judge));
  return event.roster.filter(row => row.type === 'judge' && !out.has(row.name)).map(row => row.name);
}

export async function* simulate(event, schedule, departure) {
  const teams = event.roster.filter(row => row.type === 'team').length;
  const alreadyShort = new Set(schedule.shortfalls.map(row => row.team));
  async function measure(strategy, judge) {
    const start = performance.now();
    const plan = await strategy(event, schedule, judge, departure);
    const ms = performance.now() - start;
    const moved = plan.changes.filter(change => change.before && change.after).length;
    return {
      covered: teams - plan.shortfalls.length,
      scheduled: plan.scheduled,
      moved,
      dropped: plan.changes.filter(change => !change.after).length,
      added: plan.changes.filter(change => !change.before).length,
      shortfalls: plan.shortfalls.map(row => ({...row, newlyShort: !alreadyShort.has(row.team)})),
      ms,
      ...(strategy === planRecovery && { optimal: plan.optimal })
    };
  }
  // Each case starts with the same snapshot, even if a previous case lost visits.
  for (const judge of availableJudges(event, schedule)) {
    const affected = schedule.visits.filter(v => v.judge === judge && v.start >= departure &&
      !v.startedAt && !v.completedAt).length;
    yield {
      judge, affected,
      firstAvailable: await measure(firstAvailable, judge),
      thirdpass: await measure(planRecovery, judge)
    };
  }
}
