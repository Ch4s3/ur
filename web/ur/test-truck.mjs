import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { instantiateUr } from './core.mjs';
import { readTruck, truckLegs, truckHit } from './truck.mjs';

const [modulePath] = process.argv.slice(2);
assert.ok(modulePath, 'Usage: node test-truck.mjs <core.wasm>');
const wasm = readFileSync(modulePath);
const camera = { cx: 40, cz: 150, zoom: 40, yaw: 0.55 };
const size = { w: 900, h: 660 };
const day = 1.8;

const core = await instantiateUr(wasm);
// Demo 16: a trash depot, a landfill and a home with a pile of trash.
assert.equal(core.ur_start_demo(16), 1);
core.ur_set_view(camera.cx, camera.cz, camera.zoom, size.w / size.h, camera.yaw);
const frames = (hour, count = 20) => {
  core.ur_set_street_clock(day * hour / 24);
  for (let f = 0; f < count; f++) core.ur_scene_frame(f * 0.05, 0.05, hour / 24, 0, 0.05);
  return readTruck(core, size.w, size.h, camera);
};

let truck;
const seen = [];
for (let hour = 10; hour < 20; hour += 0.5) {
  truck = frames(hour);
  truck.legs = truckLegs(core, size.w, size.h, camera);
  seen.push(truck);
}
const shown = seen.filter(t => t.visible);
assert.ok(shown.length > 0, 'the truck is on its round during the day shift');
for (const t of shown) {
  assert.ok(t.driver >= 0, 'a visible truck has a driver');
  assert.ok(t.load >= 0 && t.load <= 48, `the load is ${t.load}`);
  assert.ok(t.stage >= 0 && t.stage <= 4, `the stage is ${t.stage}`);
  assert.match(t.name, /^\w+ \w+ {2}#\d+$/);
  assert.ok(['Heading to pickup', 'Collecting trash', 'Hauling to disposal', 'Unloading', 'Returning to depot'].includes(t.status));
  assert.ok(t.destination.length > 0);
}
for (const t of shown) {
  assert.ok(t.legs.length >= 1, 'the route has legs');
  for (const leg of t.legs) assert.ok(leg.every(Number.isFinite) && leg[4] >= 0 && leg[4] <= 2);
}
const hit = shown[0];
assert.ok(truckHit(hit, hit.x, hit.y, size.w, camera.zoom), 'a click on the truck hits it');
assert.ok(!truckHit(hit, hit.x + 200, hit.y, size.w, camera.zoom), 'a click far from the truck misses');

// Turned a quarter turn about the truck, it still lands on the canvas and under its own hit box.
const first = seen.findIndex(t => t.visible);
const hour = 10 + first * 0.5;
for (const yaw of [camera.yaw, Math.PI / 2, Math.PI, -Math.PI / 2]) {
  const view = { ...camera, yaw };
  core.ur_set_view(view.cx, view.cz, view.zoom, size.w / size.h, yaw);
  core.ur_set_street_clock(day * hour / 24);
  for (let f = 0; f < 20; f++) core.ur_scene_frame(f * 0.05, 0.05, hour / 24, 0, 0.05);
  const turned = readTruck(core, size.w, size.h, view);
  assert.ok(turned.visible, `the truck is on its round at yaw ${yaw}`);
  assert.ok(Number.isFinite(turned.x) && Number.isFinite(turned.y));
  assert.ok(truckHit(turned, turned.x, turned.y, size.w, view.zoom));
}

// After the shift the truck is gone, and a popup opened earlier would close.
assert.equal(frames(22).visible, false, 'no truck at 22:00');
console.log('Trash truck popup data passed across the shift.');
