// Keyboard checks for the web build: Tab speed, policy keys, WASD pan and the F5 screenshot.
// Usage: UR_PLAYWRIGHT=/path/to/node_modules/playwright node keys.cjs <site url>
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require(process.env.UR_PLAYWRIGHT ?? 'playwright');

const base = process.argv[2];
if (!base) throw new Error('Usage: node keys.cjs <site url>');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-webgpu'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    page.setDefaultTimeout(90000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(new URL('?showcase', base).href);
    await page.waitForFunction(() => document.documentElement.dataset.sceneReady === 'true');
    if (await page.locator('#game-menu[open]').count()) {
      await page.locator('#menu-resume:visible, #menu-new:visible, #menu-start:visible').first().click().catch(() => page.keyboard.press('Escape'));
    }
    await page.waitForFunction(() => !document.querySelector('#game-menu[open]'));
    const speed = () => page.evaluate(() => document.querySelector('#game-speed [aria-pressed="true"]').dataset.speed);
    const canvas = page.locator('#world');
    await canvas.focus();

    await page.keyboard.press('Space');
    const seen = [];
    for (let i = 0; i < 5; i++) { await page.keyboard.press('Tab'); seen.push(await speed()); }
    assert.ok(!seen.includes('0'), 'Tab never pauses: ' + seen);
    assert.equal(new Set(seen).size, 4, 'Tab cycles 1x to 4x and wraps: ' + seen);
    assert.equal(seen[0], seen[4], 'the cycle has four steps: ' + seen);

    const before = await speed();
    await page.locator('#menu-open').focus();
    await page.keyboard.press('Tab');
    assert.equal(await speed(), before, 'Tab off the map leaves the speed alone');
    assert.notEqual(await page.evaluate(() => document.activeElement.id), 'menu-open', 'Tab off the map moves focus');

    await page.locator('#details-open').click();
    await canvas.focus();
    const panel = () => page.locator('#details').innerText();
    const panelBefore = await panel();
    await page.keyboard.press(']');
    const raised = await panel();
    await page.keyboard.press('[');
    assert.notEqual(raised, panelBefore, '] changes the details text (tax)');

    const shot = async () => (await page.screenshot({ clip: { x: 300, y: 200, width: 600, height: 400 } })).toString('base64');
    const still = await shot();
    await page.keyboard.down('d'); await page.waitForTimeout(500); await page.keyboard.up('d');
    assert.notEqual(await shot(), still, 'D pans the map');

    await canvas.focus();
    await page.evaluate(() => { window.__urLoaded = true; });
    const download = page.waitForEvent('download');
    await page.keyboard.press('F5');
    const file = await download;
    assert.match(file.suggestedFilename(), /^ur-\d{4}-\d{2}-\d{2}-\d{4}\.png$/);
    const png = fs.readFileSync(await file.path());
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    assert.ok(png.length > 20000, 'the screenshot is not blank (' + png.length + ' bytes)');
    assert.equal(await page.evaluate(() => window.__urLoaded), true, 'F5 did not reload the page');
    assert.deepEqual(errors, []);
    console.log('keys passed: Tab cycle, policy key, WASD, F5 screenshot (' + png.length + ' bytes).');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
