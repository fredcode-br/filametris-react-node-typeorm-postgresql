# Shared by iniciar.ps1 and backup.ps1 (dot-sourced). Finds and starts Docker Desktop.

function Find-DockerDesktop {
  $candidates = @()
  # Uninstall entry written by the installer (any install folder).
  foreach ($key in @(
      'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\Docker Desktop',
      'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\Docker Desktop')) {
    $loc = (Get-ItemProperty -Path $key -ErrorAction SilentlyContinue).InstallLocation
    if ($loc) { $candidates += Join-Path $loc 'Docker Desktop.exe' }
  }
  # docker.exe lives in <install>\resources\bin.
  $cli = Get-Command docker -ErrorAction SilentlyContinue
  if ($cli) {
    $candidates += Join-Path (Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $cli.Source))) 'Docker Desktop.exe'
  }
  foreach ($root in @($env:ProgramW6432, $env:ProgramFiles, ${env:ProgramFiles(x86)}, "$env:LOCALAPPDATA\Programs")) {
    if ($root) { $candidates += Join-Path $root 'Docker\Docker\Docker Desktop.exe' }
  }
  foreach ($c in $candidates) { if ($c -and (Test-Path $c)) { return $c } }
  # Start menu shortcut, as a last resort.
  foreach ($dir in @("$env:ProgramData\Microsoft\Windows\Start Menu\Programs", "$env:APPDATA\Microsoft\Windows\Start Menu\Programs")) {
    $lnk = Get-ChildItem -Path $dir -Filter 'Docker Desktop.lnk' -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($lnk) { return $lnk.FullName }
  }
  return $null
}

function Test-Docker {
  docker info *> $null
  return $LASTEXITCODE -eq 0
}

# Starts Docker Desktop if the engine is not answering and waits up to $seconds for it.
function Start-DockerDesktop([int]$seconds = 240) {
  if (Test-Docker) { return }
  $exe = Find-DockerDesktop
  if (-not $exe) { throw 'Docker Desktop não encontrado. Abra o Docker Desktop e tente de novo.' }
  Start-Process -FilePath $exe | Out-Null
  $deadline = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $deadline) {
    if (Test-Docker) { return }
    Start-Sleep -Seconds 5
  }
  throw "O Docker não ficou pronto em $([math]::Round($seconds / 60)) minutos."
}
