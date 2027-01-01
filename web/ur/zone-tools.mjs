// What a zone would take, cost and still need, beside the cursor.
const zoneTools = new Set([2, 3, 28, 117]);
export const isZoneTool = tool => zoneTools.has(tool);

export function zoneLabel(report) {
  if (!report.valid) return report.explanation;
  if (!report.changed) return 'Already zoned';
  return [`${report.tileCount} ${report.tileCount === 1 ? 'parcel' : 'parcels'}`, `$${report.cost.toLocaleString('en-US')}`,
    report.explanation, report.impacts].filter(Boolean).join(' · ');
}
