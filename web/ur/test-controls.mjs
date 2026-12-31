import assert from 'node:assert/strict';
import { parcelRay } from './camera.mjs?v=6';
import { cameraAction, createHeldKeys, dragZoom, panBy, wheelFactor } from './camera-controls.mjs';
import { createDayGate } from './day-gate.mjs';
import { latestSave } from './game-menu.mjs';

const bounds = { x: 480, z: 352 };
const start = () => ({ cx: 240, cz: 176, zoom: 100, yaw: 0.55 });
const near = (a, b, message, slack = 1e-6) => assert.ok(Math.abs(a - b) <= slack, `${message}: ${a} and ${b}`);

assert.equal(cameraAction('W'), 'up');
assert.equal(cameraAction('ArrowLeft'), 'left');
assert.equal(cameraAction('constructor'), null);

// Zooming about the cursor keeps the ground under it in place.
for (const [u, v] of [[0.5, 0.5], [0.1, 0.8], [0.9, 0.2]]) {
  const camera = start();
  const before = parcelRay(camera, u, v, 1.6);
  dragZoom(camera, { u, v }, { u, v }, 1.5, 1.6, bounds);
  const after = parcelRay(camera, u, v, 1.6);
  near(camera.zoom, 100 / 1.5, 'zoom');
  near(after[0], before[0], 'column under the cursor');
  near(after[1], before[1], 'row under the cursor');
}
// A drag carries the ground with the pointer.
{
  const camera = start();
  const grabbed = parcelRay(camera, 0.4, 0.4, 1.6);
  dragZoom(camera, { u: 0.4, v: 0.4 }, { u: 0.5, v: 0.55 }, 1, 1.6, bounds);
  const now = parcelRay(camera, 0.5, 0.55, 1.6);
  near(now[0], grabbed[0], 'dragged column');
  near(now[1], grabbed[1], 'dragged row');
  panBy(camera, 1e6, 0, bounds);
  assert.ok(camera.cx >= 0 && camera.cx <= bounds.x && camera.cz >= 0 && camera.cz <= bounds.z, 'pans stay in the region');
}

// One notch equals the same distance scrolled in small trackpad steps.
near(wheelFactor({ deltaY: -100 }), 1.14, 'notch');
near(wheelFactor({ deltaY: -3, deltaMode: 1 }), 1.14, 'line notch');
near(wheelFactor({ deltaY: -4 }) ** 25, 1.14, 'trackpad');
near(wheelFactor({ deltaY: 100 }) * wheelFactor({ deltaY: -100 }), 1, 'there and back');

// A tap moves the same distance whatever the frame rate, and a held key keeps going.
function tapDistance(frame) {
  const keys = createHeldKeys(), camera = { ...start(), yaw: 0 };
  keys.press('right', 0);
  keys.release('right', 5);
  for (let now = frame; now <= 400; now += frame) keys.step(camera, now, bounds);
  assert.equal(keys.active, false);
  return camera.cx - 240;
}
near(tapDistance(4), tapDistance(100), 'tap distance');
near(tapDistance(16), 100 * 0.7 * 0.13, 'tap distance');
{
  const keys = createHeldKeys(), camera = { ...start(), yaw: 0 };
  keys.press('right', 0);
  for (let now = 10; now <= 1000; now += 10) keys.step(camera, now, bounds);
  near(camera.cx, 240 + 70, 'a second of panning');
  keys.press('left', 1000);
  assert.equal(keys.step(camera, 1010, bounds), false, 'opposite keys cancel');
  keys.clear();
  assert.equal(keys.step(camera, 2000, bounds), false, 'cleared keys stop');
}

// The gate runs actions at once while open, and in order after a day.
{
  const gate = createDayGate(), log = [];
  gate.run(() => log.push('now'));
  gate.close();
  gate.run(() => log.push('first'));
  gate.run(() => log.push('second'));
  assert.deepEqual(log, ['now']);
  gate.open();
  assert.deepEqual(log, ['now', 'first', 'second']);
  gate.close();
  gate.run(() => log.push('dropped'));
  gate.drop();
  gate.open();
  assert.equal(log.length, 3);
}

// Continue offers the newest save. An older format without a time still counts.
assert.equal(latestSave([null, null, null, null]), null);
assert.equal(latestSave([undefined, {}, null, null]), null, 'an unreadable save is not offered');
assert.equal(latestSave([{ month: 2, savedAt: '' }, null, null, null]).slot, 1);
assert.equal(latestSave([{ month: 9, savedAt: '2026-01-02 10:00' }, null, null, { month: 1, savedAt: '2026-01-03 09:00' }]).slot, 4);
assert.equal(latestSave([{ month: 1, savedAt: '2026-01-03 09:00' }, null, null, { month: 1, savedAt: '2026-01-03 09:00' }]).slot, 4,
  'the autosave wins a tie');
console.log('controls passed');
