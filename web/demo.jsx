import React, { useEffect, useState } from 'react';
import { Board, Heading, Stats } from './board.jsx';
import { ItineraryView } from './portals.jsx';
import { Icon, Loading } from './ui.jsx';

export function RepairDemo({view,setView,example}) {
  const [data,setData] = useState(example);
  const [error,setError] = useState(false);
  const [roleName,setRoleName] = useState({Judge:'Noor',Participant:'Prism'});
  const [stage,setStage] = useState('original');
  useEffect(()=>{ window.scrollTo(0,0); },[view]);
  useEffect(()=>{
    if (example) return;
    const controller = new AbortController();
    fetch('/api/demo',{signal:controller.signal}).then(r=>{
      if (!r.ok) throw new Error();
      return r.json();
    }).then(setData).catch(()=>{ if (!controller.signal.aborted) setError(true); });
    return ()=>controller.abort();
  },[example]);
  if (error) return <main className="events intro" role="alert">Demo unavailable. <button onClick={()=>location.reload()}>Retry</button></main>;
  if (!data) return <main><Loading>Preparing demo…</Loading></main>;
  const {event,changes} = data;
  const done = stage==='repaired';
  const schedule = done ? data.repaired : data.schedule;
  const role = view==='Judge'?'judge':'team';
  const name = roleName[view];
  const teams = event.roster.filter(r=>r.type==='team').map(t=>t.name);
  const visits = schedule.visits.filter(v=>v[role]===name).map(v=>({...v,tableNumber:teams.indexOf(v.team)+1}));
  const person = {name,role,visits,event:{...event,scheduled:true},tableNumber:teams.indexOf(name)+1};
  return view==='Organizer' ? <main>
      <Heading event={event} demo><span className="scenario-status" data-done={done}>{done ? "Repair applied" : stage==="preview" ? "Review changes" : "Judge leaving at 14:15"}</span></Heading>
      <Stats event={event} schedule={schedule}/>
      <div className="demo-layout">
        <Board event={event} schedule={schedule}/>
        <aside className="panel repair" data-stage={stage} aria-live="polite">
          <div className="step-track" aria-hidden="true"><i/><i/><i/></div>
          <div className="kicker"><Icon name={done?'check':'swap'}/>{done?'Schedule repaired':'Judge departure'}</div>
          <h2>{done?'All 8 teams covered':'Asha leaves at 14:15'}</h2>
          <p>{done?'Four visits changed. The 12 completed reviews stayed with their original judges.':
            'Three teams still need a visit. See how to fit them in before 14:35 with a different judge each time.'}</p>
          {stage==='original' ? <>
            <ul>{changes.filter(c=>c.before.judge==='Asha').map(c=><li key={c.team}><b>{c.team}</b><time>{c.before.start} – {c.before.end}</time></li>)}</ul>
            <button className="primary" onClick={()=>setStage('preview')}>Preview repair<Icon name="arrow" size={17}/></button>
          </> : <>
            <ul>{changes.map(c=><li key={c.team}><b>{c.team}</b><small>{c.before.judge} {c.before.start} → {c.after.judge} {c.after.start}</small></li>)}</ul>
            {!done && <><p>Moving Orbit to Dev frees Noor to visit Bluebird. Prism keeps its visit with Dev and meets Noor at 14:30.</p>
              <button className="primary" onClick={()=>setStage('repaired')}>Apply demo repair<Icon name="check"/></button></>}
            {done && <button className="primary" onClick={()=>{setView('Participant');setRoleName({...roleName,Participant:'Prism'});}}>See Prism’s visits</button>}
            <button onClick={()=>setStage('original')}><Icon name="reset"/>Reset demo</button>
          </>}
        </aside>
      </div>
    </main> : <>
      <div className="role-picker"><label>Viewing as<select value={name} onChange={e=>setRoleName({...roleName,[view]:e.target.value})}>
        {event.roster.filter(r=>r.type===role).map(r=><option key={r.name}>{r.name}</option>)}</select></label>
        <span>{done?'Repaired':'Original'} schedule · View only</span></div>
      <ItineraryView data={person}/>
    </>;
}
