# Lok Sahay (लोक सहाय)

### *Aapli Samasya • Aamcha Prayas (आपली समस्या • आमचा प्रयास)*

**Agentic AI for Intelligent Grievance Redressal — District & Municipal Office Edition**

[![Domain](https://img.shields.io/badge/Theme-Agentic_AI_for_Public_Governance-138808?style=for-the-badge)](https://github.com/Clashroom/Lok-Sahay)
[![Team](https://img.shields.io/badge/Team-Clashroom-0B2545?style=for-the-badge)](https://github.com/Clashroom/Lok-Sahay)
[![Links](https://img.shields.io/badge/Prototype_%26_Docs-linktr.ee%2Floksahay-C2410C?style=for-the-badge)](https://linktr.ee/loksahay)

> **One-Line Problem Statement:** Citizens cannot reliably get grievances heard, routed, and resolved in their own language because conventional portals force them to submit and wait, while overloaded officers cannot catch duplicates, delays, or sensitive cases early enough.

Lok Sahay transforms a traditional submit-and-wait grievance portal into an inspectable, multilingual, human-in-the-loop **Grievance Redressal Portal**. It supports text and voice complaints in **English, हिन्दी, and मराठी**, deterministic policy routing via a Category Master table, PII masking, human review for sensitive cases, and citizen-verified closure.

---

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
- **PostgreSQL 16** (optional if running with `DATABASE_OPTIONAL_DEMO=true`)
- **For Local Chat AI**: [Ollama](https://ollama.com/) installed on `PATH` with a pulled chat model (e.g. `qwen3.5:2b` or `qwen3:8b`)
- **For Local Voice-to-Text (ASR)**: Downloaded **Indic-Transcribe Core FP16 ONNX** model folder containing:
  - `encoder.fp16.onnx` + `encoder.fp16.onnx.data`
  - `decoder.fp16.onnx` + `decoder.fp16.onnx.data`
  - `tokenizer.json`

---

### 1. Clone the Repository

```bash
git clone https://github.com/Clashroom/Lok-Sahay.git
cd Lok-Sahay/Code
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
   DATABASE_OPTIONAL_DEMO=false
   OLLAMA_BASE_URL=http://127.0.0.1:11434
   CHAT_MODEL=qwen3.5:2b
   # Demo accounts are local-only and are always disabled in production.
   DEMO_AUTH_ENABLED=true
   # Local Indic-Transcribe Core FP16 ONNX model directory (Next.js server-side only)
   INDIC_TRANSCRIBE_DIR=/path/to/indic-transcribe-core-fp16
   # Execution provider: cpu (recommended/fastest for FP16 dynamic graphs on Windows) | dml | auto
   ASR_EXECUTION_PROVIDER=cpu
   # Default ASR language: auto | en | hi | mr (or any supported code in tokenizer.json)
   ASR_DEFAULT_LANG=auto
   ASR_CHUNK_SECONDS=25
   ASR_MAX_NEW_TOKENS=256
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

4. Generate Prisma client, run migrations, and seed data *(skip if using `DATABASE_OPTIONAL_DEMO=true`)*:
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
- No `.env` file is required for the frontend in local development — `vite.config.ts` automatically proxies all `/api/*` requests to **`http://localhost:3001`**.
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
- **ASR Execution Provider**: On Windows, `ASR_EXECUTION_PROVIDER=cpu` is recommended (faster and more reliable than DirectML on the dynamic FP16 encoder graph).

---

## Troubleshooting

- **Ollama not running or model missing**: Verify `ollama list` shows the exact tag set in `CHAT_MODEL`. Run `ollama pull qwen3.5:2b` (or `qwen3:8b`).
- **Backend fails to connect to PostgreSQL**: Verify your local or hosted PostgreSQL instance matches `DATABASE_URL`, or set `DATABASE_OPTIONAL_DEMO=true` in `Backend/.env` for local preview mode.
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
