Unicode true
RequestExecutionLevel user
!include "MUI2.nsh"
!include "x64.nsh"
!include "LogicLib.nsh"
!define PRODUCT "רושם ${VERSION} – Wails 3"
!define WV "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
!define UN "Software\Microsoft\Windows\CurrentVersion\Uninstall\KtavyaStandaloneWails3"
!define CL "Software\Classes"
!define REG "Ktavya.Standalone.Wails3"
Name "${PRODUCT}"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\Ktavya-Standalone-Wails3"
Icon "ktavya.ico"
UninstallIcon "ktavya.ico"
SetCompressor /SOLID lzma
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TEXT "הגרסה תותקן בנפרד ותשתמש בטיוטות ובהגדרות של רושם. סגרו את רושם לפני ההתקנה.$\r$\n$\r$\nנדרש Microsoft Edge WebView2 Runtime. להפקת PDF נדרש גם Edge או Chrome."
!define MUI_FINISHPAGE_RUN "$INSTDIR\Ktavya-Wails3.exe"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Hebrew"

Function .onInit
 ${IfNot} ${RunningX64}
  MessageBox MB_OK|MB_ICONSTOP "דרושה מערכת Windows של 64 סיביות."
  Abort
 ${EndIf}
 FindWindow $0 "KtavyaStandaloneWails3"
 ${If} $0 != 0
  MessageBox MB_OK|MB_ICONSTOP "סגרו את רושם לפני ההתקנה."
  Abort
 ${EndIf}
 SetRegView 32
 checkRuntime:
 ReadRegStr $0 HKCU "${WV}" "pv"
 ${If} $0 == ""
 ${OrIf} $0 == "0.0.0.0"
  ReadRegStr $0 HKLM "${WV}" "pv"
 ${EndIf}
 ${If} $0 == ""
 ${OrIf} $0 == "0.0.0.0"
  IfSilent cancelSetup
  MessageBox MB_YESNO|MB_DEFBUTTON2|MB_ICONQUESTION "לא נמצא WebView2 Runtime. לפתוח את דף ההורדה הרשמי של Microsoft? אפשר להתקין ידנית את Evergreen Standalone Installer x64 גם ללא חיבור לאינטרנט." IDNO retrySetup
  ExecShell "open" "https://developer.microsoft.com/microsoft-edge/webview2/#download-section"
  retrySetup:
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "לאחר ההתקנה של WebView2 לחצו על נסה שנית. לביטול ההתקנה של רושם לחצו על ביטול." IDRETRY checkRuntime
  cancelSetup:
  SetErrorLevel 2
  Abort
 ${EndIf}
 SetRegView 64
FunctionEnd
Section
 SetOutPath "$INSTDIR"
 File "/oname=Ktavya-Wails3.exe" "${APP}"
 File "LICENSE-Wails.txt"
 File "THIRD-PARTY.txt"
 WriteUninstaller "$INSTDIR\Uninstall.exe"
 CreateShortcut "$SMPROGRAMS\${PRODUCT}.lnk" "$INSTDIR\Ktavya-Wails3.exe"
 CreateShortcut "$DESKTOP\${PRODUCT}.lnk" "$INSTDIR\Ktavya-Wails3.exe"
 WriteRegStr HKCU "${UN}" "DisplayName" "${PRODUCT}"
 WriteRegStr HKCU "${UN}" "DisplayVersion" "${VERSION}-Wails3"
 WriteRegStr HKCU "${UN}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
 WriteRegStr HKCU "${UN}" "DisplayIcon" "$INSTDIR\Ktavya-Wails3.exe"
 WriteRegStr HKCU "${CL}\${REG}" "" "${PRODUCT}"
 WriteRegStr HKCU "${CL}\${REG}\shell\open\command" "" '"$INSTDIR\Ktavya-Wails3.exe" "%1"'
 WriteRegStr HKCU "${CL}\.ktav\OpenWithProgids" "${REG}" ""
 WriteRegStr HKCU "${CL}\.alon\OpenWithProgids" "${REG}" ""
 WriteRegStr HKCU "${CL}\.docx\OpenWithProgids" "${REG}" ""
 WriteRegStr HKCU "${CL}\Applications\Ktavya-Wails3.exe" "FriendlyAppName" "${PRODUCT}"
 WriteRegStr HKCU "${CL}\Applications\Ktavya-Wails3.exe\shell\open\command" "" '"$INSTDIR\Ktavya-Wails3.exe" "%1"'
 WriteRegStr HKCU "${CL}\Applications\Ktavya-Wails3.exe\SupportedTypes" ".ktav" ""
 WriteRegStr HKCU "${CL}\Applications\Ktavya-Wails3.exe\SupportedTypes" ".alon" ""
 WriteRegStr HKCU "${CL}\Applications\Ktavya-Wails3.exe\SupportedTypes" ".docx" ""
 System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd
Section "Uninstall"
 SetRegView 64
 FindWindow $0 "KtavyaStandaloneWails3"
 ${If} $0 != 0
  MessageBox MB_OK|MB_ICONSTOP "סגרו את רושם לפני ההסרה."
  Abort
 ${EndIf}
 DeleteRegValue HKCU "${CL}\.ktav\OpenWithProgids" "${REG}"
 DeleteRegValue HKCU "${CL}\.alon\OpenWithProgids" "${REG}"
 DeleteRegValue HKCU "${CL}\.docx\OpenWithProgids" "${REG}"
 DeleteRegKey HKCU "${CL}\${REG}"
 DeleteRegKey HKCU "${CL}\Applications\Ktavya-Wails3.exe"
 DeleteRegKey HKCU "${UN}"
 Delete "$SMPROGRAMS\${PRODUCT}.lnk"
 Delete "$DESKTOP\${PRODUCT}.lnk"
 Delete "$INSTDIR\Ktavya-Wails3.exe"
 Delete "$INSTDIR\LICENSE-Wails.txt"
 Delete "$INSTDIR\THIRD-PARTY.txt"
 Delete "$INSTDIR\Uninstall.exe"
 RMDir "$INSTDIR"
 System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd
