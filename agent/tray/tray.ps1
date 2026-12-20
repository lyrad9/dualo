param(
  [int]$Port = 4747,
  [string]$IconPath,
  [int]$ParentPid,
  [switch]$Welcome
)
# Icône Dualo près de l'horloge Windows. Se ferme toute seule si l'agent s'arrête.
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$base = "http://localhost:$Port"
$notify = New-Object System.Windows.Forms.NotifyIcon
$notify.Icon = New-Object System.Drawing.Icon($IconPath)
$notify.Text = "Dualo - en marche"
$notify.Visible = $true

function Open-Page([string]$hash) { Start-Process "$base/$hash" }

# Windows notifications under the name "Dualo" (not "Windows PowerShell"): register the app id
# with its name and icon, then send real toasts. Balloons stay as a fallback.
$script:toaster = $null
try {
  $key = "HKCU:\Software\Classes\AppUserModelId\Dualo"
  New-Item -Path $key -Force | Out-Null
  Set-ItemProperty -Path $key -Name DisplayName -Value "Dualo"
  $png = Join-Path $PSScriptRoot "dualo.png"
  if (Test-Path $png) { Set-ItemProperty -Path $key -Name IconUri -Value $png }
  [void][Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
  [void][Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime]
  $script:toaster = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier("Dualo")
} catch { $script:toaster = $null }

function Show-Note([string]$title, [string]$body, [string]$hash, [bool]$warn) {
  if ($script:toaster) {
    try {
      $e = { param($t) [Security.SecurityElement]::Escape([string]$t) }
      $url = & $e "$base/$hash"
      $xml = "<toast activationType=`"protocol`" launch=`"$url`"><visual><binding template=`"ToastGeneric`"><text>$(& $e $title)</text>"
      if ($body) { $xml += "<text>$(& $e $body)</text>" }
      $xml += "</binding></visual></toast>"
      $doc = New-Object Windows.Data.Xml.Dom.XmlDocument
      $doc.LoadXml($xml)
      $script:toaster.Show((New-Object Windows.UI.Notifications.ToastNotification $doc))
      return
    } catch { }
  }
  $script:balloonTarget = $hash
  $icon = if ($warn) { [System.Windows.Forms.ToolTipIcon]::Warning } else { [System.Windows.Forms.ToolTipIcon]::Info }
  $notify.ShowBalloonTip(6000, $title, $(if ($body) { $body } else { " " }), $icon)
}

$menu = New-Object System.Windows.Forms.ContextMenuStrip
$open = $menu.Items.Add("Ouvrir Dualo")
$open.Font = New-Object System.Drawing.Font($open.Font, [System.Drawing.FontStyle]::Bold)
$open.add_Click({ Open-Page "" })
$pair = $menu.Items.Add("Connecter un iPhone")
$pair.add_Click({ Open-Page "#/pair" })
$settings = $menu.Items.Add("Réglages")
$settings.add_Click({ Open-Page "#/settings" })
[void]$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))
$quit = $menu.Items.Add("Quitter Dualo")
$quit.add_Click({
  try { Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:$Port/api/quit" -TimeoutSec 3 | Out-Null } catch {}
  $notify.Visible = $false
  [System.Windows.Forms.Application]::Exit()
})
$notify.ContextMenuStrip = $menu
$notify.add_MouseClick({ param($s, $e) if ($e.Button -eq [System.Windows.Forms.MouseButtons]::Left) { Open-Page "" } })
$script:balloonTarget = "#/pair"
$notify.add_BalloonTipClicked({ Open-Page $script:balloonTarget })

if ($Welcome) {
  Show-Note "Dualo est prêt" "Clique ici pour connecter ton iPhone." "#/pair" $false
}

$script:piloted = $false
$script:lastNote = -1
$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 2000
$timer.add_Tick({
  # Tooltip of the icon: who is piloting this PC right now.
  try {
    $st = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/api/remote/status" -TimeoutSec 1
    if ($st.active) {
      $who = if ($st.names -and $st.names.Count -gt 0) { ($st.names -join ", ") } else { "un iPhone" }
      $notify.Text = ("Dualo - piloté par " + $who).Substring(0, [Math]::Min(63, ("Dualo - piloté par " + $who).Length))
    } elseif ($script:piloted) {
      $notify.Text = "Dualo - en marche"
    }
    $script:piloted = [bool]$st.active
  } catch {}
  # Dualo's notifications for this PC become Windows notifications.
  try {
    $since = [Math]::Max(0, $script:lastNote)
    $feed = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/api/notifications?since=$since" -TimeoutSec 1
    $list = @($feed.notes)
    if ($script:lastNote -lt 0) {
      # First run: don't replay the history.
      $script:lastNote = if ($list.Count) { ($list | Measure-Object -Property id -Maximum).Maximum } else { 0 }
    } elseif ($list.Count) {
      $script:lastNote = ($list | Measure-Object -Property id -Maximum).Maximum
      # Oldest first, three at most (the rest stay in Dualo › Notifications).
      $sorted = @($list | Sort-Object id)
      $shown = @($sorted | Select-Object -Last 3)
      foreach ($n in $shown) {
        $hash = if ($n.link) { $n.link } else { "#/notifications" }
        Show-Note ([string]$n.title) ([string]$n.body) $hash ($n.kind -eq "pair" -or $n.kind -eq "remote")
      }
    }
  } catch {}
  if (-not (Get-Process -Id $ParentPid -ErrorAction SilentlyContinue)) {
    $notify.Visible = $false
    $notify.Dispose()
    [System.Windows.Forms.Application]::Exit()
  }
})
$timer.Start()

[System.Windows.Forms.Application]::Run()
