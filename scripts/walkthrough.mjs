import { chromium, expect } from '@playwright/test';
import { startTestServer } from './isolated-server.mjs';

// The recording uses the public sample only. Keep captions outside the application.
const server = await startTestServer('');
let browser;
try {
  browser = await chromium.launch({channel:process.env.THIRDPASS_BROWSER || 'chrome'});
  const size = {width:1440, height:900};
  const home = await browser.newPage({viewport:size});
  await home.goto(server.organizer);
  await home.evaluate(()=>document.fonts.ready);
  await expect(home.locator('.scene img')).toHaveJSProperty('complete',true);
  await home.waitForTimeout(1450);
  await home.screenshot({path:'docs/images/home.png'});
  await home.getByRole('link',{name:'Roles',exact:true}).click();
  await expect(home.locator('.role-card:visible')).toHaveCount(3);
  await home.locator('.role-face img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
  await home.locator('#roles').screenshot({path:'docs/images/roles.png',animations:'disabled'});
  await home.close();

  const viewport = {...size,height:size.height+88};
  const context = await browser.newContext({viewport,recordVideo:{dir:'.local/video',size:viewport}});
  const page = await context.newPage();
  await page.route('**/walkthrough',route=>route.fulfill({
    contentType:'text/html',
    body:`<!doctype html><style>
      @font-face{font-family:DM;src:url(/dm-sans.woff2)}
      body{margin:0;background:#1c1c1e;color:#fffaf0;font:25px DM,Arial,sans-serif}
      iframe{display:block;border:0;width:100%;height:900px}
      footer{display:flex;align-items:center;gap:30px;height:87px;padding:0 42px;border-top:1px solid #535351}
      b{color:#f4ff74;font-size:19px;min-width:162px;font-weight:550}
      span{letter-spacing:-.04em}
      small{margin-left:auto;color:#c1bfba;font-size:18px}
    </style>
    <iframe src="/"></iframe>
    <footer><b>01 / ThirdPass</b><span>Eight teams need three different judges each.</span><small>thirdpass.vercel.app</small></footer>`
  }));
  await page.goto(server.organizer+'/walkthrough');
  const app = page.frames().find(frame=>frame.parentFrame()===page.mainFrame());
  await expect(app.locator('.hero')).toBeVisible();
  // Fit the entire timetable above the captions without cropping the last slot.
  await app.addStyleTag({content:`
    html:has(.demo) { zoom:.79; }
    html:has(.portal) { zoom:.84; }
    ::-webkit-scrollbar { display:none; }
  `});
  const hold=ms=>page.waitForTimeout(ms);
  async function caption(step,copy){
    await page.locator('footer').evaluate((el,[step,copy])=>{
      el.querySelector('b').textContent=step;
      el.querySelector('span').textContent=copy;
    },[step,copy]);
  }
  async function select(role,name){
    const control=app.getByRole(role,{name,exact:true});
    await control.hover();
    await hold(480);
    await control.click();
    await page.mouse.move(12,12);
  }
  await page.mouse.move(1010,410,{steps:16});
  await hold(3400);
  await select('link','Try the demo');
  await expect(app.locator('.slot')).toHaveCount(24);
  await caption('02 / Organizer','Asha leaves at 14:15. Three of her visits still need a judge.');
  await hold(4100);
  await select('button','Preview repair');
  await expect(app.locator('.repair li')).toHaveCount(4);
  await caption('03 / Preview','Moving Orbit to Dev frees Noor to review Bluebird at 14:20.');
  await hold(5100);
  await select('button','Apply demo repair');
  await expect(app.locator('.moved')).toHaveCount(4);
  await caption('04 / Repair','Four visits move. All 24 fit, and the 12 completed reviews stay in place.');
  await hold(4600);
  await select('button','See Prism’s visits');
  await expect(app.locator('.itinerary b')).toHaveText(['Kabir','Dev','Noor']);
  await caption('05 / Participant','Prism keeps its 14:20 visit with Dev and meets Noor at 14:30.');
  await hold(3800);
  await select('button','Judge');
  await expect(app.locator('.itinerary')).toContainText('Prism');
  await caption('06 / Judge','Noor’s timetable now includes Bluebird and Prism.');
  await hold(1100);
  await app.locator('.itinerary').evaluate(el=>el.scrollIntoView({behavior:'smooth',block:'end'}));
  await expect(app.locator('.itinerary').getByText('Prism',{exact:true})).toBeInViewport();
  await hold(2600);
  await app.evaluate(()=>window.scrollTo({top:0,behavior:'smooth'}));
  await hold(650);
  await select('link','Custom schedule');
  await select('button','Try 180 teams');
  await expect(app.locator('.notice')).toContainText('540 of 540');
  await caption('07 / Builder','Try a larger event with 180 teams, 24 judges and 540 visits in two hours.');
  await hold(4200);
  await context.close();
  await page.video().saveAs('docs/thirdpass-demo.webm');
} finally {
  await browser?.close();
  await server.stop();
}
