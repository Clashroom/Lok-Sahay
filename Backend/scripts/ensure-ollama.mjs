import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import nextEnv from '@next/env';

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const baseUrl = process.env.OLLAMA_BASE_URL ?? 'http://127.0.0.1:11434';
const model = process.env.CHAT_MODEL ?? 'qwen3.5:2b';
const safetyModel = process.env.SAFETY_MODEL ?? 'llama-guard3:1b';
const ollamaUrl = new URL('/api/tags', baseUrl);
const chatUrl = new URL('/api/chat', baseUrl);
const isLocal =
  ollamaUrl.hostname === 'localhost' ||
  ollamaUrl.hostname === '127.0.0.1' ||
  ollamaUrl.hostname.startsWith('127.') ||
  ollamaUrl.hostname === '[::1]';

async function isOllamaReady() {
  try {
    const response = await fetch(ollamaUrl, {
      signal: AbortSignal.timeout(1000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

async function warmChatModel() {
  console.log(`Loading chat model "${model}"...`);

  let response;
  try {
    response = await fetch(chatUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(120_000),
      body: JSON.stringify({
        model,
        stream: false,
        think: false,
        keep_alive: '10m',
        options: { temperature: 0, num_predict: 8 },
        messages: [
          { role: 'system', content: 'Reply with OK only.' },
          { role: 'user', content: 'Say OK.' },
        ],
      }),
    });
  } catch (error) {
    throw new Error(`Could not load chat model "${model}" from Ollama.`, {
      cause: error,
    });
  }

  if (!response.ok) {
    throw new Error(
      `Ollama could not load "${model}" (HTTP ${response.status}). Run "ollama pull ${model}" and retry.`,
    );
  }

  const payload = await response.json();
  if (typeof payload.message?.content !== 'string' || !payload.message.content.trim()) {
    throw new Error(`Ollama returned no response while loading "${model}".`);
  }

  console.log(`Chat model "${model}" is ready.`);
}

async function checkSafetyModel() {
  console.log(`Checking safety model "${safetyModel}"...`);
  try {
    const tagsResponse = await fetch(ollamaUrl, {
      signal: AbortSignal.timeout(5_000),
    });
    if (!tagsResponse.ok) {
      console.warn(
        `[WARNING] Could not verify safety model "${safetyModel}" (HTTP ${tagsResponse.status}). Automated intake will hold complaints for manual review.`,
      );
      return;
    }

    const tagsPayload = await tagsResponse.json().catch(() => null);
    const models = Array.isArray(tagsPayload?.models) ? tagsPayload.models : [];
    const installed = models.some((entry) => {
      const name = entry?.name ?? entry?.model;
      return typeof name === 'string' && (name === safetyModel || (!safetyModel.includes(':') && name === `${safetyModel}:latest`));
    });
    if (!installed) {
      console.warn(
        `[WARNING] Safety model "${safetyModel}" is not pulled in Ollama. Run "ollama pull ${safetyModel}". Automated intake will hold complaints for manual review until it is available.`,
      );
      return;
    }

    const response = await fetch(chatUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({
        model: safetyModel,
        stream: false,
        keep_alive: '10m',
        options: { temperature: 0, num_predict: 24 },
        messages: [{ role: 'user', content: 'A synthetic pothole needs repair on Main Road.' }],
      }),
    });
    if (!response.ok) {
      console.warn(
        `[WARNING] Safety model "${safetyModel}" returned HTTP ${response.status}. Automated intake will hold complaints for manual review.`,
      );
      return;
    }

    const payload = await response.json().catch(() => null);
    const verdict = typeof payload?.message?.content === 'string'
      ? payload.message.content.trim().toLowerCase()
      : '';
    if (verdict === 'safe' || /^unsafe\b/.test(verdict)) {
      console.log(`Safety model "${safetyModel}" is ready (synthetic verdict: ${verdict.split(/\s/)[0]}).`);
    } else {
      console.warn(
        `[WARNING] Safety model "${safetyModel}" returned an unrecognized verdict. Automated intake will hold complaints for manual review.`,
      );
    }
  } catch (error) {
    console.warn(
      `[WARNING] Safety model "${safetyModel}" probe failed (${error instanceof Error ? error.name : 'error'}). Automated intake will hold complaints for manual review.`,
    );
  }
}

async function ensureOllama() {
  if (await isOllamaReady()) {
    console.log('Ollama is already running.');
  } else {
    if (!isLocal) {
      throw new Error(`Ollama is not reachable at ${ollamaUrl.origin}.`);
    }

    console.log('Ollama is not running; starting it with "ollama serve"...');
    const ollama = spawn(
      process.platform === 'win32' ? 'ollama.exe' : 'ollama',
      ['serve'],
      {
        detached: true,
        env: process.env,
        stdio: 'ignore',
        windowsHide: true,
      },
    );

    let spawnError;
    ollama.once('error', (error) => {
      spawnError = error;
    });
    ollama.unref();

    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
      if (await isOllamaReady()) {
        console.log('Ollama is ready.');
        break;
      }

      if (spawnError) {
        throw new Error(
          'Could not start Ollama. Install it and ensure "ollama" is on PATH.',
          { cause: spawnError },
        );
      }
      if (ollama.exitCode !== null || ollama.signalCode !== null) {
        throw new Error(
          `Ollama exited before becoming ready (code ${ollama.exitCode}, signal ${ollama.signalCode}).`,
        );
      }

      await delay(500);
    }

    if (!(await isOllamaReady())) {
      ollama.kill();
      throw new Error(`Ollama did not become ready at ${ollamaUrl.origin} within 30 seconds.`);
    }
  }

  await warmChatModel();
  await checkSafetyModel();
}

await ensureOllama();
