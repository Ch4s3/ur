// Map input checks: drags, cursor zoom, Escape and right-click, and clicks and keys while a day settles.
// Usage: UR_PLAYWRIGHT=/path/to/node_modules/playwright node input.cjs <site url> [new|day|autosave]
const assert = require('node:assert/strict');
const { chromium } = require(process.env.UR_PLAYWRIGHT ?? 'playwright');

const base = process.argv[2], only = process.argv[3];
if (!base) throw new Error('Usage: node input.cjs <site url> [new|day|autosave]');
const software = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

async function withPage(query, run, viewport = { width: 1280, height: 800 }) {
  const browser = await chromium.launch({ args: software });
  try {
    const page = await browser.newPage({ viewport });
    page.setDefaultTimeout(30000);
    // Draw the 3D view at a quarter of its resolution, so software rendering keeps up.
    await page.addInitScript(() => Object.defineProperty(window, 'devicePixelRatio', { get: () => 0.25 }));
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(new URL(query, base).href);
    await page.waitForFunction(() => document.documentElement.dataset.ready === 'true', null, { timeout: 60000 });
    await run(page);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
const sceneReady = page => page.waitForFunction(() =>
  document.documentElement.dataset.sceneReady === 'true' && !document.querySelector('#game-menu').open, null, { timeout: 60000 });
const text = (page, selector) => page.locator(selector).innerText();
const parcelAt = async (page, x, y) => {
  await page.mouse.move(x + 1, y);
  await page.mouse.move(x, y);
  return page.locator('#parcel').textContent();
};
const drag = async (page, from, to, button = 'left') => {
  await page.mouse.move(...from);
  await page.mouse.down({ button });
  await page.mouse.move(...to, { steps: 3 });
  await page.mouse.up({ button });
};

// A new city: look around, found a harbour, build a street from the guide, then come back to it.
async function newCity(page) {
  assert.equal(await page.locator('#menu-continue').isVisible(), false, 'no save, no Continue');
  await page.click('#new-city');
  await page.click('#new-region');
  await page.fill('#region-seed', 'ABC');
  await page.click('#create-region');
  await sceneReady(page);

  const site = await page.evaluate(async () => {
    const canvas = document.querySelector('#world');
    for (let y = 300; y < 620; y += 12) for (let x = 440; x < 1000; x += 12) {
      canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse' }));
      if (!document.querySelector('#cursor-label').hidden) return [x, y];
    }
    return null;
  });
  assert.ok(site, 'a founding site shows its label');
  await drag(page, site, [site[0] + 60, site[1] + 40]);
  assert.match(await text(page, '#starter-title'), /Found a harbour/, 'a drag over a site does not found it');
  await page.mouse.click(site[0] + 60, site[1] + 40);
  await page.waitForSelector('#toolbar:not([hidden])');
  assert.match(await text(page, '#starter-progress'), /Step 2 of 7/);
  assert.match(await text(page, '#starter-paused'), /Paused/);
  assert.equal(await page.locator('#starter-tools button').count(), 1);

  // The founding tool is a street. Escape puts it away before it opens the menu.
  assert.ok(await page.locator('#plan-controls').isVisible());
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#plan-controls').isVisible(), false, 'Escape puts the tool away');
  assert.equal(await page.locator('#tool-drawer').isVisible(), false);
  assert.equal(await page.locator('#game-menu[open]').count(), 0);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#game-menu[open]').count(), 1, 'the next Escape opens the menu');
  await page.keyboard.press('Escape');

  await page.click('#starter-tools button');
  assert.ok(await page.locator('#plan-controls').isVisible(), 'the guide picks the tool');
  await page.mouse.click(700, 420, { button: 'right' });
  assert.equal(await page.locator('#plan-controls').isVisible(), false, 'a right click puts the tool away');

  // Shortcut pages go straight back to the city.
  await page.keyboard.press('?');
  assert.equal(await text(page, '#menu-title'), 'Controls');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#game-menu[open]').count(), 0);
  await page.keyboard.press('Control+s');
  assert.equal(await text(page, '#menu-title'), 'Save city');
  await page.click('[data-save-slot="1"]:enabled');
  await page.waitForFunction(() => /Saved to Slot 1/.test(document.querySelector('#slot-notice').textContent));
  const residents = await page.locator('#city-residents').textContent();

  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ready === 'true', null, { timeout: 60000 });
  await page.click('#menu-continue');
  await sceneReady(page);
  assert.equal(await page.locator('#city-residents').textContent(), residents, 'Continue loads the city');
}

// The autosave is written behind a running game, and Continue offers it.
async function autosave(page) {
  await page.click('#new-city');
  await page.fill('#city-name', 'Eridu');
  await page.click('[data-scenario="3"]');
  await sceneReady(page);
  await page.click('[data-speed="4"]');
  await page.waitForFunction(() => document.documentElement.dataset.settling === 'true', null, { timeout: 60000, polling: 'raf' });
  await page.evaluate(() => new Promise((resolve, reject) => {
    const started = performance.now();
    const open = indexedDB.open('ur-browser');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => (function poll() {
      const read = open.result.transaction('cities').objectStore('cities').get('autosave');
      read.onsuccess = () => {
        if (read.result) { open.result.close(); resolve(); }
        else if (performance.now() - started > 60000) reject(new Error('no autosave'));
        else setTimeout(poll, 200);
      };
    })();
  }));
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.ready === 'true', null, { timeout: 60000 });
  await page.waitForSelector('#menu-continue:not([hidden])');
  assert.match(await text(page, '#menu-continue'), /Eridu · Month \d+ · Day \d+ · Saved/);
  await page.click('#menu-continue');
  await sceneReady(page);
}

// A running city: the camera moves and the player's input survives a settling day.
async function settlingDay(page) {
  const centre = [640, 420];
  await page.keyboard.press('Escape');
  if (await page.locator('#game-menu[open]').count()) await page.keyboard.press('Escape');

  const before = await parcelAt(page, ...centre);
  await page.mouse.wheel(0, -100);
  await page.waitForTimeout(300);
  assert.equal(await parcelAt(page, ...centre), before, 'the wheel keeps the parcel under the cursor');
  await drag(page, centre, [760, 480], 'right');
  await page.waitForTimeout(300);
  assert.equal(await parcelAt(page, 760, 480), before, 'a drag carries the parcel with it');

  // Stay in the page: a settling day can be shorter than a trip to the browser and back.
  const result = await page.evaluate(() => new Promise((resolve, reject) => {
    const canvas = document.querySelector('#world');
    const settling = () => document.documentElement.dataset.settling === 'true';
    const speed = () => document.querySelector('#game-speed [aria-pressed="true"]').dataset.speed;
    const started = performance.now();
    const report = {};
    canvas.focus();
    document.querySelector('[data-speed="4"]').click();
    canvas.focus();
    (function wait() {
      if (performance.now() - started > 40000) return reject(new Error('no day settled'));
      if (!report.held && settling()) {
        report.held = true;
        report.focused = document.activeElement === canvas;
        report.disabled = document.querySelector('[data-speed="2"]').disabled;
        document.querySelector('[data-speed="2"]').click();
        canvas.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
        report.during = speed();
      } else if (report.held && !settling()) {
        report.after = speed();
        report.paused = document.querySelector('[data-speed="0"]').getAttribute('aria-pressed');
        report.stillFocused = document.activeElement === canvas;
        return resolve(report);
      }
      requestAnimationFrame(wait);
    })();
  }));
  assert.deepEqual(result, { held: true, focused: true, disabled: false, during: '4', after: '0', paused: 'true', stillFocused: true },
    'the speed click and then the pause key act once the day is settled');
}

(async () => {
  const runs = [];
  if (!only || only === 'new') runs.push(withPage('', newCity).then(() => console.log('new city input passed')));
  if (!only || only === 'day') runs.push(withPage('?showcase', settlingDay).then(() => console.log('settling day input passed')));
  if (!only || only === 'autosave') runs.push(withPage('', autosave, { width: 800, height: 500 }).then(() => console.log('autosave passed')));
  await Promise.all(runs);
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
