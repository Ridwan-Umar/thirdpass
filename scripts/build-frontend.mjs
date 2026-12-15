import { build } from 'esbuild';
import { cp, copyFile, mkdir } from 'node:fs/promises';
import { buildDemo } from '../src/demo.mjs';

const origin = process.env.THIRDPASS_API_ORIGIN;
if (!origin || !/^https:\/\/[a-z0-9-]+\.up\.railway\.app$/.test(origin)) {
  throw new Error('Set THIRDPASS_API_ORIGIN to the HTTPS Railway origin with no trailing slash.');
}
const out = 'dist/frontend';
await mkdir(out,{recursive:true});
await cp('web/public',out,{recursive:true});
await copyFile('web/index.html',out+'/index.html');
// A recruiter can exercise all three sample scenarios while the API is asleep.
await build({
  entryPoints:['web/main.jsx'],bundle:true,minify:true,outfile:out+'/assets/main.js',
  define:{LIVE_ORIGIN:JSON.stringify(origin),SAMPLE_EXPO:JSON.stringify(await buildDemo())}
});
