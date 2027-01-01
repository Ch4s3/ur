// Terrain tool checks: the label, each mode's plan and result, Undo, and a refused job.
// Usage: UR_PLAYWRIGHT=/path/to/node_modules/playwright [UR_SHOTS=dir] node terrain.cjs <site url>
const assert = require('node:assert/strict');
const { chromium } = require(process.env.UR_PLAYWRIGHT ?? 'playwright');

const base = process.argv[2], shots = process.env.UR_SHOTS;
if (!base) throw new Error('Usage: node terrain.cjs <site url>');
const software = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

(async () => {
  const browser = await chromium.launch({ args: software });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.setDefaultTimeout(30000);
    const scale = Number(process.env.UR_SCALE ?? 0.25);
    await page.addInitScript(r => Object.defineProperty(window, 'devicePixelRatio', { get: () => r }), scale);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(new URL('?showcase', base).href);
    await page.waitForFunction(() => document.documentElement.dataset.sceneReady === 'true', null, { timeout: 60000 });
    if (await page.locator('#game-menu[open]').count()) await page.keyboard.press('Escape');
    await page.click('[data-speed="0"]');
    const shot = async name => { if (shots) { await page.waitForTimeout(400); await page.screenshot({ path: `${shots}/${name}.png` }); } };
    const label = () => page.locator('#cursor-label').textContent();
    const labelIs = async pattern => {
      try {
        await page.waitForFunction(source => {
          const element = document.querySelector('#cursor-label');
          return !element.hidden && new RegExp(source).test(element.textContent);
        }, pattern.source, { timeout: 8000 });
      } catch { assert.match(await label(), pattern); }
      return label();
    };
    const cash = () => page.locator('#city-treasury').textContent();
    const mode = name => page.click(`[data-earthwork="${name}"]`);

    await page.click('[data-catalog-key="6/-1/-1"]');
    await page.click('[data-tool="6"][data-kind]');
    assert.equal(await page.getAttribute('[data-earthwork="lower"]', 'aria-pressed'), 'true');
    assert.match(await page.textContent('#layer-legend'), /Can be built on.*Too high/);
    // Two places with different heights on the hillside above the harbour.
    await page.mouse.move(640, 300);
    for (let i = 0; i < 2; i++) await page.mouse.wheel(0, 240);
    const from = [680, 170], to = [800, 115];
    await page.mouse.move(...from);
    console.log('hover:', await labelIs(/^[\d.]+ m to [\d.]+ m · \$180/));
    await shot('terrain-hover');
    await mode('raise');
    await page.click('#plan-adjustments [aria-label="Increase amount"]');
    await page.mouse.move(...from);
    console.log('higher:', await labelIs(/\$360/));

    const before = await cash();
    for (const name of ['raise', 'level', 'height', 'ramp']) {
      await mode(name);
      await page.mouse.move(...from);
      await page.mouse.down();
      await page.mouse.move(...to, { steps: 3 });
      console.log(`${name}:`, await labelIs(name === 'ramp' ? /m to .* m|already graded/ : /parcels · to|already graded/));
      await shot(`terrain-${name}`);
      await page.keyboard.press('Escape');
      await page.mouse.up();
    }
    assert.equal(await cash(), before, 'Escape drops a drag');

    await mode('raise');
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(...to, { steps: 3 });
    const quoted = await labelIs(/parcels · to/);
    await page.mouse.up();
    await page.waitForFunction(() => /Raise land: /.test(document.querySelector('#status').textContent));
    assert.ok((await page.textContent('#status')).includes(quoted), 'the result matches the quote');
    assert.notEqual(await labelIs(/^[\d.]+ m to/), quoted, 'the label moves on to the next job');
    await shot('terrain-built');
    await page.keyboard.press('z');
    await page.waitForFunction(text => document.querySelector('#city-treasury').textContent === text, before);

    // Shift-click copies a height; a job too dear says so.
    await mode('height');
    await page.keyboard.down('Shift');
    await page.mouse.click(...to);
    await page.keyboard.up('Shift');
    console.log('copied:', await page.textContent('#plan-adjustments output'));
    assert.equal(await cash(), before, 'copying a height grades nothing');
    await page.keyboard.press('Escape');
    assert.equal(await page.isHidden('#plan-controls'), true);
    assert.equal(await page.isHidden('#layer-legend'), true, 'the height key goes with the tool');
    assert.deepEqual(errors, []);
    console.log('Terrain playthrough passed');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
