param([Parameter(Mandatory = $true)][string]$Source, [string]$Log = "$env:TEMP\dualo-vdd-repair.log")
# Répare l'écran virtuel de Dualo : retire les périphériques Root\MttVDD vides, en recrée un seul,
# puis y installe le pilote. Doit tourner en administrateur.
$ErrorActionPreference = 'Continue'
Start-Transcript -Path $Log -Force | Out-Null
$hwid = 'Root\MttVDD'
$inf = Join-Path $Source 'MttVDD.inf'

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class DualoVdd2 {
  [StructLayout(LayoutKind.Sequential)] public struct SP_DEVINFO_DATA { public int cbSize; public Guid ClassGuid; public int DevInst; public IntPtr Reserved; }
  [DllImport("setupapi.dll", SetLastError = true)] static extern IntPtr SetupDiCreateDeviceInfoList(ref Guid g, IntPtr hwnd);
  [DllImport("setupapi.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool SetupDiCreateDeviceInfo(IntPtr set, string name, ref Guid g, string desc, IntPtr hwnd, int flags, ref SP_DEVINFO_DATA d);
  [DllImport("setupapi.dll", SetLastError = true, CharSet = CharSet.Unicode, EntryPoint = "SetupDiSetDeviceRegistryPropertyW")] static extern bool SetupDiSetDeviceRegistryProperty(IntPtr set, ref SP_DEVINFO_DATA d, int prop, byte[] buf, int size);
  [DllImport("setupapi.dll", SetLastError = true)] static extern bool SetupDiCallClassInstaller(int fn, IntPtr set, ref SP_DEVINFO_DATA d);
  [DllImport("setupapi.dll", SetLastError = true)] static extern bool SetupDiDestroyDeviceInfoList(IntPtr set);
  [DllImport("newdev.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool UpdateDriverForPlugAndPlayDevices(IntPtr hwnd, string hwid, string inf, int flags, out bool reboot);
  public static string Create(string hwid) {
    Guid display = new Guid("4d36e968-e325-11ce-bfc1-08002be10318");
    IntPtr set = SetupDiCreateDeviceInfoList(ref display, IntPtr.Zero);
    try {
      SP_DEVINFO_DATA d = new SP_DEVINFO_DATA(); d.cbSize = Marshal.SizeOf(typeof(SP_DEVINFO_DATA));
      if (!SetupDiCreateDeviceInfo(set, "Display", ref display, null, IntPtr.Zero, 1, ref d)) return "create " + Marshal.GetLastWin32Error().ToString("X");
      byte[] ids = System.Text.Encoding.Unicode.GetBytes(hwid + "\0\0");
      if (!SetupDiSetDeviceRegistryProperty(set, ref d, 1, ids, ids.Length)) return "hwid " + Marshal.GetLastWin32Error().ToString("X");
      if (!SetupDiCallClassInstaller(0x19, set, ref d)) return "register " + Marshal.GetLastWin32Error().ToString("X");
      return "ok";
    } finally { SetupDiDestroyDeviceInfoList(set); }
  }
  public static string Install(string hwid, string inf) {
    bool reboot;
    if (!UpdateDriverForPlugAndPlayDevices(IntPtr.Zero, hwid, inf, 1, out reboot)) return "update " + Marshal.GetLastWin32Error().ToString("X");
    return "ok reboot=" + reboot;
  }
}
"@

Write-Output "== 1. Retrait des périphériques Root\MttVDD existants"
# Only this driver's devices: other virtual screens (Parsec, spacedesk…) are not ours.
$devs = Get-PnpDevice -Class Display -ErrorAction SilentlyContinue | Where-Object { $_.HardwareID -contains $hwid }
foreach ($d in $devs) { Write-Output "retire $($d.InstanceId)"; & pnputil.exe /remove-device "$($d.InstanceId)" | Out-String | Write-Output }

Write-Output "== 2. Création d'un seul périphérique"
Write-Output ([DualoVdd2]::Create($hwid))

Write-Output "== 3. Installation du pilote sur ce périphérique"
$r = [DualoVdd2]::Install($hwid, $inf)
Write-Output "SetupAPI : $r"
if ($r -notlike 'ok*') {
  & pnputil.exe /add-driver "$inf" /install | Out-String | Write-Output
  & pnputil.exe /scan-devices | Out-String | Write-Output
}
Start-Sleep -Seconds 3

Write-Output "== 4. État"
foreach ($d in (Get-PnpDevice -Class Display -ErrorAction SilentlyContinue | Where-Object { $_.InstanceId -like 'ROOT\DISPLAY\*' })) {
  $p = (Get-PnpDeviceProperty -InstanceId $d.InstanceId -KeyName 'DEVPKEY_Device_ProblemCode' -ErrorAction SilentlyContinue).Data
  $infp = (Get-PnpDeviceProperty -InstanceId $d.InstanceId -KeyName 'DEVPKEY_Device_DriverInfPath' -ErrorAction SilentlyContinue).Data
  Write-Output "DEVICE $($d.InstanceId) status=$($d.Status) problem=$p inf=$infp name=$($d.FriendlyName)"
}
Stop-Transcript | Out-Null
