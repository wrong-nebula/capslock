# CAPSLOCK Windows 11 Native Installer (Zero-Admin HKCU)
# Installs capslock.exe, registers capslock:// protocol, sets up background daemon & Win32 tray agent.
[CmdletBinding()]
param(
    [string]$BinaryPath = ""
)

$ErrorActionPreference = "Stop"
$InstallDir = Join-Path $env:LOCALAPPDATA "Capslock"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = Resolve-Path (Join-Path $ScriptDir "..\..")

if (-not $BinaryPath) {
    $Candidate = Join-Path $RepoRoot "target\release\capslock.exe"
    if (-not (Test-Path $Candidate)) {
        Write-Host "==> Building release capslock.exe..." -ForegroundColor Green
        Push-Location $RepoRoot
        cargo build --release -p capslock-cli
        Pop-Location
    }
    $BinaryPath = $Candidate
}

New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
$DestExe = Join-Path $InstallDir "capslock.exe"
Copy-Item -Force $BinaryPath $DestExe
Copy-Item -Force (Join-Path $ScriptDir "capslock-tray.ps1") (Join-Path $InstallDir "capslock-tray.ps1")
$IconSrc = Join-Path $RepoRoot "Resources\AppIcon.ico"
if (Test-Path $IconSrc) {
    Copy-Item -Force $IconSrc (Join-Path $InstallDir "AppIcon.ico")
}

# Add %LOCALAPPDATA%\Capslock to User PATH if absent
$UserPath = [Environment]::GetEnvironmentVariable("Path", "User")
if (-not ($UserPath -split ";" | Where-Object { $_ -eq $InstallDir })) {
    [Environment]::SetEnvironmentVariable("Path", "$UserPath;$InstallDir", "User")
    Write-Host "==> Added $InstallDir to User PATH"
}

# Register capslock:// URI protocol under HKCU (no Administrator elevation required)
$ProtoKey = "HKCU:\Software\Classes\capslock"
New-Item -Path $ProtoKey -Force | Out-Null
Set-ItemProperty -Path $ProtoKey -Name "(Default)" -Value "URL:CAPSLOCK Universal Portal"
Set-ItemProperty -Path $ProtoKey -Name "URL Protocol" -Value ""
New-Item -Path "$ProtoKey\shell\open\command" -Force | Out-Null
Set-ItemProperty -Path "$ProtoKey\shell\open\command" -Name "(Default)" -Value "`"$DestExe`" portal `"%1`""

# Register silent background daemon at user logon
$Action = New-ScheduledTaskAction -Execute $DestExe -Argument "daemon"
$Trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$Settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero)
Register-ScheduledTask -TaskName "CapslockDaemon" -Action $Action -Trigger $Trigger -Settings $Settings -Force | Out-Null

# Start the daemon now unless CAPSLOCK is already running (1337, or 4820 if 1337 is taken)
$Running = $false
foreach ($Port in 1337, 4820) {
    try {
        $Spec = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/v1/spec" -TimeoutSec 1
        if ("$($Spec.spec)".StartsWith("capslock/")) { $Running = $true }
    } catch { }
}
if (-not $Running) {
    Start-Process -FilePath $DestExe -ArgumentList "daemon" -WindowStyle Hidden
}

Write-Host "==> CAPSLOCK installed for Windows 11!" -ForegroundColor Green
Write-Host "    CLI:    $DestExe doctor"
Write-Host "    Tray:   powershell -WindowStyle Hidden -File `"$InstallDir\capslock-tray.ps1`""
Write-Host "    Portal: capslock://launch/swingverse"
