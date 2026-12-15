import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import './workspace.css';
import { Events } from './events.jsx';
import { Portal } from './portals.jsx';
import { Landing } from './landing.jsx';
import { Brand, Icon, Loading, ThemeSwitch } from './ui.jsx';
import { DemoSection } from './scenarios.jsx';

import { SignIn, useAccount } from './auth.jsx';

function App() {
  const [route, setRoute] = useState(() => location.hash.slice(1));
  useEffect(() => {
    const change = () => {setRoute(location.hash.slice(1)); if (!['#how','#builder','#faq'].includes(location.hash)) window.scrollTo(0,0);};
    window.addEventListener('hashchange',change);
    return () => window.removeEventListener('hashchange',change);
  }, []);
  const portal = location.pathname === '/portal-app' || route.startsWith('access/');
  const finalRound = route==='demo/final-round' || route==='rehearsal';
  const custom = route.split('?')[0]==='demo/custom';
  const demo = route==='demo' || custom || finalRound;
  const home = ['', 'home', 'how', 'builder', 'faq'].includes(route);
  const account = useAccount(!portal && !demo && !home);
  useEffect(()=>{
    if (portal) return;
    document.title = 'ThirdPass · '+(home?'Hackathon judging scheduler':demo?'Interactive demo':'Organizer workspace');
  },[home,demo,portal]);
  if (portal) return <Portal route={route}/>;
  if (home) return <Landing route={route}/>;
  const {user} = account;
  return <><header><div className="bar"><a href="#home"><Brand/></a>
    <nav aria-label="Organizer workspace">
      <a href="#events" aria-current={!demo ? 'page' : undefined}><Icon name="events"/>Events</a>
      <a href="#demo" aria-current={demo ? 'page' : undefined}><Icon name="play"/>Demo</a>
    </nav>
    <div className="bar-end"><ThemeSwitch/>{!demo && user && <div className="account">
      <span className="avatar tone0">{user.name[0].toUpperCase()}</span><b title={user.email}>{user.name}</b>
      <button disabled={account.busy} onClick={()=>account.update('logout')}>Sign out</button>
    </div>}{demo && <a className="primary demo-cta" href="#events">Open workspace<Icon name="arrow" size={16}/></a>}</div>
  </div></header>
  {!demo && user && account.error && <div className="auth-error" role="alert">{account.error}</div>}
  {demo ? <DemoSection custom={custom} query={route.split('?')[1]} finalRound={finalRound}
    example={typeof SAMPLE_EXPO==='undefined' ? undefined : SAMPLE_EXPO}/> :
    user===undefined ? <main><Loading>Opening workspace…</Loading></main> :
    !user ? <SignIn key={route} account={account} register={route==="signup"}/> :
    <Events key={user.id} route={route==='signup' ? 'events/new' : route.startsWith('events/') ? route : 'events'}/>}</>;
}

createRoot(document.getElementById('root')).render(<App/>);
