import { chromium } from 'playwright';
const out = process.argv[2] || '/tmp/shots';
const scheme = process.argv[3] || 'light';
import { mkdirSync } from 'node:fs'; mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: scheme, hasTouch: true });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
const shot = async (n) => { await page.waitForTimeout(450); await page.screenshot({ path: `${out}/${scheme}-${n}.png` }); };
const tab = async (n) => { await page.click(`.tabbar button[aria-label="${n}"]`); await page.waitForTimeout(300); };

await page.goto('http://localhost:4173/butt-out/?demo');
await page.waitForSelector('.ring');
await shot('01-today');
await page.click('[aria-label="Log half"]'); await shot('02-logged-toast');
await page.click('[data-tour="why"]'); await shot('03-why'); await page.click('.sheet .btn.sm');
await page.evaluate(() => window.scrollTo(0, 2000)); await shot('04-today-bottom');
await tab('squad'); await shot('05-squad');
await page.click('.seg button:nth-child(2)'); await shot('06-feed');
await page.click('.seg button:nth-child(1)');
await page.click('.list button:nth-child(1)'); await shot('07-member-sheet');
await page.keyboard.press('Escape');
await tab('hobbies'); await shot('08-hobbies');
await page.click('[data-tour="spend"]'); await page.fill('input[inputmode="decimal"]', '4000'); await shot('09-spend-sheet');
await page.click('.sheet .btn.fire'); await shot('10-after-spend');
await tab('plans'); await shot('11-plans');
await page.click('[data-tour="newplan"]'); await page.fill('.sheet input[placeholder="Pottery class"]', 'Bouldering'); await page.fill('.sheet input[placeholder="3000"]', '2400');
await page.click('.sheet .chip:has-text("By %")'); await shot('12-newplan'); await page.keyboard.press('Escape');
await tab('me'); await shot('13-me');
await page.click('button:has-text("iPhone setup")'); await shot('14-ios-guide'); await page.keyboard.press('Escape');
await tab('today');
await page.click('[data-tour="craving"]'); await shot('15-craving');
await page.click('button:has-text("Memory")'); await shot('16-memory'); await page.click('.game .btn.sm');
// tour
await tab('me'); await page.click('button:has-text("Start")');
for (let i = 0; i < 15; i++) {
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/${scheme}-tour-${String(i).padStart(2, '0')}.png` });
  const hasNext = await page.locator('.tour-card .btn.fire').count();
  if (hasNext) await page.click('.tour-card .btn.fire');
  else if (await page.locator('.tour-card').count()) await page.click('[data-tour="loghalf"]', { force: true });
  else break;
}
await page.waitForTimeout(600);
await shot('99-after-tour');
console.log(JSON.stringify({ errors }, null, 1));
await browser.close();
