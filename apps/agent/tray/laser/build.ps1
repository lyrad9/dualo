# Builds agent\tray\laser.exe (laser pointer overlay) with the C# compiler that comes with Windows.
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
& $csc /nologo /target:winexe /optimize+ "/out:$here\..\laser.exe" /r:System.Windows.Forms.dll /r:System.Drawing.dll "$here\laser.cs"
exit $LASTEXITCODE
