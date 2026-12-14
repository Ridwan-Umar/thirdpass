import React, { useEffect, useState } from 'react';
import { Brand, Badge, Icon, stateOf, dateLabel, Progress } from './ui.jsx';
import { useLiveView } from './use-live-view.jsx';

export function AccessLinks({eventId}) {
  const [response,setResponse] = useState(null);
  const [error,setError] = useState('');
  const [attempt,setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const res = await fetch('/api/events/'+eventId+'/links',{signal:controller.signal,cache:'no-store'});
        if (!res.ok) throw new Error('Could not open the access links.');
        setResponse(await res.json());
        setError('');
      } catch (err) { if (!controller.signal.aborted) setError(err.message); }
    }
    load();
    return () => controller.abort();
  },[eventId,attempt]);
  const origin = response?.origin || location.origin;
  const local = ['localhost','127.0.0.1','[::1]'].includes(new URL(origin).hostname);
  return <details className="panel access-links"><summary>Judge and team links</summary>
    {response && <p className="notice">{local
      ? 'These links work only on this device. Open a judge and a participant in separate tabs to rehearse.'
      : 'Give each person only their own link.'} Judge links can record completed visits.</p>}
    {error ? <p role="alert">{error} <button onClick={() => setAttempt(n=>n+1)}>Retry</button></p> :
      response?.links.map(link => <div className="access-row" key={link.token}>
        <span>{link.name} <small>{link.role === 'team' ? 'Participant' : 'Judge'}</small></span>
        <a target="_blank" rel="noopener noreferrer" href={new URL('/portal-app#access/'+link.token,origin).href}
          aria-label={'Open '+link.role+' link for '+link.name}>Open link ↗</a>
      </div>)}
  </details>;
}

const storageKey = 'thirdpass-portal';
function remembered() {
  try { return localStorage.getItem(storageKey) || ''; } catch { return ''; }
}

function Itinerary({token}) {
  const {data,error,refresh} = useLiveView('/api/events/portal',token);
  const [saving,setSaving] = useState(false);
  const [problem,setProblem] = useState('');
  const [saved,setSaved] = useState(() => remembered() === token);
  async function update(visit, action) {
    setSaving(true);
    setProblem('');
    try {
      const response = await fetch('/api/events/portal/visits/'+visit.id+'/'+action,{
        method:'POST', headers:{Authorization:'Bearer '+token}
      });
      if (!response.ok) throw new Error('Could not update this visit. Refresh and try again.');
      await refresh();
    } catch (err) { setProblem(err.message); }
    finally { setSaving(false); }
  }
  function remember() {
    try {
      if (saved) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey,token);
      setSaved(!saved);
    } catch { setProblem('This browser could not save the link on this device.'); }
  }
  if (!data || error) return <main className="portal"><section className="panel" role="status">
    {error || 'Loading your visits…'} {error && <button onClick={refresh}>Retry</button>}</section></main>;
  return <ItineraryView {...{data,update,saving,problem,saved,remember}}/>;
}

export function ItineraryView({data,update,saving,problem,saved,remember}) {
  const {visits,event,role,name,tableNumber} = data;
  const judge = role === 'judge';
  const done = visits.filter(v=>v.completedAt).length;
  const next = visits.find(v=>v.startedAt && !v.completedAt) || visits.find(v=>!v.completedAt);
  const target = judge ? visits.length : event.reviews;
  return <main className="portal events"><div className="intro"><p className="kicker">{event.name} / {judge ? 'Judge' : 'Participant'}</p>
    <h1>{name}</h1><p>{dateLabel(event.date)}{!judge && ' · Table '+tableNumber}</p></div>
    <section className="panel next-card"><h2><Icon name="clock"/>{judge ? 'Your next visit' : 'Your next judge'}</h2>
      {next ? <><strong className="next-name">{judge ? next.team : next.judge}</strong>
        <p>{next.start}–{next.end} · Table {next.tableNumber} · Visit {next.round}</p>
        {next.delayedAt && <p className="notice warning" role="status">Judge reported a delay. The assigned time is shown above.</p>}
        {next.startedAt && <p className="notice" role="status">Visit in progress</p>}
        {judge && update && <div className="actions">
          {!next.startedAt && <button className="primary" disabled={saving} onClick={() => update(next,'start')}>Start visit</button>}
          <button className={next.startedAt ? 'primary' : ''} disabled={saving} onClick={() => update(next,'complete')}>Mark complete</button>
          <button disabled={saving || Boolean(next.delayedAt)} onClick={() => update(next,'delay')}>Report delay</button></div>}</> :
        <p>{!event.scheduled ? 'Waiting for the organizer to generate a schedule.' :
          visits.length ? 'All scheduled visits are complete.' : 'No visits have been assigned.'}</p>}
      {problem && <p role="alert">{problem}</p>}
    </section>
    <section className="panel"><h2>Visit progress</h2><p aria-live="polite"><strong>{done} of {target}</strong> reviews complete</p>
      <Progress done={done} total={target}/>
      {!judge && event.scheduled && visits.length < target && <p>{target-visits.length} requested reviews still need a slot.</p>}
      <ol className="itinerary">{visits.map(v => <li key={v.id}><span><b>{judge ? v.team : v.judge}</b><small>{v.start}–{v.end} · Table {v.tableNumber}</small></span>
        <Badge>{stateOf(v)}</Badge></li>)}</ol>
    </section>
    {remember && <button onClick={remember}>{saved ? 'Forget link on this device' : 'Remember link on this device'}</button>}
  </main>;
}

export function Portal({route}) {
  const token = route.startsWith('access/') ? route.slice(7) : remembered();
  useEffect(() => {
    const oldTitle = document.title;
    document.title = 'My visits · ThirdPass';
    const manifest = document.createElement('link');
    manifest.rel = 'manifest';
    manifest.href = '/portal.webmanifest';
    document.head.appendChild(manifest);
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/portal-worker.js',{scope:'/portal-app'}).catch(() => {});
    return () => {
      manifest.remove();
      document.title = oldTitle;
    };
  },[]);
  return <><header><div className="bar"><Brand/></div></header>
    {token ? <Itinerary key={token} token={token}/> : <main className="portal"><h1>Open your event link</h1><p>Use the judge or participant link your organizer gave you.</p></main>}</>;
}
