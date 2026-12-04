// The utility inspector: open the power layer in the feeder demo, click the housing lot behind the
// full feeder, read the panel, draft the repair, and page the alerts.
// Usage: UR_PLAYWRIGHT=/path/to/node_modules/playwright node utility.cjs <site url> [screenshot.png]
const assert = require('node:assert/strict');
const { chromium } = require(process.env.UR_PLAYWRIGHT ?? 'playwright');

const base = process.argv[2];
if (!base) throw new Error('Usage: node utility.cjs <site url> [screenshot.png]');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-webgpu'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.setDefaultTimeout(90000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(new URL('?demo=19', base).href);
    await page.waitForFunction(() => document.documentElement.dataset.sceneReady === 'true');
    await page.locator('#game-speed [data-speed="0"]').click();
    // The Layers category, then the power layer card.
    await page.getByRole('button', { name: /^Layers/ }).click();
    await page.getByRole('button', { name: /Electricity/ }).first().click();
    // The housing lot (16, 17) in the demo's camera: cx 100, cz 140, zoom 72, yaw 0.55, at height 8.
    const spot = await page.evaluate(() => {
      const rect = document.querySelector('#world').getBoundingClientRect();
      const yaw = 0.55, scale = rect.width / (2 * 72);
      const dx = 16 * 8 + 4 - 100, dz = 17 * 8 + 4 - 140, h = 8 * 0.25 - 3;
      return { x: rect.left + rect.width / 2 + (dx * Math.cos(yaw) - dz * Math.sin(yaw)) * scale,
        y: rect.top + rect.height / 2 - (h * 0.795 - (dx * Math.sin(yaw) + dz * Math.cos(yaw)) * 0.607) * scale };
    });
    await page.mouse.click(spot.x, spot.y);
    const panel = page.locator('#utility-inspector');
    await panel.waitFor({ state: 'visible' });
    assert.match(await panel.innerText(), /Network · \d+\/\d+ delivered/);
    assert.match(await panel.innerText(), /Feeder at capacity/);
    if (process.argv[3]) await page.screenshot({ path: process.argv[3] });
    // Repair drafts the feeder upgrade: the plan controls appear with the upgrade tool.
    await panel.locator('[data-field="repair"]').click();
    await page.locator('#plan-controls').waitFor({ state: 'visible' });
    assert.match(await page.locator('#plan-tool').innerText(), /feeder|Upgrade|Power/i);
    // Choosing a build tool leaves the layer, so the inspector closes.
    assert.ok(!(await panel.isVisible()), 'the inspector closes when the repair tool is chosen');
    assert.deepEqual(errors, []);
    console.log('utility passed.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
