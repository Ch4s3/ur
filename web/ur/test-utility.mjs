import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bindCommands, instantiateUr } from './core.mjs';
import { orderedUtilityAlerts, readUtility, readUtilityAlerts, utilityTime, visibleUtilityAlerts } from './utility-inspector-data.mjs';

const [modulePath] = process.argv.slice(2);
assert.ok(modulePath, 'Usage: node test-utility.mjs <core.wasm>');
const wasm = readFileSync(modulePath);
const power = 2;

// Demo 19: a full feeder at 9, 18 between the grid and an empty housing lot at 16, 17.
const core = await instantiateUr(wasm);
assert.equal(core.ur_start_demo(19), 1);
const info = () => [...new Int32Array(core.memory.buffer, core.ur_info(), 3)];
const site = 17 * 60 + 16;

const office = readUtility(core, 13 * 60 + 10, power);
assert.ok(office, 'an office can be inspected on the power layer');
assert.match(office.network, /^Network · \d+\/\d+ delivered/);
assert.ok(office.title.length > 0);

const stuck = readUtility(core, site, power);
assert.equal(stuck.reason, 'Feeder at capacity');
assert.equal(stuck.jumpLabel, 'Jump to bottleneck');
assert.equal(stuck.jump, 18 * 60 + 9, 'the jump goes to the full feeder');
assert.equal(stuck.repairLabel, 'Draft feeder upgrade');
assert.deepEqual(stuck.repair, { tool: 97, start: 18 * 60 + 9, target: 18 * 60 + 9 });
assert.ok(stuck.points.length >= 1, 'the history has a sample');
assert.ok(stuck.points.every(point => point.delivered <= point.demand));

// Inspecting and drafting change nothing.
const before = { info: info(), undo: core.ur_undo_count() };
assert.equal(readUtility(core, 0, power), null, 'open water has nothing to inspect');
assert.equal(core.ur_utility_inspect(-1, power), 0);
assert.equal(core.ur_utility_inspect(site, 9999), 0);
assert.deepEqual(info(), before.info);
assert.equal(core.ur_undo_count(), before.undo);

// The 3D marks: a pinned lot's outline and the sources' badges, then the zoomed-out cluster counts.
const marks = (layer, lot, far) => core.ur_utility_details(layer, lot, far);
const idle = marks(power, -1, 0);
assert.ok(idle > 0, 'power sources and status badges draw without a pin');
const pinned = marks(power, site, 0);
assert.ok(pinned > idle, 'a pinned lot adds its outline and network members');
assert.equal(marks(power, site, 0), pinned, 'the marks are the same on the second read');
assert.ok(marks(power, -1, 1) > 0, 'zoomed out the layer draws cluster counts');
assert.equal(marks(9999, 0, 0), 0);
const words = new Uint32Array(core.memory.buffer, core.ur_detail_ptr(), pinned * 8);
assert.ok(words.some(word => word !== 0), 'the quads hold data');
const size = { w: 900, h: 660 }, camera = { cx: 100, cz: 140, zoom: 72, yaw: 0.55 };
const badges = new Set();
for (let y = 0; y < size.h; y += 10) {
  for (let x = 0; x < size.w; x += 10) {
    const lot = core.ur_utility_badge_pick(size.w, size.h, camera.cx, camera.cz, camera.zoom, camera.yaw, x, y, power, 0);
    if (lot >= 0) badges.add(lot);
  }
}
assert.ok(badges.size > 0 && [...badges].every(lot => lot < 2640), `badges can be picked (found ${badges.size})`);
assert.equal(core.ur_utility_badge_pick(size.w, size.h, camera.cx, camera.cz, camera.zoom, camera.yaw, 5, 5, power, 0), -1, 'the sky is not a badge');
assert.equal(core.ur_utility_badge_pick(size.w, size.h, camera.cx, camera.cz, camera.zoom, camera.yaw, 450, 330, 0, 0), -1, 'no badges off the utility layers');
assert.deepEqual(info(), before.info, 'marks change nothing');

// Commit the repair the inspector drafted; a month later the network has two samples.
assert.equal(core.ur_plan(stuck.repair.tool, stuck.repair.start, stuck.repair.target, 0, 4, 6, 0, 0, 1), 1);
assert.equal(core.ur_step(0, 0), 1);
const repaired = readUtility(core, site, power);
assert.notEqual(repaired.reason, 'Feeder at capacity', 'the repair lifted the bottleneck');
assert.equal(repaired.repair, null, 'nothing more to draft');
assert.ok(repaired.points.length >= 2, 'the history gained a sample a month on');
const alerts = readUtilityAlerts(core);
assert.ok(alerts.every(alert => alert.layer === 2 && alert.count > 0 && alert.started >= 0));
assert.ok(alerts.some(alert => alert.resolved === -1), 'the extra load leaves an outage on record');

// Undo takes the repair back, and the inspector reads the old bottleneck again.
const commands = bindCommands(core);
assert.ok(commands.undo());
assert.equal(readUtility(core, site, power).reason, 'Feeder at capacity');

// Three hundred days of play keep the history and alerts bounded.
const heap = core.memory.buffer.byteLength;
for (let month = 0; month < 10; month++) {
  assert.equal(core.ur_step(0, 0), 1);
  const read = readUtility(core, site, power);
  assert.ok(read.points.length <= 24, `history holds ${read.points.length} samples`);
  assert.ok(readUtilityAlerts(core).length <= 16);
}
assert.ok(core.memory.buffer.byteLength - heap < 16 * 1024 * 1024, 'long play does not grow the heap by 16 MiB');

// The alert list orders, pages and words as the desktop does.
const make = (id, layer, resolved) => ({ id, layer, lot: id, count: 1, started: 0, resolved });
const mixed = [make(1, 1, -1), make(2, 2, -1), make(3, 2, -1), make(4, 31, -1), make(5, 2, 10), make(6, 1, 9)];
assert.deepEqual(orderedUtilityAlerts(2, mixed).map(alert => alert.id), [2, 3, 5, 1, 4, 6]);
assert.deepEqual(visibleUtilityAlerts(2, mixed, 0).map(alert => alert.id), [2, 3, 5]);
assert.deepEqual(visibleUtilityAlerts(2, mixed, 1).map(alert => alert.id), [1, 4, 6]);
assert.deepEqual(visibleUtilityAlerts(2, mixed, 2).map(alert => alert.id), [2, 3, 5], 'paging wraps');
assert.equal(utilityTime(30 * 24 * 2 + 14), 'M2 D1 · 14:00');
console.log('Utility inspector passed rows, repair, history, alerts and long play.');
