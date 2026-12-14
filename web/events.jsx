import React, { useEffect, useState } from 'react';
import { validateEvent, validateRoster } from '../src/event-input.mjs';
import { importRoster } from '../src/roster-csv.mjs';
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
  const [team, setTeam] = useState('');
  const [page, setPage] = useState(0);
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
  const teams = event.roster.filter(row => row.type === 'team');
  const visits = schedule?.visits.filter(visit => !team || visit.team === team) ?? [];
  const pageSize = 30;
  const pageCount = Math.max(1, Math.ceil(visits.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  return <section className="panel event-schedule"><h2>Judging schedule</h2>
    {actionError && <p role="alert">{actionError}</p>}
    {error ? <div role="alert">{error} <button onClick={refresh}>Retry</button></div>
      : busy || !data ? <p role="status">Opening schedule…</p>
      : !schedule ? <><p>Assign up to {event.reviews} distinct judges per team between {event.start} and {event.end}.</p>
        <div className="actions"><button className="primary" onClick={generate}>Generate schedule</button></div></>
      : <>
        <p className="live-count" aria-live="polite">{schedule.visits.filter(v=>v.completedAt).length} of {schedule.visits.length} scheduled visits complete</p>
        <div className="metrics"><div><span>Visits scheduled</span><strong>{schedule.visits.length}<small> / {schedule.requested}</small></strong></div>
          <div><span>Teams fully scheduled</span><strong>{teams.length - schedule.shortfalls.length}<small> / {teams.length}</small></strong></div>
          <div><span>Missing reviews</span><strong>{schedule.requested - schedule.visits.length}</strong></div></div>
        <Recovery event={event} schedule={schedule} refresh={refresh} onPublished={() => setPage(0)}/>
        <Simulation event={event} schedule={schedule} refresh={refresh}/>
        {schedule.shortfalls.length > 0 && <details className="notice warning"><summary>{schedule.shortfalls.length} {schedule.shortfalls.length === 1 ? 'team has' : 'teams have'} unscheduled reviews.</summary>
          <ul>{schedule.shortfalls.map(row => <li key={row.team}>{row.team} · {row.assigned} scheduled · {row.missing} missing</li>)}</ul></details>}
        <label className="schedule-filter">Filter by team<select value={team} onChange={e => {setTeam(e.target.value);setPage(0);}}>
          <option value="">All teams</option>{teams.map(row => <option key={row.name}>{row.name}</option>)}</select></label>
        {visits.length ? <div className="roster-scroll"><table><caption>Visits in start-time order</caption>
          <thead><tr><th>Time</th><th>Team</th><th>Judge</th><th>Visit</th><th>Status</th></tr></thead>
          <tbody>{visits.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map(visit => <tr key={visit.id}>
            <td>{visit.start}–{visit.end}</td><th scope="row">{visit.team}</th><td>{visit.judge}</td><td>{visit.round}</td>
            <td>{visit.completedAt ? 'Complete' : visit.startedAt ? 'In progress' : visit.delayedAt ? 'Delayed' : 'Scheduled'}</td></tr>)}</tbody></table></div> :
          <p>No visits scheduled{team ? ' for ' + team : ''}.</p>}
        {pageCount > 1 && <div className="actions"><button disabled={currentPage===0} onClick={() => setPage(currentPage-1)}>Previous</button>
          <span>Page {currentPage+1} of {pageCount}</span><button disabled={currentPage+1>=pageCount} onClick={() => setPage(currentPage+1)}>Next</button></div>}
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
  return <main className="events"><div className="intro"><a href="#events">← Events</a><h1>Create event</h1></div>
    {example && <p className="notice">To reproduce the benchmark, save this draft, generate its schedule and simulate judge departures at 14:15.</p>}
    <form onSubmit={save}><fieldset disabled={busy} className="event-fields">
      <section className="panel"><h2>Event details</h2><div className="form-grid">
        <label className="wide">Event name<input required maxLength={120} value={form.name} onChange={e => update('name', e.target.value)}/></label>
        {[['date','Date','date'],['start','Judging starts','time'],['end','Judging deadline','time'],['minutes','Minutes per visit','number'],['reviews','Reviews per team','number']].map(([key,label,type]) =>
          <label key={key}>{label}<input required type={type} min={type === 'number' ? 1 : undefined} value={form[key]}
            onChange={e => update(key, type === 'number' && e.target.value ? Number(e.target.value) : e.target.value)}/></label>)}
      </div></section>
      <section className="panel"><h2>Teams and judges</h2>
        <div className="form-grid"><label>Role<select value={draft.type} onChange={e => setDraft({type:e.target.value,name:draft.name,from:'',until:''})}><option value="team">Team</option><option value="judge">Judge</option></select></label>
          <label>Roster name<input maxLength={120} value={draft.name} onChange={e => setDraft({...draft,name:e.target.value})}/></label>
          {draft.type === 'judge' && [['from','Available from',form.start],['until','Available until',form.end]].map(([key,label,fallback]) =>
            <label key={key}>{label}<input type="time" value={draft[key] || fallback} onChange={e => setDraft({...draft,[key]:e.target.value})}/></label>)}</div>
        <div className="actions"><button type="button" onClick={addRow}>Add row</button><label className="upload">Import CSV<input type="file" accept=".csv,text/csv" onChange={upload}/></label><a href={template} download="thirdpass-roster.csv">Download CSV template</a></div>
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
  if (!data) return <main><p role="status">Opening events…</p></main>;
  if (id) return <main className="events"><div className="intro"><a href="#events">← Events</a><h1>{data.name}</h1><p>{data.date} · {data.start} – {data.end} · {data.minutes} minutes per visit · {data.reviews} reviews per team</p></div>
    <EventSchedule event={data}/>
    <AccessLinks eventId={data.id}/>
    <section className="panel"><Roster rows={data.roster} start={data.start} end={data.end}/></section></main>;
  return <main className="events"><div className="intro"><h1>Your events</h1></div>
    <div className="actions"><a className="primary" href="#events/new">Create event</a>
      <a href="#events/example">Try the 8-team benchmark</a></div>
    {data.length ? <div className="event-list">{data.map(event => <a className="panel event-card" key={event.id} href={'#events/'+event.id}>
      <strong>{event.name}</strong><span>{event.date} · {event.start} – {event.end}</span><small>{event.teams} teams · {event.judges} judges</small></a>)}</div> :
      <section className="panel"><h2>No saved events yet</h2><p>Create an event to set judging hours and add the roster.</p></section>}</main>;
}

export function Events({ route }) {
  if (route === 'events/example') return <NewEvent key={route} example={benchmarkEvent(8,4,7)}/>;
  return route === 'events/new' ? <NewEvent/> : <SavedEvents key={route} id={route.slice(7)}/>;
}
