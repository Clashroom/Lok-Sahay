param([switch]$Live, [ValidateSet('en','hi','mr')][string]$Language = 'en',
      [switch]$Sensitive, [switch]$Protected, [switch]$Invalid, [switch]$ViaFrontend)
. "$PSScriptRoot\common.ps1"
if (!$Live) {
    Push-Location $Backend
    try { Invoke-Checked node.exe --test --test-timeout=30000 scripts/observability/tracing.test.cjs }
    finally { Pop-Location }
    return
}
$messages = @{
    en = 'A synthetic pothole needs repair.'
    hi = ('"\u0938\u0921\u093c\u0915 \u092a\u0930 \u0917\u0921\u094d\u0922\u093e \u0939\u0948\u0964"' | ConvertFrom-Json)
    mr = ('"\u0930\u0938\u094d\u0924\u094d\u092f\u093e\u0935\u0930 \u0916\u0921\u094d\u0921\u093e \u0906\u0939\u0947."' | ConvertFrom-Json)
}
$data = @{
    text = $messages[$Language]
    language = $Language
    sensitive = $Sensitive.IsPresent
    protectedFiling = $Protected.IsPresent
    categoryOptions = @(@{id='C001';category='Roads';subcategory='Potholes';department='Public Works';defaultPriority='HIGH'})
    talukaOptions = @('Nanded')
    localityOptions = @()
}
if ($Invalid) { $data = @{} }
$bytes = [Text.Encoding]::UTF8.GetBytes(($data | ConvertTo-Json -Depth 6))
$port = if ($ViaFrontend) { 5173 } else { 3001 }
$http = [System.Net.HttpWebRequest]::Create("http://127.0.0.1:$port/api/chat")
$http.Headers['Origin'] = "http://127.0.0.1:$port"
$http.Method = 'POST'
$http.ContentType = 'application/json'
$http.Headers['X-Session-Id'] = 'synthetic-demo'
$http.Proxy = $null
$http.AllowAutoRedirect = $false
$http.Timeout = 200000
$stream = $http.GetRequestStream()
try { $stream.Write($bytes,0,$bytes.Length) } finally { $stream.Dispose() }
try { $result = $http.GetResponse() }
catch [System.Net.WebException] {
    if (!$Invalid -or [int]$_.Exception.Response.StatusCode -ne 400) { throw }
    $result = $_.Exception.Response
}
try {
    Write-Host "Synthetic request: HTTP $([int]$result.StatusCode)"
    if ((!$Invalid -and [int]$result.StatusCode -ne 200) -or ($Invalid -and [int]$result.StatusCode -ne 400)) {
        throw 'Unexpected chat status.'
    }
} finally { $result.Dispose() }
