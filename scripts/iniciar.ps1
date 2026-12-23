<#
.SYNOPSIS
  Starts Filametris (Docker Desktop and the containers, if needed) and opens it in the browser.

.DESCRIPTION
  Used by the desktop shortcut (see criar-atalho.ps1). If everything is already running, the
  browser opens at once. Errors are shown in a message box; details go to scripts\iniciar.log.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\iniciar.ps1
#>
param(
  [string]$ProjectDir = '',
  [string]$Url = 'http://localhost:8080'
)

# Native commands report through $LASTEXITCODE; 'Stop' would turn their stderr into errors (PowerShell 5.1).
$ErrorActionPreference = 'Continue'
if (-not $ProjectDir) { $ProjectDir = Split-Path -Parent $PSCommandPath }
if ((Split-Path -Leaf $ProjectDir) -eq 'scripts') { $ProjectDir = Split-Path -Parent $ProjectDir }
$log = Join-Path $ProjectDir 'scripts\iniciar.log'
function Log([string]$msg) {
  $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $msg"
  Add-Content -Path $log -Value $line -Encoding UTF8
  Write-Output $line
}

function Test-Url([string]$u) {
  try {
    $r = Invoke-WebRequest -Uri $u -UseBasicParsing -TimeoutSec 5
    return $r.StatusCode -eq 200
  } catch { return $false }
}

function Wait-Until([scriptblock]$check, [int]$seconds) {
  $deadline = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $deadline) {
    if (& $check) { return $true }
    Start-Sleep -Seconds 3
  }
  return $false
}

try {
  Set-Location $ProjectDir
  # Already running: just open it.
  if ((Test-Url $Url) -and (Test-Url 'http://localhost:3333/health')) {
    Start-Process $Url
    exit 0
  }

  docker info *> $null
  if ($LASTEXITCODE -ne 0) {
    $exe = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
    if (-not (Test-Path $exe)) { throw 'Docker Desktop não encontrado. Instale ou abra o Docker.' }
    Log 'Abrindo o Docker Desktop...'
    Start-Process $exe | Out-Null
    $ok = Wait-Until { docker info *> $null; $LASTEXITCODE -eq 0 } 240
    if (-not $ok) { throw 'O Docker não ficou disponível em 4 minutos.' }
  }

  Log 'Iniciando o Filametris...'
  docker compose up -d *> $null
  if ($LASTEXITCODE -ne 0) { throw 'Não foi possível iniciar os containers (docker compose up).' }

  $ok = Wait-Until { (Test-Url 'http://localhost:3333/health') -and (Test-Url $Url) } 180
  if (-not $ok) { throw 'O Filametris não respondeu em 3 minutos.' }
  Log 'Pronto.'
  Start-Process $Url
  exit 0
}
catch {
  Log "ERRO $($_.Exception.Message)"
  Add-Type -AssemblyName System.Windows.Forms
  [System.Windows.Forms.MessageBox]::Show(
    "$($_.Exception.Message)`n`nDetalhes em $log",
    'Filametris',
    'OK',
    'Error'
  ) | Out-Null
  exit 1
}
