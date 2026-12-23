# Windows offline installation

Run PowerShell from the repository root. Both machines need the **same source revision and file bytes** (including line endings), x64 Windows, CPython 3.13.15 with py launcher/venv, Node v24.19.0 x64 and npm 12.0.2 (versions observed here). Use short bundle paths and enable Windows long paths as needed. The scripts compare exact runtime fingerprints and input hashes. Use trusted media. Do not move .env files, personal data, npm credentials or built workspaces between machines.

## 1. Connected preparation machine only

```powershell
$obs = '.\Backend\scripts\observability'
& "$obs\prepare-offline-bundle.ps1" -Bundle C:\LSBundle
```

Supply a new directory. The script downloads only wheels compatible with the running Windows Python, validates a no-index installation, freezes transitive versions and records both npm lockfiles. It runs npm ci in temporary project copies with lifecycle scripts, generates Prisma from the project schema, copies Prisma engines/client, FFmpeg and ONNX binaries and rehearses offline cache resolution with scripts disabled. Use a trusted clean preparation system and registry. Preparation needs access to package indexes and native binary hosts. Do not run it offline. Temporary staging directories are printed and may be retired after successful verification.

Transfer the entire bundle: wheels, requirements.lock, npm\_cacache, native, both app lock snapshots, dependency-manifest.json and checksums.json. Record the printed SHA-256 digest of checksums.json via a separate trusted channel. The manifest is generated from actual resolved artifacts, not a speculative list. Retain this exact bundle to repeat installs; a fresh Python resolution can select different transitive versions.

Separately provision the existing local Ollama server and qwen3.5:2b (or configured CHAT_MODEL), Indic-Transcribe model/tokenizer files if using audio, local PostgreSQL and application data/credentials as appropriate. They are not included. No database or Ollama download is performed by the installer. The normal application warm-up needs the model present. No Docker, hosted collector or cloud API key.

## 2. Offline target

### Phoenix-only repair on an existing development machine

If the apps already work and the dedicated Phoenix venv was created but import failed, there is no need to reinstall Node dependencies. With Phoenix stopped, use a trusted wheel directory prepared from the updated requirements on connected Windows. To prepare just those wheels on that machine:

```powershell
py -3.13 -m pip download --only-binary=:all: --dest C:\LSPhoenixWheels -r .\Backend\offline\requirements.txt
```

Verify the transfer before installation. In the repository root on the offline target:

```powershell
$venv = "$env:LOCALAPPDATA\Lok-Sahay\Observability\venv"
if (!(Test-Path "$venv\Scripts\python.exe")) { py -3.13 -m venv $venv }
& "$venv\Scripts\python.exe" -m pip install --no-index --find-links E:\LSPhoenixWheels -r .\Backend\offline\requirements.txt
& "$venv\Scripts\python.exe" -m pip check
& "$venv\Scripts\python.exe" -c "import phoenix, phoenix.server.main;print(phoenix.__version__)"
```

Only proceed to launch if all checks pass. For a complete new deployment, use the checksummed bundle instead.

### Full installation

Stop application processes before switching dependency directories. Merge the observability block from [the example](../Backend/.env.example) into backend settings without replacing existing values, or use process variables below. Never copy example credentials into production.

```powershell
$obs = '.\Backend\scripts\observability'
$digest = Read-Host 'Trusted SHA-256 of checksums.json'
& "$obs\install-offline.ps1" -Bundle E:\LSBundle -ChecksumDigest $digest
```

Verification precedes installation. The installer creates a dedicated venv under %LOCALAPPDATA%\Lok-Sahay\Observability, installs the locked wheel set with --no-index, checks pip, stages both apps with npm ci --offline --ignore-scripts, restores native artifacts, checks imports/FFmpeg/npm, then runs backend typecheck and synthetic tests. Existing node_modules move to .backup-<run> under each app; no env file is changed. Use -Start to additionally launch Phoenix and the backend in the same shell after configuring the environment. If the current checkout already has working npm dependencies and only the wheel set is missing, the full verified bundle remains the reproducible deployment workflow.

## 3. Launch

For everyday development after installation, use two PowerShell terminals at the repository root:

```powershell
# Terminal 1: launch or reuse the local dashboard, enable tracing and start the backend
.\Backend\scripts\observability\start-app.ps1 -Phoenix
# Terminal 2: start the frontend if it isn't already running
.\Backend\scripts\observability\start-app.ps1 -Frontend
```

An existing backend must be restarted with tracing enabled. The frontend does not connect to Phoenix. The dashboard runs in the background; you can open http://localhost:6006 at any time. The launcher disables the unused gRPC service because Phoenix 12 binds it to all interfaces independently of the HTTP host. Only the loopback HTTP listener is needed.

### Explicit configuration instead of the shortcut

In the backend shell:

```powershell
$obs = '.\Backend\scripts\observability'
$env:OBSERVABILITY_ENABLED = 'true'
$env:OBSERVABILITY_PROVIDER = 'phoenix'
$env:OBSERVABILITY_PROJECT = 'lok-sahay'
$env:OBSERVABILITY_SAMPLE_RATE = '1'
$env:OBSERVABILITY_CAPTURE_CONTENT = 'false'
$env:OBSERVABILITY_DEBUG = 'false'
$env:OTEL_SERVICE_NAME = 'lok-sahay-nextjs'
$env:OTEL_EXPORTER_OTLP_TRACES_ENDPOINT = 'http://127.0.0.1:6006/v1/traces'
$env:OTEL_EXPORTER_OTLP_TRACES_PROTOCOL = 'http/protobuf'
& "$obs\start-phoenix.ps1"
& "$obs\start-app.ps1" -Production
```

Omit -Production for development. The launcher forces local Ollama and disables Next usage reporting. Run only one backend against a checkout. For console-only testing without Phoenix, skip start-phoenix and set OBSERVABILITY_PROVIDER to console. In a second terminal:

```powershell
.\Backend\scripts\observability\start-app.ps1 -Frontend
```

Vite normally prints http://127.0.0.1:5173. The existing frontend uses Vite, not a second Next app. No replacement frontend is required to use Phoenix at http://localhost:6006.

## 4. Verify and stop

In a third terminal on an otherwise idle installation:

```powershell
$obs = '.\Backend\scripts\observability'
& "$obs\test-tracing.ps1"
& "$obs\verify-observability.ps1" -Ingestion
```

The first uses synthetic local fixtures. The second probes UI, sends an empty protobuf request to /v1/traces (no fake spans), checks backend health, then submits a real synthetic chat and polls the local SQLite spans table read-only for an increased chat root count. Check the trace tree and project in the UI; an HTTP 200 alone is not ingestion evidence. Run without -Ingestion to probe only. For persistence, note a trace ID, wait for export, stop the app with Ctrl+C, then:

```powershell
& "$obs\stop-phoenix.ps1"
& "$obs\start-phoenix.ps1"
```

Confirm the old trace remains, restart the backend and verify a second unique root. The Windows stop helper checks process identity and terminates the local worker; avoid active writes. See [troubleshooting](TROUBLESHOOTING.md).
