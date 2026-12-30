# Lok-Sahay | API benchmark

**20,000 of 20,000 checks passed.** In both runs, 99% of responses arrived within **23 ms**. No server errors or timeouts occurred.

Each run covered **81 scenarios** across **46 API methods**.

| Test target | Checks passed | Requests/sec | Duration | Grade |
|---|---:|---:|---:|:---:|
| Localhost | 10,000 / 10,000 | 49.2 | 203.5 s | **A** |
| Private IP | 10,000 / 10,000 | 49.2 | 203.4 s | **A** |

### Response time in milliseconds

```text
             Localhost                   Private IP
Median       ███████████████         15  █████████████████       17
95th %ile    ██████████████████████  22  █████████████████████   21
99th %ile    ███████████████████████ 23  ███████████████████████ 23
```

### What counted as a pass?

```text
Expected responses per 10,000 requests in each run

HTTP 2xx   ███                         1,115
HTTP 4xx   ██████████████████████      8,885
HTTP 5xx                                   0
```

The API correctly rejected invalid or unauthorized requests. For example, visitors without a login received **401** when requesting the officer workspace.

**Scope** — These anonymous checks cover localhost and a private IP. Signed-in grievance workflows and public-internet performance remain untested.
