// The citizen inspector: click a walker in the traffic district, read the panel, close it.
// Usage: UR_PLAYWRIGHT=/path/to/node_modules/playwright node citizen.cjs <site url> [screenshot.png]
const assert = require('node:assert/strict');
const { chromium } = require(process.env.UR_PLAYWRIGHT ?? 'playwright');

const base = process.argv[2];
if (!base) throw new Error('Usage: node citizen.cjs <site url> [screenshot.png]');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-webgpu'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.setDefaultTimeout(90000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(new URL('?traffic', base).href);
    await page.waitForFunction(() => document.documentElement.dataset.sceneReady === 'true');
    await page.waitForTimeout(3000);
    await page.locator('#inspect').click();
    await page.locator('#game-speed [data-speed="0"]').click();
    const panel = page.locator('#citizen-panel');
    let opened = false;
    for (let y = 100; y < 800 && !opened; y += 14) {
      for (let x = 20; x < 1420 && !opened; x += 14) {
        await page.mouse.click(x, y);
        opened = await panel.isVisible();
      }
    }
    assert.ok(opened, 'clicking a walker opens the citizen panel');
    const text = await panel.innerText();
    assert.match(text, /household/i);
    assert.match(text, /\d+ \/ 100/);
    if (process.argv[3]) await page.screenshot({ path: process.argv[3] });
    await panel.locator('[data-field="close"]').click();
    assert.ok(!(await panel.isVisible()), 'the close button closes the panel');
    assert.deepEqual(errors, []);
    console.log('citizen passed.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
