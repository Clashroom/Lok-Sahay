import type { Grievance, Prisma } from '@prisma/client';

// Public town centres, not complaint coordinates. Only these fixed points leave the server.
const centres = new Map<string, [number, number]>([
  ['Ardhapur', [19.28, 77.37]], ['Bhokar', [19.22, 77.67]],
  ['Biloli', [18.77, 77.72]], ['Degloor', [18.55, 77.58]],
  ['Dharmabad', [18.89, 77.85]], ['Hadgaon', [19.5, 77.66]],
  ['Himayatnagar', [19.42, 77.87]], ['Kandhar', [18.94, 77.2]],
  ['Kinwat', [19.63, 78.2]], ['Loha', [18.96, 77.13]],
  ['Mahur', [19.83, 77.92]], ['Mudkhed', [19.16, 77.5]],
  ['Mukhed', [18.71, 77.37]], ['Naigaon', [18.85, 77.53]],
  ['Nanded', [19.15, 77.32]], ['Umri', [19.04, 77.65]],
]);

// Blocked drainage, local flooding, overflowing sewer, culvert collapse, drain backflow.
const floodProne = new Set(['C008', 'C027', 'C033', 'C041', 'C053']);
export const weatherEpoch = () => Math.floor(Date.now() / 900_000);
export type RainForecast = { totalMm: number; peakMm: number; urgent: boolean };

async function fetchRain([lat, lon]: [number, number]): Promise<RainForecast | null> {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: String(lat), longitude: String(lon), hourly: 'precipitation',
    forecast_hours: '7', timeformat: 'unixtime',
  }).toString();
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(2000) });
  if (!response.ok) return null;
  const { hourly, hourly_units: units } = await response.json();
  if (units?.precipitation !== 'mm' || !Array.isArray(hourly?.time) ||
      !Array.isArray(hourly.precipitation) || hourly.time.length !== 7 || hourly.precipitation.length !== 7) return null;
  // Each value ends at its timestamp. Skip the hour that already finished.
  const start = Math.floor(Date.now() / 3_600_000) * 3600;
  const amounts: number[] = hourly.precipitation.slice(1);
  if (amounts.some((mm, i) => !Number.isFinite(mm) || mm < 0 ||
      hourly.time[i + 1] !== start + (i + 1) * 3600)) return null;
  const totalMm = Math.round(amounts.reduce((a, b) => a + b, 0) * 100) / 100;
  const peakMm = Math.max(...amounts);
  return { totalMm, peakMm, urgent: totalMm >= 5 || peakMm >= 2 };
}

// Share in-flight requests and failures across tickets, refreshes and alert syncs.
const cache = new Map<string, { epoch: number; result: Promise<RainForecast | null> }>();
export function rainForCase(row: Grievance): Promise<RainForecast | null> | undefined {
  if (!floodProne.has(row.categoryId) || ['RESOLVED', 'CLOSED'].includes(row.status) ||
      row.routingLocked || row.escalationHold || row.protectedFiling || row.sensitive || row.identityHiding) return;
  // In the original policy C033 meant retaliation, not sewer overflow.
  const version = (row.workflow as Prisma.JsonObject)?.policy_version;
  if (row.categoryId === 'C033' && (!version || version === 'V1' || version === 'phase2-v1')) return;
  const point = centres.get(row.taluka);
  if (!point) return Promise.resolve(null);
  const epoch = weatherEpoch();
  const cached = cache.get(row.taluka);
  if (cached?.epoch === epoch) return cached.result;
  const result = fetchRain(point).catch(() => null);
  cache.set(row.taluka, { epoch, result });
  return result;
}
