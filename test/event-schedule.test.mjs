import assert from 'node:assert/strict';
import test from 'node:test';
import { scheduleEvent } from '../src/event-schedule.mjs';

const times = ['09:00','09:05','09:10','09:15'];
function example(teamCount, windows, reviews) {
  const teams = Array.from({ length:teamCount }, (_,i) => ({type:'team', name:'Team '+i}));
  const judges = windows.map(([from,until],i) => ({type:'judge', name:'Judge '+i, from:times[from], until:times[until]}));
  return { start:times[0], end:times[3], minutes:5, reviews, roster:[...teams,...judges] };
}

// Independent oracle: try leaving a judge's slot empty or assigning any eligible team.
// Small fixtures keep exhaustive search practical.
function bruteForce(event) {
  const teams = event.roster.filter(row => row.type==='team');
  const judges = event.roster.filter(row => row.type==='judge');
  const slots = [];
  for (let s=0; s<3; s++) {
    for (const judge of judges) {
      if (judge.from<=times[s] && times[s+1]<=judge.until) slots.push({s,judge:judge.name});
    }
  }
  const history = teams.map(()=>new Set());
  const occupied = times.map(()=>new Set());
  let best=0;
  function search(index,count) {
    best=Math.max(best,count);
    if (index===slots.length || count+slots.length-index<=best || best===teams.length*event.reviews) return;
    const {s,judge}=slots[index];
    for (const team of teams.keys()) {
      if (occupied[s].has(team) || history[team].has(judge) || history[team].size>=event.reviews) continue;
      occupied[s].add(team); history[team].add(judge);
      search(index+1,count+1);
      occupied[s].delete(team); history[team].delete(judge);
    }
    search(index+1,count);
  }
  search(0,0);
  return best;
}

function check(event, expected) {
  const {visits, requested, shortfalls} = scheduleEvent(event);
  assert.equal(visits.length,expected);
  const occupiedTeams = new Set(), occupiedJudges = new Set(), pairs = new Set();
  const counts = new Map(event.roster.filter(r=>r.type==='team').map(r=>[r.name,0]));
  for (const visit of visits) {
    const judge = event.roster.find(r => r.type==='judge' && r.name===visit.judge);
    assert.ok(judge.from<=visit.start && visit.end<=judge.until);
    assert.ok(event.start<=visit.start && visit.end<=event.end);
    for (const [set,key] of [[occupiedTeams,[visit.team,visit.start]],[occupiedJudges,[visit.judge,visit.start]],[pairs,[visit.team,visit.judge]]]) {
      assert.ok(!set.has(JSON.stringify(key)));
      set.add(JSON.stringify(key));
    }
    assert.equal(visit.round,counts.get(visit.team)+1);
    assert.ok(visit.round<=event.reviews);
    counts.set(visit.team,visit.round);
  }
  assert.ok(Math.max(...counts.values())-Math.min(...counts.values())<=1);
  assert.equal(shortfalls.reduce((sum,row)=>sum+row.missing,0),requested-expected);
}

test('three teams can each see both judges even when a greedy first-fit schedule gets stuck',()=>{
  check(example(3,[[0,3],[0,3]],2),6);
});
test('moves a flexible judge later so a departing judge can take the first slot', () => {
  const event = example(1,[[0,3],[0,1]],2);
  check(event,2);
  assert.equal(scheduleEvent(event).visits[0].judge,'Judge 1');
});
test('partial windows require the whole visit to fit and can leave zero usable slots',()=>{
  const event=example(4,[[0,3]],3);
  event.roster.at(-1).from='09:02';
  event.roster.at(-1).until='09:14';
  check(event,1);
  event.minutes=20;
  check(event,0);
});
test('matches exhaustive search for all three-judge contiguous windows on three slots',()=>{
  const windows=[[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]];
  for (const a of windows) for (const b of windows) for (const c of windows) {
    for (const teams of [1,2,3]) for (const reviews of [1,2,3]) {
      const event=example(teams,[a,b,c],reviews);
      check(event,bruteForce(event));
    }
  }
});

test('180 teams can receive three visits each from 24 judges within two hours', () => {
  const event=example(180,Array.from({length:24},()=>[0,3]),3);
  event.end='11:00';
  for (const row of event.roster) if (row.type==='judge') row.until=event.end;
  check(event,540);
});
