import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import { Events } from './events.jsx';
import { Portal } from './portals.jsx';
import { Brand, Icon } from './ui.jsx';
import { RepairDemo } from './demo.jsx';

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
  const [judges, setJudges] = useState([]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const query = new URLSearchParams({ absent, plan }).toString();
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    async function load() {
      try {
        const response = await fetch('/api/rehearsal?' + query, { signal: controller.signal });
        if (!response.ok) throw new Error('Could not load this schedule.');
        const data = await response.json();
        if (controller.signal.aborted) return;
        setJudges(data.judges);
        setResult({ query, data });
      } catch (err) {
        if (!controller.signal.aborted) setError(err.message);
      }
    }
    load();
    return () => controller.abort();
  }, [query, attempt]);

  return <main>
      <div className="intro"><p className="kicker">Sample expo</p><h1>Final round</h1>
        <p>Each team needs five minutes with a third judge. See who can finish when someone leaves.</p></div>
      <div className="layout">
        <aside className="panel controls"><h2>Scenario</h2>
          <label htmlFor="absent">Leaves at 4:45 PM</label>
          <select id="absent" value={absent} onChange={event => setAbsent(event.target.value)} disabled={!judges.length}>
            <option value="">Nobody</option>{(judges.length ? judges : [absent]).filter(Boolean).map(name => <option key={name}>{name}</option>)}
          </select>
          <fieldset><legend>Schedule plan</legend>
            {plans.map(([value, title, description]) => <label className={'choice ' + (value === plan ? 'selected' : '')} key={value}>
              <input type="radio" name="plan" value={value} checked={plan === value} onChange={() => setPlan(value)}/>
              <span><b>{title}</b><small>{description}</small></span>
            </label>)}
          </fieldset>
        </aside>
        <div className="output">{error ? <div role="alert">{error} <button onClick={() => setAttempt(n => n + 1)}>Retry</button></div>
          : result?.query === query ? <Results data={result.data} absent={absent}/>
          : <p role="status">Calculating assignments…</p>}</div>
      </div>
    </main>;
}

function DemoSection({finalRound}) {
  const [view,setView] = useState('Organizer');
  return <div className="events demo">
    <div className="demo-bar"><div className="split">
      <nav aria-label="Demo scenarios">
        <a href="#demo" aria-current={!finalRound ? 'page' : undefined}><Icon name="swap"/>Schedule repair</a>
        <a href="#demo/final-round" aria-current={finalRound ? 'page' : undefined}><Icon name="lab"/>Final round</a>
      </nav>
      {!finalRound && <div className="segmented" role="group" aria-label="Demo role">
        {['Organizer','Judge','Participant'].map(item=><button key={item} aria-pressed={view===item}
          onClick={()=>setView(item)}>{item}</button>)}
      </div>}
    </div></div>
    {finalRound ? <Rehearsal/> : <RepairDemo view={view} setView={setView}/>}
  </div>;
}

function App() {
  const [route, setRoute] = useState(() => location.hash.slice(1));
  useEffect(() => {
    const change = () => {setRoute(location.hash.slice(1)); window.scrollTo(0,0);};
    window.addEventListener('hashchange',change);
    return () => window.removeEventListener('hashchange',change);
  }, []);
  if (location.pathname === '/portal-app' || route.startsWith('access/')) return <Portal route={route}/>;
  const finalRound = route==='demo/final-round' || route==='rehearsal';
  const demo = route==='demo' || finalRound;
  return <><header><div className="bar"><a href="#events"><Brand/></a>
    <nav aria-label="Organizer workspace">
      <a href="#events" aria-current={!demo ? 'page' : undefined}><Icon name="events"/>Events</a>
      <a href="#demo" aria-current={demo ? 'page' : undefined}><Icon name="play"/>Demo</a>
    </nav>
    <span className="workspace"><Icon name="shield" size={16}/>Organizer workspace</span>
  </div></header>{demo ? <DemoSection finalRound={finalRound}/> :
    <Events route={route.startsWith('events/') ? route : 'events'}/>}</>;
}

createRoot(document.getElementById('root')).render(<App/>);
