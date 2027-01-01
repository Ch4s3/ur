import assert from 'node:assert/strict';
import { floodNotice, tideAt, waterSystem, floodSummary, isFloodMap, outlookLabel, protection, waterCell, waterFamily, waterKey, waterLabel, waterLayer, waterMode,
  waterPlanLabel } from './flood-tools.mjs';

assert.equal(waterFamily(100), 'flood');
assert.equal(waterFamily(127), 'canal');
assert.equal(waterFamily(1), null);
assert.deepEqual([waterMode(99, false), waterMode(101, false), waterMode(101, true), waterMode(129, false)], [1, 1, 2, 0]);

// depth, risk, repairs, works (1 drain, 2 wall, 4 pump, 8 power, 16 land), canal kind, canal level, site
const cells = new Int16Array([
  0, 0, 0, 0, 0, -1, 1, 240, 6, // open sea under a surge
  6, 8, 3, 16, 0, -1, 1, 0, 0, // flooded land
  0, 5, 0, 16 | 8 | 4, 0, -1, 2, 0, 0, // land at risk with a powered pump
  0, 0, 0, 16, 4, 0, 2, 0, 0, // a closed barrier
  0, 0, 0, 16 | 256, 1, 8, 1, 0, 0, // a canal 2 m up, open to the sea
]);
assert.equal(waterCell(cells, 2).powered, true);
assert.equal(waterLabel(100, waterCell(cells, 0)), 'Surge 1.5 m');
assert.equal(waterLabel(33, waterCell(cells, 0)), 'Sea 2.4 m · storm surge 1.5 m');
assert.equal(waterLabel(100, waterCell(cells, 1)), '1.5 m of floodwater · repairs 3 days');
assert.equal(waterLabel(101, waterCell(cells, 2)), 'Flood risk up to 1.25 m · pumps ordered');
assert.equal(waterLabel(129, waterCell(cells, 3)), 'Barrier closed');
assert.equal(waterLabel(127, waterCell(cells, 4)), 'Canal · water at 2 m');

assert.equal(waterLabel(130, waterCell(new Int16Array([0, 0, 0, 16 | 64 | 256, 1, 0, 0, 0, 0]), 0)), 'Dock · water at sea level');
assert.equal(isFloodMap({ group: 7, tool: 42 }), true);
assert.equal(isFloodMap({ group: 1, tool: 33 }), false, 'a toll road shares the number of the Floodplain layer');
assert.equal(waterLabel(42, waterCell(cells, 2)), 'Dry · pumps ordered');
assert.equal(waterLabel(33, waterCell(cells, 1)), '1.5 m of floodwater · Flood risk up to 2 m · repairs 3 days');
const street = new Int16Array([2, 2, 0, 16 | 32, 0, -1, 0, 0, 0]);
assert.equal(waterLabel(42, waterCell(street, 0)), '0.5 m of floodwater · street closed');
assert.equal(floodSummary(42, street), '1 parcel flooded · deepest 0.5 m · 1 street closed');
assert.equal(floodSummary(42, new Int16Array(9)), 'No floodwater');
assert.equal(floodSummary(33, cells), '2 parcels at risk · 0 with protection · 1 flooded now');

const plan = { valid: 1, changed: 1, cost: 4200, upkeep: 26, tileCount: 1, target: 0, tiles: [1, 0, 0, 0, 0], explanation: '',
  heights: [-1, 0, 3, -1, -1] };
assert.deepEqual(protection(cells, plan.heights), { safer: 2, safe: 1, worse: 0 });
assert.equal(waterPlanLabel(100, plan, cells), '1 parcel · $4,200 · +$26/month · less risk on 2 parcels');
assert.equal(waterPlanLabel(100, { ...plan, heights: [-1, 0, -1, -1, -1] }, cells), '1 parcel · $4,200 · +$26/month · makes 1 parcel safe');
assert.equal(waterPlanLabel(100, { ...plan, heights: [-1, 8, 5, -1, -1] }, cells), '1 parcel · $4,200 · +$26/month · protects no land yet');
assert.equal(waterPlanLabel(100, { ...plan, valid: 0, explanation: 'No.' }, cells), 'No.');
const pump = { ...plan, cost: 0, upkeep: 0, target: 1, tiles: [0, 1, 0, 0, 0] };
assert.equal(waterPlanLabel(101, pump, cells), '1 pump · 1 flooded · 1 without power');
assert.equal(waterPlanLabel(101, { ...pump, target: 2, tiles: [0, 0, 1, 0, 0] }, cells), 'Stop 1 pump');
assert.equal(waterPlanLabel(129, { ...plan, target: 3, cost: 0, heights: [-1, 8, 9, -1, -1] }, cells), 'click to open · opens 1 parcel to a surge');
assert.equal(waterPlanLabel(130, { ...plan, target: 4, cost: 0 }, cells), 'First dock · then choose the other bank');
assert.equal(waterPlanLabel(130, { ...plan, target: 4, cost: 600 }, cells), 'Open this route · $600');

const color = (layer, lot) => [...layer.subarray(lot * 4, lot * 4 + 4)];
const wall = waterLayer(100, cells, plan.heights), plain = waterLayer(100, cells, null);
assert.ok(color(wall, 0)[3] > 0, 'a surge at the shore joins the flood map');
const calm = cells.slice();
calm[8] = 0;
assert.equal(color(waterLayer(100, calm, null), 0)[3], 0, 'a calm sea stays clear');
const coast = Int16Array.from({ length: 12 * 9 }, (_, i) => i % 9 === 8 ? 6 : i === 3 ? 16 : 0);
const fade = Array.from({ length: 11 }, (_, i) => color(waterLayer(42, coast, null, 12), i + 1)[3]);
assert.ok(fade.every((strength, i) => i === 0 || strength <= fade[i - 1]) && fade[0] > 0 && fade.at(-1) === 0, 'the sea fades out');
const shut = cells.slice();
shut[4 * 9 + 3] = 16;
assert.equal(waterLabel(127, waterCell(shut, 4)), 'Canal · water at 2 m · cut off from the sea');
assert.notDeepEqual(color(waterLayer(33, shut, null), 4), color(waterLayer(33, cells, null), 4));
assert.deepEqual(waterSystem(cells, [0, 0, 0, 3, 70, 240, 4], 12).map(([name]) => name), ['Rain', 'Soil', 'Canals', 'Sea', 'Tide']);
assert.equal(waterSystem(cells, [0, 0, 0, 3, 70, 240, 4], 12)[2][1], '1 open to the sea, 1 cut off');
assert.equal(waterSystem(cells, [0, 0, 0, 3, 70, 240, 4], 12)[3][1], '2.4 m waves');
const tides = Array.from({ length: 1440 }, (_, i) => tideAt(0, i / 4));
assert.ok(Math.max(...tides) > 0.7 && Math.max(...tides) < 0.76 && Math.min(...tides) < -0.7);
assert.notDeepEqual(color(wall, 1), color(plain, 1), 'a plan marks the land it protects');
assert.notDeepEqual(color(waterLayer(129, cells, null), 3), color(waterLayer(129, cells, null), 4), 'a closed barrier stands out');
// Each depth band has its own colour, and a dry parcel has none on the depth map.
const depths = Int16Array.from([1, 2, 4, 8, 0].flatMap(depth => [depth, 0, 0, 16, 0, -1, 0, 0, 0]));
const bands = [0, 1, 2, 3].map(lot => color(waterLayer(42, depths, null), lot).join());
assert.equal(new Set(bands).size, 4);
assert.equal(color(waterLayer(42, depths, null), 4)[3], 0);
for (const tool of [33, 42, 99, 100, 101, 127, 128, 129, 130, 131, 132, 133, 156]) assert.ok(waterKey(tool).length >= 3);

assert.equal(outlookLabel([0, 1, 236]), 'Severe rain tomorrow · Sea tomorrow 2.4 m');
assert.equal(outlookLabel([0, 0, 80]), 'No severe rain for a week · Sea tomorrow 0.8 m');
assert.equal(floodNotice(cells, [0, 0, 0]), 'Flooding · 1 parcel · 1 under repair');
assert.equal(floodNotice(new Int16Array(9), [0, 1, 0]), 'Severe rain tomorrow');
assert.equal(floodNotice(new Int16Array(9), [0, 3, 0]), '');
console.log('Flood and canal tool checks passed');
