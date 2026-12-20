# Dualo media helper: volume, what is playing, media keys. Separate from input.ps1 so a slow
# read (Windows media sessions) never holds up the mouse of the remote control.
# One command per line on stdin, one answer line on stdout.
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class DualoKeys {
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  public static void Tap(byte vk) { keybd_event(vk, 0, 1, UIntPtr.Zero); keybd_event(vk, 0, 3, UIntPtr.Zero); }
}
"@
# Master volume of the default speakers (Core Audio).
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  int f(); int g(); int h(); int i();
  int SetMasterVolumeLevelScalar(float fLevel, Guid pguidEventContext);
  int j();
  int GetMasterVolumeLevelScalar(out float pfLevel);
  int k(); int l(); int m(); int n();
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, Guid pguidEventContext);
  int GetMute(out bool pbMute);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice { int Activate(ref Guid id, int clsCtx, int activationParams, out IAudioEndpointVolume aev); }
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator { int f(); int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorComObject { }
public static class DualoAudio {
  static IAudioEndpointVolume Vol() {
    var en = new MMDeviceEnumeratorComObject() as IMMDeviceEnumerator;
    IMMDevice dev = null;
    Marshal.ThrowExceptionForHR(en.GetDefaultAudioEndpoint(0, 1, out dev));
    IAudioEndpointVolume v = null;
    var id = typeof(IAudioEndpointVolume).GUID;
    Marshal.ThrowExceptionForHR(dev.Activate(ref id, 23, 0, out v));
    return v;
  }
  public static float GetVolume() { float v; Marshal.ThrowExceptionForHR(Vol().GetMasterVolumeLevelScalar(out v)); return v; }
  public static void SetVolume(float v) { Marshal.ThrowExceptionForHR(Vol().SetMasterVolumeLevelScalar(Math.Max(0f, Math.Min(1f, v)), Guid.Empty)); }
  public static bool GetMute() { bool m; Marshal.ThrowExceptionForHR(Vol().GetMute(out m)); return m; }
  public static void SetMute(bool m) { Marshal.ThrowExceptionForHR(Vol().SetMute(m, Guid.Empty)); }
}
"@

# What is playing (Spotify, YouTube in a browser, Films & TV…): Windows media sessions (WinRT).
$script:mediaMgr = $null
$script:asTask = $null
function Get-WinRt($op, [Type]$type) {
  if (-not $script:asTask) {
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $script:asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
  }
  $t = $script:asTask.MakeGenericMethod($type).Invoke($null, @($op))
  [void]$t.Wait(3000)
  $t.Result
}
function Get-MediaSession {
  if (-not $script:mediaMgr) {
    [void][Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
    $script:mediaMgr = Get-WinRt ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
  }
  $script:mediaMgr.GetCurrentSession()
}
$script:thumbKey = ''
# VLC 3 does not tell Windows what it plays (no media session): read its window title instead
# ("film.mkv - Lecteur multimédia VLC"). Empty when VLC is closed or has nothing open.
function Get-VlcTitle {
  $w = Get-Process vlc -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle } | Select-Object -First 1
  if (-not $w) { return '' }
  $t = [string]$w.MainWindowTitle
  if ($t -match '^(VLC media player|Lecteur multim.dia VLC)$') { return '' }
  return ($t -replace '\s+-\s+(VLC media player|Lecteur multim.dia VLC)$', '')
}
function Get-MediaState([string]$thumbFile) {
  $r = @{ stateKnown = $true; volume = [int][Math]::Round([DualoAudio]::GetVolume() * 100); muted = [DualoAudio]::GetMute(); playing = $false; app = ''; title = ''; artist = ''; album = ''; position = 0; duration = 0; canSeek = $false; thumb = '' }
  try {
    $s = Get-MediaSession
    if ($s) {
      $r.app = [string]$s.SourceAppUserModelId
      $info = $s.GetPlaybackInfo()
      $r.playing = ([string]$info.PlaybackStatus -eq 'Playing')
      $r.canSeek = [bool]$info.Controls.IsPlaybackPositionEnabled
      $tl = $s.GetTimelineProperties()
      $r.duration = [Math]::Round($tl.EndTime.TotalSeconds, 1)
      $pos = $tl.Position.TotalSeconds
      # The position is only updated now and then: add the time elapsed since.
      if ($r.playing) { $pos += ([DateTimeOffset]::Now - $tl.LastUpdatedTime).TotalSeconds }
      $r.position = [Math]::Round([Math]::Max(0, [Math]::Min($pos, [Math]::Max($r.duration, $pos))), 1)
      $p = Get-WinRt ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
      if ($p) {
        $r.title = [string]$p.Title; $r.artist = [string]$p.Artist; $r.album = [string]$p.AlbumTitle
        $key = "$($r.app)|$($r.title)|$($r.artist)"
        if ($p.Thumbnail -and $thumbFile) {
          if ($key -ne $script:thumbKey -or -not (Test-Path $thumbFile)) {
            try {
              $stream = Get-WinRt ($p.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
              $net = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream)
              $fs = [IO.File]::Create($thumbFile); $net.CopyTo($fs); $fs.Close(); $net.Dispose()
              $script:thumbKey = $key
            } catch { }
          }
          if (Test-Path $thumbFile) { $r.thumb = $key }
        }
      }
    }
  } catch { $r.error = $_.Exception.Message }
  # VLC has something open and no other player is playing: show VLC.
  $vlc = Get-VlcTitle
  if ($vlc -and -not $r.playing) {
    $r.app = 'vlc.exe'; $r.title = $vlc; $r.artist = ''; $r.album = ''; $r.thumb = ''
    $r.duration = 0; $r.position = 0; $r.canSeek = $false; $r.playing = $false
    # Its title does not change on pause: play or pause is unknown.
    $r.stateKnown = $false
  }
  $r
}
function Invoke-Media([string]$act, [string]$arg) {
  $s = $null
  try { $s = Get-MediaSession } catch { }
  $done = $false
  # VLC open and the Windows session (Chrome, Spotify…) not playing: the keys go to VLC.
  $sessionPlaying = $false
  try { $sessionPlaying = $s -and ([string]$s.GetPlaybackInfo().PlaybackStatus -eq 'Playing') } catch { }
  if ((Get-VlcTitle) -and -not $sessionPlaying) { $s = $null }
  if ($s) {
    try {
      $op = switch ($act) {
        'playpause' { $s.TryTogglePlayPauseAsync() }
        'next' { $s.TrySkipNextAsync() }
        'prev' { $s.TrySkipPreviousAsync() }
        'stop' { $s.TryStopAsync() }
        'seek' { $s.TryChangePlaybackPositionAsync([long]([double]::Parse($arg, [Globalization.CultureInfo]::InvariantCulture) * 10000000)) }
      }
      if ($op) { $done = [bool](Get-WinRt $op ([bool])) }
    } catch { }
  }
  if (-not $done) {
    # No session (or it refused): the keyboard's media keys.
    $vk = switch ($act) { 'playpause' { 0xB3 } 'next' { 0xB0 } 'prev' { 0xB1 } 'stop' { 0xB2 } default { 0 } }
    if ($vk) { [DualoKeys]::Tap([byte]$vk) }
  }
}
$inv = [Globalization.CultureInfo]::InvariantCulture
$out = New-Object IO.StreamWriter([Console]::OpenStandardOutput(), (New-Object Text.UTF8Encoding $false))
$out.AutoFlush = $true
$out.WriteLine('ready')
while ($null -ne ($line = [Console]::In.ReadLine())) {
  try {
    $p = $line.Split(' ')
    switch ($p[0]) {
      'mediastate' {
        $thumb = if ($p.Length -gt 1) { [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($p[1])) } else { '' }
        $out.WriteLine('mediastate ' + (ConvertTo-Json (Get-MediaState $thumb) -Compress))
      }
      'media' { Invoke-Media $p[1] $(if ($p.Length -gt 2) { $p[2] } else { '' }); $out.WriteLine('media ok') }
      'vol' { [DualoAudio]::SetVolume([double]::Parse($p[1], $inv) / 100); if ([DualoAudio]::GetMute()) { [DualoAudio]::SetMute($false) }; $out.WriteLine('media ok') }
      'mute' { [DualoAudio]::SetMute(-not [DualoAudio]::GetMute()); $out.WriteLine('media ok') }
    }
  } catch {
    $out.WriteLine('media error ' + $_.Exception.Message)
  }
}
