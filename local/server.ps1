# Serves the one-file app on this computer only. Needs nothing installed.
param([switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$file = Join-Path $PSScriptRoot 'balanceos-local.html'
if (-not (Test-Path -LiteralPath $file)) {
  Write-Host 'balanceos-local.html is missing. Extract the whole zip first, then run START.bat again.' -ForegroundColor Red
  exit 1
}
$bytes = [IO.File]::ReadAllBytes($file)
# Always the same port: the browser keeps saved data separately for each port.
$url = 'http://localhost:5180/'
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($url)
try { $listener.Start() } catch {
  $running = $false
  try { $running = (Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 3).Content -match 'BalanceOS' } catch {}
  if ($running) {
    Write-Host "BalanceOS is already running at $url"
    if (-not $NoBrowser) { Start-Process $url }
    exit 0
  }
  Write-Host "Could not start at ${url}: $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
Write-Host "BalanceOS is running at $url" -ForegroundColor Green
Write-Host 'Keep this window open while you use it. Close it to stop.'
if (-not $NoBrowser) { Start-Process $url }
while ($listener.IsListening) {
  $res = $listener.GetContext().Response
  # A tab closed half way must not stop the server.
  try {
    $res.ContentType = 'text/html; charset=utf-8'
    $res.Headers.Add('Cache-Control', 'no-store')
    $res.ContentLength64 = $bytes.Length
    $res.OutputStream.Write($bytes, 0, $bytes.Length)
    $res.Close()
  } catch {}
}
