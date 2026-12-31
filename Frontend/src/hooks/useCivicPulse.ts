import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchPublicCivicPulse, getCachedCivicPulse } from '../services/civicPulseService';
import type { CivicPulseData } from '../types/civicPulse';

const POLL_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours

export interface UseCivicPulseState {
  data: CivicPulseData | null;
  loading: boolean;
  error: boolean;
  isStale: boolean;
  isOffline: boolean;
  nowMs: number;
  retry: () => void;
}

export function useCivicPulse(open: boolean): UseCivicPulseState {
  const [data, setData] = useState<CivicPulseData | null>(() => getCachedCivicPulse());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [isStale, setIsStale] = useState(false);
  const [isOffline, setIsOffline] = useState(
    () => typeof navigator !== 'undefined' && !navigator.onLine,
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const abortRef = useRef<AbortController | null>(null);
  const dataRef = useRef<CivicPulseData | null>(data);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const load = useCallback(async (force = false) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (!dataRef.current) setLoading(true);
    try {
      const result = await fetchPublicCivicPulse({ signal: controller.signal, force });
      if (controller.signal.aborted) return;
      setData(result);
      setError(false);
      setIsStale(false);
      setIsOffline(false);
      setNowMs(Date.now());
    } catch (err) {
      if (controller.signal.aborted) return;
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      if (isAbort) return;
      const offline = typeof navigator !== 'undefined' && !navigator.onLine;
      setIsOffline(offline);
      if (dataRef.current) {
        setIsStale(true);
        setError(false);
      } else {
        setError(true);
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      return;
    }

    void load(false);

    const tick = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15_000);

    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void load(true);
      }
    }, POLL_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setNowMs(Date.now());
        void load(false);
      }
    };
    const handleOnline = () => {
      setIsOffline(false);
      void load(true);
    };
    const handleOffline = () => {
      setIsOffline(true);
      if (dataRef.current) setIsStale(true);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.clearInterval(tick);
      window.clearInterval(poll);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      abortRef.current?.abort();
    };
  }, [open, load]);

  const retry = useCallback(() => {
    void load(true);
  }, [load]);

  return { data, loading, error, isStale, isOffline, nowMs, retry };
}
