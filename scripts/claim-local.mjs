import { existsSync } from 'node:fs';
import pg from 'pg';

if (existsSync('.env')) process.loadEnvFile('.env');
const email = process.argv[2]?.trim().toLowerCase();
const connection = new URL(process.env.DATABASE_URL);
if (!email || !['127.0.0.1','localhost','[::1]'].includes(connection.hostname)) {
  throw new Error('Run npm run claim:local -- your-account-email on the original local machine.');
}
const db = new pg.Client({connectionString:connection.href});
await db.connect();
try {
  const {rows:[user]} = await db.query('SELECT id FROM organizers WHERE email=$1',[email]);
  if (!user) throw new Error('Create an organizer account with that email first.');
  const {rowCount} = await db.query('UPDATE events SET organizer_id=$1 WHERE organizer_id IS NULL',[user.id]);
  console.log('Previously unassigned events linked:',rowCount);
} finally { await db.end(); }
