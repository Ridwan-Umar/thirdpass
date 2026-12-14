import { parentPort, workerData } from 'node:worker_threads';
import { simulate } from './simulation.mjs';

const {event, schedule, departure} = workerData;
for await (const row of simulate(event, schedule, departure)) {
  parentPort.postMessage(row);
}
