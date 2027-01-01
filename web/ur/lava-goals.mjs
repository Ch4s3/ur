// The eruption scenario in the page: its goals, where the lava will run, and where to dig.
// Ur.LavaGoals decides all of it. This file reads the report and words what depends on the cursor.
import { readString } from './core.mjs';

const path = 1, inWay = 2, dig = 4, site = 8;
export const lavaPhase = { before: 0, erupting: 1, over: 2 };
export const goalMark = ['○', '✓', '✕'];
// The tools each goal offers, by goal. 'trench' sets up the terrain tool over the marked parcels.
export const goalTools = [['trench'], [4, 20, 150], []];

// The scenario now, or with the last previewed plan built. Null in a city without the scenario.
export function readLava(core, withPlan = false) {
  const at = core.ur_lava_report?.(withPlan ? 1 : 0);
  if (!at) return null;
  const head = new Uint32Array(core.memory.buffer, at, 4);
  const [phase, seconds, standing, count] = head;
  const rows = new Uint32Array(core.memory.buffer, at + 16, count * 4);
  const goals = Array.from({ length: count }, (_, i) => ({
    met: rows[i * 4], title: readString(core, rows[i * 4 + 1]),
    status: readString(core, rows[i * 4 + 2]), remedy: readString(core, rows[i * 4 + 3]),
  }));
  const lots = new Uint8Array(core.memory.buffer, core.ur_lava_lots(), 2640).slice();
  return { phase, seconds, standing, goals, lots };
}

export const threatened = lava => lava.lots.reduce((total, mark) => total + (mark & inWay ? 1 : 0), 0);

// The parcels still to be dug, marked like founding sites. Null for none.
export function trenchSites(lava) {
  if (!lava?.lots.some(mark => mark & dig)) return null;
  return lava.lots.map(mark => mark & dig ? 1 : 0);
}
// Open ground beside the street for a power plant, or -1.
export const plantSite = lava => lava.lots.findIndex(mark => mark & site);
export const trenchLots = lava => [...lava.lots.keys()].filter(lot => lava.lots[lot] & dig);

const pathColor = [238, 86, 24], hitColor = [214, 12, 60];
export const lavaKey = [
  { colors: [pathColor], label: 'Where the lava will run' },
  { colors: [hitColor], label: 'Buildings in its way' },
  { colors: [[255, 184, 30]], label: 'Dig here' },
];
// The lava's course drawn over [base], another map layer or null.
export function lavaLayer(lava, base) {
  const colors = base ? base.slice() : new Uint8Array(lava.lots.length * 4);
  lava.lots.forEach((mark, lot) => {
    if (!(mark & (path | inWay))) return;
    colors.set(mark & inWay ? hitColor : pathColor, lot * 4);
    colors[lot * 4 + 3] = mark & inWay ? 200 : 150;
  });
  return colors;
}

// What a plan does to the lava, beside the cursor. Empty when it changes nothing worth saying.
export function planNote(now, planned) {
  if (!now || !planned) return '';
  const before = threatened(now), after = threatened(planned);
  if (!before && !after) return '';
  if (!after) return 'the lava will miss the town';
  return `lava still reaches ${after} building${after === 1 ? '' : 's'}`;
}

export function heading({ phase, seconds }) {
  if (phase === lavaPhase.over) return 'Eruption over';
  return phase === lavaPhase.erupting ? `Eruption · ${seconds} s left` : `Eruption in ${seconds} s`;
}
