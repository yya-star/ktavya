; רושם – ניסוי Word: התקנה לצד רושם הרגיל, בשם, בתיקייה ובמפתחות משלה (source/identity.json).
; לא נוגעת בהתקנה הרגילה ובנתונים שלה, ולא משייכת אליה את ‎.ktav – רק מוסיפה את עצמה ל"פתח באמצעות".
; בנייה: makensis -DVERSION=<גרסה> -DAPP=<נתיב ל־exe> -DOUTPUT=<פלט> word-fork.nsi
Unicode true
RequestExecutionLevel user
!include "MUI2.nsh"
!include "x64.nsh"
!include "LogicLib.nsh"
!define PRODUCT "רושם – ניסוי Word"
!define EXE "RoshemWord.exe"
!define WNDCLASS "RoshemWordView"
!define HOME "RoshemWord"
!define WV "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
!define UN "Software\Microsoft\Windows\CurrentVersion\Uninstall\RoshemWordView"
!define CL "Software\Classes"
!define REG "Roshem.WordView"
Name "${PRODUCT} ${VERSION}"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\RoshemWord"
Icon "..\windows-exe-go\ktavya.ico"
UninstallIcon "..\windows-exe-go\ktavya.ico"
SetCompressor /SOLID lzma
BrandingText "${PRODUCT} ${VERSION}"
!define MUI_ICON "..\windows-exe-go\ktavya.ico"
!define MUI_UNICON "..\windows-exe-go\ktavya.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TEXT "גרסה ניסיונית של רושם, ${VERSION}.$\r$\n$\r$\nהיא מותקנת לצד רושם הרגיל, עם טיוטות והגדרות משלה, ולא משנה אותו. חיבורים פותחים בה מתוך התוכנה או ב'פתח באמצעות'.$\r$\n$\r$\nנדרש Microsoft Edge WebView2 Runtime. להפקת PDF נדרש גם Edge או Chrome."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_COMPONENTS
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Hebrew"

Function .onInit
 ${IfNot} ${RunningX64}
  MessageBox MB_OK|MB_ICONSTOP "דרושה מערכת Windows של 64 סיביות."
  Abort
 ${EndIf}
 FindWindow $0 "${WNDCLASS}"
 ${If} $0 != 0
  MessageBox MB_OK|MB_ICONSTOP "סגרו את ${PRODUCT} לפני ההתקנה."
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
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "לאחר ההתקנה של WebView2 לחצו על נסה שנית. לביטול ההתקנה לחצו על ביטול." IDRETRY checkRuntime
  cancelSetup:
  SetErrorLevel 2
  Abort
 ${EndIf}
 SetRegView 64
FunctionEnd

Section
 SetOutPath "$INSTDIR"
 File "/oname=${EXE}" "${APP}"
 File "..\windows-wails\LICENSE-Wails.txt"
 File "..\windows-wails\THIRD-PARTY.txt"
 WriteUninstaller "$INSTDIR\Uninstall.exe"
 CreateShortcut "$SMPROGRAMS\${PRODUCT}.lnk" "$INSTDIR\${EXE}"
 CreateShortcut "$DESKTOP\${PRODUCT}.lnk" "$INSTDIR\${EXE}"
 WriteRegStr HKCU "${UN}" "DisplayName" "${PRODUCT}"
 WriteRegStr HKCU "${UN}" "DisplayVersion" "${VERSION}"
 WriteRegStr HKCU "${UN}" "Publisher" "רושם"
 WriteRegStr HKCU "${UN}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
 WriteRegStr HKCU "${UN}" "DisplayIcon" "$INSTDIR\${EXE}"
 WriteRegDWORD HKCU "${UN}" "NoModify" 1
 WriteRegDWORD HKCU "${UN}" "NoRepair" 1
 WriteRegStr HKCU "${CL}\${REG}" "" "${PRODUCT}"
 WriteRegStr HKCU "${CL}\${REG}\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
 WriteRegStr HKCU "${CL}\.ktav\OpenWithProgids" "${REG}" ""
 WriteRegStr HKCU "${CL}\.docx\OpenWithProgids" "${REG}" ""
 WriteRegStr HKCU "${CL}\Applications\${EXE}" "FriendlyAppName" "${PRODUCT}"
 WriteRegStr HKCU "${CL}\Applications\${EXE}\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
 WriteRegStr HKCU "${CL}\Applications\${EXE}\SupportedTypes" ".ktav" ""
 WriteRegStr HKCU "${CL}\Applications\${EXE}\SupportedTypes" ".docx" ""
 System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

Section "-un.stop"
 SetRegView 64
 FindWindow $0 "${WNDCLASS}"
 ${If} $0 != 0
  MessageBox MB_OK|MB_ICONSTOP "סגרו את ${PRODUCT} לפני ההסרה."
  Abort
 ${EndIf}
SectionEnd

Section /o "un.מחיקת הטיוטות וההגדרות של הגרסה הניסיונית" UnSecData
 MessageBox MB_YESNO|MB_ICONEXCLAMATION|MB_DEFBUTTON2 "למחוק את כל הטיוטות וההגדרות של ${PRODUCT}?$\r$\n$\r$\nהנתונים של רושם הרגיל לא נמחקים. קבצים ששמרתם לא נמחקים." /SD IDNO IDYES +2
 Return
 RMDir /r "$LOCALAPPDATA\${HOME}"
SectionEnd

Section "un.קובצי התוכנה" UnSecMain
 SectionIn RO
 DeleteRegValue HKCU "${CL}\.ktav\OpenWithProgids" "${REG}"
 DeleteRegValue HKCU "${CL}\.docx\OpenWithProgids" "${REG}"
 DeleteRegKey HKCU "${CL}\${REG}"
 DeleteRegKey HKCU "${CL}\Applications\${EXE}"
 DeleteRegKey HKCU "${UN}"
 Delete "$SMPROGRAMS\${PRODUCT}.lnk"
 Delete "$DESKTOP\${PRODUCT}.lnk"
 Delete "$INSTDIR\${EXE}"
 Delete "$INSTDIR\LICENSE-Wails.txt"
 Delete "$INSTDIR\THIRD-PARTY.txt"
 Delete "$INSTDIR\Uninstall.exe"
 RMDir "$INSTDIR"
 System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd
