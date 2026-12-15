import React, { useEffect, useRef, useState } from 'react';
import { Icon } from './ui.jsx';

const endpoint = '/api/events/auth/';
const channel = typeof BroadcastChannel==='function' ? new BroadcastChannel('thirdpass-account') : null;

export function useAccount(enabled) {
  const [user,setUser] = useState();
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const submitting = useRef(false);
  const sequence = useRef(0);

  async function update(action='session', fields) {
    const checking = action==='session';
    if (submitting.current) return;
    submitting.current = !checking;
    const id = ++sequence.current;
    if (!checking) setBusy(true);
    try {
      const response = await fetch(endpoint+action,checking ? {cache:'no-store'} : {
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(fields)
      });
      const data = response.status===204 ? {} : await response.json();
      if (id!==sequence.current) return;
      if (!response.ok && !(checking && response.status===401)) throw new Error(data.error || 'Please try again.');
      setUser(data.user || null);
      setError('');
      if (!checking) {
        channel?.postMessage('changed');
        if (action==='logout') location.hash='events';
      }
    } catch (err) {
      if (id!==sequence.current) return;
      if (checking) setUser(null);
      setError(err.message);
    } finally {
      if (id===sequence.current) { submitting.current=false; setBusy(false); }
    }
  }
  useEffect(()=>{
    if (!enabled) return;
    const check = () => update();
    check();
    window.addEventListener('focus',check);
    channel?.addEventListener('message',check);
    const timer = setInterval(check,60000);
    return ()=>{
      clearInterval(timer);
      window.removeEventListener('focus',check);
      channel?.removeEventListener('message',check);
    };
  },[enabled]);
  return {user,busy,error,update,clear:()=>setError('')};
}

export function SignIn({account}) {
  const [create,setCreate] = useState(false);
  const [visible,setVisible] = useState(false);
  function submit(e) {
    e.preventDefault();
    account.update(create?'register':'login',Object.fromEntries(new FormData(e.currentTarget)));
  }
  return <main className="welcome">
    <section className="pitch">
      <div className="kicker"><Icon name="calendar"/>Project expo judging</div>
      <h2>Keep every team<br/>on schedule.</h2>
      <p>Match teams with judges, track reviews and reassign visits when plans change.</p>
      <div className="sample-board" aria-hidden="true">
        <div className="split"><b>Innovate Expo</b><span>Sample schedule</span></div>
        <div className="mini-grid">
          <span/><b>Asha</b><b>Kabir</b><b>Noor</b>
          <time>14:10</time><b>Orbit</b><b>Pixel</b><b>Prism</b>
          <time>14:15</time><i>Away</i><b>Vector</b><b>Bluebird</b>
          <time>14:20</time><i>Away</i><b>Sprout</b><b>Mosaic</b>
        </div>
      </div>
      <a href="#demo"><Icon name="play"/>Try the interactive demo</a>
    </section>
    <section className="credentials">
      <span className="kicker"><Icon name="shield" size={16}/>Organizer workspace</span>
      <h1>{create?'Create an account':'Sign in'}</h1>
      <p>{create?'Set up a private library for your events.':'Open your events and judging schedules.'}</p>
      <form onSubmit={submit}>
        {create && <label>Full name<input required name="name" autoComplete="name" maxLength={80}/></label>}
        <label>Email<input required type="email" name="email" autoComplete="username" maxLength={254}/></label>
        <label htmlFor="password">Password</label>
        <div className="password">
          <input required type={visible?'text':'password'} name="password" id="password" minLength={12} maxLength={128}
            autoComplete={create?'new-password':'current-password'}/>
          <button type="button" aria-pressed={visible} onClick={()=>setVisible(!visible)}>{visible?'Hide':'Show'}</button>
        </div>
        {create && <small>Use at least 12 characters.</small>}
        <button className="primary" disabled={account.busy}>{account.busy?'Please wait…':create?'Create account':'Sign in'}</button>
      </form>
      <p>{create?'Already registered?':'New to ThirdPass?'} <button className="switch" disabled={account.busy}
        onClick={()=>{account.clear();setVisible(false);setCreate(!create);}}>{create?'Sign in':'Create account'}</button></p>
    </section>
  </main>;
}
