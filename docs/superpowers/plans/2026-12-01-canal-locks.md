# Canal Locks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Natively and in the wasm browser build, canals hold one stored water level and cut through rising ground, and a navigation lock building with gates, a filling chamber and signals passes boats one at a time between two levels.

**Architecture:** A new saved `canal_levels` array replaces the terrain-derived level. The dig and lock rules live in `Ur.Sim.canal_work`. Lock state steps in `Ur.Lift` beside drawbridge decks, and boats hold at lock windows like drawbridge windows. `Ur.Scene` draws a lock's gates and chamber water as posed bodies, the way it draws flood gates; `Ur.Landscape` draws chamber walls, signals and cut lining as static pieces.

**Tech Stack:** March (forge), Strata engine (native Vulkan renderer).

**Spec:** `docs/superpowers/specs/2026-12-01-canal-locks-design.md`

## Global Constraints

- Levels are voxels, multiples of 8, clamped 0..96. Natural level = `clamp(height − 2, 0, 96) / 8 * 8`. The harbour basin and sea or harbour sides are level 0.
- Canal depth stays `S.canal_depth()` (6). The maximum cut is ground height − level ≤ 26.
- A lock built new spans at most 8 voxels. A lock from an old save keeps any span.
- A lock parcel stores its **lower** level in `canal_levels`. `canal_level` of a sea lock stays 0.
- Cycle timing: gates 1.5 s, fill or drain 3 s per 8-voxel step, in game seconds (the `dt` `Ur.Lift.step` receives).
- Refusal text, verbatim:
  - "The land falls away here. Build a navigation lock to step the canal down."
  - "Too deep to cut. Step the canal up with a navigation lock."
  - "Canals at different levels meet only at a navigation lock."
- Lock state and boat positions are not saved.
- Never touch `~/.ur-save.json`. For native runs, use `UR_SAVE_PATH` pointing into scratch.
- Run suites as `forge test --release test/<name>_test.march`.

## Review Focus

1. **A stroke starting in open water or at the harbour** (allowed today via `skip_open_sea`) takes level 0 from the sea side, not the natural level of its first land parcel. Test this in Task 2.
2. **Removing a lock (tool 132)** leaves two canals at different levels side by side. Boats must stop routing across them, not slide through. Test this in Task 3.
3. **A lock with a footbridge, dock or crane next to it.** Boats in the chamber must not be drawn through the closed gates, and a dock on the lock parcel stays refused, as today. Test this in Task 3.
4. **Two boats arriving from the same side.** The second waits until the first has left the chamber, and the lock does not fill with a boat half inside. Test this in Task 4.
5. **Undo across a lock build.** Restoring the previous city must leave no stale lock state, so a lock missing from the city has no state. Test this in Task 4.

---

### Task 1: Stored canal levels

**Files:**
- Modify: `lib/ur/sim.march`: add `canal_levels : NativeIntArr` to `City` (next to `canals`, line 78); initialise it in both city constructors (lines 724, 791); rewrite `canal_level` (line 1349); add `natural_canal_level`, `migrate_canal_levels`.
- Modify: `lib/ur/save.march`: encode next to `canals` (line 996); decode with `optional_array(j, "canal_levels", 96)` (next to line 1225), falling back to migration; add it to the restored record (line 1501).
- Modify: `lib/ur/scene.march:1511` and `lib/ur/build.march:77`: count a level change as a canal change (`S.get(a.canal_levels, i) != S.get(b.canal_levels, i)`).
- Test: `test/canal_test.march`

**Interfaces:**
- Produces:
  - `S.natural_canal_level(c : City, lot : Int) : Int` (today's formula: harbour basin 0, else natural).
  - `S.canal_level(c : City, lot : Int) : Int` (stored value).
  - `S.migrate_canal_levels(c : City) : City`: for each canal parcel, stores today's computed level. A lock parcel gets the lower of its two approaches' levels (sea or harbour side 0; a canal side uses the natural level, computed before any lock is considered).

- [ ] **Step 1: Write failing tests.**
  - `stored_levels()`: dig a stroke on flat height-4 ground. Assert `S.get(canal.canal_levels, a) == S.canal_level(canal, a)`.
  - `legacy_levels()`: build a canal city, encode it with `Ur.Save`, delete the `canal_levels` key from the JSON, and decode. Assert every canal parcel's `canal_level` equals `S.natural_canal_level` of the original city, and that a sea lock's level is 0.
- [ ] **Step 2:** Run `forge test --release test/canal_test.march`. Expected: FAIL, because `canal_levels` is undefined.
- [ ] **Step 3: Implement the field, `canal_level`, migration and save.**
  - Until Task 2, digging writes `natural_canal_level` into the new parcel.
  - Removing canal works (`remove_canal_work`) clears the parcel's level to 0.
- [ ] **Step 4:** Run `test/canal_test.march`, `test/ship_bridges_test.march`, `test/sea_works_test.march` and `test/save_slots_test.march`. Expected: all PASS, with behaviour unchanged.
- [ ] **Step 5:** Commit: "Store each canal parcel's water level".

### Task 2: Dig canals that hold one level

**Files:**
- Modify: `lib/ur/sim.march`:
  - `canal_work` tool 127 branch (line 6985).
  - The price for 127 in `cost` (line 5570).
  - `canal_navigation` (line 1486): equal levels, or one side is a lock whose matching approach has that level.
- Test: `test/canal_test.march`

**Interfaces:**
- Consumes: `canal_level`, `natural_canal_level` (Task 1).
- Produces: `S.stroke_canal_level(c : City, lot : Int) : Result(Int, String)`.
  - Its inputs are the lot's canal (or harbour-basin, or sea) neighbours. Sea and harbour count as 0. A lock counts as the level of the approach the lot sits on: lower or upper, the latter via `S.canal_lock_upper` from Task 3. Until Task 3, treat a lock as its stored level.
  - If the neighbours disagree, it returns `Err` with the "different levels" text.
  - If there are none, the level is `natural_canal_level`.
  - Then it checks the ground: `Err` "falls away" if `natural_canal_level < level`, `Err` "too deep" if `height − level > 26`; otherwise `Ok(level)`.

- [ ] **Step 1: Write failing tests.**
  - `level_cut()`:
    - Heights 4, 12, 20 along a row (natural levels 0, 8, 16). A stroke from the height-4 end through the hill gives all three parcels level 0 and `canal_path` of length 3.
    - The quoted cost is higher than the same stroke on flat ground.
  - `falls_away()`: heights 20 then 4. The stroke from the high end is `valid == false`, with the "falls away" reason and `blocked` set to the low parcel.
  - `too_deep()`: heights 4 then 40. Refused with the "too deep" reason.
  - `levels_meet_at_lock()`: two canals at levels 0 and 8 dug apart. A stroke joining them is refused with the "different levels" reason.
  - `sea_start()` (Review Focus 1): a stroke starting in open water at height-12 ground gets level 0 only if the ground allows it. Otherwise it is refused "too deep".
- [ ] **Step 2: Update `navigation()`.** Under the new rule its stroke a→b (heights 4, 4, 10) holds level 0, so the lock is no longer needed there. Change it so b is lower than a:
  - heights a=20, lock=20, b=4;
  - dig a→lock, then the lock (Task 3), then dig b.

  Until Task 3 lands, mark only the lock half pending with a comment that names Task 3.
- [ ] **Step 3:** Run `test/canal_test.march`. Expected: the new tests FAIL.
- [ ] **Step 4: Implement `stroke_canal_level` and use it in the 127 branch.**
  - On `Err(reason)`, return the city with `message: reason`. `Ur.Build.apply` already marks the draft invalid and blocked on the first refused tile; confirm the blocked lot is the refused one.
  - Store `Ok(level)` in `canal_levels`.
  - Price: today's price × (1 + 2 × max(0, cut − 2) / 24), where cut = height − level.
- [ ] **Step 5:** Run `test/canal_test.march` and `test/ship_bridges_test.march`. Expected: PASS.
- [ ] **Step 6:** Commit: "Dig canals that hold one level through rising ground".

### Task 3: Build locks between levels

**Files:**
- Modify: `lib/ur/sim.march`:
  - `canal_work` tool 128 branch (line 7002).
  - `canal_level`'s sea-lock special case (now just the stored level).
  - `canal_navigation`.
  - New `canal_lock_upper`, `canal_lock_lower`, `canal_lock_sides`.
- Modify: `lib/ur/landscape.march` `canal_parts` (line 1507), the `kind == 2` branch: chamber walls from bed to `upper + 3` on both long sides, a signal post at each end (lamp material choice is the builder's), recesses for the gates.
- Test: `test/canal_test.march`

**Interfaces:**
- Produces:
  - `S.canal_lock_lower(c : City, lot : Int) : Int`, which is the stored level.
  - `S.canal_lock_upper(c : City, lot : Int) : Int`: the level of the higher approach. A canal side uses `canal_level`; sea or harbour is 0.
  - `S.canal_lock_sides(c : City, lot : Int) : (Int, Int)` gives `(low_side, high_side)` as directions 0..3.

- [ ] **Step 1: Write failing tests.**
  - `lock_on_land_down()`: canal at level 16 ending at parcel p; next parcel q has height 12 (natural 8), clear and in line. `S.act(c, q, 128)` makes q a lock with lower 8 and upper 16. A stroke started beside q's low side gets level 8, and `canal_path` from the upper canal to the lower one passes q.
  - `lock_on_land_up()`: canal at level 0; next parcel has height 12 (natural 8). The lock's lower is 0 and upper is 8.
  - `lock_needless()`: the next parcel has the same natural level. Refused.
  - `lock_on_canal()`: a straight canal parcel whose approaches differ by 8 becomes a lock. One whose approaches differ by 16 is refused.
  - `old_tall_lock()`: a decoded legacy save with a lock across 16 still routes boats through it.
  - `lock_removed()` (Review Focus 2): removing the lock (tool 132) on a lock parcel turns `canal_path` between the levels empty.
  - `lock_dock()` (Review Focus 3): a dock (tool 130) on a lock parcel is still refused.
  - Finish the `navigation()` half that Task 2 left pending.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3: Implement the 128 branch.**
  - Allowed on a canal parcel (works == 1, straight, approaches ≤ 8 apart), or on clear land (the same clearance test the 127 branch uses), in line with the end of exactly one canal.
  - On land, the far side's level is the canal's level ± 8, by the natural-level rule in the spec; store the lower level.
  - `canal_navigation`:
    - A lock joins a neighbour whose level equals the lock's lower or upper level, on that side.
    - Two non-lock parcels need equal levels.
    - Drop today's "any difference through a lock" rule, except where an old save's lock has a larger span: there, upper is whatever the higher approach is.
- [ ] **Step 4: Draw the chamber walls and signals.**
  - Build: `forge build --release`.
  - Run the game against a scratch save (`UR_SAVE_PATH=<scratch>/canal.json ./run.sh`), dig the down-hill sequence, and screenshot it with the `strata` tools (`launch`, `look_at`, `screenshot`).
  - Expected: stone walls line the chamber and the signal posts stand at each end.
- [ ] **Step 5:** Run `test/canal_test.march`, `test/ship_bridges_test.march` and `test/sea_works_test.march`. Expected: PASS.
- [ ] **Step 6:** Commit: "Build navigation locks between canal levels".

### Task 4: Locks hold boats and take turns

**Files:**
- Modify: `lib/ur/sim.march`:
  - `City` gains `lock_states : Map(Int, LockState)` (beside `lift_decks`, line 35), initialised `Map.empty()` in both constructors and in `save.march`'s restore (line 1494).
  - Define `type LockState` here.
- Modify: `lib/ur/lift.march`:
  - `windows_in_leg` adds a window for a lock parcel, with `portal = lot`.
  - `ShipWindow` gains `lock : Bool` and `rising : Bool` (the boat enters from the low side).
  - `make_vessel` keeps a route that has only lock windows.
  - `ship_advance` holds at locks.
  - `step` advances `lock_states`.
- Test: create `test/canal_lock_test.march`.

**Interfaces:**
- Produces:
  - `type LockState = { low_open : Float, high_open : Float, water : Float, stage : Int, serving : Int, last : Int, timer : Float }`.
    - `water` runs from 0 (low) to 1 (upper).
    - `stage`: 0 idle, 1 opening near gates, 2 boat entering, 3 closing, 4 filling or draining, 5 opening far gates, 6 boat leaving.
    - `serving` and `last` are 0 for the low side, 1 for the high side, −1 for none.
  - `S.lock_state(c : City, lot : Int) : LockState`. It defaults to idle with `low_open: 1.0`, `water: 0.0`, `last: 0`, as if a boat had just gone up.
  - `S.lock_signal(c : City, lot : Int, side : Int) : Bool`, true when green: that side's gates are fully open and `water` matches that side.
  - `Ur.Lift.lock_step(c : Ur.Sim.City, lot : Int, state : LockState, waiting : (Bool, Bool), inside : Bool, dt : Float) : LockState`.
  - `Ur.Lift.step` keeps its signature.

- [ ] **Step 1: Write failing tests** in `test/canal_lock_test.march`, using a fixture with a lock between two reaches and a water taxi pair across it.
  - `one_boat_cycle()`: step `Ur.Lift.step` at dt 0.1. The boat's progress stops at the window entry while the near gates open (<1.5 s), it enters, and the stage passes 3 → 4 → 5 → 6 → 0. The boat stays at the chamber centre until `water` reaches the far side. The total crossing time is ≥ 1.5 + 1.5 + 3 + 1.5 s.
  - `alternate()`: one boat waits on each side. The sides are served low, high, low; no frame has two boats with progress inside the lock window.
  - `same_side_queue()` (Review Focus 4): two boats on the low side. The second does not pass the entry until the first's exit, and `stage` never reaches 4 while a boat is between entry and the chamber centre.
  - `lock_only_route()`: a taxi route with a lock and no drawbridge gets a `Vessel` from `Ur.Lift.routes`.
  - `undo_clears()` (Review Focus 5): a lock state on a lot that is no longer a lock is dropped by the next `step`.
  - `sea_lock_cycles()`: a sea lock cycles between 0 and the canal level.
- [ ] **Step 2:** Run `forge test --release test/canal_lock_test.march`. Expected: FAIL.
- [ ] **Step 3: Implement `LockState`, `lock_step`, lock windows and the holds in `ship_advance`.**
  - A boat is held at `entry` unless `serving` is its side and its gates are open, then held at the window midpoint until stage 6.
  - `lock_step` fills and drains at `dt / (3.0 × span / 8)`.
  - Turn rule: serve the side not in `last` when both wait.
  - `inside` is computed in `step` from the positions after the move.
- [ ] **Step 4:** Run `test/canal_lock_test.march`, `test/ship_bridges_test.march` and `test/canal_test.march`. Expected: PASS.
- [ ] **Step 5:** Commit: "Hold boats at canal locks and take turns".

### Task 5: Draw the moving lock and boats in it

**Files:**
- Modify: `lib/ur/scene.march`:
  - Add `type LockBody = { lot : Int, slot : Int }`.
  - `fn canal_locks(c : Ur.Sim.City, previous : List(LockBody), refresh : Bool) : List(LockBody)`.
  - `pfn lock_slot(i : Int, part : Int) : Int do flood_gate_slot(2 * S.count() + i * 6 + part) end`. Parts 0–3 are gate leaves and part 4 is the chamber water. This needs no more than `S.count() / 3` locks.
  - On refresh, upload leaf meshes (in the style of `upload_flood_gate`) and a chamber water quad in `canal_material()`. Each frame, pose the leaves from `low_open` or `high_open` (swing 70°, hinged at the walls) and the water at `lower + water × (upper − lower)`.
  - In `canal_vessel` and the water bus drawing, the stepped path is used when the path crosses a lock as well as a movable leaf. A boat inside a lock window is drawn at the chamber water height.
- Modify: `lib/ur.march`:
  - `Play` gains `canal_locks : List(Ur.Scene.LockBody)`, set at the three `Play` constructions (lines 461, 1671, 2137) the way `flood_gates` is.
  - Call `Ur.Scene.canal_locks` beside `flood_gates` (line 1364).
- Modify: `lib/ur/landscape.march`: when a canal parcel's `canal_bank_height − canal_level > 2`, add stone lining on the channel's dry edges from bed to bank, in `canal_bank`'s cell walk.

**Interfaces:**
- Consumes: `S.lock_state`, `S.lock_signal`, `S.canal_lock_upper` and `S.canal_lock_lower` (Tasks 3–4).

- [ ] **Step 1: Build and look.** Run `forge build --release` and the game with a scratch save holding a hill cutting and a lock with a taxi across it. Use the `strata` tools to screenshot at stages 1, 4 and 6, and once from above the cutting.

  Expected:
  - the near gates swing open;
  - the chamber water sits between the two levels mid-fill;
  - the boat rides that water, with no boat drawn through a closed gate;
  - the signal is green only on the open, level side;
  - the cutting shows stone walls.
- [ ] **Step 2:** Run all canal suites plus `test/ur_test.march`. Expected: PASS.
- [ ] **Step 3:** Commit: "Draw canal lock gates, chamber water and cut walls".

### Task 6: Locks in the browser (wasm)

The browser build (Strata `browser/ur`, built against this Ur branch with `STRATA_WEB_ROOT`) compiles `Ur.Sim` and `Ur.Lift` to wasm already. The dig and lock rules, saves and `Ur.Landscape`'s static chamber walls, signals and cut lining arrive with the build. Three things don't:
- the browser builds `Ur.Lift.routes` but never calls `Ur.Lift.step`, so boats would not hold;
- `Ur.Scene.canal_locks` is not extracted;
- the lock bodies need the kept-body shim.

**Files (Strata worktree, new branch from `origin/main`):**
- Modify: `browser/ur/ur_browser.march`:
  - `Motion` gains `lift : LiftState = { decks : Map(Int, Float), vessels : Map(Int, Ur.Sim.VesselMotion), locks : Map(Int, Ur.Sim.LockState) }`, empty when a city loads and reset when `lifts` is rebuilt.
  - Each frame with a game step > 0, `frame` applies it to the loaded city and runs `Ur.Lift.step(c, m.lifts, Map.empty(), step)`, then keeps the result's three maps.
  - It draws water buses and canal boats from the stepped city, and calls `Scene.canal_locks`, keeping its `List(Ur.BrowserScene.LockBody)` in `Motion`.
- Modify: `browser/ur/extract-scene.mjs`:
  - Add `'canal_locks'` to the extracted names (it pulls in `lock_slot`, the meshes and the posing).
  - Add a `local` override for `lock_slot`. Extracted bodies are posed by slot, and every slot must be below `POSE_LIMIT` (17000) and outside the ranges `bridge.c` already uses:
    - rotors and ferries from 10600;
    - water buses from 13240;
    - incidents and sanitation 14000–14100;
    - kept poses 14200–15224;
    - cranes 15300–15859;
    - food from 15880;
    - fleet from 15940;
    - citizens from 16120.

    Raise `POSE_LIMIT` to 17600 and give locks 17000 + i × 6 + part (100 locks). Update the pose upload size in `app.mjs` (`poseCount`) and the slot list in the comment beside the overrides.
- Modify: `browser/ur/bridge.c`, only if the shim lacks a call `canal_locks` makes (check `body_drop`, `chunk_show`).
- Test:
  - `browser/ur/test-scene.mjs` (a city with a lock: after frames, the chamber water and four gate leaves are kept bodies, and the leaves' poses change across a cycle);
  - `browser/ur/test-session.mjs` (a taxi across a lock: its position holds at the lock and then passes, as natively).

- [ ] **Step 1: Write the failing browser tests** above. Build the city with the same `S.act` sequence as `canal_lock_test.march`'s fixture, through the browser's command ABI (`ur_plan`, as `test-build.mjs` does).
- [ ] **Step 2: Build and confirm the failure.** In the Ur worktree, run `STRATA_WEB_ROOT=<strata worktree> STRATA_UR_MARCH_HOME=~/code/march/.claude/worktrees/game-wasm-0b0a515 MARCH_WASM_CLANG=/opt/homebrew/opt/llvm/bin/clang ./scripts/browser-preview.sh --build-only`, then `node browser/ur/test-scene.mjs <core.wasm>`. Expected: FAIL.
- [ ] **Step 3: Implement the `Motion` lift state, the step, the extraction and the slot override.**
- [ ] **Step 4: Run the full browser check.** Run `./scripts/verify-browser.sh` (with the same env). Expected: every check passes, including `memory` (wasm heap) and `parity` (browser city equals native).
- [ ] **Step 5: Look at it.** Serve `dist/` (`python3 -m http.server 8765 --directory dist`), open it in Chrome, load the scratch save from Task 5, and screenshot a lock mid-fill with a waiting boat. Compare against the native screenshot from Task 5.
- [ ] **Step 6: Commit and pin.** Commit in Strata, then pin the Strata SHA in Ur's `scripts/strata-web-revision` and commit there too.
