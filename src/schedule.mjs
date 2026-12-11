// Each team needs one final visit. Each slot belongs to one judge at one time.
export function scheduleFinalRound({ teams, judges, startTimes }) {
  const slots = startTimes.flatMap(time =>
    judges.map(judge => ({ time, judge, teamId: null }))
  );
  const eligibleSlots = new Map(teams.map(team => [
    team.id,
    slots.filter(slot => !team.previousJudges.includes(slot.judge))
  ]));

  function assign(teamId, visited) {
    const options = eligibleSlots.get(teamId);
    const free = options.find(slot => slot.teamId === null);
    if (free) {
      free.teamId = teamId;
      return true;
    }

    // Move an earlier team if that opens an eligible slot for this team.
    for (const slot of options) {
      if (visited.has(slot)) continue;
      visited.add(slot);
      if (assign(slot.teamId, visited)) {
        slot.teamId = teamId;
        return true;
      }
    }
    return false;
  }

  const waiting = [];
  for (const team of teams) {
    if (!assign(team.id, new Set())) waiting.push(team.id);
  }
  return { slots, waiting };
}
