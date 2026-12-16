import React, { useState } from 'react';
import { Badge, Icon, Progress, dateLabel } from './ui.jsx';

function status(e) {
  if (!e.scheduled) return 'Draft';
  if (e.completed === e.teams*e.reviews) return 'Complete';
  if (e.visits < e.teams*e.reviews) return 'Needs review';
  return e.completed ? 'In progress' : 'Scheduled';
}

export function Library({events}) {
  const [term,setTerm] = useState('');
  const [filter,setFilter] = useState('');
  const shown = events.filter(e=>(!filter || status(e)===filter) && e.name.toLowerCase().includes(term.trim().toLowerCase()));
  return <main className="events library">
    <div className="intro split"><div><h1>Your events</h1><p>Choose an event to open its roster, schedule and private links.</p></div>
      <a className="primary" href="#events/new"><Icon name="plus"/>Create event</a></div>
    {events.length ? <section className="stats overview" aria-label="Event overview">
      {[
        ['calendar','Events',events.length],
        ['users','Teams',events.reduce((sum,e)=>sum+e.teams,0)],
        ['check','Reviews complete',events.reduce((sum,e)=>sum+e.completed,0)],
        ['clock','Needs review',events.filter(e=>status(e)==='Needs review').length]
      ].map(([icon,label,value])=><div className="panel stat" key={label}>
        <span className="stat-head"><Icon name={icon}/>{label}</span><strong>{value}</strong>
      </div>)}
    </section> : <section className="demo-banner">
      <div><div className="kicker"><Icon name="play" size={16}/> Interactive demo</div>
        <h2>What if a judge leaves early?</h2>
        <p>Move four visits to keep eight teams on schedule.</p>
        <a className="primary" href="#demo">Explore demo <Icon name="arrow" size={16}/></a>
      </div>
      <img className="schedule-art" src="/calendar.webp" alt=""/>
    </section>}
    <div className="split tools"><h2>Saved events <span className="counter">{events.length}</span></h2>
      {events.length>0 && <div className="filters"><label className="search"><Icon name="search"/>
        <input type="search" aria-label="Search events" placeholder="Search events" value={term} onChange={e=>setTerm(e.target.value)}/></label>
        <select aria-label="Event status" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">All statuses</option>
          {['Draft','Scheduled','In progress','Needs review','Complete'].map(state=><option key={state}>{state}</option>)}</select></div>}
    </div>
    {shown.length ? <div className="panel event-list">{shown.map(e=>{
      const [month,day] = dateLabel(e.date).replace(',','').split(' ');
      return <a className="event-card" key={e.id} href={'#events/'+e.id}>
        <span className="date-tile" aria-hidden="true">{month}<b>{day}</b></span>
        <span className="card-name"><strong>{e.name}</strong><small>{dateLabel(e.date)} · {e.start} – {e.end}</small></span>
        <span className="counts"><span><Icon name="users" size={16}/>{e.teams} {e.teams===1?'team':'teams'}</span>
          <span><Icon name="person" size={16}/>{e.judges} {e.judges===1?'judge':'judges'}</span></span>
        <span className="card-progress">{e.completed} of {e.teams*e.reviews} reviews<Progress done={e.completed} total={e.teams*e.reviews}/></span>
        <Badge>{status(e)}</Badge><Icon name="right"/>
      </a>;
    })}</div> : <section className="panel empty">{events.length ?
      <>No matching events. <button onClick={()=>{setTerm('');setFilter('');}}>Clear filters</button></> :
      <><Icon name="calendar" size={30}/><h3>No events yet</h3><p>Add your own teams and judges, or start from the sample roster.</p></>}</section>}
    <a className="benchmark" href="#events/example"><Icon name="lab" size={16}/>Try the 8-team benchmark<Icon name="arrow" size={15}/></a>
  </main>;
}
