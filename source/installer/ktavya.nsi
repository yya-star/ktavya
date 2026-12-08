; כתביא – קובץ התקנה ל־Windows (NSIS 3).
; בנייה (גם ב־Linux):  makensis -DVERSION=2.6 -DAPPEXE=<נתיב ל־Ktavya.exe> -DOUTFILE=<פלט> ktavya.nsi
; התקנה למשתמש הנוכחי בלבד (בלי הרשאות מנהל): %LOCALAPPDATA%\Programs\Ktavya
Unicode true
!ifndef VERSION
  !define VERSION "0.0"
!endif
!ifndef APPEXE
  !define APPEXE "Ktavya.exe"
!endif
!ifndef OUTFILE
  !define OUTFILE "Ktavya-Setup-${VERSION}.exe"
!endif
!define APPNAME "כתביא"
!define APPNAME_EN "Ktavya"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Ktavya"
!define PROGID "Ktavya.Document"
!define PROGID_DOCX "Ktavya.Docx"

Name "${APPNAME} ${VERSION}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\Ktavya"
InstallDirRegKey HKCU "Software\Ktavya" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "${APPNAME} ${VERSION}"

VIProductVersion "${VERSION}.0.0"
VIAddVersionKey /LANG=1037 "ProductName" "${APPNAME_EN}"
VIAddVersionKey /LANG=1037 "FileDescription" "${APPNAME_EN} Setup"
VIAddVersionKey /LANG=1037 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=1037 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=1037 "LegalCopyright" " "

!include "MUI2.nsh"
!include "Sections.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"
!define MUI_ICON "..\windows-exe-go\ktavya.ico"
!define MUI_UNICON "..\windows-exe-go\ktavya.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "ברוכים הבאים להתקנת ${APPNAME}"
!define MUI_WELCOMEPAGE_TEXT "${APPNAME} – מעבד תמלילים תורני.$\r$\n$\r$\nגרסה ${VERSION}. ההתקנה למשתמש הנוכחי ואינה דורשת הרשאות מנהל.$\r$\n$\r$\nלהפעלה נדרש דפדפן Edge או Chrome (Edge מותקן בכל Windows 10/11).$\r$\n$\r$\nלחצו 'הבא' כדי להמשיך."
!define MUI_FINISHPAGE_RUN "$INSTDIR\Ktavya.exe"
!define MUI_FINISHPAGE_RUN_TEXT "הפעלת ${APPNAME} עכשיו"

!insertmacro MUI_PAGE_WELCOME
; 2.9: בשדרוג לא מציגים בחירת תיקייה – תמיד אותה תיקייה, כדי שלא יהיו כמה התקנות במקביל
!define MUI_PAGE_CUSTOMFUNCTION_PRE DirPre
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Hebrew"

Section "${APPNAME} (חובה)" SecMain
  SectionIn RO
  SetOutPath "$INSTDIR"
  ; 2.4: בשדרוג – המפעיל של הגרסה הקודמת עשוי לפעול עדיין (הוא ממתין עד 20 שניות כדי להגדיל את החלון).
  ; סוגרים רק אותו (Ktavya.exe), לא את הדפדפן: החלון הפתוח והטיוטות לא נפגעים.
  nsExec::Exec 'taskkill /IM Ktavya.exe /F'
  Pop $0
  Sleep 300
  ClearErrors
  File "/oname=Ktavya.exe" "${APPEXE}"
  File "/oname=Ktavya.ico" "..\windows-exe-go\ktavya.ico"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKCU "Software\Ktavya" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayName" "${APPNAME} (${APPNAME_EN})"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\Ktavya.exe"
  WriteRegStr HKCU "${UNINSTKEY}" "Publisher" "${APPNAME_EN}"
  WriteRegStr HKCU "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UNINSTKEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${UNINSTKEY}" "EstimatedSize" "$0"
  ; 2.12: כתביא מועמדת לפתיחת מסמכי Word (‎.docx) – ב"פתח באמצעות" ובאפליקציות ברירת מחדל, בלי לשנות את ברירת המחדל הקיימת
  WriteRegStr HKCU "Software\Classes\${PROGID_DOCX}" "" "מסמך Word (${APPNAME})"
  WriteRegStr HKCU "Software\Classes\${PROGID_DOCX}" "FriendlyTypeName" "מסמך Word (${APPNAME})"
  WriteRegStr HKCU "Software\Classes\${PROGID_DOCX}\DefaultIcon" "" "$INSTDIR\Ktavya.ico"
  WriteRegStr HKCU "Software\Classes\${PROGID_DOCX}\shell\open" "FriendlyAppName" "${APPNAME}"
  WriteRegStr HKCU "Software\Classes\${PROGID_DOCX}\shell\open\command" "" '"$INSTDIR\Ktavya.exe" "%1"'
  WriteRegStr HKCU "Software\Classes\.docx\OpenWithProgids" "${PROGID_DOCX}" ""
  WriteRegStr HKCU "Software\Classes\Applications\Ktavya.exe" "FriendlyAppName" "${APPNAME}"
  WriteRegStr HKCU "Software\Classes\Applications\Ktavya.exe\shell\open\command" "" '"$INSTDIR\Ktavya.exe" "%1"'
  WriteRegStr HKCU "Software\Classes\Applications\Ktavya.exe\SupportedTypes" ".docx" ""
  WriteRegStr HKCU "Software\Ktavya\Capabilities" "ApplicationName" "${APPNAME}"
  WriteRegStr HKCU "Software\Ktavya\Capabilities" "ApplicationDescription" "מעבד תמלילים תורני"
  WriteRegStr HKCU "Software\Ktavya\Capabilities\FileAssociations" ".docx" "${PROGID_DOCX}"
  WriteRegStr HKCU "Software\Ktavya\Capabilities\FileAssociations" ".ktav" "${PROGID}"
  WriteRegStr HKCU "Software\RegisteredApplications" "Ktavya" "Software\Ktavya\Capabilities"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  ; תפריט התחל
  CreateShortcut "$SMPROGRAMS\${APPNAME}.lnk" "$INSTDIR\Ktavya.exe" "" "$INSTDIR\Ktavya.exe" 0
SectionEnd

Section "קיצור דרך בשולחן העבודה" SecDesktop
  CreateShortcut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\Ktavya.exe" "" "$INSTDIR\Ktavya.exe" 0
SectionEnd

Section "פתיחת קובצי ‎.ktav בלחיצה כפולה" SecAssoc
  WriteRegStr HKCU "Software\Classes\.ktav" "" "${PROGID}"
  ; 2.4: גם ברשימת "פתח באמצעות", כדי שאפשר יהיה לבחור בכתביא אם Windows שמר בחירה אחרת
  WriteRegStr HKCU "Software\Classes\.ktav\OpenWithProgids" "${PROGID}" ""
  WriteRegStr HKCU "Software\Classes\${PROGID}" "FriendlyTypeName" "חיבור ${APPNAME}"
  WriteRegStr HKCU "Software\Classes\${PROGID}" "" "חיבור ${APPNAME}"
  WriteRegStr HKCU "Software\Classes\${PROGID}\DefaultIcon" "" "$INSTDIR\Ktavya.ico"
  WriteRegStr HKCU "Software\Classes\${PROGID}\shell\open\command" "" '"$INSTDIR\Ktavya.exe" "%1"'
  WriteRegStr HKCU "Software\Ktavya" "Assoc" "1"
  WriteRegStr HKCU "Software\Classes\Applications\Ktavya.exe\shell\open\command" "" '"$INSTDIR\Ktavya.exe" "%1"'
  WriteRegStr HKCU "Software\Classes\Applications\Ktavya.exe\SupportedTypes" ".ktav" ""
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecMain} "קובצי התוכנה, קיצור דרך בתפריט התחל ורישום להסרה."
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesktop} "סמל ${APPNAME} על שולחן העבודה."
  !insertmacro MUI_DESCRIPTION_TEXT ${SecAssoc} "חיבורים שנשמרו (גם בגרסאות 'כתב יד' הקודמות) ייפתחו ב־${APPNAME} בלחיצה כפולה."
!insertmacro MUI_FUNCTION_DESCRIPTION_END

; 2.4: בשדרוג נשמרות הבחירות של ההתקנה הקודמת (קיצור דרך בשולחן העבודה, שיוך ‎.ktav).
; הקובץ נכתב תמיד לאותה תיקייה, ולכן כתובת ה־HTML (%LOCALAPPDATA%\KtavYad-Studio\KtavYad.html) לא משתנה והטיוטות שבדפדפן נשארות.
Function DirPre
  ReadRegStr $0 HKCU "Software\Ktavya" "InstallDir"
  ${If} $0 != ""
  ${AndIf} ${FileExists} "$0\Ktavya.exe"
    StrCpy $INSTDIR $0
    Abort
  ${EndIf}
FunctionEnd

Function .onInit
  ReadRegStr $0 HKCU "Software\Ktavya" "InstallDir"
  ${If} $0 != ""
    ${IfNot} ${FileExists} "$DESKTOP\${APPNAME}.lnk"
      !insertmacro UnselectSection ${SecDesktop}
    ${EndIf}
    ReadRegStr $1 HKCU "Software\Ktavya" "Assoc"
    ${If} $1 != "1"
      !insertmacro UnselectSection ${SecAssoc}
    ${EndIf}
  ${EndIf}
FunctionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /IM Ktavya.exe /F'
  Pop $0
  Delete "$INSTDIR\Ktavya.exe"
  Delete "$INSTDIR\Ktavya.ico"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\${APPNAME}.lnk"
  Delete "$DESKTOP\${APPNAME}.lnk"
  ; שיוך ‎.ktav: מוחקים רק את מה שכתביא רשם (אם ‎.ktav כבר שויך לתוכנה אחרת – לא נוגעים בשיוך שלה)
  DeleteRegValue HKCU "Software\Classes\.ktav\OpenWithProgids" "${PROGID}"
  DeleteRegKey /ifempty HKCU "Software\Classes\.ktav\OpenWithProgids"
  ReadRegStr $0 HKCU "Software\Classes\.ktav" ""
  ${If} $0 == "${PROGID}"
    DeleteRegValue HKCU "Software\Classes\.ktav" ""
  ${EndIf}
  DeleteRegKey /ifempty HKCU "Software\Classes\.ktav"
  DeleteRegKey HKCU "Software\Classes\${PROGID}"
  ; 2.12: מועמדות ל־‎.docx (ברירת המחדל של ‎.docx לא נגעה)
  DeleteRegValue HKCU "Software\Classes\.docx\OpenWithProgids" "${PROGID_DOCX}"
  DeleteRegKey HKCU "Software\Classes\${PROGID_DOCX}"
  DeleteRegValue HKCU "Software\RegisteredApplications" "Ktavya"
  DeleteRegKey HKCU "Software\Classes\Applications\Ktavya.exe"
  DeleteRegKey HKCU "${UNINSTKEY}"
  DeleteRegKey HKCU "Software\Ktavya"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  ; החיבורים והטיוטות אינם נמחקים: הם נשמרים בדפדפן ובקובצי ‎.ktav של המשתמש.
  ; גם %LOCALAPPDATA%\KtavYad-Studio נשאר (משמש גם את הקובץ הנייד Ktavya-X.Y.exe). מוחקים רק קובצי פתיחה זמניים.
  RMDir /r "$LOCALAPPDATA\KtavYad-Studio\open"
SectionEnd
