; Dualo starts other programs from its folder (Node, UxPlay, cloudflared, the webcam…). One still
; running keeps its files locked: they would survive an uninstall, or stay half-replaced by an update.
; Closing the window's program is not enough, so stop everything that runs from the install folder.
!macro DUALO_STOP_PROGRAMS
  !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
  ; The folder goes through the environment: a user name may hold quotes or accents.
  System::Call 'kernel32::SetEnvironmentVariable(t "DUALO_DIR", t "$INSTDIR\")'
  nsExec::Exec 'powershell.exe -NoProfile -NonInteractive -Command "foreach ($$try in 1..10) { $$p = @(Get-CimInstance Win32_Process | Where-Object { $$_.ExecutablePath -and $$_.ExecutablePath.StartsWith($$env:DUALO_DIR, 1) -and $$_.Name -notlike $\'unins*$\' }); if (-not $$p) { break }; $$p | ForEach-Object { Stop-Process -Id $$_.ProcessId -Force -ErrorAction SilentlyContinue }; Start-Sleep -Milliseconds 300 }"'
  Pop $0
!macroend

!macro NSIS_HOOK_PREINSTALL
  !insertmacro DUALO_STOP_PROGRAMS
  ; Early versions shipped these unpacked; they now live in "packages" and "components".
  RMDir /r "$INSTDIR\uxplay"
  RMDir /r "$INSTDIR\cloudflared"
  ; The interface's files have a new name in each version: do not pile up the old ones.
  RMDir /r "$INSTDIR\agent\public"
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; The light update (tauri.light.conf.json) brings the app only: it needs a full Dualo already there.
  ${IfNot} ${FileExists} "$INSTDIR\node\node.exe"
    MessageBox MB_ICONEXCLAMATION|MB_OK "Ce fichier est une mise à jour : installe d'abord Dualo depuis dualo.lyrad.dev." /SD IDOK
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  !insertmacro DUALO_STOP_PROGRAMS
!macroend

; Uninstalling Dualo also removes the parts it unpacked ("Prépare ton PC"), not when updating.
!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    RMDir /r "$INSTDIR\components"
    ; After a light update, the uninstaller does not list these.
    RMDir /r "$INSTDIR\node"
    RMDir /r "$INSTDIR\packages"
    RMDir /r "$INSTDIR\vdd"
    RMDir "$INSTDIR"
  ${EndIf}
!macroend
