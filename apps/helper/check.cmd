@echo off
rem Verifie, depuis Windows, que le programme natif se compile pour macOS et Linux (sans le lier).
rem Prealable : rustup target add x86_64-unknown-linux-gnu aarch64-apple-darwin
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat" >nul || exit /b 1
set "PATH=%USERPROFILE%\.cargo\bin;%PATH%"
cd /d "%~dp0"
if "%~1"=="" (
  cargo check --target x86_64-unknown-linux-gnu || exit /b 1
  cargo check --target aarch64-apple-darwin
) else cargo check --target %1 --target-dir target\%1
