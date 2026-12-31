# Lok Sahay (लोक सहाय)

### *Aapli Samasya • Aamcha Prayas (आपली समस्या • आमचा प्रयास)*

**Rain-aware SLA triage:** A newly blocked drain can need attention before its deadline is close. Lok Sahay checks [Open-Meteo](https://open-meteo.com/) at the town centre of each affected Nanded taluka. For blocked drains, flooding, sewer overflow, collapsed culverts and drain backflow, **5 mm over six hours or 2 mm in any one hour** adds 45 risk points (capped at 100). Officers see the forecast, HIGH risk and a dispatch recommendation. This is a local triage rule, not a flood warning. It does not change official priority, deadlines or breach status.

The free non-commercial API needs no key. Forecasts are cached for 15 minutes per taluka per server process. No complaint text, addresses or citizen coordinates are sent. Missing forecasts fall back to standard scoring. Run the offline checks from the backend with `node --test scripts/rain-risk.test.cjs`.

**Agentic AI for Intelligent Grievance Redressal — District & Municipal Office Edition**

[![Domain](https://img.shields.io/badge/Theme-Agentic_AI_for_Public_Governance-138808?style=for-the-badge)](https://github.com/Clashroom/Lok-Sahay)
[![Team](https://img.shields.io/badge/Team-Clashroom-0B2545?style=for-the-badge)](https://github.com/Clashroom/Lok-Sahay)
[![Links](https://img.shields.io/badge/Prototype_%26_Docs-linktr.ee%2Floksahay-C2410C?style=for-the-badge)](https://linktr.ee/loksahay)

> **One-Line Problem Statement:** Citizens cannot reliably get grievances heard, routed, and resolved in their own language because conventional portals force them to submit and wait, while overloaded officers cannot catch duplicates, delays, or sensitive cases early enough.

Lok Sahay transforms a traditional submit-and-wait grievance portal into an inspectable, multilingual, human-in-the-loop **Grievance Redressal Portal**. It supports text and voice complaints in **English, हिन्दी, and मराठी**, deterministic policy routing via a Category Master table, PII masking, human review for sensitive cases, and citizen-verified closure.

---

## HackFusion 4.0: live policy demo

The [organizer instructions](Backend/datasets/README.txt) specify independent policy checks, not model training. The 800 original mock reports remain archive evidence. The three sets of 8,000 examples never become search documents, tickets or work orders. The original guide plus [specialist phrases](Backend/src/lib/specialistPhrases.ts) support English, Hindi and Marathi retrieval; routing uses confirmed category and taluka, not generated text.

On a fresh development setup, from `Backend` run `npx prisma migrate deploy`, `npm run db:generate`, then `npm run db:seed-staff` to add missing mock desks without reseeding cases. Use the normal development servers.

1. On V1, keep a C001 pothole ticket open in Nanded. **Admin → Policy Viewer** shows the oldest routine open C001 in Nanded and two fixed-date previews. The live ticket uses its own submission timestamp, not the preview date.
2. Activate V2. Repeat it to check idempotency. Try the four invalid V3 masters individually: duplicate key (row 52), unknown department (9), unknown field (8), unsafe closure (18). The importer substitutes one file in memory; V2 stays active.
3. Activate V3, then V4. Watch the same reference, duty desk, deadlines, questions and log. Hadgaon adds local review in V2 even though C001 in Nanded stays routine. Existing privacy and staff gates may independently require review.
4. Use the citizen tracker to complete outstanding fields. V3+ requires the specified resolution evidence; resolution is not citizen-confirmed closure. The 12/6-hour V4 windows below are for C001, not global defaults.

| C001 Nanded, filed 29 Dec 2026 | Department | Due | Additional required answers | Escalation hours |
|---|---|---|---|---|
| V1 | D001 | 3 Jan 2027 | None | 24 / 12 |
| V2 | D021 | 2 Jan 2027 | Landmark | 24 / 12 |
| V3 | D021 | 31 Dec 2026 | Landmark, access blocked | 24 / 12 |
| V4 | D021 | 1 Jan 2027 | Landmark, access blocked, days seen | 12 / 6 |

Only one policy is active at a time. You can select V2, V3, or V4 directly, including returning to an earlier snapshot. Each activation replaces the four policy files together without importing the other versions or any example cases. Rechecking the active version makes no changes. Open reports whose category is absent from the selected snapshot keep their reference, history, deadline, and privacy protections; they require human classification before resolution. Resolved and closed reports are not changed.

To rehearse without changing the active policy, run `npm run demo:policy` in `Backend` (transaction rolled back, external screening and inference stubbed). `npm run test:policy` checks all 24,000 examples and verifies that switching only reads the selected configuration files. The app's private C031–C033 extensions use separate P031–P033 IDs under replacement snapshots so existing protected reports cannot be routed to the new specialist categories. V4's protected C060 handles new retaliation reports.

## Repository Structure

```text
Code/
├── Backend/                 # Next.js 15 App Router API server (port 3001)
│   ├── datasets/            # Category Master, Department Directory, Mock History CSVs
│   ├── prisma/              # PostgreSQL schema & seed script
│   ├── scripts/             # ensure-ollama.mjs (auto-starts & warms local Ollama)
│   ├── src/
│   │   ├── app/api/         # REST Route Handlers (chat, asr, grievances, track, auth, etc.)
│   │   ├── lib/asr/         # Local Indic-Transcribe Core FP16 ONNX inference pipeline
│   │   ├── lib/             # Auth (JWT), citizen OTP helpers, Prisma client, datasets
│   │   └── middleware.ts    # Origin validation & officer/admin JWT guard
│   └── .env.example         # Backend environment template
├── Frontend/                # React 19 + Vite 8 + Tailwind CSS v4 SPA (port 5173/5174)
│   ├── src/
│   │   ├── components/      # Hero, layout, tracker, UI primitives
│   │   ├── config/          # Site, landing, and intake configuration literals
│   │   ├── pages/           # Landing, Intake, Tracker, Citizen & Officer dashboards
│   │   └── services/        # Data repository & grievance store
│   └── vite.config.ts       # Proxies /api/* → http://localhost:3001
```

---

## Core Design Principles

1. **Rules Decide Safety; AI Helps with Language** — Department routing, SLAs, and sensitivity flags come strictly from a data-driven **Category Master** table, never from the language model's opinion.
2. **Humans Stay in Control of Risk** — Low-confidence classifications and sensitive categories (such as harassment or corruption) are always routed to a human review queue with reasoning attached and are never auto-closed.
3. **Privacy by Default** — Aadhaar numbers, Indian mobile numbers, and emails are masked before LLM calls; protected/identity-hiding filings remain separated from public tracking.

---

## Getting Started

### Prerequisites

- **Node.js** `20+` (tested on `v26.7.0`) and **npm** `10+`
- **Git**
- **PostgreSQL 16+** for local API mode
- **For Local Chat AI**: [Ollama](https://ollama.com/) installed on `PATH` with a pulled chat model (e.g. `qwen3.5:2b` or `qwen3:8b`)
- **For Local Voice-to-Text (ASR)**: Downloaded **Indic-Transcribe Core FP16 ONNX** model folder containing:
  - `encoder.fp16.onnx` + `encoder.fp16.onnx.data`
  - `decoder.fp16.onnx` + `decoder.fp16.onnx.data`
  - `tokenizer.json`

---

### 1. Clone the Repository

```bash
git clone https://github.com/Clashroom/Lok-Sahay.git
cd Lok-Sahay
```

---

### 2. Backend Setup (`Backend/` — Port `3001`)

1. Install dependencies:
   ```bash
   cd Backend
   npm install
   ```

2. Create your environment file from the template:
   ```bash
   cp .env.example .env
   ```
   *(On Windows PowerShell: `Copy-Item .env.example .env`)*

3. Configure `Backend/.env` using the template below:
   ```env
   AUTH_JWT_SECRET=replace-with-a-random-secret-at-least-32-characters-long
   DATABASE_URL=postgresql://postgres:postgres@localhost:5432/loksahay?schema=public
   OLLAMA_BASE_URL=http://127.0.0.1:11434
   CHAT_MODEL=qwen3.5:2b
   # Demo accounts are local-only and are always disabled in production.
   DEMO_AUTH_ENABLED=true
   # Extract the FP16 archive from https://huggingface.co/Mvkd2k06/indic-transcribe-core-onnx
   # Keep the model files, license and notice together outside the repository.
   INDIC_TRANSCRIBE_DIR=
   # auto and cuda try NVIDIA first, with CPU fallback. cpu and dml are also available.
   ASR_EXECUTION_PROVIDER=cpu
   ASR_PRELOAD=true
   # Default ASR language: auto | en | hi | mr
   ASR_DEFAULT_LANG=auto
   ASR_CHUNK_SECONDS=25
   ASR_MAX_NEW_TOKENS=256
   ```

   Uploaded evidence is encrypted and stored in the backend's private local
   bucket (`Backend/data/attachments` by default), not in PostgreSQL or a public
   web directory. Set `LOK_ATTACHMENT_STORAGE_PATH` to a persistent local folder
   if you want the bucket outside the repository. After applying the database
   migration, move existing PostgreSQL attachment blobs with
   `npm run db:migrate-attachments` from `Backend`; keep the bucket folder and
   `LOK_DATA_KEY` together in backups because the files require that key to open.

   **Local voice setup (Windows PowerShell, Hugging Face CLI):**
   ```powershell
   $dir = 'L:\Ollama\models\asr\IndicTranscribe'
   hf download Mvkd2k06/indic-transcribe-core-onnx indic-transcribe-core-fp16.tar --local-dir $dir
   tar -xf "$dir\indic-transcribe-core-fp16.tar" -C $dir
   ```
   Set `INDIC_TRANSCRIBE_DIR` to the extracted model folder or its parent. If blank, the backend checks
   `Backend/models/indic-transcribe-core-fp16`, then on Windows the extraction location above and
   `%LOCALAPPDATA%\Lok-Sahay\indic-transcribe-core-fp16`. Restart the backend after changing the setting.
   In local mode, open the intake recorder and choose Auto-detect, English, हिन्दी or मराठी.
   Stop recording, review the transcript and confirm. Tracker feedback uses the portal language.

   **Optional NVIDIA acceleration:** The same FP16 weights support all three languages on CUDA.
   With a compatible NVIDIA driver, install the CUDA 12 runtime into the repository virtual
   environment once (PowerShell, from the repository root):
   ```powershell
   .\.venv\Scripts\python.exe -m pip install -r Backend/scripts/asr/requirements.txt
   ```
   The Windows Node binding lacks CUDA. The backend launches one local Python worker over
   private pipes; no separate server or model download is needed. Set `ASR_PYTHON` to use a
   different interpreter. CPU is the default to reserve GPU memory for Ollama. To opt into CUDA,
   set `ASR_EXECUTION_PROVIDER=cuda` and restart the backend. The server warms up both graphs
   at startup; set `ASR_PRELOAD=false` for lazy loading.
   If CUDA fails, the backend logs a warning and uses CPU. If model files are missing,
   text intake stays available.

   Check `GET /api/asr` for `loaded: true` and the actual `executionProvider`. To verify startup,
   manual transcription and auto-detection with three speech clips, run from `Backend`:
   ```powershell
   $env:EXPECT_ASR_PROVIDER = 'cuda' # omit to allow CPU
   node scripts/check-asr.mjs english.webm hindi.webm marathi.webm
   ```

   **Generate a strong `AUTH_JWT_SECRET`:**
   ```bash
   # Git Bash / macOS / Linux
   openssl rand -base64 36
   ```
   ```powershell
   # Windows PowerShell
   $b = New-Object byte[] 32; [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)
   ```

   Keep a single `DATABASE_URL` in `Backend/.env` for Prisma CLI and Next.js. Remove conflicting overrides from the shell, `.env.local` and `.env.development.local`. If PostgreSQL already runs as a service, leave `LOCAL_PGDATA` and `LOCAL_PG_CTL` unset. Set them only to start a separate development cluster, using `127.0.0.1` and that cluster's own port and credentials. Restart the backend after changing database settings.

4. Generate Prisma client, run migrations, and seed data:
   ```bash
   npm run db:generate
   npm run db:migrate
   npm run db:seed
   ```

5. Pull the local Ollama model (one-time):
   ```bash
   ollama pull qwen3.5:2b
   # Or, if you have a stronger GPU:
   # ollama pull qwen3:8b   (and set CHAT_MODEL=qwen3:8b in Backend/.env)
   ```

6. Start the backend dev server:
   ```bash
   npm run dev
   ```
   > **Note:** Both `npm run dev` and `npm run start` run `scripts/ensure-ollama.mjs` first, which checks `OLLAMA_BASE_URL`, starts `ollama serve` if needed, and warms up `CHAT_MODEL`. The backend runs on **`http://localhost:3001`**.

7. Useful backend scripts:
   ```bash
   npm run typecheck   # TypeScript check (tsc --noEmit)
   npm run build       # Production Next.js build
   npm run start       # Start production API server on port 3001
   ```

---

### 3. Frontend Setup (`Frontend/` — Port `5173` / `5174`)

Open a **second terminal**:

```bash
cd Frontend
npm install
npm run dev
```

- Opens on `http://localhost:5173` (or pass `npm run dev -- --port 5174 --strictPort`).
- Copy `Frontend/.env.example` to `Frontend/.env`. The default, `VITE_APP_MODE=local`, uses the Vite proxy to 127.0.0.1:3001 only on a loopback development host. Set `VITE_APP_MODE=global` and restart Vite for standalone preview. Production builds and non-loopback hosts always run without backend calls.
- Local mode needs PostgreSQL and a non-placeholder JWT secret. Use fictional 12-digit Aadhaar test numbers only. Request an OTP at Login or Intake. Linked accounts receive the six-digit code by WhatsApp; unlinked accounts use the **backend development terminal** (`[LOCAL OTP]`). Codes expire after five minutes, five failed attempts, successful verification, or resend. No SMS or UIDAI verification occurs. The backend issues an HttpOnly JWT cookie. Protected submissions are not linked to a citizen account.
- Local demo staff use password `demo` with `DEMO_AUTH_ENABLED=true`. On an existing **disposable demo database**, run `npm run db:seed-staff` from [Backend](./Backend) to add missing accounts without resetting passwords or reseeding cases. The full seed also creates synthetic grievances. Run `npm run test:portal` only with both dev servers and the test runner using the same isolated test database.

  See [all demo staff logins and routing scenarios](./DEMO_STAFF.md) for all 28 departments in the V2 directory. Parallel tasks grant temporary case access, not primary ownership. Two consecutive round trips between the same departments suspend staff access until the administrator reassigns the case.

  | Account | Connected case access |
  | --- | --- |
  | `OFF-NANDED-01` | Water Supply (D002), ordinary cases |
  | `OFF-ROADS-01` | Public Works (D001), ordinary cases |
  | `ADM-NANDED-01` | Ordinary cases across departments and their audit events |
  | `REV-NANDED-01` | Protected cases only, across departments; no history or grouping |

  The server assigns the protected-only desk via `SENSITIVE_REVIEWER_IDS` (comma-separated staff IDs). A blank value disables it; if unset, only local demo mode defaults to `REV-NANDED-01`. Being an admin or a named assignee does not grant protected access. Normal ticket transfers remove access from the previous department. Preview mode uses simulated browser data, not these server permissions. Never use demo accounts with real complaints.

- **Never** put private API keys, JWT secrets, or model paths in `Frontend/` env variables.

Useful frontend scripts:
```bash
npm run lint        # Run oxlint
npm run build       # TypeScript check (tsc -b) + Vite production build
npm run preview     # Preview production build locally
npm run seed        # Rebuild synthetic frontend seed JSON from CSVs
```

---

## Alternatives to Local AI (Using External API Keys)

Out of the box, Lok Sahay runs **100% locally** (Ollama for chat + Indic-Transcribe Core FP16 ONNX for voice). If you don't have a strong laptop GPU/CPU or want to deploy in the cloud, you can swap either component inside the **Backend only** (never in `Frontend/`):

### A. Replacing Local Ollama Chat (`Backend/src/app/api/chat/route.ts`)

`chat/route.ts` uses **LangChain.js** (`@langchain/ollama`). You can swap `ChatOllama` for any hosted provider by installing the matching package in `Backend/`:

| Provider | Package to Install (`Backend/`) | Env Vars (`Backend/.env`) | Notes |
|---|---|---|---|
| **OpenAI** | `npm i @langchain/openai` | `OPENAI_API_KEY`, `CHAT_MODEL=gpt-4o-mini` | Fast, reliable structured output |
| **Google Gemini** | `npm i @langchain/google-genai` | `GOOGLE_API_KEY`, `CHAT_MODEL=gemini-2.5-flash` | Strong English/Hindi/Marathi support & generous free tier |
| **Anthropic Claude** | `npm i @langchain/anthropic` | `ANTHROPIC_API_KEY`, `CHAT_MODEL=claude-3-5-sonnet-latest` | Strong multilingual reasoning & safety |
| **Groq / OpenRouter / Together (OpenAI-compatible)** | `npm i @langchain/openai` | `OPENAI_API_KEY`, `OPENAI_BASE_URL` | Set `configuration: { baseURL }` on `ChatOpenAI` |

> **Note:** Cloud LLM keys are not wired by default — keep `OLLAMA_BASE_URL` and `CHAT_MODEL` as configured until you swap the `ChatOllama` instantiation in `Backend/src/app/api/chat/route.ts`.

### B. Replacing Local ONNX ASR (`Backend/src/app/api/asr/route.ts`)

If you do not want to store the local Indic-Transcribe FP16 ONNX weights on disk, you can replace `transcribeAudioBuffer()` inside `Backend/src/app/api/asr/route.ts` with a server-side call to:

| Provider | Key Env Var | Indic / Code-Switch Support |
|---|---|---|
| **Sarvam AI (Saarika / Saaras)** | `SARVAM_API_KEY` | Purpose-built for Indian languages (Hindi, Marathi, English, code-switching) |
| **Deepgram (Nova-2 / Nova-3)** | `DEEPGRAM_API_KEY` | Fast streaming & batch multilingual transcription |
| **OpenAI Whisper / GPT-4o Transcribe** | `OPENAI_API_KEY` | Simple REST upload (`multipart/form-data`) |
| **Google Cloud Speech-to-Text** | `GOOGLE_APPLICATION_CREDENTIALS` | Enterprise regional support for `mr-IN`, `hi-IN`, `en-IN` |

> **Privacy Reminder:** Before sending citizen voice notes or complaint text to any external API, review provider data-retention policies and keep PII masking and `protectedFiling` / `sensitive` exclusions enabled.

---

## Notifications and webhooks

After pulling this change, stop the backend, run `npx prisma migrate deploy` and `npm run db:generate` in `Backend`, then restart. The notification worker runs inside the long-lived Next.js Node server; no separate process is needed. It does not run when the backend is stopped or in frontend-only preview mode.

The signed-in bell refreshes when opened, when the tab becomes visible and every 20 seconds while visible. It uses the selected portal language. Citizens see their own non-protected filings, and staff see cases within their current access scope. Information requests notify the citizen; replies notify the authorized desk. Both sides can read the entire conversation on the case. Opening an item marks it read for that account only. Admins can also see helpdesk requests, filter failed deliveries and retry them from the bell.

New filings, routing and classification updates, reassignments, resolutions, reopening, closure, feedback, incident changes and callback requests create entries transactionally. Every minute the worker checks unresolved cases at 50%, 80% and 100% of their current service window. After downtime only the highest applicable stage is recorded, once per ticket, window and stage.

### WhatsApp OTP with Baileys (local demo)

1. In [Backend](./Backend), stop the usual dev server first. On a fresh checkout run `npm ci` and `npx prisma migrate deploy`. On Windows with the existing offline Phoenix bundle, run **`npm run dev:whatsapp:phoenix`** (equivalent to [start-app.ps1](./Backend/scripts/observability/start-app.ps1) with `-Phoenix -WhatsApp`). It starts or reuses IndicOCR and Phoenix and starts the WhatsApp backend on port 3001. Use `npm run dev:whatsapp` for Baileys alone. Keep the frontend running as usual. WhatsApp needs internet but no Meta credentials, paid provider or public webhook.

   **IndicOCR:** The combined command uses the project Python virtual environment (or `OCR_PYTHON`) and [IndicOCR server](./Backend/scripts/ocr/indicocr_server.py) with models in `Backend/models/indicocr`. Stop any manually started localhost-only OCR instance first. The launcher prints the LAN docs URL (`http://<PC-IP>:8008/docs`); check `/health` or POST an image to `/v1/ocr/extract`. Set `OCR_PORT` in the shell to change the port. The OCR API is unauthenticated: use a trusted LAN only. The internal model port 8018 stays on loopback. OCR runs in the background and is reused on restart.
2. Use a spare WhatsApp **sender** account. On that phone open **Linked devices > Link a device** and scan the backend terminal QR. Wait for the connected message. Baileys is unofficial; WhatsApp can restrict accounts. Keep the QR and the linked-device session in `~/.lok-sahay/whatsapp` private. Use one server at a time.
3. Sign in with a fictional demo ID and the initial terminal OTP. In **Citizen Profile > WhatsApp notifications**, connect and send the prefilled message from a **different**, recipient WhatsApp account. Wait for the profile to show **Connected**. Sign out and request another code for the same ID.
4. For both OTPs and new grievance notifications, set `WHATSAPP_LOCAL_UPDATES=true` in the backend development environment before pairing. Existing OTP-only links must disconnect and reconnect to opt in. Baileys mirrors only new, non-sensitive citizen inbox events across policy versions, without complaint text. Linked accounts never fall back to terminal OTPs on a failed send. Disconnect in the citizen profile before returning to ordinary local OTPs. Revoke the sender session in WhatsApp's Linked devices when finished. After revocation, move the old session directory aside with the server stopped before pairing a fresh device.
5. In [Phoenix](http://localhost:6006), open **lok-sahay** and look for `otp-request`, its `whatsapp-otp-send` child for linked accounts, and `otp-verify`. These traces show latency and outcomes, never codes, contact details, chat contents, session IDs or user IDs. A successful send means the sender accepted the request, not that the recipient read it.
6. The WhatsApp notification worker starts with the development backend, independently of deadline checks and webhooks. It waits for the sender, polls every three seconds and retries failed sends up to five total attempts. Check `data.whatsappWorker` on [backend readiness](http://localhost:3001/api/health/ready) and `whatsapp-notification-send` in Phoenix. Restart the backend after changing worker settings.

### Admin action agent and optional Meta WhatsApp integration (local demo)

- Open **Admin → Action agent** at `/admin/agent`. Select one ticket, then send `Status`, `Auto-assign`, `Assign to D003`, `Assign to D003 @OFF-D003-01`, `Start work`, `Ask: Which lane is affected?`, `Resolve: Pipe replaced and tested.`, `Notify citizen` or `Trigger webhook`. Exact commands run immediately. Other phrasing can produce a reviewable suggestion via local Ollama (`qwen3.5:2b`); the model cannot run SQL or choose a ticket. A mock acknowledgement is not an external delivery.
- Set `AUTO_ROUTING_ENABLED=true` and `MANUAL_APPROVAL_ENABLED=false` in the backend development environment to assign eligible routine filings to a seeded duty officer. Screening holds, protected filings and missing owners still require review. No automatic closure.
- Optional Meta WhatsApp Cloud API (development only): run `npx prisma migrate deploy` and `npm run db:generate` in [Backend](./Backend), then restart the API. Previous bot links are removed, not converted. Without WhatsApp configuration, unlinked accounts continue to use terminal OTPs.
- Copy the WhatsApp settings from [the example](./Backend/.env.example) to the ignored backend `.env.development.local`, never Vite. Use the business number with country code (digits only), its separate Meta phone number ID, a WhatsApp messaging access token, the Meta app secret, and a random webhook verification token.
- For OTPs, set `WHATSAPP_OTP_TEMPLATE` to the approved Authentication template name with a copy-code button and five-minute expiry (default language `en_US`). Leave `WHATSAPP_UPDATE_TEMPLATE` blank for OTPs only.
- Optional grievance alerts require an approved Utility template with four positional body parameters, e.g. "Lok Sahay case {{1}}: {{2}} Current status: {{3}}. Department: {{4}}." Adding its name later does not subscribe existing OTP-only users. They must disconnect and reconnect to opt in.
- Expose only `/api/whatsapp/webhook` via public HTTPS to port 3001. Configure that callback and the matching verification token in Meta, subscribe to `messages`, and subscribe the app to your WhatsApp Business Account. In **Citizen Profile > WhatsApp notifications**, connect and send the prefilled message. The single-use link expires in one hour. Disconnect from the same profile.
- Only new, non-sensitive citizen inbox events on policy V1 are mirrored. No complaint text or personal identifiers are included in template parameters. The number is encrypted at rest. API acceptance is not proof of delivery. Linked OTPs never go to the outbox, model or terminal; a failed API request invalidates the code. These are demo login codes, not government OTPs.
- Run `npm run test:agent` in [Backend](./Backend) with both servers, migrated local DB, seeded staff, automatic routing, privacy screening, guard model and signed mock webhook enabled. It uses temporary cases and a simulated WhatsApp transport.

### Reopening and escalation demo

With the local database migrated, [demo staff](./DEMO_STAFF.md) seeded and both development servers running, run `npm run demo:escalation` from [Backend](./Backend). The demo uses temporary tickets and a simulated time passed only to the selected ticket's deadline check. It prints the original filing, resolution, citizen closure, dispute, both handoffs and the senior intervention flag, then removes the fixtures. It also checks concurrent retries and the high-priority review gate.

- The filing citizen can dispute a resolved or closed grievance from the tracker or dashboard. The ID, submission time, evidence and timeline stay intact.
- Each dispute or missed deadline advances the current owner one level (duty officer → supervisor → senior officer). Each assignment starts a new full category SLA. A senior-level dispute or breach requires human intervention; no further automatic reassignment occurs while held.
- High and critical disputes go to the administrator first. Open the bell notification, inspect the reason and evidence, then enter the review decision and approve. The next officer receives a direct link only after approval. Protected filings stay exclusively on the restricted reviewer desk.

### Receiver setup

Set these server-only variables in `Backend/.env.development.local` for development, or in the server environment for deployment. Restart after changes.

- Leave `N8N_WEBHOOK_URL` empty for inbox only. Set it to `mock` for the signed development-only loopback receiver, or set the complete endpoint URL for n8n or another receiver. Use HTTPS except on loopback. Redirects are refused.
- Generate a separate `N8N_HMAC_SECRET` using `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. Use the same secret string on the receiver. Do not use the JWT secret, commit the value, or put it in Vite.
- Mock delivery does not send SMS or email. An external receiver must implement any downstream channel. Run `npm run test:portal` only against local test data with a mock or disabled endpoint; the tests submit synthetic events.

The worker POSTs JSON containing only `notificationId`, `attemptId`, `event`, `occurredAt` and `departmentId` (nullable). No names, phone numbers, complaint text, ticket IDs or files are sent. Deduplicate on the stable `Idempotency-Key` (notification ID). Verify `X-LokSahay-Signature` as lowercase hex HMAC-SHA256 over the exact UTF-8 string `<X-LokSahay-Timestamp>.<raw JSON body>`, using Unix seconds and a five-minute freshness window.

Return 2xx for synchronous success, or 202 and POST a signed receipt to `/api/internal/n8n/events` within 60 seconds using the same signing rules and a fresh timestamp. The receipt body is `{"notificationId":"<uuid>","attemptId":"<uuid>","status":"delivered"}` or use status `failed`. Repeated receipts cannot change a completed attempt. Stale attempt IDs are rejected.

Requests time out after 8 seconds. Failed requests retry after 5, 30 and 120 seconds; missing receipts or interrupted workers are reclaimed after a 60-second lease. Delivery is at least once, not ordered. A failed webhook never removes an inbox entry. Disabled entries are not sent retroactively.

## Backend API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Backend liveness check |
| `POST` | `/api/chat` | Guided multilingual grievance intake chat (Ollama via LangChain.js) |
| `GET` / `POST` | `/api/asr` | Local Indic-Transcribe Core FP16 health check & audio transcription |
| `POST` | `/api/grievances` | Create and persist a new grievance (Prisma / PostgreSQL) |
| `GET` | `/api/track` | Track grievance status by Ticket ID |
| `GET` | `/api/categories` | Category Master rules (SLA, department, sensitivity) |
| `GET` | `/api/departments` | Department Directory |
| `GET` | `/api/locations` | Taluka & locality options |
| `POST` | `/api/citizen/otp/request` | Request demo OTP for citizen verification |
| `POST` | `/api/citizen/otp/verify` | Verify OTP & issue citizen session cookie |
| `GET` | `/api/citizen/grievances` | List authenticated citizen's grievances |
| `POST` | `/api/auth/login` / `/api/auth/logout` | Officer/admin JWT cookie authentication |
| `GET` | `/api/auth/me` | Current authenticated session |
| `GET`, `PATCH` | `/api/notifications` | Scoped inbox, unread count, read/readAll and admin retry |
| `POST` | `/api/internal/n8n/events` | Signed asynchronous delivery receipt |
| `POST` | `/api/internal/webhooks/mock` | Signed development-only test receiver |
| POST | /api/grievances/action | Staff actions and owner-only closure, reopening and feedback |
| GET, PATCH | /api/officer/workspace | Staff cases, clusters and incident actions; admins also receive audit metadata |
| GET | /api/officer/memory?id=CASE_ID | Staff-only earlier cases and recorded solutions for the current report |
| GET | /api/officer/attachment | Authenticated staff download |
| POST | /api/callbacks | Save helpdesk callback request |
| GET | /api/admin/callbacks | Admin-only callback inbox |

---

## End-to-End Architecture

```mermaid
flowchart TD
    S1["1. Citizen (Voice or Text)"] --> S2["2. Speech-to-Text (Indic-Transcribe FP16 ONNX)"]
    S2 --> S3["3. Safety Pre-Check (PII Masking & Validation)"]
    S3 --> S4["4. Guided Intake Chat (Ollama via LangChain.js)"]
    S4 --> S5["5. Policy Rules (Category Master → Dept, SLA, Sensitivity)"]
    S5 --> S6["6. Officer Review Queue (Sensitive / Low-Confidence)"]
    S6 --> S7["7. Action & Status Updates"]
    S7 --> S8{"Citizen Confirms Resolution?"}
    S8 -- "Yes" --> S9["Ticket Closed"]
    S8 -- "No" --> S10["Reopen & Escalate"]
    S10 --> S6
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, Vite 8, TypeScript, Tailwind CSS v4, React Router v7, Motion |
| **Backend** | Next.js 15 App Router (Route Handlers, Node.js runtime), TypeScript, Zod |
| **Database** | PostgreSQL 16 (`pgvector`), Prisma 6 ORM |
| **Authentication** | HS256 JWT HttpOnly cookies (`jose`), `bcryptjs` |
| **Local Chat LLM** | Ollama (`qwen3.5:2b` / `qwen3:8b`) via `@langchain/ollama` & `@langchain/core` |
| **Local Speech-to-Text** | Indic-Transcribe Core FP16 ONNX (`onnxruntime-node`, `ffmpeg-static`) |

---

## Security & Privacy Notes

- **Secret Hygiene**: Keep `Backend/.env` local (gitignored). Never commit secrets or place server keys in `Frontend/`.
- **Production Auth**: `DEMO_AUTH_ENABLED` is strictly for local development and should be disabled in production.
- **Origin Protection**: `Backend/src/middleware.ts` enforces same-origin checks on non-GET `/api/*` requests and JWT guards on `/api/admin/*` and `/api/officer/*`.
- **Voice Models**: Never delete, rename, or move the `.onnx.data` companion files away from their `.onnx` files in `INDIC_TRANSCRIBE_DIR`.
- **ASR Execution Provider**: Check the startup log for `[ASR] Indic-Transcribe ready: cuda (en, hi, mr)`. If it reports CPU instead, check GPU memory, the NVIDIA driver and the Python environment above.

---

## Troubleshooting

- **Ollama not running or model missing**: Verify `ollama list` shows the exact tag set in `CHAT_MODEL`. Run `ollama pull qwen3.5:2b` (or `qwen3:8b`).
- **Backend fails to connect to PostgreSQL**: Check DATABASE_URL, start the database, and apply the Prisma migrations. Standalone preview is available via VITE_APP_MODE=global.
- **ASR returns model missing error**: Double-check `INDIC_TRANSCRIBE_DIR` points to the folder containing all 5 files (`encoder.fp16.onnx`, `encoder.fp16.onnx.data`, `decoder.fp16.onnx`, `decoder.fp16.onnx.data`, `tokenizer.json`).
- **Wrong script on voice input**: Select `English`, `हिन्दी`, or `मराठी` in the Chat Assistant **Detected language** dropdown before recording.
- **Port already in use**: Backend uses `3001`; Frontend defaults to `5173` (or `5174` with `--port 5174 --strictPort`).

---

## Data-Driven Foundation & Compliance

- **Prototyping Datasets**: Data-driven **Grievance Category Master (30 categories)**, **Department Directory (20 departments)**, and **Mock Grievance History (800 cases)** under `Backend/datasets/`.
- **Compliance Goals**: Guided by **DPDP Act 2023** principles, **OWASP Top 10 for LLM Applications**, and interoperable REST patterns compatible with existing national portals (**CPGRAMS**).

---

## Links & Team

- **Team**: **Clashroom**
- **Portal Hub**: [https://linktr.ee/loksahay](https://linktr.ee/loksahay)
- **GitHub Repository**: [https://github.com/Clashroom/Lok-Sahay](https://github.com/Clashroom/Lok-Sahay)

---

## References

- **Multilingual Intake**: AI4Bharat / Bodhan AI Indic-Transcribe Core; Javed et al., *Towards Building ASR Systems for the Next Billion Users* (AAAI 2022).
- **Case Memory & Retrieval**: Lewis et al., *Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks* (2020); `pgvector` documentation.
- **Guardrails & Security**: OWASP Top 10 for LLM Applications; Digital Personal Data Protection Act (DPDP Act, 2023); CPGRAMS.
