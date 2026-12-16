import React, { useEffect, useRef, useState } from 'react';

async function readResults(response, version, onRow) {
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = '';
  while (true) {
    const {done,value} = await reader.read();
    if (done) break;
    const lines = (pending + value).split('\n');
    pending = lines.pop();
    for (const line of lines) {
      const message = JSON.parse(line);
      if (message.error) throw new Error(message.error);
      if (message.done && message.version === version) return;
      if (message.row) onRow(message.row);
    }
  }
  throw new Error('The comparison stopped early. Run it again.');
}

function download(report) {
  const blob = new Blob([JSON.stringify(report,null,2)],{type:'application/json'});
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'thirdpass-' + report.event.date + '-' + report.departure.replace(':','') + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function CoverageBar({label, count, total}) {
  return <div className="coverage-bar">
    <span>{label}</span>
    <div aria-hidden="true"><i style={{width:(100 * count / total)+'%'}}/></div>
    <strong>{count} / {total}</strong>
  </div>;
}

function Outcome({plan, teams}) {
  return <div className="outcome">
    <strong className={plan.covered === teams ? 'full' : 'short'}>{plan.covered} / {teams} teams</strong>
    <small>{plan.moved} moved · {plan.dropped} dropped · {plan.ms < .01 ? '<0.01' : plan.ms.toFixed(2)} ms</small>
    {plan.added > 0 && <small>{plan.added} added</small>}
    {plan.optimal === false && <small className="short">Solver limit reached. Used first available.</small>}
    {plan.shortfalls.length > 0 && <details>
      <summary>Missing reviews ({plan.shortfalls.length} {plan.shortfalls.length === 1 ? 'team' : 'teams'})</summary>
      <ul>{plan.shortfalls.map(s => <li key={s.team}>{s.team} · {s.missing} missing {s.newlyShort ? '· new gap' : '· previously short'}</li>)}</ul>
    </details>}
  </div>;
}

function Results({report, stale}) {
  const {rows, event, departure} = report;
  const teams = event.roster.filter(r => r.type === 'team').length;
  const full = key => rows.filter(row => row[key].covered === teams).length;
  return <div className="comparison">
    {stale && <p className="notice warning" role="alert">The live schedule changed. These results use the earlier schedule. Run again for current results.</p>}
    <h3>How often can every team finish if a judge leaves at {departure}?</h3>
    <CoverageBar label="ThirdPass" count={full('thirdpass')} total={rows.length}/>
    <CoverageBar label="First available" count={full('firstAvailable')} total={rows.length}/>
    <p>Each team needs {event.reviews} distinct {event.reviews === 1 ? 'judge' : 'judges'}. Coverage counts scheduled visits, including those already completed.</p>
    <div className="compare-grid compare-head" aria-hidden="true">
      <span>Judge leaving</span><span>ThirdPass</span><span>First available</span>
    </div>
    {rows.map(row => <section className="compare-grid compare-row" key={row.judge}>
      <h4>{row.judge}<small>{row.affected} pending {row.affected === 1 ? 'visit' : 'visits'} affected</small></h4>
      <div><h5>ThirdPass</h5><Outcome plan={row.thirdpass} teams={teams}/></div>
      <div><h5>First available</h5><Outcome plan={row.firstAvailable} teams={teams}/></div>
    </section>)}
    <details className="method"><summary>How to read these results</summary>
      <p>Both methods protect earlier, started and completed visits. First available keeps the remaining valid assignments and fills gaps in roster order. ThirdPass can also rearrange pending visits to fit more reviews.</p>
      <p>A moved visit changes judge or time. A dropped visit has no replacement. An added visit fills a previous gap. Times measure scheduling work on the server.</p>
    </details>
    <div className="actions"><button onClick={() => download(report)}>Download report</button>
      <small>JSON includes roster names and the schedule for replay.</small></div>
  </div>;
}

export function Simulation({event, schedule, refresh}) {
  const [departure,setDeparture] = useState(event.start);
  const [report,setReport] = useState(null);
  const [progress,setProgress] = useState(null);
  const [error,setError] = useState('');
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
  const count = event.roster.filter(r => r.type === 'judge').length - schedule.unavailable.length;
  const busy = progress !== null;

  async function run(e) {
    e.preventDefault();
    const request = new AbortController();
    controller.current = request;
    setError('');
    setReport(null);
    setProgress({done:0,total:count});
    try {
      const response = await fetch('/api/events/'+event.id+'/simulations', {
        method:'POST', headers:{'Content-Type':'application/json'}, signal:request.signal,
        body:JSON.stringify({departure,version:schedule.version})
      });
      if (!response.ok) {
        if (response.status === 409) await refresh();
        throw new Error((await response.json()).error || 'Could not start the comparison.');
      }
      const rows = [];
      await readResults(response,schedule.version,row => {
        rows.push(row);
        setProgress({done:rows.length,total:count});
      });
      if (rows.length !== count) throw new Error('Some judges are missing. Please run again.');
      if (!request.signal.aborted) setReport({event,schedule,departure,rows});
    } catch (err) {
      if (!request.signal.aborted) setError(err.message);
    } finally {
      controller.current = null;
      setProgress(null);
    }
  }

  return <details className="simulation">
    <summary>Simulate judge departures <span>Read only</span></summary>
    <p>Choose a time and run a separate test for each judge leaving then. Compare the two ways of filling gaps without changing your live schedule.</p>
    {count || busy ? <form className="actions" onSubmit={run}>
      <label>Departure time<input type="time" required min={event.start} max={event.end} disabled={busy}
        value={departure} onChange={e => {setDeparture(e.target.value); setReport(null); setError('');}}/></label>
      {busy ? <>
        <button type="button" onClick={() => controller.current.abort()}>Cancel</button>
        <span role="status">Comparing {progress.done} of {progress.total} judges…</span>
      </> : <button className="primary" disabled={!departure || departure >= event.end}>{report ? 'Run again' : 'Run comparison'}</button>}
    </form> : <p>All judges have been marked unavailable.</p>}
    {error && <p role="alert" className="notice warning">{error}</p>}
    {report && <Results report={report} stale={report.schedule.version !== schedule.version}/>}
  </details>;
}
