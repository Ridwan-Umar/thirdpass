import React, { useEffect, useRef, useState } from 'react';
import { clock, minutes } from '../src/event-schedule.mjs';
import { Badge, Icon, Progress, stateOf, dateLabel } from './ui.jsx';

export function Heading({event,children,demo}) {
  return <div className="intro">
    {demo ? <div className="kicker">Sample event / Organizer</div> : <a href="#events">All events</a>}
    <div className="split"><h1>{event.name}</h1>{children}</div>
    <p className="metadata"><span><Icon name="calendar"/>{dateLabel(event.date)}</span>
      <span><Icon name="clock"/>{event.start} – {event.end}</span>
      <span>{event.minutes} min per visit</span><span>{event.reviews} reviews per team</span></p>
  </div>;
}

export function Stats({event,schedule}) {
  const teams = event.roster.filter(r=>r.type==='team').length;
  const done = schedule.visits.filter(v=>v.completedAt).length;
  const missing = schedule.requested - schedule.visits.length;
  const cards = [
    ['clock','Reviews complete',done,schedule.requested],
    ['calendar','Scheduled visits',schedule.visits.length,schedule.requested],
    ['users','Teams covered',teams-schedule.shortfalls.length,teams],
    ['shield','Missing reviews',missing]
  ];
  return <div className="stats" aria-live="polite">{cards.map(([icon,label,n,total])=>
    <div className="panel stat" key={label}>
      <div className="stat-head"><Icon name={icon}/>{label}</div>
      <strong>{n}{total && <small> / {total}</small>}</strong>
      {total ? <Progress done={n} total={total}/> : <small>{n ? 'Review open slots' : 'No gaps'}</small>}
    </div>)}</div>;
}

function TeamVisits({team,visits,close}) {
  const dialog = useRef(null);
  useEffect(()=>{dialog.current.showModal();},[]);
  return <dialog ref={dialog} className="team-dialog" aria-labelledby="team-title" onClose={close}
    onClick={e=>{if (e.target===dialog.current) dialog.current.close();}}>
    <section>
      <div className="split"><span className="kicker"><Icon name="clock"/>Team itinerary</span>
        <button aria-label="Close itinerary" onClick={()=>dialog.current.close()}><Icon name="close"/></button></div>
      <h2 id="team-title">{team}</h2>
      <ol className="itinerary">{visits.filter(v=>v.team===team).map(v=>
        <li key={v.id}><span><b>{v.judge}</b><small>{v.start} – {v.end} · Visit {v.round}</small></span>
          <Badge>{v.moved?'Moved':stateOf(v)}</Badge></li>)}</ol>
    </section>
  </dialog>;
}

function Grid({event,schedule,judges,visits,inspect}) {
  const slots = [];
  for (let t=minutes(event.start);t+event.minutes<=minutes(event.end);t+=event.minutes) slots.push(clock(t));
  const byTime = new Map(visits.map(v=>[v.start+'|'+v.judge,v]));
  const left = new Map(schedule.unavailable.map(row=>[row.judge,row.from]));
  return <div className="roster-scroll calendar-scroll" tabIndex="0" aria-label="Schedule by time and judge">
    <table className="calendar"><thead><tr><th>Time</th>
      {judges.map((j,i)=><th key={j.name} scope="col"><span className={'avatar tone'+i%4}>{j.name[0]}</span>{j.name}</th>)}</tr></thead>
      <tbody>{slots.map(t=><tr key={t}><th scope="row">{t}</th>{judges.map((j,i)=>{
        const v = byTime.get(t+'|'+j.name);
        const away = t<j.from || minutes(t)+event.minutes>minutes(j.until) || left.get(j.name)<=t;
        return <td key={j.name}>{v ? <button onClick={()=>inspect(v.team)} className={'slot tone'+i%4+(v.moved?' moved':'')}>
          <b>{v.team}</b><small>Visit {v.round} · {v.moved ? 'Moved' : stateOf(v)}</small>
        </button> : <span className={away?'away':'open-slot'}>{away?'Away':'Free'}</span>}</td>;
      })}</tr>)}</tbody>
    </table>
  </div>;
}

export function Board({event,schedule}) {
  const judges = event.roster.filter(r=>r.type==='judge');
  const teams = event.roster.filter(r=>r.type==='team');
  const [grid,setGrid] = useState(()=>judges.length<=6 && matchMedia('(min-width: 800px)').matches);
  const [selected,inspect] = useState(null);
  const [team,setTeam] = useState('');
  const [judge,setJudge] = useState('');
  const [page,setPage] = useState(0);
  const visits = schedule.visits.filter(v=>(!team || v.team===team) && (!judge || v.judge===judge));
  const pages = Math.max(1,Math.ceil(visits.length/30));
  const current = Math.min(pages-1,page);
  // Bound the time × judge matrix. The paginated list supports all event sizes.
  const canGrid = judges.length*Math.floor((minutes(event.end)-minutes(event.start))/event.minutes)<=2500;
  return <section className="panel board">
    {selected && <TeamVisits team={selected} visits={schedule.visits} close={()=>inspect(null)}/>}
    <div className="split"><h2>Judging schedule</h2>{canGrid && <div className="segmented">
      <button aria-pressed={grid} onClick={()=>{setGrid(true);setTeam('');setJudge('');setPage(0);}}><Icon name="grid" size={16}/>Grid</button>
      <button aria-pressed={!grid} onClick={()=>setGrid(false)}><Icon name="list" size={16}/>List</button></div>}</div>
    {schedule.visits.length>0 && <p className="board-hint">Select a team to open its full timetable.</p>}
    {grid && canGrid && schedule.visits.length ? <Grid event={event} schedule={schedule} judges={judges} inspect={inspect} visits={schedule.visits}/> :
      <><div className="filters">
        <select aria-label="Filter by team" value={team} onChange={e=>{setTeam(e.target.value);setPage(0);}}>
          <option value="">All teams</option>{teams.map(t=><option key={t.name}>{t.name}</option>)}</select>
        <select aria-label="Filter by judge" value={judge} onChange={e=>{setJudge(e.target.value);setPage(0);}}>
          <option value="">All judges</option>{judges.map(j=><option key={j.name}>{j.name}</option>)}</select>
      </div>
      {visits.length ? <div className="roster-scroll"><table className="visit-list">
        <thead><tr><th>Time</th><th>Team</th><th>Judge</th><th>Visit</th><th>Status</th></tr></thead>
        <tbody>{visits.slice(current*30,current*30+30).map(v=><tr key={v.id}>
          <td>{v.start}–{v.end}</td><th scope="row"><button className="team-link" onClick={()=>inspect(v.team)}>{v.team}</button></th><td>{v.judge}</td><td>{v.round}</td>
          <td><Badge>{v.moved ? 'Moved' : stateOf(v)}</Badge></td></tr>)}</tbody>
      </table></div> : <p>No visits match these filters. Try another team or judge.</p>}
      {pages>1 && <div className="actions"><button disabled={!current} onClick={()=>setPage(current-1)}>Previous</button>
        <span>Page {current+1} of {pages}</span><button disabled={current+1>=pages} onClick={()=>setPage(current+1)}>Next</button></div>}</>}
  </section>;
}
