import express from 'express';
import pg from 'pg';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { uuid, validateEvent } from './event-input.mjs';

const schema = readFileSync(new URL('../db/events.sql', import.meta.url), 'utf8');
const fields = `id, name, to_char(event_date, 'YYYY-MM-DD') AS date,
  to_char(starts_at,'HH24:MI') AS start, to_char(ends_at,'HH24:MI') AS end, reviews, minutes`;

export function eventRoutes(connectionString) {
  const router = express.Router();
  const pool = connectionString ? new pg.Pool({ connectionString, connectionTimeoutMillis: 3000 }) : null;
  pool?.on('error', () => console.error('An idle PostgreSQL connection closed unexpectedly.'));
  let schemaReady;
  router.use(async (_req, res, next) => {
    if (!pool) return res.status(503).json({ error: 'Configure DATABASE_URL and restart ThirdPass to use saved events.' });
    try {
      schemaReady ??= pool.query(schema);
      await schemaReady;
      next();
    } catch {
      schemaReady = undefined;
      res.status(503).json({ error: 'Could not open the event database. Check that PostgreSQL is running.' });
    }
  });
  router.get('/', async (_req, res) => {
    const { rows } = await pool.query(`SELECT ${fields},
      (SELECT count(*)::int FROM teams WHERE event_id=e.id) AS teams,
      (SELECT count(*)::int FROM judges WHERE event_id=e.id) AS judges
      FROM events e ORDER BY created_at DESC, id`);
    res.json(rows);
  });
  router.get('/:id', async (req, res) => {
    const id = req.params.id;
    if (!uuid.test(id)) return res.status(400).json({ error: 'Invalid event ID.' });
    const event = (await pool.query(`SELECT ${fields} FROM events WHERE id=$1`, [id])).rows[0];
    if (!event) return res.status(404).json({ error: 'Event not found.' });
    const { rows } = await pool.query(`SELECT 'team' AS type, name, NULL AS from_time, NULL AS until_time, position FROM teams WHERE event_id=$1
      UNION ALL SELECT 'judge', name, to_char(available_from,'HH24:MI'), to_char(available_until,'HH24:MI'), position FROM judges WHERE event_id=$1 ORDER BY position`, [id]);
    res.json({ ...event, roster: rows.map(row => row.type === 'team' ? { type: row.type, name: row.name } :
      { type: row.type, name: row.name, from: row.from_time, until: row.until_time }) });
  });
  router.post('/', express.json({ limit: '2mb' }), async (req, res) => {
    let event;
    try { event = validateEvent(req.body); }
    catch (error) { return res.status(400).json({ error: error.message }); }
    const hash = createHash('sha256').update(JSON.stringify(event)).digest('hex');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const inserted = await client.query(`INSERT INTO events (id,name,event_date,starts_at,ends_at,reviews,minutes,request_hash)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (id) DO NOTHING`,
        [event.id,event.name,event.date,event.start,event.end,event.reviews,event.minutes,hash]);
      if (!inserted.rowCount) {
        const existing = await client.query('SELECT request_hash FROM events WHERE id=$1', [event.id]);
        await client.query('ROLLBACK');
        return existing.rows[0].request_hash === hash ? res.json({ id: event.id }) :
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
  router.use((error, _req, res, _next) => {
    const status = error.status || 500;
    res.status(status).json({ error: status === 413 ? 'The roster exceeds the 2 MB upload limit.' :
      status === 400 ? 'Invalid JSON request.' : 'Database request failed. Check the connection and try again.' });
  });
  return router;
}
