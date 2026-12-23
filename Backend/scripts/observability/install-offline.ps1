param([Parameter(Mandatory)][string]$Bundle, [Parameter(Mandatory)][string]$ChecksumDigest,
      [switch]$Start)
. "$PSScriptRoot\common.ps1"
$Bundle = (Get-Item -LiteralPath $Bundle).FullName
if ((Get-FileHash "$Bundle\checksums.json").Hash -ne $ChecksumDigest) { throw 'Checksum list not trusted' }
$expected = Get-Content "$Bundle\checksums.json" -Raw | ConvertFrom-Json
$actual = @(Get-ArtifactList $Bundle)
if (Compare-Object $expected $actual -Property path,sha256 -CaseSensitive) { throw 'Missing, modified or extra files' }
$manifest = Get-Content "$Bundle\dependency-manifest.json" -Raw | ConvertFrom-Json
if ($manifest.platform -ne (Get-PlatformInfo) -or ($manifest.sources -join ',') -ne ((Get-SourceHashes) -join ',')) {
    throw 'Runtime or project mismatch; prepare again from the matching checkout'
}
$env:PIP_NO_INDEX = '1'
$env:npm_config_offline = 'true'
New-Item -ItemType Directory -Force $DataRoot | Out-Null
if (Test-Path "$DataRoot\venv") { throw 'Existing venv: stop Phoenix and rename the old venv before reinstalling.' }
Invoke-Checked py.exe -3.13 -m venv "$DataRoot\venv"
Invoke-Checked $VenvPython -m pip install --no-index --only-binary=:all: --find-links "$Bundle\wheels" -r "$Bundle\requirements.lock"
Invoke-Checked $VenvPython -m pip check
Invoke-Checked $VenvPython -c 'import phoenix, phoenix.server.main;print(phoenix.__version__)'
$run = [guid]::NewGuid().ToString('N')
$cache = "$DataRoot\cache-$run"
Copy-Item "$Bundle\npm" $cache -Recurse -Force
foreach ($app in 'Backend','Frontend') {
    $dir = (Resolve-Path "$Repo\$app").Path
    $stage = (New-Item -ItemType Directory "$dir\.offline-$run").FullName
    Copy-Item "$dir\package*.json" $stage
    Push-Location $stage
    try {
        Invoke-Checked npm.cmd ci --offline --include=dev --ignore-scripts --no-fund --no-audit --cache $cache
        if ($app -eq 'Backend') {
            Copy-Item "$Bundle\native\*" node_modules -Recurse -Force
            Invoke-Checked node.exe -e "require('onnxruntime-node');require('@prisma/client');require('@opentelemetry/otlp-transformer')"
            Invoke-Checked '.\node_modules\ffmpeg-static\ffmpeg.exe' -version
        }
        Invoke-Checked npm.cmd ls --offline --depth=0
    } finally { Pop-Location }
    if (Test-Path "$dir\node_modules") {
        $backup = New-Item -ItemType Directory "$dir\.backup-$run"
        Move-Item -LiteralPath "$dir\node_modules" -Destination $backup.FullName
        Write-Host "Old dependencies preserved in $backup"
    }
    Move-Item -LiteralPath "$stage\node_modules" -Destination $dir
}
Push-Location $Backend
try {
    Invoke-Checked npm.cmd run typecheck
    Invoke-Checked node.exe --test --test-timeout=30000 scripts/observability/tracing.test.cjs
} finally { Pop-Location }
if ($Start) {
    & "$PSScriptRoot\start-phoenix.ps1"
    & "$PSScriptRoot\start-app.ps1"
}
