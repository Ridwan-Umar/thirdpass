import express from 'express';
import { existsSync, readFileSync } from 'node:fs';
import { eventRoutes } from './src/events-api.mjs';
import { attachLive, notifyEvent } from './src/live.mjs';
import { fileURLToPath } from 'node:url';
import { scheduleFinalRound } from './src/schedule.mjs';

const event = JSON.parse(readFileSync(new URL('./examples/final-round.json', import.meta.url), 'utf8'));
const app = express();
app.disable('x-powered-by');
const envFile = fileURLToPath(new URL('./.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);
const events = eventRoutes(process.env.DATABASE_URL, notifyEvent);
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
}, events);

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
  application.use(express.static(fileURLToPath(new URL('./web/public/', import.meta.url)),{index:false}));
  application.use('/assets', express.static(fileURLToPath(new URL('./dist/', import.meta.url))));
  application.get(['/', '/portal-app'], (_req, res) => {
    res.set('Referrer-Policy','no-referrer');
    res.sendFile(fileURLToPath(new URL('./web/index.html', import.meta.url)));
  });
}
serveScreens(app);
const port = Number(process.env.PORT || 4317);
const server = app.listen(port, '127.0.0.1', () => console.log(`ThirdPass is running at http://127.0.0.1:${server.address().port}`));
attachLive(server);

if (process.env.PORTAL_HOST && process.env.PORTAL_ORIGIN) {
  const phones = express();
  phones.disable('x-powered-by');
  phones.use('/api/events', (req, res, next) => {
    if (req.path !== '/portal' && !req.path.startsWith('/portal/')) return res.sendStatus(404);
    next();
  }, events);
  serveScreens(phones);
  attachLive(phones.listen(Number(process.env.PORTAL_PORT || 4318), process.env.PORTAL_HOST));
}
