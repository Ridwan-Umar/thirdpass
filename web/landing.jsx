import React, { useEffect, useRef, useState } from 'react';
import { Brand, Icon } from './ui.jsx';
import { fixture } from '../examples/benchmark.mjs';
import { Scene } from './scene.jsx';
import { Highlights, Roles } from './highlights.jsx';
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
      <h2>How many visits fit?</h2>
      <p>Start with an hour. Each review takes five minutes.</p>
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

const questions=[
  ['Can I try a schedule before signing up?',<>Yes. Use the <a href="#builder">schedule builder</a> or <a href="#demo">interactive demo</a>. Sign in to save events and share private links.</>],
  ['Do judges and teams need to sign up?', 'Only the organizer needs an account. Judges and teams open their individual links to see their visits. Anyone with a judge link can update that judge’s visits, so share it privately.'],
  ['How do I know if I need more judges?',<>Check the number of unassigned reviews. You can change the judge count or time window in the <a href="#demo/custom">custom schedule</a> to see what fits.</>],
  ['Can I move visits after judging starts?',<>Yes. Preview the changes before you publish. Completed reviews stay put, and teams still meet a different judge each time. You can <a href="#demo">try a repair</a> with eight teams and four judges.</>]
];

function HomeAccount({account,closeNav}) {
  const {user,busy,error}=account;
  const [expanded,setExpanded]=useState(false);
  const trigger=useRef(null);
  const profile=useRef(null);
  useEffect(()=>{
    if (!expanded) return;
    function dismiss(e) {
      if (!profile.current?.contains(e.target)) setExpanded(false);
    }
    document.addEventListener('pointerdown',dismiss);
    document.addEventListener('focusin',dismiss);
    return ()=>{
      document.removeEventListener('pointerdown',dismiss);
      document.removeEventListener('focusin',dismiss);
    };
  },[expanded]);
  return <>
    <a className="dashboard-link" href="#events"><Icon name="events" size={16}/>Dashboard</a>
    <div ref={profile} className="home-profile" onKeyDown={e=>{
      if (e.key==='Escape' && expanded) {
        setExpanded(false);
        trigger.current.focus();
      }
    }}>
      <button ref={trigger} className="profile-toggle" aria-label={'Profile for '+user.name}
        aria-expanded={expanded} aria-controls="profile-panel" onClick={()=>{
          closeNav();
          setExpanded(!expanded);
        }}>
        <span aria-hidden="true">{Array.from(user.name)[0].toUpperCase()}</span>
        <b>{user.name.split(' ')[0]}</b><Icon name="right" size={15}/>
      </button>
      <div className="profile-panel" id="profile-panel" hidden={!expanded}>
        <div><strong>{user.name}</strong><small>{user.email}</small></div>
        <a href="#events"><Icon name="calendar"/>My events</a>
        <button disabled={busy} onClick={()=>account.update('logout')}>
          <Icon name="logout"/>{busy?'Signing out…':'Sign out'}
        </button>
        {error && <div role="alert">{error}</div>}
      </div>
    </div>
  </>;
}

export function Landing({route,account}) {
  const {user}=account;
  const [open,setOpen]=useState(false);
  useEffect(()=>{
    document.getElementById(route)?.scrollIntoView();
    setOpen(false);
  },[route]);
  return <div className="home" onKeyDown={e=>{if(e.key==='Escape')setOpen(false);}}>
    <main>
      <section className="hero">
        <header className="topline">
          <a href="#home" className="signature"><Brand/></a>
          <nav id="home-nav" aria-label="Site" className={open?'expanded':''} onClick={()=>setOpen(false)}>
            <a href="#how">How it works</a><a href="#builder">Schedule builder</a><a href="#roles">Roles</a><a href="#faq">FAQ</a>
          </nav>
          <div className="home-actions">
            {user ? <HomeAccount key={user.id} account={account} closeNav={()=>setOpen(false)}/> :
              user===undefined ? <a href="#events">Open workspace</a> : <>
                <a href="#events">Sign in</a>
                <a className="get-started" href="#signup"><i><Icon name="right" size={15}/></i>Get started</a>
              </>}
            <button className="menu" aria-label="Site menu" aria-expanded={open} aria-controls="home-nav" onClick={()=>setOpen(!open)}><Icon name={open?'close':'menu'}/></button>
          </div>
        </header>
        <div className="hero-copy">
          <h1>Hackathon<br/><svg viewBox="0 0 90 88" aria-hidden="true">
            {[2,1,0].map(i=><path key={i} transform={'translate(0 '+i*13+')'} stroke="currentColor" strokeWidth="1.35"
              fill={i===1?'#ff883e':'#fffcf6'} d="M5 25 39 5Q45 2 51 5L85 25Q91 29 85 33L51 53Q45 56 39 53L5 33Q-1 29 5 25Z"/>)}
            <path d="M36 28l8 5 12-9" stroke="currentColor" strokeWidth="3" fill="none"/>
          </svg> judging,<br/>on time.</h1>
          <div className="hero-links">
            <a href="#demo"><i><Icon name="right" size={16}/></i>Try the demo</a>
            <a href="#builder">Build a schedule <Icon name="arrow" size={17}/></a>
          </div>
          <p>Match judges to teams, share visit times and adjust the schedule when a judge leaves early.</p>
        </div>
        <Scene/>
      </section>
      <section id="how" className="feature-section">
        <div className="section-title"><h2>Plan the judging<br/>rounds.</h2><span>/ 01 &nbsp; How it works</span></div>
        <Planner/>
        <Highlights/>
      </section>
      <Roles/>
      <section id="faq"><h2>Before the event.</h2>
        <div>{questions.map(([q,a])=><details key={q}><summary>{q}<Icon name="plus"/></summary><p>{a}</p></details>)}</div>
      </section>
      <section className="closing">
        <h2>Set up your event.</h2>
        <a className="primary" href={user?'#events/new':'#signup'}>Create an event <Icon name="arrow"/></a>
      </section>
    </main>
    <footer><a href="#home"><Brand/></a><a href="#demo">Interactive demo</a><a href="#events">{user===null?'Organizer sign-in':'Organizer workspace'}</a></footer>
  </div>;
}
