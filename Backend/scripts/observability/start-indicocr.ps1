param([switch]$Expose)
. "$PSScriptRoot\common.ps1"

$port = if ($env:OCR_PORT) { [int]$env:OCR_PORT } else { 8008 }
$url = "http://127.0.0.1:$port"
$listener = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue
$worker = $null
if ($listener) {
    if ($Expose -and '0.0.0.0' -notin $listener.LocalAddress) {
        throw "Port $port is already bound without LAN access. Stop the existing local OCR server with Ctrl+C and retry."
    }
} else {
    $scriptPath = Join-Path $Backend 'scripts\ocr\indicocr_server.py'
    $models = if ($env:INDICOCR_DIR) { $env:INDICOCR_DIR } else { Join-Path $Backend 'models\indicocr' }
    $python = @($env:OCR_PYTHON, "$Repo\.venv\Scripts\python.exe", "$Backend\.venv\Scripts\python.exe") |
        Where-Object { $_ -and (Test-Path -LiteralPath $_ -PathType Leaf) } | Select-Object -First 1
    if (!$python) { throw 'IndicOCR needs a project .venv or OCR_PYTHON pointing to python.exe.' }
    if (!(Test-Path -LiteralPath $models)) { throw "IndicOCR models missing: $models" }
    New-Item -ItemType Directory -Path $DataRoot -Force | Out-Null
    $errLog = Join-Path $DataRoot "indicocr-$port.err.log"
    $previousHost = $env:OCR_HOST
    try {
        if ($Expose) { $env:OCR_HOST = '0.0.0.0' }
        Write-Host "Starting IndicOCR on port $port..."
        $worker = Start-Process -FilePath $python -ArgumentList ('-u "{0}"' -f $scriptPath) -WorkingDirectory $Repo -WindowStyle Hidden `
            -RedirectStandardOutput "$DataRoot\indicocr-$port.out.log" -RedirectStandardError $errLog -PassThru
    } finally {
        $env:OCR_HOST = $previousHost
    }
}

# The model server can take up to 90 seconds to start. HTTP 200 alone does not mean ready.
$deadline = (Get-Date).AddSeconds(105)
do {
    if ($worker -and $worker.HasExited) { throw "IndicOCR exited before startup. Check $errLog." }
    try {
        $health = Invoke-RestMethod -Uri "$url/health" -TimeoutSec 4 -MaximumRedirection 0
        break
    } catch {
        if (!$worker) { throw "Port $port is occupied but IndicOCR health check failed: $_" }
        if ((Get-Date) -ge $deadline) { throw "IndicOCR startup timed out. Check $errLog." }
        Start-Sleep -Milliseconds 500
    }
} while ($true)
if ($health.model -notlike 'ai4bharat/indicocr*' -or !$health.ready -or !$health.llamaServerRunning) {
    throw "IndicOCR is not ready at $url/health. Check the model files and internal llama server."
}
Write-Host "IndicOCR ready: $url/health"
if ($Expose) {
    if (!(Get-NetTCPConnection -State Listen -LocalAddress '0.0.0.0' -LocalPort $port -ErrorAction SilentlyContinue)) {
        throw "IndicOCR is not listening on the LAN on port $port."
    }
    Get-NetIPAddress -AddressFamily IPv4 -AddressState Preferred |
        Where-Object { $_.IPAddress -notmatch '^(127\.|169\.254\.)' } |
        ForEach-Object { Write-Host "IndicOCR LAN: http://$($_.IPAddress):$port/docs (trusted networks only)" }
}
