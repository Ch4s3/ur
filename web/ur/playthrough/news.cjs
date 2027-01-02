// City news, the flood's goals, redo, text size and sound settings, on a desktop page and a phone.
// Usage: UR_PLAYWRIGHT=/path/to/node_modules/playwright [UR_SHOTS=dir] node news.cjs <site url>
const assert = require('node:assert/strict');
const { chromium } = require(process.env.UR_PLAYWRIGHT ?? 'playwright');

const base = process.argv[2], shots = process.env.UR_SHOTS;
if (!base) throw new Error('Usage: node news.cjs <site url>');

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  async function visit(options, run) {
    const page = await (await browser.newContext(options)).newPage();
    page.setDefaultTimeout(40000);
    const scale = Number(process.env.UR_SCALE ?? 0.25);
    await page.addInitScript(r => Object.defineProperty(window, 'devicePixelRatio', { get: () => r }), scale);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base);
    const ready = () => page.waitForFunction(() => document.documentElement.dataset.ready === 'true', null, { timeout: 60000 });
    await ready();
    const shot = async name => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
    await run({ page, shot, ready, text: selector => page.textContent(selector) });
    assert.deepEqual(errors, []);
    await page.close();
  }
  const startFlood = async page => {
    await page.click('#new-city');
    await page.click('[data-scenario="1"]');
    await page.waitForSelector('#scenario-goals:not([hidden])');
    await page.waitForFunction(() => document.documentElement.dataset.sceneReady === 'true', null, { timeout: 60000 });
  };
  try {
    await visit({ viewport: { width: 1280, height: 800 } }, async ({ page, shot, ready, text }) => {
      await page.click('#menu-settings-open');
      await page.fill('#setting-0', '2');
      await page.fill('#setting-1', '0');
      await page.click('#menu-settings [data-menu-back]');
      await page.reload();
      await ready();
      assert.deepEqual(await page.evaluate(() => [
        document.documentElement.style.getPropertyValue('--ui-scale'), document.querySelector('#setting-0').value, document.querySelector('#setting-1').value,
      ]), ['1.3', '2', '0'], 'both settings are kept');
      await startFlood(page);
      assert.equal(await text('#scenario-goals summary'), 'Flood · 10 days left');
      assert.equal(await page.locator('#scenario-goals li').count(), 3);

      await page.keyboard.press('c');
      assert.match(await text('#city-news .news-go'), /^Urgent: .*flooded/);
      await shot('news-open');
      await page.click('.news-fix');
      assert.ok(await page.isHidden('#city-news'), 'picking a tool makes room for its panel');
      assert.match(await text('#plan-tool'), /pumping/i);
      await page.keyboard.press('Escape');

      // A label at the cursor and the Details tabs still land where the pointer is at this size.
      await page.click('#details-open');
      await page.locator('.details-tab').nth(4).click();
      assert.equal(await text('.details-tab[aria-selected="true"]'), 'Finance');
      await page.click('#details-open');

      // The goal's button picks the line, which runs from the array to the street.
      await page.click('#scenario-goals [data-goal-tool="26"]');
      assert.ok(await page.isEnabled('#undo') === false && await page.isEnabled('#redo') === false);
      const cash = await text('#city-treasury');
      const canvas = await page.locator('#world').boundingBox();
      const middle = [canvas.x + canvas.width / 2, canvas.y + canvas.height / 2];
      // The camera opens with the middle of the three parcels at the centre of the map.
      await page.mouse.move(middle[0] - 85, middle[1] - 65);
      await page.mouse.down();
      await page.mouse.move(middle[0], middle[1] - 15, { steps: 4 });
      await page.mouse.move(middle[0] + 75, middle[1] + 25, { steps: 4 });
      await page.mouse.up();
      await page.waitForSelector('#undo:enabled');
      assert.notEqual(await text('#city-treasury'), cash);
      const spent = await text('#city-treasury');
      await page.keyboard.press('z');
      await page.waitForFunction(before => document.querySelector('#city-treasury').textContent === before, cash);
      await page.keyboard.press('Shift+Z');
      await page.waitForFunction(after => document.querySelector('#city-treasury').textContent === after, spent);
      assert.ok(await page.isDisabled('#redo'));
      console.log('desktop ok', cash, spent);
    });
    await visit({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, async ({ page, shot, text }) => {
      await startFlood(page);
      await page.click('#news-open');
      await shot('news-phone');
      const box = await page.locator('#city-news').boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= 390, 'the panel fits a phone');
      await page.click('.news-go');
      assert.ok(await page.isHidden('#city-news'), 'the panel makes way for the map');
      assert.match(await text('#layer-legend'), /streets close/);
      console.log('phone ok');
    });
  } finally {
    await browser.close();
  }
  console.log('City news checks passed');
})().catch(error => { console.error(error); process.exit(1); });
