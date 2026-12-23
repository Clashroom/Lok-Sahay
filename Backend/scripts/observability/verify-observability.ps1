param([switch]$Ingestion, [switch]$ViaFrontend)
. "$PSScriptRoot\common.ps1"
Invoke-Checked $VenvPython -m pip check
Invoke-LocalProbe 'http://127.0.0.1:6006/'
# An empty ExportTraceServiceRequest checks the OTLP route without inventing spans.
Invoke-LocalProbe 'http://127.0.0.1:6006/v1/traces' -Post
Invoke-LocalProbe 'http://127.0.0.1:3001/api/health'
if ($ViaFrontend) { Invoke-LocalProbe 'http://127.0.0.1:5173/api/health' }
Write-Host 'Phoenix UI, OTLP HTTP endpoint and backend reachable.'
if ($Ingestion) {
    function Get-ChatCount {
        $sql = @'
import pathlib, sqlite3, sys
uri = pathlib.Path(sys.argv[1]).as_uri() + '?mode=ro'
with sqlite3.connect(uri, uri=True) as db:
    print(db.execute('SELECT COUNT(*) FROM spans WHERE name=?', ('civic-intake-chat',)).fetchone()[0])
'@
        $count = $sql | & $VenvPython - "$Store\phoenix.db"
        if ($LASTEXITCODE) { throw 'Cannot inspect Phoenix SQLite spans; check version and database path.' }
        return [long]$count
    }
    $before = Get-ChatCount
    & "$PSScriptRoot\test-tracing.ps1" -Live -ViaFrontend:$ViaFrontend
    for ($i = 0; $i -lt 20; $i++) {
        Start-Sleep -Seconds 1
        if ((Get-ChatCount) -gt $before) { Write-Host 'New chat root persisted. Inspect children in Phoenix.'; return }
    }
    throw 'No new persisted chat root; check provider, sampling and project.'
}
