// The flood and pollution scenarios played out, the attention list and redo, on the built game.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bindCommands, bindSaves, bindSnapshot, dayProgress, instantiateUr, readString } from './core.mjs';
import { readAttention, readGoals, readNews } from './report.mjs';

const wasm = readFileSync(process.argv[2] ?? '.march/browser-preview/build/core.wasm');
const at = (x, z) => z * 60 + x;
async function open(scenario) {
  const core = await instantiateUr(wasm);
  core.ur_step(-1, 0);
  assert.deepEqual(readAttention(core), [], 'an empty region needs nothing');
  assert.equal(readGoals(core), null);
  if (scenario) assert.equal(core.ur_start_scenario(scenario), 1);
  const commands = bindCommands(core), board = bindSnapshot(core);
  return {
    core, commands, stats: () => [...board.read().stats],
    city: () => JSON.parse(new TextDecoder().decode(bindSaves(core).save({ cx: 0, cz: 0, zoom: 44, yaw: 0 }))).game.city,
    build(tool, x, z, x2 = x, z2 = z, mode = 0) {
      core.ur_clear_pins();
      core.ur_plan(tool, at(x, z), at(x2, z2), mode, 4, 6, 0, 0, 1);
      const built = new Int32Array(core.memory.buffer, core.ur_plan_result(), 3)[2];
      assert.equal(built, 1, `tool ${tool} at ${x}, ${z}: ${readString(core, core.ur_plan_message())}`);
    },
    day() {
      assert.equal(commands.beginDay(), 1);
      let progress;
      do { progress = commands.stepDay(); } while (progress === dayProgress.pending);
      assert.equal(progress, dayProgress.settled);
    },
    // Until the scenario ends; the days it took.
    play() {
      for (let days = 1; days <= 40; days++) {
        this.day();
        if (readGoals(core).over) return days;
      }
      throw new Error('the scenario never ended');
    },
  };
}
const met = core => readGoals(core).goals.map(goal => goal.met);

{
  const { core, play, ...game } = await open(1);
  const report = readGoals(core);
  assert.deepEqual([report.scenario, report.over, report.days], [1, false, 10]);
  assert.deepEqual(met(core), [0, 0, 0]);
  const [worst] = readAttention(core);
  assert.equal(worst.level, 3);
  assert.match(worst.title, /flooded$/);
  game.build(26, 7, 19, 9, 19);
  assert.match(readGoals(core).goals[0].status, /^The solar array runs the pumps/);
  game.build(101, 8, 19, 10, 21, 1);
  const days = play.call(game);
  assert.ok(days <= 10, `the remedies bring everyone home in time (${days} days)`);
  assert.deepEqual(met(core), [1]);
  assert.ok(readNews(core).events.length > 0, 'the days leave events');
}
{
  const { core, play, ...game } = await open(1);
  assert.equal(play.call(game), 10, 'left alone, the flood lasts too long');
  assert.deepEqual(met(core), [2]);
  const saves = bindSaves(core);
  saves.load(saves.save({ cx: 0, cz: 0, zoom: 44, yaw: 0 }));
  assert.deepEqual(met(core), [2], 'a save keeps the result');
}
{
  const { core, play, ...game } = await open(3);
  assert.equal(readGoals(core).days, 25);
  assert.deepEqual(met(core), [0, 0, 0]);
  // A street beside the harbour for a well on clean ground and a recycling plant.
  game.build(1, 10, 22, 12, 22);
  game.build(9, 11, 21);
  game.build(18, 10, 22, 12, 22);
  game.build(111, 8, 21);
  game.build(16, 11, 23);
  game.day();
  const [water] = readGoals(core).goals;
  assert.match(water.status, /Pumps need power/, 'a well without power says so');
  assert.deepEqual(water.tools, [26]);
  game.build(26, 9, 21, 12, 22);
  game.build(26, 11, 22, 11, 23);
  for (let day = 0; day < 15 && readGoals(core).goals[2].tools[0] !== 7; day++) game.day();
  assert.match(readGoals(core).goals[2].status, /recycling plant runs/);
  game.build(7, 10, 23);
  play.call(game);
  assert.deepEqual(met(core), [1], 'all three remedies clean the bay');
}
{
  const { core, commands, ...game } = await open(3);
  const before = game.city();
  assert.equal(commands.redo(), 0, 'nothing to redo');
  game.build(1, 10, 22, 12, 22);
  const built = game.city();
  game.build(9, 11, 21);
  assert.equal(commands.undo(), 1);
  assert.equal(commands.undo(), 1);
  assert.deepEqual([core.ur_undo_count(), core.ur_redo_count()], [0, 2]);
  assert.deepEqual(game.city().roads, before.roads);
  assert.equal(commands.redo(), 1);
  assert.deepEqual(game.city().roads, built.roads, 'redo puts the street back');
  assert.equal(game.city().cash, built.cash);
  assert.deepEqual([core.ur_undo_count(), core.ur_redo_count()], [1, 1]);
  game.build(1, 12, 22, 13, 22);
  assert.equal(core.ur_redo_count(), 0, 'a new edit drops what was undone');
  assert.equal(commands.undo(), 1);
  game.day();
  assert.equal(core.ur_redo_count(), 0, 'and so does the end of the day');
  for (let i = 0; i < 18; i++) game.build(...(i % 2 ? [3, 20, 18] : [2, 20, 18]));
  while (commands.undo());
  assert.equal(core.ur_redo_count(), 16);
  while (commands.redo());
  assert.deepEqual([core.ur_undo_count(), core.ur_redo_count()], [16, 0]);
}
console.log('Scenario goals, attention and redo checks passed');
