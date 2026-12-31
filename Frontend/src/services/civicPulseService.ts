import { API_BASE_URL, ENABLE_BACKEND_API, isLoopbackHost } from '../config/siteConfig';
import type { CivicPulseData } from '../types/civicPulse';

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
let memoryCache: { data: CivicPulseData; fetchedAt: number } | null = null;

export function getCachedCivicPulse(): CivicPulseData | null {
  return memoryCache?.data ?? null;
}

export async function fetchPublicCivicPulse(options?: {
  signal?: AbortSignal;
  force?: boolean;
}): Promise<CivicPulseData> {
  if (!options?.force && memoryCache && Date.now() - memoryCache.fetchedAt < CACHE_TTL_MS) {
    return memoryCache.data;
  }

  if (!ENABLE_BACKEND_API) {
    throw new Error('Civic updates require a connected backend.');
  }

  const response = await fetch(`${API_BASE_URL}/public/civic-pulse`, {
    method: 'GET',
    cache: 'no-store',
    signal: options?.signal,
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.data) {
    throw new Error(payload?.error?.message ?? 'Unable to load civic updates.');
  }

  const data = payload.data as CivicPulseData;
  // Keep the public feed labeled; only simplify fixture titles on localhost.
  if (import.meta.env.DEV && isLoopbackHost) {
    data.alerts = data.alerts.map(alert => alert.id.startsWith('ADV-LOCAL-')
      ? { ...alert, title: alert.title.replace(/^Demo · /, '') }
      : alert);
  }
  memoryCache = { data, fetchedAt: Date.now() };
  return data;
}
