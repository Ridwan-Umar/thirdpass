import { build } from 'esbuild';
import { cp, copyFile, mkdir, readFile } from 'node:fs/promises';
import { buildDemo } from '../src/demo.mjs';

// Use the same public host for live updates and the API proxy.
const config = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
const proxy = config.rewrites.find(rule => rule.source === '/api/:path*');
const origin = new URL(proxy.destination).origin;
const policy = config.headers.flatMap(rule => rule.headers).find(h => h.key === 'Content-Security-Policy');
if (!/^https:\/\/[a-z0-9-]+\.up\.railway\.app$/.test(origin) ||
    !policy?.value?.split(/[ ;]+/).includes(origin.replace('https:', 'wss:'))) {
  throw new Error('Check the Railway API rewrite and WebSocket policy in vercel.json.');
}
const out = 'dist/frontend';
await mkdir(out,{recursive:true});
await cp('web/public',out,{recursive:true});
await copyFile('web/index.html',out+'/index.html');
// Serve the README walkthrough directly so it can play outside GitHub.
await copyFile('docs/thirdpass-demo.webm',out+'/thirdpass-demo.webm');
// Bundle the sample schedule so the demo works while the API is asleep.
await build({
  entryPoints:['web/main.jsx','web/kinetic.js'],bundle:true,format:'esm',minify:true,outdir:out+'/assets',
  define:{LIVE_ORIGIN:JSON.stringify(origin),SAMPLE_EXPO:JSON.stringify(await buildDemo())}
});
