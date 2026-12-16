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
  ['Three teams are still waiting for her. See which visits need to move.', 'Asha leaves early', 'clock'],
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
      <h3>Asha has to leave at 14:15.</h3>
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
      <h3>Share a personal timetable.</h3>
      <p>Send judges and teams their own schedules. Only the organizer needs an account.</p>
      <div className="link-sample" aria-hidden="true">
        <span><Icon name="person"/>Noor</span><Icon name="link"/><span><Icon name="calendar"/>Itinerary</span>
      </div>
    </article>
    <article className="panel updates">
      <div className="kicker"><Icon name="clock" size={16}/>Live updates</div>
      <h3>Change the time once.</h3>
      <p>Once you publish, judges and teams see the new time on their phones.</p>
      <div className="update-sample"><Icon name="check"/><b>Orbit</b> <s>Noor · 14:20</s> <Icon name="arrow" size={15}/>Dev · 14:30</div>
    </article>
  </div>;
}

const roles = [
  {name:'Organizer',art:'calendar',url:'#demo',title:'Innovate Expo',copy:'Build the timetable and decide which visits to move.',
    rows:[['Teams covered','8 of 8'],['Visits scheduled','24 of 24'],['Reviews complete','12 of 24']]},
  {name:'Judge',art:'medal',url:'#demo/judge',title:'Noor’s next visits',copy:'Find your next table and mark visits complete.',
    rows:[['Sprout · Table 08','14:15'],['Orbit · Table 01','14:20'],['Pixel · Table 07','14:25']]},
  {name:'Participant',art:'pass',url:'#demo/participant',title:'Team Prism',copy:'See who will review your project and when to expect them.',
    rows:[['Kabir','14:05'],['Asha','14:15'],['Dev','14:20']]}
];

export function Roles() {
  const [index,setIndex]=useState(0);
  const step=delta=>setIndex(i=>(i+delta+roles.length)%roles.length);
  return <section id="roles" className="roles" aria-label="Explore roles" aria-roledescription="carousel"
    onKeyDown={e=>{
      if (matchMedia('(max-width:760px)').matches && (e.key==='ArrowRight'||e.key==='ArrowLeft')) {
        e.preventDefault();
        e.currentTarget.querySelector('.role-controls button').focus({preventScroll:true});
        step(e.key==='ArrowRight'?1:-1);
      }
    }}>
    <div className="section-title"><h2>Who’s at<br/>the event?</h2><span>/ 02 &nbsp; Roles</span></div>
    <div className="role-deck">
      {roles.map(({name,art,url,title,copy,rows},i)=>
        <article key={name} className={'role-card'+(i===index?' selected':'')}>
          <span className="role-number" aria-hidden="true">/ 0{i+1}</span>
          <div className="role-face">
            <img src={'/'+art+'.webp'} width="504" height="448" alt="" loading="lazy"/>
            <h3>{name}</h3>
            <p>{copy}</p>
          </div>
          <div className="mini-portal">
            <strong>{title}</strong>
            {rows.map(([key,value])=><div key={key}><span>{key}</span><b>{value}</b></div>)}
          </div>
          <a href={url} className="full-link">View {name.toLowerCase()} demo <Icon name="arrow" size={16}/></a>
        </article>)}
    </div>
    <div className="role-controls">
      <button aria-label="Previous role" onClick={()=>step(-1)}><Icon name="back"/></button>
      <span aria-live="polite">{roles[index].name} · {index+1} / 3</span>
      <button aria-label="Next role" onClick={()=>step(1)}><Icon name="arrow"/></button>
    </div>
  </section>;
}
