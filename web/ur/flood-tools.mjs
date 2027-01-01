// The flood protection and canal tools and the two flood map layers: the water map,
// its key, and what it and a plan say beside the cursor. Depths and levels are in
// quarter metres, as the game keeps them.
const drainage = 99, seawall = 100, pumping = 101;
const dig = 127, lock = 128, barrier = 129, taxi = 130, freight = 131, removal = 132, autoGate = 133, footbridge = 156;

const floodTools = {
  [drainage]: 'Drag over streets. Drainage takes 2.5 m off a flood there.',
  [seawall]: 'Drag along the water to close off a shore. Green land is what the wall protects.',
  [pumping]: 'Drag over flooded land. Pumps need power and start once severe rain stops.',
};
const canalTools = {
  [lock]: 'Click a gold parcel. A lock joins water levels 2 m apart.',
  [barrier]: 'Click a gold canal mouth to build. Click a barrier to open or close it.',
  [autoGate]: 'Click a gold canal mouth. The gate closes itself when the sea rises.',
  [taxi]: 'Click two gold banks on the same canal route.',
  [freight]: 'Click two gold quays with road access. The harbour counts as one.',
  [removal]: 'Click a gold canal parcel. Docks, gates and bridges go first, then the canal.',
  [footbridge]: 'Click a gold parcel to join the two canal walks.',
};
export const isPumping = tool => tool === pumping;
// The map layers Floodplain and Flood depth.
const floodplain = 33, floodDepth = 42;
export const isFloodMap = card => card?.group === 7 && [floodplain, floodDepth].includes(card.tool);
// 'flood', 'canal' or null.
export const waterFamily = tool => tool === floodplain || tool === floodDepth ? 'flood' : tool in floodTools ? 'flood' : tool === dig || tool in canalTools ? 'canal' : null;
export const waterHelp = tool => floodTools[tool] ?? canalTools[tool] ?? '';

// Modes of Ur.Build.flood_job: 1 builds or orders, 2 cancels pumping.
export const waterMode = (tool, stop) => tool in floodTools ? (tool === pumping && stop ? 2 : 1) : 0;

// ur_read_water's cells: see bridge.c.
const fields = 9;
const DRAIN = 1, WALL = 2, PUMP = 4, POWERED = 8, LAND = 16, STREET = 32, DOCK = 64, BRIDGE = 128, CANAL_DRAIN = 256;
export function waterCell(cells, lot) {
  const [depth, risk, repairs, works, canal, level, site, waves, surge] = cells.subarray(lot * fields, (lot + 1) * fields);
  return { depth, risk, repairs, canal, level, site, waves, surge, drains: Boolean(works & CANAL_DRAIN), drained: Boolean(works & DRAIN), walled: Boolean(works & WALL),
    pumped: Boolean(works & PUMP), powered: Boolean(works & POWERED), land: Boolean(works & LAND),
    street: Boolean(works & STREET), dock: Boolean(works & DOCK), bridge: Boolean(works & BRIDGE) };
}

const metres = depth => `${depth / 4} m`;
const dollars = cost => `$${cost.toLocaleString('en-US')}`;
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
// Depths that matter to the game: at 0.5 m streets close, and at 1 m buildings are damaged.
const closesStreets = 2, damages = 4, deepWater = 8;
export const levelName = level => level === 0 ? 'water at sea level' : `water at ${metres(level)}`;

// What the parcel under the cursor is like, before any plan.
export function waterLabel(tool, cell) {
  if (waterFamily(tool) === 'canal') {
    if (cell.canal === 4) return 'Barrier closed';
    if (cell.canal === 3) return 'Barrier open';
    if (cell.canal === 6) return 'Automatic gate closed';
    if (cell.canal === 5) return 'Automatic gate open';
    if (cell.canal === 2) return `Lock · ${levelName(cell.level)}`;
    if (cell.canal) {
      return [cell.dock ? 'Dock' : cell.bridge ? 'Footbridge' : 'Canal', levelName(cell.level),
        tool === dig && !cell.drains ? 'cut off from the sea' : ''].filter(Boolean).join(' · ');
    }
    if (!cell.land) return tool === dig ? 'Open sea · a canal can start or end here' : '';
    return tool === dig && cell.level >= 0 ? `Canal here: ${levelName(cell.level)}` : '';
  }
  if (!cell.land) {
    if (cell.walled) return 'Seawall';
    // A tool's own price follows, so only the surge it must hold is worth the room.
    if (tool !== floodplain && tool !== floodDepth) return cell.surge ? `Surge ${metres(cell.surge)}` : '';
    return [`Sea ${(cell.waves / 100).toFixed(1)} m`, cell.surge ? `storm surge ${metres(cell.surge)}` : 'no surge'].join(' · ');
  }
  const risk = cell.risk ? `Flood risk up to ${metres(cell.risk)}` : 'No flood risk';
  if (cell.canal && !cell.depth) return cell.drains ? 'Canal · carries rain to the sea' : 'Canal · cut off from the sea, can overflow';
  const parts = [tool === floodDepth ? 'Dry' : risk];
  if (cell.depth) parts.splice(0, tool === floodplain ? 0 : 1, `${metres(cell.depth)} of floodwater`);
  if (cell.street && cell.depth >= closesStreets) parts.push('street closed');
  if (cell.repairs) parts.push(`repairs ${count(cell.repairs, 'day')}`);
  if (cell.drained) parts.push('drained');
  if (cell.drains) parts.push('drains to a canal');
  if (cell.pumped) parts.push(cell.powered ? 'pumps ordered' : 'pumps ordered, no power');
  return parts.join(' · ');
}

// How many parcels a plan makes safer, how many of those it makes safe, and how many it puts at more risk. [after] is each parcel's risk, negative where unknown.
export function protection(cells, after) {
  let safer = 0, safe = 0, worse = 0;
  for (let lot = 0; lot < after.length; lot++) {
    if (after[lot] < 0) continue;
    const before = cells[lot * fields + 1];
    if (after[lot] > before) worse++;
    if (after[lot] >= before) continue;
    safer++;
    if (after[lot] === 0) safe++;
  }
  return { safer, safe, worse };
}

// One line for a flood protection or canal plan.
export function waterPlanLabel(tool, report, cells) {
  if (!report.valid) return report.explanation;
  const here = waterCell(cells, report.target);
  const price = report.cost ? dollars(report.cost) : '';
  const join = (...parts) => parts.filter(Boolean).join(' · ');
  const monthly = report.upkeep ? `+${dollars(report.upkeep)}/month` : '';
  const { safer, safe, worse } = protection(cells, report.heights ?? []);
  const effect = worse > safer ? `opens ${count(worse, 'parcel')} to a surge` : !safer ? '' :
    safe === safer ? `makes ${count(safe, 'parcel')} safe` : `less risk on ${count(safer, 'parcel')}`;
  if (tool === drainage || tool === seawall) {
    return join(count(report.tileCount, tool === drainage ? 'street' : 'parcel'), price, monthly,
      effect || (tool === seawall ? 'protects no land yet' : ''));
  }
  if (tool === pumping) {
    let flooded = 0, water = 0, dark = 0, stop = false;
    for (let lot = 0; lot < report.tiles.length; lot++) {
      if (!report.tiles[lot]) continue;
      const cell = waterCell(cells, lot);
      stop ||= cell.pumped;
      if (cell.depth) flooded++;
      if (!cell.powered) dark++;
      else water += cell.depth;
    }
    if (stop) return `Stop ${count(report.tileCount, 'pump')}`;
    return join(count(report.tileCount, 'pump'), flooded ? `${flooded} flooded` : 'no floodwater here',
      water ? `about ${dollars(water * 2)} to drain` : '', dark ? `${dark} without power` : '');
  }
  if (tool === taxi || tool === freight) {
    if (here.site === 3) return 'First dock · click again to cancel';
    return report.cost ? `Open this route · ${price}` : 'First dock · then choose the other bank';
  }
  if (tool === barrier && here.site === 2) return join(here.canal === 3 ? 'click to close' : 'click to open', effect);
  if (tool === removal) {
    return here.bridge ? 'Click to remove the footbridge' : here.dock ? 'Click to remove both docks' :
      here.canal > 1 ? 'Click to remove the gate or lock' : 'Click to fill in';
  }
  return report.changed ? join({ [lock]: 'Lock', [barrier]: 'Flood barrier', [autoGate]: 'Automatic gate', [footbridge]: 'Footbridge' }[tool], price, effect) : '';
}

// Floodwater by depth, and flood risk by the worst depth a storm could bring.
const depthBands = [[0, [150, 226, 255]], [closesStreets, [52, 160, 255]], [damages, [34, 84, 240]], [deepWater, [84, 36, 190]]];
const riskBands = [[0, [255, 232, 120]], [damages, [255, 168, 40]], [deepWater, [240, 92, 36]]];
const bandColor = (bands, depth) => bands.findLast(([from]) => depth >= from)[1];
const repairColor = [226, 84, 160], shield = [58, 214, 110], pumpColor = [240, 244, 240];
const siteColor = [255, 214, 64], closedColor = [226, 52, 52], openColor = [58, 214, 110], firstDock = [250, 250, 250];
// Canal levels step 2 m at each lock.
const levels = [[38, 122, 255], [0, 200, 214], [140, 110, 245], [236, 110, 214]];
const canalColor = [0, 220, 200], blockedColor = [226, 52, 52];
export const levelColor = level => levels[Math.min(levels.length - 1, Math.floor(level / 8))];

export function waterKey(tool, hasCanals = false) {
  if (waterFamily(tool) === 'flood') {
    const flooded = depthBands.map(([, color]) => color), atRisk = riskBands.map(([, color]) => color);
    const repairs = { colors: [repairColor], label: 'Repairs after a flood' };
    if (tool === floodDepth) {
      return [...['Under 0.5 m', '0.5 m: streets close', '1 m: buildings damaged', '2 m or deeper']
        .map((label, band) => ({ colors: [flooded[band]], label })), repairs, ...hasCanals ? canals : []];
    }
    const risk = tool === floodplain ?
      ['Risk under 1 m', 'Risk 1 to 2 m', 'Risk 2 m or deeper'].map((label, band) => ({ colors: [atRisk[band]], label })) :
      [{ colors: atRisk, label: 'At risk, low to high' }];
    const canals = [{ colors: [canalColor], label: 'Canal open to the sea' }, { colors: [blockedColor], label: 'Canal cut off' }];
    return [...tool === floodplain ? risk : [{ colors: flooded, label: 'Flooded now' }, ...risk, repairs],
      tool === pumping ? { colors: [pumpColor], label: 'Pumps ordered' } : { colors: [shield], label: 'Protection' },
      ...hasCanals ? canals : []];
  }
  const key = [
    { colors: [levels[0]], label: 'Sea level' },
    { colors: levels.slice(1), label: '2 m steps up' },
  ];
  if (tool === dig) return [...key, { colors: levels, label: 'Faint: the level a canal would hold' }];
  if (tool === barrier) key.push({ colors: [openColor], label: 'Open' }, { colors: [closedColor], label: 'Closed' });
  return [...key, { colors: [siteColor], label: tool === removal ? 'Can be removed' : 'Works here' }];
}

// How many parcels each stretch of sea lies from land, up to seaReach.
const seaReach = 6;
function shoreDistance(cells, width) {
  const total = cells.length / fields, distance = new Uint8Array(total).fill(seaReach);
  let edge = [];
  for (let lot = 0; lot < total; lot++) if (cells[lot * fields + 3] & LAND) { distance[lot] = 0; edge.push(lot); }
  for (let step = 1; step < seaReach; step++) {
    const next = [];
    for (const lot of edge) {
      const x = lot % width;
      for (const other of [x > 0 ? lot - 1 : -1, x < width - 1 ? lot + 1 : -1, lot - width, lot + width]) {
        if (other < 0 || other >= total || distance[other] <= step) continue;
        distance[other] = step;
        next.push(other);
      }
    }
    edge = next;
  }
  return distance;
}

// The map layer for these tools. [after] gives the flood risk a plan would leave, or null.
export function waterLayer(tool, cells, after, width = 60) {
  const total = cells.length / fields;
  const colors = new Uint8Array(total * 4);
  const paint = (lot, color, strength) => {
    colors.set(color, lot * 4);
    colors[lot * 4 + 3] = strength;
  };
  const flood = waterFamily(tool) === 'flood';
  const shore = shoreDistance(cells, width);
  for (let lot = 0; lot < total; lot++) {
    const cell = waterCell(cells, lot);
    if (!cell.land && !cell.walled && !cell.canal && !(cell.site && tool === freight)) {
      // The sea joins the map at the shore and fades out to open water.
      const near = 1 - shore[lot] / seaReach;
      const surge = flood && tool !== floodplain && cell.surge;
      if (near > 0 && (surge || !flood)) paint(lot, surge ? bandColor(depthBands, cell.surge) : levelColor(0), Math.round(near * (surge ? 190 : 120)));
      continue;
    }
    if (!flood) {
      if (cell.site === 3) paint(lot, firstDock, 220);
      else if (cell.canal === 4 || cell.canal === 6) paint(lot, closedColor, 210);
      else if (cell.canal === 3 || cell.canal === 5) paint(lot, openColor, 200);
      else if (cell.site && tool !== dig) paint(lot, siteColor, 190);
      else if (cell.canal) paint(lot, levelColor(cell.level), 190);
      else if (cell.level >= 0) paint(lot, levelColor(cell.level), 70);
      continue;
    }
    if (after && after[lot] >= 0 && after[lot] < cell.risk) paint(lot, shield, after[lot] ? 130 : 210);
    else if (tool === pumping && cell.pumped) paint(lot, pumpColor, 190);
    // The floodplain map keeps to the risk, which a flood would otherwise cover.
    else if (cell.depth && tool !== floodplain) paint(lot, bandColor(depthBands, cell.depth), 200);
    else if (cell.canal) paint(lot, cell.drains ? canalColor : blockedColor, 190);
    else if (cell.repairs && tool !== floodplain) paint(lot, repairColor, 190);
    else if (tool === floodDepth) continue;
    else if (tool !== pumping && (cell.drained || cell.walled)) paint(lot, shield, 180);
    else if (cell.risk) paint(lot, bandColor(riskBands, cell.risk), 170);
  }
  return colors;
}

// The tide at an hour of an absolute day, in metres from the mean sea: Ur.Sim.tide_at.
export function tideAt(day, hour) {
  const hours = day * 24 + hour;
  return (0.5 + 0.25 * Math.sin(hours / 24 * 2 * Math.PI / 15)) * Math.cos(hours * 2 * Math.PI / 12.42);
}
// The ocean and the canals open to it are drawn at a third of the tide, as boats and piers keep their height.
export const drawnTide = (day, hour) => tideAt(day, hour) / 3;

const weathers = ['Clear', 'Cloudy', 'Rain', 'Heavy rain', 'Severe rain'];
const signed = height => `${height < 0 ? '−' : '+'}${Math.abs(height).toFixed(1)} m`;
// The whole water system in order, from ur_water_outlook: rain, soil, canals, sea and tide.
export function waterSystem(cells, [, , , weather, soil, sea, day], hour) {
  let open = 0, cut = 0;
  for (let lot = 0; lot * fields < cells.length; lot++) {
    const cell = waterCell(cells, lot);
    if (cell.canal) cell.drains ? open++ : cut++;
  }
  const canals = open + cut ? [open ? `${open} open to the sea` : '', cut ? `${cut} cut off` : ''].filter(Boolean).join(', ') : 'none';
  const now = tideAt(day, hour), rising = tideAt(day, hour + 0.1) > now;
  const cycle = Math.sin((day + 0.5) * 2 * Math.PI / 15);
  const kind = cycle > 0.5 ? 'spring tides, higher surges' : cycle < -0.5 ? 'neap tides, lower surges' : '';
  return [
    ['Rain', weathers[weather]], ['Soil', `${soil}% wet`], ['Canals', canals], ['Sea', `${(sea / 100).toFixed(1)} m waves`],
    ['Tide', [`${signed(now)} ${rising ? 'rising' : 'falling'}`, kind].filter(Boolean).join(' · ')],
  ];
}

// The week's weather in one line, from ur_water_outlook.
export function outlookLabel([raining, stormIn, sea]) {
  const rain = raining ? 'Severe rain now' : stormIn === 1 ? 'Severe rain tomorrow' :
    stormIn ? `Severe rain in ${stormIn} days` : 'No severe rain for a week';
  return `${rain} · Sea tomorrow ${(sea / 100).toFixed(1)} m`;
}

// What a flood map shows across the city, in one line.
export function floodSummary(tool, cells) {
  let flooded = 0, deepest = 0, streets = 0, repairs = 0, risk = 0, protectedLots = 0;
  for (let lot = 0; lot * fields < cells.length; lot++) {
    const cell = waterCell(cells, lot);
    if (cell.depth) flooded++;
    if (cell.street && cell.depth >= closesStreets) streets++;
    if (cell.repairs) repairs++;
    if (cell.risk) risk++;
    if (cell.drained || cell.walled) protectedLots++;
    deepest = Math.max(deepest, cell.depth);
  }
  if (tool === floodplain) return `${count(risk, 'parcel')} at risk · ${protectedLots} with protection · ${flooded} flooded now`;
  if (tool !== floodDepth) return '';
  const water = flooded ? [`${count(flooded, 'parcel')} flooded`, `deepest ${metres(deepest)}`, `${count(streets, 'street')} closed`] : ['No floodwater'];
  return [...water, repairs ? `${repairs} under repair` : ''].filter(Boolean).join(' · ');
}

// The flood notice for the whole city, or '' when there is nothing to say.
export function floodNotice(cells, [raining, stormIn]) {
  let flooded = 0, repairs = 0;
  for (let at = 0; at < cells.length; at += fields) {
    if (cells[at]) flooded++;
    if (cells[at + 2]) repairs++;
  }
  if (flooded) return [`Flooding · ${count(flooded, 'parcel')}`, repairs ? `${repairs} under repair` : ''].filter(Boolean).join(' · ');
  if (repairs) return `Flood repairs · ${count(repairs, 'parcel')}`;
  return !raining && stormIn === 1 ? 'Severe rain tomorrow' : '';
}
