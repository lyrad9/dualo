# Run by Task Scheduler (outside the Claude app): what really exists for Windows.
$out = (Join-Path $PSScriptRoot "probe-demarrage.txt")
$r = @("vu le $(Get-Date)")
foreach ($f in @("dualo.exe", "uninstall.exe", "uxplay\bin\uxplay.exe", "agent\dist\agent.mjs")) {
  $p = "$env:LOCALAPPDATA\Dualo\$f"
  $r += "$f : " + $(if (Test-Path $p) { "$((Get-Item $p).Length) octets, $((Get-Item $p).LastWriteTime)" } else { "absent" })
}
$r += "Run : " + (Get-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run" -ErrorAction SilentlyContinue).Dualo
$r += "installeur en cours : " + [bool](Get-Process "Dualo_0.1.0_x64-setup" -ErrorAction SilentlyContinue)
$r | Set-Content $out -Encoding utf8
