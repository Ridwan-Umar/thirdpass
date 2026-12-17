import React, { useEffect, useRef, useState } from 'react';
import { Icon } from './ui.jsx';

const endpoint = '/api/events/auth/';
const channel = typeof BroadcastChannel==='function' ? new BroadcastChannel('thirdpass-account') : null;

export function useAccount(enabled, home) {
  const [user,setUser] = useState();
  const [error,setError] = useState('');
  const [canRetry,setCanRetry] = useState(false);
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
      if (response.status>=500) throw new Error('The organizer workspace is temporarily unavailable. Try again in a moment.',{cause:'unavailable'});
      const data = response.status===204 ? {} : await response.json();
      if (id!==sequence.current) return;
      if (!response.ok && !(checking && response.status===401)) throw new Error(data.error || 'Please try again.');
      setUser(data.user || null);
      setError('');
      if (!checking) {
        channel?.postMessage('changed');
        if (action==='logout' && !home) location.hash='events';
      }
    } catch (err) {
      if (id!==sequence.current) return;
      if (checking) setUser(null);
      setCanRetry(checking || err.cause==='unavailable' || err instanceof TypeError || err instanceof SyntaxError);
      setError(err instanceof TypeError || err instanceof SyntaxError
        ? 'Could not reach the server. Check your connection and try again.' : err.message);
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
    return ()=>{
      window.removeEventListener('focus',check);
      channel?.removeEventListener('message',check);
    };
  },[enabled,home]);
  // Avoid keeping the API awake for visitors browsing the public homepage.
  useEffect(()=>{
    if (!enabled || (home && !user)) return;
    const timer = setInterval(()=>update(),60000);
    return ()=>clearInterval(timer);
  },[enabled,home,user?.id]);
  return {user,busy,error,canRetry,update,clear:()=>setError('')};
}

export function SignIn({account,register}) {
  const [create,setCreate] = useState(register);
  const [visible,setVisible] = useState(false);
  function submit(e) {
    e.preventDefault();
    account.update(create?'register':'login',Object.fromEntries(new FormData(e.currentTarget)));
  }
  return <main className="welcome">
    <section className="pitch">
      <img src="/stopwatch.webp" width="1100" height="1100" alt=""/>
      <h2>See how a schedule<br/>changes in real time.</h2>
      <a href="#demo"><Icon name="play"/>Explore a sample event</a>
    </section>
    <section className="credentials">
      <span className="kicker"><Icon name="shield" size={16}/>Organizer access</span>
      <h1>{create?'Create an account':'Sign in'}</h1>
      <p>{create?'Save your first roster and share individual schedules.':'Continue planning your next judging session.'}</p>
      {account.error && <p role="alert">{account.error} {account.canRetry && <button type="button" className="text-action"
        disabled={account.busy} onClick={()=>{account.clear();account.update();}}>Retry connection</button>}</p>}
      <form onSubmit={submit}>
        {create && <label>Full name<input placeholder="Your name" required name="name" autoComplete="name" maxLength={80}/></label>}
        <label>Email<input placeholder="you@example.com" required type="email" name="email" autoComplete="username" maxLength={254}/></label>
        <label htmlFor="password">Password</label>
        <div className="password">
          <input placeholder={create?'At least 12 characters':'Enter your password'} required type={visible?'text':'password'} name="password" id="password" minLength={12} maxLength={128}
            autoComplete={create?'new-password':'current-password'}/>
          <button type="button" aria-pressed={visible} onClick={()=>setVisible(!visible)} aria-label={visible?'Hide password':'Show password'}><Icon name={visible?'shield':'eye'}/></button>
        </div>
        {create && <small>Use at least 12 characters.</small>}
        <button className="primary" disabled={account.busy}>{account.busy?'Please wait…':create?'Create account':'Sign in'}</button>
      </form>
      <p>{create?'Already have an account?':'New to ThirdPass?'} <button className="switch" disabled={account.busy}
        onClick={()=>{account.clear();setVisible(false);setCreate(!create);}}>{create?'Sign in':'Create account'}</button></p>
    </section>
  </main>;
}
