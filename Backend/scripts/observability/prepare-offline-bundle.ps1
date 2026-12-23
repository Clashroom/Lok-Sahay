# Run ONLY on the connected, matching Windows preparation machine.
param([Parameter(Mandatory)][string]$Bundle)
. "$PSScriptRoot\common.ps1"
$platform = Get-PlatformInfo
$Bundle = (New-Item -ItemType Directory -Path $Bundle).FullName
$work = (New-Item -ItemType Directory -Path (Join-Path $env:TEMP ([guid]::NewGuid()))).FullName
Write-Host "Disposable preparation directory: $work"
Invoke-Checked py.exe -3.13 -m venv "$work\venv"
$python = "$work\venv\Scripts\python.exe"
Invoke-Checked $python -m pip download --only-binary=:all: --dest "$Bundle\wheels" -r "$Backend\offline\requirements.txt"
Invoke-Checked $python -m pip install --no-index --find-links "$Bundle\wheels" -r "$Backend\offline\requirements.txt"
Invoke-Checked $python -m pip check
Invoke-Checked $python -m pip freeze | Set-Content "$Bundle\requirements.lock" -Encoding ascii
Invoke-Checked $python -c 'import phoenix, phoenix.server.main;print(phoenix.__version__)'

foreach ($app in 'Backend','Frontend') {
    $stage = (New-Item -ItemType Directory "$work\$app").FullName
    Copy-Item "$Repo\$app\package*.json" $stage
    Copy-Item "$Repo\$app\package-lock.json" "$Bundle\$app-lock.json"
    Push-Location $stage
    try {
        if ($app -eq 'Backend') {
            New-Item -ItemType Directory prisma | Out-Null
            Copy-Item "$Backend\prisma\schema.prisma" prisma
        }
        Invoke-Checked npm.cmd ci --include=dev --no-audit --no-fund --cache "$work\cache"
        if ($app -eq 'Backend') {
            Invoke-Checked npm.cmd run db:generate
            # Lifecycle scripts can download binaries outside npm's cache.
            foreach ($relative in '.prisma\client','@prisma\engines','ffmpeg-static\ffmpeg.exe','onnxruntime-node\bin') {
                $dest = "$Bundle\native\$relative"
                New-Item -ItemType Directory -Force (Split-Path $dest) | Out-Null
                Copy-Item -LiteralPath "node_modules\$relative" -Destination $dest -Recurse -Force
            }
        }
        # Rehearse offline resolution in another empty directory.
        $check = New-Item -ItemType Directory "$work\$app-check"
        Copy-Item 'package*.json' $check.FullName
        Push-Location $check.FullName
        try { Invoke-Checked npm.cmd ci --offline --include=dev --ignore-scripts --no-fund --no-audit --cache "$work\cache" }
        finally { Pop-Location }
    } finally { Pop-Location }
}
New-Item -ItemType Directory "$Bundle\npm" | Out-Null
Copy-Item "$work\cache\_cacache" "$Bundle\npm" -Recurse -Force
[ordered]@{
    platform = $platform
    sources = @(Get-SourceHashes)
    python = @(Get-Content "$Bundle\requirements.lock")
    npmLocks = @('Backend-lock.json','Frontend-lock.json')
} | ConvertTo-Json -Depth 5 | Set-Content "$Bundle\dependency-manifest.json" -Encoding utf8
@(Get-ArtifactList $Bundle) | ConvertTo-Json | Set-Content "$Bundle\checksums.json" -Encoding utf8
Write-Host 'Record this digest separately from the bundle:'
(Get-FileHash "$Bundle\checksums.json").Hash
