# Local Phoenix walkthrough

Use only synthetic data on an isolated workstation. Follow [installation and launch](OFFLINE_INSTALLATION.md) once. In separate PowerShell terminals at the repo root:

```powershell
# Terminal 1
$env:OBSERVABILITY_ENABLED='true'
$env:OBSERVABILITY_PROVIDER='phoenix'
$env:OBSERVABILITY_SAMPLE_RATE='1'
$env:OBSERVABILITY_CAPTURE_CONTENT='false'
.\Backend\scripts\observability\start-phoenix.ps1
.\Backend\scripts\observability\start-app.ps1
```

```powershell
# Terminal 2 (optional browser intake)
.\Backend\scripts\observability\start-app.ps1 -Frontend
```

```powershell
# Terminal 3
$obs = '.\Backend\scripts\observability'
& "$obs\verify-observability.ps1" -Ingestion
& "$obs\test-tracing.ps1" -Live -Language hi
& "$obs\test-tracing.ps1" -Live -Language mr
```

1. Explain that the first request says “A synthetic pothole needs repair.” The other two use Hindi and Marathi equivalents. Alternatively, in the intake UI enter “There is a pothole in Demo Colony in Nanded.” Do not submit a real filing. Available locality options and model choices determine which resolution steps run.
2. Open http://localhost:6006, choose **lok-sahay → Traces**, and refresh after a few seconds. New chat rows are named **Intake + RAG**. The Output column starts with the retrieval outcome (e.g. **RAG: matched**). Older rows retain **civic-intake-chat**. Click the expand arrow beside a row or use **Spans** to see individual agents. No citizen text should appear.
3. Expand the root. Compare **intake-agent** → **description-generation** → **qwen-generation** (writes the description) with **grievance-rag-agent** → **category-retrieval** and **grounded-selection** → **qwen-generation** (selects only from matches). Compare intake.description_chars with rag.query_chars, then inspect retrieval.document_count, retrieval.top_score and rag.outcome. Try a fresh draft with “Hello” to see the empty path without a selection call. No complaint text or category IDs appear in the spans.
4. Select an LLM span. Inspect model, duration, prompt/completion/total tokens and structured_output.success. Compare ollama.load_duration_ms with ollama.eval_duration_ms where supplied. The longest child on the critical path is the first place to investigate. Do not double-count a chain and its nested generation.
5. Run the safe failure below. Expect HTTP 400 and a validation error root with no model spans. There is no need to stop Ollama or induce a real outage.
6. Wait for batching, note the root count, then run the protected and sensitive cases separately. Each still uses the model but must add **zero** spans. Run one ordinary request as a positive control. Use an idle server with sampling at 1.
7. Disconnect external connectivity while retaining loopback. Repeat the control, refresh Phoenix and show the new trace. Inspect local listener addresses. Restart Phoenix as described in the installation guide and locate the same trace ID. Do not claim an offline or persistence demonstration without performing these checks.

```powershell
& "$obs\test-tracing.ps1" -Live -Invalid
& "$obs\test-tracing.ps1" -Live -Protected
& "$obs\test-tracing.ps1" -Live -Sensitive
& "$obs\test-tracing.ps1" -Live
Get-NetTCPConnection -State Listen -LocalPort 6006,4317,3001,11434 |
  Select-Object LocalAddress,LocalPort,OwningProcess
```

**Vocabulary:** A trace tells the story of one request. A span times one step. A generation is a span for one model call. A session groups related requests without showing the person's identity. Metrics are measurements such as milliseconds or tokens. Evaluations judge quality, for example whether the category was correct. A successful response is not evidence of correctness; this integration does not run an evaluator.
