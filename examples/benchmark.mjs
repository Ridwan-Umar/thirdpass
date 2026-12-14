import { clock, scheduleEvent } from '../src/event-schedule.mjs';

export function benchmarkEvent(teams, judges, slots, reviews = 3) {
  const start = '14:00', end = clock(840 + slots * 5);
  const roster = [
    ...Array.from({length:teams}, (_,i) => ({type:'team',name:'Team ' + (i+1)})),
    ...Array.from({length:judges}, (_,i) => ({type:'judge',name:'Judge ' + (i+1),from:start,until:end}))
  ];
  return {name:teams + ' teams / ' + judges + ' judges',start,end,minutes:5,reviews,roster};
}

export function fixture(teams, judges, slots, reviews) {
  const event = benchmarkEvent(teams,judges,slots,reviews);
  const schedule = scheduleEvent(event);
  // Match the stored schedule shape so that moved visits can be compared by ID.
  schedule.visits = schedule.visits.map((visit,i) => ({...visit,id:String(i+1)}));
  schedule.unavailable = [];
  return {event,schedule};
}
