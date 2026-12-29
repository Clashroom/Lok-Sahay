param([switch]$Expose)
. "$PSScriptRoot\common.ps1"
if (!(Test-Path $VenvPython)) { throw 'Install the offline bundle first.' }
New-Item -ItemType Directory -Force $Store | Out-Null
$env:PHOENIX_WORKING_DIR = $Store
$env:PHOENIX_SQL_DATABASE_URL = 'sqlite:///' + ($Store -replace '\\','/') + '/phoenix.db'
$env:PHOENIX_HOST = if ($Expose) { '0.0.0.0' } else { '127.0.0.1' }
$allowedAddresses = if ($Expose) { @('0.0.0.0') } else { @('127.0.0.1','::1') }
$env:PHOENIX_PORT = '6006'
$env:PHOENIX_FULLSTORY_ORG = ''
$env:PHOENIX_SERVER_INSTRUMENTATION_OTLP_TRACE_COLLECTOR_HTTP_ENDPOINT = ''
$env:PHOENIX_SERVER_INSTRUMENTATION_OTLP_TRACE_COLLECTOR_GRPC_ENDPOINT = ''
$env:PHOENIX_ALLOW_EXTERNAL_RESOURCES = 'false'
$env:PHOENIX_ENABLE_PROMETHEUS = 'false'
$env:PHOENIX_COLLECTOR_ENDPOINT = 'http://127.0.0.1:6006'
$env:HF_HUB_OFFLINE = '1'
$env:TRANSFORMERS_OFFLINE = '1'
$env:DO_NOT_TRACK = '1'
$env:ANONYMIZED_TELEMETRY = 'false'
$env:OTEL_TRACES_EXPORTER = 'none'
$env:OTEL_METRICS_EXPORTER = 'none'
$env:OTEL_LOGS_EXPORTER = 'none'
$existing = Get-NetTCPConnection -State Listen -LocalPort 6006 -ErrorAction SilentlyContinue
if ($existing) {
    if ((Test-Path "$Store\server.json") -and $existing.LocalAddress -eq $env:PHOENIX_HOST) {
        $state = Get-Content "$Store\server.json" -Raw | ConvertFrom-Json
        $worker = Get-Process -Id $existing.OwningProcess
        if ($worker.Id -eq $state.id -and $worker.StartTime.ToUniversalTime().Ticks.ToString() -eq $state.started) {
            Invoke-LocalProbe 'http://127.0.0.1:6006/'
            Write-Host 'Phoenix already running: http://localhost:6006'
            return
        }
    }
    throw 'Phoenix port 6006 already in use.'
}
$proc = Start-Process -FilePath $VenvPython -ArgumentList ('"{0}\phoenix_http.py" serve' -f $PSScriptRoot) -PassThru -WindowStyle Hidden -WorkingDirectory $Store -RedirectStandardOutput "$Store\server.log" -RedirectStandardError "$Store\server-error.log"
# Windows venv launchers can spawn a separate Python worker.
try {
    for ($i = 0; $i -lt 90; $i++) {
        if ($proc.HasExited) {
            $reason = Get-Content "$Store\server-error.log" -Tail 1
            throw "Phoenix exited: $reason. Check $Store\server-error.log"
        }
        Start-Sleep -Seconds 1
        try { Invoke-LocalProbe 'http://127.0.0.1:6006/' } catch { continue }
        $listeners = @(Get-NetTCPConnection -State Listen -LocalPort 6006 -ErrorAction SilentlyContinue)
        if (!$listeners.Count -or ($listeners | Where-Object { $_.LocalAddress -notin $allowedAddresses })) {
            throw 'Could not verify the configured Phoenix listener.'
        }
        $owner = ($listeners | Where-Object LocalPort -eq 6006 | Select-Object -First 1).OwningProcess
        $worker = Get-Process -Id $owner
        if (Get-NetTCPConnection -State Listen -OwningProcess $owner -ErrorAction SilentlyContinue |
            Where-Object { $_.LocalAddress -notin $allowedAddresses }) {
            throw 'Unexpected Phoenix listener address.'
        }
        if ($owner -ne $proc.Id -and (Get-CimInstance Win32_Process -Filter "ProcessId=$owner").ParentProcessId -ne $proc.Id) {
            throw 'Unexpected HTTP listener owner.'
        }
        @{ id = $owner; started = $worker.StartTime.ToUniversalTime().Ticks.ToString() } |
            ConvertTo-Json | Set-Content "$Store\server.json"
        if ($Expose) { Write-Host 'Phoenix: http://<this-machine-ip>:6006 (LAN accessible)' }
        else { Write-Host 'Phoenix: http://localhost:6006' }
        return
    }
    throw 'Phoenix readiness timed out.'
} catch {
    if (!$proc.HasExited) { & taskkill.exe /T /PID $proc.Id /F | Out-Null }
    throw
}
