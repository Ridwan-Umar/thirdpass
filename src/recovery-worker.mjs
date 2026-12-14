import { parentPort, workerData } from 'node:worker_threads';
import { planRecovery } from './recovery.mjs';

const {event,schedule,absent,departure} = workerData;
parentPort.postMessage(await planRecovery(event,schedule,absent,departure));
