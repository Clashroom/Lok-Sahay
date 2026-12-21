# Self-Hosted Langfuse v4 Setup Guide (Lok Sahay)

Lok Sahay uses **self-hosted Langfuse v4** via Docker Compose so citizen telemetry never leaves your infrastructure and never defaults to Langfuse Cloud.

The Langfuse stack runs **independently** of Lok Sahay's own `docker-compose.yml` (which manages PostgreSQL/`pgvector`).

---

## 1. Prerequisites

- **Docker Desktop for Windows** (with WSL 2 backend enabled). To install on Windows via `winget`:
  ```powershell
  winget install -e --id Docker.DockerDesktop
  ```
  Restart Windows if prompted, launch **Docker Desktop**, wait until the engine shows **Running**, then verify:
  ```powershell
  docker --version
  docker compose version
  ```
- **Recommended local resources**: 4+ CPU cores, 16 GiB RAM, 100 GiB free disk (Langfuse v4 runs 7 services: `langfuse-web`, `langfuse-worker`, `langfuse-ai-gateway`, `postgres`, `clickhouse`, `redis`, `minio`)
- **Node.js**: Compatible with `@langfuse/tracing`, `@langfuse/otel`, and `@opentelemetry/sdk-node@^0.208.0` (verified on Node `v26.7.0`)
- Port `3000` free on localhost (Lok Sahay Backend runs on `3001`; Frontend on `5174`)

> [!IMPORTANT]
> Do **not** expose ports `3000`, `5432`, `8123`, `9000`, or `9090` to the public internet. Keep bindings on `127.0.0.1` for local development.

---

## 2. Clone Official Langfuse v4 Stack (Outside Lok Sahay App)

Place the self-hosted Langfuse repository in its own directory (separate from `Lok-Sahay`):

```powershell
# PowerShell example
cd L:\
git clone https://github.com/langfuse/langfuse.git langfuse-self-hosted
cd L:\langfuse-self-hosted
```

---

## 3. Generate Secrets & Pin v4

Generate strong random secrets (PowerShell or Git Bash/OpenSSL):

```bash
# Run in Git Bash / WSL / Linux / macOS
openssl rand -hex 32   # Use for ENCRYPTION_KEY (must be 64 hex chars / 256-bit)
openssl rand -base64 32 # Use separately for NEXTAUTH_SECRET and SALT
```

Or in PowerShell:

```powershell
# Generates a 64-character hex string (32 random bytes)
$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
($bytes | ForEach-Object { $_.ToString('x2') }) -join ''
```

In your `langfuse-self-hosted/.env` (or overriding values in `docker-compose.yml`), set:

```env
LANGFUSE_IMAGE_TAG=4
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=<generated-secret-1>
SALT=<generated-secret-2>
ENCRYPTION_KEY=<64-hex-char-key>
```

> Do not commit real secrets or reuse default example credentials outside a throwaway local test.

---

## 4. Start & Stop Commands

Start all 7 services in detached mode:

```bash
cd L:\langfuse-self-hosted
docker compose up -d
```

Check container status:

```bash
docker compose ps
docker compose logs -f langfuse-web
```

Stop services (preserves volumes/data):

```bash
docker compose down
```

Stop **and delete all trace data** (destructive):

```bash
docker compose down -v
```

---

## 5. Health Verification

Wait until all services are healthy, then verify:

```powershell
Invoke-RestMethod http://localhost:3000/api/public/health
```

Expected response includes `"status":"OK"`.

---

## 6. Create Project & API Keys

1. Open **http://localhost:3000** in your browser.
2. Create your local admin account (first user signup).
3. Create an organization (e.g., `Lok Sahay`) and a project (e.g., `lok-sahay-local`).
4. Go to **Project Settings → API Keys → Create new API keys**.
5. Copy the generated:
   - `Public Key` (`pk-lf-...`)
   - `Secret Key` (`sk-lf-...`)

---

## 7. Configure Lok Sahay Backend

Edit `Backend/.env` (never `Frontend/.env` — never expose keys to Vite/browser code):

```env
LANGFUSE_ENABLED=true
LANGFUSE_BASE_URL=http://localhost:3000
LANGFUSE_PUBLIC_KEY=pk-lf-...
LANGFUSE_SECRET_KEY=sk-lf-...
```

Restart the Next.js backend (`npm run dev` on port `3001`). On startup, you should see:

```text
[Telemetry] Self-hosted Langfuse OpenTelemetry initialized (baseUrl=http://localhost:3000).
```

> [!NOTE]
> `Backend/src/lib/telemetry/init.ts` **never** defaults to `https://cloud.langfuse.com`. If `LANGFUSE_BASE_URL`, `LANGFUSE_PUBLIC_KEY`, or `LANGFUSE_SECRET_KEY` is missing (or `LANGFUSE_ENABLED=false`), tracing stays safely disabled without affecting chat, ASR, or grievance submission.

---

## 8. Data Persistence & Backups

Docker named volumes store all Langfuse state:

- **PostgreSQL volume**: organizations, users, projects, API keys, prompt/eval metadata.
- **ClickHouse volume**: traces, observations, token usage, latency analytics.
- **MinIO volume**: object storage payloads (`mediaUploadEnabled` is set to `false` in Lok Sahay, so raw audio is never uploaded).

Periodic backup reminders:

1. Dump Langfuse's PostgreSQL database with `pg_dump` (keep backups separate from Lok Sahay's app DB).
2. Snapshot ClickHouse data using ClickHouse backups or volume snapshots while stopped.
3. Back up your `ENCRYPTION_KEY` securely — encrypted fields in Postgres cannot be decrypted without it.
