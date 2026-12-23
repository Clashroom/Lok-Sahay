$ErrorActionPreference = 'Stop'
$Backend = (Resolve-Path "$PSScriptRoot\..\..").Path
$Repo = Split-Path $Backend
$DataRoot = Join-Path $env:LOCALAPPDATA 'Lok-Sahay\Observability'
$VenvPython = Join-Path $DataRoot 'venv\Scripts\python.exe'
$Store = Join-Path $DataRoot 'phoenix'
$env:NEXT_TELEMETRY_DISABLED = '1'
$env:PIP_DISABLE_PIP_VERSION_CHECK = '1'
$env:npm_config_update_notifier = 'false'

function Invoke-Checked {
    $Program = $args[0]
    $parameters = @($args | Select-Object -Skip 1)
    & $Program @parameters
    if ($LASTEXITCODE -ne 0) { throw "$Program failed (exit $LASTEXITCODE)" }
}

function Get-PlatformInfo {
    $py = Invoke-Checked py.exe -3.13 -c 'import sys,sysconfig;print(sys.version.split()[0],sysconfig.get_platform())'
    $node = Invoke-Checked node.exe -p 'process.version+process.arch'
    $npm = Invoke-Checked npm.cmd --version
    if ($py -notmatch '^3\.13\.\d+ win-amd64$' -or $node -notmatch '^v24\..*x64$') {
        throw 'Use x64 Windows, CPython 3.13 and Node 24 x64.'
    }
    return "$py / $node / npm $npm"
}

function Get-ArtifactList([string]$Root) {
    Get-ChildItem -LiteralPath $Root -Recurse -File -Force | ForEach-Object {
        $relative = $_.FullName.Substring($Root.Length + 1)
        if ($relative -ne 'checksums.json') {
            [pscustomobject]@{ path = $relative; sha256 = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash }
        }
    }
}

function Get-SourceHashes {
    foreach ($file in @('Backend\package.json','Backend\package-lock.json','Frontend\package.json',
            'Frontend\package-lock.json','Backend\prisma\schema.prisma','Backend\offline\requirements.txt')) {
        (Get-FileHash -LiteralPath "$Repo\$file" -Algorithm SHA256).Hash
    }
}

function Invoke-LocalProbe([string]$Url, [switch]$Post) {
    $http = [System.Net.HttpWebRequest]::Create($Url)
    $http.AllowAutoRedirect = $false
    $http.Proxy = $null
    $http.Timeout = 4000
    if ($Post) {
        $http.Method = 'POST'
        $http.ContentType = 'application/x-protobuf'
        $http.ContentLength = 0
    }
    $response = $http.GetResponse()
    try {
        if ([int]$response.StatusCode -ne 200) { throw "Unexpected HTTP status: $($response.StatusCode)" }
    } finally { $response.Dispose() }
}
