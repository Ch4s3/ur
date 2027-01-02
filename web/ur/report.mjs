// Ur's lists for the page (ur_report in bridge.c): each row has six numbers and three texts.
import { readString } from './core.mjs';

const attention = 1, news = 2, scenario = 3, rowWords = 9;

function readRows(core, kind) {
  const at = core.ur_report?.(kind);
  if (!at) return [];
  const [count] = new Uint32Array(core.memory.buffer, at, 1);
  const numbers = new Int32Array(core.memory.buffer, at + 4, count * rowWords).slice();
  const texts = new Uint32Array(numbers.buffer);
  return Array.from({ length: count }, (_, i) => {
    const row = i * rowWords;
    return [...numbers.subarray(row, row + 6), ...[6, 7, 8].map(n => readString(core, texts[row + n]))];
  });
}

// The city's open problems, worst first (Ur.Attention.items). Level 3 is urgent, 2 soon and 1 worth knowing.
export const readAttention = core => readRows(core, attention).map(
  ([level, lot, layer, tool, tab, size, title, detail]) => ({ level, lot, layer, tool, tab, size, title, detail }));

// Last month's changes (null before one ends) and the newest events, as Ur.Attention and the activity list give them.
export function readNews(core) {
  const result = { people: null, money: null, events: [] };
  for (const [kind, a, b, month, , , text] of readRows(core, news)) {
    if (kind === 2) result.events.push({ lot: a, month: b, title: text });
    else result[kind ? 'money' : 'people'] = { value: a, before: b, month, cause: text };
  }
  return result;
}

// The flood or pollution scenario's goals, or null in any other city.
export function readGoals(core) {
  const [head, ...rows] = readRows(core, scenario);
  if (!head) return null;
  return {
    scenario: head[0], over: head[1] === 1, days: head[2],
    goals: rows.map(([met, lot, a, b, c, d, title, status, remedy]) => ({
      met, lot, title, status, remedy, tools: [a, b, c, d].filter(Boolean),
    })),
  };
}

const scenarioNames = { 1: 'Flood', 3: 'Pollution' };
export const goalsHeading = ({ scenario, over, days }) =>
  `${scenarioNames[scenario]} · ${over ? 'over' : days <= 0 ? 'last day' : `${days} day${days === 1 ? '' : 's'} left`}`;

// Gold parcels for the power line that the flood's first goal asks for: the hilltop array to the street.
export function goalSites(report, parcels) {
  const goal = report?.goals.find(goal => goal.met === 0 && goal.tools.includes(26));
  if (!goal || goal.lot < 0) return null;
  const sites = new Uint8Array(parcels);
  for (const lot of [goal.lot - 1, goal.lot, goal.lot + 1]) sites[lot] = 1;
  return sites;
}
