<#
MediCore CMMS - public HTTPS for the WhatsApp webhook from a LOCAL Windows server.
Installs Cloudflare Tunnel (cloudflared) as a Windows service. The tunnel makes an
outbound connection to Cloudflare, so no inbound port needs to be opened on the router.

Prerequisites:
  - A domain managed by Cloudflare (free plan is enough), e.g. medicore.example.com
  - MediCore already installed with scripts\install-windows.ps1 (listens on port 8080)

Usage (Administrator PowerShell, from the repository folder):
  powershell -ExecutionPolicy Bypass -File deploy\windows\setup-tunnel.ps1 -Hostname medicore.example.com
#>
param(
  [Parameter(Mandatory = $true)][string]$Hostname,
  [string]$TunnelName = 'medicore',
  [int]$Port = 8080
)

$ErrorActionPreference = 'Stop'
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) { Write-Host 'Please run this script in an Administrator PowerShell window.' -ForegroundColor Red; exit 1 }

# 1. Install cloudflared
if (-not (Get-Command cloudflared -ErrorAction SilentlyContinue)) {
  winget install --id Cloudflare.cloudflared -e --accept-package-agreements --accept-source-agreements
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}
$cf = (Get-Command cloudflared -ErrorAction Stop).Source
Write-Host "cloudflared found at $cf"

# 2. Authorise this computer with your Cloudflare account (opens a browser once)
$userDir = Join-Path $env:USERPROFILE '.cloudflared'
if (-not (Test-Path (Join-Path $userDir 'cert.pem'))) {
  Write-Host 'Sign in to Cloudflare in the browser window that opens and choose your domain.' -ForegroundColor Yellow
  & $cf tunnel login
}

# 3. Create the tunnel (reuse it if it already exists)
$existing = & $cf tunnel list --output json | ConvertFrom-Json | Where-Object { $_.name -eq $TunnelName } | Select-Object -First 1
if (-not $existing) {
  & $cf tunnel create $TunnelName | Out-Null
  $existing = & $cf tunnel list --output json | ConvertFrom-Json | Where-Object { $_.name -eq $TunnelName } | Select-Object -First 1
}
$tunnelId = $existing.id
Write-Host "Tunnel $TunnelName ($tunnelId)"

# 4. Public DNS name for the tunnel (skipped if it already exists)
try { & $cf tunnel route dns $TunnelName $Hostname | Out-Null; Write-Host "DNS route created for $Hostname" }
catch { Write-Host "DNS route for $Hostname was not changed (it may already exist)." -ForegroundColor Yellow }

# 5. Config and credentials in the folder the cloudflared service reads
$svcDir = Join-Path $env:ProgramData 'cloudflared'
New-Item -ItemType Directory -Force -Path $svcDir | Out-Null
Copy-Item (Join-Path $userDir "$tunnelId.json") (Join-Path $svcDir "$tunnelId.json") -Force
@"
tunnel: $tunnelId
credentials-file: $svcDir\$tunnelId.json
ingress:
  - hostname: $Hostname
    service: http://localhost:$Port
  - service: http_status:404
"@ | Set-Content -Path (Join-Path $svcDir 'config.yml') -Encoding UTF8

# 6. Run as a Windows service that starts with the computer
$svc = Get-Service -Name cloudflared -ErrorAction SilentlyContinue
if (-not $svc) { & $cf service install | Out-Null }
Restart-Service -Name cloudflared
Start-Sleep -Seconds 3
Write-Host ''
Write-Host "Done. Test from any network:  https://$Hostname/api/health" -ForegroundColor Green
Write-Host "Webhook callback URL for Meta:  https://$Hostname/api/whatsapp/webhook"
