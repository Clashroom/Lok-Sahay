// Test the live local API with known speech, without logging recordings or transcripts.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const files = process.argv.slice(2);
const languages = ['en', 'hi', 'mr'];
assert.equal(files.length, languages.length, 'Usage: node scripts/check-asr.mjs <english> <hindi> <marathi>');
const endpoint = 'http://127.0.0.1:3001/api/asr';
const health = await (await fetch(endpoint)).json();
assert.equal(health.ok, true, health.error);
assert.ok(health.loaded, 'Expected the ASR model to be loaded at server startup');
if (process.env.EXPECT_ASR_PROVIDER) {
  assert.equal(health.executionProvider, process.env.EXPECT_ASR_PROVIDER);
}
assert.deepEqual(health.supportedLanguages.map(item => item.code).sort(), languages);

for (const [index, code] of languages.entries()) {
  const audio = new Blob([await readFile(files[index])]);
  for (const lang of [code, 'auto']) {
    const form = new FormData();
    form.set('audio', audio, 'recording');
    form.set('lang', lang);
    form.set('excludeTelemetry', 'true');
    const response = await fetch(endpoint, { method: 'POST', body: form });
    const { data, error } = await response.json();
    assert.ok(response.ok, error?.message);
    assert.equal(data.model, 'indic-transcribe-core-fp16');
    assert.equal(data.executionProvider, health.executionProvider);
    assert.equal(data.language, code);
    assert.equal(data.autoDetected, lang === 'auto');
    assert.ok(data.lidCandidates.every(item => languages.includes(item.lang)));
    assert.equal(data.rawText, undefined);
    const speech = data.text.replace(/\[[^\]]*\]/g, '');
    assert.match(speech, code === 'en' ? /[a-z]/i : /\p{Script=Devanagari}/u);
    console.log(`${code} (${lang}): OK, ${data.executionProvider}, ${data.latencyMs} ms`);
  }
}
