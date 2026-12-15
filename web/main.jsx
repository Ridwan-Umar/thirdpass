import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import { Events } from './events.jsx';
import { Portal } from './portals.jsx';
import { Brand, Icon } from './ui.jsx';
import { DemoSection } from './scenarios.jsx';

import { SignIn, useAccount } from './auth.jsx';

function App() {
  const [route, setRoute] = useState(() => location.hash.slice(1));
  useEffect(() => {
    const change = () => {setRoute(location.hash.slice(1)); window.scrollTo(0,0);};
    window.addEventListener('hashchange',change);
    return () => window.removeEventListener('hashchange',change);
  }, []);
  const portal = location.pathname === '/portal-app' || route.startsWith('access/');
  const finalRound = route==='demo/final-round' || route==='rehearsal';
  const demo = route==='demo' || route==='demo/custom' || finalRound;
  const account = useAccount(!portal && !demo);
  if (portal) return <Portal route={route}/>;
  const {user} = account;
  return <><header><div className="bar"><a href="#events"><Brand/></a>
    <nav aria-label="Organizer workspace">
      <a href="#events" aria-current={!demo ? 'page' : undefined}><Icon name="events"/>Events</a>
      <a href="#demo" aria-current={demo ? 'page' : undefined}><Icon name="play"/>Demo</a>
    </nav>
    {!demo && user && <div className="account">
      <span className="avatar tone0">{user.name[0].toUpperCase()}</span><b title={user.email}>{user.name}</b>
      <button disabled={account.busy} onClick={()=>account.update('logout')}>Sign out</button>
    </div>}
  </div></header>
  {!demo && account.error && <div className="auth-error" role="alert">{account.error}</div>}
  {demo ? <DemoSection custom={route==='demo/custom'} finalRound={finalRound}
    example={typeof SAMPLE_EXPO==='undefined' ? undefined : SAMPLE_EXPO}/> :
    user===undefined ? <main className="intro" role="status">Opening workspace…</main> :
    !user ? <SignIn account={account}/> :
    <Events key={user.id} route={route.startsWith('events/') ? route : 'events'}/>}</>;
}

createRoot(document.getElementById('root')).render(<App/>);
