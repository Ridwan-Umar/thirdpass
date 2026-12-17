import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import pg from 'pg';
import { startTestServer } from '../scripts/isolated-server.mjs';

const capture = process.env.npm_lifecycle_event==='demo:capture';
const frame = async (page,name) => {
  if (capture) {
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:'docs/images/'+name+'.png',fullPage:true,animations:'disabled'});
  }
};
async function fits(page) {
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
}

test('show a repair and both itineraries without database access', async ({browser}) => {
  const server = await startTestServer('');
  const context = await browser.newContext({viewport:{width:1360,height:1080}});
  const page = await context.newPage();
  const click = name=>page.getByRole('button',{name,exact:true}).click();
  try {
    await page.goto(server.organizer+'/#demo');
    await expect(page.locator('.slot')).toHaveCount(24);
    await fits(page);
    await frame(page,'schedule');
    await click('Preview repair');
    await expect(page.locator('.repair li')).toHaveCount(4);
    await click('Apply demo repair');
    await expect(page.locator('.moved')).toHaveCount(4);
    await frame(page,'repaired');
    await click('See Prism’s visits');
    await expect(page.locator('.next-name')).toHaveText('Dev');
    await expect(page.locator('.itinerary b')).toHaveText(['Kabir','Dev','Noor']);
    await click('Judge');
    await expect(page.locator('.itinerary')).toContainText('Prism');
    await click('Organizer');
    await click('Reset demo');
    await expect(page.locator('.moved')).toHaveCount(0);
    await page.getByRole('link',{name:'Final round'}).click();
    await expect(page).toHaveURL(/#demo\/final-round$/);
    await expect(page.locator('.waiting')).toHaveCount(1);
    await page.getByText('Add five minutes').click();
    await expect(page.getByText('Every team has a final visit',{exact:false})).toBeVisible();
  } finally {
    await context.close();
    await server.stop();
  }
});

test('old rehearsal links open Final round inside Demo',async ({page})=>{
  const server = await startTestServer('');
  try {
    await page.setViewportSize({width:360,height:760});
    await page.goto(server.organizer+'/#rehearsal');
    const main = page.getByRole('navigation',{name:'Organizer workspace'});
    const scenarios = page.getByRole('navigation',{name:'Demo scenarios'});
    await expect(main.getByRole('link')).toHaveText(['Events','Demo']);
    await expect(main.getByRole('link',{name:'Demo'})).toHaveAttribute('aria-current','page');
    await expect(scenarios.getByRole('link',{name:'Final round'})).toHaveAttribute('aria-current','page');
    await expect(page.locator('.waiting')).toHaveCount(1);
    await fits(page);
    await scenarios.getByRole('link',{name:'Schedule repair'}).click();
    await expect(page.getByRole('button',{name:'Preview repair'})).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('heading',{name:'Final round'})).toBeVisible();
  } finally { await server.stop(); }
});

test('mobile organizer can filter visits, preview the repair and switch roles',async ({page})=>{
  const server = await startTestServer('');
  try {
    await page.setViewportSize({width:375,height:812});
    await page.goto(server.organizer+'/#demo');
    await page.getByLabel('Filter by team').selectOption('Prism');
    await expect(page.locator('.visit-list tbody tr')).toHaveCount(3);
    await fits(page);
    await page.getByRole('button',{name:'Preview repair'}).click();
    await fits(page);
    await page.getByRole('button',{name:'Apply demo repair'}).click();
    await page.getByRole('button',{name:'Participant'}).click();
    await expect(page.locator('.next-name')).toHaveText('Dev');
    await fits(page);
    await frame(page,'participant');
  } finally { await server.stop(); }
});

test('organizer, judge and team stay in sync through recovery', async ({page,context})=>{
  if (existsSync('.env')) process.loadEnvFile('.env');
  const connection = process.env.THIRDPASS_TEST_DATABASE_URL || process.env.DATABASE_URL;
  test.skip(!connection, 'Requires a local PostgreSQL setup or a dedicated test database.');
  const url = new URL(connection);
  if (!process.env.THIRDPASS_TEST_DATABASE_URL) expect(['127.0.0.1','localhost','[::1]']).toContain(url.hostname);
  const db = new pg.Client({connectionString:url.href});
  const schema = 'thirdpass_ui_'+randomUUID().replaceAll('-','');
  await db.connect();
  let server;
  try {
    await db.query('CREATE SCHEMA '+schema);
    url.searchParams.set('options','-c search_path='+schema);
    server = await startTestServer(url.href);
    await page.goto(server.organizer+'/#events');
    const password = randomUUID();
    const email = 'organizer@example.test';
    const button = name=>page.getByRole('button',{name,exact:true});
    await expect(button('Sign in')).toBeVisible();
    await frame(page,'sign-in');
    await button('Create account').click();
    await page.getByLabel('Full name').fill('Aarav Sen');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password',{exact:true}).fill(password);
    await button('Create account').click();
    await expect(page.locator('.library')).toBeVisible();
    await page.locator('.bar a[href="#home"]').click();
    await page.getByRole('link',{name:'Dashboard'}).click();
    await expect(page.locator('.library')).toBeVisible();
    await page.locator('.bar a[href="#home"]').click();
    await page.reload();
    await button('Profile for Aarav Sen').click();
    await expect(page.locator('#profile-panel')).toContainText(email);
    await page.getByRole('link',{name:'My events'}).click();
    await page.getByRole('link',{name:'Try the 8-team benchmark'}).click();
    await page.getByLabel('Event name').fill('Campus Innovation Expo');
    await page.getByLabel('Date',{exact:true}).fill('2027-01-17');
    await page.getByRole('button',{name:'Save event'}).click();
    await page.getByRole('button',{name:'Generate schedule'}).click();
    await expect(page.locator('.slot')).toHaveCount(24);
    await page.getByText('Simulate judge departures',{exact:false}).click();
    await page.getByLabel('Departure time').fill('14:15');
    await page.getByRole('button',{name:'Run comparison'}).click();
    await expect(page.locator('.coverage-bar strong')).toHaveText(['4 / 4','2 / 4']);
    await page.locator('.simulation > summary').click();
    await page.getByText('Judge and team links').click();
    // Exercise sharing without touching the developer's clipboard.
    await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{
      writeText:async url=>{window.sharedLink=url;}
    }}));
    await button('Copy link for Judge 1').click();
    await expect(button('Copy link for Judge 1')).toHaveText('Copied');
    expect(await page.evaluate(()=>window.sharedLink)).toBe(
      await page.getByRole('link',{name:'Open judge link for Judge 1',exact:true}).getAttribute('href'));
    async function open(role) {
      const href = await page.getByRole('link',{name:'Open '+role,exact:true}).getAttribute('href');
      expect(new URL(href).origin).toBe(server.portalOrigin);
      const tab = await context.newPage();
      await tab.setViewportSize({width:390,height:844});
      await tab.goto(href);
      await expect(tab.locator('.next-name')).toBeVisible();
      return tab;
    }
    const judge = await open('judge link for Judge 1');
    const teamName = await judge.locator('.next-name').innerText();
    const team = await open('team link for '+teamName);
    await judge.getByRole('button',{name:'Start visit'}).click();
    await expect(team.getByText('Visit in progress')).toBeVisible();
    await expect(judge.getByRole('button',{name:'Mark complete'})).toBeEnabled();
    await fits(judge);
    await frame(judge,'judge');
    await judge.getByRole('button',{name:'Mark complete'}).click();
    await expect(team.getByText('1 of 3')).toBeVisible();
    await page.getByText('Recover schedule',{exact:true}).click();
    await page.getByLabel('Judge leaving').selectOption('Judge 1');
    await page.getByLabel('Unavailable from').fill('14:15');
    await page.getByRole('button',{name:'Preview changes'}).click();
    await expect(page.locator('.proposal tbody tr')).toHaveCount(4);
    await page.getByRole('button',{name:'Publish changes'}).click();
    await expect(page.locator('.absences')).toContainText('Judge 1');
    await page.getByRole('link',{name:'All events'}).click();
    await expect(page.locator('.event-card')).toContainText('1 of 24 reviews');
    await frame(page,'events');
    await button('Sign out').click();
    await expect(button('Sign in')).toBeVisible();
    await expect(page.locator('.event-card')).toHaveCount(0);
    await page.setViewportSize({width:360,height:760});
    await fits(page);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password',{exact:true}).fill(randomUUID());
    await button('Sign in').click();
    await expect(page.getByRole('alert')).toContainText('incorrect');
    await page.getByLabel('Password',{exact:true}).fill(password);
    await button('Sign in').click();
    await expect(page.locator('.event-card')).toContainText('Campus Innovation Expo');
    await page.getByLabel('Search events').fill('unmatched');
    await expect(page.locator('.event-card')).toHaveCount(0);
    await page.getByText('Clear filters').click();
    await page.setViewportSize({width:360,height:760});
    await fits(page);
    if (capture) await page.screenshot({path:'.local/mobile-library.png',fullPage:true});
    await page.locator('.event-card').click();
    await expect(page.locator('.visit-list')).toBeVisible();
    await fits(page);
    // A logout from the landing page should also close the workspace in another tab.
    const home = await context.newPage();
    await home.goto(server.organizer);
    await home.getByRole('button',{name:'Profile for Aarav Sen'}).click();
    await home.getByRole('button',{name:'Sign out'}).click();
    await expect(home.getByRole('link',{name:'Sign in',exact:true})).toBeVisible();
    await expect(button('Sign in')).toBeVisible();
    await expect(page.locator('.visit-list')).toHaveCount(0);
  } finally {
    // Close all three browser clients before tearing down their WebSocket listeners.
    await Promise.all(context.pages().map(tab=>tab.close()));
    try { await server?.stop(); }
    finally {
      try { await db.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE'); }
      finally { await db.end(); }
    }
  }
});
