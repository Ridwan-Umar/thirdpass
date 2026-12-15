import express from 'express';
import pg from 'pg';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { uuid, validateEvent } from './event-input.mjs';
import { scheduleEvent } from './event-schedule.mjs';
import { portalRoutes } from './portals.mjs';
import { liveTopic } from './live.mjs';
import { registerRecovery } from './recovery-api.mjs';
import { registerSimulation } from './simulation-api.mjs';
import { organizerAuth } from './auth.mjs';

const schema = readFileSync(new URL('../db/events.sql', import.meta.url), 'utf8');
const fields = `id, name, to_char(event_date, 'YYYY-MM-DD') AS date,
  to_char(starts_at,'HH24:MI') AS start, to_char(ends_at,'HH24:MI') AS end, reviews, minutes`;

async function loadEvent(db, id, lock = false) {
  const event = (await db.query(`SELECT ${fields} FROM events WHERE id=$1${lock ? ' FOR UPDATE' : ''}`, [id])).rows[0];
  if (!event) return null;
  const { rows } = await db.query(`SELECT 'team' AS type, name, NULL AS from_time, NULL AS until_time, position FROM teams WHERE event_id=$1
    UNION ALL SELECT 'judge', name, to_char(available_from,'HH24:MI'), to_char(available_until,'HH24:MI'), position FROM judges WHERE event_id=$1 ORDER BY position`, [id]);
  return { ...event, roster: rows.map(row => row.type === 'team' ? { type: row.type, name: row.name } :
    { type: row.type, name: row.name, from: row.from_time, until: row.until_time }) };
}

async function readSchedule(db, event) {
  const header = await db.query(`SELECT generated_at, COALESCE((
    SELECT json_agg(json_build_object('judge',name,'from',to_char(unavailable_from,'HH24:MI')) ORDER BY position)
    FROM judges WHERE event_id=$1 AND unavailable_from IS NOT NULL), '[]') AS unavailable
    FROM event_schedules WHERE event_id=$1`, [event.id]);
  if (!header.rowCount) return null;
  const { rows: visits } = await db.query(`SELECT v.id, t.name AS team, j.name AS judge, round,
    to_char(v.starts_at,'HH24:MI') AS start, to_char(v.ends_at,'HH24:MI') AS end,
    v.completed_at AS "completedAt", v.delayed_at AS "delayedAt", v.started_at AS "startedAt"
    FROM judging_visits v JOIN teams t ON t.id=v.team_id JOIN judges j ON j.id=v.judge_id
    WHERE v.event_id=$1 ORDER BY v.starts_at, j.position`, [event.id]);
  const counts = new Map(event.roster.filter(r => r.type === 'team').map(team => [team.name, 0]));
  for (const visit of visits) counts.set(visit.team, counts.get(visit.team) + 1);
  const shortfalls = Array.from(counts, ([team, assigned]) => ({ team, assigned, missing: event.reviews - assigned }))
    .filter(row => row.missing > 0);
  const unavailable = header.rows[0].unavailable;
  const version = createHash('sha256').update(JSON.stringify([unavailable,visits])).digest('hex');
  return { generatedAt: header.rows[0].generated_at, requested: counts.size * event.reviews, visits, shortfalls, unavailable, version };
}

export function eventRoutes(connectionString, notify = () => {}, portalOrigin = () => null, hosted = false) {
  const router = express.Router();
  // A suspended database can take several seconds to accept its first connection.
  const pool = connectionString ? new pg.Pool({ connectionString, connectionTimeoutMillis: 12000 }) : null;
  pool?.on('error', () => console.error('An idle PostgreSQL connection closed unexpectedly.'));
  let schemaReady;
  async function ready() {
    if (!pool) return false;
    try {
      schemaReady ??= pool.query(schema);
      await schemaReady;
    } catch {
      schemaReady = undefined;
      return false;
    }
    return true;
  }
  async function requireDatabase(_req, res, next) {
    res.set('Cache-Control','no-store');
    if (!pool) return res.status(503).json({ error: 'Configure DATABASE_URL and restart ThirdPass to use saved events.' });
    if (!await ready()) return res.status(503).json({ error: 'Could not open the event database. Check that PostgreSQL is running.' });
    next();
  }
  const portal = portalRoutes(pool, notify);
  router.use(requireDatabase);
  router.use('/portal', portal);
  router.use(organizerAuth(pool));
  router.get('/', async (req, res) => {
    const { rows } = await pool.query(`SELECT ${fields},
      (SELECT count(*)::int FROM teams WHERE event_id=e.id) AS teams,
      (SELECT count(*)::int FROM judges WHERE event_id=e.id) AS judges,
      EXISTS (SELECT 1 FROM event_schedules WHERE event_id=e.id) AS scheduled,
      progress.visits, progress.completed
      FROM events e CROSS JOIN LATERAL (
        SELECT count(*)::int AS visits, count(completed_at)::int AS completed
        FROM judging_visits WHERE event_id=e.id
      ) progress WHERE e.organizer_id=$1 ORDER BY created_at DESC, id`,[req.organizer.id]);
    res.json(rows);
  });
  // This guard runs for every event route, including links, repairs and simulations.
  router.param('id', async (req, res, next, id) => {
    if (!uuid.test(id)) return res.status(400).json({ error: 'Invalid event ID.' });
    const owned = await pool.query('SELECT 1 FROM events WHERE id=$1 AND organizer_id=$2',[id,req.organizer.id]);
    if (!owned.rowCount) return res.status(404).json({error:'Event not found.'});
    next();
  });
  if (hosted) {
    // Each optimizer uses a worker and a separate solver heap. Bound parallel
    // jobs on a free instance without blocking portal reads and visit updates.
    let active = 0;
    router.post(['/:id/recovery','/:id/simulations'],(_req,res,next)=>{
      if (active>=2) return res.status(429).json({error:'Two optimizations are running. Try again shortly.'});
      active++;
      res.once('close',()=>{ active--; });
      next();
    });
  }
  registerRecovery(router, pool, loadEvent, readSchedule, notify);
  registerSimulation(router, pool, loadEvent, readSchedule);
  router.get('/:id', async (req, res) => {
    const event = await loadEvent(pool, req.params.id);
    if (!event) return res.status(404).json({ error: 'Event not found.' });
    res.json(event);
  });
  router.get('/:id/links', async (req, res) => {
    res.set('Cache-Control','no-store');
    const { rows } = await pool.query(`SELECT 'team' AS role,name,portal_key AS token,position FROM teams WHERE event_id=$1
      UNION ALL SELECT 'judge',name,portal_key,position FROM judges WHERE event_id=$1 ORDER BY position`, [req.params.id]);
    if (!rows.length) return res.status(404).json({error:'Event not found.'});
    res.json({links:rows.map(({position,...link})=>link), origin:portalOrigin()});
  });
  router.get('/:id/schedule', async (req, res) => {
    const event = await loadEvent(pool, req.params.id);
    if (!event) return res.status(404).json({ error: 'Event not found.' });
    res.set({'X-Live-Topic':liveTopic(event.id),'Cache-Control':'no-store'});
    res.json({ schedule: await readSchedule(pool, event) });
  });
  router.post('/:id/schedule', async (req, res) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const event = await loadEvent(client, req.params.id, true);
      if (!event) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: 'Event not found.' });
      }
      const header = await client.query('INSERT INTO event_schedules (event_id) VALUES ($1) ON CONFLICT DO NOTHING', [event.id]);
      if (header.rowCount) {
        const { visits } = scheduleEvent(event);
        await client.query(`INSERT INTO judging_visits (event_id, team_id, judge_id, round, starts_at, ends_at)
          SELECT $1, t.id, j.id, v.round, v.start_time, v.end_time
          FROM jsonb_to_recordset($2::jsonb) AS v(team text, judge text, round int, start_time time, end_time time)
          JOIN teams t ON t.event_id=$1 AND t.name=v.team
          JOIN judges j ON j.event_id=$1 AND j.name=v.judge`, [event.id, JSON.stringify(visits.map(v =>
            ({ team:v.team, judge:v.judge, round:v.round, start_time:v.start, end_time:v.end })))]);
      }
      const schedule = await readSchedule(client, event);
      await client.query('COMMIT');
      if (header.rowCount) notify(event.id);
      res.status(header.rowCount ? 201 : 200).json({ schedule });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
  });
  router.post('/', express.json({ limit: '2mb' }), async (req, res) => {
    let event;
    try { event = validateEvent(req.body); }
    catch (error) { return res.status(400).json({ error: error.message }); }
    if (hosted) {
      const judges = event.roster.filter(row=>row.type==='judge').length;
      const teams = event.roster.length-judges;
      if (teams>500 || judges>64 || event.reviews>10) {
        return res.status(400).json({error:'Hosted events support up to 500 teams, 64 judges and 10 reviews per team.'});
      }
    }
    const hash = createHash('sha256').update(JSON.stringify(event)).digest('hex');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const inserted = await client.query(`INSERT INTO events (id,name,event_date,starts_at,ends_at,reviews,minutes,request_hash,organizer_id)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (id) DO NOTHING`,
        [event.id,event.name,event.date,event.start,event.end,event.reviews,event.minutes,hash,req.organizer.id]);
      if (!inserted.rowCount) {
        const existing = await client.query('SELECT request_hash FROM events WHERE id=$1 AND organizer_id=$2', [event.id,req.organizer.id]);
        await client.query('ROLLBACK');
        return existing.rows[0]?.request_hash === hash ? res.json({ id: event.id }) :
          res.status(409).json({ error: 'This event ID was already saved with different details.' });
      }
      const roster = JSON.stringify(event.roster);
      await client.query(`INSERT INTO teams (event_id,name,position) SELECT $1, r->>'name', i
        FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY AS entry(r,i) WHERE r->>'type'='team'`, [event.id,roster]);
      await client.query(`INSERT INTO judges (event_id,name,available_from,available_until,position)
        SELECT $1, r->>'name',(r->>'from')::time,(r->>'until')::time,i
        FROM jsonb_array_elements($2::jsonb) WITH ORDINALITY AS entry(r,i) WHERE r->>'type'='judge'`, [event.id,roster]);
      await client.query('COMMIT');
      res.status(201).json({ id: event.id });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
  });
  function apiError(error, _req, res, _next) {
    const status = error.status || 500;
    res.status(status).json({ error: status === 413 ? 'The roster exceeds the 2 MB upload limit.' :
      status === 400 ? 'Invalid JSON request.' : 'Database request failed. Check the connection and try again.' });
  }
  router.use(apiError);
  return {
    organizer:router,
    phone:[requireDatabase,portal,apiError],
    async check() {
      if (!await ready()) return false;
      try {
        await pool.query({text:'SELECT 1 FROM events LIMIT 1',query_timeout:3000});
        return true;
      } catch { return false; }
    },
    close:() => pool?.end()
  };
}
