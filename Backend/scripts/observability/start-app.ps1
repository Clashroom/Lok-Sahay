param([switch]$Production, [switch]$Frontend, [switch]$Phoenix)
. "$PSScriptRoot\common.ps1"
if (!$Frontend -and (Get-NetTCPConnection -State Listen -LocalPort 3001 -ErrorAction SilentlyContinue)) {
    throw 'A backend is already listening on port 3001. Stop the old backend with Ctrl+C before starting another one. Use -Phoenix to enable tracing.'
}
if ($Phoenix) {
    if ($Frontend) { throw 'Use -Phoenix with the backend, not -Frontend.' }
    & "$PSScriptRoot\start-phoenix.ps1"
    $env:OBSERVABILITY_ENABLED = 'true'
    $env:OBSERVABILITY_PROVIDER = 'phoenix'
    $env:OTEL_EXPORTER_OTLP_TRACES_ENDPOINT = 'http://127.0.0.1:6006/v1/traces'
    $env:OTEL_EXPORTER_OTLP_TRACES_PROTOCOL = 'http/protobuf'
}
$env:npm_config_offline = 'true'
$env:OLLAMA_NO_CLOUD = '1'
$env:OLLAMA_BASE_URL = 'http://127.0.0.1:11434'
$env:CHECKPOINT_DISABLE = '1'
if ($Frontend) { Push-Location "$Repo\Frontend" } else { Push-Location $Backend }
try {
    # Quote npm's separator so PowerShell passes it through Invoke-Checked.
    if ($Frontend) { Invoke-Checked npm.cmd run dev '--' --host 127.0.0.1 }
    elseif ($Production) {
        Invoke-Checked npm.cmd run build
        Invoke-Checked npm.cmd run start '--' -H 127.0.0.1
    } else { Invoke-Checked npm.cmd run dev '--' -H 127.0.0.1 }
} finally { Pop-Location }
