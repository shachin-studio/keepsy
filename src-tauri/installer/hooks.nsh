; Keepsy installer hooks (NSIS)
; On uninstall, remove the browser-extension bridge registration Keepsy writes at startup.

!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegKey HKCU "Software\Google\Chrome\NativeMessagingHosts\studio.shachin.keepsy"
  DeleteRegKey HKCU "Software\Microsoft\Edge\NativeMessagingHosts\studio.shachin.keepsy"
  DeleteRegKey HKCU "Software\BraveSoftware\Brave-Browser\NativeMessagingHosts\studio.shachin.keepsy"
  DeleteRegKey HKCU "Software\Chromium\NativeMessagingHosts\studio.shachin.keepsy"
!macroend
