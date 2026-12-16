import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const releases = '.local/releases';
const manifest = '.local/release.json';
if (!process.env.npm_execpath) throw new Error('Run this command via npm run release:local.');
mkdirSync(releases,{recursive:true});
const target = mkdtempSync(join(releases,'app-'));
const current = basename(target);
const previous = existsSync(manifest) ? JSON.parse(readFileSync(manifest,'utf8')).current : null;

// Copy only runtime inputs. Credentials and local PostgreSQL data stay outside the release.
for (const name of [
  'package.json','package-lock.json','server.mjs','src','db/events.sql','examples/final-round.json',
  'dist/main.js','dist/main.css','dist/kinetic.js','web/index.html','web/public'
]) {
  cpSync(name,join(target,name),{recursive:true});
}
execFileSync(process.execPath,[process.env.npm_execpath,'ci','--omit=dev','--ignore-scripts',
  '--prefer-offline','--no-fund','--no-audit'],{cwd:target,stdio:'inherit'});
execFileSync(process.execPath,['scripts/pilot.mjs',target],{stdio:'inherit'});
cpSync('.local/pilot.json',join(target,'pilot.json'));

// Keep the running release intact. Only a fully rehearsed candidate becomes the next default.
const pending = join(target,'release.json');
writeFileSync(pending,JSON.stringify({current,previous},null,2)+'\n');
renameSync(pending,manifest);
console.log('Ready to start',current,'with npm run serve:local');
