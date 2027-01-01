import assert from 'node:assert/strict';
import { heading, lavaLayer, planNote, plantSite, threatened, trenchLots, trenchSites } from './lava-goals.mjs';

const lava = { phase: 0, seconds: 45, lots: new Uint8Array([0, 1, 3, 4]) };
const diverted = { ...lava, lots: new Uint8Array([1, 1, 0, 0]) };

assert.equal(threatened(lava), 1);
assert.deepEqual(trenchLots(lava), [3]);
assert.equal(plantSite(lava), -1);
assert.equal(plantSite({ lots: new Uint8Array([0, 8]) }), 1);
assert.deepEqual([...trenchSites(lava)], [0, 0, 0, 1]);
assert.equal(trenchSites(diverted), null);
assert.equal(trenchSites(null), null);

assert.equal(planNote(lava, diverted), 'the lava will miss the town');
assert.equal(planNote(lava, lava), 'lava still reaches 1 building');
assert.equal(planNote(diverted, diverted), '');
assert.equal(planNote(null, null), '');

const colors = lavaLayer(lava, null);
assert.equal(colors[3], 0, 'parcels off the course stay clear');
assert.ok(colors[2 * 4 + 3] > colors[1 * 4 + 3], 'buildings in the way stand out from the course');
const base = new Uint8Array(16).fill(9);
assert.equal(lavaLayer(lava, base)[0], 9, 'the map under the course shows around it');
assert.equal(base[4], 9, 'the map underneath is not changed');

assert.equal(heading(lava), 'Eruption in 45 s');
assert.equal(heading({ phase: 1, seconds: 12 }), 'Eruption · 12 s left');
assert.equal(heading({ phase: 2, seconds: 9 }), 'Eruption over');
console.log('The lava goals read and colour the scenario.');
