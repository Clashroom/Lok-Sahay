const assert = require('node:assert/strict');
const { test } = require('node:test');
const { registerHooks } = require('node:module');
const { readFileSync, existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const ts = require('typescript');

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
    if (url.endsWith('/presidio.ts')) {
      return { shortCircuit: true, format: 'commonjs', source: 'exports.redactNames = async values => values;' };
    }
    return {
      shortCircuit: true,
      format: 'commonjs',
      source: ts.transpileModule(
        readFileSync(new URL(url), 'utf8'),
        { compilerOptions: { esModuleInterop: true, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
      ).outputText,
    };
  },
});

Object.assign(process.env, {
  DATABASE_URL: '',
  ASR_PRELOAD: 'false',
  WHATSAPP_PROVIDER: 'disabled',
  NEXT_RUNTIME: 'nodejs',
  OBSERVABILITY_ENABLED: 'false',
  OLLAMA_BASE_URL: 'http://127.0.0.1:11434',
  CHAT_MODEL: 'qwen3.5:2b',
  AUTH_JWT_SECRET: 'synthetic-test-only-key-not-for-production',
});

let mockResponder = () => ({});
const llmStages = [];
const conversationalInputs = [];

global.fetch = async (url, init) => {
  assert.equal(String(url), 'http://127.0.0.1:11434/api/chat');
  const params = JSON.parse(init.body);
  if (params.model === 'llama-guard3:1b') {
    return Response.json({ message: { content: 'safe' } });
  }
  const props = params.format?.properties ?? {};
  const result = mockResponder(props, params);
  llmStages.push(Object.keys(props));
  if ('reply' in props && Object.keys(props).length === 1) {
    conversationalInputs.push(JSON.parse(params.messages.at(-1).content));
  }
  return new Response(JSON.stringify({
    model: params.model,
    done: true,
    done_reason: 'stop',
    message: { role: 'assistant', content: JSON.stringify(result) },
  }) + '\n');
};

const policy = require('@/lib/livePolicy');
const { POST } = require('@/app/api/chat/route');

const basePayload = {
  language: 'en',
  talukaOptions: ['Nanded', 'Kandhar'],
  localityOptions: [
    { id: '1', taluka: 'Nanded', locality: 'Vazirabad' },
    { id: '2', taluka: 'Kandhar', locality: 'Bahadarpura' },
  ],
  categoryOptions: [
    { id: 'C001', category: 'Roads and Infrastructure', subcategory: 'Potholes / damaged roads', department: 'Road Inspection Cell', defaultPriority: 'HIGH' },
    { id: 'C002', category: 'Roads and Infrastructure', subcategory: 'Footpath / sidewalk damage', department: 'Public Works Department', defaultPriority: 'MEDIUM' },
    { id: 'C009', category: 'Street Lighting and Electricity', subcategory: 'Streetlight not working', department: 'Electricity Distribution Department', defaultPriority: 'MEDIUM' },
  ],
};

async function callChat(overrides) {
  const res = await POST(new Request('http://localhost/api/chat', {
    method: 'POST',
    body: JSON.stringify({ ...basePayload, ...overrides }),
  }));
  assert.equal(res.status, 200);
  return (await res.json()).data;
}

test('adaptive multi-turn policy extraction, questioning, validation, and give-up', async t => {
  const v2 = await policy.loadSnapshot('V2');
  const v4 = await policy.loadSnapshot('V4');
  let activeSnapshot = v4;
  t.mock.method(policy, 'activePolicy', async () => activeSnapshot);

  t.afterEach(() => {
    llmStages.length = 0;
    conversationalInputs.length = 0;
    activeSnapshot = v4;
  });

  await t.test('extracts partial info over multiple turns and fills all V4 policy fields', async () => {
    mockResponder = (props, params) => {
      const userMsg = params.messages.at(-1).content;
      if ('localityPhrase' in props) {
        return userMsg.includes('Vazirabad')
          ? { localityPhrase: 'Vazirabad', talukaPhrase: null, landmark: null }
          : { localityPhrase: null, talukaPhrase: null, landmark: 'Civil Hospital' };
      }
      if ('localityId' in props) return { localityId: '1' };
      if ('isPlausibleLocalityMatch' in props) return { isPlausibleLocalityMatch: true };
      if ('description' in props) {
        return userMsg.includes('Civil Hospital')
          ? { action: 'update', description: 'There is a deep pothole in Vazirabad near Civil Hospital blocking traffic for 5 days.' }
          : { action: 'update', description: 'There is a deep pothole in Vazirabad.' };
      }
      if ('categoryId' in props) return { categoryId: 'C001' };
      if ('access_blocked' in props && 'days_seen' in props) {
        return userMsg.includes('Civil Hospital')
          ? { landmark: 'Civil Hospital', access_blocked: true, days_seen: 5, priorityMention: 'none', cannotProvideFields: [], asksQuestion: false }
          : { landmark: null, access_blocked: null, days_seen: null, priorityMention: 'none', cannotProvideFields: [], asksQuestion: false };
      }
      if ('reply' in props) {
        const ctx = JSON.parse(userMsg);
        return ctx.nextToAsk
          ? { reply: `Please share: ${ctx.nextToAsk.prompt ?? ctx.nextToAsk.target}` }
          : { reply: 'Your draft is complete and ready to review below.' };
      }
      return {};
    };

    const turn1 = await callChat({ text: 'There is a deep pothole in Vazirabad' });
    assert.equal(turn1.policyVersion, 'V4');
    assert.equal(turn1.categoryId, 'C001');
    assert.equal(turn1.taluka, 'Nanded');
    assert.equal(turn1.locality, 'Vazirabad');
    assert.equal(turn1.lastAskedField, 'landmark');
    assert.deepEqual(turn1.missingFields, ['landmark', 'access_blocked', 'days_seen']);
    assert.match(turn1.reply, /Nearest public landmark/);

    const turn2 = await callChat({
      text: 'Near Civil Hospital, access is blocked for 5 days',
      knownDetails: {
        description: turn1.description,
        categoryId: turn1.categoryId,
        taluka: turn1.taluka,
        locality: turn1.locality,
        answers: turn1.answers,
        skippedFields: turn1.skippedFields,
        askedCounts: turn1.askedCounts,
        lastAskedField: turn1.lastAskedField,
      },
      history: [
        { role: 'citizen', text: 'There is a deep pothole in Vazirabad' },
        { role: 'assistant', text: turn1.reply },
      ],
    });
    assert.equal(turn2.landmark, 'Civil Hospital');
    assert.deepEqual(turn2.answers, { access_blocked: true, days_seen: 5 });
    assert.deepEqual(turn2.missingFields, []);
    assert.equal(turn2.lastAskedField, null);
    assert.match(turn2.reply, /ready to review/i);
  });

  await t.test('answers citizen questions without corrupting description or prematurely giving up', async () => {
    mockResponder = (props) => {
      if ('localityPhrase' in props) return { localityPhrase: null, talukaPhrase: null, landmark: null };
      if ('description' in props) return { action: 'unchanged', description: '' };
      if ('categoryId' in props) return { categoryId: 'C002' };
      if ('affected_sites' in props) {
        return { affected_sites: null, days_seen: null, priorityMention: 'none', cannotProvideFields: [], asksQuestion: true };
      }
      if ('reply' in props) {
        return { reply: 'Site count helps Public Works plan repairs. How many sites are affected (1–100)?' };
      }
      return {};
    };

    const existingDesc = 'Sidewalk tiles are broken in Vazirabad.';
    const res = await callChat({
      text: 'Why do you need to know how many sites are affected?',
      knownDetails: {
        description: existingDesc,
        categoryId: 'C002',
        taluka: 'Nanded',
        locality: 'Vazirabad',
        askedCounts: { affected_sites: 1 },
        lastAskedField: 'affected_sites',
      },
      history: [
        { role: 'citizen', text: existingDesc },
        { role: 'assistant', text: 'How many sites are affected? (1–100)' },
      ],
    });
    assert.equal(res.description, existingDesc);
    assert.equal(res.lastAskedField, 'affected_sites');
    assert.equal(res.askedCounts.affected_sites, 2);
    assert.deepEqual(res.skippedFields, []);
    assert.match(res.reply, /Site count helps/);
  });

  await t.test('enforces V4 vs V2 field constraints and handles explicit skip + move to next question', async () => {
    // 250 is invalid under V4 (1..100) for C002 affected_sites
    mockResponder = (props) => {
      if ('localityPhrase' in props) return { localityPhrase: null, talukaPhrase: null, landmark: null };
      if ('description' in props) return { action: 'unchanged', description: '' };
      if ('categoryId' in props) return { categoryId: 'C002' };
      if ('affected_sites' in props) {
        return { affected_sites: 250, days_seen: null, priorityMention: 'none', cannotProvideFields: [], asksQuestion: false };
      }
      if ('reply' in props) {
        return { reply: 'Please enter a number between 1 and 100 for affected sites.' };
      }
      return {};
    };

    const v4Invalid = await callChat({
      text: '250',
      knownDetails: {
        description: 'Broken footpath in Vazirabad.',
        categoryId: 'C002',
        taluka: 'Nanded',
        locality: 'Vazirabad',
        askedCounts: { affected_sites: 1 },
        lastAskedField: 'affected_sites',
      },
      history: [
        { role: 'citizen', text: 'Broken footpath in Vazirabad.' },
        { role: 'assistant', text: 'How many sites are affected?' },
      ],
    });
    assert.deepEqual(v4Invalid.answers, {});
    assert.ok(conversationalInputs.at(-1).invalidAnswer);
    assert.equal(conversationalInputs.at(-1).invalidAnswer.allowedConstraint, '1–100');
    assert.equal(v4Invalid.lastAskedField, 'affected_sites');

    // Same 250 IS valid under V2 (1..500)
    activeSnapshot = v2;
    const v2Valid = await callChat({
      text: '250',
      knownDetails: {
        description: 'Broken footpath in Vazirabad.',
        categoryId: 'C002',
        taluka: 'Nanded',
        locality: 'Vazirabad',
        askedCounts: { affected_sites: 1 },
        lastAskedField: 'affected_sites',
      },
      history: [
        { role: 'citizen', text: 'Broken footpath in Vazirabad.' },
        { role: 'assistant', text: 'How many sites are affected?' },
      ],
    });
    assert.equal(v2Valid.answers.affected_sites, 250);
    assert.equal(v2Valid.lastAskedField, null);

    // Explicit skip under V4 advances from affected_sites to days_seen
    activeSnapshot = v4;
    mockResponder = (props) => {
      if ('localityPhrase' in props) return { localityPhrase: null, talukaPhrase: null, landmark: null };
      if ('description' in props) return { action: 'unchanged', description: '' };
      if ('categoryId' in props) return { categoryId: 'C002' };
      if ('affected_sites' in props) {
        return { affected_sites: null, days_seen: null, priorityMention: 'none', cannotProvideFields: ['affected_sites'], asksQuestion: false };
      }
      if ('reply' in props) return { reply: 'Skipped affected sites. How many days has it persisted? (1–365)' };
      return {};
    };

    const skipped = await callChat({
      text: "I don't know, skip this",
      knownDetails: {
        description: 'Broken footpath in Vazirabad.',
        categoryId: 'C002',
        taluka: 'Nanded',
        locality: 'Vazirabad',
        askedCounts: { affected_sites: 2 },
        lastAskedField: 'affected_sites',
      },
      history: [
        { role: 'citizen', text: 'Broken footpath in Vazirabad.' },
        { role: 'assistant', text: 'How many sites are affected?' },
      ],
    });
    assert.deepEqual(skipped.skippedFields, ['affected_sites']);
    assert.equal(skipped.lastAskedField, 'days_seen');
    assert.equal(skipped.nextQuestion.field_id, 'days_seen');
  });

  await t.test('gives up gracefully after repeated failed attempts on a core field like locality', async () => {
    mockResponder = (props) => {
      if ('localityPhrase' in props) return { localityPhrase: null, talukaPhrase: null, landmark: null };
      if ('description' in props) return { action: 'unchanged', description: '' };
      if ('categoryId' in props) return { categoryId: 'C009' };
      if ('landmark' in props) {
        return { landmark: null, access_blocked: null, priorityMention: 'none', cannotProvideFields: [], asksQuestion: false };
      }
      if ('reply' in props) {
        return { reply: 'No problem — please choose your locality in the Draft Details panel on the right.' };
      }
      return {};
    };

    const res = await callChat({
      text: 'somewhere near the outskirts, really unsure',
      knownDetails: {
        description: 'Streetlight is not working.',
        categoryId: 'C009',
        taluka: 'Nanded',
        askedCounts: { locality: 2 },
        lastAskedField: 'locality',
      },
      history: [
        { role: 'citizen', text: 'Streetlight is not working.' },
        { role: 'assistant', text: 'Which neighborhood or locality is affected?' },
      ],
    });
    assert.ok(res.skippedFields.includes('locality'));
    // Under V4 C009, skipping locality moves on to the next unskipped field (landmark) instead of re-asking locality.
    assert.equal(res.lastAskedField, 'landmark');
    assert.deepEqual(conversationalInputs.at(-1).newlySkippedFields, ['locality']);

    // When remaining policy fields are already answered/skipped, giving up on locality stops questioning.
    const finishedRes = await callChat({
      text: 'really unsure about the area',
      knownDetails: {
        description: 'Streetlight is not working.',
        categoryId: 'C009',
        taluka: 'Nanded',
        skippedFields: ['landmark', 'access_blocked'],
        askedCounts: { locality: 2 },
        lastAskedField: 'locality',
      },
      history: [
        { role: 'citizen', text: 'Streetlight is not working.' },
        { role: 'assistant', text: 'Which neighborhood or locality is affected?' },
      ],
    });
    assert.ok(finishedRes.skippedFields.includes('locality'));
    assert.equal(finishedRes.lastAskedField, null);
    assert.equal(conversationalInputs.at(-1).gaveUpCoreFields, true);
  });

  await t.test('resolves localities across talukas even when frontend defaulted taluka to Nanded', async () => {
    mockResponder = (props) => {
      if ('localityPhrase' in props) return { localityPhrase: 'Bahadarpura', talukaPhrase: null, landmark: null };
      if ('localityId' in props) return { localityId: '2' };
      if ('isPlausibleLocalityMatch' in props) return { isPlausibleLocalityMatch: true };
      if ('description' in props) return { action: 'update', description: 'Potholes in Bahadarpura.' };
      if ('categoryId' in props) return { categoryId: 'C001' };
      if ('landmark' in props) return { landmark: null, access_blocked: null, days_seen: null, priorityMention: 'none', cannotProvideFields: [], asksQuestion: false };
      if ('reply' in props) return { reply: 'Got Bahadarpura, Kandhar. What is the nearest public landmark?' };
      return {};
    };

    const res = await callChat({
      text: 'Potholes in Bahadarpura',
      knownDetails: { taluka: 'Nanded' },
    });
    assert.equal(res.taluka, 'Kandhar');
    assert.equal(res.locality, 'Bahadarpura');
  });

  await t.test('complies dynamically with arbitrary future policy version fields', async () => {
    activeSnapshot = {
      ...v4,
      version: 'V5',
      fields: [
        ...v4.fields,
        { field_id: 'severity_score', prompt: 'Rate severity from 1 to 10', type: 'integer', constraint: '1..10' },
        { field_id: 'surface_type', prompt: 'Road surface type', type: 'enum', constraint: 'asphalt|concrete|unpaved' },
      ],
      categories: v4.categories.map(c =>
        c.category_id === 'C001' ? { ...c, required_fields: 'severity_score|surface_type' } : c,
      ),
    };

    mockResponder = (props) => {
      if ('localityPhrase' in props) return { localityPhrase: 'Vazirabad', talukaPhrase: null, landmark: null };
      if ('localityId' in props) return { localityId: '1' };
      if ('isPlausibleLocalityMatch' in props) return { isPlausibleLocalityMatch: true };
      if ('description' in props) return { action: 'update', description: 'Pothole on concrete road in Vazirabad.' };
      if ('categoryId' in props) return { categoryId: 'C001' };
      if ('severity_score' in props && 'surface_type' in props) {
        return { severity_score: null, surface_type: 'concrete', priorityMention: 'HIGH', cannotProvideFields: [], asksQuestion: false };
      }
      if ('reply' in props) {
        const latest = conversationalInputs.at(-1);
        return { reply: `Saved surface_type=${latest.draft.filledPolicyFields[0]?.answer}. ${latest.nextToAsk.prompt}` };
      }
      return {};
    };

    const res = await callChat({
      text: 'Urgent pothole on the concrete road in Vazirabad',
      knownDetails: { taluka: 'Nanded' },
    });
    assert.equal(res.policyVersion, 'V5');
    assert.deepEqual(res.answers, { surface_type: 'concrete' });
    assert.equal(res.priority, 'HIGH');
    assert.deepEqual(res.missingFields, ['severity_score']);
    assert.equal(res.lastAskedField, 'severity_score');
    assert.equal(res.nextQuestion.constraint, '1..10');
    assert.match(res.reply, /Rate severity from 1 to 10/);
  });

  await t.test('keeps Lok Sahay intros and locality examples unmasked while still masking real PII', async () => {
    const { sanitizeAssistantReply } = require('@/lib/intakeChat');
    const cleanedIntro = sanitizeAssistantReply(
      'Hi there! I am Lok Sahay, your Nanded district grievance intake assistant. Examples: (e.g., CIDCO, [Itwara], or [Taroda]). Please do not include a house number.',
      'en',
      ['CIDCO', 'Itwara', 'Taroda', 'Shivaji Nagar', 'Vazirabad'],
    );
    assert.doesNotMatch(cleanedIntro, /private detail omitted/i);
    assert.match(cleanedIntro, /I am Lok Sahay/);
    assert.match(cleanedIntro, /CIDCO, Itwara, or Taroda/);
    assert.match(cleanedIntro, /house number/);

    const cleanedPii = sanitizeAssistantReply(
      'Contact citizen@example.com or 9876543210, Aadhaar 1234 5678 9012, Flat 12 Station Road, my name is Test Person.',
      'en',
      ['CIDCO'],
    );
    assert.doesNotMatch(cleanedPii, /citizen@example\.com|9876543210|1234 5678 9012|Flat 12|Test Person/);
    assert.match(cleanedPii, /private detail omitted/);
  });

  await t.test('matches spacing variants like Shivajinagar, suggests real categories for power cut, and accepts explicit choice', async () => {
    const powerBase = {
      localityOptions: [
        { id: '1', taluka: 'Nanded', locality: 'CIDCO' },
        { id: '2', taluka: 'Nanded', locality: 'Itwara' },
        { id: '3', taluka: 'Nanded', locality: 'Shivaji Nagar' },
        { id: '4', taluka: 'Nanded', locality: 'Taroda' },
      ],
      categoryOptions: [
        ...basePayload.categoryOptions,
        { id: 'C010', category: 'Street Lighting and Electricity', subcategory: 'Exposed wire / electrical hazard', department: 'Electricity Distribution Department', defaultPriority: 'CRITICAL' },
      ],
    };

    mockResponder = (props, params) => {
      const userMsg = params.messages.at(-1).content;
      if ('localityPhrase' in props) {
        return userMsg.includes('Shivajinagar')
          ? { localityPhrase: 'Shivajinagar', talukaPhrase: 'Nanded', landmark: null }
          : { localityPhrase: null, talukaPhrase: null, landmark: null };
      }
      if ('description' in props) {
        return userMsg.includes('power cut')
          ? { action: 'update', description: 'Power cut lasting 36 hours in Shivajinagar, Nanded.' }
          : { action: 'unchanged', description: '' };
      }
      if ('priorityMention' in props) {
        return { priorityMention: 'none', cannotProvideFields: [], asksQuestion: false, landmark: null, access_blocked: null };
      }
      if ('reply' in props) {
        return { reply: 'Hi there! I am Lok Sahay. Please check Shivaji Nagar and choose a closest category.' };
      }
      return {};
    };

    const turn1 = await callChat({
      ...powerBase,
      text: 'There is a power cut lasting 36 hours in Shivajinagar, Nanded',
      knownDetails: { taluka: 'Nanded' },
    });
    assert.equal(turn1.locality, 'Shivaji Nagar');
    assert.equal(turn1.taluka, 'Nanded');
    assert.equal(turn1.categoryId, null);
    assert.deepEqual(turn1.suggestedCategories.map((c) => c.id), ['C009', 'C010']);
    assert.doesNotMatch(turn1.reply, /private detail omitted/i);
    assert.match(turn1.reply, /I am Lok Sahay/);

    // Explicit selection fills categoryId automatically.
    const turn2 = await callChat({
      ...powerBase,
      text: 'Streetlight not working (C009)',
      knownDetails: {
        description: turn1.description,
        taluka: turn1.taluka,
        locality: turn1.locality,
        lastAskedField: turn1.lastAskedField,
        askedCounts: turn1.askedCounts,
      },
      history: [
        { role: 'citizen', text: 'There is a power cut lasting 36 hours in Shivajinagar, Nanded' },
        { role: 'assistant', text: turn1.reply },
      ],
    });
    assert.equal(turn2.categoryId, 'C009');
    assert.deepEqual(turn2.suggestedCategories, []);
  });

  await t.test('confidently picks explicit category on Turn 1, auto-picks closest routine category on skip/delegation, and collects optional landmark + priority', async () => {
    const v1 = await policy.loadSnapshot('V1');
    activeSnapshot = v1;

    const fullCats = [
      ...basePayload.categoryOptions,
      { id: 'C010', category: 'Street Lighting and Electricity', subcategory: 'Exposed wire / electrical hazard', department: 'Electricity Distribution Department', defaultPriority: 'CRITICAL' },
      { id: 'C028', category: 'District Coordination', subcategory: 'Complaint routed to wrong department', department: 'District Grievance Coordination Cell', defaultPriority: 'LOW' },
    ];
    const fullLocs = [
      { id: '1', taluka: 'Nanded', locality: 'Shivaji Nagar' },
      { id: '2', taluka: 'Nanded', locality: 'Vazirabad' },
    ];

    // 1. Explicit subcategory phrase on Turn 1 fills categoryId immediately without confirmation, then asks optional landmark -> priority.
    mockResponder = (props, params) => {
      const userMsg = params.messages.at(-1).content;
      if ('localityPhrase' in props) {
        return userMsg.includes('Civil Hospital')
          ? { localityPhrase: null, talukaPhrase: null, landmark: 'Opposite Civil Hospital' }
          : { localityPhrase: 'Shivajinagar', talukaPhrase: null, landmark: null };
      }
      if ('description' in props) {
        return userMsg.includes('streetlight')
          ? { action: 'update', description: 'Streetlight not working in Shivaji Nagar.' }
          : { action: 'unchanged', description: '' };
      }
      if ('categoryId' in props) return { categoryId: 'none' }; // Even if LLM selector abstains, explicit phrase matches!
      if ('priorityMention' in props) {
        return {
          landmark: userMsg.includes('Civil Hospital') ? 'Opposite Civil Hospital' : null,
          priorityMention: 'none',
          cannotProvideFields: [],
          asksQuestion: false,
        };
      }
      if ('reply' in props) {
        const ctx = JSON.parse(userMsg);
        return { reply: ctx.nextToAsk ? `Next: ${ctx.nextToAsk.target}` : 'All done and ready to submit.' };
      }
      return {};
    };

    const s1 = await callChat({
      collectOptionalDetails: true,
      categoryOptions: fullCats,
      localityOptions: fullLocs,
      text: 'Please log a complaint for streetlight not working in Shivajinagar',
    });
    assert.equal(s1.categoryId, 'C009');
    assert.equal(s1.locality, 'Shivaji Nagar');
    assert.equal(s1.lastAskedField, 'landmark');
    assert.equal(s1.reply, 'Next: landmark');

    const s2 = await callChat({
      collectOptionalDetails: true,
      categoryOptions: fullCats,
      localityOptions: fullLocs,
      text: 'Opposite Civil Hospital',
      knownDetails: {
        description: s1.description,
        categoryId: s1.categoryId,
        taluka: s1.taluka,
        locality: s1.locality,
        priority: s1.priority,
        priorityConfirmed: s1.priorityConfirmed,
        skippedFields: s1.skippedFields,
        askedCounts: s1.askedCounts,
        lastAskedField: s1.lastAskedField,
      },
      history: [
        { role: 'citizen', text: 'Please log a complaint for streetlight not working in Shivajinagar' },
        { role: 'assistant', text: s1.reply },
      ],
    });
    assert.equal(s2.landmark, 'Opposite Civil Hospital');
    assert.equal(s2.lastAskedField, 'priority');

    const s3 = await callChat({
      collectOptionalDetails: true,
      categoryOptions: fullCats,
      localityOptions: fullLocs,
      text: 'High',
      knownDetails: {
        description: s2.description,
        categoryId: s2.categoryId,
        taluka: s2.taluka,
        locality: s2.locality,
        landmark: s2.landmark,
        priority: s2.priority,
        priorityConfirmed: s2.priorityConfirmed,
        skippedFields: s2.skippedFields,
        askedCounts: s2.askedCounts,
        lastAskedField: s2.lastAskedField,
      },
      history: [
        { role: 'citizen', text: 'Opposite Civil Hospital' },
        { role: 'assistant', text: s2.reply },
      ],
    });
    assert.equal(s3.priority, 'HIGH');
    assert.equal(s3.priorityConfirmed, true);
    assert.equal(s3.lastAskedField, null);

    // 2. When user says "skip" after power cut has no exact category, auto-select closest routine C009 (never C010) and flag review.
    const autoPower = await callChat({
      collectOptionalDetails: true,
      categoryOptions: fullCats,
      localityOptions: fullLocs,
      text: 'skip',
      knownDetails: {
        description: 'Power cut lasting 36 hours in Shivaji Nagar.',
        taluka: 'Nanded',
        locality: 'Shivaji Nagar',
        lastAskedField: 'category',
        askedCounts: { category: 1 },
      },
      history: [
        { role: 'citizen', text: 'Power cut lasting 36 hours in Shivaji Nagar.' },
        { role: 'assistant', text: 'Which category fits best?' },
      ],
    });
    assert.equal(autoPower.categoryId, 'C009');
    assert.equal(autoPower.categoryAutoSelected, true);
    assert.equal(autoPower.requiresHumanReview, true);
    assert.ok(!autoPower.skippedFields.includes('category'));
    assert.equal(autoPower.lastAskedField, 'landmark');

    // 3. Generic fallback to C028 when no topic matches and user delegates choice.
    const genericFallback = await callChat({
      collectOptionalDetails: true,
      categoryOptions: fullCats,
      localityOptions: fullLocs,
      text: 'You choose the closest category',
      knownDetails: {
        description: 'Strange civic noise issue near the square.',
        taluka: 'Nanded',
        locality: 'Vazirabad',
        lastAskedField: 'category',
        askedCounts: { category: 1 },
      },
      history: [
        { role: 'citizen', text: 'Strange civic noise issue near the square.' },
        { role: 'assistant', text: 'Please clarify the service.' },
      ],
    });
    assert.equal(genericFallback.categoryId, 'C028');
    assert.equal(genericFallback.categoryAutoSelected, true);
    assert.equal(genericFallback.requiresHumanReview, true);
  });
});
