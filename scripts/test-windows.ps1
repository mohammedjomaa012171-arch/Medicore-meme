# MediCore CMMS AI - Windows post-install verification
# Run from PowerShell after starting the application:
#   powershell -ExecutionPolicy Bypass -File scripts\test-windows.ps1
[CmdletBinding()]
param(
  [string]$Url = 'http://localhost:8080'
)

$ErrorActionPreference = 'Stop'
$failed = $false

function Pass([string]$Message) { Write-Host "[PASS] $Message" -ForegroundColor Green }
function Warn([string]$Message) { Write-Host "[INFO] $Message" -ForegroundColor Cyan }
function Fail([string]$Message) {
  Write-Host "[FAIL] $Message" -ForegroundColor Red
  $script:failed = $true
}

Write-Host ''
Write-Host 'MediCore CMMS AI - Windows readiness check' -ForegroundColor White
Write-Host "Target: $Url"
Write-Host ''

# Runtime check: the repository documents Node.js 24 LTS. The source currently
# declares >=22.13.0, so report compatibility separately from the recommended runtime.
$nodeCommand = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCommand) {
  Fail 'Node.js was not found on PATH. Install Node.js 24 LTS and reopen PowerShell.'
} else {
  $nodeText = (& node --version).Trim()
  try {
    $nodeVersion = [version]($nodeText.TrimStart('v'))
    if ($nodeVersion -lt [version]'22.13.0') {
      Fail "Node.js $nodeText is below the application minimum (22.13.0)."
    } elseif ($nodeVersion.Major -lt 24) {
      Warn "Node.js $nodeText meets the declared minimum; Node.js 24 LTS is the documented deployment runtime."
    } else {
      Pass "Node.js $nodeText detected."
    }
  } catch {
    Fail "Could not parse Node.js version: $nodeText"
  }
}

# Confirm this is the application folder, not an arbitrary working directory.
$root = Split-Path -Parent $PSScriptRoot
$required = @('package.json', 'server\server.js', 'server\db.js', 'public\index.html', 'config\libre.config.example.json')
foreach ($relative in $required) {
  if (Test-Path (Join-Path $root $relative)) { Pass "Found $relative" }
  else { Fail "Missing required application file: $relative" }
}

# Validate the optional local configuration without printing secrets.
$configPath = Join-Path $root 'config\libre.config.json'
if (Test-Path $configPath) {
  try {
    $cfg = Get-Content $configPath -Raw | ConvertFrom-Json
    if ($cfg.port -and ([int]$cfg.port -lt 1 -or [int]$cfg.port -gt 65535)) {
      Fail 'Configured port is outside the valid TCP port range.'
    } else {
      Pass 'Local configuration file contains valid JSON.'
    }
  } catch {
    Fail 'Local configuration file is not valid JSON. Review config\libre.config.json.'
  }
} else {
  Warn 'No local config found; the application will use its built-in defaults until installation creates one.'
}

# Verify the public health and first-run status endpoints.
$base = $Url.TrimEnd('/')
try {
  $health = Invoke-RestMethod -Uri "$base/api/health" -Method Get -TimeoutSec 8
  if ($health.ok -eq $true) {
    Pass "Health endpoint is responding (application version $($health.version))."
  } else {
    Fail 'Health endpoint responded, but did not return ok=true.'
  }
} catch {
  Fail "Cannot reach $base/api/health. Start MediCore and verify the configured port and Windows Firewall."
}

try {
  $setup = Invoke-RestMethod -Uri "$base/api/setup/status" -Method Get -TimeoutSec 8
  if ($setup.needsSetup -eq $true) {
    Warn 'First-run setup is still required: create the hospital administrator in the browser.'
  } elseif ($setup.needsSetup -eq $false) {
    Pass 'An administrator account already exists; first-run setup is complete.'
  } else {
    Warn 'Setup status endpoint responded with an unrecognized payload.'
  }
} catch {
  Fail "Cannot read $base/api/setup/status."
}

Write-Host ''
if ($failed) {
  Write-Host 'Readiness check completed with failures. Resolve the items above before hospital use.' -ForegroundColor Red
  exit 1
}
Write-Host 'All required checks passed. This verifies basic Windows runtime and HTTP availability only; it is not a clinical, security, backup-restore or production acceptance test.' -ForegroundColor Green
exit 0
