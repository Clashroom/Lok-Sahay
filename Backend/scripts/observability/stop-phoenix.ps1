. "$PSScriptRoot\common.ps1"
$state = Get-Content "$Store\server.json" -Raw | ConvertFrom-Json
$worker = Get-Process -Id $state.id -ErrorAction SilentlyContinue
if (!$worker) { Write-Host 'Already stopped.'; return }
if ($worker.StartTime.ToUniversalTime().Ticks.ToString() -ne $state.started -or
    (Get-CimInstance Win32_Process -Filter "ProcessId=$($worker.Id)").CommandLine -notmatch 'phoenix_http\.py') {
    throw 'Process identity changed. Refusing to stop it.'
}
Stop-Process -InputObject $worker
Wait-Process -Id $worker.Id -Timeout 10 -ErrorAction SilentlyContinue
Write-Host 'Phoenix stopped. Data retained.'
