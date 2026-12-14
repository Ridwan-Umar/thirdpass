import express from 'express';
import { once } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { eventRoutes } from './src/events-api.mjs';
import { attachLive, notifyEvent } from './src/live.mjs';
import { fileURLToPath } from 'node:url';
import { scheduleFinalRound } from './src/schedule.mjs';
import { serverConfig } from './src/config.mjs';
import { buildDemo } from './src/demo.mjs';

const event = JSON.parse(readFileSync(new URL('./examples/final-round.json', import.meta.url), 'utf8'));
const app = express();
app.disable('x-powered-by');
const envFile = fileURLToPath(new URL('./.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);
const config = serverConfig(process.env);
let portalOrigin = null;
const events = eventRoutes(process.env.DATABASE_URL, notifyEvent, () => portalOrigin);
// The organizer workspace is a trusted local console. The phone listener below
// serves only the private portal API, even when both use the same database.
app.use('/api/events', (req, res, next) => {
  const host = req.get('host');
  const origin = req.get('origin');
  if (!['localhost','127.0.0.1','[::1]'].includes(req.hostname) ||
      (origin && origin !== 'http://' + host && origin !== 'https://' + host)) {
    return res.sendStatus(403);
  }
  next();
}, events.organizer);

let demo;
app.get('/api/demo', async (_req,res) => {
  try {
    demo ??= buildDemo();
    res.json(await demo);
  } catch {
    demo = undefined;
    res.status(503).json({error:'Could not prepare the demo.'});
  }
});

app.get('/api/rehearsal', (req, res) => {
  const { absent = '', plan = 'original' } = req.query;
  if ((absent !== '' && !event.judges.includes(absent)) ||
      !['original', 'extend', 'swap'].includes(plan)) {
    return res.status(400).json({ error: 'Choose a listed judge and rehearsal plan.' });
  }

  const teams = structuredClone(event.teams);
  if (plan === 'swap') {
    const fourth = teams.find(team => team.id === '04');
    const eighth = teams.find(team => team.id === '08');
    [fourth.previousJudges[1], eighth.previousJudges[1]] =
      [eighth.previousJudges[1], fourth.previousJudges[1]];
  }
  const startTimes = [...event.startTimes];
  if (plan === 'extend') {
    const [hours, minutes] = startTimes.at(-1).split(':').map(Number);
    const next = hours * 60 + minutes + 5;
    startTimes.push([Math.floor(next / 60), next % 60].map(n => String(n).padStart(2, '0')).join(':'));
  }
  function run(missingJudge) {
    const judges = event.judges.filter(judge => judge !== missingJudge);
    return scheduleFinalRound({ judges, teams, startTimes });
  }
  const { slots, waiting } = run(absent);
  const absencesCovered = event.judges.filter(judge => run(judge).waiting.length === 0).length;
  res.json({ teams, judges: event.judges, slots, waiting, absencesCovered });
});

function serveScreens(application) {
  application.disable('x-powered-by');
  application.get('/healthz', (_req,res) => res.json({status:'ok'}));
  application.get('/readyz', async (_req,res) => {
    const ready = await events.check() &&
      ['./web/index.html','./dist/main.js','./dist/main.css'].every(file => existsSync(new URL(file, import.meta.url)));
    res.set('Cache-Control','no-store').status(ready ? 200 : 503).json({status:ready ? 'ready' : 'unavailable'});
  });
  application.use(express.static(fileURLToPath(new URL('./web/public/', import.meta.url)),{index:false}));
  application.use('/assets', express.static(fileURLToPath(new URL('./dist/', import.meta.url))));
  application.get(['/', '/portal-app'], (_req, res) => {
    res.set('Referrer-Policy','no-referrer');
    // Keep the request path relative to the web root, even inside .local/releases.
    res.sendFile('index.html',{root:fileURLToPath(new URL('./web/', import.meta.url))});
  });
}
const listeners = [];
async function listen(application,port,host) {
  serveScreens(application);
  const server = application.listen(port,host);
  await once(server,'listening');
  listeners.push({server,stopLive:attachLive(server)});
  return server.address().port;
}

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  const deadline = setTimeout(() => process.exit(1),10000);
  deadline.unref();
  await Promise.all(listeners.map(({server,stopLive}) => {
    stopLive();
    return new Promise(resolve => server.close(resolve));
  }));
  await events.close();
  if (process.connected) process.disconnect();
}

try {
  if (config.portal) {
    const phones = express();
    phones.get('/', (_req,res) => res.redirect('/portal-app'));
    phones.use('/api/events/portal', ...events.phone);
    const bound = await listen(phones,config.portal.port,config.portal.host);
    portalOrigin = config.portal.origin || 'http://127.0.0.1:' + bound;
  }
  const bound = await listen(app,config.organizerPort,'127.0.0.1');
  const organizer = 'http://127.0.0.1:' + bound;
  console.log('ThirdPass is running at ' + organizer);
  if (portalOrigin) console.log('Portal listener: ' + portalOrigin);
  process.once('SIGINT',stop);
  process.once('SIGTERM',stop);
  if (process.connected) {
    process.once('disconnect',stop);
    process.send({organizer,portalOrigin});
  }
} catch (error) {
  await stop();
  throw error;
}
