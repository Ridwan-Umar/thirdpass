import { test, expect } from '@playwright/test';
import { once } from 'node:events';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import express from 'express';

test('hosted frontend loads sample data offline and sends API calls to its own domain',async ({page})=>{
  const api = 'https://thirdpass-test.up.railway.app';
  const out = 'dist/frontend';
  execFileSync(process.execPath,['scripts/build-frontend.mjs'],{
    env:{...process.env,THIRDPASS_API_ORIGIN:api,DATABASE_URL:'postgres://private.test/do-not-ship'}
  });
  const bundle = readFileSync(out+'/assets/main.js','utf8');
  expect(bundle).toContain(api);
  expect(bundle).not.toContain('do-not-ship');
  const compiled = await build({entryPoints:['vercel.ts'],bundle:true,format:'esm',
    define:{'process.env.THIRDPASS_API_ORIGIN':JSON.stringify(api)},write:false});
  const {config} = await import('data:text/javascript;base64,'+Buffer.from(compiled.outputFiles[0].contents).toString('base64'));
  expect(config.outputDirectory).toBe(out);
  expect(config.rewrites).toContainEqual({source:'/api/:path*',destination:api+'/api/:path*'});
  const requests = [];
  const app = express();
  app.use((req,res,next)=>{
    for (const {key,value} of config.headers[0].headers) res.set(key,value);
    next();
  });
  app.get('/api/events/auth/session',(_req,res)=>res.status(401).json({error:'Sign in'}));
  app.get('/portal-app',(_req,res)=>res.sendFile('index.html',{root:out}));
  app.use(express.static(out));
  const server = app.listen(0,'127.0.0.1');
  try {
    await once(server,'listening');
    const base = 'http://127.0.0.1:'+server.address().port;
    page.on('request',req=>{ if (req.url().includes('/api/')) requests.push(req.url()); });
    await page.goto(base+'/#demo');
    await page.getByRole('button',{name:'Preview repair'}).click();
    await page.getByRole('button',{name:'Apply demo repair'}).click();
    await expect(page.locator('.moved')).toHaveCount(4);
    expect(requests).toEqual([]);
    await page.getByRole('link',{name:'Events',exact:true}).click();
    await expect(page.getByRole('button',{name:'Sign in'})).toBeVisible();
    expect(requests[0]).toBe(base+'/api/events/auth/session');
    await page.goto(base+'/portal-app');
    await expect(page.getByText('Open your event link')).toBeVisible();
  } finally { server.close(); }
});
