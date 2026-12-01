# Canal locks and level canals

## Intent

Today a canal's water level follows the ground under each parcel, so a canal
on a slope steps down every few parcels and boats cannot pass a step without a
lock. The navigation lock that exists is a marker: it lets boats cross any
level difference, has no gates, no chamber and no animation, and boats slide
between levels.

The player should instead dig a canal that holds one water level and cuts
through rising ground, and join two levels with a real lock: a stone chamber
with swinging gates and water that rises and falls, which passes one boat at a
time and alternates directions like a traffic light. Waiting at a lock is real:
boats hold at its signal, and a busy lock lengthens trips and lowers the
service a canal line gives.

## Goals

- A canal stroke holds one water level. Uphill it cuts down into the ground
  with walled banks; it refuses ground that falls below its level and tells
  the player to place a lock.
- Each canal parcel stores its water level, so the level is a decision, not a
  reading of the terrain.
- The navigation lock joins two canal levels one 8-voxel step apart. It is a
  building: chamber walls, a pair of mitre gates at each end, chamber water
  that rises and falls, and a red/green signal at each end.
- Boats queue at a lock and pass one at a time, served in turn from each side.
- Locks on a route count against that route's service rate.

## Non-goals

- Embankments or aqueducts carrying a canal over low ground.
- Building locks of more than one step, or locks that take more than one boat
  at once.
- Saving lock state or boat positions: like drawbridges, they restart from rest
  when a city loads.
- Changing flood barriers, automatic flood gates, the surge spread or the sea
  field: a sea lock still reads as level 0 at the coast (below).
- A separate service-rate penalty for locks: passengers ride the boats that wait
  (below).

## Anti-goals

- Existing canals changing level on load: every canal keeps the level it has
  now. (Old locks do change: they become real locks, below.)
- A second boat-timing system beside the drawbridge one.
- Boats drawn overlapping inside a chamber, or passing through closed gates.

## Approaches considered

1. **Locks join the drawbridge system (chosen).** A lock is another kind of
   window on a boat's route in `Ur.Lift`. Boats stop at its edge until their
   side is open, wait inside while the water changes, and leave when the far
   gates open. Each lock steps a small state machine every tick, as a
   drawbridge steps its deck. Routes with a lock move on the stepped path that
   drawbridge routes already use, so drawing and water bus status follow.
   Cost: routes through a lock move from the timed loop (`canal_voyage`) to the
   stepped path.
2. **Expected wait added to trip times.** Each lock adds a fixed delay to every
   route through it and animates on its own clock. Simpler, but boats do not
   take turns, two can appear in a chamber together, and a busy lock costs no
   more than a quiet one. Rejected: it loses the traffic-light behaviour.

The level work (stored levels, cutting, refusing falling ground) has one
sensible shape and goes with either.

## Design

### Canal levels

- New city field `canal_levels : NativeIntArr` (water level in voxels, a
  multiple of 8, per parcel; 0 where there is no canal). Saved as
  `canal_levels`. A save without it fills every canal parcel with the level
  `canal_level` gives today (ground height − 2, clamped 0..96, rounded down to 8;
  the harbour basin and sea locks 0), so old cities are unchanged.
- `S.canal_level(c, lot)` reads the stored level. A lock parcel stores its
  **lower** level, so `canal_level` of a sea lock stays 0 and everything that
  reads it at the coast (`canal_outlet`, the surge spread, `Ur.Ocean`, coast
  gate drawing) is unchanged. `S.canal_lock_upper(c, lot)` is the higher of its
  two approaches' levels; `S.canal_lock_lower(c, lot)` is `canal_level`.
- Migration for a lock parcel in an old save stores the lower of its two
  approaches' levels (0 at a sea or harbour side).
- A canal stroke (tool 127) takes its level from:
  1. the level of a canal (or harbour basin) adjacent to the stroke's first
     parcel, the lowest if several; a lock beside the first parcel gives the
     level of the side the stroke leaves from (upper or lower, by which
     approach the parcel is);
  2. otherwise the natural level of the first parcel.
  Every parcel in the stroke gets that level.
- As today, a stroke is all or nothing: if any parcel fails, nothing is dug,
  and the preview marks the first failing parcel as blocked with its reason.
- A parcel accepts the stroke's level when its natural level is at least the
  stroke level (ground at or above water + 2) and the cut, ground height minus
  water level, is at most 26 voxels (the canal's own 2 plus three steps). The
  plan stops at the first parcel that fails, marks it blocked and explains:
  - ground below the level: "The land falls away here. Build a navigation lock
    to step the canal down.";
  - cut too deep: "Too deep to cut. Step the canal up with a navigation lock."
- A stroke parcel may not sit beside a canal at a different level, except on a
  lock's matching approach: "Canals at different levels meet only at a
  navigation lock."
- Price: today's price plus a share for each voxel of cut beyond 2.
  Implementer's call on the rate; it should make a full-depth cut cost about
  three times a level parcel.

### Drawing a cut

- The canal bed stays `level − canal_depth()`. Where the parcel's ground stands
  more than 2 voxels above the water, the parcel's land outside the channel is
  drawn at ground height as now, and the channel's sides become vertical stone
  walls from the bed up to the ground, in place of the sloping bank. Towpaths,
  footbridges, docks and cranes use `canal_bank_height`, which stays the
  ground height, so they sit at the top of the cutting.
- Flood probing and the sea field (`Ur.Ocean`) read levels through
  `canal_level` and need no other change.

### The navigation lock

- **Building, and the order of play.** Tool 128 builds a lock either on a
  straight canal parcel (as today) or on clear land at the end of a canal, in
  line with it, which it digs as part of the lock. On clear land the lock steps
  the canal by one level: down if the parcel's natural level is below the
  canal's, up if it is at least 8 above; otherwise it is refused as needless.
  So a player digs the upper canal until it stops where the land falls away,
  builds a lock on that next parcel, and digs on from the lock's far side at
  the lower level (or the reverse, uphill). On an existing canal parcel, the
  two approaches' levels must differ by 8 or less.
- **Existing locks** become real locks on load, gates and turn-taking
  included, so boats through them start to queue. A lock across more than one
  step (possible in old saves) keeps working: its chamber fills across the
  whole difference, taking proportionally longer. New ones cannot be built.
- **Sea locks** (a lock opening on the sea or the harbour) are the same
  building and cycle the same way, between the sea (level 0) and the canal.
- The lower approach is the side whose neighbour's level is lower; sea and
  harbour sides are level 0.
- **Look** (one parcel, along the canal):
  - stone chamber walls from the bed to `upper + 3`;
  - a pair of mitre gates at each end, each leaf a posed body hinged on the
    wall, swinging 70° into the chamber's recesses to open;
  - chamber water: a surface quad posed between `low` and `upper`;
  - at each end a small post with a red and a green lamp (emissive materials;
    the lit one is bright, the other dark).
- **Cycle** (seconds of game time; implementer may tune):
  1. the waiting side's gates open (1.5 s);
  2. the boat enters and stops at the chamber centre;
  3. the gates close (1.5 s);
  4. the chamber fills or drains to the far side's level (3 s a step);
  5. the far gates open (1.5 s) and the boat leaves; its signal shows green
     only while gates on that side are fully open and the chamber matches.
- **Turn-taking:** each lock keeps which side was served last and which sides
  have a boat waiting. When the chamber is empty and both sides wait, it serves
  the side not served last. An idle lock rests with the last side's gates open,
  so a boat arriving from that side enters at once.
- **State:** `lock_states : Map(Int, LockState)` on the city beside
  `lift_decks`, not saved. `LockState = { side_low_open : Float,
  side_high_open : Float, water : Float (0 low .. 1 upper), stage : Int,
  serving : Int, last : Int, timer : Float }`.

### Boats

- `Ur.Lift` builds a window for each lock on a route, as it does for a
  drawbridge, with the lock parcel as its portal and the direction the boat
  crosses it. A route with a lock gets a `Vessel` even with no drawbridge.
- `ship_advance` holds a boat at the near edge of a lock window until the lock
  is serving its side with those gates open, then lets it reach the chamber
  centre and holds it there until the far gates are open.
- `requests` reports each lock a boat is approaching (within the window's lead)
  and from which side; `occupied` marks a lock with a boat inside it, so the
  lock does not start a new cycle until the boat leaves.
- `Ur.Lift.step` advances lock states beside drawbridge decks.
- Drawing (`Ur.Scene.canal_vessel` and water buses) uses the stepped position
  when the path crosses a lock as it already does for a drawbridge; a boat in
  the chamber is drawn at the chamber water's height, not the parcel's level.

### Who is slowed

- Every route with a lock gets a `Vessel`, and passengers on water taxis and
  water buses ride that vessel (`lift_passenger`), so a lock's waits lengthen
  their trips directly. `canal_taxi_rate`, used only for routes without a
  vessel, is unchanged.
- Freight and fishing boats wait too; freight throughput and route choice
  (`Ur.Food`'s unweighted search) do not change.

## Testing

- Sim: stroke level from a joined canal and from the first parcel; refusal
  where ground falls below the level and where the cut is too deep; joining
  levels only at a lock; a save without `canal_levels` loads with today's
  levels; lock build rules for one step and for larger differences.
- Lift: one boat passes a lock through the five stages; two boats from opposite
  sides alternate and are never both inside; a route with a lock and no
  drawbridge gets a vessel; a sea lock cycles between 0 and the canal; an old
  save's lock loads as a real lock.
- Build: the down-a-hill order (canal, lock on clear land, canal from the lock)
  and the uphill order; a lock refused where no step is needed.
- Visual: a cutting through a hill, a lock between two levels mid-cycle, and the
  signal lamps, checked in the game window.

## Left to the builder

- The extra price per voxel of cut, the exact gate and fill times, lamp
  materials, and wall textures.
- How the lock's meshes are split into bodies (gates, water, lamps), within the
  flood gate's existing upload and pose pattern.
- The browser port follows in Strata after this lands, as for other native
  features.
