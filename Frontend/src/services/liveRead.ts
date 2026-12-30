/** Run one read at a time, only while the page can use its result. */
export function liveRead(check: () => Promise<void>, interval = 30000, immediate = true) {
  let stopped = false;
  let pending = false;
  let delay = interval;
  let timer: number;
  function schedule(ms: number) {
    window.clearTimeout(timer);
    if (!stopped && !document.hidden && navigator.onLine) timer = window.setTimeout(run, ms);
  }
  async function run() {
    if (stopped || pending || document.hidden || !navigator.onLine) return;
    pending = true;
    try {
      await check();
      delay = interval;
    } catch {
      delay = Math.min(delay * 2, 300000);
    } finally {
      pending = false;
      schedule(delay * (0.9 + Math.random() * 0.2));
    }
  }
  const wake = () => schedule(0);
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('online', wake);
  window.addEventListener('offline', wake);
  schedule(immediate ? 0 : interval);
  return () => {
    stopped = true;
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', wake);
    window.removeEventListener('online', wake);
    window.removeEventListener('offline', wake);
  };
}
