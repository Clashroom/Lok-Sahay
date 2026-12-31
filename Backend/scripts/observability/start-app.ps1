param([switch]$Production, [switch]$Frontend, [switch]$Phoenix, [switch]$WhatsApp)
. "$PSScriptRoot\common.ps1"
if ($WhatsApp -and ($Frontend -or $Production)) { throw 'WhatsApp requires the development backend.' }
if (!$Frontend -and (Get-NetTCPConnection -State Listen -LocalPort 3001 -ErrorAction SilentlyContinue)) {
    throw 'A backend is already listening on port 3001. Stop the old backend with Ctrl+C before starting another one. Use -Phoenix to enable tracing.'
}

if (!$Frontend) {
    if ($Phoenix -and $WhatsApp) {
        & "$PSScriptRoot\start-indicocr.ps1" -Expose
        $ocrPort = if ($env:OCR_PORT) { [int]$env:OCR_PORT } else { 8008 }
        $env:OCR_PROVIDER = 'indicocr'
        $env:OCR_BASE_URL = "http://127.0.0.1:$ocrPort"
    } else {
        try { & "$PSScriptRoot\start-indicocr.ps1" }
        catch { Write-Warning "Optional IndicOCR startup failed: $_" }
    }
}
if ($Phoenix) {
    if ($Frontend) { throw 'Use -Phoenix with the backend, not -Frontend.' }
    # Reuse a managed instance; new combined local demos need no LAN listener.
    $exposePhoenix = if ($WhatsApp) {
        [bool](Get-NetTCPConnection -State Listen -LocalPort 6006 -LocalAddress '0.0.0.0' -ErrorAction SilentlyContinue)
    } else { $true }
    & "$PSScriptRoot\start-phoenix.ps1" -Expose:$exposePhoenix
    Invoke-LocalProbe 'http://127.0.0.1:6006/v1/traces' -Post
    $env:OBSERVABILITY_ENABLED = 'true'
    $env:OBSERVABILITY_PROVIDER = 'phoenix'
    $env:OTEL_EXPORTER_OTLP_TRACES_ENDPOINT = 'http://127.0.0.1:6006/v1/traces'
    $env:OTEL_EXPORTER_OTLP_TRACES_PROTOCOL = 'http/protobuf'
}
$env:npm_config_offline = 'true'
$env:OLLAMA_NO_CLOUD = '1'
$env:OLLAMA_BASE_URL = 'http://127.0.0.1:11434'
$env:CHECKPOINT_DISABLE = '1'
$backendHost = if ($Phoenix) { '0.0.0.0' } else { '127.0.0.1' }
$previousViteAppMode = $env:VITE_APP_MODE
if ($Frontend) { $env:VITE_APP_MODE = 'connected' }
if ($Frontend) { Push-Location "$Repo\Frontend" } else { Push-Location $Backend }
try {
    # Quote npm's separator so PowerShell passes it through Invoke-Checked.
    if ($Frontend) { Invoke-Checked npm.cmd run dev '--' --host 0.0.0.0 }
    elseif ($Production) {
        Invoke-Checked npm.cmd run build
        Invoke-Checked npm.cmd run start '--' -H $backendHost
    } elseif ($WhatsApp) {
        Invoke-Checked npm.cmd run dev:whatsapp '--' -H $backendHost
    } else { Invoke-Checked npm.cmd run dev '--' -H $backendHost }
} finally {
    Pop-Location
    if ($Frontend) {
        if ($null -eq $previousViteAppMode) { Remove-Item Env:VITE_APP_MODE -ErrorAction SilentlyContinue }
        else { $env:VITE_APP_MODE = $previousViteAppMode }
    }
}
