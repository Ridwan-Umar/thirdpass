import { test, expect } from '@playwright/test';
import { startTestServer } from '../scripts/isolated-server.mjs';

const screen = async (page,name)=>{
  await page.evaluate(()=>document.fonts.ready);
  if (process.env.THIRDPASS_PREVIEW) await page.screenshot({path:'.local/'+name+'.png',animations:'disabled'});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name).toBe(true);
};

test('landing page runs locally, carries counts into the builder and keeps the framed design',async ({page})=>{
  const server=await startTestServer('');
  const api=[];
  page.on('request',r=>{if (r.url().includes('/api/')) api.push(r.url());});
  try {
    await page.goto(server.organizer);
    await expect(page.getByRole('heading',{level:1})).toContainText('Hackathon');
    await page.setViewportSize({width:1440,height:960});
    await expect(page.locator('html')).toHaveCSS('color-scheme','dark');
    await expect(page.locator('.hero')).toHaveCSS('color','rgb(18, 18, 17)');
    await screen(page,'home');
    for (const width of [320,390,768,1024]) {
      await page.setViewportSize({width,height:844});
      await screen(page,'home-'+width);
    }
    await page.setViewportSize({width:390,height:844});
    await page.getByRole('button',{name:'Site menu'}).click();
    await page.getByRole('link',{name:'Schedule builder'}).click();
    await expect(page.getByRole('button',{name:'Site menu'})).toHaveAttribute('aria-expanded','false');
    await page.getByRole('button',{name:'Increase Teams'}).click();
    await page.getByRole('spinbutton',{name:'Judges'}).fill('2');
    await expect(page.getByRole('status')).toHaveText('18 of 27 visits scheduled');
    await screen(page,'mobile-builder');
    await page.getByRole('link',{name:'Open full schedule'}).click();
    await expect(page.getByRole('slider',{name:'Teams'})).toHaveValue('9');
    await expect(page.getByRole('slider',{name:'Judges'})).toHaveValue('2');
    await expect(page.locator('.notice')).toContainText('18 of 27');
    // Navigation checks the account, but the public builder works with no database.
    expect(api).toEqual([server.organizer+'/api/events/auth/session']);
    await page.goto(server.organizer+'/#signup');
    await expect(page.getByRole('heading',{name:'Create an account'})).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('temporarily unavailable');
    await screen(page,'mobile-signup');
    await page.getByRole('button',{name:'Sign in'}).click();
    await page.setViewportSize({width:1280,height:850});
    await screen(page,'login');
  } finally {await server.stop();}
});

test('homepage restores the organizer and handles the profile menu on phones and desktop',async ({page})=>{
  const server=await startTestServer('');
  const user={id:'123',name:'Alexandria Verma',email:'alexandria@example.test'};
  let signedIn=true;
  await page.route('**/api/events/auth/session',route=>route.fulfill(signedIn ?
    {json:{user}} : {status:401,json:{error:'Please sign in'}}));
  await page.route('**/api/events/auth/logout',route=>{
    expect(route.request().method()).toBe('POST');
    signedIn=false;
    return route.fulfill({status:204});
  });
  try {
    await page.goto(server.organizer);
    const profile=page.getByRole('button',{name:'Profile for '+user.name});
    const dashboard=page.getByRole('link',{name:'Dashboard',exact:true});
    const panel=page.locator('#profile-panel');
    await expect(profile).toBeVisible();
    await expect(page.getByRole('link',{name:'Sign in'})).toHaveCount(0);
    await expect(page.getByRole('link',{name:'Create an event'})).toHaveAttribute('href','#events/new');
    for(const width of [1440,1121,861,390,320]){
      await page.setViewportSize({width,height:844});
      await expect(dashboard).toBeInViewport({ratio:1});
      await profile.click();
      await expect(panel).toBeInViewport({ratio:1});
      await expect(panel).toContainText(user.name);
      await expect(panel).toContainText(user.email);
      await expect(panel.getByRole('link',{name:'My events'})).toHaveAttribute('href','#events');
      await screen(page,'profile-'+width);
      await page.keyboard.press('Escape');
      await expect(panel).toBeHidden();
      await expect(profile).toBeFocused();
    }
    const menu=page.getByRole('button',{name:'Site menu'});
    await profile.click();
    await menu.click();
    await expect(panel).toBeHidden();
    await profile.click();
    await expect(menu).toHaveAttribute('aria-expanded','false');
    await panel.getByRole('button',{name:'Sign out'}).click();
    await expect(page.getByRole('link',{name:'Sign in',exact:true})).toBeVisible();
    await expect(page).toHaveURL(server.organizer+'/');
    await page.reload();
    await expect(page.getByRole('link',{name:'Sign in',exact:true})).toBeVisible();
    await expect(profile).toHaveCount(0);
  } finally {await server.stop();}
});

test('home illustrates the sample repair and opens the selected role',async ({page})=>{
  const server=await startTestServer('');
  try {
    await page.setViewportSize({width:1280,height:720});
    await page.goto(server.organizer);
    await screen(page,'redesign-laptop');
    await expect(page.locator('.scene img')).toHaveJSProperty('complete',true);
    expect(await page.locator('.scene img').evaluate(image=>image.naturalWidth)).toBeGreaterThan(0);
    await page.getByRole('link',{name:'How it works'}).click();
    const example=page.locator('.example');
    await example.getByText('Asha leaves early').click();
    await expect(example.locator('.absent')).toHaveCount(3);
    await expect(example).toContainText('21 of 24');
    await example.getByText('Repair schedule').click();
    await expect(example).toContainText('24 of 24');
    const moves=await page.locator('.move').allTextContents();
    await page.locator('.highlights').scrollIntoViewIfNeeded();
    await screen(page,'redesign-repair');
    await example.getByText('Replay example').click();
    await expect(example.locator('.move-list')).toHaveAttribute('data-phase','0');
    await page.getByRole('link',{name:'Roles',exact:true}).click();
    await expect(page.locator('.role-card:visible')).toHaveCount(3);
    await page.getByRole('link',{name:'View judge demo'}).click();
    await expect(page.locator('.role-picker select')).toHaveValue('Noor');
    await page.goBack();
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.setViewportSize({width:390,height:844});
    await expect(page.locator('.scene img')).toHaveCSS('animation-name','none');
    await page.getByRole('button',{name:'Next role'}).click();
    await expect(page.getByRole('heading',{name:'Judge',exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Previous role'}).click();
    await page.getByRole('button',{name:'Previous role'}).click();
    await screen(page,'redesign-roles');
    await page.getByRole('link',{name:'View participant demo'}).click();
    await expect(page.locator('.role-picker select')).toHaveValue('Prism');
    await page.getByRole('button',{name:'Organizer',exact:true}).click();
    await page.getByRole('button',{name:'Preview repair'}).click();
    const changes=await page.locator('.repair li').allTextContents();
    expect(moves.sort()).toEqual(changes.map(text=>text.replace(/(Noor|Asha) .* → /,'')).sort());
  } finally {await server.stop();}
});

test('blocked storage keeps the dark default and allows temporary theme changes',async ({page})=>{
  const server=await startTestServer('');
  try {
    await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{
      get(){throw new DOMException('Storage disabled','SecurityError');}
    }));
    await page.goto(server.organizer+'/portal-app');
    await expect(page.locator('html')).toHaveCSS('color-scheme','dark');
    await page.getByRole('button',{name:'Switch to light mode'}).click();
    await expect(page.locator('html')).toHaveCSS('color-scheme','light');
    await page.reload();
    await expect(page.locator('html')).toHaveCSS('color-scheme','dark');
  } finally {await server.stop();}
});

test('team itineraries open in grid and list views, and close by keyboard',async ({page})=>{
  const server=await startTestServer('');
  try {
    await page.goto(server.organizer+'/#demo');
    await expect(page.locator('.slot')).toHaveCount(24);
    await screen(page,'schedule-grid');
    await page.locator('.slot').filter({hasText:'Prism'}).first().click();
    const detail=page.getByRole('dialog',{name:'Prism'});
    await expect(detail.getByRole('listitem')).toHaveCount(3);
    await page.keyboard.press('Escape');
    await expect(detail).toHaveCount(0);
    await page.getByRole('button',{name:'List',exact:true}).click();
    await page.setViewportSize({width:360,height:804});
    await expect(page.getByRole('button',{name:'Switch to light mode'})).toBeVisible();
    await page.getByRole('button',{name:'Prism',exact:true}).first().click();
    await expect(detail.getByRole('listitem')).toHaveCount(3);
    await screen(page,'team-itinerary');
    await page.getByRole('button',{name:'Close itinerary'}).click();
    await page.getByRole('button',{name:'Judge',exact:true}).click();
    await expect(page.locator('.itinerary li[aria-current="step"]')).toHaveCount(1);
    await screen(page,'judge-preview');
    await page.getByRole('button',{name:'Participant',exact:true}).click();
    await screen(page,'participant-preview');
  } finally {await server.stop();}
});

test('the homepage keeps a still stopwatch when the 3D bundle cannot load',async ({page})=>{
  const server=await startTestServer('');
  try {
    await page.route('**/assets/kinetic.js',route=>route.abort());
    await page.goto(server.organizer);
    const poster=page.locator('.scene img');
    await expect(poster).toBeVisible();
    await expect(poster).toHaveJSProperty('complete',true);
    expect(await poster.evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);
    await expect(page.getByRole('group',{name:'Motion'})).toHaveCount(0);
    await page.getByRole('link',{name:'Try the demo'}).click();
    await expect(page.locator('.slot')).toHaveCount(24);
  } finally {await server.stop();}
});

test('the workspace remembers its theme across reloads',async ({page})=>{
  const server=await startTestServer('');
  try {
    await page.goto(server.organizer+'/#demo');
    for(const theme of ['light','dark']){
      await page.getByRole('button',{name:'Switch to '+theme+' mode'}).click();
      await page.reload();
      await expect(page.locator('html')).toHaveCSS('color-scheme',theme);
    }
  } finally {await server.stop();}
});
