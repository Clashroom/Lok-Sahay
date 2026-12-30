import { runWhatsApp, updatesEnabled, whatsappEnabled } from './whatsapp';

type Worker = {
  timer?: NodeJS.Timeout;
  running: boolean;
  retryAt: number;
  lastSuccess?: number;
};

const host = globalThis as typeof globalThis & { lokWhatsAppWorker?: Worker };

export function whatsappWorkerStatus() {
  const worker = host.lokWhatsAppWorker;
  if (!updatesEnabled()) return 'disabled';
  if (!worker?.timer) return 'stopped';
  if (!whatsappEnabled()) return 'waiting-for-sender';
  if (worker.retryAt) return 'retrying';
  return worker.running ? 'processing' : worker.lastSuccess ? 'ready' : 'starting';
}

// A slow webhook or failed deadline check must not delay citizen messages.
export function startWhatsAppWorker() {
  if (!updatesEnabled() || host.lokWhatsAppWorker?.timer) return;
  const worker: Worker = { running: false, retryAt: 0 };
  host.lokWhatsAppWorker = worker;
  async function tick() {
    if (worker.running || Date.now() < worker.retryAt || !whatsappEnabled() || !updatesEnabled()) return;
    worker.running = true;
    try {
      await runWhatsApp();
      if (!worker.lastSuccess || worker.retryAt) console.info('[WhatsApp] Notification worker ready.');
      worker.lastSuccess = Date.now();
      worker.retryAt = 0;
    } catch {
      if (!worker.retryAt) console.warn('[WhatsApp] Notification worker unavailable. Retrying in 30 seconds.');
      worker.retryAt = Date.now() + 30000;
    } finally {
      worker.running = false;
    }
  }
  worker.timer = setInterval(tick, 3000);
  worker.timer.unref();
  void tick();
}
