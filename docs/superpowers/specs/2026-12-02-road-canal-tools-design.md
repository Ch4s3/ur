# Road and canal building tools, in the style of Cities: Skylines

## Why

The player can't work out how to use the road tool's modes (Waypoints, Curve, and the others) from the
web UI. The preview tints the ground under the planned route rather than showing the road or canal that
will be built, so it's hard to trust what a click will do. They want road and canal building to feel like
Cities: Skylines, as far as voxels on a parcel grid allow: you see the real thing before you place it,
and you lay a route by clicking turn after turn.

They also want canals to grade the land themselves where they can, instead of refusing wherever the ground
falls away.

## Goals

- One way to build roads and canals that needs no explanation: click to start, and every further click
  builds a segment and carries on from its end.
- A few labelled modes (Straight, Curve, Freeform, Upgrade) that are always visible and explained.
- A preview that shows the road or canal itself, as a see-through ghost, with length, cost and slope at
  the cursor.
- Canals hold their level across uneven ground by cutting and filling, and say where a lock is needed.

## Non-goals

- Free-angle geometry. Roads and canals still fill whole 8 m parcels on the 60 × 44 grid, so curves stay
  stepped, as they are today.
- New road types, road physics or traffic changes.
- Automatic locks. The player places locks (see "Canal grading").
- Native first. The web build comes first; native follows (see "Scope").

## Anti-goals

The work fails, even if it technically works, if:

- the ghost and what gets built differ, in tiles, cost or shape;
- a click builds something the player didn't see in the ghost first;
- the new controls hide or lose what Block, Grid or Replace corridor do today;
- placing a route makes a frame visibly hitch on web. The preview runs on every mouse move.

## Approaches considered

- **A. Cities: Skylines style (chosen).** One click-to-chain interaction, a small mode bar, and the less
  common tools behind "Advanced". There is less to learn and the way to build is obvious. The cost is that
  Block, Grid and Replace corridor move one click deeper.
- **B. Keep all nine modes and make them findable.** Labelled, illustrated mode buttons, tips and a
  first-use walkthrough. Nothing moves, but there's still a lot to learn. The player chose A.

Canal grading:

- **A. Hold the level, cut and fill (chosen).** A segment keeps one water level. It cuts through higher
  ground and builds embankments over lower ground, charging for the earth moved. Where the ground is too
  far off, the ghost turns red there and asks for a lock.
- **B. The same, plus automatic locks.** Fewer clicks, but the game would choose where locks go and what
  they cost. The player chose A.

## What exists today

- **Web road tools** (Strata `browser/ur/app.mjs`). Roads have nine modes (`streetModes`): Quick bend
  (the default drag), Waypoints, Block, Grid, Replace corridor, Straight, Diagonal, Curve and Freeform.
  They're picked from a mode panel the player doesn't find or understand. Waypoints and Curve plan pins
  and build only at Build/Enter. Straight builds and continues from the end on Enter. Canals (tool 127)
  are a single dragged stroke (`mode_for` gives kind 1).
- **Plan ABI.** The page sends `ur_plan(tool, start, target, mode, spacing, rise, spot, flags, commit)`
  plus pins (`ur_add_pin`, `ur_clear_pins`). Ur's `Ur.Build.preview` / `road_preview` (Ur
  `lib/ur/build.march`, via Strata `browser_build.march` `draft_build`) returns a `Preview`: tiles,
  validity, cost, the blocked parcel, and `city`, which is the finished city the plan would produce.
- **Preview drawing.** The page tints the plan's tiles through the parcel marks texture (valid, invalid,
  blocked), shows a cost line in `#plan-message`, and draws a side profile (`#plan-profile`).
- **Canal levels** (Ur `lib/ur/sim.march`):
  - `stroke_canal_level` gives a dug parcel the level of its canal neighbours, or with none, sea level
    beside the sea or else its natural level, `(height - 2) / 8 * 8`.
  - `canal_ground_level` refuses where the natural level is below that level ("The land falls away here.
    Build a navigation lock…") and where the cut would be more than 26 voxels deep.
  - Cuts are priced by `canal_dig_price` and lined by `Ur.Landscape.canal_lining`.
  - Banks stand `canal_bank_rise` (4) above the water along a reach.

## The design

### Building: click to chain

This applies to every street tool (`Ur.Build.street`) and to Dig canal.

1. With the tool chosen, a ghost follows the cursor over the parcel under it.
2. The first click sets the start. A start on an existing road or canal joins it.
3. Moving the mouse shows the ghost of the next segment, from the last point to the cursor, in the current
   mode.
4. Each further click **builds that segment at once**. It's one committed command, so it's charged and
   can be undone on its own. The next segment then starts from its end.
5. Right-click or Esc ends the chain without building the pending segment. Clicking the last point again
   also ends it.
6. Undo (Z) takes back the last built segment. During a chain, the chain then carries on from the end of
   the segment before.
7. A segment the ghost shows as invalid can't be built. The click does nothing except flash the reason.

Junctions, bridges, tunnels and crossings come from the existing preview logic, unchanged. The chain only
decides where each segment starts and ends.

### The mode bar

A compact row of labelled icon buttons next to the selected road or canal tool. It's visible whenever a
street or canal tool is chosen, with a tooltip on hover, and shortcut keys shown in the tooltip.

| Mode | How a segment is placed | Today's equivalent |
|---|---|---|
| **Straight** (default) | From the last point to the cursor, snapped to the grid's straight and diagonal lines. Shift allows any angle. | Straight / Diagonal |
| **Curve** | Click a bend point, then the end. The segment sweeps through the bend. | Curve (pin, handle, end) |
| **Freeform** | Click the end. The segment curves on from the previous segment's direction. The first segment of a chain is straight. | Quick bend / Freeform |
| **Upgrade** | Click or drag along an existing road to change it to the selected type, or a canal to the selected canal work. | Replace corridor, partly |
| **Advanced ▾** | Block, Grid and Replace corridor, unchanged | same |

- The first time each mode is chosen, a one-line hint says how it places a segment. It's remembered per
  browser in local storage.
- Waypoints mode goes away: chaining replaces it.
- Canals get Straight, Curve and Freeform. Upgrade, for canals, means canal works such as a lock or a
  barrier on an existing canal.

### The ghost preview

- For the pending segment, draw the parcels of the plan's finished city (`Preview.city`) that the segment
  changes, using the normal scene meshes, as a see-through overlay. That covers asphalt and markings,
  junction shapes, bridges and tunnels, canal water and banks, cuttings and embankments.
- Tint the overlay blue when the segment can be built and red when it can't, with the blocking parcel
  outlined, as the marks texture does now.
- A cursor label shows:
  - the segment's length (metres);
  - its cost (including earthworks);
  - its steepest slope (for roads; for canals, the deepest cut or highest fill);
  - the reason, when the segment is red.
- The ground tint goes away for roads and canals. The other tools keep it.
- Performance: the ghost covers only the pending segment's parcels and updates when the target parcel
  changes, not on every pixel of mouse movement. A web frame with the ghost should stay under the current
  long-frame threshold (about 34 ms on this machine).

### Canal grading: hold the level, cut and fill

- A canal segment holds one water level: the level its start would get from `stroke_canal_level`.
- **Cut:** where the ground is higher, the canal cuts through. This is today's behaviour, up to 26 voxels
  below the ground, lined, priced by depth.
- **Fill:** where the natural level is below the segment's level, the parcel's ground is raised to the
  lowest height that holds it, `level + 2`, so `natural_canal_level` equals the level. It's charged one
  Raise land step per 8 voxels raised. The fill is limited to 16 voxels (two canal levels).
  - Fill counts as part of digging that parcel: undo removes it with the canal.
  - Removing a canal later leaves the raised ground (it is now terrain).
- Where a parcel needs more than the cut or fill limit, the segment is invalid at that parcel. The ghost
  is red there with "Too far below the canal: place a lock here", or above it, as today.
- Fill doesn't apply to a parcel holding buildings, roads or other works, which is refused as today, or
  to water parcels.
- The ghost shows embankments as raised ground, with the existing earth banks and retaining walls.

### Locks within a chain

- Where a canal segment would need more than the cut or fill limit, it's red from that parcel on, and the
  label says "End the canal at the last blue parcel and add a lock there". The ghost marks that parcel.
- The player places the lock with the existing Build navigation lock tool, at the canal's end, under
  today's lock rules (one 8-voxel step). Choosing Dig canal again and clicking the lock starts a new chain
  from it at its other level. Its fill then covers whatever the lock's one step didn't.

### Red segments

A refused segment produces no finished city: `apply` returns the original city at the first refused
parcel. So a red segment's ghost is drawn as footprint outlines over its parcels, red, with the blocking
parcel filled, rather than as 3D meshes. The label gives the reason. Blue segments get the full 3D ghost.

### Touch screens

There's no hover on touch. A tap places or moves the pending end and shows the ghost. Tapping the same end
again, or the Build button, builds the segment and carries the chain on. Cancel ends the chain. So nothing
is ever built from a tap whose ghost the player hasn't seen.

### Which tools chain

- Street tools (`Ur.Build.street`: local street, avenue, pedestrian street, walking path) and Dig canal
  get the chain and the mode bar.
- Overpass, underpass, tunnel and the bridges keep their two-pin flow and get the 3D ghost, but no mode
  bar.
- Canal works (lock, barriers, gates, docks, quays, footbridge, remove) stay separate tools. Upgrade
  applies to roads only.

### Scope

- Web first. The Ur game logic is shared, and the controls and ghost live in Strata `browser/ur`. Native
  gets the same controls in a follow-up, on the same `Ur.Build` previews.
- Canal fill is shared game logic, so it applies to native's dragged canal stroke as soon as it lands,
  with native's old tinted preview, until native gets the new controls.
- Saves are unchanged, except that filled ground is ordinary terrain height.

## Decided by the player

- Cities: Skylines style: click to chain, a small mode bar, the rest under Advanced.
- The preview is a ghost of the real road or canal, not a ground tint.
- Canals cut and fill to hold their level. No automatic locks.

## My calls (please check)

- Each click builds its segment immediately and is undone segment by segment.
- Straight snaps to the straight and diagonal lines; Shift allows any angle.
- Waypoints mode is removed. Block, Grid and Replace corridor move under Advanced.
- Fill is limited to 16 voxels and charged at Raise land's rate. Removing a canal leaves the fill.
- Web first, native after. Canal fill reaches native at once.
- A canal that needs a lock stops at the last blue parcel. You add the lock with the lock tool, then
  chain on from it.
- Red segments show as footprint outlines with the blocking parcel filled, not as a 3D ghost.
- On touch, a tap shows the ghost and a second tap (or Build) builds it.
- Bridges, tunnels and overpasses keep their two-pin flow, with the 3D ghost. Canal works stay separate
  tools, and Upgrade is for roads only.

## Left to the builder

- How the ghost is drawn: a second scene buffer for the plan's changed parcels, the existing scene batch
  path with a ghost flag, or another route, as long as it matches what gets built.
- The look and placement of the mode bar and cursor label within the existing UI style.
- Icons and shortcut keys.
- How Curve's bend point and Freeform's tangent are rasterised onto parcels, reusing `Ur.Build`'s curve
  and bend code where it fits.
- How tests are split between Ur (`test/`) and the Strata web tests.
