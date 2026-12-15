import { scheduleFinalRound } from './schedule.mjs';

export function rehearse(event, absent, plan) {
  const teams = structuredClone(event.teams);
  if (plan === 'swap') {
    const fourth = teams.find(team => team.id === '04');
    const eighth = teams.find(team => team.id === '08');
    [fourth.previousJudges[1], eighth.previousJudges[1]] =
      [eighth.previousJudges[1], fourth.previousJudges[1]];
  }
  const startTimes = [...event.startTimes];
  if (plan === 'extend') {
    const [hours, minutes] = startTimes.at(-1).split(':').map(Number);
    const next = hours * 60 + minutes + 5;
    startTimes.push([Math.floor(next / 60), next % 60].map(n => String(n).padStart(2, '0')).join(':'));
  }
  function run(missingJudge) {
    const judges = event.judges.filter(judge => judge !== missingJudge);
    return scheduleFinalRound({ judges, teams, startTimes });
  }
  const { slots, waiting } = run(absent);
  const absencesCovered = event.judges.filter(judge => run(judge).waiting.length === 0).length;
  return { teams, judges: event.judges, slots, waiting, absencesCovered };
}
