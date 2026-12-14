import { scheduleEvent } from './event-schedule.mjs';
import { calculate } from './recovery-api.mjs';

// The demo is a fixed, synthetic event. No saved IDs, portal keys or database writes.
const teams = ['Orbit','Bluebird','Catalyst','Mosaic','Prism','Vector','Pixel','Sprout'];
const judges = ['Asha','Kabir','Noor','Dev'];
const event = {
  name:'Innovate Expo', date:'2027-01-17', start:'14:00', end:'14:35', minutes:5, reviews:3,
  roster:[...teams.map(name=>({type:'team',name})),
    ...judges.map(name=>({type:'judge',name,from:'14:00',until:'14:35'}))]
};

export async function buildDemo() {
  const schedule = scheduleEvent(event);
  const departure = '14:15';
  schedule.unavailable = [];
  schedule.visits = schedule.visits.map((v,i)=>({...v,id:String(i+1),
    completedAt:v.start < departure ? event.date+'T'+v.end+':00' : null}));
  const {changes, future, shortfalls} = await calculate({event,schedule,absent:judges[0],departure});
  if (shortfalls.length) throw new Error('Demo repair did not reach full coverage.');
  const repaired = {
    requested:schedule.requested, shortfalls, unavailable:[{judge:judges[0],from:departure}],
    visits:[...schedule.visits.filter(v=>v.completedAt),...future.map((v,i)=>({
      ...v,id:v.originalId ?? 'new-'+i, moved:!v.originalId
    }))]
  };
  return {event,schedule,repaired,changes};
}
