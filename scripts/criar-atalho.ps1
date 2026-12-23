<#
.SYNOPSIS
  Creates the "Filametris" shortcut on the desktop. It starts the system and opens the browser.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\criar-atalho.ps1
#>
param([string]$Name = 'Filametris')

$ErrorActionPreference = 'Stop'
$scripts = Split-Path -Parent $PSCommandPath
$project = Split-Path -Parent $scripts
# GetFolderPath follows a desktop moved to OneDrive.
$desktop = [Environment]::GetFolderPath('Desktop')
$path = Join-Path $desktop "$Name.lnk"

$shell = New-Object -ComObject WScript.Shell
$lnk = $shell.CreateShortcut($path)
$lnk.TargetPath = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$lnk.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$scripts\iniciar.ps1`""
$lnk.WorkingDirectory = $project
$lnk.IconLocation = "$scripts\filametris.ico,0"
$lnk.Description = 'Inicia o Filametris e abre no navegador'
$lnk.WindowStyle = 7 # minimized
$lnk.Save()
Write-Output "Atalho criado: $path"
