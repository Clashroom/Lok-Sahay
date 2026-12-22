import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import nextEnv from '@next/env';

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const baseUrl = process.env.OLLAMA_BASE_URL ?? 'http://127.0.0.1:11434';
const model = process.env.CHAT_MODEL ?? 'qwen3.5:2b';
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
}

await ensureOllama();
