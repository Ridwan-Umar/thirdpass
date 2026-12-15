import React, { useState } from 'react';
import { Badge, Icon, Progress, dateLabel } from './ui.jsx';

function illustrationCard(x,y,angle,color,initial,offset) {
  return <g transform={'translate('+x+' '+y+') rotate('+angle+' 95 24)'}>
    <rect x="0" y="0" width="190" height="49" rx="11" fill="white" stroke="#e1dffc"/>
    <circle cx="25" cy="24" r="15" fill={color}/>
    <text x="25" y="29" textAnchor="middle" fill="#293059" fontSize="13" fontWeight="700">{initial}</text>
    <rect x="50" y="15" width={offset} height="6" rx="3" fill="#67648b"/>
    <rect x="50" y="28" width="50" height="5" rx="2.5" fill="#d9daee"/>
    <rect x="141" y="16" width="35" height="17" rx="5" fill={color}/>
  </g>;
}

function ScheduleArt() {
  return <svg className="schedule-art" viewBox="0 0 430 210" aria-hidden="true">
    <defs><pattern id="dots" width="14" height="14" patternUnits="userSpaceOnUse">
      <circle cx="2" cy="2" r="1.1" fill="#a29af3"/></pattern></defs>
    <rect width="430" height="210" fill="url(#dots)" opacity=".5"/>
    <g fill="none" stroke="#9084ec" strokeWidth="2" strokeDasharray="4 4">
      <path d="M20 149h30q25 0 25-25V74q0-19 23-19h276M225 165h112q25 0 25-25v-24q0-15 30-15h38"/>
    </g>
    <g style={{filter:'drop-shadow(0px 6px 7px #4d449221)'}}>
      {illustrationCard(105,23,-6,'#d8d3ff','A',64)}
      {illustrationCard(140,80,-6,'#ffdfba','K',75)}
      {illustrationCard(102,139,-6,'#abeede','N',56)}
      <circle cx="329" cy="134" r="23" fill="#5545d8" stroke="#fff" strokeWidth="4"/>
      <path d="M320 134l6 6 12-13" stroke="white" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
    </g>
  </svg>;
}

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
    <div className="intro split"><div><h1>Your events</h1><p>Plan judging sessions and track every review.</p></div>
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
        <h2>A judge leaves halfway through.</h2>
        <p>See how four changes keep all eight teams on schedule.</p>
        <a className="primary" href="#demo">Explore demo <Icon name="arrow" size={16}/></a>
      </div>
      <ScheduleArt/>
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
      <><Icon name="calendar" size={30}/><h3>No events yet</h3><p>Create an event with your own roster or try the eight-team example below.</p></>}</section>}
    <a className="benchmark" href="#events/example"><Icon name="lab" size={16}/>Try the 8-team benchmark<Icon name="arrow" size={15}/></a>
  </main>;
}
