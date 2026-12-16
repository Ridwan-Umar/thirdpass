import React, { useState } from 'react';

function assignment(visit) {
  return visit ? <>{visit.judge}<small>{visit.start}–{visit.end}</small></> : <span className="waiting">No slot</span>;
}

export function Recovery({ event, schedule, refresh, onPublished }) {
  const [judge, setJudge] = useState('');
  const [departure, setDeparture] = useState(event.start);
  const [preview, setPreview] = useState(null);
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const available = event.roster.filter(row => row.type === 'judge' &&
    !schedule.unavailable.some(out => out.judge === row.name));
  const stale = preview && preview.version !== schedule.version;
  const busy = Boolean(pending);

  function reset() {
    setPreview(null);
    setError('');
    setConfirmation('');
  }

  async function submit(publish) {
    setError('');
    setConfirmation('');
    setPending(publish ? 'Publishing…' : 'Calculating…');
    try {
      const path = '/api/events/' + event.id + '/recovery';
      const response = publish
        ? await fetch(path+'/'+preview.id+'/publish', {method:'POST'})
        : await fetch(path, {
            method:'POST', headers:{'Content-Type':'application/json'},
            body:JSON.stringify({absent:judge, departure})
          });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 409) await refresh();
        throw new Error(data.error || 'Please try again.');
      }
      if (publish) {
        setConfirmation('Published. ' + judge + ' is unavailable from ' + departure + '.');
        setJudge('');
        setPreview(null);
        onPublished();
        await refresh();
      } else {
        setPreview(data);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setPending('');
    }
  }

  return <div className="recovery">
    {schedule.unavailable.length > 0 && <p className="absences"><b>Unavailable</b> · {schedule.unavailable.map(row =>
      row.judge + ' from ' + row.from).join(' · ')}</p>}
    {confirmation && <p className="notice" role="status">{confirmation}</p>}
    {available.length > 0 && <details>
      <summary>Recover schedule</summary>
      <p>Choose who is leaving and when. Earlier visits and reviews already underway or complete stay in place. Only published changes reach judges and teams.</p>
      <fieldset disabled={busy}>
        <div className="form-grid">
          <label>Judge leaving<select value={judge} onChange={e => {reset(); setJudge(e.target.value);}}>
            <option value="">Select a judge</option>
            {available.map(row => <option key={row.name}>{row.name}</option>)}
          </select></label>
          <label>Unavailable from<input type="time" min={event.start} max={event.end} value={departure}
            onChange={e => {reset(); setDeparture(e.target.value);}}/></label>
        </div>
        <div className="actions">
          <button disabled={!judge || !departure || busy} onClick={() => submit(false)}>
            {preview ? 'Refresh preview' : 'Preview changes'}
          </button>
          {pending && <span role="status">{pending}</span>}
        </div>
        {error && <p role="alert" className="notice warning">{error}</p>}
        {preview && <div className="proposal">
          <h3>Review the changes</h3>
          <p><b>{preview.scheduled} of {preview.requested} visits</b> by {event.end} · {preview.protectedCount} protected · {preview.keptCount} unchanged</p>
          {!preview.optimal && <p className="notice warning">The search reached its limit. A different plan may fit more visits or move fewer assignments.</p>}
          {preview.shortfalls.length > 0 && <div className="notice warning">
            <b>Missing reviews by the deadline</b>
            <ul>{preview.shortfalls.map(row => <li key={row.team}>{row.team} · {row.missing} missing</li>)}</ul>
          </div>}
          {preview.changes.length ? <div className="roster-scroll"><table>
            <thead><tr><th>Team</th><th>Current</th><th>Proposed</th></tr></thead>
            <tbody>{preview.changes.map((change,i) => <tr key={i}>
              <th scope="row">{change.team}</th><td>{assignment(change.before)}</td><td>{assignment(change.after)}</td>
            </tr>)}</tbody>
          </table></div> : <p>No visits need to move. Publishing records the departure.</p>}
          {stale && !pending && <p role="alert" className="notice warning">The schedule changed. Refresh the preview before publishing.</p>}
          <div className="actions">
            <button disabled={busy || stale} className="primary" onClick={() => submit(true)}>Publish changes</button>
            <button onClick={reset}>Discard preview</button>
          </div>
        </div>}
      </fieldset>
    </details>}
  </div>;
}
