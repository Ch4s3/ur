// The WebGL 2 fallback: hide WebGPU, load a coastal demo, run a few days, and check the shaders compiled and the sea drew.
// Usage: UR_PLAYWRIGHT=/path/to/node_modules/playwright node webgl.cjs <site url> [screenshot.png] [query]
const assert = require('node:assert/strict');
const { chromium } = require(process.env.UR_PLAYWRIGHT ?? 'playwright');

const base = process.argv[2];
if (!base) throw new Error('Usage: node webgl.cjs <site url> [screenshot.png] [query]');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.setDefaultTimeout(120000);
    const problems = [];
    page.on('console', message => {
      if (['error', 'warning'].includes(message.type()) && !/404/.test(message.text())) problems.push(message.text().slice(0, 400));
    });
    page.on('pageerror', error => problems.push(`pageerror ${error.message}`));
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined }));
    await page.goto(new URL(process.argv[4] ?? '?demo=11', base).href);
    await page.waitForFunction(() => document.documentElement.dataset.sceneReady === 'true');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.renderer), 'webgl2', 'the fallback renderer is in use');
    await page.locator('#game-speed [data-speed="4"]').click();
    await page.waitForTimeout(6000);
    await page.locator('#game-speed [data-speed="0"]').click();
    await page.mouse.move(720, 450);
    for (let i = 0; i < 10; i++) await page.mouse.wheel(0, 500);
    await page.waitForTimeout(1500);
    if (process.argv[3]) await page.screenshot({ path: process.argv[3] });
    assert.deepEqual(problems, []);
    console.log('webgl passed.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
