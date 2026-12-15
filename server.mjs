import express from 'express';
import { once } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { eventRoutes } from './src/events-api.mjs';
import { attachLive, notifyEvent } from './src/live.mjs';
import { fileURLToPath } from 'node:url';
import { rehearse } from './src/rehearsal.mjs';
import { serverConfig, allowedRequest } from './src/config.mjs';
import { buildDemo } from './src/demo.mjs';

const event = JSON.parse(readFileSync(new URL('./examples/final-round.json', import.meta.url), 'utf8'));
const app = express();
app.disable('x-powered-by');
const envFile = fileURLToPath(new URL('./.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);
const config = serverConfig(process.env);
let portalOrigin = config.publicOrigin || null;
if (config.publicOrigin) {
  app.set('trust proxy',1);
  app.use((_req,res,next)=>{
    res.set({
      'Strict-Transport-Security':'max-age=31536000',
      'X-Content-Type-Options':'nosniff',
      'Referrer-Policy':'no-referrer',
      'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"
    });
    next();
  });
}
const events = eventRoutes(process.env.DATABASE_URL, notifyEvent, () => portalOrigin, Boolean(config.apiOrigin));
// Hosted portals use the frontend origin with an individual invitation token.
app.use('/api/events', (req, res, next) => {
  if (!allowedRequest(req,config)) return res.sendStatus(403);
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

  res.json(rehearse(event, absent, plan));
});

function serveScreens(application) {
  application.disable('x-powered-by');
  application.get('/healthz', (_req,res) => res.json({status:'ok'}));
  application.get('/readyz', async (_req,res) => {
    const ready = await events.check() && (config.apiOrigin ||
      ['./web/index.html','./dist/main.js','./dist/main.css'].every(file => existsSync(new URL(file, import.meta.url))));
    res.set('Cache-Control','no-store').status(ready ? 200 : 503).json({status:ready ? 'ready' : 'unavailable'});
  });
  if (config.apiOrigin) {
    application.get('/',(_req,res)=>res.redirect(config.publicOrigin));
    return;
  }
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
  listeners.push({server,stopLive:attachLive(server,config)});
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
    return new Promise(resolve => {
      // Browsers can hold a speculative TCP connection open without sending a request.
      const drain = setTimeout(()=>server.closeAllConnections(),5000);
      server.close(()=>{ clearTimeout(drain); resolve(); });
    });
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
  const bound = await listen(app,config.organizerPort,config.listenHost || '127.0.0.1');
  const organizer = 'http://127.0.0.1:' + bound;
  console.log('ThirdPass is running at ' + (config.apiOrigin || organizer));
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
