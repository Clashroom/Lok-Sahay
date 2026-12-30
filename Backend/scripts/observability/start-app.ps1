param([switch]$Production, [switch]$Frontend, [switch]$Phoenix, [switch]$WhatsApp)
. "$PSScriptRoot\common.ps1"
if ($WhatsApp -and ($Frontend -or $Production)) { throw 'WhatsApp requires the development backend.' }
if (!$Frontend -and (Get-NetTCPConnection -State Listen -LocalPort 3001 -ErrorAction SilentlyContinue)) {
    throw 'A backend is already listening on port 3001. Stop the old backend with Ctrl+C before starting another one. Use -Phoenix to enable tracing.'
}

function Ensure-IndicOcr {
    $ocrPort = if ($env:OCR_PORT) { [int]$env:OCR_PORT } else { 8008 }
    if (Get-NetTCPConnection -State Listen -LocalPort $ocrPort -ErrorAction SilentlyContinue) {
        Write-Host "IndicOCR is already running on port $ocrPort."
        return
    }
    $ocrScript = Join-Path $Backend 'scripts\ocr\indicocr_server.py'
    $ocrModelDir = if ($env:INDICOCR_DIR) { $env:INDICOCR_DIR } else { Join-Path $Backend 'models\indicocr' }
    $ocrPythonCandidates = @($env:OCR_PYTHON, (Join-Path $Repo '.venv\Scripts\python.exe'), (Join-Path $Backend '.venv\Scripts\python.exe')) |
        Where-Object { $_ -and (Test-Path -LiteralPath $_) }
    $ocrPython = $ocrPythonCandidates | Select-Object -First 1
    if (!(Test-Path -LiteralPath $ocrScript) -or !$ocrPython -or !(Test-Path -LiteralPath $ocrModelDir)) {
        Write-Warning "Skipping IndicOCR auto-start (requires script, .venv Python, and models at $ocrModelDir)."
        return
    }
    New-Item -ItemType Directory -Path $DataRoot -Force | Out-Null
    $outLog = Join-Path $DataRoot 'indicocr.out.log'
    $errLog = Join-Path $DataRoot 'indicocr.err.log'
    Write-Host "Starting IndicOCR server on http://127.0.0.1:$ocrPort..."
    $proc = Start-Process -FilePath $ocrPython -ArgumentList @($ocrScript) -WorkingDirectory $Repo -WindowStyle Hidden `
        -RedirectStandardOutput $outLog -RedirectStandardError $errLog -PassThru
    $deadline = (Get-Date).AddSeconds(30)
    while ((Get-Date) -lt $deadline) {
        try {
            Invoke-LocalProbe "http://127.0.0.1:$ocrPort/health"
            Write-Host "IndicOCR is ready on http://127.0.0.1:$ocrPort."
            return
        } catch {
            if ($proc.HasExited) {
                Write-Warning "IndicOCR exited before becoming ready (code $($proc.ExitCode)). Check $errLog."
                return
            }
            Start-Sleep -Milliseconds 500
        }
    }
    Write-Warning "IndicOCR did not respond on port $ocrPort within 30s; backend will continue starting. Check $errLog."
}

if (!$Frontend) {
    Ensure-IndicOcr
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
