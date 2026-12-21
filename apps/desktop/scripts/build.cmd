@echo off
rem Compile l'installeur Windows de Dualo avec l'environnement C++ de Visual Studio (cl.exe, SDK Windows).
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat" >nul || exit /b 1
set "PATH=%USERPROFILE%\.cargo\bin;%PATH%"
cd /d "%~dp0.."
rem Temporary files on the project's drive: building the installer needs several hundred MB.
set "TEMP=%CD%\src-tauri\target\tmp"
set "TMP=%TEMP%"
if not exist "%TEMP%" mkdir "%TEMP%"
npm run build
