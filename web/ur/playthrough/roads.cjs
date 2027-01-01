// Street, canal and crossing checks: start and segment labels, a street stopped by a canal, and an overpass across it.
// Usage: UR_PLAYWRIGHT=/path/to/node_modules/playwright [UR_SHOTS=dir] node roads.cjs <site url>
const assert = require('node:assert/strict');
const { chromium } = require(process.env.UR_PLAYWRIGHT ?? 'playwright');

const base = process.argv[2], shots = process.env.UR_SHOTS;
if (!base) throw new Error('Usage: node roads.cjs <site url>');
const software = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

async function play(browser, query, run) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(30000);
  const scale = Number(process.env.UR_SCALE ?? 0.25);
  await page.addInitScript(r => Object.defineProperty(window, 'devicePixelRatio', { get: () => r }), scale);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(new URL(query, base).href);
  await page.waitForFunction(() => document.documentElement.dataset.sceneReady === 'true', null, { timeout: 60000 });
  if (await page.locator('#game-menu[open]').count()) await page.keyboard.press('Escape');
  const text = selector => page.textContent(selector);
  const game = {
    page, text,
    cash: () => text('#city-treasury'),
    shot: async name => { if (shots) { await page.waitForTimeout(400); await page.screenshot({ path: `${shots}/${name}.png` }); } },
    async tool(id, tab) {
      if (!await page.isVisible(`[data-catalog-key="${tab}"]`)) await page.click(`[data-catalog-key="${tab.split('/')[0]}/-1/-1"]`);
      await page.click(`[data-catalog-key="${tab}"]`);
      await page.click(`[data-tool="${id}"][data-kind]`);
    },
    // Wait until the text of an element matches, and return it.
    async reads(selector, pattern) {
      try {
        await page.waitForFunction(([name, source]) => {
          const element = document.querySelector(name);
          return !element.hidden && new RegExp(source).test(element.textContent);
        }, [selector, pattern.source], { timeout: 20000 });
      } catch { assert.match(await text(selector), pattern); }
      const found = await text(selector);
      console.log(`${selector}: ${found}`);
      return found;
    },
  };
  await run(game);
  assert.deepEqual(errors, []);
  await page.close();
}

// Move the cursor onto a parcel: step toward it by how far off the readout says it is.
async function onto(game, x, z) {
  const { page, text } = game;
  let at = game.at ?? [720, 330], best;
  for (let i = 0; i < 24; i++) {
    await page.mouse.move(...at);
    // Let the page handle the move and draw before reading where it landed.
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => setTimeout(done, 20))));
    const [, px, pz] = (await text('#parcel')).match(/(\d+), (\d+)/) ?? [];
    if (px === undefined) throw new Error(`no parcel at ${at}`);
    const dx = x - px, dz = z - pz;
    if (!dx && !dz) return game.at = at;
    best = `${px}, ${pz}`;
    at = [at[0] + dx * 48 - dz * 48 + (i % 3 - 1) * 4, at[1] + dx * 24 + dz * 24 + (i % 2) * 4];
  }
  throw new Error(`parcel ${x}, ${z} not reached, last ${best}`);
}

async function streets(game) {
  const { page, cash, shot, tool, reads } = game;
  const go = (x, z) => onto(game, x, z);
  const click = async (x, z) => page.mouse.click(...await go(x, z));
  await page.click('[data-speed="0"]');
  await page.mouse.move(640, 330);
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 120);
  // Keep the parcels clear of the planning panel.
  await page.keyboard.down('d');
  await page.waitForTimeout(700);
  await page.keyboard.up('d');
  await page.waitForTimeout(500);

  await tool(1, '1/0/-1');
  const before = await cash();
  await go(30, 13);
  await reads('#cursor-label', /^A canal is in the way\. Build streets on both banks/);
  await click(30, 13);
  await reads('#plan-message', /^A canal is in the way/);
  await go(30, 9);
  await reads('#cursor-label', /^Start here · \$60 a parcel/);
  await click(30, 9);
  await reads('#cursor-label', /^Click here to stop/);
  await go(30, 14);
  await reads('#cursor-label', /^A canal is in the way.* · the first 32 m is clear/);
  await shot('road-blocked');
  assert.equal(await cash(), before, 'a refused segment costs nothing');
  await click(30, 12);
  await reads('#plan-message', /^1 segment built · 32 m · \$240 · Z takes back the last/);
  await page.keyboard.press('v');
  await page.waitForFunction(() => document.querySelector('[data-chain-mode="curve"]').getAttribute('aria-pressed') === 'true');
  await reads('#plan-help', /^Click where the curve bends/);
  for (let i = 0; i < 2; i++) await page.keyboard.press('v');
  await page.keyboard.press('Escape');

  await tool(1, '1/0/-1');
  await click(30, 14);
  await go(30, 16);
  await reads('#cursor-label', /^24 m · \$180 · (flat|steepest slope \d+%)/);
  await click(30, 16);
  await reads('#plan-message', /^1 segment built · 24 m/);
  await page.keyboard.press('Escape');

  await tool(50, '1/1/-1');
  await go(28, 10);
  await reads('#cursor-label', /^Crossings start on a local street or an avenue/);
  await go(30, 12);
  await reads('#cursor-label', /^Click to set the first end/);
  await click(30, 12);
  await go(31, 15);
  await reads('#cursor-label', /^Line this end up with the first/);
  await go(30, 14);
  await reads('#cursor-label', /^16 m · \$480 · click to set this end/);
  await shot('road-overpass');
  await click(30, 14);
  await page.keyboard.press('Enter');
  await reads('#status', /Overpass opened/);
  await reads('#cursor-label', /^Click to set the first end/);
  await shot('road-built');
}

async function canal(game) {
  const { page, shot, tool, reads } = game;
  await page.click('[data-speed="0"]');
  await tool(1, '1/0/-1');
  await page.mouse.click(720, 330);
  await page.mouse.click(860, 390);
  await reads('#plan-message', /^1 segment built/);
  await page.keyboard.press('Escape');
  await tool(127, '1/4/-1');
  await page.mouse.move(860, 390);
  await reads('#cursor-label', /A street is in the way\. Clear it, dig the canal, then bridge it/);
  await page.mouse.click(860, 390);
  await reads('#plan-message', /A street is in the way/);
  await page.mouse.move(960, 330);
  await reads('#cursor-label', /^Canal here: water at \d/);
  await page.mouse.click(960, 330);
  await reads('#cursor-label', /^Click here to stop/);
  await shot('canal-start');
}

(async () => {
  const browser = await chromium.launch({ args: software });
  try {
    await Promise.all([play(browser, '?demo=30', streets), play(browser, '?demo=30', canal)]);
    console.log('Street and crossing playthrough passed');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
