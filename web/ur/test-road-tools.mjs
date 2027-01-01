// The street, canal and crossing tools' labels.
import assert from 'node:assert/strict';
import { chainSummary, clearMetres, crossingLabel, segmentLabel, slopeLabel, startLabel } from './road-tools.mjs';

const plan = { valid: 1, changed: 1, cost: 1200, upkeep: 6, rise: 0, tileCount: 3, exposed: 0, explanation: '', tiles: Uint8Array.of(1, 1, 1, 0, 0) };
const refused = { ...plan, valid: 0, changed: 0, explanation: 'A canal is in the way. · Parcel 28, 13', tiles: Uint8Array.of(1, 1, 2, 2, 0) };

assert.equal(slopeLabel(0), 'flat');
assert.equal(slopeLabel(12), 'steepest slope 37%');
assert.equal(clearMetres(plan), 0, 'only a refused route has a clear part');
assert.equal(clearMetres(refused), 16);

assert.equal(startLabel(1, null, 0), '');
assert.equal(startLabel(1, { ...plan, cost: 60 }, 0), 'Start here · $60 a parcel');
assert.equal(startLabel(48, plan, 1), 'Start here · joins the local street');
assert.equal(startLabel(1, refused, 0), 'A canal is in the way.');
assert.equal(startLabel(33, plan, 1), '', 'a toll has no start to price');

assert.equal(segmentLabel(1, plan), '24 m · $1,200 · flat');
assert.equal(segmentLabel(1, { ...plan, rise: 6 }), '24 m · $1,200 · steepest slope 18%');
assert.equal(segmentLabel(1, plan, { atEnd: true }), 'Click here to stop');
assert.equal(segmentLabel(1, { ...plan, changed: 0 }), '24 m · nothing new to build here');
assert.equal(segmentLabel(1, refused), 'A canal is in the way. · the first 16 m is clear');
assert.equal(segmentLabel(1, { ...refused, tiles: Uint8Array.of(1, 2, 2) }), 'A canal is in the way.', 'the start alone is no segment');
assert.equal(segmentLabel(127, { ...plan, rise: 7, exposed: 4, heights: Int16Array.of(16, 16, -1) }),
  '24 m · $1,200 · water at 4 m · moves 1.75 m of earth · opens 4 parcels to storm surge');

assert.match(crossingLabel(null, 3, false), /local street or an avenue/);
assert.equal(crossingLabel(null, 2, false), 'Click to set the first end');
assert.equal(crossingLabel({ ...plan, tileCount: 5 }, 1, true), '32 m · $1,200 · click to set this end');
assert.equal(crossingLabel(refused, 1, true), 'A canal is in the way.');

const none = { count: 0, metres: 0, cost: 0 };
assert.equal(chainSummary(none, null, 'Help'), 'Help');
assert.equal(chainSummary(none, plan, 'Help'), 'This segment: +$6/month');
assert.equal(chainSummary({ count: 2, metres: 40, cost: 1300 }, { ...plan, upkeep: 0 }, ''), '2 segments built · 40 m · $1,300 · Z takes back the last');
assert.equal(chainSummary({ count: 1, metres: 8, cost: 60 }, refused, ''), refused.explanation);
console.log('Road and canal tool labels passed');
