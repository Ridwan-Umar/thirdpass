import React, { useState } from 'react';
import { Icon } from './ui.jsx';

// A small, offline illustration of the same four changes as the interactive demo.
const moves = [
  ['Orbit','Noor','14:20','Dev','14:30'],
  ['Bluebird','Asha','14:20','Noor','14:20'],
  ['Prism','Asha','14:15','Noor','14:30'],
  ['Mosaic','Asha','14:25','Kabir','14:30']
];
const phases = [
  ['Asha has three more visits. See what happens when she leaves at 14:15.', 'Asha leaves early', 'clock'],
  ['Three visits need new judges. Moving Orbit to Dev frees Noor for Bluebird.', 'Repair schedule', 'swap'],
  ['All 24 visits fit again. The 12 completed reviews stayed in place.', 'Replay example', 'reset']
];

export function Highlights() {
  const [phase,setPhase]=useState(0);
  const [text,label,icon]=phases[phase];
  const count=phase===1?21:24;
  return <div className="highlights">
    <article className="panel example">
      <div className="kicker"><Icon name="swap" size={16}/>Schedule repair</div>
      <h3>When a judge leaves early</h3>
      <p aria-live="polite">{text}</p>
      <div className="move-list" data-phase={phase}>
        <div className="split"><b>Sample event</b><span>{count} of 24 visits scheduled</span></div>
        <div className="track"><i style={{width:100*count/24+'%'}}/></div>
        {moves.map(([team,judge,start,next,time],i)=>{
          const missing=phase===1 && judge==='Asha';
          return <div key={team} className={'move'+(missing?' absent':'')}>
            <b>{team}</b><span></span>
            <div key={phase} style={{animationDelay:i*70+'ms'}}>
              {missing?'Unassigned':phase===2?next:judge} <time>{phase===2?time:start}</time>
            </div>
          </div>;
        })}
      </div>
      <div className="example-actions">
        <button className="primary" onClick={()=>setPhase((phase+1)%3)}>{label}<Icon name={icon} size={16}/></button>
        <a href="#demo" className="full-link">Open demo <Icon name="arrow" size={16}/></a>
      </div>
    </article>
    <article className="panel share">
      <div className="kicker"><Icon name="link" size={16}/>Private links</div>
      <h3>One link per person</h3>
      <p>Send judges and teams their own schedules. Only the organizer needs an account.</p>
      <div className="link-sample" aria-hidden="true">
        <span><Icon name="person"/>Noor</span><Icon name="link"/><span><Icon name="calendar"/>Itinerary</span>
      </div>
    </article>
    <article className="panel updates">
      <div className="kicker"><Icon name="clock" size={16}/>Live updates</div>
      <h3>Everyone sees the change</h3>
      <p>Publish a repair and connected phones show the new visit times.</p>
      <div className="update-sample"><Icon name="check"/><b>Orbit</b> <s>Noor · 14:20</s> <Icon name="arrow" size={15}/>Dev · 14:30</div>
    </article>
  </div>;
}

const roles = [
  {name:'Organizer',icon:'events',url:'#demo',title:'Innovate Expo',copy:'Plan visits, track coverage and approve schedule changes.',
    rows:[['Teams covered','8 of 8'],['Visits scheduled','24 of 24'],['Reviews complete','12 of 24']]},
  {name:'Judge',icon:'person',url:'#demo/judge',title:'Noor’s next visits',copy:'See which table to visit next and record each review.',
    rows:[['Sprout · Table 08','14:15'],['Orbit · Table 01','14:20'],['Pixel · Table 07','14:25']]},
  {name:'Participant',icon:'users',url:'#demo/participant',title:'Team Prism',copy:'Check who is coming to your table and when to be ready.',
    rows:[['Kabir','14:05'],['Asha','14:15'],['Dev','14:20']]}
];

export function Roles() {
  const [index,setIndex]=useState(0);
  const step=delta=>setIndex(i=>(i+delta+roles.length)%roles.length);
  return <section id="roles" className="roles" aria-label="Explore roles" aria-roledescription="carousel"
    onKeyDown={e=>{
      if (e.key==='ArrowRight'||e.key==='ArrowLeft') {
        e.preventDefault();
        e.currentTarget.querySelector('.role-controls button').focus({preventScroll:true});
        step(e.key==='ArrowRight'?1:-1);
      }
    }}>
    <div className="section-title"><span className="kicker">Roles</span><h2>One event, three views</h2></div>
    <div className="role-deck">
      {roles.map(({name,icon,url,title,copy,rows},i)=>{
        const pos=(i-index+3)%3;
        return <article key={name} className={'panel role-card position-'+pos} aria-hidden={pos!==0}>
          <span className={'role-icon tone'+i}><Icon name={icon} size={26}/></span>
          <h3>{name}</h3><p>{copy}</p>
          <div className="mini-portal">
            <strong>{title}</strong>
            {rows.map(([key,value])=><div key={key}><span>{key}</span><b>{value}</b></div>)}
          </div>
          <a tabIndex={pos?-1:0} href={url} className="full-link">View {name.toLowerCase()} demo <Icon name="arrow" size={16}/></a>
          {pos!==0 && <button tabIndex={-1} aria-label={'Show '+name} onClick={()=>setIndex(i)}/>}
        </article>;
      })}
    </div>
    <div className="role-controls">
      <button aria-label="Previous role" onClick={()=>step(-1)}><Icon name="back"/></button>
      <span aria-live="polite">{roles[index].name} · {index+1} / 3</span>
      <button aria-label="Next role" onClick={()=>step(1)}><Icon name="arrow"/></button>
    </div>
  </section>;
}
