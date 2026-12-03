# Road and Canal Tools Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Click-to-chain road and canal building with a labelled mode bar, a see-through ghost of the
real result, and canals that cut and fill to hold their level. Web first.

**Architecture:**
- **Game rules (Ur, `lib/ur/`):** canal fill, the snapped-straight and freeform-tangent segment routes,
  and canals routed like roads.
- **Ghost source (Strata `browser/ur`):** the bridge keeps the last preview's finished city and renders
  its changed parcels on request into the scene buffers.
- **Page:** a pure chain state machine (`road-chain.mjs`) drives `ur_plan`. `app.mjs` adds the mode bar,
  cursor label and ghost drawing.

**Tech Stack:** March (Ur, Strata browser March), C (wasm bridge), JavaScript (ES modules, node tests),
WGSL (WebGPU renderer).

**Spec:** `docs/superpowers/specs/2026-12-02-road-canal-tools-design.md`

**Repos and running things:**
- **Ur:** this worktree. Native tests run from it with
  `/private/tmp/claude-502/-Users-80197052-code-ur--claude-worktrees-water-road-building-browser-f44221/de65030f-b4ea-4d67-a971-1867c3756b1e/scratchpad/urtest.sh test/X_test.march`.
  It prints `<test> exit 0 <last line>`. Full logs go in `scratchpad/testlogs/`.
- **Strata:** `/Users/80197052/code/strata/.claude/worktrees/ur-main-ed6`. Branch
  `claude/ur-road-tools` from `origin/main` (`a50dc92`).
- **Web build and verification,** from the Ur worktree:
  `STRATA_WEB_ROOT=<strata wt> STRATA_UR_MARCH_HOME=/Users/80197052/code/march/.claude/worktrees/march-1377 MARCH_WASM_CLANG=/opt/homebrew/opt/llvm/bin/clang ./scripts/verify-browser.sh`.
  It passes when every step prints `passed` and the script exits 0. One web test runs on its own with
  `node <strata>/browser/ur/test-build.mjs .march/browser-verification/wasm/core.wasm`, after a verify
  run has built the wasm.

## Global Constraints

- Roads and canals stay whole 8 m parcels on the 60 × 44 grid. Curves stay stepped.
- Each chain click builds one committed `Construct` command, so undo works per segment.
- The ghost must match what gets built: same tiles, cost and shape (spec anti-goal).
- Canal fill: raise the ground to `level + 2`, at most **16 voxels**, charged **one Raise land step
  (`S.cost(c, i, 6)`, 180) per 8 voxels**. It's refused on parcels with buildings, roads or works, and
  on water.
- Red-segment message: **"End the canal at the last blue parcel and add a lock there."**
- Blue segments draw the 3D ghost. Red segments draw footprint outlines with the blocked parcel filled.
- The mode bar (Straight, Curve, Freeform, Upgrade, Advanced ▾) is for street tools (`Ur.Build.street`)
  and Dig canal (127). Upgrade is roads only. Crossing tools keep their two-pin flow and get the ghost.
- First-use hints are stored in `localStorage` under `ur.toolHints`.
- No attribution lines in commits or PRs.

## Review Focus

1. A chain start or end on an existing road or canal should join it (junction or canal join), not
   refuse. This is tested in Task 2 (route) and Task 4 (ABI).
2. Undo in the middle of a chain should remove one segment and continue from the previous end. Tested in
   Task 5.
3. A segment over water or a cliff should show red outlines with the reason, and a click on it should
   build nothing. Tested in Tasks 4 and 5.
4. Canal fill at the limit: 16 voxels is allowed, 17 is refused with the lock message. A low parcel next
   to a building is refused. Tested in Task 1.
5. Sweeping the mouse quickly across many parcels: the ghost should be re-read only when the target
   parcel changes, and frames should stay under about 34 ms. Tested in Task 5 (counted calls) and Task 7
   (frame run).

---

### Task 1: Canal fill holds a canal's level over low ground (Ur)

**Files:**
- Modify: `lib/ur/sim.march`: `canal_ground_level` (around line 1452), `canal_dig_price` (around 1470),
  and the `tool == 127` branch of canal works (around 7190).
- Test: `test/canal_fill_test.march`.

**Interfaces:**
- Produces:
  - `fn canal_fill_limit() : Int`, which is 16.
  - `fn canal_fill(c : City, lot : Int, level : Int) : Int`, the voxels to raise: `max(0, level + 2 - height)`.
- `canal_ground_level` returns `Ok(level)` when the fill is at most 16 and the parcel has no buildings,
  roads, plants or works. Otherwise it returns
  `Err("End the canal at the last blue parcel and add a lock there.")`. The existing deep-cut error
  stays.
- Digging sets `heights[lot]` to `level + 2` when the fill is above 0, and charges
  `canal_dig_price + (fill + 7) / 8 * cost(c, lot, 6)`.

- [ ] **Step 1: Write `test/canal_fill_test.march`**
  - Build a city with `S.new()` plus cash, and a flat strip at height 20 (natural level 16) beside a
    parcel at height 12 (natural level 8).
  - Dig a canal along the strip and into the low parcel with
    `Ur.Build.preview(c, 127, start, end)`. Assert:
    - the preview is valid;
    - the low parcel's `canal_levels` value is 16 and its `heights` value is 18;
    - the preview cost equals the plain dig prices plus one Raise land step (180).
  - With the low parcel at height 1 (a 17-voxel fill), assert the preview is invalid, `blocked` is that
    parcel, and `reason` is the lock message.
  - With height 2 (exactly 16), assert it's valid.
  - With a building on the low parcel, assert it's invalid.
  - Print "Canal fill checks passed".
- [ ] **Step 2: Run it and see it fail.** `urtest.sh test/canal_fill_test.march` should give
  `exit 1`, with the first assertion failing on today's "The land falls away here" error.
- [ ] **Step 3: Implement** `canal_fill_limit`, `canal_fill`, the relaxed `canal_ground_level`, and the
  height and price change in the 127 branch and `canal_dig_price`.
- [ ] **Step 4: Run it and see it pass.** Run `test/canal_fill_test.march`, `test/canal_test.march`,
  `test/canal_lock_test.march` and `test/canal_bank_test.march`. All should give `exit 0`.
- [ ] **Step 5: Commit**, with message "Fill low ground so a dug canal holds its level".

### Task 2: Segment routes: snapped straight, freeform tangent, canals routed like roads (Ur)

**Files:**
- Modify: `lib/ur/build.march`: the mode helpers (lines 10–34), `planned` (around 425), `guided`, and
  `shaped_preview`.
- Test: `test/segment_route_test.march`.

**Interfaces:**
- Produces:
  - `fn snapped_mode() : Int`, which is 9. The target snaps to the nearest of 8 directions from the
    start.
  - `fn snap_straight(from : Int, to : Int) : Int`, the lot on the nearest straight or 45° line from
    `from` toward `to`, at `to`'s greater axis distance, clamped to the map.
  - `fn freeform_handle(before : Int, a : Int, b : Int) : Int`, a bend point. It's `a` pushed along the
    direction `before → a` by half the `a → b` distance, so the segment leaves `a` on the previous
    segment's heading. With `before` invalid, it returns the midpoint of `a` and `b`, which gives a
    straight segment.
- `planned` handles mode 9:
  - an axis snap routes as mode 5 (`line`);
  - a diagonal snap routes as mode 6 (`Shape.diagonal`) to the snapped target.
- Mode 8, when the page sends 3 pins `[before, a, b]`, routes `Shape.curve(a, freeform_handle(before, a, b), b)`
  and drops `before` from the tiles.
- `guided(127, mode)` is true for modes 5–9. `planned` routes tool 127 the same way, through the canal
  `apply` path (not `road_preview`). For canals, `Preview.rise` holds the largest cut or fill in voxels.

- [ ] **Step 1: Write `test/segment_route_test.march`**, with these assertions:
  - `snap_straight(S.index(10,10), S.index(17,12)) == S.index(17,10)`;
  - `snap_straight(S.index(10,10), S.index(15,14)) == S.index(15,15)`;
  - `snap_straight` never leaves the map at the edges;
  - `freeform_handle(S.index(8,10), S.index(10,10), S.index(14,14))` lies east of `(10,10)` on row 10;
  - a mode 9 street draft from `(10,10)` toward `(15,14)` gives the same tiles as a mode 6 draft to
    `(15,15)`;
  - a canal draft (tool 127, mode 9) across the starter map's flat land is valid and holds one
    `canal_levels` value along its tiles;
  - a mode 9 street draft that starts on an existing road joins it, rather than being refused
    (Review Focus 1).
- [ ] **Step 2: Run it and see it fail.** `exit 1`, with `snapped_mode` unknown.
- [ ] **Step 3: Implement** `snapped_mode`, `snap_straight`, `freeform_handle`, the mode 9 and 3-pin
  freeform branches, canals in `guided` and `planned`, and `rise` for canals.
- [ ] **Step 4: Run it and see it pass.** Run `test/segment_route_test.march`,
  `test/road_planning_test.march` and `test/canal_fill_test.march`. All should give `exit 0`.
- [ ] **Step 5: Commit**, with message "Route snapped-straight and freeform segments, and canals like
  roads".

### Task 3: Bridge: report rise and size, keep the preview city, render ghost parcels (Strata)

**Files:**
- Modify:
  - `browser/ur/bridge.c`: `ur_plan_report`, `plan_result`, a new export and command;
  - `browser/ur/browser_build.march`: `plan()` stores the draft and reports rise and tiles;
  - `browser/ur/ur_browser.march`: dispatch the new command.
- Test: `browser/ur/test-build.mjs`.

**Interfaces:**
- Produces:
  - `plan_result` grows to 8 int32s:
    `[valid, changed, committed, cost, blocked, upkeep, rise, tileCount]`.
    `ur_plan_report` gains `rise` and `tiles` after `upkeep`.
  - `void ur_plan_draft(void *city)` is called by `plan()` for every preview with
    `commit == 0 && draft.valid && draft.changed`. It stores the draft city, and stores null otherwise.
  - `EXPORT(ur_plan_ghost) uint32_t ur_plan_ghost(int lot)`. With a stored draft and a valid lot, it
    renders that one parcel of the draft city into the scene buffers (as `ur_scene_batch` does, with
    `remaining` 1) and returns the scene quad count. Otherwise it returns 0. The caller reads
    `ur_scene_ptr`, `ur_scene_water_ptr` and `ur_scene_water_count` straight after.
  - The new command is `GHOST_COMMAND = 27`. It's handled in `ur_browser.march` by calling `Scene.batch`
    on the stored draft city.

- [ ] **Step 1: Add assertions to `test-build.mjs`**
  - After a street preview (`commit` 0) over clear land:
    - `plan_result[6] >= 0`;
    - `plan_result[7]` equals the number of set `ur_plan_tiles`;
    - `ur_plan_ghost(firstTile) > 0`.
  - After a canal preview (tool 127, mode 9): `ur_plan_ghost` returns above 0 and
    `ur_scene_water_count() > 0` for a canal tile.
  - After an invalid preview (into the sea): `ur_plan_ghost(anyTile) === 0` (Review Focus 3).
  - A committed plan leaves no stored draft: `ur_plan_ghost` returns 0.
- [ ] **Step 2: Run the verification and see `build failed`** on the new assertions.
- [ ] **Step 3: Implement** the report fields, `ur_plan_draft`, `ur_plan_ghost` and `GHOST_COMMAND`. Bump
  the readers of `plan_result` in `app.mjs` from 6 to 8 entries.
- [ ] **Step 4: Run the verification.** Expect every step `passed`.
- [ ] **Step 5: Commit** on `claude/ur-road-tools`, with message "Report plan rise and size, and render
  ghost parcels from the preview city".

### Task 4: Chain state machine (Strata)

**Files:**
- Create: `browser/ur/road-chain.mjs`, `browser/ur/test-road-chain.mjs`.
- Modify: Ur `scripts/verify-browser.sh`: add `road-chain` to the `for check in …` list. The test ignores
  its wasm argument.

**Interfaces:**
- Produces: `createChain({ touch = false } = {})` returns an object with:
  - `state`: `'idle' | 'chaining'`;
  - `mode`: `'straight' | 'curve' | 'freeform'`, set with `setMode(mode)`;
  - `hover(lot, { shift })`: returns the pending plan, `{ mode: 5–9, pins: number[], target }`, or
    `null`. Mode is 9 for straight, 6 with Shift, 7 for curve, and 8 for freeform with `pins` set to
    `[before, a]`;
  - `click(lot, { shift })`: returns `{ action: 'start' | 'bend' | 'build' | 'end', plan }`;
  - `built(endLot)`: records a built segment end, so the chain continues from it and `before` is the
    previous end;
  - `undo()`: pops one segment, then continues from the previous end, or goes `idle` when none is left;
  - `cancel()`: goes `idle`.
- Rules:
  - The first click is `start`.
  - In curve mode, the second click is `bend` and the third is `build`.
  - In the other modes, each later click is `build`.
  - A click on the current end is `end`.
  - With `touch`, the first click on a new target sets it and returns `{ action: 'preview' }`. A second
    click on the same target is `build`.

- [ ] **Step 1: Write `test-road-chain.mjs`**, using `node:assert`:
  - start → build → build gives two `build` actions, with pins continuing from each `built` end;
  - curve takes start, then bend, then build;
  - freeform hover after one built segment sends mode 8 with pins `[previousEnd's before, end]`;
  - `undo` mid-chain continues from the previous end (Review Focus 2), and `undo` with one segment goes
    `idle`;
  - Shift gives mode 6;
  - a click on the current end gives `end`;
  - touch takes two taps to build;
  - `cancel` goes `idle`.
- [ ] **Step 2:** `node browser/ur/test-road-chain.mjs` fails, because the module is missing.
- [ ] **Step 3: Implement** `road-chain.mjs`.
- [ ] **Step 4:** the test passes.
- [ ] **Step 5: Commit** in both repos, with message "Add the road and canal chain state machine".

### Task 5: Page: mode bar, chaining, cursor label, hints (Strata)

**Files:**
- Modify:
  - `browser/ur/app.mjs`: the plan flow around `streetModes` (line 76), `instructions()` (983),
    pointer handlers (1444–1500), `contextmenu` (1371), and Escape and `Z` handling (1743–1810);
  - `browser/ur/index.html`: `#plan-controls` gets `#plan-modes` and `#plan-advanced`, and a new
    `#cursor-label`;
  - `browser/ur/desktop-ui.css`.
- Test: an extension of `browser/ur/test-session.mjs`, through `commands.plan`, plus a scripted browser
  check (Step 4).

**Interfaces:**
- Consumes: `createChain` (Task 4), `ur_plan` modes 5–9 and pins (Task 2), `plan_result` rise and
  tileCount (Task 3).
- Produces: `showGhost(plan)`, a function in `app.mjs` that Task 6 fills in. Here it's a stub that keeps
  today's tint for non-chain tools.
- Behaviour:
  - Street tools and tool 127 use the chain.
  - Mode buttons have the labels "Straight", "Curve", "Freeform" and "Upgrade", with tooltips naming
    their keys (1–4). "Advanced ▾" lists Block, Grid and Replace corridor. Waypoints is removed.
  - Upgrade (roads only, hidden for canals) sends today's Replace corridor plan (mode 4): first click on
    a street, then click or drag farther along to extend. Each release builds.
  - Crossing tools (overpass, underpass, tunnel, bridges) keep their pins and Build. `showGhost` still
    draws their plan.
  - Right-click and Esc call `cancel`. `Z` during a chain undoes one segment and calls `chain.undo()`.
  - The cursor label reads `"<length> m · $<cost> · slope <rise>"` for roads, or
    `"… · earthworks <rise/4> m"` for canals. When the segment is red, it reads the reason instead.
    Length is `tileCount * 8`.
  - `ur_plan` is called again only when the hovered target lot changes (Review Focus 5).

- [ ] **Step 1: Add to `test-session.mjs`:** three chained segments built through `commands.plan` with
  the chain's plans. Three undos then remove them one by one, with the city's road tiles counted after
  each.
- [ ] **Step 2: Run the verification and see `session failed`.**
- [ ] **Step 3: Implement** the mode bar, chain wiring, label, hints (`localStorage['ur.toolHints']`),
  Advanced menu and touch flow.
- [ ] **Step 4: Run the verification, which passes. Then run a scripted browser on a local build.**
  Adapt the scratchpad `playthroughs/canal-ui.cjs` (a canal save, a parcel finder over `#parcel`) to:
  - chain three road segments by clicking;
  - check three road builds in the treasury and `#status`;
  - press `Z` and see one segment removed;
  - check the cursor label text;
  - move the mouse across 40 parcels and count `ur_plan` calls through a wrapper. Expect no more than
    one per distinct parcel.
- [ ] **Step 5: Commit**, with message "Chain road and canal segments with a mode bar and cursor label".

### Task 6: Ghost drawing (Strata renderer)

**Files:**
- Modify:
  - `browser/ur/desktop-render.mjs`: a ghost batch, drawn after the scene;
  - `browser/ur/desktop.wgsl`: a ghost pipeline, alpha 0.45 with tint;
  - `browser/ur/webgl-render.mjs`: outline fallback;
  - `browser/ur/app.mjs`: `showGhost`.
- Test: a scripted browser screenshot check, plus `test-memory.mjs` stays green.

**Interfaces:**
- Consumes: `ur_plan_ghost`, `ur_scene_ptr`, `ur_scene_water_ptr` and `ur_scene_water_count`
  (Task 3), `showGhost` (Task 5).
- Produces:
  - `render.desktop.ghost({ quads: Uint32Array, water: Uint32Array, tint: [r, g, b] } | null)`. The tint
    is blue `[0.35, 0.6, 1]` when valid and red `[1, 0.3, 0.25]` when not.
  - On WebGL, `ghost` draws footprint outlines from the plan tiles.
- `showGhost`:
  - for a valid plan, it loops the plan tiles, calls `ur_plan_ghost(lot)`, copies the quads (and water)
    after each call, and passes the concatenation;
  - for an invalid plan, it passes `null` and draws red outlines through the marks texture, with the
    blocked parcel filled;
  - street and canal tools stop using the ground tint.

- [ ] **Step 1: Write a scripted-browser check** (in the scratchpad, as in Task 5):
  - hover a two-parcel road segment and screenshot;
  - hover a segment into the sea and screenshot;
  - assert, by reading pixels with `page.screenshot` into a canvas, that the hovered parcels' pixels
    differ from the same view with no tool selected;
  - check that the invalid view has red-dominant pixels at the blocked parcel.
- [ ] **Step 2:** run it against the Task 5 build. It fails (no ghost).
- [ ] **Step 3: Implement** the ghost pipeline, the WebGL fallback and `showGhost`.
- [ ] **Step 4: Run it, which passes. Then run the full verification,** which passes, `memory` included.
  Also run the scratchpad `midnight-webkit.cjs` and `fps.cjs` with a road tool hovering. Expect max
  frames no worse than the latest release's run in the same session.
- [ ] **Step 5: Commit**, with message "Draw the planned road or canal as a see-through ghost".

### Task 7: Pin, verify end to end, PRs

**Files:**
- Modify: Ur `scripts/strata-web-revision` (set to the Strata branch head).

- [ ] **Step 1:** set the pin, then run the full verification and the native suites: canal, canal_lock,
  canal_bank, canal_fill, segment_route, road_planning, ur_test, public_construction and review_fixes.
  All pass.
- [ ] **Step 2:** run the scripted-browser playthroughs (menus, canal-ui, the Task 5 and 6 checks)
  against a local build. All pass, with no page errors.
- [ ] **Step 3:** commit both repos. Open the Strata PR, then the Ur PR, which notes that the Strata PR
  merges first. Don't merge or deploy unless asked.
