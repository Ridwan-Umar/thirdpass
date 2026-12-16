import { Loading, Icon } from './ui.jsx';
import React, { useEffect, useState } from 'react';
import { validateEvent, validateRoster } from '../src/event-input.mjs';
import { importRoster } from '../src/roster-csv.mjs';
import { Library } from './library.jsx';
import { Board, Heading, Stats } from './board.jsx';
import { AccessLinks } from './portals.jsx';
import { useLiveView } from './use-live-view.jsx';
import { Recovery } from './recovery.jsx';
import { Simulation } from './simulation.jsx';
import { benchmarkEvent } from '../examples/benchmark.mjs';

async function request(path, options) {
  const response = await fetch('/api/events' + path, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Could not load events.');
  return data;
}

function Roster({ rows, start, end, remove }) {
  return <div className="roster-scroll"><table><caption>Roster · {rows.filter(r => r.type === 'team').length} teams · {rows.filter(r => r.type === 'judge').length} judges</caption>
    <thead><tr><th>Name</th><th>Role</th><th>Availability</th>{remove && <th aria-label="Remove row"/>}</tr></thead>
    <tbody>{rows.map((row, i) => <tr key={row.type + '/' + row.name}><th scope="row">{row.name}</th><td>{row.type}</td>
      <td>{row.type === 'judge' ? (row.from || start) + ' – ' + (row.until || end) : 'Full event'}</td>
      {remove && <td><button type="button" className="text-action" aria-label={'Remove ' + row.name} onClick={() => remove(i)}>Remove</button></td>}</tr>)}</tbody>
  </table></div>;
}

function EventSchedule({ event }) {
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [revision,setRevision] = useState(0);
  const path = '/' + event.id + '/schedule';
  const {data,error,refresh} = useLiveView('/api/events'+path);
  const schedule = data?.schedule;
  async function generate() {
    setBusy(true);
    setActionError('');
    try {
      await request(path, { method:'POST' });
      await refresh();
    } catch (err) { setActionError(err.message); }
    finally { setBusy(false); }
  }
  return <section className="event-schedule">
    {actionError && <p role="alert" className="notice warning">{actionError}</p>}
    {error ? <div role="alert">{error} <button onClick={refresh}>Retry</button></div>
      : busy || !data ? <Loading>{busy?'Generating schedule…':'Opening schedule…'}</Loading>
      : !schedule ? <div className="panel"><h2>Judging schedule</h2>
        <p>Match each team with up to {event.reviews} different judges from {event.start} to {event.end}.</p>
        <div className="actions"><button className="primary" onClick={generate}>Generate schedule</button></div></div>
      : <>
        <Stats event={event} schedule={schedule}/>
        {schedule.shortfalls.length>0 && <details className="notice warning"><summary>{schedule.shortfalls.length} {schedule.shortfalls.length===1?'team needs':'teams need'} more reviews</summary>
          <ul>{schedule.shortfalls.map(row=><li key={row.team}>{row.team} · {row.assigned} scheduled · {row.missing} missing</li>)}</ul></details>}
        <Recovery event={event} schedule={schedule} refresh={refresh} onPublished={()=>setRevision(r=>r+1)}/>
        <Simulation event={event} schedule={schedule} refresh={refresh}/>
        <Board key={revision} event={event} schedule={schedule}/>
      </>}
  </section>;
}

const template = 'data:text/csv;charset=utf-8,' + encodeURIComponent('type,name,from,until\r\nteam,Team 01,,\r\njudge,Asha,,\r\n');

function NewEvent({example}) {
  const [form, setForm] = useState(() => {
    const id = crypto.randomUUID();
    if (!example) return { id, name: '', date: '', start: '14:00', end: '17:00', minutes: 5, reviews: 3 };
    const {roster,...fields} = example;
    const now = new Date();
    const date = new Date(now.getTime() - now.getTimezoneOffset()*60000).toISOString().slice(0,10);
    return { id, date, ...fields };
  });
  const [rows, setRows] = useState(example?.roster ?? []);
  const [draft, setDraft] = useState({ type: 'team', name: '', from: '', until: '' });
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  function update(key, value) { setForm(old => ({ ...old, [key]: value })); }
  function append(entries) {
    const combined = [...rows, ...entries];
    validateRoster(combined, form.start, form.end);
    setRows(combined);
    setProblem('');
  }
  function addRow() {
    try {
      append([{ ...draft, name: draft.name.trim() }]);
      setDraft({ type: draft.type, name: '', from: '', until: '' });
    } catch (error) { setProblem(error.message); }
  }
  async function upload(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      if (file.size > 2 * 1024 * 1024) throw new Error('Choose a CSV smaller than 2 MB.');
      append(importRoster(await file.text(), form.start, form.end));
    } catch (error) { setProblem(error.message); }
    finally { setBusy(false); }
  }
  async function save(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      if (draft.name.trim()) throw new Error('Click Add row to include the name you entered, or clear it before saving.');
      const event = validateEvent({ ...form, roster: rows });
      await request('', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(event) });
      location.hash = 'events/' + event.id;
    } catch (error) { setProblem(error.message); }
    finally { setBusy(false); }
  }
  return <main className="events"><div className="intro"><a href="#events">← Events</a><h1>Create event</h1><p>Set the judging window, then add your teams and judges.</p></div>
    {example && <p className="notice">This draft includes eight teams and four judges. Save it and generate the schedule to test a departure at 14:15.</p>}
    <form onSubmit={save}><fieldset disabled={busy} className="event-fields">
      <section className="panel"><h2><span>01</span> Event details</h2><div className="form-grid">
        <label className="wide">Event name<input required maxLength={120} value={form.name} onChange={e => update('name', e.target.value)}/></label>
        {[['date','Date','date'],['start','Judging starts','time'],['end','Judging deadline','time'],['minutes','Minutes per visit','number'],['reviews','Reviews per team','number']].map(([key,label,type]) =>
          <label key={key}>{label}<input required type={type} min={type === 'number' ? 1 : undefined} value={form[key]}
            onChange={e => update(key, type === 'number' && e.target.value ? Number(e.target.value) : e.target.value)}/></label>)}
      </div></section>
      <section className="panel"><h2><span>02</span> Teams and judges</h2>
        <div className="form-grid"><label>Role<select value={draft.type} onChange={e => setDraft({type:e.target.value,name:draft.name,from:'',until:''})}><option value="team">Team</option><option value="judge">Judge</option></select></label>
          <label>{draft.type === 'team' ? 'Team name' : 'Judge name'}<input maxLength={120} value={draft.name} onChange={e => setDraft({...draft,name:e.target.value})}/></label>
          {draft.type === 'judge' && [['from','Available from',form.start],['until','Available until',form.end]].map(([key,label,fallback]) =>
            <label key={key}>{label}<input type="time" value={draft[key] || fallback} onChange={e => setDraft({...draft,[key]:e.target.value})}/></label>)}</div>
        <div className="actions"><button type="button" onClick={addRow}><Icon name="plus" size={16}/>Add row</button><label className="upload">Import CSV<input type="file" accept=".csv,text/csv" onChange={upload}/></label><a href={template} download="thirdpass-roster.csv">Download CSV template</a></div>
        {rows.length > 0 && <Roster rows={rows} start={form.start} end={form.end} remove={i => setRows(rows.filter((_, index) => i !== index))}/>}
      </section>
      {problem && <div className="notice warning" role="alert">{problem}</div>}
      <div className="actions"><button className="primary" disabled={busy}>{busy ? 'Working…' : 'Save event'}</button><a href="#events">Cancel</a></div>
    </fieldset></form></main>;
}

function SavedEvents({ id }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    request(id ? '/' + encodeURIComponent(id) : '', { signal: controller.signal }).then(setData)
      .catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [id, attempt]);
  if (error) return <main className="events"><div className="intro"><a href="#events">Events</a><h1>Could not open events</h1><p role="alert">{error}</p></div><button onClick={() => setAttempt(n => n+1)}>Retry</button></main>;
  if (!data) return <main><Loading>Opening events…</Loading></main>;
  if (!id) return <Library events={data}/>;
  return <main className="events">
    <Heading event={data}/>
    <EventSchedule event={data}/>
    <AccessLinks eventId={data.id}/>
    <details className="panel access-links"><summary>Team and judge roster</summary>
      <Roster rows={data.roster} start={data.start} end={data.end}/></details>
  </main>;
}

export function Events({ route }) {
  if (route === 'events/example') return <NewEvent key={route} example={benchmarkEvent(8,4,7)}/>;
  return route === 'events/new' ? <NewEvent/> : <SavedEvents key={route} id={route.slice(7)}/>;
}
