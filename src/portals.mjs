import express from 'express';
import { uuid } from './event-input.mjs';
import { liveTopic } from './live.mjs';

export async function identifyPortal(db, token) {
  if (!token || !uuid.test(token)) return null;
  const { rows } = await db.query(`
    SELECT id, name, event_id, 'judge' AS role FROM judges WHERE portal_key=$1
    UNION ALL SELECT id, name, event_id, 'team' AS role FROM teams WHERE portal_key=$1`, [token]);
  return rows[0];
}

export function portalRoutes(db, notify) {
  const router = express.Router();
  router.use(async (req, res, next) => {
    res.set('Cache-Control','no-store');
    const token = /^Bearer (\S+)$/i.exec(req.get('Authorization') || '')?.[1];
    const person = await identifyPortal(db, token);
    if (!person) return res.status(401).json({error:'Open the private link from your organizer.'});
    req.person = person;
    next();
  });
  router.get('/', async (req, res) => {
    const person = req.person;
    const event = (await db.query(`SELECT name, reviews, to_char(event_date,'YYYY-MM-DD') AS date,
      EXISTS (SELECT 1 FROM event_schedules WHERE event_id=events.id) AS scheduled
      FROM events WHERE id=$1`, [person.event_id])).rows[0];
    const owner = person.role === 'judge' ? 'v.judge_id' : 'v.team_id';
    const {rows:visits} = await db.query(`WITH tables AS (
        SELECT id, name, row_number() OVER (ORDER BY position)::int AS number FROM teams WHERE event_id=$1)
      SELECT v.id, t.name AS team, t.number AS "tableNumber", j.name AS judge, v.round,
        to_char(v.starts_at,'HH24:MI') AS start, to_char(v.ends_at,'HH24:MI') AS end,
        v.completed_at AS "completedAt", v.delayed_at AS "delayedAt", v.started_at AS "startedAt"
      FROM judging_visits v JOIN tables t ON t.id=v.team_id JOIN judges j ON j.id=v.judge_id
      WHERE v.event_id=$1 AND ${owner}=$2 ORDER BY v.starts_at`, [person.event_id,person.id]);
    let tableNumber = null;
    if (person.role === 'team') {
      const result = await db.query(`SELECT count(*)::int AS number FROM teams WHERE event_id=$1
        AND position <= (SELECT position FROM teams WHERE id=$2)`, [person.event_id,person.id]);
      tableNumber = result.rows[0].number;
    }
    res.set('X-Live-Topic',liveTopic(person.event_id));
    res.json({name:person.name,role:person.role,tableNumber,event,visits});
  });
  router.post('/visits/:id/:action', async (req, res) => {
    if (req.person.role !== 'judge') return res.status(403).json({error:'Only the assigned judge can update a visit.'});
    const {id,action} = req.params;
    if (!/^\d{1,18}$/.test(id) || !['complete','delay','start'].includes(action)) return res.sendStatus(404);
    const column = {complete:'completed_at',delay:'delayed_at',start:'started_at'}[action];
    const {rows} = await db.query(`UPDATE judging_visits SET ${column}=COALESCE(${column},now())
      WHERE id=$1 AND judge_id=$2 AND event_id=$3 ${action !== 'complete' ? 'AND completed_at IS NULL' : ''}
      RETURNING completed_at AS "completedAt", delayed_at AS "delayedAt", started_at AS "startedAt"`, [id,req.person.id,req.person.event_id]);
    if (!rows.length) return res.status(404).json({error:'This visit is no longer available for that action.'});
    notify(req.person.event_id);
    res.json(rows[0]);
  });
  return router;
}
