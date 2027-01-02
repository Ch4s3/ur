// Flood and canal checks: the flood news and maps, the flood tools' plans, and a water taxi pair across a lock.
// Usage: UR_PLAYWRIGHT=/path/to/node_modules/playwright [UR_SHOTS=dir] node flood.cjs <site url>
const assert = require('node:assert/strict');
const { chromium } = require(process.env.UR_PLAYWRIGHT ?? 'playwright');

const base = process.argv[2], shots = process.env.UR_SHOTS;
if (!base) throw new Error('Usage: node flood.cjs <site url>');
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

async function flood({ page, cash, shot, tool, reads }) {
  await reads('#news-open', /^\d+ streets and buildings are flooded/);
  // The news row would move the camera (news.cjs follows it); the points below need the opening view.
  await tool(42, '7/2/-1');
  await reads('#layer-legend', /streets close.*buildings damaged.*flooded · deepest/);
  await page.mouse.move(330, 400);
  await reads('#cursor-label', /m of floodwater/);
  await reads('#layer-legend', /RainSevere rain.*Soil\d+% wet.*Sea[\d.]+ m waves.*Tide[+−][\d.]+ m (rising|falling)/);
  await page.mouse.move(100, 520);
  await reads('#cursor-label', /^Sea [\d.]+ m · storm surge/);
  await shot('flood-depth');

  await tool(100, '1/3/-1');
  await reads('#water-outlook', /Severe rain.* · Sea tomorrow [\d.]+ m/);
  await page.mouse.move(60, 560);
  await reads('#cursor-label', /^Surge [\d.]+ m · 1 parcel · \$4,200 · \+\$26\/month · /);
  await page.mouse.down();
  await page.mouse.move(150, 690, { steps: 3 });
  await reads('#cursor-label', /parcels · \$[\d,]+ · \+\$\d+\/month|^Costs \$/);
  await shot('flood-seawall');
  await page.keyboard.press('Escape');

  await tool(101, '1/3/-1');
  const before = await cash();
  const [from, to] = [[420, 330], [560, 400]];
  for (const [name, label] of [['start', /^\d+ pumps · \d+ flooded/], ['stop', /^Stop \d+ pumps/]]) {
    await page.click(`[data-pumps="${name}"]`);
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(...to, { steps: 3 });
    await reads('#cursor-label', label);
    await page.mouse.up();
    await reads('#status', name === 'start' ? /pumping scheduled/ : /pumping canceled/);
  }
  assert.equal(await cash(), before, 'an order costs nothing until the pumps run');
}

async function canals({ page, cash, shot, tool, reads }) {
  await page.click('[data-speed="0"]');
  await tool(127, '1/4/-1');
  await reads('#layer-legend', /Sea level.*a canal would hold/);
  await page.mouse.move(640, 330);
  await reads('#cursor-label', /^Lock · water at 2 m/);
  await shot('canal-dig');
  await tool(129, '1/4/-1');
  await page.mouse.move(450, 260);
  await reads('#cursor-label', /^Canal · water at 4 m · Put a flood barrier at a sea-level/);

  await tool(130, '1/4/-1');
  const before = await cash();
  await page.mouse.move(450, 260);
  await reads('#cursor-label', /First dock · then choose the other bank/);
  await page.mouse.click(450, 260);
  await reads('#status', /Choose the other canal dock/);
  await reads('#cursor-label', /First dock · click again to cancel/);
  assert.equal(await cash(), before, 'the first dock costs nothing');
  await shot('canal-first-dock');
  await page.mouse.move(900, 470);
  await reads('#cursor-label', /Open this route · \$600/);
  await page.mouse.click(900, 470);
  await reads('#status', /Water taxi route opened/);
  await reads('#cursor-label', /^Dock · /);
  await tool(132, '1/4/-1');
  await page.mouse.move(900, 468);
  await reads('#cursor-label', /Click to remove both docks/);
}

(async () => {
  const browser = await chromium.launch({ args: software });
  try {
    await Promise.all([play(browser, '?demo=22', flood), play(browser, '?demo=30', canals)]);
    console.log('Flood and canal playthrough passed');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
