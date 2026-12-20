# Builds agent\tray\ancs.exe (iPhone notifications over Bluetooth) with the C# compiler that
# comes with Windows (.NET Framework 4) and the Windows SDK's full API description (Windows.winmd).
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$winmd = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\UnionMetadata\10.*\Windows.winmd" | Sort-Object FullName | Select-Object -Last 1
if (-not $winmd) { Write-Error "Windows SDK introuvable (UnionMetadata\10.x\Windows.winmd)"; exit 1 }
$gac = "$env:WINDIR\Microsoft.NET\assembly\GAC_MSIL"
$runtime = Get-ChildItem "$gac\System.Runtime\*\System.Runtime.dll" | Select-Object -First 1
$interop = Get-ChildItem "$gac\System.Runtime.InteropServices.WindowsRuntime\*\System.Runtime.InteropServices.WindowsRuntime.dll" | Select-Object -First 1
$wrt = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\System.Runtime.WindowsRuntime.dll"
& $csc /nologo /target:exe /optimize+ "/out:$here\..\ancs.exe" "/r:$($winmd.FullName)" "/r:$($runtime.FullName)" "/r:$($interop.FullName)" "/r:$wrt" "$here\ancs.cs"
exit $LASTEXITCODE
