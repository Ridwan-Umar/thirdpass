import { test, expect } from '@playwright/test';
import { once } from 'node:events';
import { execFileSync } from 'node:child_process';
import express from 'express';

test('the standalone demo works without API access',async ({page})=>{
  const out = '.local/showcase';
  execFileSync(process.execPath,['scripts/build-showcase.mjs',out]);
  const server = express().use(express.static(out)).listen(0,'127.0.0.1');
  try {
    await once(server,'listening');
    const failures = [];
    page.on('pageerror',err=>failures.push(err.message));
    page.on('request',request=>{
      if (request.url().includes('/api/')) failures.push(request.url());
    });
    await page.goto('http://127.0.0.1:'+server.address().port);
    await expect(page.locator('html')).toHaveCSS('color-scheme','dark');
    await expect(page.locator('.slot')).toHaveCount(24);
    await page.getByRole('button',{name:'Preview repair'}).click();
    await page.getByRole('button',{name:'Apply demo repair'}).click();
    await expect(page.locator('.moved')).toHaveCount(4);
    await page.getByRole('link',{name:'Final round'}).click();
    await expect(page.locator('.waiting')).toHaveCount(1);
    await page.getByText('Swap in round 2').click();
    await expect(page.locator('.waiting')).toHaveCount(0);
    await page.getByRole('link',{name:'Custom schedule'}).click();
    await expect(page.locator('.notice')).toContainText('36 of 36');
    await page.getByRole('slider',{name:'Judges'}).press('Home');
    await expect(page.locator('.notice')).toContainText('12 of 36');
    await page.getByRole('button',{name:'Try 180 teams'}).click();
    await expect(page.locator('.notice')).toContainText('540 of 540');
    await page.setViewportSize({width:360,height:760});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.getByRole('link',{name:'Schedule repair'}).click();
    await expect(page.getByRole('button',{name:'Preview repair'})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    expect(failures).toEqual([]);
  } finally { server.close(); }
});
