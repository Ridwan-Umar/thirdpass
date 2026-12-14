import express from 'express';
import { Worker } from 'node:worker_threads';
import { uuid } from './event-input.mjs';

function calculate(workerData) {
  return new Promise((resolve,reject) => {
    const worker = new Worker(new URL('./recovery-worker.mjs', import.meta.url), {workerData});
    worker.once('message',resolve);
    worker.once('error',reject);
    worker.once('exit',() => reject(new Error('Recovery calculation stopped early.')));
  });
}

async function applyChanges(db, eventId, plan) {
  await db.query('UPDATE judges SET unavailable_from=$3 WHERE event_id=$1 AND name=$2',
    [eventId,plan.absent,plan.departure]);
  const kept = plan.future.filter(v => v.originalId);
  const newVisits = plan.future.filter(v => !v.originalId);
  // Retire moved IDs so an old phone screen cannot complete a reassigned visit.
  await db.query(`DELETE FROM judging_visits WHERE event_id=$1 AND id=ANY($2::bigint[])
    AND NOT (id=ANY($3::bigint[])) AND completed_at IS NULL AND started_at IS NULL`,
    [eventId,plan.pendingIds,kept.map(v=>v.originalId)]);
  // Park retained round numbers above the current range to avoid transient
  // uniqueness conflicts when a new visit is inserted ahead of an existing one.
  const ids = kept.map(v=>v.originalId);
  await db.query(`UPDATE judging_visits SET round=round+(SELECT COALESCE(max(round),0)
    FROM judging_visits WHERE event_id=$1) WHERE event_id=$1 AND id=ANY($2::bigint[])`, [eventId,ids]);
  await db.query(`UPDATE judging_visits v SET round=r.num FROM unnest($2::bigint[],$3::int[]) r(id,num)
    WHERE v.event_id=$1 AND v.id=r.id`, [eventId,ids,kept.map(v=>v.round)]);
  const inserted = await db.query(`INSERT INTO judging_visits(event_id,team_id,judge_id,round,starts_at,ends_at)
    SELECT $1,t.id,j.id,(v->>'round')::int,(v->>'start')::time,(v->>'end')::time
    FROM jsonb_array_elements($2::jsonb) v
    JOIN teams t ON t.event_id=$1 AND t.name=v->>'team'
    JOIN judges j ON j.event_id=$1 AND j.name=v->>'judge'`, [eventId,JSON.stringify(newVisits)]);
  if (inserted.rowCount !== newVisits.length) throw new Error('Roster changed during publication.');
}

export function registerRecovery(router, pool, loadEvent, readSchedule, notify) {
  router.post('/:id/recovery', express.json(), async (req,res) => {
    const event = await loadEvent(pool,req.params.id);
    if (!event) return res.status(404).json({error:'Event not found.'});
    const schedule = await readSchedule(pool,event);
    if (!schedule) return res.status(409).json({error:'Generate the schedule first.'});
    const { absent, departure } = req.body || {};
    const judge = event.roster.find(row => row.type === 'judge' && row.name === absent);
    if (!judge || typeof departure !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(departure) ||
        departure < event.start || departure >= event.end) {
      return res.status(400).json({error:'Choose a judge and a departure time within judging hours.'});
    }
    if (schedule.unavailable.some(row => row.judge === absent)) {
      return res.status(409).json({error:'That judge has already been marked unavailable.'});
    }
    const proposal = await calculate({event,schedule,absent,departure});
    const result = await pool.query(`INSERT INTO recovery_plans(event_id,version,proposal)
      VALUES ($1,$2,$3) RETURNING id`,[event.id,schedule.version,proposal]);
    const {future,pendingIds,...summary} = proposal;
    res.json({...summary,id:result.rows[0].id,version:schedule.version});
  });

  router.post('/:id/recovery/:planId/publish', async (req,res) => {
    const { id, planId } = req.params;
    if (!uuid.test(planId)) return res.status(400).json({error:'Invalid preview ID.'});
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const event = await loadEvent(client,id,true);
      const { rows:[plan] } = await client.query(
        'SELECT * FROM recovery_plans WHERE event_id=$1 AND id=$2',[id,planId]);
      if (!event || !plan) {
        await client.query('ROLLBACK');
        return res.status(404).json({error:'Preview not found.'});
      }
      if (plan.published_at) {
        await client.query('COMMIT');
        return res.json({published:true});
      }
      // Serialize with phone updates before comparing the exact preview snapshot.
      await client.query('SELECT id FROM judging_visits WHERE event_id=$1 FOR UPDATE',[id]);
      const current = await readSchedule(client,event);
      if (plan.version !== current.version) {
        await client.query('ROLLBACK');
        return res.status(409).json({error:'The schedule changed. Preview the latest visits before publishing.'});
      }
      await applyChanges(client,id,plan.proposal);
      await client.query('UPDATE recovery_plans SET published_at=now() WHERE id=$1',[planId]);
      await client.query('COMMIT');
      notify(event.id);
      res.json({published:true});
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
  });
}
