// What the street, canal and crossing tools say beside the cursor and in the plan panel. Text only, so Node can test it.

const dig = 127;
const parcelMetres = 8;
const streetNames = { 1: 'local street', 2: 'avenue', 3: 'pedestrian street' };
// The kind of street each road tool lays, as the snapshot stores it.
const laid = { 1: 1, 48: 2, 49: 3 };

const dollars = value => `$${value.toLocaleString('en-US')}`;
const join = (...parts) => parts.filter(Boolean).join(' · ');
// The blocking parcel is marked on the map, so the label leaves out its coordinates.
const reasonOf = report => report.explanation.replace(/ · Parcel \d+, \d+$/, '');
// A slope as streets use it: [rise] is the steepest step between parcels, in quarter metres. Streets stop at 37%.
export const slopeLabel = rise => rise ? `steepest slope ${Math.floor(rise * 100 / 32)}%` : 'flat';

// The metres at the start of a refused route that could still be built.
export function clearMetres(report) {
  return report.valid ? 0 : report.tiles.reduce((total, state) => total + (state === 1 ? parcelMetres : 0), 0);
}

// Before the first click: what a street starting here joins or costs. [road] is the street there now.
export function startLabel(tool, report, road) {
  if (!report) return '';
  if (!report.valid) return reasonOf(report);
  if (!laid[tool]) return '';
  if (road) return `Start here · joins the ${streetNames[road]}`;
  return `Start here · ${dollars(report.cost)} a parcel`;
}

// The segment from the last end to the cursor. [levels] words a canal's water; [atEnd] is the cursor on the last end.
export function segmentLabel(tool, report, { atEnd = false, levels = height => `water at ${height / 4} m` } = {}) {
  if (atEnd) return 'Click here to stop';
  if (!report.valid) {
    const clear = clearMetres(report);
    return join(reasonOf(report), clear > parcelMetres ? `the first ${clear} m is clear` : '');
  }
  const length = `${report.tileCount * parcelMetres} m`;
  if (!report.changed) return join(length, 'nothing new to build here');
  if (tool !== dig) return join(length, dollars(report.cost), slopeLabel(report.rise));
  const level = Math.max(-1, ...(report.heights ?? []));
  return join(length, dollars(report.cost), level >= 0 ? levels(level) : '',
    report.rise ? `moves ${report.rise / 4} m of earth` : '', report.exposed ? `opens ${report.exposed} parcels to storm surge` : '');
}

// A crossing tool: where its first end can go, then the span to the cursor.
export function crossingLabel(report, road, pinned) {
  if (!pinned) return road === 1 || road === 2 ? 'Click to set the first end' : 'Crossings start on a local street or an avenue';
  if (!report) return '';
  if (!report.valid) return reasonOf(report);
  return join(`${(report.tileCount - 1) * parcelMetres} m`, dollars(report.cost), 'click to set this end');
}

// The plan panel's line: what the chain has built so far, and what the next segment changes each month.
export function chainSummary({ count, metres, cost }, report, help) {
  if (report && !report.valid) return report.explanation;
  const built = count ? join(`${count} segment${count === 1 ? '' : 's'} built`, `${metres} m`, dollars(cost), 'Z takes back the last') : '';
  const upkeep = report?.changed && report.upkeep ? `This segment: ${report.upkeep > 0 ? '+' : '−'}${dollars(Math.abs(report.upkeep))}/month` : '';
  return join(built, upkeep) || help;
}
