// The trash truck popup: click the truck in the sanitation demo and check the popup, then close it.
// Usage: UR_PLAYWRIGHT=/path/to/node_modules/playwright node truck.cjs <site url> [screenshot.png]
const assert = require('node:assert/strict');
const { chromium } = require(process.env.UR_PLAYWRIGHT ?? 'playwright');

const base = process.argv[2];
if (!base) throw new Error('Usage: node truck.cjs <site url> [screenshot.png]');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-webgpu'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.setDefaultTimeout(90000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(new URL('?demo=16', base).href);
    await page.waitForFunction(() => document.documentElement.dataset.sceneReady === 'true');
    await page.locator('#game-menu[open]').count() && await page.keyboard.press('Escape');
    await page.locator('#inspect').click();
    // Run the day until the truck is on its round, then click it.
    const popup = page.locator('#truck-popup');
    let opened = false;
    for (let attempt = 0; attempt < 400 && !opened; attempt++) {
      if (await page.evaluate(() => document.querySelector('#world').dataset.truck ?? null)) {
        // Stop the clock so the truck stands where it is clicked.
        await page.locator('#game-speed [data-speed="0"]').click();
        const spot = await page.evaluate(() => document.querySelector('#world').dataset.truck ?? null);
        if (spot) {
          const [x, y] = spot.split(',').map(Number);
          await page.mouse.click(x, y);
          opened = await popup.isVisible();
        }
        if (!opened) await page.locator('#game-speed [data-speed="1"]').click();
      }
      if (!opened) await page.waitForTimeout(100);
    }
    assert.ok(opened, 'clicking the truck opens its popup');
    assert.match(await popup.innerText(), /Trash truck[\s\S]*Driver ·/);
    assert.ok(await page.locator('#truck-route line').count() > 0, 'the route is drawn');
    if (process.argv[3]) await page.screenshot({ path: process.argv[3] });
    await popup.locator('[data-field="close"]').click();
    assert.ok(!(await popup.isVisible()), 'the close button closes the popup');
    assert.deepEqual(errors, []);
    console.log('truck passed.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
