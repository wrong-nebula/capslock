# CAPSLOCK Windows 11 Native System Tray & Global Hotkey Companion
# Provides: Win32 NotifyIcon, quick world launcher, Human Approval Gate alerts, and Win+Alt+C overlay trigger.
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$CapslockExe = Join-Path $env:LOCALAPPDATA "Capslock\capslock.exe"
if (-not (Test-Path $CapslockExe)) { $CapslockExe = "capslock.exe" }

$Tray = New-Object System.Windows.Forms.NotifyIcon
$CustomIcon = Join-Path $env:LOCALAPPDATA "Capslock\AppIcon.ico"
if (Test-Path $CustomIcon) {
    $Tray.Icon = New-Object System.Drawing.Icon($CustomIcon)
} else {
    $Tray.Icon = [System.Drawing.SystemIcons]::Application
}
$Tray.Text = "CAPSLOCK Overlay"
$Tray.Visible = $true

$Menu = New-Object System.Windows.Forms.ContextMenuStrip
$OpenOverlay = $Menu.Items.Add("Open Command Overlay (Win+Alt+C)")
$OpenOverlay.Add_Click({ Start-Process -FilePath $CapslockExe -ArgumentList "overlay" -WindowStyle Hidden })

$OpenHud = $Menu.Items.Add("Toggle Floating In-Game HUD")
$OpenHud.Add_Click({ Start-Process -FilePath $CapslockExe -ArgumentList "hud" -WindowStyle Hidden })

$Menu.Items.Add("-") | Out-Null
$LaunchSwing = $Menu.Items.Add("Launch Swingverse (App Mode)")
$LaunchSwing.Add_Click({ Start-Process -FilePath $CapslockExe -ArgumentList "launch swingverse" -WindowStyle Hidden })

$LaunchSpawn = $Menu.Items.Add("Launch Spawn (App Mode)")
$LaunchSpawn.Add_Click({ Start-Process -FilePath $CapslockExe -ArgumentList "launch spawn-tokyo-loft" -WindowStyle Hidden })

$Menu.Items.Add("-") | Out-Null
$Quit = $Menu.Items.Add("Quit CAPSLOCK Tray")
$Quit.Add_Click({
    $Tray.Visible = $false
    [System.Windows.Forms.Application]::Exit()
})

$Tray.ContextMenuStrip = $Menu
$Tray.Add_DoubleClick({ Start-Process -FilePath $CapslockExe -ArgumentList "overlay" -WindowStyle Hidden })

# The bridge uses 1337, or 4820 when another program has 1337
function Get-CapslockState {
    foreach ($Port in 1337, 4820) {
        try {
            $Spec = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/v1/spec" -TimeoutSec 1
            if ("$($Spec.spec)".StartsWith("capslock/")) {
                return Invoke-RestMethod -Uri "http://127.0.0.1:$Port/v1/state" -TimeoutSec 1
            }
        } catch { }
    }
    throw "CAPSLOCK bridge offline"
}

# Poll the bridge every 3s for Human Approval Gate notifications
$LastPending = 0
$Timer = New-Object System.Windows.Forms.Timer
$Timer.Interval = 3000
$Timer.Add_Tick({
    try {
        $State = Get-CapslockState
        $Pending = [int]$State.pendingApprovals
        $Tray.Text = "CAPSLOCK · $($State.frontmostApp)"
        if ($Pending -gt $LastPending) {
            $Tray.ShowBalloonTip(4000, "CAPSLOCK Human Approval Gate", "$Pending AI agent proposal(s) awaiting approval.", [System.Windows.Forms.ToolTipIcon]::Warning)
        }
        $LastPending = $Pending
    } catch {
        $Tray.Text = "CAPSLOCK · Bridge Offline"
    }
})
$Timer.Start()

[System.Windows.Forms.Application]::Run()
