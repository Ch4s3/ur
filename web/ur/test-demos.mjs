// Every supported ?demo=N starts without trapping, publishes a snapshot and draws a frame within the memory cap.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { instantiateUr } from './core.mjs';
import { supportedDemos } from './camera.mjs';

const wasm = readFileSync(process.argv[2] ?? '.march/browser-preview/build/core.wasm');
const MiB = 1024 * 1024;
// The wasm memory cap is 256 MiB; demo 20 (freight) peaks near 200.
const budget = 224 * MiB;
for (const demo of supportedDemos) {
  const core = await instantiateUr(wasm);
  assert.equal(core.ur_start_demo(demo), 1, `demo ${demo} starts`);
  assert.ok(core.ur_snapshot_revision() > 0, `demo ${demo} publishes a snapshot`);
  assert.ok(core.ur_scene_frame(0, 0.05, 9 * 0.075) >= 0, `demo ${demo} draws a frame`);
  assert.ok(core.memory.buffer.byteLength < budget, `demo ${demo} used ${(core.memory.buffer.byteLength / MiB).toFixed(0)} MiB`);
}
// A forced weather sticks and clears.
const core = await instantiateUr(wasm);
assert.equal(core.ur_force_weather(3), 1);
assert.equal(core.ur_start_demo(16), 1);
assert.equal(core.ur_force_weather(-1), 1);
console.log(`Demos passed: ${supportedDemos.join(', ')}.`);
