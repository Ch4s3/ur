// The terrain tools: what the planner offers, what a grading plan says beside
// the cursor, and the height map drawn over the land while one is in use.
// Heights are in quarter metres, as the game keeps them.
export const lowerLand = 6, raiseLand = 157, levelLand = 158;
// The earthworks modes of Ur.Build: by_metres, to_height and ramp. 0 levels with the start parcel.
const byMetres = 1, toHeight = 2, ramp = 3;

export const earthworks = {
  lower: { tool: lowerLand, mode: byMetres, label: 'Lower', amount: true,
    help: 'Drag over the land to lower.' },
  raise: { tool: raiseLand, mode: byMetres, label: 'Raise', amount: true,
    help: 'Drag over the land to raise.' },
  level: { tool: levelLand, mode: 0, label: 'Level',
    help: 'Start on a parcel at the height you want, then drag over the rest.' },
  height: { tool: levelLand, mode: toHeight, label: 'Set height', height: true,
    help: 'Drag to bring land to this height. Shift-click a parcel to copy its height.' },
  ramp: { tool: levelLand, mode: ramp, label: 'Ramp',
    help: 'Drag from one height to another for an even slope between them.' },
};
export const earthworkOf = tool => Object.keys(earthworks).find(name => earthworks[name].tool === tool) ?? null;

// Limits from Ur.Sim and Ur.Build: nothing is built above 7 m, and a street climbs at most 3 m a parcel.
export const buildLimit = 28, streetStep = 12;
const metres = height => `${height / 4} m`;
const dollars = cost => `$${cost.toLocaleString('en-US')}`;

// How a plan changes the land. [before] and [after] give each parcel's height; [after] is negative outside the plan.
export function summarize(before, after) {
  let cut = 0, fill = 0, same = 0, low = Infinity, high = -Infinity;
  for (let lot = 0; lot < after.length; lot++) {
    if (after[lot] < 0) continue;
    if (after[lot] < before[lot]) cut++;
    else if (after[lot] > before[lot]) fill++;
    else same++;
    low = Math.min(low, after[lot]);
    high = Math.max(high, after[lot]);
  }
  return { cut, fill, same, parcels: cut + fill + same, low, high };
}

// The height of the parcel under the cursor, and whether it can be built on.
export function heightLabel(height) {
  if (height <= 0) return 'Water';
  return height > buildLimit ? `${metres(height)} high · too high to build on` : `${metres(height)} high`;
}

// One line for a grading plan: the heights it ends at, what it moves and its price.
export function planLabel(report, before, name) {
  if (!report.valid || !report.changed) return report.explanation;
  const { cut, fill, parcels, low, high } = summarize(before, report.heights);
  if (parcels === 1) return `${metres(before[report.target])} to ${metres(low)} · ${dollars(report.cost)}`;
  const parts = [`${parcels} parcels`];
  if (name === 'ramp') {
    // An end in the sea counts as the lowest land, 1 m.
    const [from, to] = [report.start, report.target].map(lot => Math.max(4, report.heights[lot]));
    parts.push(`${metres(from)} to ${metres(to)}`);
    if (report.rise > streetStep) parts.push('too steep for streets');
  } else parts.push(low === high ? `to ${metres(low)}` : `to ${metres(low)}–${metres(high)}`);
  if (cut && fill) parts.push(`${cut} cut, ${fill} filled`);
  parts.push(dollars(report.cost));
  return parts.join(' · ');
}

// Land by height in 2 m bands: mint to yellow can be built on, purples are too high.
// None of them is a colour of the grass, sand or rock underneath.
const bands = [[110, 228, 208], [160, 236, 170], [214, 238, 120], [252, 224, 84]];
const highBands = [[172, 126, 196], [134, 92, 168], [98, 66, 138]];
const cutColor = [226, 52, 52], fillColor = [40, 120, 245], sameColor = [240, 244, 240];
// The key: each entry's colours, from low to high, and what they mean.
export const heightKey = [
  { colors: bands, label: 'Can be built on, up to 7 m' },
  { colors: highBands, label: 'Too high' },
  { colors: [cutColor], label: 'Cut' },
  { colors: [fillColor], label: 'Fill' },
];
export function bandColor(height) {
  if (height <= buildLimit) return bands[Math.min(bands.length - 1, Math.max(0, Math.floor((height - 1) / 8)))];
  return highBands[Math.min(highBands.length - 1, Math.floor((height - buildLimit - 1) / 32))];
}

// The map layer for the terrain tools: [showHeights] draws the bands, and [after] colours a plan over them.
export function terrainLayer(before, after, showHeights) {
  const colors = new Uint8Array(before.length * 4);
  for (let lot = 0; lot < before.length; lot++) {
    if (before[lot] <= 0) continue;
    const planned = after && after[lot] >= 0;
    if (planned) {
      const change = after[lot] - before[lot];
      colors.set(change < 0 ? cutColor : change > 0 ? fillColor : sameColor, lot * 4);
      // Deeper work reads stronger, up to 6 m.
      colors[lot * 4 + 3] = change === 0 ? 120 : 140 + Math.min(24, Math.abs(change)) * 3;
    } else if (showHeights) {
      colors.set(bandColor(before[lot]), lot * 4);
      colors[lot * 4 + 3] = 130;
    }
  }
  return colors;
}
