<#
.SYNOPSIS
  Backup of the Filametris database (Docker Compose) into a folder, keeping the newest N files.

.DESCRIPTION
  Writes <BackupDir>\filametris-AAAA-MM-DD_HHmmss.dump (pg_dump custom format), checks that the
  file can be read back (pg_restore --list) and deletes only older files named filametris-20*.dump (restore.ps1's safety copies are kept)
  in that folder beyond -Keep. Starts Docker Desktop and the postgres container if needed.
  Every run is logged to <BackupDir>\backup.log.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\backup.ps1 -BackupDir "D:\Filametris\Backups"
#>
param(
  [Parameter(Mandatory = $true)][string]$BackupDir,
  [string]$ProjectDir = '',
  [int]$Keep = 30
)

# Native commands report through $LASTEXITCODE; 'Stop' would turn their stderr into errors (PowerShell 5.1).
$ErrorActionPreference = 'Continue'
# $PSScriptRoot is not available in param defaults on Windows PowerShell 5.1.
if (-not $ProjectDir) { $ProjectDir = Split-Path -Parent $PSCommandPath }
if ((Split-Path -Leaf $ProjectDir) -eq 'scripts') { $ProjectDir = Split-Path -Parent $ProjectDir }
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null
$log = Join-Path $BackupDir 'backup.log'
function Log([string]$msg) {
  $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $msg"
  Add-Content -Path $log -Value $line -Encoding UTF8
  Write-Output $line
}

function Wait-Docker([int]$seconds) {
  $deadline = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $deadline) {
    docker info *> $null
    if ($LASTEXITCODE -eq 0) { return $true }
    Start-Sleep -Seconds 5
  }
  return $false
}

try {
  Set-Location $ProjectDir
  docker info *> $null
  if ($LASTEXITCODE -ne 0) {
    $exe = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
    if (Test-Path $exe) {
      Log 'Docker parado: abrindo o Docker Desktop.'
      Start-Process $exe | Out-Null
    }
    if (-not (Wait-Docker 240)) { throw 'O Docker não ficou disponível em 4 minutos.' }
  }

  docker compose up -d postgres *> $null
  if ($LASTEXITCODE -ne 0) { throw 'Não foi possível iniciar o container do banco.' }
  $ready = $false
  for ($i = 0; $i -lt 30; $i++) {
    docker compose exec -T postgres pg_isready -U filametris -d filametris *> $null
    if ($LASTEXITCODE -eq 0) { $ready = $true; break }
    Start-Sleep -Seconds 2
  }
  if (-not $ready) { throw 'O banco não respondeu.' }

  $name = "filametris-$(Get-Date -Format 'yyyy-MM-dd_HHmmss').dump"
  $target = Join-Path $BackupDir $name
  docker compose exec -T postgres pg_dump -U filametris -d filametris -Fc -f /tmp/backup.dump
  if ($LASTEXITCODE -ne 0) { throw 'pg_dump falhou.' }
  docker compose exec -T postgres pg_restore --list /tmp/backup.dump *> $null
  if ($LASTEXITCODE -ne 0) { throw 'O arquivo de backup gerado não pôde ser lido.' }
  docker compose cp postgres:/tmp/backup.dump $target *> $null
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $target) -or (Get-Item $target).Length -eq 0) {
    throw 'Não foi possível copiar o backup para a pasta.'
  }
  docker compose exec -T postgres rm -f /tmp/backup.dump *> $null
  Log "OK $name ($([math]::Round((Get-Item $target).Length / 1KB)) KB)"

  $old = Get-ChildItem -Path $BackupDir -Filter 'filametris-20*.dump' |
    Sort-Object LastWriteTime -Descending | Select-Object -Skip $Keep
  foreach ($f in $old) {
    Remove-Item $f.FullName
    Log "Removido backup antigo $($f.Name)"
  }
  exit 0
}
catch {
  Log "ERRO $($_.Exception.Message)"
  exit 1
}
