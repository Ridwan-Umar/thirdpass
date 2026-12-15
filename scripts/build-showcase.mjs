import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { buildDemo } from '../src/demo.mjs';

// The showcase has no database, server bundle, organizer routes or invitation links.
const out = resolve(process.argv[2] || '.local/showcase');
await mkdir(out,{recursive:true});
const data = await buildDemo();
await build({
  entryPoints:['web/showcase.jsx'],bundle:true,minify:true,
  outfile:join(out,'assets/main.js'),define:{SAMPLE_EXPO:JSON.stringify(data)}
});
const page = await readFile('web/index.html','utf8');
await writeFile(join(out,'index.html'),page.replace('Judging dashboard','Interactive judging demo'));
