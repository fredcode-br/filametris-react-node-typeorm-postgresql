<#
.SYNOPSIS
  Registers a daily Windows scheduled task that runs backup.ps1.

.DESCRIPTION
  Runs as the current user, only while signed in (Docker Desktop needs the user session).
  If the PC is off at the scheduled time, the task runs as soon as possible after it is on.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\install-backup-task.ps1 -BackupDir "D:\Extrumio\Backups" -At 12:30
#>
param(
  [Parameter(Mandatory = $true)][string]$BackupDir,
  [string]$At = '12:30',
  [int]$Keep = 30,
  # Former product name, kept so that running this again updates the existing task.
  [string]$TaskName = 'Filametris - backup diario'
)

$ErrorActionPreference = 'Stop'
$script = Join-Path $PSScriptRoot 'backup.ps1'
$project = Split-Path -Parent $PSScriptRoot
$arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`" -BackupDir `"$BackupDir`" -ProjectDir `"$project`" -Keep $Keep"
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $arguments -WorkingDirectory $project
$trigger = New-ScheduledTaskTrigger -Daily -At $At
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 30) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
Write-Output "Tarefa '$TaskName' agendada todo dia às $At (salva em $BackupDir, mantém $Keep backups)."
