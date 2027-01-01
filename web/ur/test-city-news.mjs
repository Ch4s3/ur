// The City news words, the interface scale and the sound cues, without a page.
import assert from 'node:assert/strict';
import { dayChange, demandChange, moneyLine, monthLine, newlyUrgent, newsLabel, peopleLine } from './city-news.mjs';
import { goalSites, goalsHeading } from './report.mjs';
import { createSound, cues } from './sound.mjs';
import { fittingScale } from './ui-scale.mjs';

const item = (level, title) => ({ level, title });
assert.equal(newsLabel([]), 'City news');
assert.equal(newsLabel([item(1, 'a'), item(1, 'b')]), 'City news · 2');
assert.equal(newsLabel([item(3, '7 parcels are short of water')]), '7 parcels are short of water');
assert.equal(newsLabel([item(3, '7 parcels are short of water'), item(1, 'b'), item(1, 'c')]), '7 parcels are short of water · 2 more');

const short = item(3, '7 parcels are short of water');
assert.deepEqual(newlyUrgent([short], [item(3, '1 parcel is short of water')]), [], 'a count that moves is not news');
assert.equal(newlyUrgent([short], [short, item(3, '2 parcels are short of power')]).length, 1);
assert.equal(newlyUrgent([item(2, '2 parcels are short of power')], [item(3, '2 parcels are short of power')]).length, 1, 'getting worse is news');
assert.equal(newlyUrgent([], [item(2, 'later')]).length, 0);

const before = { residents: 24, cash: 1000, housing: 50, shops: 40, work: 10 };
assert.equal(dayChange(before, before), 'No change');
assert.equal(dayChange(before, { ...before, residents: 25, cash: -250 }), '+1 person · −$1,250');
assert.deepEqual(demandChange(before, { ...before, housing: 59, shops: 20, work: 20 }),
  ['Shop demand fell from 40% to 20%.', 'Job demand rose from 10% to 20%.']);
assert.equal(peopleLine({ value: 8, before: -2, cause: '9 moved in, 1 died' }), '+8 people: 9 moved in, 1 died. The month before: −2.');
assert.equal(moneyLine({ value: -800, before: 120, cause: '-$700 construction' }),
  '−$800. The month before: +$120. Biggest change: -$700 construction.');
assert.equal(monthLine({ people: { value: 3 }, money: { value: -40 } }), '+3 people · −$40');
assert.equal(monthLine({ people: null, money: null }), '');

assert.equal(goalsHeading({ scenario: 1, over: false, days: 1 }), 'Flood · 1 day left');
assert.equal(goalsHeading({ scenario: 3, over: false, days: 0 }), 'Pollution · last day');
assert.equal(goalsHeading({ scenario: 3, over: true, days: 0 }), 'Pollution · over');
const sites = goalSites({ goals: [{ met: 0, lot: 50, tools: [26] }] }, 100);
assert.deepEqual([...sites.keys()].filter(lot => sites[lot]), [49, 50, 51]);
assert.equal(goalSites({ goals: [{ met: 1, lot: 50, tools: [26] }] }, 100), null);
assert.equal(goalSites(null, 100), null);

// The scale grows as chosen where there is room, and never below the normal size.
assert.equal(fittingScale(0, 1280), 1);
assert.equal(fittingScale(2, 1280), 1.3);
assert.ok(Math.abs(fittingScale(3, 1280) - 4 / 3) < 1e-9);
assert.equal(fittingScale(3, 800), 1);
assert.ok(fittingScale(3, 390) > 1.2 && fittingScale(3, 390) < 1.25);
assert.equal(fittingScale(3, 300), 1);

// Sound waits for a click, keeps its volume, and is silent at volume 0.
const stored = new Map();
const storage = { getItem: key => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) };
let started = 0;
class FakeContext {
  state = 'running'; currentTime = 1; destination = {};
  node() { return { connect: next => next, gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} } }; }
  createGain() { return this.node(); }
  createOscillator() { return { ...this.node(), frequency: {}, start: () => started++, stop() {} }; }
}
const sound = createSound(storage, FakeContext);
assert.equal(sound.play('build'), false, 'no sound before a click');
sound.unlock();
assert.equal(sound.play('build'), true);
assert.equal(started, cues.build.length);
assert.equal(sound.play('build'), false, 'the same cue at once sounds once');
assert.equal(sound.play('refuse'), true);
sound.setVolume(0);
assert.equal(sound.play('done'), false);
sound.setVolume(9);
assert.equal(sound.volume, 0, 'an unknown volume is ignored');
assert.equal(createSound(storage, FakeContext).volume, 0, 'the volume is kept');
assert.equal(createSound({ getItem() { throw new Error('blocked'); } }, FakeContext).volume, 2);
console.log('City news, scale and sound checks passed');
