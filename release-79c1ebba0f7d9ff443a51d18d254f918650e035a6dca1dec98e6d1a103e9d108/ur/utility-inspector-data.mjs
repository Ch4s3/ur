import { readString } from './toolbar.mjs';

// The utility inspector's data from the core (Ur.BrowserInspector.utility): rows,
// jump and repair controls, and the network's delivered-against-demand history.
export function readUtility(core, lot, layer) {
  const count = core.ur_utility_inspect(lot, layer);
  if (!count) return null;
  const words = new Uint32Array(core.memory.buffer, core.ur_inspector_rows(), 2 * count);
  const rows = Object.fromEntries(Array.from({ length: count }, (_, i) => [readString(core, words[2 * i]), readString(core, words[2 * i + 1])]));
  const [jump, repairTool, repairStart, repairTarget, hasRepair] = new Int32Array(core.memory.buffer, core.ur_utility_controls(), 5);
  const history = new Int32Array(core.memory.buffer, core.ur_utility_history(), 1 + 24 * 3);
  const points = Array.from({ length: history[0] }, (_, i) => ({
    stamp: history[1 + i * 3], demand: history[2 + i * 3], delivered: history[3 + i * 3] }));
  return {
    title: rows.Title, reason: rows.Reason, network: rows.Network, jumpLabel: rows.Jump ?? '', repairLabel: rows.Repair ?? '',
    jump, repair: hasRepair === 1 ? { tool: repairTool, start: repairStart, target: repairTarget } : null, points,
  };
}

// [{ id, layer, lot, count, started, resolved }], resolved -1 while the outage lasts.
export function readUtilityAlerts(core) {
  const words = new Int32Array(core.memory.buffer, core.ur_utility_alerts(), 1 + 16 * 6);
  return Array.from({ length: words[0] }, (_, i) => {
    const [id, layer, lot, count, started, resolved] = words.subarray(1 + i * 6, 7 + i * 6);
    return { id, layer, lot, count, started, resolved };
  });
}

// Ur.Hud.ordered_utility_alerts: active notices (the shown layer's first), with the latest
// restoration slotted in fourth; and the three that a page shows.
export function orderedUtilityAlerts(layer, alerts) {
  const active = alerts.filter(alert => alert.resolved < 0);
  const restored = alerts.filter(alert => alert.resolved >= 0);
  const ordered = [...active.filter(alert => alert.layer === layer), ...active.filter(alert => alert.layer !== layer)];
  if (ordered.length >= 3 && restored.length) {
    const [first, second, third, ...rest] = ordered;
    const [latest, ...older] = restored;
    return [first, second, latest, third, ...rest, ...older];
  }
  return [...ordered, ...restored];
}
export const utilityAlertPages = alerts => Math.max(1, Math.ceil(alerts.length / 3));
export function visibleUtilityAlerts(layer, alerts, page) {
  const pages = utilityAlertPages(alerts);
  const first = (((page % pages) + pages) % pages) * 3;
  return orderedUtilityAlerts(layer, alerts).slice(first, first + 3);
}
export const utilityService = layer => layer === 2 ? 'Power' : layer === 31 ? 'Sewage' : 'Water';
// Ur.Hud.utility_time: a stamp (day * 24 + hour) as "M3 D5 · 14:00".
export function utilityTime(stamp) {
  const day = Math.floor(stamp / 24), hour = stamp % 24;
  return `M${Math.floor(day / 30)} D${day % 30 + 1} · ${String(hour).padStart(2, '0')}:00`;
}
