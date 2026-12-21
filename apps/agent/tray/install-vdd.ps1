param(
  [Parameter(Mandatory = $true)][string]$Source,   # folder holding MttVDD.inf / MttVDD.dll / mttvdd.cat / vdd_settings.xml
  [string]$Log = "$env:TEMP\dualo-vdd-install.log"
)
# Installe l'écran virtuel (Virtual Display Driver, MIT, VirtualDrivers) pour le « second écran » de Dualo.
# Doit tourner en administrateur. Crée le périphérique Root\MttVDD puis y installe le pilote.
$ErrorActionPreference = 'Stop'
Start-Transcript -Path $Log -Force | Out-Null
try {
  # Le pilote lit ses réglages (nombre d'écrans, résolutions) ici.
  $settingsDir = 'C:\VirtualDisplayDriver'
  New-Item -ItemType Directory -Force -Path $settingsDir | Out-Null
  Copy-Item -Force (Join-Path $Source 'vdd_settings.xml') (Join-Path $settingsDir 'vdd_settings.xml')

  Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class DualoVdd {
  [StructLayout(LayoutKind.Sequential)] public struct SP_DEVINFO_DATA { public int cbSize; public Guid ClassGuid; public int DevInst; public IntPtr Reserved; }
  [DllImport("setupapi.dll", SetLastError = true)] static extern IntPtr SetupDiCreateDeviceInfoList(ref Guid g, IntPtr hwnd);
  [DllImport("setupapi.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool SetupDiCreateDeviceInfo(IntPtr set, string name, ref Guid g, string desc, IntPtr hwnd, int flags, ref SP_DEVINFO_DATA d);
  [DllImport("setupapi.dll", SetLastError = true, CharSet = CharSet.Unicode, EntryPoint = "SetupDiSetDeviceRegistryPropertyW")] static extern bool SetupDiSetDeviceRegistryProperty(IntPtr set, ref SP_DEVINFO_DATA d, int prop, byte[] buf, int size);
  [DllImport("setupapi.dll", SetLastError = true)] static extern bool SetupDiCallClassInstaller(int fn, IntPtr set, ref SP_DEVINFO_DATA d);
  [DllImport("setupapi.dll", SetLastError = true)] static extern bool SetupDiDestroyDeviceInfoList(IntPtr set);
  [DllImport("newdev.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool UpdateDriverForPlugAndPlayDevices(IntPtr hwnd, string hwid, string inf, int flags, out bool reboot);

  public static void CreateRootDevice(string hwid) {
    Guid display = new Guid("4d36e968-e325-11ce-bfc1-08002be10318");
    IntPtr set = SetupDiCreateDeviceInfoList(ref display, IntPtr.Zero);
    try {
      SP_DEVINFO_DATA d = new SP_DEVINFO_DATA(); d.cbSize = Marshal.SizeOf(typeof(SP_DEVINFO_DATA));
      if (!SetupDiCreateDeviceInfo(set, "Display", ref display, null, IntPtr.Zero, 1 /*DICD_GENERATE_ID*/, ref d)) throw new System.ComponentModel.Win32Exception();
      byte[] ids = System.Text.Encoding.Unicode.GetBytes(hwid + "\0\0");
      if (!SetupDiSetDeviceRegistryProperty(set, ref d, 1 /*SPDRP_HARDWAREID*/, ids, ids.Length)) throw new System.ComponentModel.Win32Exception();
      if (!SetupDiCallClassInstaller(0x19 /*DIF_REGISTERDEVICE*/, set, ref d)) throw new System.ComponentModel.Win32Exception();
    } finally { SetupDiDestroyDeviceInfoList(set); }
  }
  public static bool InstallDriver(string hwid, string inf) {
    bool reboot;
    if (!UpdateDriverForPlugAndPlayDevices(IntPtr.Zero, hwid, inf, 1 /*INSTALLFLAG_FORCE*/, out reboot)) throw new System.ComponentModel.Win32Exception();
    return reboot;
  }
}
"@

  $hwid = 'Root\MttVDD'
  $inf = Join-Path $Source 'MttVDD.inf'
  $existing = Get-PnpDevice -ErrorAction SilentlyContinue | Where-Object { $_.HardwareID -contains $hwid }
  if (-not $existing) {
    Write-Output 'Création du périphérique Root\MttVDD'
    [DualoVdd]::CreateRootDevice($hwid)
  } else {
    Write-Output 'Périphérique déjà présent : mise à jour du pilote'
  }
  # Windows' own tool adds the package to the driver store and installs it on Root\MttVDD.
  $out = & pnputil.exe /add-driver "$inf" /install 2>&1 | Out-String
  Write-Output $out
  if ($LASTEXITCODE -ne 0 -and $LASTEXITCODE -ne 3010) {
    # Fallback: the SetupAPI call (as devcon does).
    $reboot = [DualoVdd]::InstallDriver($hwid, $inf)
    Write-Output "Pilote installé (SetupAPI). Redémarrage nécessaire : $reboot"
  } else {
    Write-Output "Pilote installé (pnputil, code $LASTEXITCODE)."
  }
  Start-Sleep -Seconds 2
  Get-PnpDevice -ErrorAction SilentlyContinue | Where-Object { $_.HardwareID -contains $hwid } | ForEach-Object { Write-Output "Périphérique : $($_.FriendlyName) [$($_.Status)] $($_.InstanceId)" }
  Write-Output 'RESULT=ok'
} catch {
  Write-Output "RESULT=error $($_.Exception.Message)"
  exit 1
} finally {
  Stop-Transcript | Out-Null
}
