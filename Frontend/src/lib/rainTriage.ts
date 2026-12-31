import type { HistoryCaseRow } from '../types/domain';

// Preserve the existing order on dry days and within each urgency group.
export function prioritizeRain(rows: HistoryCaseRow[]) {
  if (!rows.some(row => row.sla_risk?.rain?.urgent)) return rows;
  function rank(row: HistoryCaseRow) {
    if (row.status === 'Closed' || row.status === 'Resolved') return 0;
    const urgent = row.sla_risk?.rain?.urgent;
    if (row.priority === 'CRITICAL' || row.sla_risk?.breached) return urgent ? 3 : 2;
    return urgent ? 1 : 0;
  }
  return [...rows].sort((a, b) => rank(b) - rank(a));
}
