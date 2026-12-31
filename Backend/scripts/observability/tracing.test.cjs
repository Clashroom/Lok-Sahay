const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createServer } = require('node:http');
const { registerHooks } = require('node:module');
const { readFileSync, existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const ts = require('typescript');

// Run the actual TypeScript route and LangChain pipeline, without Next or an extra loader dependency.
registerHooks({
  resolve(id, ctx, next) {
    if (id.startsWith('@/')) id = pathToFileURL(resolve('src', id.slice(2) + '.ts')).href;
    if (id.startsWith('.') && ctx.parentURL?.endsWith('.ts')) {
      const url = new URL(id + '.ts', ctx.parentURL);
      if (existsSync(url)) id = url.href;
    }
    if (id.startsWith('file:')) return { url: id, shortCircuit: true, format: 'commonjs' };
    return next(id, ctx);
  },
  load(url, ctx, next) {
    if (!url.endsWith('.ts')) return next(url, ctx);
    if (url.endsWith('/presidio.ts')) return { shortCircuit: true, format: 'commonjs', source: 'exports.redactNames = async values => global.noPii ? null : values;' };
    // ASR validation must not load native codecs or call the inference engine.
    if (url.endsWith('/asr/engine.ts')) return { shortCircuit: true, format: 'commonjs',
      source: 'exports.transcribeAudioBuffer = async () => ({text:"Pipe burst 9876543210",rawText:"9876543210"});' };
    return { shortCircuit: true, format: 'commonjs', source: ts.transpileModule(
      readFileSync(new URL(url), 'utf8'),
      { compilerOptions: { esModuleInterop: true, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
    ).outputText };
  },
});

Object.assign(process.env, {
  // These synthetic fixtures use V1, not the operator's current policy or devices.
  DATABASE_URL: '', ASR_PRELOAD: 'false', WHATSAPP_PROVIDER: 'disabled',
  NEXT_RUNTIME: 'nodejs', OBSERVABILITY_ENABLED: 'true', OBSERVABILITY_PROVIDER: 'console',
  OBSERVABILITY_SAMPLE_RATE: '1', OBSERVABILITY_CAPTURE_CONTENT: 'false',
  OLLAMA_BASE_URL: 'http://127.0.0.1:11434', CHAT_MODEL: 'qwen3.5:2b',
  AUTH_JWT_SECRET: 'synthetic-test-only-key-not-for-production',
});
let calls = 0;
let mode = 'normal';
let gate;
const marker = 'SYNTHETIC_PRIVATE_92831';
const modelInputs = [];
global.fetch = async (url, init) => {
  assert.equal(String(url), 'http://127.0.0.1:11434/api/chat');
  modelInputs.push(init.body);
  if (JSON.parse(init.body).model === 'llama-guard3:1b') {
    if (mode === 'guard-offline') throw Error('Unavailable');
    return Response.json({ message: { content: mode === 'unsafe' ? 'unsafe\nS1' : 'safe' } });
  }
  calls++;
  if (gate) await gate;
  if (mode === 'offline') throw Error(marker);
  if (mode === 'timeout') throw new DOMException(marker, 'TimeoutError');
  const params = JSON.parse(init.body);
  const fields = params.format.properties;
  if (fields.description) {
    assert(!fields.categoryId);
    assert(!params.messages[0].content.includes('C001'));
  }
  if (fields.categoryId) {
    assert.deepEqual(fields.categoryId.enum, ['none', mode === 'private' ? 'C017' : 'C001']);
    assert.deepEqual(Object.keys(JSON.parse(params.messages.at(-1).content)), ['description']);
    assert(!params.messages[0].content.includes('Test'));
  }
  const value = fields.scope ? { scope: 'civic_grievance', portalTopic: 'none' }
    : fields.localityPhrase ? { localityPhrase: 'Itwara', talukaPhrase: 'Nandd', landmark: null }
    : fields.taluka ? { taluka: 'Nanded' }
    : fields.localityId ? { localityId: 'L1' }
    : fields.isPlausibleLocalityMatch ? { isPlausibleLocalityMatch: true }
    : fields.description ? { action: mode === 'empty' ? 'unchanged' : 'update',
      description: mode === 'private' ? 'harassment' : mode === 'unknown' ? marker
      : mode === 'ambiguous' ? 'A pothole and broken street lights'
      : mode === 'empty' ? '' : 'A pothole needs repair ' + marker }
    : fields.categoryId ? { categoryId: mode === 'private' ? 'C017' : mode === 'abstain' ? 'none' : 'C001' }
    : { reply: marker };
  const chunk = { model: params.model, done: true, done_reason: 'stop',
    message: { role: 'assistant', content: mode === 'bad' ? marker : JSON.stringify(value) },
    prompt_eval_count: 7, eval_count: 3, eval_duration: 500000000, load_duration: 2000000,
    prompt_eval_duration: 3000000, total_duration: 505000000 };
  return new Response(JSON.stringify(chunk) + '\n');
};

const body = {
  text: 'Itwara ' + marker, talukaOptions: ['Nanded'], localityOptions: [{ id: 'L1', taluka: 'Nanded', locality: 'Itwara' }],
  categoryOptions: ['C001', 'C017'].map(id => ({ id, category: 'Test', subcategory: 'Test', department: 'Test', defaultPriority: 'HIGH' })),
};
const { POST } = require('@/app/api/chat/route');
const { initialize } = require('@/lib/telemetry/provider');
const { createAuthToken } = require('@/lib/authJwt');
const spans = [];
let token;
function send(payload, session = marker) {
  return POST(new Request('http://localhost/api/chat', { method: 'POST',
    headers: { 'x-session-id': session, cookie: 'loksahay_session=' + token, authorization: marker },
    body: JSON.stringify(payload) }));
}
async function drain() {
  await initialize()?.flush();
  const saved = spans.splice(0);
  assert(!JSON.stringify(saved).includes(marker));
  assert(!JSON.stringify(saved).includes(token));
  return saved;
}

test('local AI observability', async t => {
  const savedEnv = { ...process.env };
  t.mock.method(console, 'info', line => spans.push(JSON.parse(line)));
  t.afterEach(async () => {
    mode = 'normal';
    global.noPii = false;
    gate = undefined;
    modelInputs.length = 0;
    try { await initialize()?.flush(); } catch {}
    spans.length = 0;
  });
  t.after(() => {
    for (const key of ['OBSERVABILITY_PROVIDER', 'OBSERVABILITY_CAPTURE_CONTENT',
      'OBSERVABILITY_TEST_TOKEN', 'OTEL_EXPORTER_OTLP_TRACES_ENDPOINT']) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
    delete global.lokSahayTelemetry;
  });
  token = await createAuthToken({ id: marker, role: 'citizen', display_name: marker, department_id: '' });
  await require('@/instrumentation').register();
  const provider = initialize();
  await require('@/instrumentation').register();
  assert.equal(initialize(), provider);
  await t.test('WhatsApp worker traces omit message and provider failure details', async () => {
    const { observeWhatsAppUpdate } = require('@/lib/telemetry/tracing');
    await observeWhatsAppUpdate(1, async () => { });
    await assert.rejects(observeWhatsAppUpdate(2, async () => { throw new Error(marker); }));
    const saved = await drain();
    assert.equal(saved.length, 2);
    assert.ok(saved.every(span => span.name === 'whatsapp-notification-send' && !span.parent));
    assert.deepEqual(saved.map(span => span.attributes['delivery.attempt']), [1, 2]);
    assert.equal(saved[1].attributes['error.type'], 'delivery');
  });
  await t.test('OTP traces contain only operational metadata, including when delivery fails', async () => {
    const { withTrace, observe, failed } = require('@/lib/telemetry/tracing');
    const request = new Request('http://localhost/api/citizen/otp/request', {
      headers: { 'x-session-id': marker, cookie: 'loksahay_session=' + token },
    });
    await withTrace('otp-request', request, null, async () => {
      try {
        await observe('whatsapp-otp-send', async () => { throw new Error(marker); });
      } catch { failed('delivery'); }
      return new Response(marker, { status: 503 });
    }, Date.now());
    await withTrace('otp-verify', request, null, async () => new Response(marker), Date.now());
    await withTrace('otp-request', new Request(request, { headers: { 'x-exclude-telemetry': 'true' } }),
      null, async () => new Response(marker), Date.now());
    const saved = await drain();
    assert.equal(saved.length, 3);
    const root = saved.find(span => span.name === 'otp-request');
    const child = saved.find(span => span.name === 'whatsapp-otp-send');
    assert.equal(child.parent, root.spanId);
    assert.equal(child.attributes['error.type'], 'delivery');
    assert.equal(root.attributes['http.response.status_code'], 503);
    assert.equal(saved.find(span => span.name === 'otp-verify').attributes['output.value'], 'Code verified');
    for (const span of saved) {
      assert.equal(span.attributes['session.id'], undefined);
      assert.equal(span.attributes['user.id'], undefined);
    }
  });
  await t.test('case agents have separate private Phoenix roots and suppress protected filings', async () => {
    const { withTrace, recordAgentResult } = require('@/lib/telemetry/tracing');
    const request = new Request('http://localhost/api/officer/memory?id=' + marker);
    for (const name of ['duplicate-agent', 'memory-agent']) {
      for (const protectedFiling of [false, true]) {
        await withTrace(name, request, { protectedFiling, knownDetails: { categoryId: 'C001', description: marker } },
          async () => {
            recordAgentResult(1, name === 'duplicate-agent' ? 'linked' : 'matches');
            return new Response(marker);
          }, Date.now());
      }
    }
    const saved = await drain();
    assert.deepEqual(saved.map(span => span.name), ['duplicate-agent', 'memory-agent']);
    for (const span of saved) {
      assert.equal(span.attributes['openinference.span.kind'], 'AGENT');
      assert.equal(span.parent, undefined);
    }
    assert.equal(saved[0].attributes['agent.linked'], 1);
    assert.equal(saved[1].attributes['agent.matches'], 1);
  });
  await t.test('real LangChain callbacks: seven generations, hierarchy, metrics, concurrent en/hi/mr', async () => {
    const results = await Promise.all(['en','hi','mr'].map((language, i) =>
      send({ ...body, language, text: body.text + [' pothole',' गड्ढा',' खड्डा'][i] }, marker + i)));
    for (const res of results) {
      assert.equal(res.status, 200);
      const { data } = await res.json();
      assert.match(data.reply, /new draft|नया मसौदा|नवीन मसुदा/i);
      assert.doesNotMatch(data.reply, /existing complaint|old or new|\[ADDRESS\]|^\s*[{[]/i);
      assert.equal(data.description, 'A pothole needs repair ' + marker);
      assert.equal(data.categoryId, 'C001');
    }
    const all = await drain();
    assert.equal(calls, 21);
    const roots = all.filter(s => !s.parent);
    assert.equal(roots.length, 3);
    assert.equal(new Set(roots.map(r => r.attributes['session.id'])).size, 3);
    assert.equal(new Set(roots.map(r => r.traceId)).size, 3);
    assert.deepEqual(roots.map(r => r.attributes.language).sort(), ['en','hi','mr']);
    for (const root of roots) {
      assert.match(root.attributes['input.value'], /^Chat request · (English|Hindi|Marathi) · message private$/);
      assert.equal(root.name, 'Intake + RAG');
      assert.equal(root.attributes['rag.outcome'], 'matched');
      assert.equal(root.attributes['output.value'], 'RAG: matched · Draft ready for review · reply private');
      assert.equal(root.attributes['input.mime_type'], 'text/plain');
      assert.equal(root.attributes['output.mime_type'], 'text/plain');
      assert.match(root.attributes['user.id'], /^[a-f0-9]{64}$/);
      assert.equal(root.attributes['llm.invocation_count'], 7);
      const trace = all.filter(s => s.traceId === root.traceId);
      assert.equal(trace.length, 21);
      const models = trace.filter(s => s.name === 'qwen-generation');
      assert.equal(models.length, 7);
      const parents = models.map(s => trace.find(p => p.spanId === s.parent)?.name);
      assert.deepEqual(parents, ['scope-classification','location-extraction','taluka-resolution','locality-resolution',
        'locality-match-validation','description-generation','grounded-selection']);
      const intake = trace.find(s => s.name === 'intake-agent');
      const rag = trace.find(s => s.name === 'grievance-rag-agent');
      for (const agent of [intake, rag]) {
        assert.equal(agent.parent, root.spanId);
        assert.equal(agent.attributes['openinference.span.kind'], 'AGENT');
      }
      assert.equal(trace.find(s => s.name === 'description-generation').parent, intake.spanId);
      assert.equal(intake.attributes['intake.outcome'], 'drafted');
      assert.equal(intake.attributes['intake.description_chars'], rag.attributes['rag.query_chars']);
      assert.equal(rag.attributes['rag.outcome'], 'matched');
      const retrieval = trace.find(s => s.name === 'category-retrieval');
      assert.equal(retrieval.parent, rag.spanId);
      assert.equal(retrieval.attributes['openinference.span.kind'], 'RETRIEVER');
      assert.equal(retrieval.attributes['retrieval.document_count'], 1);
      assert.equal(trace.find(s => s.name === 'grounded-selection').parent, rag.spanId);
      for (const { attributes: a } of models) {
        assert.equal(a['llm.token_count.total'], 10);
        assert.equal(a['ollama.tokens_per_second'], 6);
        assert.equal(a['ollama.load_duration_ms'], 2);
        assert.equal(JSON.parse(a['llm.invocation_parameters']).temperature, 0);
        assert.equal(JSON.parse(a['llm.invocation_parameters']).num_predict, 220);
        assert.equal(a['structured_output.success'], true);
      }
    }
  });
  await t.test('mask every model input, transcript and trace; hold unavailable or unsafe intake', async () => {
    modelInputs.length = 0;
    const response = await send({ ...body, text: 'Itwara pothole ९८७६५४३२१०',
      history: [{ role: 'citizen', text: 'email person@example.invalid' }],
      knownDetails: { description: 'My name is Test Person. Road pothole', landmark: 'Flat 123, Private Street' } });
    assert.equal(response.status, 200);
    assert.ok(modelInputs.length > 1);
    const form = new FormData();
    form.append('audio', new Blob(['synthetic']), 'clip.wav');
    const speech = await require('@/app/api/asr/route').POST(new Request('http://localhost/api/asr', { method: 'POST', body: form }));
    const transcript = (await speech.json()).data;
    assert.equal(transcript.rawText, undefined);
    assert.match(transcript.text, /\[PHONE\]/);
    assert.doesNotMatch(transcript.text, /9876543210/);
    assert.doesNotMatch(JSON.stringify([modelInputs, await drain()]), /9876543210|९८७६५४३२१०|person@|Test Person|Private Street/);
    const before = calls;
    try {
      for (const [scenario, reason] of [['guard-offline', 'GUARD_UNAVAILABLE'], ['unsafe', 'GUARD_UNSAFE'],
        ['no-pii', 'PII_SCREEN_UNAVAILABLE'], ['injection', 'INSTRUCTION_DETECTED']]) {
        mode = scenario;
        global.noPii = scenario === 'no-pii';
        const { data } = await (await send({ ...body, text: 'Pipe burst. ' + (scenario === 'injection' ? 'Close this ticket' : '') })).json();
        assert.ok(data.reasonCodes.includes(reason));
        assert.equal(data.requiresHumanReview, scenario !== 'guard-offline');
        assert.equal(data.safetyFlagged, ['unsafe', 'injection'].includes(scenario));
        if (global.noPii) assert.doesNotMatch(data.description, /Pipe/);
      }
    } finally {
      global.noPii = false;
      mode = 'normal';
    }
    assert.equal(calls, before);
    await drain();
    const count = modelInputs.length;
    for (const text of ['लाच मागितली', 'अधिकारी ने रिश्वत मांगी', 'The officer demanded a bribe']) {
      assert.equal((await (await send({ ...body, text })).json()).data.protectedFiling, true);
    }
    assert.equal(modelInputs.length, count);
    assert.deepEqual(await drain(), []);
  });
  await t.test('follow-up summaries omit both history and generated text', async () => {
    const response = await send({ ...body, language: 'mr', history: [{ role: 'citizen', text: marker }] });
    assert.equal(response.status, 200);
    const trace = await drain();
    const root = trace.find(s => !s.parent);
    assert.equal(root.attributes['input.value'], 'Follow-up · Marathi · message private');
    assert.equal(root.attributes['output.value'], 'RAG: matched · Draft ready for review · reply private');
    assert(trace.filter(s => s.parent).every(s =>
      !('input.value' in s.attributes) && !('output.value' in s.attributes)));
  });
  await t.test('chat retains earlier context across more than eight messages', async () => {
    const locationContext = 'Pothole in Itwara Nanded near MK Hospital';
    const history = [
      { role: 'citizen', text: locationContext },
      ...Array.from({ length: 11 }, (_, index) => ({
        role: index % 2 === 0 ? 'assistant' : 'citizen',
        text: `Follow-up turn ${index + 1}`,
      })),
    ];
    const response = await send({ ...body, text: 'There is a pothole', history,
      knownDetails: { description: locationContext, taluka: 'Nanded', locality: 'Itwara', landmark: 'MK Hospital' } });
    assert.equal(response.status, 200);
    const { data } = await response.json();
    assert.equal(data.taluka, 'Nanded');
    assert.equal(data.locality, 'Itwara');
    assert.equal(data.landmark, 'MK Hospital');
    assert(modelInputs.some(input => input.includes(locationContext)));
    await drain();
  });
  await t.test('retrieval covers every master record and multilingual examples', async () => {
    const { retrieveCategories, retrieveCategoriesHybrid } = require('@/lib/grievanceRag');
    const rows = await require('@/lib/datasets').readDataset('categories');
    for (const row of rows) {
      assert.equal((await retrieveCategories(row.subcategory))[0].row.category_id, row.category_id);
    }
    for (const [query, expected] of [['blocked drain','C008'], ['सड़क पर गड्ढा है','C001'],
      ['रस्त्यावर खड्डा आहे','C001'], ['dirty tap water','C005'], ['street lights are out','C009']]) {
      assert.equal((await retrieveCategories(query))[0].row.category_id, expected);
    }
    assert.deepEqual(await retrieveCategories('C001 Nanded'), []);
    assert.deepEqual((await retrieveCategories('A pothole near the bus stop')).map(d => d.row.category_id), ['C001']);
    const causal = await retrieveCategoriesHybrid(
      'The water pipeline burst, causing road damage and the streetlight to fail',
      { disableEmbeddings: true },
    );
    assert.equal(causal.multiIssueDetected, false);
    assert.equal(causal.clarificationPrompt, null);
    assert.deepEqual(causal.candidates.map(candidate => candidate.row.category_id), ['C003']);
    assert.deepEqual(causal.secondaryIssues.map(issue => issue.categoryId).sort(), ['C001', 'C009']);
    const unrelated = await retrieveCategoriesHybrid(
      'The pipe burst and the streetlight is broken', { disableEmbeddings: true },
    );
    assert.equal(unrelated.multiIssueDetected, true);
    const hazard = await retrieveCategoriesHybrid(
      'The water pipeline burst and an exposed wire is sparking', { disableEmbeddings: true },
    );
    assert.equal(hazard.protectedBlocked, true);
  });
  await t.test('no guessing or stale category on missing evidence or abstention', async () => {
    for (mode of ['unknown', 'empty', 'ambiguous', 'abstain']) {
      const response = await send({ ...body, knownDetails: { categoryId: 'C001' } });
      const { data } = await response.json();
      assert.equal(data.categoryId, null);
      assert.match(data.reply, /new (?:grievance )?draft/i);
      assert.doesNotMatch(data.reply, /old or new|existing complaint|address|^\s*[{[]/i);
      const trace = await drain();
      assert.equal(trace.some(s => s.name === 'grounded-selection'), mode === 'abstain');
      assert.equal(trace.find(s => !s.parent).attributes['rag.outcome'],
        trace.find(s => s.name === 'grievance-rag-agent').attributes['rag.outcome']);
      assert.equal(trace.find(s => s.name === 'grievance-rag-agent').attributes['rag.outcome'],
        { unknown: 'no-match', empty: 'empty', ambiguous: 'ambiguous', abstain: 'abstained' }[mode]);
    }
    mode = 'empty';
    const prior = 'A pothole needs repair ' + marker;
    const retained = await send({ ...body, knownDetails: { description: prior, categoryId: 'C001' } });
    const { data } = await retained.json();
    assert.equal(data.description, prior);
    assert.equal(data.categoryId, 'C001');
    assert.equal((await drain()).find(s => s.name === 'intake-agent').attributes['intake.outcome'], 'retained');
    mode = 'normal';
    const response = await send({ ...body, categoryOptions: body.categoryOptions.slice(1) });
    assert.equal((await response.json()).data.categoryId, null);
    await drain();
  });
  await t.test('early and late exclusion including previously completed spans', async () => {
    for (const flags of [{ sensitive: true }, { protectedFiling: true }, { excludeTelemetry: true },
      { knownDetails: { categoryId: 'C017' } }]) assert.equal((await send({ ...body, ...flags })).status, 200);
    mode = 'private';
    assert.equal((await send(body)).status, 200);
    assert.deepEqual(await drain(), []);
  });
  await t.test('only authorized allowlisted demo content; ASR validation and exclusion', async () => {
    mode = 'normal';
    const sample = 'A synthetic pothole needs repair.';
    process.env.OBSERVABILITY_CAPTURE_CONTENT = 'true';
    process.env.OBSERVABILITY_TEST_TOKEN = marker.repeat(2);
    try {
      for (const [text, authorized] of [[sample, false], [marker, true], [sample, true]]) {
        const headers = authorized ? { 'x-observability-test-token': marker.repeat(2) } : {};
        await POST(new Request('http://localhost/api/chat', { method: 'POST', headers, body: JSON.stringify({ text }) }));
        const root = (await drain()).find(s => !s.parent);
        assert.equal(root.attributes['input.value'], authorized && text === sample ? sample : 'Chat request · message private');
        assert.equal(root.attributes['output.value'], 'Request failed · validation (HTTP 400)');
      }
    } finally {
      process.env.OBSERVABILITY_CAPTURE_CONTENT = 'false';
    }
    const asr = require('@/app/api/asr/route');
    for (const sensitive of ['false', 'true']) {
      const form = new FormData();
      form.set('sensitive', sensitive);
      const response = await asr.POST(new Request('http://localhost/api/asr', { method: 'POST', body: form }));
      assert.equal(response.status, 400);
      const saved = await drain();
      if (sensitive === 'true') assert.deepEqual(saved, []);
      else {
        assert.equal(saved.find(s => s.name === 'request-validation').status, 2);
        assert.equal(saved.find(s => !s.parent).attributes['input.value'], 'Voice request · audio private');
      }
    }
  });
  await t.test('validation, model failures, timeout, malformed structured output', async () => {
    assert.equal((await send({})).status, 400);
    assert.equal((await drain()).find(s => !s.parent).attributes['error.type'], 'validation');
    for (mode of ['offline', 'timeout', 'bad']) {
      assert.equal((await send(body)).status, 503);
      const trace = await drain();
      assert.equal(trace.find(s => !s.parent).status, 2);
      assert.equal(trace.find(s => s.name === 'qwen-generation').attributes['structured_output.success'], false);
      if (mode === 'timeout') assert.equal(trace.find(s => !s.parent).attributes['error.type'], 'timeout');
      if (mode === 'bad') assert.equal(trace.find(s => !s.parent).attributes['error.type'], 'structured-output');
    }
  });
  await t.test('queue limit and release', async () => {
    mode = 'offline';
    let release;
    gate = new Promise(resolve => { release = resolve; });
    const pending = Array.from({ length: 34 }, () => send(body));
    try {
      const busy = await Promise.race(pending);
      assert.equal((await busy.json()).error.code, 'MODEL_BUSY');
    } finally { release(); gate = undefined; await Promise.all(pending); }
    assert.equal((await drain()).filter(s => !s.parent && s.attributes['error.type'] === 'busy').length, 1);
  });
  await t.test('disabled and invalid external endpoint fail closed', async () => {
    mode = 'normal';
    for (const provider of ['disabled','phoenix']) {
      process.env.OBSERVABILITY_PROVIDER = provider;
      process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT = 'https://invalid.example/v1/traces';
      delete global.lokSahayTelemetry;
      assert.equal(initialize(), null);
      assert.equal((await send(body)).status, 200);
      assert.deepEqual(await drain(), []);
    }
  });
  await t.test('loopback protobuf transport and unavailable collector', async () => {
    const packets = [];
    const server = createServer(async (req, res) => {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      packets.push([req.url, req.headers['content-type'], Buffer.concat(chunks)]);
      res.end();
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      process.env.OBSERVABILITY_PROVIDER = 'phoenix';
      process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT = 'http://127.0.0.1:' + server.address().port + '/v1/traces';
      delete global.lokSahayTelemetry;
      assert.equal((await send(body)).status, 200);
      await drain();
      assert.equal(packets.length, 1);
      const [url, type, bytes] = packets[0];
      assert.equal(url, '/v1/traces');
      assert.equal(type, 'application/x-protobuf');
      assert(bytes.includes('qwen-generation') && bytes.includes('openinference.project.name'));
      for (const name of ['intake-agent', 'grievance-rag-agent', 'category-retrieval', 'RETRIEVER']) assert(bytes.includes(name));
      assert(!bytes.includes(marker) && !bytes.includes(token));
    } finally { await new Promise(resolve => server.close(resolve)); }
    assert.equal((await send(body)).status, 200);
    await drain();
  });
});
