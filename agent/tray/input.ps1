# Rejoue sur Windows les gestes envoyés par l'iPhone (souris, molette, clavier)
# et renseigne l'agent sur les écrans et le curseur.
# Lit une commande par ligne sur l'entrée standard :
#   absv <x> <y>              placer le curseur en pixels du bureau virtuel (tous écrans)
#   abs <x 0..1> <y 0..1>     placer le curseur (bureau virtuel normalisé, ancien format)
#   rel <dx> <dy>             déplacer le curseur de dx, dy pixels
#   down|up <left|right|middle>
#   wheel <delta> / hwheel <delta>
#   key <vk> <down|up|tap> [ext]
#   text <base64 utf-16>
#   screens                   -> "screens <json>" (écrans en pixels physiques)
#   pos                       -> "pos <x> <y> <forme>" (arrow, ibeam, hand, wait, ns, ew, nwse, nesw, move, none)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class DualoInput {
  [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx; public int dy; public uint mouseData; public uint dwFlags; public uint time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort wVk; public ushort wScan; public uint dwFlags; public uint time; public IntPtr extra; }
  [StructLayout(LayoutKind.Explicit)] struct UNION { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
  [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public UNION u; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int x; public int y; }
  [StructLayout(LayoutKind.Sequential)] public struct CURSORINFO { public int cbSize; public int flags; public IntPtr hCursor; public POINT pt; }
  [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, INPUT[] inputs, int size);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern uint GetClipboardSequenceNumber();
  [DllImport("user32.dll")] static extern bool GetCursorInfo(ref CURSORINFO ci);
  [DllImport("user32.dll")] static extern IntPtr LoadCursor(IntPtr inst, int id);
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] public struct DISPLAY_DEVICE {
    public int cb; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string DeviceName;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceString; public int StateFlags;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceID; [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceKey;
  }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplayDevices(string dev, uint i, ref DISPLAY_DEVICE dd, uint flags);
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] public struct DEVMODE {
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmDeviceName; public short dmSpecVersion; public short dmDriverVersion; public short dmSize; public short dmDriverExtra; public int dmFields;
    public int dmPositionX; public int dmPositionY; public int dmDisplayOrientation; public int dmDisplayFixedOutput; public short dmColor; public short dmDuplex; public short dmYResolution; public short dmTTOption; public short dmCollate;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string dmFormName; public short dmLogPixels; public int dmBitsPerPel; public int dmPelsWidth; public int dmPelsHeight; public int dmDisplayFlags; public int dmDisplayFrequency;
    public int dmICMMethod; public int dmICMIntent; public int dmMediaType; public int dmDitherType; public int dmReserved1; public int dmReserved2; public int dmPanningWidth; public int dmPanningHeight;
  }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplaySettings(string dev, int mode, ref DEVMODE dm);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int ChangeDisplaySettingsEx(string dev, ref DEVMODE dm, IntPtr hwnd, int flags, IntPtr param);
  /// Set a monitor to the closest supported mode (60 Hz preferred). Returns "ok WxH".
  public static string SetRes(string dev, int w, int h) {
    DEVMODE best = new DEVMODE(); bool found = false; int bestScore = int.MaxValue;
    DEVMODE m = new DEVMODE(); m.dmSize = (short)Marshal.SizeOf(typeof(DEVMODE));
    for (int i = 0; EnumDisplaySettings(dev, i, ref m); i++) {
      int score = Math.Abs(m.dmPelsWidth - w) + Math.Abs(m.dmPelsHeight - h) + (m.dmDisplayFrequency == 60 ? 0 : 5);
      if (score < bestScore) { bestScore = score; best = m; found = true; }
      m = new DEVMODE(); m.dmSize = (short)Marshal.SizeOf(typeof(DEVMODE));
    }
    if (!found) return "error no-modes";
    best.dmFields = 0x80000 | 0x100000 | 0x400000; // width, height, frequency
    int r = ChangeDisplaySettingsEx(dev, ref best, IntPtr.Zero, 0x1 /*CDS_UPDATEREGISTRY*/, IntPtr.Zero);
    return r == 0 ? "ok " + best.dmPelsWidth + "x" + best.dmPelsHeight : "error " + r;
  }
  public static string Adapter(string deviceName) {
    DISPLAY_DEVICE d = new DISPLAY_DEVICE(); d.cb = Marshal.SizeOf(typeof(DISPLAY_DEVICE));
    for (uint i = 0; EnumDisplayDevices(null, i, ref d, 0); i++) { if (d.DeviceName == deviceName) return d.DeviceString; d.cb = Marshal.SizeOf(typeof(DISPLAY_DEVICE)); }
    return "";
  }

  static void Send(INPUT[] list) { SendInput((uint)list.Length, list, Marshal.SizeOf(typeof(INPUT))); }
  static void Send(INPUT i) { Send(new INPUT[] { i }); }
  static INPUT Mouse(int dx, int dy, uint data, uint flags) {
    INPUT i = new INPUT(); i.type = 0; i.u.mi.dx = dx; i.u.mi.dy = dy; i.u.mi.mouseData = data; i.u.mi.dwFlags = flags; return i;
  }
  public static void MoveAbs(double x, double y) {
    // MOVE | ABSOLUTE | VIRTUALDESK : 0..65535 covers every monitor.
    Send(Mouse((int)Math.Round(x * 65535), (int)Math.Round(y * 65535), 0, 0x0001 | 0x8000 | 0x4000));
  }
  public static void MoveVirtual(int px, int py) {
    int vx = GetSystemMetrics(76), vy = GetSystemMetrics(77), vw = GetSystemMetrics(78), vh = GetSystemMetrics(79);
    double nx = (px - vx) * 65535.0 / Math.Max(1, vw - 1), ny = (py - vy) * 65535.0 / Math.Max(1, vh - 1);
    Send(Mouse((int)Math.Round(nx), (int)Math.Round(ny), 0, 0x0001 | 0x8000 | 0x4000));
  }
  public static void MoveRel(int dx, int dy) { Send(Mouse(dx, dy, 0, 0x0001)); }
  public static void Button(string b, bool down) {
    uint f = b == "right" ? (down ? 0x0008u : 0x0010u) : b == "middle" ? (down ? 0x0020u : 0x0040u) : (down ? 0x0002u : 0x0004u);
    Send(Mouse(0, 0, 0, f));
  }
  public static void Wheel(int delta, bool horizontal) { Send(Mouse(0, 0, unchecked((uint)delta), horizontal ? 0x1000u : 0x0800u)); }
  public static void Key(ushort vk, bool down, bool extended) {
    INPUT i = new INPUT(); i.type = 1; i.u.ki.wVk = vk; i.u.ki.dwFlags = (down ? 0u : 0x0002u) | (extended ? 0x0001u : 0u); Send(i);
  }
  static INPUT Uni(char c, bool up) {
    INPUT i = new INPUT(); i.type = 1; i.u.ki.wScan = c; i.u.ki.dwFlags = 0x0004u | (up ? 0x0002u : 0u); return i;
  }
  public static void Text(string s) {
    for (int k = 0; k < s.Length; k++) {
      char c = s[k];
      if (c == '\r') continue;
      if (c == '\n') { Key(0x0D, true, false); Key(0x0D, false, false); continue; }
      if (char.IsHighSurrogate(c) && k + 1 < s.Length) {
        char lo = s[++k]; // emoji: both halves down, then up
        Send(new INPUT[] { Uni(c, false), Uni(lo, false), Uni(c, true), Uni(lo, true) });
        continue;
      }
      Send(new INPUT[] { Uni(c, false), Uni(c, true) });
    }
  }
  static readonly int[] Ids = { 32512, 32513, 32514, 32649, 32645, 32644, 32642, 32643, 32646, 32650 };
  static readonly string[] Names = { "arrow", "ibeam", "wait", "hand", "ns", "ew", "nwse", "nesw", "move", "wait" };
  public static string Pos() {
    CURSORINFO ci = new CURSORINFO(); ci.cbSize = Marshal.SizeOf(typeof(CURSORINFO));
    if (!GetCursorInfo(ref ci)) return "pos 0 0 arrow";
    string kind = (ci.flags & 1) == 0 ? "none" : "arrow";
    for (int k = 0; k < Ids.Length; k++) if (ci.hCursor == LoadCursor(IntPtr.Zero, Ids[k])) { kind = Names[k]; break; }
    return "pos " + ci.pt.x + " " + ci.pt.y + " " + kind;
  }
}
"@
[void][DualoInput]::SetProcessDPIAware()
$inv = [Globalization.CultureInfo]::InvariantCulture
$out = New-Object IO.StreamWriter([Console]::OpenStandardOutput(), (New-Object Text.UTF8Encoding $false))
$out.AutoFlush = $true
$out.WriteLine('ready')
while ($null -ne ($line = [Console]::In.ReadLine())) {
  try {
    $p = $line.Split(' ')
    switch ($p[0]) {
      'absv'   { [DualoInput]::MoveVirtual([int]$p[1], [int]$p[2]) }
      'abs'    { [DualoInput]::MoveAbs([double]::Parse($p[1], $inv), [double]::Parse($p[2], $inv)) }
      'rel'    { [DualoInput]::MoveRel([int]$p[1], [int]$p[2]) }
      'down'   { [DualoInput]::Button($p[1], $true) }
      'up'     { [DualoInput]::Button($p[1], $false) }
      'wheel'  { [DualoInput]::Wheel([int]$p[1], $false) }
      'hwheel' { [DualoInput]::Wheel([int]$p[1], $true) }
      'key'    {
        $ext = $p.Length -gt 3 -and $p[3] -eq 'ext'
        if ($p[2] -ne 'up') { [DualoInput]::Key([uint16]$p[1], $true, $ext) }
        if ($p[2] -ne 'down') { [DualoInput]::Key([uint16]$p[1], $false, $ext) }
      }
      'text'   { [DualoInput]::Text([Text.Encoding]::Unicode.GetString([Convert]::FromBase64String($p[1]))) }
      'pos'    { $out.WriteLine([DualoInput]::Pos()) }
      'clipget' {
        $t = ''
        try { if ([System.Windows.Forms.Clipboard]::ContainsText()) { $t = [System.Windows.Forms.Clipboard]::GetText() } } catch { }
        $out.WriteLine('clip ' + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($t)))
      }
      'clipseq' { $out.WriteLine('clipseq ' + [DualoInput]::GetClipboardSequenceNumber()) }
      'clipread' {
        # What is in the clipboard: files (Explorer Ctrl+C), an image (screenshot) or text.
        $dir = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($p[1]))
        $seq = [DualoInput]::GetClipboardSequenceNumber()
        $r = @{ kind = 'none'; seq = $seq }
        try {
          if ([System.Windows.Forms.Clipboard]::ContainsFileDropList()) {
            $r.kind = 'files'
            $r.files = @([System.Windows.Forms.Clipboard]::GetFileDropList() | ForEach-Object { [string]$_ })
          } elseif ([System.Windows.Forms.Clipboard]::ContainsImage()) {
            $img = [System.Windows.Forms.Clipboard]::GetImage()
            if ($img) {
              $file = Join-Path $dir ('clip-' + $seq + '.png')
              $img.Save($file, [System.Drawing.Imaging.ImageFormat]::Png)
              $img.Dispose()
              $r.kind = 'image'
              $r.file = $file
            }
          } elseif ([System.Windows.Forms.Clipboard]::ContainsText()) {
            $r.kind = 'text'
            $r.text = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes([System.Windows.Forms.Clipboard]::GetText()))
          }
        } catch { $r.error = $_.Exception.Message }
        $out.WriteLine('clipdata ' + (ConvertTo-Json $r -Compress))
      }
      'clipsetimg' {
        $file = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($p[1]))
        try {
          $bytes = [IO.File]::ReadAllBytes($file)
          $ms = New-Object IO.MemoryStream(,$bytes)
          $img = [System.Drawing.Image]::FromStream($ms)
          [System.Windows.Forms.Clipboard]::SetImage($img)
          $out.WriteLine('clipset ok')
        } catch { $out.WriteLine('clipset fail') }
      }
      'clipsetfiles' {
        $list = New-Object System.Collections.Specialized.StringCollection
        foreach ($b in $p[1].Split(',')) { [void]$list.Add([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($b))) }
        try { [System.Windows.Forms.Clipboard]::SetFileDropList($list) } catch { }
        $out.WriteLine('clipset ok')
      }
      'clipset' {
        $t = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($p[1]))
        try { [System.Windows.Forms.Clipboard]::SetText($t) } catch { }
        $out.WriteLine('clipset ok')
      }
      'setres' { $out.WriteLine('setres ' + [DualoInput]::SetRes($p[1], [int]$p[2], [int]$p[3])) }
      'screens' {
        # Screen.AllScreens is cached for the life of the process: drop the cache so a new monitor shows up.
        [System.Windows.Forms.Screen].GetField('screens', [Reflection.BindingFlags]'NonPublic,Static').SetValue($null, $null)
        $list = foreach ($s in [System.Windows.Forms.Screen]::AllScreens) {
          @{ x = $s.Bounds.X; y = $s.Bounds.Y; w = $s.Bounds.Width; h = $s.Bounds.Height; primary = $s.Primary; name = $s.DeviceName; adapter = [DualoInput]::Adapter($s.DeviceName) }
        }
        $out.WriteLine('screens ' + (ConvertTo-Json -Compress -InputObject @($list)))
      }
    }
  } catch {
    [Console]::Error.WriteLine("input.ps1: $($_.Exception.Message) <- $line")
  }
}
