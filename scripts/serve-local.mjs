import { existsSync, readFileSync } from 'node:fs';

const manifest = new URL('../.local/release.json',import.meta.url);
if (!existsSync(manifest)) throw new Error('Run npm run release:local first.');
const versions = JSON.parse(readFileSync(manifest,'utf8'));
const selected = process.argv.includes('--previous') ? versions.previous : versions.current;
if (!/^app-[a-zA-Z0-9]+$/.test(selected)) throw new Error('No matching private release is available.');
if (!existsSync(new URL('../.local/releases/'+selected+'/src/auth.mjs',import.meta.url))) {
  throw new Error('This release predates organizer sign-in. Build a new release with npm run release:local.');
}
const env = new URL('../.env',import.meta.url);
if (existsSync(env)) process.loadEnvFile(env);
if (!process.env.DATABASE_URL) throw new Error('Configure DATABASE_URL before starting the private release.');
// Always keep the private release on this device, including after a LAN rehearsal.
Object.assign(process.env,{
  FRONTEND_ORIGIN:'', RAILWAY_PUBLIC_DOMAIN:'', RAILWAY_SERVICE_ID:'',
  NODE_ENV:'production', PORT:'4317', PORTAL_HOST:'127.0.0.1', PORTAL_PORT:'4318', PORTAL_ORIGIN:''
});
console.log('Starting private release',selected);
await import(new URL('../.local/releases/'+selected+'/server.mjs',import.meta.url));
