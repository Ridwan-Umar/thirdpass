import React, { useEffect, useState } from 'react';
import { Board, Heading, Stats } from './board.jsx';
import { ItineraryView } from './portals.jsx';
import { Icon } from './ui.jsx';

export function Demo() {
  const [data,setData] = useState(null);
  const [error,setError] = useState(false);
  const [view,setView] = useState('Organizer');
  const [roleName,setRoleName] = useState({Judge:'Noor',Participant:'Prism'});
  const [stage,setStage] = useState('original');
  useEffect(()=>{ window.scrollTo(0,0); },[view]);
  useEffect(()=>{
    const controller = new AbortController();
    fetch('/api/demo',{signal:controller.signal}).then(r=>{
      if (!r.ok) throw new Error();
      return r.json();
    }).then(setData).catch(()=>{ if (!controller.signal.aborted) setError(true); });
    return ()=>controller.abort();
  },[]);
  if (error) return <main className="events intro" role="alert">Demo unavailable. <button onClick={()=>location.reload()}>Retry</button></main>;
  if (!data) return <main className="intro" role="status">Preparing demo…</main>;
  const {event,changes} = data;
  const done = stage==='repaired';
  const schedule = done ? data.repaired : data.schedule;
  const role = view==='Judge'?'judge':'team';
  const name = roleName[view];
  const teams = event.roster.filter(r=>r.type==='team').map(t=>t.name);
  const visits = schedule.visits.filter(v=>v[role]===name).map(v=>({...v,tableNumber:teams.indexOf(v.team)+1}));
  const person = {name,role,visits,event:{...event,scheduled:true},tableNumber:teams.indexOf(name)+1};
  const views = <div className="segmented" aria-label="Demo role">
    {['Organizer','Judge','Participant'].map(item=><button key={item} aria-pressed={view===item} onClick={()=>setView(item)}>{item}</button>)}
  </div>;
  return <div className="events demo">
    <div className="demo-bar"><div className="split">
      <span><Icon name="play"/>Interactive demo <small>Changes stay in this tab</small></span>
      {views}
    </div></div>
    {view==='Organizer' ? <main>
      <Heading event={event}/>
      <Stats event={event} schedule={schedule}/>
      <div className="demo-layout">
        <Board event={event} schedule={schedule}/>
        <aside className="panel repair">
          <div className="kicker"><Icon name={done?'check':'swap'}/>{done?'Schedule repaired':'Judge departure'}</div>
          <h2>{done?'All 8 teams covered':'Asha leaves at 14:15'}</h2>
          <p>{done?'Four visits moved. The 12 completed reviews stayed in place.':
            'Asha has three visits left. Find new slots without repeating a judge or double-booking a team.'}</p>
          {stage==='original' ? <>
            <ul>{changes.filter(c=>c.before.judge==='Asha').map(c=><li key={c.team}><b>{c.team}</b><time>{c.before.start} – {c.before.end}</time></li>)}</ul>
            <button className="primary" onClick={()=>setStage('preview')}>Preview repair<Icon name="arrow"/></button>
          </> : <>
            <ul>{changes.map(c=><li key={c.team}><b>{c.team}</b><small>{c.before.judge} {c.before.start} → {c.after.judge} {c.after.start}</small></li>)}</ul>
            {!done && <><p>Orbit moves to Dev, freeing Noor for Bluebird. Prism keeps its 14:20 visit with Dev and meets Noor at 14:30.</p>
              <button className="primary" onClick={()=>setStage('repaired')}>Apply demo repair<Icon name="check"/></button></>}
            {done && <button className="primary" onClick={()=>{setView('Participant');setRoleName({...roleName,Participant:'Prism'});}}>See Prism’s visits<Icon name="arrow"/></button>}
            <button onClick={()=>setStage('original')}><Icon name="reset"/>Reset demo</button>
          </>}
        </aside>
      </div>
    </main> : <>
      <div className="role-picker"><label>Preview as<select value={name} onChange={e=>setRoleName({...roleName,[view]:e.target.value})}>
        {event.roster.filter(r=>r.type===role).map(r=><option key={r.name}>{r.name}</option>)}</select></label>
        <span>{done?'Repaired':'Original'} schedule · View only</span></div>
      <ItineraryView data={person}/>
    </>}
  </div>;
}
