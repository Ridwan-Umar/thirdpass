import express from 'express';
import { Worker } from 'node:worker_threads';
import { isTime } from './event-input.mjs';

// Read judge availability and visits at the same point in time, then release
// the connection before any CPU-intensive work begins.
async function snapshot(pool, id, loadEvent, readSchedule) {
  const db = await pool.connect();
  try {
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const event = await loadEvent(db,id);
    const schedule = event && await readSchedule(db,event);
    await db.query('COMMIT');
    return {event,schedule};
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
}

export function registerSimulation(router, pool, loadEvent, readSchedule) {
  router.post('/:id/simulations', express.json(), async (req,res) => {
    const {departure,version} = req.body || {};
    const {event,schedule} = await snapshot(pool,req.params.id,loadEvent,readSchedule);
    if (!event) return res.status(404).json({error:'Event not found.'});
    if (!schedule) return res.status(409).json({error:'Generate a schedule first.'});
    if (!isTime(departure) || departure < event.start || departure >= event.end) {
      return res.status(400).json({error:'Choose a departure during judging hours.'});
    }
    if (version !== schedule.version) {
      return res.status(409).json({error:'The schedule changed. Run the comparison again.'});
    }
    if (res.destroyed) return;
    const worker = new Worker(new URL('./simulation-worker.mjs', import.meta.url), {
      workerData:{event,schedule,departure}
    });
    res.set({'Content-Type':'application/x-ndjson', 'Cache-Control':'no-store'});
    const cancel = () => worker.terminate();
    res.once('close',cancel);
    worker.on('message', row => {
      if (!res.destroyed) res.write(JSON.stringify({row}) + '\n');
    });
    worker.once('error', error => console.error('Simulation failed:', error.message));
    worker.once('exit', code => {
      res.off('close',cancel);
      if (res.destroyed) return;
      const end = code === 0 ? {done:true,version} : {error:'Simulation interrupted. Please try again.'};
      res.end(JSON.stringify(end) + '\n');
    });
  });
}
