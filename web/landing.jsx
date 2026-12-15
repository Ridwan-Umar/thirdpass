import React, { useEffect, useState } from 'react';
import { Brand, Icon, ThemeSwitch } from './ui.jsx';
import { fixture } from '../examples/benchmark.mjs';
import './landing.css';

function Count({label,max,value,onChange}) {
  return <div className="stepper">
    <span>{label}</span>
    <div>
      <button aria-label={'Decrease '+label} disabled={value<=1} onClick={()=>onChange(value-1)}><Icon name="minus" size={16}/></button>
      <input type="number" aria-label={label} min={1} max={max} value={value} onChange={e=>{
        const v=e.target.value;
        if (v==='') onChange('');
        else if (Number.isInteger(+v)) onChange(Math.min(max,Math.max(1,+v)));
      }} onBlur={()=>{if (!value) onChange(1);}}/>
      <button aria-label={'Increase '+label} disabled={value>=max} onClick={()=>onChange(Number(value)+1)}><Icon name="plus" size={16}/></button>
    </div>
  </div>;
}

function Planner() {
  const [teams,setTeams] = useState(8);
  const [judges,setJudges] = useState(4);
  const [reviews,setReviews] = useState(3);
  const {schedule}=fixture(teams||1,judges||1,12,reviews||1);
  const {visits,requested}=schedule;
  const missing=requested-visits.length;
  const names=Array.from({length:Math.min(4,judges||1)},(_,i)=>'Judge '+(i+1));
  const times=['14:00','14:05','14:10','14:15'];
  return <section id="builder" className="planner panel" aria-label="Schedule preview">
    <div className="planner-settings">
      <div className="kicker"><Icon name="grid" size={16}/>Schedule builder</div>
      <h2>Try your numbers</h2>
      <p>One hour of judging, five minutes per visit.</p>
      <Count label="Teams" max={180} value={teams} onChange={setTeams}/>
      <Count label="Judges" max={24} value={judges} onChange={setJudges}/>
      <Count label="Reviews per team" max={5} value={reviews} onChange={setReviews}/>
      <a className="full-link" href={'#demo/custom?teams='+(teams||1)+'&judges='+(judges||1)+'&reviews='+(reviews||1)}>Open full schedule <Icon name="arrow"/></a>
    </div>
    <div className="preview-grid">
      <div className="split"><h3><Icon name="calendar" size={20}/>Schedule preview</h3>
        <span role="status" className={'badge '+(missing?'short':'covered')}>{visits.length} of {requested} visits scheduled</span></div>
      <div className="roster-scroll" tabIndex={0} aria-label="First twenty minutes">
        <table><thead><tr><th>Time</th>{names.map((name,i)=><th key={name}><i className={'tone'+i}/>{name}</th>)}</tr></thead>
          <tbody>{times.map(time=><tr key={time}><th>{time}</th>{names.map((name,i)=>{
            const v=visits.find(row=>row.start===time && row.judge===name);
            return <td key={name}><span className={v?'tone'+i:''}>{v?v.team:'Free'}</span></td>;
          })}</tr>)}</tbody></table>
      </div>
      <small>{missing ? (judges<reviews ? 'Add judges so every review has a different judge.' : 'Add judges or allow more time in the full schedule.') :
        'First 20 minutes'+(judges>4?' · Showing 4 of '+judges+' judges':'')+' · Each team meets a different judge for every review.'}</small>
    </div>
  </section>;
}

const steps=[
  ['calendar','Set up the event','Enter the judging window and review count, then add names or import a CSV.'],
  ['users','Share personal schedules','Send each judge and team a private link. They can see their next visit on a phone.'],
  ['swap','Adjust on the day','If a judge leaves, preview new assignments before publishing them. Completed visits stay in place.']
];
const questions=[
  ['Can I try ThirdPass without an account?',<>Yes. Use the <a href="#builder">schedule builder</a> or <a href="#demo">interactive demo</a>. Sign in to save events and share private links.</>],
  ['Do judges and teams need to sign up?', 'Only the organizer needs an account. Judges and teams open their individual links to see their visits. Anyone with a judge link can update that judge’s visits, so share it privately.'],
  ['What if there aren’t enough slots?',<>The schedule shows missing reviews. You can change the judge count or time window in the <a href="#demo/custom">custom schedule</a> to see what fits.</>],
  ['What happens when a judge leaves early?',<>ThirdPass looks for new slots without repeating judges or double-booking teams. You can <a href="#demo">try a repair</a> with eight teams and four judges.</>]
];

export function Landing({route}) {
  const [open,setOpen]=useState(false);
  useEffect(()=>{
    document.getElementById(route)?.scrollIntoView();
    setOpen(false);
  },[route]);
  return <div className="home" onKeyDown={e=>{if(e.key==='Escape')setOpen(false);}}>
    <header><div className="topline">
      <a href="#home"><Brand/></a>
      <nav id="home-nav" aria-label="Site" className={open?'expanded':''} onClick={()=>setOpen(false)}>
        <a href="#how">How it works</a><a href="#builder">Schedule builder</a><a href="#faq">FAQ</a>
      </nav>
      <div className="home-actions"><ThemeSwitch/><a href="#events">Sign in</a>
        <a className="primary" href="#signup">Get started <Icon name="arrow" size={17}/></a>
        <button className="menu" aria-label="Site menu" aria-expanded={open} aria-controls="home-nav" onClick={()=>setOpen(!open)}><Icon name={open?'close':'menu'}/></button>
      </div>
    </div></header>
    <main>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><Icon name="spark" size={16}/>For hackathons &amp; project expos</div>
          <h1>Every team judged.<br/><em>Right on time.<svg aria-hidden="true" viewBox="0 0 380 20" preserveAspectRatio="none">
            <path d="M3 16Q130 -5 375 9Q219 5 10 20Z" fill="currentColor"/></svg></em></h1>
          <p>Build a judging schedule, share live itineraries and reassign visits when a judge leaves early.</p>
          <div className="hero-links"><a className="primary" href="#signup">Create an event <Icon name="arrow"/></a>
            <a className="outline" href="#demo"><Icon name="play" size={20}/>Try live demo</a></div>
        </div>
        <img src="/expo.webp" width="1402" height="1122" fetchPriority="high" alt="A judge visits a team presenting a robot at a three-booth project expo."/>
      </section>
      <Planner/>
      <section id="how" className="walkthrough"><h2>How it works</h2>
        <div>{steps.map(([icon,title,copy])=><article key={icon}><Icon name={icon} size={26}/><h3>{title}</h3><p>{copy}</p></article>)}</div>
        <a className="full-link" href="#demo">Try a schedule repair <Icon name="arrow"/></a>
      </section>
      <section id="faq"><h2>Frequently asked questions</h2>
        <div>{questions.map(([q,a])=><details key={q}><summary>{q}<Icon name="plus"/></summary><p>{a}</p></details>)}</div>
      </section>
    </main>
    <footer><a href="#home"><Brand/></a><a href="#demo">Interactive demo</a><a href="#events">Organizer sign-in</a></footer>
  </div>;
}
