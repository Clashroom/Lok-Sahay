# Local AI observability

[Offline setup](OFFLINE_INSTALLATION.md) · [Demo](OBSERVABILITY_DEMO.md) · [Troubleshooting and rollback](TROUBLESHOOTING.md)

## What was present

This checkout uses Vite/React for the browser (5173), proxying /api to Next 15.5.29 App Router (3001). Both use npm lockfiles. Backend TypeScript 5.8.3 is strict, uses src aliases and has native FFmpeg/ONNX server externals. There was no instrumentation entry point, telemetry helper, parent trace, provider dependency or active Langfuse integration in source/locks. Stale Langfuse packages in a local node_modules are not an integration. No second exporter is registered.

The chat POST validates with Zod, masks some PII, serializes callers through one process-local slot (32 waiting, 90 s queue timeout), then uses the existing combined abort signal and 90 s inference deadline. Two ChatOllama clients use temperature 0, maxRetries 0, numPredict 220 or 128. Up to seven model calls run per request. The intake writer receives citizen turns and the masked draft, not category choices. The grievance RAG agent searches the local [retrieval guide](../Backend/datasets/grievance_retrieval_guide.csv) joined by ID and issue to the [category master](../Backend/datasets/grievance_category_master-BBrN-qEO.csv). Only the resulting complaint description is the retrieval query. The client category IDs limit which result can be applied; client labels and priorities are not evidence. The startup script also makes one direct Ollama warm-up call outside requests; it is intentionally not a citizen trace. Speech recognition is local Indic-Transcribe ONNX, not an LLM. Health checks are not inference.

## Officer case agents

In local backend mode, open the **lok-sahay** project in [Phoenix](http://127.0.0.1:6006) and filter by span kind **AGENT**. These deterministic agents run separately from chat and do not invoke Ollama:

- **duplicate-agent** runs when a standard report is submitted. `agent.linked` is 1 for a match and 0 otherwise. It checks active cases in the same category, taluka and locality using wording and landmarks. New matches must fall within `DUPLICATE_WINDOW_DAYS` (default 14) of the first report. Existing links persist in PostgreSQL after that window expires. Officers can inspect and split reports at `/officer/incidents`.
- **memory-agent** runs at `/officer/cases/:id`. `agent.matches` counts earlier portal, archive and labeled synthetic cases in that category, excluding the current incident. There is no duplicate time limit on memory. Recorded solutions appear first, followed by other related reports. Officers can expand the list to see all matches.

Both are root traces, not children of Intake + RAG. Protected and sensitive filings are excluded. Neither case IDs, complaint text, landmarks, results nor officer notes are sent to Phoenix. A partial closure keeps active reports in progress and is inherited by later duplicates. Final resolution requires an officer; confirmation, reopening and feedback remain per citizen ticket.

## Data flow

```text
Vite -> Next Node POST /api/chat or /api/asr
        -> raw privacy gate, sampling, verified JWT if present
        -> private OpenTelemetry provider + AsyncLocalStorage
           Intake + RAG (CHAIN, rag.outcome shown in Output)
             request-validation
             queue-wait
             location-extraction        -> qwen-generation (LLM)
             taluka-resolution?         -> qwen-generation
             locality-resolution?       -> qwen-generation
             locality-match-validation? -> qwen-generation
             intake-agent (AGENT)       -> description-generation -> qwen-generation
             grievance-rag-agent (AGENT)
               category-retrieval (RETRIEVER)
               grounded-selection?      -> qwen-generation
             response-generation        -> qwen-generation
             response-serialization
           civic-intake-asr (CHAIN) -> validation / speech-transcription (TOOL) / serialization
        -> per-request holding buffer -> final privacy decision
        -> batch -> OTLP HTTP/protobuf 127.0.0.1:6006/v1/traces
        -> Phoenix project lok-sahay -> per-user SQLite
```

Compare **intake-agent** (writing, intake.outcome and intake.description_chars) with **grievance-rag-agent** (routing, rag.query_chars and rag.outcome). The retriever reports retrieval.source, retrieval.document_count and retrieval.top_score (longest matching phrase in tokens, not a probability). Search is local and lexical, not vector-based. Each pipe-separated alias requires all its words after Unicode normalization. Update the guide alongside master changes and restart the backend to rebuild the in-memory index.

Zero results (empty/no-match) or more than three records (ambiguous) skip selection. Results across category groups also skip selection unless the description signals a correction, such as “rather than”. Otherwise Qwen can return only a retrieved ID or none (abstained). An ID absent from the form is unavailable. Only a matched master row populates the category; the UI resolves the group, subcategory, department, default priority and SLA via its category list. No description, document text, selected ID or candidate list is exported. Even a restricted candidate suppresses the entire trace.

Branches are recorded only when executed. A failed operation can short-circuit later stages. The route clock starts before body parsing; child validation measures schema validation, not upload time. Explicit parent contexts are rooted at ROOT_CONTEXT; untrusted incoming trace headers/baggage are not joined. Process-global initialization survives module reloads. The provider is private, not a global Next/HTTP tracer. No automatic prompt instrumentation or duplicate model wrapper. The LangChain callback starts at chat model start and extracts only numeric usage/timing before Zod transforms the result. It records the callback end time and waits for parse outcome to mark structured success. No second invocation. Service/project are resource attributes. There is no cross-machine propagation.

Boundaries: 64 spans per request (overflow suppresses that trace), 2,048 ended spans queued per process, batches of 128 every second, two-second HTTP deadline, no retry/disk spool. Overload, receiver downtime and abrupt exits can lose data. Flush on normal beforeExit and best effort on signals already managed by Next. The exporter uses the official OTel protobuf serializer with direct Node HTTP, no redirects, inherited OTLP headers, cookies, credentials or proxy. Endpoint restricted to numeric IPv4 loopback and /v1/traces. Invalid settings disable export. No cloud fallback.

## Configuration

Use the observability block in [Backend/.env.example](../Backend/.env.example) in the backend environment; restart after changing it. Existing env files are not modified. Omitted OBSERVABILITY_ENABLED is off. Set true and use exactly phoenix (default), console (local JSON), or disabled. Keep console output out of external log collectors. OBSERVABILITY_SAMPLE_RATE is a per-request probability 0–1. OBSERVABILITY_DEBUG emits only fixed diagnostic messages. OTEL_SERVICE_NAME and OBSERVABILITY_PROJECT default to lok-sahay-nextjs and lok-sahay. OTEL_EXPORTER_OTLP_TRACES_PROTOCOL must be http/protobuf. NEXT_TELEMETRY_DISABLED=1 is set in startup scripts. Next registration disables automatic LangChain/LangSmith tracing and verbose handlers. Do not inject other tracing agents or log request bodies in infrastructure.

Pinned direct additions: @opentelemetry/api 1.9.1, @opentelemetry/resources and @opentelemetry/sdk-trace-base 2.12.2, @opentelemetry/otlp-transformer 0.223.3. OpenInference semantic keys are emitted directly. Locked transitive additions: @opentelemetry/core, sdk-trace and sdk-metrics 2.12.2, api-logs and sdk-logs 0.223.3, semantic-conventions 1.45.0. Existing @langchain/core 1.5.6 and @langchain/ollama 1.3.2 unchanged. Phoenix preparation pin: arize-phoenix 12.0.0 (verified locally; see [test results](TROUBLESHOOTING.md) for the installed versions). See lockfiles and generated bundle manifest for full closures.

## Privacy and operations

- Top-level protectedFiling, sensitive, excludeTelemetry, anonymous, identity hiding flags, knownDetails/history flags and matching opt-out headers (X-Exclude-Telemetry, X-Protected-Filing, X-Sensitive) suppress collection before validation. Multipart ASR supports the same flag names. Frontend sends opt-out and a random per-draft session, retaining opt-out once marked until reset. Other clients must also mark protected traffic. No automatic detection of arbitrary sensitive prose. The server additionally checks known and newly selected categories against the backend CSV; unknown categories or lookup errors suppress export. Late-sensitive classifications discard all held spans and disable subsequent model callbacks. Already completed earlier requests cannot be retroactively suppressed.
- Identity: only verified HS256 session-cookie subjects; no caller-supplied user IDs. Session comes from X-Session-Id and is not authorization. Domain-separated HMAC-SHA256 uses an independent OBSERVABILITY_HASH_KEY of at least 32 characters, or an ephemeral process key. Rotate to break linkage. Without a key, restarts may split histories.
- Only fixed names, operational labels, IDs, status categories and numeric measurements are sent. No generic attribute bags, exception events, stack traces, prompts, replies, transcripts, addresses or category selections. Original application masking remains. Root input.value and output.value contain fixed summaries of turn type, language and draft status or failure, not conversation transcripts. Only the authorized test input can replace the summary. It requires OBSERVABILITY_CAPTURE_CONTENT=true, an independent secret OBSERVABILITY_TEST_TOKEN (32+ characters), matching X-Observability-Test-Token header and the exact literal “A synthetic pothole needs repair.” No other text or output capture exists. Never distribute the token to browser clients.
- Use a restricted Windows account; loopback is not authentication. Keep the data directory off shared drives, public roots, syncing and backup services unless explicitly protected. SQLite is not encrypted by this integration. Use OS disk protection. No automatic expiry is promised. Set a retention interval under local policy, review regularly and remove expired projects via supported Phoenix controls. For full deletion stop writers and Phoenix, verify the path, then delete only %LOCALAPPDATA%\Lok-Sahay\Observability\phoenix including SQLite sidecars and logs; purge any copies under the same policy. Restart for an empty store.

## Dashboard interpretation

Phoenix's trace tree, span IDs, parent relationships, timestamps, duration, status and OpenInference LLM/token fields are primary. Session grouping depends on the UI version; inspect session.id on roots if a sessions view is unavailable. Model name/provider and llm.invocation_parameters identify model settings. Custom fields (not promised dashboard charts): request.id, http.route, http.response.status_code, language, queue.wait_ms, llm.invocation_count, llm.retry_count, structured_output.success, error.type, ollama.{load,prompt_eval,eval,total}_duration_ms and ollama.tokens_per_second. Inspect attributes or query local spans. Ollama nanoseconds divide by 1e6 for ms; output tokens × 1e9 / positive eval_duration for decoding throughput. Prefer prompt_eval_count/eval_count, otherwise use usage_metadata. No invented TTFT, cost, retrieval, accuracy, retries beyond the configured zero, or evaluations. Count speech tool spans for invocation counts. Durations of nested spans overlap; do not sum parents and children.

## Change inventory

New backend files: [instrumentation](../Backend/src/instrumentation.ts), [telemetry modules](../Backend/src/lib/telemetry/) (config, privacy, provider, tracing, langchain), [offline requirement](../Backend/offline/requirements.txt), [scripts](../Backend/scripts/observability/) (common, prepare-offline-bundle, install-offline, start-app, start-phoenix, stop-phoenix, verify-observability, test-tracing tracing.test.cjs and phoenix_http.py), and these four guides. Modified root ignore rules, backend package.json/package-lock.json, .env.example, chat and ASR routes, ASR engine logging, and frontend IntakePage. No database migration, model changes or new dashboard.
