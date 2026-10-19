; Re:Align installer hooks (Phase 26). Tauri's uninstaller already offers
; "Delete the application data" (settings, history, calibrations, logs); these hooks clean up
; what lives outside those folders.

!macro NSIS_HOOK_POSTUNINSTALL
  ; Start-at-login entry written by tauri-plugin-autostart. Kept during updates.
  ${If} $UpdateMode <> 1
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "ReAlign"
  ${EndIf}
!macroend
