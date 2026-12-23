<#
.SYNOPSIS
  Restores a Filametris backup (.dump made by backup.ps1) into the Docker Compose database.

.DESCRIPTION
  Replaces ALL current data with the backup. Before that, saves a safety backup of the current
  database next to the chosen file (filametris-antes-da-restauracao-*.dump). The API is stopped
  during the restore and started again afterwards.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\restore.ps1 -DumpFile "D:\...\Backups\filametris-2026-12-23_1230.dump"
#>
param(
  [Parameter(Mandatory = $true)][string]$DumpFile,
  [string]$ProjectDir = '',
  [switch]$Yes
)

# Native commands report through $LASTEXITCODE; 'Stop' would turn their stderr into errors (PowerShell 5.1).
$ErrorActionPreference = 'Continue'
# $PSScriptRoot is not available in param defaults on Windows PowerShell 5.1.
if (-not $ProjectDir) { $ProjectDir = Split-Path -Parent $PSCommandPath }
if ((Split-Path -Leaf $ProjectDir) -eq 'scripts') { $ProjectDir = Split-Path -Parent $ProjectDir }
if (-not (Test-Path $DumpFile)) { Write-Output "Arquivo não encontrado: $DumpFile"; exit 1 }
Set-Location $ProjectDir
if (-not $Yes) {
  $answer = Read-Host "Isto substitui TODOS os dados atuais pelo backup $([IO.Path]::GetFileName($DumpFile)). Digite SIM para continuar"
  if ($answer -ne 'SIM') { Write-Output 'Cancelado.'; exit 1 }
}

docker compose up -d postgres | Out-Null
$safety = Join-Path (Split-Path -Parent $DumpFile) "filametris-antes-da-restauracao-$(Get-Date -Format 'yyyy-MM-dd_HHmmss').dump"
docker compose exec -T postgres pg_dump -U filametris -d filametris -Fc -f /tmp/safety.dump
if ($LASTEXITCODE -eq 0) {
  docker compose cp postgres:/tmp/safety.dump $safety | Out-Null
  Write-Output "Cópia de segurança dos dados atuais: $safety"
}

docker compose stop api | Out-Null
docker compose cp $DumpFile postgres:/tmp/restore.dump | Out-Null
docker compose exec -T postgres pg_restore -U filametris -d filametris --clean --if-exists --no-owner /tmp/restore.dump
$code = $LASTEXITCODE
docker compose exec -T postgres rm -f /tmp/restore.dump /tmp/safety.dump | Out-Null
docker compose start api | Out-Null
if ($code -ne 0) { Write-Output 'pg_restore terminou com avisos ou erros; confira os dados.'; exit $code }
Write-Output 'Backup restaurado. A API foi reiniciada.'
