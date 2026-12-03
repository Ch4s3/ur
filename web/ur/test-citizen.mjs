import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { instantiateUr } from './core.mjs';
import { trafficCamera } from './camera.mjs';
import { readCitizen } from './citizen.mjs';

const [modulePath] = process.argv.slice(2);
assert.ok(modulePath, 'Usage: node test-citizen.mjs <core.wasm>');
const wasm = readFileSync(modulePath);
const size = { w: 900, h: 660 };

const core = await instantiateUr(wasm);
assert.equal(core.ur_step(-3, 0), 1);
const runFrames = (from, count) => {
  for (let f = from; f < from + count; f++) core.ur_scene_frame(f * 0.05, 0.05, (9 + f * 0.05) * 0.075);
};
core.ur_set_view(trafficCamera.cx, trafficCamera.cz, trafficCamera.zoom, size.w / size.h, trafficCamera.yaw);
runFrames(0, 200);

const info = () => [...new Int32Array(core.memory.buffer, core.ur_info(), 3)];
const before = { info: info(), undo: core.ur_undo_count() };
const sweep = camera => {
  for (let y = 0; y < size.h; y += 8) {
    for (let x = 0; x < size.w; x += 8) {
      const id = core.ur_citizen_pick(size.w, size.h, camera.cx, camera.cz, camera.zoom, camera.yaw, x, y);
      if (id >= 0) return { id, x, y };
    }
  }
  return null;
};

const found = sweep(trafficCamera);
assert.ok(found, 'a walker can be picked in the traffic district');
const citizen = readCitizen(core, found.id);
assert.ok(citizen.Title.length > 0, 'the citizen has a name');
assert.ok(citizen.Status.length > 0, 'the citizen has a status');
assert.match(citizen.Home, /^Home · \d+, \d+$|^No permanent home$/);
assert.match(citizen.Happiness, /^Happiness · \d+ \/ 100$/);
assert.match(citizen.Budget, /^\$-?\d+$/);
assert.ok(Array.isArray(citizen.concerns));

assert.equal(core.ur_citizen_pick(size.w, size.h, trafficCamera.cx, trafficCamera.cz, trafficCamera.zoom, trafficCamera.yaw, 5, 5), -1, 'the sky is not a walker');
assert.equal(core.ur_citizen_inspect(999999), 0, 'a missing citizen has no rows');
assert.deepEqual(info(), before.info, 'picking leaves the city alone');
assert.equal(core.ur_undo_count(), before.undo, 'picking is not an edit');

// Turned a quarter turn the walkers still project where the pick looks.
const turned = { ...trafficCamera, yaw: trafficCamera.yaw + Math.PI / 2 };
core.ur_set_view(turned.cx, turned.cz, turned.zoom, size.w / size.h, turned.yaw);
runFrames(200, 5);
assert.ok(sweep(turned), 'a walker can be picked with the view turned');

// Later in the day, the same id is still readable or has gone, never a trap.
runFrames(205, 400);
const later = readCitizen(core, found.id);
assert.ok(later === null || later.Title === citizen.Title, 'the citizen keeps their name');
console.log('Citizen inspector passed picking, rows and missing citizens.');
