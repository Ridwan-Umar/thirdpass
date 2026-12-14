// Select judge/time pairs using a capacitated bipartite matching (Dinic's algorithm).
// A judge can see at most teamCount distinct teams; a time can host at most teamCount visits.
function selectVisits(judges, starts, duration, teamCount, target) {
  if (!starts.length) return [];
  const judgeCapacity = judges.reduce((sum, judge) => {
    const first = Math.ceil((judge.from - starts[0]) / duration);
    const end = Math.floor((judge.until - starts[0]) / duration);
    return sum + Math.min(teamCount, Math.max(0, end - first));
  }, 0);
  const upperBound = Math.min(target, starts.length * teamCount, judgeCapacity);
  if (!upperBound) return [];
  // Most events can be filled directly in time order. Reaching the requested
  // count or a capacity upper bound avoids allocating the whole flow network.
  const provisional = [];
  const judgeLoad = new Int32Array(judges.length);
  for (const [slot, start] of starts.entries()) {
    let inSlot = 0;
    for (let offset = 0; offset < judges.length && inSlot < teamCount; offset++) {
      const j = (slot + offset) % judges.length;
      if (judgeLoad[j] >= teamCount || start < judges[j].from || start + duration > judges[j].until) continue;
      provisional.push({ judge: j, slot });
      judgeLoad[j]++;
      inSlot++;
      if (provisional.length === upperBound) return provisional;
    }
  }
  // If the tentative plan falls short, recompute without locking in early choices.
  const source = judges.length + starts.length;
  const sink = source + 1;
  const graph = Array.from({ length: sink + 1 }, () => []);
  function connect(from, to, remaining) {
    const forward = { to, remaining, reverse: graph[to].length };
    graph[to].push({ to: from, remaining: 0, reverse: graph[from].length });
    graph[from].push(forward);
    return forward;
  }
  const candidates = [];
  for (const [j, judge] of judges.entries()) {
    connect(source, j, teamCount);
    for (const [s, start] of starts.entries()) {
      if (start >= judge.from && start + duration <= judge.until) {
        candidates.push({ judge: j, slot: s, edge: connect(j, judges.length + s, 1) });
      }
    }
  }
  for (const s of starts.keys()) connect(judges.length + s, sink, teamCount);
  let selected = 0;
  while (selected < upperBound) {
    const level = new Int32Array(graph.length).fill(-1);
    const queue = [source];
    level[source] = 0;
    for (let head = 0; head < queue.length; head++) {
      const vertex = queue[head];
      for (const edge of graph[vertex]) {
        if (edge.remaining && level[edge.to] === -1) {
          level[edge.to] = level[vertex] + 1;
          queue.push(edge.to);
        }
      }
    }
    if (level[sink] === -1) break;
    const cursor = new Int32Array(graph.length);
    function send(vertex, limit) {
      if (vertex === sink) return limit;
      while (cursor[vertex] < graph[vertex].length) {
        const edge = graph[vertex][cursor[vertex]];
        if (edge.remaining && level[edge.to] === level[vertex] + 1) {
          const sent = send(edge.to, Math.min(limit, edge.remaining));
          if (sent) {
            edge.remaining -= sent;
            graph[edge.to][edge.reverse].remaining += sent;
            return sent;
          }
        }
        cursor[vertex]++;
      }
      return 0;
    }
    let sent;
    while (selected < upperBound && (sent = send(source, upperBound - selected))) selected += sent;
  }
  return candidates.filter(candidate => !candidate.edge.remaining)
    .map(({ judge, slot }) => ({ judge, slot }))
    .sort((a,b) => a.slot - b.slot || a.judge - b.judge);
}

// Color the selected edges with team IDs. Each judge and each slot must use each color at most once.
function assignTeams(visits, teams, judges, slots) {
  const byJudge = Array.from({ length: judges }, () => new Map());
  const bySlot = Array.from({ length: slots }, () => new Map());
  const counts = Array(teams).fill(0);

  function assign(visit, team) {
    visit.team = team;
    byJudge[visit.judge].set(team, visit);
    bySlot[visit.slot].set(team, visit);
    counts[team]++;
  }
  function alternatingPath(judge, first, second) {
    const path = [];
    let visit = byJudge[judge].get(first);
    while (visit) {
      path.push(visit);
      visit = visit.team === first ? bySlot[visit.slot].get(second) : byJudge[visit.judge].get(first);
    }
    return path;
  }
  function swap(path, first, second) {
    for (const visit of path) {
      byJudge[visit.judge].delete(visit.team);
      bySlot[visit.slot].delete(visit.team);
      counts[visit.team]--;
    }
    for (const visit of path) assign(visit, visit.team === first ? second : first);
  }
  for (const [index, visit] of visits.entries()) {
    let freeAtJudge, freeAtSlot;
    for (let offset = 0; offset < teams; offset++) {
      const team = (index + offset) % teams;
      const judgeFree = !byJudge[visit.judge].has(team);
      const slotFree = !bySlot[visit.slot].has(team);
      if (judgeFree && slotFree) {
        freeAtJudge = freeAtSlot = team;
        break;
      }
      if (judgeFree) freeAtJudge ??= team;
      if (slotFree) freeAtSlot ??= team;
    }
    if (freeAtJudge !== freeAtSlot) {
      // The path cannot reach this slot: its missing color is the first edge's color.
      swap(alternatingPath(visit.judge, freeAtSlot, freeAtJudge), freeAtSlot, freeAtJudge);
    }
    assign(visit, freeAtSlot);
  }

  // Transfer one visit along an odd alternating path until team totals differ by at most one.
  // This also ensures that no team receives more than the requested review count.
  while (visits.length) {
    let high = 0, low = 0;
    for (let team = 1; team < teams; team++) {
      if (counts[team] > counts[high]) high = team;
      if (counts[team] < counts[low]) low = team;
    }
    if (counts[high] - counts[low] <= 1) break;
    let transferred = false;
    for (const [judge, assigned] of byJudge.entries()) {
      if (!assigned.has(high) || assigned.has(low)) continue;
      const path = alternatingPath(judge, high, low);
      if (path.length % 2 === 1) {
        swap(path, high, low);
        transferred = true;
        break;
      }
    }
    if (!transferred) throw new Error('Could not balance team assignments.');
  }
}

export function minutes(time) {
  const [hour, minute] = time.split(':').map(Number);
  return 60 * hour + minute;
}

export function clock(value) {
  return [Math.floor(value / 60), value % 60].map(n => String(n).padStart(2, '0')).join(':');
}

export function scheduleEvent(event) {
  const teams = event.roster.filter(row => row.type === 'team');
  const judges = event.roster.filter(row => row.type === 'judge')
    .map(row => ({ name: row.name, from: minutes(row.from), until: minutes(row.until) }));
  const starts = [];
  const end = minutes(event.end);
  for (let time = minutes(event.start); time + event.minutes <= end; time += event.minutes) starts.push(time);
  const requested = teams.length * event.reviews;
  const pairs = selectVisits(judges, starts, event.minutes, teams.length, requested);
  assignTeams(pairs, teams.length, judges.length, starts.length);
  const totals = Array(teams.length).fill(0);
  const visits = pairs.map(({team, judge, slot}) => ({
    team: teams[team].name, judge: judges[judge].name, round: ++totals[team],
    start: clock(starts[slot]), end: clock(starts[slot] + event.minutes)
  }));
  const shortfalls = teams.flatMap((team, i) => totals[i] < event.reviews
    ? [{ team: team.name, assigned: totals[i], missing: event.reviews - totals[i] }] : []);
  return { requested, visits, shortfalls };
}
