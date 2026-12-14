import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const errs = [];
for (const scheme of ['light', 'dark']) {
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: scheme })).newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('http://localhost:4173/butt-out/'); await p.waitForTimeout(1200);
  await p.screenshot({ path: `/tmp/logo-landing-${scheme}.png` });
  await p.goto('http://localhost:4173/butt-out/?demo'); await p.waitForSelector('.ring');
  await p.click('.tabbar button[aria-label="me"]'); await p.click('button:has-text("Start")'); await p.waitForTimeout(1200);
  await p.screenshot({ path: `/tmp/logo-tour-${scheme}.png` });
}
console.log(JSON.stringify(errs));
await b.close();
