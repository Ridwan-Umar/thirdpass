import express from 'express';
import { existsSync, readFileSync } from 'node:fs';
import { eventRoutes } from './src/events-api.mjs';
import { fileURLToPath } from 'node:url';
import { scheduleFinalRound } from './src/schedule.mjs';

const event = JSON.parse(readFileSync(new URL('./examples/final-round.json', import.meta.url), 'utf8'));
const app = express();
app.disable('x-powered-by');
const envFile = fileURLToPath(new URL('./.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);
app.use('/api/events', eventRoutes(process.env.DATABASE_URL));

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

app.use('/assets', express.static(fileURLToPath(new URL('./dist/', import.meta.url))));
app.get('/', (_req, res) => res.sendFile(fileURLToPath(new URL('./web/index.html', import.meta.url))));
const port = Number(process.env.PORT || 4317);
const server = app.listen(port, '127.0.0.1', () => console.log(`ThirdPass is running at http://127.0.0.1:${server.address().port}`));
