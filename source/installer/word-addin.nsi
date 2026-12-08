; כתביא – התקנת התוסף הקלאסי ל־Word (ניסיוני, מ־2.7). Word 2010 ומעלה, Windows, ‎.NET Framework 4.5 ומעלה (מותקן ב־Windows 10/11).
; בנייה:  makensis -DVERSION=2.7 -DDLL=<נתיב ל־Ktavya.WordAddin.dll> -DOUTFILE=<פלט> word-addin.nsi
; התקנה למשתמש הנוכחי בלבד, בלי הרשאות מנהל. הרישום נכתב גם ל־32 וגם ל־64 סיביות (Word יכול להיות כל אחד מהם).
Unicode true
!ifndef VERSION
  !define VERSION "0.0"
!endif
!ifndef DLL
  !define DLL "Ktavya.WordAddin.dll"
!endif
!ifndef OUTFILE
  !define OUTFILE "Ktavya-Word-Addin-Setup-${VERSION}.exe"
!endif
!define APPNAME "כתביא לוורד"
!define ASM "Ktavya.WordAddin, Version=2.7.0.0, Culture=neutral, PublicKeyToken=null"
!define CLS_ADDIN "{7F11F8AE-A4D5-4B34-BB86-26A03FFFE6E7}"
!define CLS_PANE "{B3C3E536-A7ED-4CDE-8191-30A88D5EF730}"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\KtavyaWordAddin"

Name "${APPNAME} ${VERSION}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\Ktavya\WordAddin"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "${APPNAME} ${VERSION}"
VIProductVersion "${VERSION}.0.0"
VIAddVersionKey /LANG=1037 "ProductName" "Ktavya Word add-in"
VIAddVersionKey /LANG=1037 "FileDescription" "Ktavya Word add-in Setup"
VIAddVersionKey /LANG=1037 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=1037 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=1037 "LegalCopyright" " "

!include "MUI2.nsh"
!include "LogicLib.nsh"
!define MUI_ICON "..\windows-exe-go\ktavya.ico"
!define MUI_UNICON "..\windows-exe-go\ktavya.ico"
!define MUI_WELCOMEPAGE_TITLE "התקנת התוסף של כתביא ל־Word"
!define MUI_WELCOMEPAGE_TEXT "התוסף מוסיף ל־Word לשונית 'כתביא': הוספת ביאורים לפי מערכות (ביאור, הרחבה, מקורות…), רשימת ההערות במסמך לפי מערכות, ופתיחת המסמך בכתביא לעימוד.$\r$\n$\r$\nגרסה ${VERSION} (ניסיונית). Word 2010 ומעלה. אין צורך באינטרנט ולא בהרשאות מנהל.$\r$\n$\r$\nיש לסגור את Word לפני ההתקנה."
!define MUI_FINISHPAGE_TEXT "התוסף הותקן. פתחו את Word ותמצאו את הלשונית 'כתביא'.$\r$\n$\r$\nלפתיחה בכתביא צריך שכתביא יהיה מותקן (Ktavya-Setup)."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Hebrew"

!macro RegClass CLSID CLASS PROGID
  WriteRegStr HKCU "Software\Classes\${PROGID}" "" "${CLASS}"
  WriteRegStr HKCU "Software\Classes\${PROGID}\CLSID" "" "${CLSID}"
  WriteRegStr HKCU "Software\Classes\CLSID\${CLSID}" "" "${CLASS}"
  WriteRegStr HKCU "Software\Classes\CLSID\${CLSID}\ProgId" "" "${PROGID}"
  WriteRegStr HKCU "Software\Classes\CLSID\${CLSID}\Implemented Categories\{62C8FE65-4EBB-45E7-B440-6E39B2CDBF29}" "" ""
  WriteRegStr HKCU "Software\Classes\CLSID\${CLSID}\InprocServer32" "" "mscoree.dll"
  WriteRegStr HKCU "Software\Classes\CLSID\${CLSID}\InprocServer32" "ThreadingModel" "Both"
  WriteRegStr HKCU "Software\Classes\CLSID\${CLSID}\InprocServer32" "Class" "${CLASS}"
  WriteRegStr HKCU "Software\Classes\CLSID\${CLSID}\InprocServer32" "Assembly" "${ASM}"
  WriteRegStr HKCU "Software\Classes\CLSID\${CLSID}\InprocServer32" "RuntimeVersion" "v4.0.30319"
  WriteRegStr HKCU "Software\Classes\CLSID\${CLSID}\InprocServer32" "CodeBase" "$0"
  WriteRegStr HKCU "Software\Classes\CLSID\${CLSID}\InprocServer32\2.7.0.0" "Class" "${CLASS}"
  WriteRegStr HKCU "Software\Classes\CLSID\${CLSID}\InprocServer32\2.7.0.0" "Assembly" "${ASM}"
  WriteRegStr HKCU "Software\Classes\CLSID\${CLSID}\InprocServer32\2.7.0.0" "RuntimeVersion" "v4.0.30319"
  WriteRegStr HKCU "Software\Classes\CLSID\${CLSID}\InprocServer32\2.7.0.0" "CodeBase" "$0"
!macroend

!macro RegAll
  !insertmacro RegClass "${CLS_ADDIN}" "Ktavya.Word.Connect" "Ktavya.WordAddin"
  !insertmacro RegClass "${CLS_PANE}" "Ktavya.Word.WordPane" "Ktavya.WordPane"
!macroend

!macro UnregAll
  DeleteRegKey HKCU "Software\Classes\CLSID\${CLS_ADDIN}"
  DeleteRegKey HKCU "Software\Classes\CLSID\${CLS_PANE}"
  DeleteRegKey HKCU "Software\Classes\Ktavya.WordAddin"
  DeleteRegKey HKCU "Software\Classes\Ktavya.WordPane"
!macroend

Section "התוסף"
  SetOutPath "$INSTDIR"
  File "/oname=Ktavya.WordAddin.dll" "${DLL}"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  ; CodeBase: file:///C:/Users/.../Ktavya.WordAddin.dll
  StrCpy $0 "file:///$INSTDIR\Ktavya.WordAddin.dll"
  SetRegView 64
  !insertmacro RegAll
  SetRegView 32
  !insertmacro RegAll
  SetRegView default
  WriteRegStr HKCU "Software\Microsoft\Office\Word\Addins\Ktavya.WordAddin" "FriendlyName" "כתביא"
  WriteRegStr HKCU "Software\Microsoft\Office\Word\Addins\Ktavya.WordAddin" "Description" "ביאורים לפי מערכות ופתיחה בכתביא לעימוד"
  WriteRegDWORD HKCU "Software\Microsoft\Office\Word\Addins\Ktavya.WordAddin" "LoadBehavior" 3
  ; אם Word השבית את התוסף בעבר (אחרי שגיאה) – מבטלים את ההשבתה
  DeleteRegValue HKCU "Software\Microsoft\Office\Word\Addins\Ktavya.WordAddin" "LoadBehaviorDisabled"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayName" "${APPNAME} (Ktavya Word add-in)"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTKEY}" "Publisher" "Ktavya"
  WriteRegStr HKCU "${UNINSTKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UNINSTKEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoRepair" 1
SectionEnd

Function .onInit
  FindWindow $1 "OpusApp"
  ${If} $1 != 0
    MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION|MB_RTLREADING "Word פתוח. יש לסגור אותו ולהמשיך, אחרת התוסף ייטען רק בפתיחה הבאה." IDOK +2
    Abort
  ${EndIf}
FunctionEnd

Section "Uninstall"
  SetRegView 64
  !insertmacro UnregAll
  SetRegView 32
  !insertmacro UnregAll
  SetRegView default
  DeleteRegKey HKCU "Software\Microsoft\Office\Word\Addins\Ktavya.WordAddin"
  DeleteRegKey HKCU "Software\Ktavya\WordAddin"
  DeleteRegKey HKCU "${UNINSTKEY}"
  Delete "$INSTDIR\Ktavya.WordAddin.dll"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
