// The eruption scenario: read the goals, dig the marked trench with one drag, add a gas plant, and sit out the eruption.
// Usage: UR_PLAYWRIGHT=/path/to/node_modules/playwright [UR_SHOTS=dir] node lava.cjs <site url>
const assert = require('node:assert/strict');
const { chromium } = require(process.env.UR_PLAYWRIGHT ?? 'playwright');

const base = process.argv[2], shots = process.env.UR_SHOTS;
if (!base) throw new Error('Usage: node lava.cjs <site url>');

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.setDefaultTimeout(30000);
    const scale = Number(process.env.UR_SCALE ?? 0.25);
    await page.addInitScript(r => Object.defineProperty(window, 'devicePixelRatio', { get: () => r }), scale);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base);
    await page.waitForFunction(() => document.documentElement.dataset.ready === 'true', null, { timeout: 60000 });
    const shot = async name => { if (shots) { await page.waitForTimeout(400); await page.screenshot({ path: `${shots}/${name}.png` }); } };
    const text = selector => page.textContent(selector);
    const goal = index => page.evaluate(i => {
      const item = document.querySelectorAll('#scenario-goals li')[i];
      return { met: item.dataset.met, text: [...item.querySelectorAll('strong, p')].map(part => part.textContent).join(' | ') };
    }, index);
    const reaches = (index, met) => page.waitForFunction(([i, value]) =>
      document.querySelectorAll('#scenario-goals li')[i]?.dataset.met === value, [index, met], { timeout: 180000 });

    await page.waitForSelector('#game-menu[open]');
    await page.click('#new-city');
    await page.click('[data-scenario="2"]');
    await page.waitForSelector('#scenario-goals:not([hidden])');
    await page.waitForFunction(() => document.documentElement.dataset.sceneReady === 'true', null, { timeout: 60000 });
    assert.equal(await text('#scenario-goals summary'), 'Eruption in 45 s');
    console.log((await goal(0)).text);
    console.log((await goal(1)).text);
    assert.match((await goal(0)).text, /on course for \d homes/);
    assert.equal((await goal(1)).met, '0', 'solar has no backup');
    assert.match(await text('#scenario-goals .goal-paused'), /Paused/);
    await shot('lava-start');

    // The button frames the ridge with the tool ready. Find the two gold parcels and drag across them.
    await page.click('[data-goal-tool="trench"]');
    assert.match(await text('#status'), /gold parcels/);
    assert.equal(await text('#plan-adjustments output'), '1 m high');
    const onto = async (x, z, from) => {
      let at = from;
      for (let i = 0; i < 24; i++) {
        await page.mouse.move(...at);
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => setTimeout(done, 20))));
        const [, px, pz] = (await text('#parcel')).match(/(\d+), (\d+)/) ?? [];
        if (px === undefined) throw new Error(`no parcel at ${at}`);
        if (+px === x && +pz === z) return at;
        // The camera looks along yaw 0.55: step the cursor by the parcels still to go.
        const dx = x - px, dz = z - pz;
        at = [at[0] + (dx * 0.85 - dz * 0.52) * 34, at[1] + (dx * 0.52 + dz * 0.85) * 22];
      }
      throw new Error(`never reached ${x}, ${z}`);
    };
    const end = await onto(9, 24, [660, 400]);
    const start = await onto(10, 24, end);
    await page.mouse.down();
    await page.mouse.move(...end, { steps: 4 });
    await page.waitForFunction(() => /will miss the town/.test(document.querySelector('#cursor-label').textContent));
    console.log('label:', await text('#cursor-label'));
    await shot('lava-trench-plan');
    await page.mouse.up();
    await reaches(0, '1');
    await shot('lava-trench-dug');
    await page.keyboard.press('z');
    await reaches(0, '0');
    await page.mouse.move(...start);
    await page.mouse.down();
    await page.mouse.move(...end, { steps: 4 });
    await page.waitForFunction(() => /will miss the town/.test(document.querySelector('#cursor-label').textContent));
    await page.mouse.up();
    await reaches(0, '1');

    await page.click('[data-goal-tool="4"]');
    const plant = await onto(11, 32, [640, 400]);
    await page.mouse.click(...plant);
    await page.waitForFunction(() => /being built/.test(document.querySelectorAll('#scenario-goals .goal-status')[1].textContent));
    console.log((await goal(1)).text);
    await page.keyboard.press('Escape');

    // Sit it out at the top speed. The eruption's clock counts at most 0.1 s a
    // frame, so slow software GL stretches it: a phone-sized window draws faster.
    await page.setViewportSize({ width: 390, height: 760 });
    await shot('lava-phone');
    await page.click('#game-speed [data-speed="4"]');
    await reaches(1, '1');
    await page.waitForFunction(() => /s left/.test(document.querySelector('#scenario-goals summary').textContent), null, { timeout: 300000 });
    await shot('lava-erupting');
    // Fewer days to settle at 1x, and the lava keeps the same pace at any speed.
    await page.click('#game-speed [data-speed="1"]');
    await page.waitForFunction(() => document.querySelector('#scenario-goals summary').textContent === 'Eruption over', null, { timeout: 600000 });
    console.log((await goal(0)).text);
    assert.match((await goal(0)).text, /The town survived the eruption/);
    await shot('lava-over');
    assert.deepEqual(errors, []);
    console.log('Lava playthrough passed');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
