// Zoning on the built game: what a drag takes, what its label says, and what the city reports about growth and jobs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bindCommands, bindSaves, dayProgress, instantiateUr, readOverview, readString } from './core.mjs';
import { readInspector } from './inspector.mjs';
import { readAttention } from './report.mjs';
import { isZoneTool, zoneLabel } from './zone-tools.mjs';

assert.ok(isZoneTool(2) && isZoneTool(117) && !isZoneTool(1));
const plan = { valid: 1, changed: 1, tileCount: 6, cost: 1120, explanation: '2 skipped', impacts: '6 have no street' };
assert.equal(zoneLabel(plan), '6 parcels · $1,120 · 2 skipped · 6 have no street');
assert.equal(zoneLabel({ ...plan, tileCount: 1, cost: 20, explanation: '', impacts: '' }), '1 parcel · $20');
assert.equal(zoneLabel({ ...plan, changed: 0 }), 'Already zoned');
assert.equal(zoneLabel({ ...plan, valid: 0, explanation: 'Not enough funds.' }), 'Not enough funds.');

const core = await instantiateUr(readFileSync(process.argv[2] ?? '.march/browser-preview/build/core.wasm'));
const commands = bindCommands(core), at = (x, z) => z * 60 + x;
const city = () => JSON.parse(new TextDecoder().decode(bindSaves(core).save({ cx: 0, cz: 0, zoom: 44, yaw: 0 }))).game.city;
const inspect = lot => readInspector(core, lot, 20);
function order(tool, a, b = a, commit = 1) {
  core.ur_clear_pins();
  core.ur_plan(tool, a, b, 0, 4, 6, 0, 0, commit);
  const [valid, changed, committed, cost, , , , tileCount] = new Int32Array(core.memory.buffer, core.ur_plan_result(), 10);
  return { valid, changed, committed, cost, tileCount, explanation: readString(core, core.ur_plan_message()), impacts: readString(core, core.ur_plan_impacts()) };
}
function build(...args) {
  const report = order(...args);
  assert.equal(report.committed, 1, `${args}: ${report.explanation}`);
}
function label(tool, a, b) {
  return zoneLabel(order(tool, a, b, 0));
}
const evening = () => core.ur_set_street_clock(1.79);
function days(n) {
  for (let i = 0; i < n; i++) {
    evening();
    assert.equal(commands.beginDay(), 1);
    let progress;
    do { progress = commands.stepDay(); } while (progress === dayProgress.pending);
    assert.equal(progress, dayProgress.settled);
  }
}

assert.equal(core.ur_start_region(7, 2, 2, 2, 32, 2, 2, 2, 2), 1);
assert.equal(core.ur_step(1, at(7, 20)), 1);
build(1, at(7, 21), at(7, 28));

// Across a street: the free land is zoned, and the label says what it lacks.
const before = city().cash;
assert.equal(label(2, at(6, 24), at(8, 25)), '4 parcels · $80 · 2 skipped · 4 have no power line · 4 have no water pipe');
assert.equal(city().cash, before, 'a preview costs nothing');
build(2, at(6, 24), at(8, 25));
assert.deepEqual([6, 7, 8].map(x => city().zones[at(x, 24)]), [1, 0, 1]);
assert.equal(before - city().cash, 80);
assert.equal(label(2, at(6, 24), at(6, 25)), 'Already zoned');
assert.match(label(2, at(7, 24), at(7, 24)), /^Occupied parcel/, 'a single parcel is still refused');
assert.match(label(2, at(7, 22), at(7, 26)), /^Nothing here can take this zone/);
assert.match(label(2, at(11, 24), at(12, 24)), /2 have no street/);
assert.equal(commands.undo(), 1);

build(21, at(8, 27));
build(26, at(7, 21), at(7, 27));
build(14, at(6, 28));
build(18, at(7, 21), at(7, 28));
build(17, at(6, 20));
build(2, at(8, 21), at(8, 26));
build(3, at(6, 21), at(6, 26));
assert.match(inspect(at(8, 22)).Development, /^Ready to build\. An investor looks here every \d+ days\. The commute adds \d+ days/);
let title = '', shortage = '';
for (let day = 0; day < 20; day++) {
  days(1);
  const now = city();
  const site = now.construction.findIndex((stage, lot) => stage > 0 && now.buildings[lot] === 0);
  if (site >= 0) title ||= inspect(site).Title;
  for (const item of readAttention(core)) if (/short of power/.test(item.title)) shortage ||= item.detail;
}
assert.match(title, /^(Housing|Employment) zone$/, 'a site keeps its zone as its name');
assert.match(shortage, /^The sun is down/, 'more solar arrays do not help at night');
const { buildings, zones } = city();
const home = buildings.findIndex((floors, lot) => floors > 0 && zones[lot] === 1);
assert.ok(home >= 0 && inspect(home).Growth, 'a finished building says when it can grow');
// Founders and newcomers fill homes through the month, and employers stop at the workers there are.
const early = readOverview(core);
assert.ok(early.residents > 32, `newcomers arrive before the month ends: ${early.residents}`);
assert.match(inspect(home)['Homes occupied'], /^[1-4] \/ 4$/);
assert.ok(early.jobs - early.employed <= 24, `jobs wait for workers: ${early.employed} of ${early.jobs} filled`);
const saves = bindSaves(core), bytes = saves.save({ cx: 0, cz: 0, zoom: 44, yaw: 0 });
const arrived = city().census[17];
assert.ok(arrived > 0 && arrived % 4 === 0, 'the month counts its newcomers in whole households');
assert.ok(saves.load(bytes));
assert.equal(city().census[17], arrived, 'a save keeps the count');

// Changing the zone under a building is allowed, and says who it moves out.
days(12);
const lived = city().buildings.findIndex((floors, lot) => floors > 0 && zones[lot] === 1 && !inspect(lot)['Homes occupied'].startsWith('0'));
assert.ok(lived >= 0, 'households arrived');
assert.ok(city().population_history[0][3] >= arrived, 'the monthly record includes those who came during the month');
assert.match(label(3, lived, lived), /moves out \d household/);
const height = order(5, lived);
assert.equal(height.explanation, 'Height limit set to 1 storey.');
console.log('Zoning checks passed');
