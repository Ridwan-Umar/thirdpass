import React, { useState } from 'react';
import { Icon } from './ui.jsx';
import { Board } from './board.jsx';
import { RepairDemo } from './demo.jsx';
import { fixture } from '../examples/benchmark.mjs';
import { rehearse } from '../src/rehearsal.mjs';
import sample from '../examples/final-round.json';

function CustomSchedule({query}) {
  const [sizes,setSizes] = useState(()=>{
    const params = new URLSearchParams(query);
    const size = (key,max,fallback)=>{
      const value=Number(params.get(key));
      return Number.isInteger(value) && value>0 && value<=max ? value : fallback;
    };
    return [size('teams',180,12),size('judges',24,4),60,size('reviews',5,3)];
  });
  const [teams,judges,minutes,reviews] = sizes;
  const {event,schedule} = fixture(teams,judges,minutes/5,reviews);
  const missing = schedule.requested - schedule.visits.length;
  const fields = [['Teams',180,1],['Judges',24,1],['Minutes',120,5],['Reviews per team',5,1]];
  return <main>
    <div className="intro"><div className="kicker">Schedule builder</div>
      <h1>Custom schedule</h1><p>Adjust the roster to recalculate the schedule. Each visit takes five minutes with a different judge.</p></div>
    <div className="layout">
      <aside className="panel controls builder">
        {fields.map(([label,max,step],i)=><label key={label}>{label}<output>{sizes[i]}</output>
          <input type="range" aria-label={label} min={step} max={max} step={step} value={sizes[i]}
            onChange={e=>setSizes(sizes.map((v,j)=>j===i ? Number(e.target.value) : v))}/>
        </label>)}
        <button onClick={()=>setSizes([180,24,120,3])}>Try 180 teams</button>
        <button onClick={()=>setSizes([12,4,60,3])}><Icon name="reset"/>Reset</button>
      </aside>
      <div className="output">
        <div className={'notice '+(missing?'warning':'')} role="status">
          <b>{schedule.visits.length} of {schedule.requested} visits scheduled. </b>
          {!missing ? 'Every team has the requested reviews.' : reviews>judges ? 'Add judges so each review can be distinct.' :
           reviews>minutes/5 ? 'Allow enough time for each team to meet its judges.' : 'Add judges or extend the event to cover more teams.'}
        </div>
        <Board key={sizes.join('-')} event={event} schedule={schedule}/>
      </div>
    </div>
  </main>;
}

const plans = [
  ['original', 'Original schedule', 'Finish by 5:00 PM.'],
  ['extend', 'Add five minutes', 'Allow one extra visit per judge.'],
  ['swap', 'Swap in round 2', 'Rehearse swapping the second judges for teams 04 and 08 before the event.']
];

function timeLabel(time) {
  const [hour, minute] = time.split(':');
  return (Number(hour) % 12 || 12) + ':' + minute + (Number(hour) < 12 ? ' AM' : ' PM');
}

function Results({ data, absent }) {
  const { teams, slots, waiting, judges, absencesCovered } = data;
  const visits = new Map(slots.map(slot => [slot.teamId, slot]));
  const covered = teams.length - waiting.length;
  const firstWaiting = teams.find(team => team.id === waiting[0]);
  const eligible = firstWaiting && judges.filter(name => name !== absent && !firstWaiting.previousJudges.includes(name));
  return <>
    <div className="metrics" aria-live="polite">
      <div><span>Teams covered</span><strong>{covered}<small> / {teams.length}</small></strong></div>
      <div><span>Available slots</span><strong>{slots.length}</strong></div>
      <div><span>Single-judge absences covered</span><strong>{absencesCovered}<small> / {judges.length}</small></strong></div>
    </div>
    <section className="panel assignments">
      <h2>Team assignments</h2>
      <div className={'notice ' + (firstWaiting ? 'warning' : '')} role="status">
        {firstWaiting
          ? `Team ${firstWaiting.id} is waiting. ${firstWaiting.previousJudges.join(' and ')} already reviewed it. ${eligible.length === 1 ? 'Only ' + eligible[0] + ' is eligible.' : 'Eligible judges: ' + (eligible.join(', ') || 'none') + '.'} No eligible slot is free.`
          : 'Every team has a final visit with a third distinct judge.'}
      </div>
      <table>
        <thead><tr><th>Team</th><th>Round 1</th><th>Round 2</th><th>Final visit</th></tr></thead>
        <tbody>{teams.map(team => {
          const visit = visits.get(team.id);
          return <tr key={team.id}><th scope="row">{team.id}</th>
            <td>{team.previousJudges[0]}</td><td>{team.previousJudges[1]}</td>
            <td>{visit ? <div className="visit"><b>{visit.judge}</b><time>{timeLabel(visit.time)}</time></div>
              : <span className="waiting">No slot</span>}</td></tr>;
        })}</tbody>
      </table>
    </section>
  </>;
}

function Rehearsal() {
  const [absent, setAbsent] = useState('Asha');
  const [plan, setPlan] = useState('original');
  const result = rehearse(sample,absent,plan);
  const judges = result.judges;

  return <main>
      <div className="intro"><p className="kicker">Sample expo</p><h1>Final round</h1>
        <p>Each team needs five minutes with a third judge. See who can finish when someone leaves.</p></div>
      <div className="layout">
        <aside className="panel controls"><h2>Scenario</h2>
          <label htmlFor="absent">Leaves at 4:45 PM</label>
          <select id="absent" value={absent} onChange={event => setAbsent(event.target.value)}>
            <option value="">Nobody</option>{judges.map(name => <option key={name}>{name}</option>)}
          </select>
          <fieldset><legend>Schedule plan</legend>
            {plans.map(([value, title, description]) => <label className={'choice ' + (value === plan ? 'selected' : '')} key={value}>
              <input type="radio" name="plan" value={value} checked={plan === value} onChange={() => setPlan(value)}/>
              <span><b>{title}</b><small>{description}</small></span>
            </label>)}
          </fieldset>
        </aside>
        <div className="output"><Results data={result} absent={absent}/></div>
      </div>
    </main>;
}

export function DemoSection({finalRound,custom,example,query,initialView='Organizer'}) {
  const [view,setView] = useState(initialView);
  return <div className="events demo">
    <div className="demo-bar"><div className="split">
      <nav aria-label="Demo scenarios">
        <a href="#demo" aria-current={!finalRound && !custom ? 'page' : undefined}><Icon name="swap"/>Schedule repair</a>
        <a href="#demo/final-round" aria-current={finalRound ? 'page' : undefined}><Icon name="lab"/>Final round</a>
        <a href="#demo/custom" aria-current={custom ? 'page' : undefined}><Icon name="grid"/>Custom schedule</a>
      </nav>
      {!finalRound && !custom && <div className="segmented" role="group" aria-label="Demo role">
        {['Organizer','Judge','Participant'].map(item=><button key={item} aria-pressed={view===item}
          onClick={()=>setView(item)}>{item}</button>)}
      </div>}
    </div></div>
    {custom ? <CustomSchedule query={query} key={query}/> : finalRound ? <Rehearsal/> : <RepairDemo example={example} view={view} setView={setView}/>}
  </div>;
}
