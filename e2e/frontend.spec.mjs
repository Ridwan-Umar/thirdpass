import { test, expect } from '@playwright/test';
import { once } from 'node:events';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import express from 'express';

test('hosted frontend loads sample data offline and sends API calls to its own domain',async ({page})=>{
  const config = JSON.parse(readFileSync('vercel.json','utf8'));
  const api = new URL(config.rewrites.find(rule => rule.source === '/api/:path*').destination).origin;
  expect(config.headers[0].headers.find(h=>h.key==='Content-Security-Policy').value)
    .toContain("connect-src 'self' "+api.replace('https:', 'wss:')+';');
  const out = 'dist/frontend';
  execFileSync(process.execPath,['scripts/build-frontend.mjs'],{
    env:{...process.env,DATABASE_URL:'postgres://private.test/do-not-ship'}
  });
  const bundle = readFileSync(out+'/assets/main.js','utf8');
  expect(bundle).toContain(api);
  expect(bundle).not.toContain('do-not-ship');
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
    const walkthrough = await page.request.get(base+'/thirdpass-demo.webm');
    expect(walkthrough.headers()['content-type']).toContain('video/webm');
    expect((await walkthrough.body()).equals(readFileSync('docs/thirdpass-demo.webm'))).toBe(true);
    await page.goto(base+'/#demo');
    await expect(page.locator('html')).toHaveCSS('color-scheme','dark');
    await page.getByRole('button',{name:'Preview repair'}).click();
    await page.getByRole('button',{name:'Apply demo repair'}).click();
    await expect(page.locator('.moved')).toHaveCount(4);
    expect(requests).toEqual([]);
    await page.getByRole('link',{name:'Events',exact:true}).click();
    await expect(page.getByRole('button',{name:'Sign in'})).toBeVisible();
    expect(requests[0]).toBe(base+'/api/events/auth/session');
    await page.getByRole('button',{name:'Switch to light mode'}).click();
    await page.goto(base+'/portal-app');
    await expect(page.locator('html')).toHaveCSS('color-scheme','light');
    await page.getByRole('button',{name:'Switch to dark mode'}).click();
    await expect(page.locator('html')).toHaveCSS('color-scheme','dark');
    await expect(page.getByText('Open your event link')).toBeVisible();
  } finally { server.close(); }
});
