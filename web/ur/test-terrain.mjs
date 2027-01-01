import assert from 'node:assert/strict';
import { bandColor, buildLimit, earthworkOf, earthworks, heightLabel, planLabel, summarize, terrainLayer } from './terrain.mjs';

const before = [0, 20, 28, 36];
const plan = { valid: 1, changed: 1, cost: 1440, rise: 4, start: 1, target: 3, explanation: '' };

assert.equal(earthworkOf(earthworks.lower.tool), 'lower');
assert.equal(earthworkOf(earthworks.ramp.tool), 'level', 'the Level land card opens as Level');
assert.equal(earthworkOf(1), null);

assert.deepEqual(summarize(before, [-1, 28, 28, 28]), { cut: 1, fill: 1, same: 1, parcels: 3, low: 28, high: 28 });
assert.equal(heightLabel(0), 'Water');
assert.equal(heightLabel(buildLimit), '7 m high');
assert.equal(heightLabel(buildLimit + 1), '7.25 m high · too high to build on');

assert.equal(planLabel({ ...plan, heights: [-1, 28, 28, 28] }, before, 'level'), '3 parcels · to 7 m · 1 cut, 1 filled · $1,440');
assert.equal(planLabel({ ...plan, heights: [-1, 12, 20, 28] }, before, 'lower'), '3 parcels · to 3 m–7 m · $1,440');
assert.equal(planLabel({ ...plan, target: 1, heights: [-1, 12, -1, -1] }, before, 'lower'), '5 m to 3 m · $1,440');
assert.equal(planLabel({ ...plan, rise: 13, heights: [-1, 20, 28, 36] }, before, 'ramp'), '3 parcels · 5 m to 9 m · too steep for streets · $1,440');
assert.equal(planLabel({ ...plan, valid: 0, explanation: 'Occupied parcel.' }, before, 'level'), 'Occupied parcel.');

const color = (colors, lot) => [...colors.subarray(lot * 4, lot * 4 + 3)];
const layer = terrainLayer(before, [-1, 28, 28, -1], true);
assert.equal(layer[3], 0, 'the sea has no height colour');
assert.deepEqual(color(layer, 3), bandColor(36));
assert.notDeepEqual(color(layer, 1), bandColor(20), 'a plan covers the height map');
assert.equal(terrainLayer(before, null, false).some(Boolean), false);
console.log('Terrain tool checks passed');
