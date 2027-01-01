import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bindCommands, bindSaves, dayProgress, instantiateUr } from './core.mjs';
import { readInspector } from './inspector.mjs';
import { buildLockDemo, taxiSlot } from './lock-demo.mjs';
import { lavaPhase, readLava, threatened, trenchLots } from './lava-goals.mjs';
import { createChain } from './road-chain.mjs';

const wasm = readFileSync(process.argv[2] ?? '.march/browser-preview/build/core.wasm');
const decoder = new TextDecoder();
const encoder = new TextEncoder();
const lots = 60 * 44;
const MiB = 1024 * 1024;

async function openCity() {
  const core = await instantiateUr(wasm);
  assert.equal(core.ur_step(-1, 0), 1);
  return core;
}

function snapshot(core) {
  const memory = core.memory.buffer;
  return {
    info: new Int32Array(memory, core.ur_info(), 3).slice(),
    parcels: new Int32Array(memory, core.ur_parcels(), lots * 3).slice(),
    buildings: new Int32Array(memory, core.ur_buildings(), lots).slice(),
  };
}

function build(core, tool, start, end = start, commit = 1) {
  core.ur_clear_pins();
  assert.equal(core.ur_plan(tool, start, end, 0, 4, 6, 0, 0, commit), 1);
  return new Int32Array(core.memory.buffer, core.ur_plan_result(), 6).slice();
}

function load(core, bytes) {
  const ptr = core.ur_load_buffer(bytes.byteLength);
  assert.ok(ptr, 'save input buffer rejected');
  new Uint8Array(core.memory.buffer, ptr, bytes.byteLength).set(bytes);
  return core.ur_load_city();
}

function save(core) {
  return JSON.parse(decoder.decode(bindSaves(core).save({ cx: 352, cz: 60, zoom: 44, yaw: 0 })));
}

const city = await openCity();
const unclaimed = snapshot(city);
assert.equal(city.ur_undo(), 0);
assert.equal(city.ur_step(1, 462), 1);
assert.equal(city.ur_undo_count(), 1);
assert.equal(city.ur_undo(), 1);
assert.deepEqual(snapshot(city), unclaimed, 'founding undo must restore the unclaimed region');
assert.equal(city.ur_step(1, 462), 1);
assert.equal(build(city, 1, 463, 468)[2], 1);
const beforeHousing = snapshot(city);
const history = city.ur_undo_count();
assert.equal(build(city, 2, 523, 524, 0)[2], 0);
assert.deepEqual(snapshot(city), beforeHousing);
assert.equal(city.ur_undo_count(), history, 'previews must leave undo history untouched');
assert.equal(build(city, 2, 523, 524)[2], 1);
assert.equal(city.ur_step(0, 0), 1);
const saved = snapshot(city);
const camera = [352.125, 60.5, 44.25, 0.0625];
const size = city.ur_save_city(...camera);
assert.ok(size > 0, 'save must return a versioned city snapshot');
const bytes = new Uint8Array(city.memory.buffer, city.ur_save_bytes(), size).slice();
const json = JSON.parse(decoder.decode(bytes));
assert.equal(json.version, 2);
assert.deepEqual(json.map, [60, 44]);
assert.deepEqual(camera, [json.game.cx, json.game.cz, json.game.zoom, json.game.yaw]);
assert.ok(json.game.city.fish_capacity?.some(capacity => capacity > 0), 'founding-map settlement must establish fisheries');
assert.ok(json.game.city.fish?.some(stock => stock > 0), 'fisheries must have live stocks');
const { heights, sea_heights: waves } = json.game.city;
assert.ok(waves.some(cm => cm > 0), 'settlement must measure local waves');
assert.ok(waves.every((cm, lot) => heights[lot] === 0 || cm === 0), 'land must have no waves');
assert.ok(new Set(waves.filter(cm => cm > 0)).size > 1, 'sheltered and exposed water must have different waves');

assert.equal(load(city, encoder.encode('{')), 0);
assert.deepEqual(snapshot(city), saved, 'invalid save replaced the open city');
assert.equal(city.ur_undo_count(), history + 1);
assert.equal(city.ur_undo(), 1);
assert.deepEqual(snapshot(city), beforeHousing, 'undo should restore the month and all parcels before an edit');
assert.equal(load(city, bytes), 1);
assert.deepEqual(snapshot(city), saved, 'reload should restore the saved city');
assert.deepEqual([...new Float64Array(city.memory.buffer, city.ur_saved_camera(), 4)], camera);
assert.equal(city.ur_undo_count(), 0, 'load must clear the outgoing city history');

const transferable = bindSaves(city);
const desktop = { ...json, game: { ...json.game, paused: false, speed: 3 } };
const encode = save => encoder.encode(JSON.stringify(save));
transferable.load(encode(desktop));
const exported = () => JSON.parse(decoder.decode(transferable.save({ cx: camera[0], cz: camera[1], zoom: camera[2], yaw: camera[3] })));
assert.equal(exported().game.paused, false);
assert.equal(exported().game.speed, 3);
assert.deepEqual(exported().game.city.fish, json.game.city.fish, 'loading must restore fish stocks');
assert.deepEqual(exported().game.city.sea_heights, waves, 'loading must restore local waves');

const reopened = await openCity();
assert.equal(load(reopened, bytes), 1);
assert.deepEqual(snapshot(reopened), saved);
assert.equal(reopened.ur_step(0, 0), 1);
assert.equal(city.ur_step(0, 0), 1);
assert.deepEqual(snapshot(reopened), snapshot(city), 'settlement diverged after reloading the same save');

const reef = await openCity();
assert.equal(reef.ur_step(1, 462), 1);
const coastSave = save(reef);
assert.equal(build(reef, 119, 0)[2], 1, 'build a reef on open water');
assert.equal(reef.ur_step(0, 0), 1, 'survey a coast with a built reef');
assert.ok(reef.memory.buffer.byteLength < 128 * MiB, 'surveying a built reef must stay below 128 MiB');
const surveyed = save(reef).game.city;
assert.ok(surveyed.fish_capacity[0] > json.game.city.fish_capacity[0], 'a built reef improves fish habitat');
// Saved shoal depths are biased by two to represent dry sand.
assert.equal(surveyed.sea_shoals[0] - 2, 4, 'a reef one metre below water limits ferry draft');
assert.equal(reef.ur_undo(), 1);
assert.equal(reef.ur_step(0, 0), 1, 'survey the coast after undoing the reef');
const restoredCoast = save(reef).game.city;
assert.equal(restoredCoast.fish_capacity[0], json.game.city.fish_capacity[0], 'undo must refresh habitat');
assert.equal(restoredCoast.sea_shoals[0], json.game.city.sea_shoals[0], 'undo must refresh ferry depths');

const coast = coastSave.game.city;
const withCoast = changes => encode({ ...coastSave, game: { ...coastSave.game, city: { ...coast, ...changes } } });
const route = await openCity();
const [terminal, crossing, peer] = [77, 80, 83];
const ferries = coast.ferries.slice();
ferries[terminal] = peer + 1;
ferries[peer] = terminal + 1;
assert.equal(load(route, withCoast({ ferries })), 1);
// The settled ferry status is packed above the two bits for terminal improvements.
const ferryStatus = () => (save(route).game.city.ferry_works[terminal] >> 2) & 3;
assert.equal(build(route, 119, crossing)[2], 1, 'build a reef across the ferry route');
assert.equal(route.ur_step(0, 0), 1);
assert.equal(ferryStatus(), 3, 'a reef shallower than the ferry draft closes the route');
assert.equal(build(route, 118, crossing)[2], 1, 'dredge the ferry route clear');
assert.equal(route.ur_step(0, 0), 1);
assert.equal(ferryStatus(), 0, 'the ferry route reopens after dredging');

// The month's last day has enough swell to suspend this unprotected route at
// the Harsh sea-storm setting. Calm counts the same measured swell at half height.
for (const [level, expected] of [[0, 0], [4, 2]]) {
  const worldSetup = coast.world_setup.slice();
  worldSetup[7] = level;
  assert.equal(load(route, withCoast({ ferries, world_setup: worldSetup, month: 2, calendar_day: 29 })), 1);
  assert.equal(route.ur_step(0, 0), 1);
  assert.equal(ferryStatus(), expected, 'local waves must affect whether the ferry sails');
}

const sandy = await openCity();
const calmDay = { calendar_day: 29 };
assert.equal(load(sandy, withCoast(calmDay)), 1);
assert.equal(sandy.ur_step(0, 0), 1);
const calmCoast = save(sandy).game.city;
assert.equal(load(sandy, withCoast({ ...calmDay, sand_storm: [4, 450, 3, 0] })), 1);
assert.equal(sandy.ur_step(0, 0), 1, 'a month can close on the first calm day after a sustained storm');
assert.ok(sandy.memory.buffer.byteLength < 192 * MiB, 'storm settlement exceeded its memory budget');
const stormSave = save(sandy);
const stormCoast = stormSave.game.city;
assert.deepEqual(stormCoast.sand_storm.slice(0, 2), [0, 0], 'the completed storm resets its run and peak');
assert.ok(stormCoast.sand_changes.length > 0, 'the storm must move sediment');
assert.ok(sandy.ur_sand_day() > 0, 'settlement must publish the storm date');
assert.notDeepEqual(stormCoast.sea_shoals, calmCoast.sea_shoals, 'the storm changes the navigable shoals');
const reloadedStorm = await openCity();
assert.equal(load(reloadedStorm, encode(stormSave)), 1);
assert.equal(reloadedStorm.ur_sand_day(), sandy.ur_sand_day(), 'the storm date must survive reload');
assert.equal(sandy.ur_step(0, 0), 1);
assert.equal(reloadedStorm.ur_step(0, 0), 1);
const continuous = save(sandy).game.city;
const restored = save(reloadedStorm).game.city;
for (const field of ['sand_changes', 'sea_shoals', 'sea_heights', 'fish', 'fish_capacity']) {
  assert.deepEqual(continuous[field], restored[field], `settlement after reload must agree on ${field}`);
}

const importedCoasts = [
  ['a seeded coast', { world_seed: 7 }],
  ['sand deposits', { sand_changes: Array.from({ length: 100 }, (_, i) => (104 * 688 + 104 + i) * 512 + 64 + (i % 2 ? 2 : -2)) }],
  ['a settled subsea volcano', { subsea_vent: 0, subsea_depths: [1], volcano_ms: 137999 }],
  ['dredged parcels', { seabed: coast.seabed.map((depth, i) => i < 100 ? 16 : depth) }],
];
for (const [name, changes] of importedCoasts) {
  const imported = await openCity();
  assert.equal(load(imported, withCoast(changes)), 1, `load ${name}`);
  assert.equal(imported.ur_step(0, 0), 1, `survey ${name}`);
  assert.ok(imported.memory.buffer.byteLength < 160 * MiB, `surveying ${name} must stay below 160 MiB`);
}

for (let i = 0; i < 18; i++) assert.equal(build(city, 40, 463)[2], 1);
assert.equal(city.ur_undo_count(), 16, 'history should retain the last 16 edits');
for (let i = 0; i < 16; i++) assert.equal(city.ur_undo(), 1);
assert.equal(city.ur_undo(), 0);

const scenarios = await openCity();
assert.equal(scenarios.ur_start_scenario(0), 0, 'invalid scenarios leave the current region intact');
assert.equal(scenarios.ur_start_scenario(1), 1);
assert.equal(scenarios.ur_game_paused(), 1);
const flood = save(scenarios).game.city;
assert.ok(flood.surface_water[19 * 60 + 10] > 0, 'the flood starts with water at the homes');
assert.ok(flood.subway_water[16 * 60 + 9] > 0, 'the subway begins flooded');
assert.ok(scenarios.ur_active_emergencies() & 1, 'the flooded households start evacuating');

// The eruption: a solar town has a warning before the lava and ash come. Left alone it loses homes; one trench saves it.
const at = (x, z) => z * 60 + x;
const homes = [at(11, 26), at(11, 27), at(11, 28), at(11, 29), at(9, 26), at(9, 27), at(9, 29), at(9, 30)];
const connectedHome = at(9, 29), solar = at(12, 30);
const trench = [at(10, 24), at(9, 24)], inlet = at(8, 24);
const scenarioCommands = bindCommands(scenarios);
const standing = () => homes.filter(lot => save(scenarios).game.city.buildings[lot] > 0).length;
for (const divert of [false, true]) {
  assert.equal(scenarios.ur_start_scenario(2), 1);
  assert.equal(scenarios.ur_game_paused(), 1);
  assert.equal(scenarios.ur_active_emergencies() & 6, 2, 'the volcano is quiet at the start');
  assert.equal(standing(), homes.length);
  const opening = readLava(scenarios);
  assert.equal(opening.phase, lavaPhase.before);
  assert.equal(opening.seconds, 45);
  assert.equal(scenarios.ur_lava_seconds(), 45);
  assert.deepEqual(opening.goals.map(goal => goal.met), [0, 0, 0]);
  assert.ok(threatened(opening) >= 3, 'the forecast shows buildings in the way');
  assert.deepEqual(trenchLots(opening).sort(), [...trench].sort(), 'the trench is marked');
  assert.ok(Number(readInspector(scenarios, solar, 9)['Power output']) > 0, 'the arrays work before the ash');
  if (divert) {
    // Set height at 1 m, dragged across the ridge. The forecast follows the preview.
    scenarios.ur_clear_pins();
    const dig = commit => assert.equal(scenarios.ur_plan(158, ...trench, 2, 4, 1, 0, 0, commit), 1);
    dig(0);
    assert.equal(threatened(readLava(scenarios, true)), 0, 'the plan turns the lava away');
    assert.ok(threatened(readLava(scenarios)) > 0, 'a preview digs nothing');
    dig(1);
    const dug = readLava(scenarios);
    assert.equal(dug.goals[0].met, 1);
    assert.deepEqual(trenchLots(dug), []);
    assert.equal(build(scenarios, 4, at(11, 32))[2], 1, 'a gas plant fits beside the street');
    assert.match(readLava(scenarios).goals[1].status, /being built: 1 work day left/);
    assert.equal(scenarios.ur_game_paused(), 1);
  }
  scenarios.ur_set_game_speed(1);
  let clockMs = 720, ashen = 0, backedUp = false;
  for (let i = 0; i < 990; i++) {
    clockMs += 7.5;
    scenarios.ur_set_street_clock(Math.min(1799, clockMs) / 1000);
    scenarios.ur_step_emergencies(100, 0);
    if (scenarios.ur_active_emergencies() & 4 && clockMs > 800 && clockMs < 1200 && i % 20 === 0) {
      const inspected = readInspector(scenarios, solar, 12);
      if (Number(inspected['Power output']) < 10) ashen++;
    }
    if (i === 400) backedUp = readLava(scenarios).goals[1].met === 1;
    if (clockMs < 1800) continue;
    assert.equal(scenarioCommands.beginDay(), 1);
    let progress;
    do { progress = scenarioCommands.stepDay(); } while (progress === dayProgress.pending);
    assert.equal(progress, dayProgress.settled);
    clockMs -= 1800;
  }
  assert.equal(backedUp, divert, 'gas backs up the arrays before the eruption');
  assert.ok(ashen > 2, 'ash shuts the arrays down in daylight');
  const over = readLava(scenarios);
  assert.equal(over.phase, lavaPhase.over);
  assert.equal(over.goals.length, 1);
  assert.equal(over.goals[0].met, divert ? 1 : 2, over.goals[0].title);
  const bytes = encoder.encode(JSON.stringify(save(scenarios)));
  assert.equal(load(scenarios, bytes), 1, 'the scenario loads again');
  assert.equal(readLava(scenarios).goals[0].met, divert ? 1 : 2, 'a save keeps the result');
  const cooled = save(scenarios).game.city;
  if (divert) assert.ok(cooled.heights[inlet] > 0, 'lava reaches the inlet and leaves a basalt shelf');
  scenarios.ur_set_street_clock(0.9);
  scenarios.ur_step_emergencies(100, 0);
  assert.ok(Number(readInspector(scenarios, solar, 12)['Power output']) > 10, 'the arrays recover in daylight when the ash clears');
  assert.match(readInspector(scenarios, connectedHome, 12)['Power received'], /^[1-9]\d* \/ /, 'the grid delivers power to homes');
}
assert.equal(readLava(city), null, 'other cities have no lava goals');

assert.equal(scenarios.ur_start_scenario(3), 1);
assert.equal(scenarios.ur_game_paused(), 1);
assert.equal(scenarios.ur_undo_count(), 0);
const polluted = save(scenarios).game.city;
assert.ok(polluted.air_pollution[16 * 60 + 10] > 0, 'smog reaches homes');
assert.equal(polluted.plants[17 * 60 + 8], 3, 'the contaminated site has a well');
assert.ok(polluted.land_pollution[17 * 60 + 8] > 0, 'soil around the well is contaminated');
assert.match(readInspector(scenarios, 17 * 60 + 8, 10)['Water output'], /Groundwater contaminated/);
assert.ok(polluted.pollution[24 * 60 + 9] > 0, 'the fishing grounds are polluted');
for (const dock of [23 * 60 + 8, 23 * 60 + 9]) {
  assert.equal(polluted.plants[dock], 6);
  assert.equal(readInspector(scenarios, dock, 10)['Water pollution'], '100%');
}
assert.ok(polluted.fish.some(stock => stock > 0), 'healthy water provides fish that can recolonize the bay');
assert.equal(scenarios.ur_step(0, 0), 1);
assert.ok(save(scenarios).game.city.pollution[23 * 60 + 10] > 0, 'the connected outfall adds to bay pollution');
// After a month the city has had calls: their vehicles drive to them through the day.
let callFrames = 0;
for (let f = 0; f < 720; f++) {
  const count = scenarios.ur_scene_frame(f * 0.05, 0.05, f * 0.0025, 0, 0.016);
  const words = new Uint32Array(scenarios.memory.buffer, scenarios.ur_scene_ptr(), count * 8);
  for (let i = 7; i < words.length; i += 8) {
    if (words[i] - 1 >= 14000 && words[i] - 1 < 14100) { callFrames++; break; }
  }
}
assert.ok(callFrames > 0, 'emergency vehicles answer the month\'s calls');

assert.equal(scenarios.ur_start_region(7, 2, 4, 2, 32, 2, 2, 2, 2), 1);
assert.equal(snapshot(scenarios).info[0], -1, 'seeded sandbox creation still starts unclaimed');
// A water taxi across a lock waits at its gates while the chamber fills or
// drains, then passes through to the far reach, as the desktop's Ur.Lift steps it.
const lockCity = buildLockDemo(await instantiateUr(wasm));
const taxiX = () => new Float32Array(lockCity.memory.buffer, lockCity.ur_scene_poses() + (taxiSlot + 1) * 32, 1)[0];
let held = 0, longestHold = 0, holdAt = 0, passedAfterHold = false, previousX = NaN;
for (let f = 0; f < 1200; f++) {
  lockCity.ur_scene_frame(f * 0.05, 0.05, 1.0, 0, 0.05);
  const x = taxiX();
  // The lock parcel spans 224 to 232 m; the pose sits half a hull behind the taxi's middle.
  held = Math.abs(x - previousX) < 1e-4 && x > 210 && x < 232 ? held + 1 : 0;
  if (held > longestHold) { longestHold = held; holdAt = x; }
  if (longestHold >= 10 && x > 236) passedAfterHold = true;
  previousX = x;
}
assert.ok(longestHold >= 10, `the taxi held at the lock for ${longestHold} frames`);
assert.ok(passedAfterHold, `the taxi held at ${holdAt} m and then passed the lock`);

// A chained street: each click builds one segment from the last end, and undo takes them back one at a time.
const chained = await openCity();
assert.equal(chained.ur_step(1, 462), 1);
const roadsOf = core => {
  const parcels = new Int32Array(core.memory.buffer, core.ur_parcels(), lots * 3);
  let n = 0;
  for (let i = 0; i < lots; i++) if (parcels[i * 3 + 1] > 0) n++;
  return n;
};
const buildSegment = (core, plan) => {
  core.ur_clear_pins();
  for (const pin of [...plan.pins, plan.target]) assert.equal(core.ur_add_pin(pin, 0), 1);
  assert.equal(core.ur_plan(1, plan.pins[0], plan.target, plan.mode, 4, 6, 0, 0, 1), 1);
  return new Int32Array(core.memory.buffer, core.ur_plan_result(), 8).slice();
};
const chain = createChain();
assert.equal(chain.click(at(43, 7)).action, 'start');
const counts = [roadsOf(chained)];
for (const end of [at(47, 7), at(47, 8), at(44, 8)]) {
  const step = chain.click(end);
  assert.equal(step.action, 'build');
  const result = buildSegment(chained, step.plan);
  assert.equal(result[2], 1, `the segment to ${end} was built`);
  chain.built(end);
  counts.push(roadsOf(chained));
  assert.ok(counts.at(-1) > counts.at(-2), 'each segment adds street');
}
for (let k = 3; k > 0; k--) {
  assert.equal(chained.ur_undo(), 1);
  chain.undo();
  assert.equal(roadsOf(chained), counts[k - 1], 'undo takes back one segment');
}
assert.equal(chain.state, 'chaining', 'after undoing every segment the chain still holds its start');

console.log(`Save, reload and undo passed (${size} bytes).`);
