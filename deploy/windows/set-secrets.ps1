<#
MediCore CMMS - store WhatsApp and AI secrets as machine environment variables.
The MediCore scheduled task starts Node with these variables. Values are typed at a
hidden prompt, so they never appear in the terminal, the repository or the chat.
Press Enter at a prompt to keep the current value.

Usage (Administrator PowerShell):
  powershell -ExecutionPolicy Bypass -File deploy\windows\set-secrets.ps1
#>
$ErrorActionPreference = 'Stop'
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) { Write-Host 'Please run this script in an Administrator PowerShell window.' -ForegroundColor Red; exit 1 }

$secretNames = 'WHATSAPP_VERIFY_TOKEN', 'WHATSAPP_APP_SECRET', 'WHATSAPP_ACCESS_TOKEN', 'OPENAI_API_KEY'
$plainNames  = 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_ALLOWED_NUMBERS', 'WHATSAPP_DIGEST_TEMPLATE', 'WHATSAPP_TEMPLATE_LANG', 'WHATSAPP_DIGEST_HOUR', 'MEDICORE_AI_MODEL'

function Read-Plain($secure) {
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

foreach ($name in $secretNames + $plainNames) {
  $current = [Environment]::GetEnvironmentVariable($name, 'Machine')
  $status = if ($current) { 'set' } else { 'not set' }
  if ($secretNames -contains $name) {
    $value = Read-Plain (Read-Host "$name [$status] (Enter to keep)" -AsSecureString)
  } else {
    $value = Read-Host "$name [$status, current: $current] (Enter to keep)"
  }
  if ($value -and $value.Trim()) {
    [Environment]::SetEnvironmentVariable($name, $value.Trim(), 'Machine')
  }
}

Write-Host ''
Write-Host 'Restarting MediCore so it picks up the new values...'
if (Get-ScheduledTask -TaskName 'MediCore CMMS' -ErrorAction SilentlyContinue) {
  Stop-ScheduledTask -TaskName 'MediCore CMMS' -ErrorAction SilentlyContinue
  Start-ScheduledTask -TaskName 'MediCore CMMS'
  Write-Host 'MediCore restarted.' -ForegroundColor Green
} else {
  Write-Host 'MediCore task not found. Run scripts\install-windows.ps1 first.' -ForegroundColor Yellow
}
