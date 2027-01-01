; רושם – קובץ התקנה ל־Windows (NSIS 3).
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
!define APPNAME "רושם"
!define APPNAME_EN "Ktavya"
; השם הקודם – קיצורי הדרך שלו מוחלפים בשדרוג
!define OLDNAME "כתביא"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Ktavya"
!define PROGID "Ktavya.Document"
!define PROGID_DOCX "Ktavya.Docx"
!define PROGID_ALON "Ktavya.Leaflet"

Name "${APPNAME} ${VERSION}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\Ktavya"
InstallDirRegKey HKCU "Software\Ktavya" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "${APPNAME} ${VERSION}"

; ארבעה חלקים (release.ps1 מעביר VIVER; בלי – ${VERSION}.0.0)
!ifndef VIVER
  !define VIVER "${VERSION}.0.0"
!endif
VIProductVersion "${VIVER}"
VIAddVersionKey /LANG=1037 "ProductName" "${APPNAME_EN}"
VIAddVersionKey /LANG=1037 "FileDescription" "${APPNAME_EN} Setup"
VIAddVersionKey /LANG=1037 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=1037 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=1037 "LegalCopyright" " "

!include "MUI2.nsh"
!include "Sections.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"
!include "WordFunc.nsh"
!include "nsDialogs.nsh"
!define UNINSTROOT "Software\Microsoft\Windows\CurrentVersion\Uninstall"
!define WNDCLASS "KtavyaStandaloneWails3"
!define WEBVIEW2 "Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"

; המפעיל (Wails) הוא החלון עצמו: סגירה בכוח (taskkill) הייתה סוגרת אותו בלי שמירה. לכן מבקשים לסגור אותו ביד.
!macro CloseKtavyaWindow UN
Function ${UN}CloseKtavyaWindow
  retry:
  FindWindow $0 "${WNDCLASS}"
  ${If} $0 != 0
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "רושם פתוח. שמרו את העבודה, סגרו את החלון ולחצו על 'נסה שנית'." /SD IDCANCEL IDRETRY retry
    Abort
  ${EndIf}
FunctionEnd
!macroend
!insertmacro CloseKtavyaWindow ""
!insertmacro CloseKtavyaWindow "un."

; התקנות אחרות של רושם (למשל המפעיל הניסיוני) ותיקיות נתונים שנשארו מגרסאות ניסיון – מוצגות בדף משלהן, והמשתמש בוחר
Var OtherList
Var OldDirList
Var OldDirCount
Var RemoveOthers
Var RemoveOldDirs
Var ChkOthers
Var ChkOldDirs
Var DataWarned

; התקנה רשומה אחרת: מפתח הסרה שמתחיל ב־Ktavya, חוץ מההתקנה הזו ומהתוסף לוורד (חלק משלים, לא עותק נוסף)
!macro IsOtherInstall KEY RESULT
  StrCpy ${RESULT} 0
  StrCpy $R9 ${KEY} 6
  ${If} $R9 == "Ktavya"
  ${AndIf} ${KEY} != "Ktavya"
  ${AndIf} ${KEY} != "KtavyaWordAddin"
    StrCpy ${RESULT} 1
  ${EndIf}
!macroend

; תיקיית נתונים ישנה ב־%LOCALAPPDATA%: שם שמתחיל ב־Ktavya או KtavYad (ההשוואה לא תלויה באותיות גדולות),
; חוץ מ־Ktavya (הנתונים של היום) ו־KtavYad-Studio (בשימוש המפעיל והקובץ הנייד)
!macro IsOldDataDir NAME RESULT
  StrCpy ${RESULT} 0
  ${If} ${FileExists} "$LOCALAPPDATA\${NAME}\*.*"
  ${AndIf} ${NAME} != "Ktavya"
  ${AndIf} ${NAME} != "KtavYad-Studio"
    StrCpy $R9 ${NAME} 6
    ${If} $R9 == "Ktavya"
      StrCpy ${RESULT} 1
    ${EndIf}
  ${EndIf}
!macroend
!define MUI_ICON "..\windows-exe-go\ktavya.ico"
!define MUI_UNICON "..\windows-exe-go\ktavya.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "ברוכים הבאים להתקנת ${APPNAME}"
!define MUI_WELCOMEPAGE_TEXT "${APPNAME} – מעבד תמלילים תורני.$\r$\n$\r$\nגרסה ${VERSION}. ההתקנה למשתמש הנוכחי ואינה דורשת הרשאות מנהל.$\r$\n$\r$\nנדרש רכיב Microsoft Edge WebView2 (מותקן בכל Windows 10/11); להפקת PDF – גם Edge או Chrome.$\r$\n$\r$\nשמרו וסגרו את רושם לפני ההתקנה. לחצו 'הבא' כדי להמשיך."
!define MUI_FINISHPAGE_RUN "$INSTDIR\Ktavya.exe"
!define MUI_FINISHPAGE_RUN_TEXT "הפעלת ${APPNAME} עכשיו"

!insertmacro MUI_PAGE_WELCOME
Page custom OthersPage OthersLeave
; 2.9: בשדרוג לא מציגים בחירת תיקייה – תמיד אותה תיקייה, כדי שלא יהיו כמה התקנות במקביל
!define MUI_PAGE_CUSTOMFUNCTION_PRE DirPre
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!define MUI_COMPONENTSPAGE_TEXT_TOP "התוכנה תוסר. כברירת מחדל ההגדרות והטיוטות נשארות – סמנו כאן אם למחוק גם אותן."
!insertmacro MUI_UNPAGE_COMPONENTS
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Hebrew"

; לפני ההתקנה: הסרת ההתקנות האחרות ומחיקת התיקיות הישנות – רק מה שסומן בדף "התקנות קודמות"
Section "-OthersCleanup"
  Call CloseKtavyaWindow
  ${If} $RemoveOthers == ${BST_CHECKED}
    StrCpy $0 0
    ${Do}
      EnumRegKey $1 HKCU "${UNINSTROOT}" $0
      ${If} $1 == ""
        ${Break}
      ${EndIf}
      !insertmacro IsOtherInstall $1 $2
      ${If} $2 != 1
        IntOp $0 $0 + 1
        ${Continue}
      ${EndIf}
      ; "C:\...\Uninstall.exe" → הנתיב בלי מרכאות ותיקיית ההתקנה
      ReadRegStr $3 HKCU "${UNINSTROOT}\$1" "UninstallString"
      StrCpy $4 $3 1
      ${If} $4 == '"'
        StrCpy $3 $3 "" 1
        ${WordFind} $3 '"' "+1" $3
      ${EndIf}
      ${GetParent} $3 $5
      DetailPrint "הסרה: $1"
      ${If} ${FileExists} $3
        ; ‏_?= – המסיר רץ במקום ומחכים לו (בלי זה הוא מעתיק את עצמו וחוזר מיד)
        ExecWait '"$3" /S _?=$5'
        Delete $3
        RMDir $5
      ${Else}
        ; רישום בלי מסיר (התיקייה כבר נמחקה) – מוחקים את הרישום
        DeleteRegKey HKCU "${UNINSTROOT}\$1"
      ${EndIf}
      ; אם ההסרה לא הצליחה (למשל החלון שלה פתוח) הרישום נשאר – ממשיכים לבא אחריו
      ReadRegStr $3 HKCU "${UNINSTROOT}\$1" "UninstallString"
      ${If} $3 != ""
        IntOp $0 $0 + 1
      ${EndIf}
    ${Loop}
  ${EndIf}
  ${If} $RemoveOldDirs == ${BST_CHECKED}
    FindFirst $0 $1 "$LOCALAPPDATA\Ktav*"
    ${DoWhile} $1 != ""
      !insertmacro IsOldDataDir $1 $2
      ${If} $2 == 1
        DetailPrint "מחיקה: $LOCALAPPDATA\$1"
        RMDir /r "$LOCALAPPDATA\$1"
      ${EndIf}
      FindNext $0 $1
    ${Loop}
    FindClose $0
  ${EndIf}
SectionEnd

Section "${APPNAME} (חובה)" SecMain
  SectionIn RO
  SetOutPath "$INSTDIR"
  ; חלון רושם כבר נסגר (CloseKtavyaWindow). מפעיל Edge של גרסה קודמת עשוי לפעול עדיין ברקע – רק הוא נסגר כאן;
  ; חלון הדפדפן שלו (אם פתוח) לא נפגע.
  nsExec::Exec 'taskkill /IM Ktavya.exe /F'
  Pop $0
  Sleep 300
  ClearErrors
  File "/oname=Ktavya.exe" "${APPEXE}"
  File "/oname=Ktavya.ico" "..\windows-exe-go\ktavya.ico"
  ; רישיון Wails (MIT) ורישיונות הספריות שבמפעיל
  File "..\windows-wails\LICENSE-Wails.txt"
  File "..\windows-wails\THIRD-PARTY.txt"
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
  ; 2.12: רושם מועמד לפתיחת מסמכי Word (‎.docx) – ב"פתח באמצעות" ובאפליקציות ברירת מחדל, בלי לשנות את ברירת המחדל הקיימת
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
  WriteRegStr HKCU "Software\Ktavya\Capabilities\FileAssociations" ".alon" "${PROGID_ALON}"
  WriteRegStr HKCU "Software\RegisteredApplications" "Ktavya" "Software\Ktavya\Capabilities"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  ; תפריט התחל
  Delete "$SMPROGRAMS\${OLDNAME}.lnk"
  CreateShortcut "$SMPROGRAMS\${APPNAME}.lnk" "$INSTDIR\Ktavya.exe" "" "$INSTDIR\Ktavya.exe" 0
SectionEnd

Section "קיצור דרך בשולחן העבודה" SecDesktop
  Delete "$DESKTOP\${OLDNAME}.lnk"
  CreateShortcut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\Ktavya.exe" "" "$INSTDIR\Ktavya.exe" 0
SectionEnd

Section "פתיחת קובצי ‎.ktav ו־‎.alon בלחיצה כפולה" SecAssoc
  WriteRegStr HKCU "Software\Classes\.ktav" "" "${PROGID}"
  ; 2.4: גם ברשימת "פתח באמצעות", כדי שאפשר יהיה לבחור ברושם אם Windows שמר בחירה אחרת
  WriteRegStr HKCU "Software\Classes\.ktav\OpenWithProgids" "${PROGID}" ""
  WriteRegStr HKCU "Software\Classes\${PROGID}" "FriendlyTypeName" "חיבור ${APPNAME}"
  WriteRegStr HKCU "Software\Classes\${PROGID}" "" "חיבור ${APPNAME}"
  WriteRegStr HKCU "Software\Classes\${PROGID}\DefaultIcon" "" "$INSTDIR\Ktavya.ico"
  WriteRegStr HKCU "Software\Classes\${PROGID}\shell\open\command" "" '"$INSTDIR\Ktavya.exe" "%1"'
  WriteRegStr HKCU "Software\Classes\.alon" "" "${PROGID_ALON}"
  WriteRegStr HKCU "Software\Classes\.alon\OpenWithProgids" "${PROGID_ALON}" ""
  WriteRegStr HKCU "Software\Classes\${PROGID_ALON}" "FriendlyTypeName" "עלון ${APPNAME}"
  WriteRegStr HKCU "Software\Classes\${PROGID_ALON}" "" "עלון ${APPNAME}"
  WriteRegStr HKCU "Software\Classes\${PROGID_ALON}\DefaultIcon" "" "$INSTDIR\Ktavya.ico"
  WriteRegStr HKCU "Software\Classes\${PROGID_ALON}\shell\open\command" "" '"$INSTDIR\Ktavya.exe" "%1"'
  WriteRegStr HKCU "Software\Ktavya" "Assoc" "1"
  WriteRegStr HKCU "Software\Classes\Applications\Ktavya.exe\shell\open\command" "" '"$INSTDIR\Ktavya.exe" "%1"'
  WriteRegStr HKCU "Software\Classes\Applications\Ktavya.exe\SupportedTypes" ".ktav" ""
  WriteRegStr HKCU "Software\Classes\Applications\Ktavya.exe\SupportedTypes" ".alon" ""
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

!ifdef WORDDLL
  !include "wordlayout.nsh"
!endif

; 3.41: איפוס ההעדפות (לא מסומן) – בעיקר לבדיקה של מה שרואה מי שמתקין מחדש. המפעיל מוחק את ההעדפות בהפעלה הבאה
; (windows-exe-go/resetprefs.go); הטיוטות, הגרסאות והקבצים נשארים.
Section /o "איפוס ההעדפות (כמו התקנה ראשונה)" SecReset
  CreateDirectory "$LOCALAPPDATA\Ktavya\data"
  FileOpen $0 "$LOCALAPPDATA\Ktavya\data\reset-prefs.txt" w
  FileWrite $0 "reset"
  FileClose $0
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecMain} "קובצי התוכנה, קיצור דרך בתפריט התחל ורישום להסרה."
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesktop} "סמל ${APPNAME} על שולחן העבודה."
  !insertmacro MUI_DESCRIPTION_TEXT ${SecAssoc} "חיבורים ועלונים שנשמרו (גם בגרסאות 'כתב יד' הקודמות) ייפתחו ב־${APPNAME} בלחיצה כפולה."
  !ifdef WORDDLL
    !insertmacro MUI_DESCRIPTION_TEXT ${SecWord} "תוסף ל־Word: חלונית עימוד עברי, פתיחה ברושם ועימוד מלא ברושם. נדרשים Word ו־‎.NET Framework 4.8. אם Word פתוח – יש לסגור אותו."
  !endif
  !insertmacro MUI_DESCRIPTION_TEXT ${SecReset} "ההעדפות והתצוגות חוזרות לברירת המחדל, כמו אצל משתמש חדש. הטיוטות, הגרסאות והקבצים לא נמחקים. כדאי לסגור את רושם לפני ההתקנה."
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

Function FindOthers
  StrCpy $OtherList ""
  StrCpy $0 0
  ${Do}
    EnumRegKey $1 HKCU "${UNINSTROOT}" $0
    ${If} $1 == ""
      ${Break}
    ${EndIf}
    !insertmacro IsOtherInstall $1 $2
    ${If} $2 == 1
      ReadRegStr $3 HKCU "${UNINSTROOT}\$1" "DisplayName"
      ${If} $3 == ""
        StrCpy $3 $1
      ${EndIf}
      StrCpy $OtherList "$OtherList$3$\r$\n"
    ${EndIf}
    IntOp $0 $0 + 1
  ${Loop}
  StrCpy $OldDirList ""
  StrCpy $OldDirCount 0
  FindFirst $0 $1 "$LOCALAPPDATA\Ktav*"
  ${DoWhile} $1 != ""
    !insertmacro IsOldDataDir $1 $2
    ${If} $2 == 1
      StrCpy $OldDirList "$OldDirList$1$\r$\n"
      IntOp $OldDirCount $OldDirCount + 1
    ${EndIf}
    FindNext $0 $1
  ${Loop}
  FindClose $0
FunctionEnd

; רשימה לקריאה בלבד, עם גלילה
!define MULTI_STYLE ${DEFAULT_STYLES}|${WS_TABSTOP}|${WS_VSCROLL}|${ES_MULTILINE}|${ES_READONLY}

; הדף "התקנות קודמות" – רק כשנמצא משהו. הסרת ההתקנות האחרות מסומנת; מחיקת התיקיות הישנות – לא
Function OthersPage
  ${If} $OtherList == ""
  ${AndIf} $OldDirCount == 0
    Abort
  ${EndIf}
  !insertmacro MUI_HEADER_TEXT "התקנות קודמות" "נמצאו במחשב עוד התקנות או נתונים של גרסאות אחרות של ${APPNAME}."
  nsDialogs::Create 1018
  Pop $0
  StrCpy $R1 0
  ${If} $OtherList != ""
    ${NSD_CreateLabel} 0 0 100% 10u "התקנות נוספות של ${APPNAME}:"
    Pop $0
    nsDialogs::CreateControl EDIT ${MULTI_STYLE} ${__NSD_Text_EXSTYLE} 0 11u 100% 26u $OtherList
    Pop $0
    ${NSD_CreateCheckbox} 0 39u 100% 12u "להסיר אותן (מומלץ – כך יש עותק אחד של ${APPNAME}; ההגדרות והטיוטות נשארות)"
    Pop $ChkOthers
    ${NSD_SetState} $ChkOthers $RemoveOthers
    StrCpy $R1 58
  ${EndIf}
  ${If} $OldDirCount > 0
    ${NSD_CreateLabel} 0 $R1u 100% 10u "$OldDirCount תיקיות נתונים שנשארו מגרסאות ניסיון ותצוגה מקדימה (ב־%LOCALAPPDATA%):"
    Pop $0
    IntOp $R1 $R1 + 11
    nsDialogs::CreateControl EDIT ${MULTI_STYLE} ${__NSD_Text_EXSTYLE} 0 $R1u 100% 34u $OldDirList
    Pop $0
    IntOp $R1 $R1 + 36
    ${NSD_CreateCheckbox} 0 $R1u 100% 12u "למחוק אותן"
    Pop $ChkOldDirs
    ${NSD_SetState} $ChkOldDirs $RemoveOldDirs
    IntOp $R1 $R1 + 13
    ${NSD_CreateLabel} 0 $R1u 100% 20u "ייתכן שיש בהן טיוטות שנכתבו בגרסאות הניסיון. הנתונים של ${APPNAME} הרגיל לא נמצאים בהן ולא נמחקים."
    Pop $0
  ${EndIf}
  nsDialogs::Show
FunctionEnd

Function OthersLeave
  ${If} $OtherList != ""
    ${NSD_GetState} $ChkOthers $RemoveOthers
  ${EndIf}
  ${If} $OldDirCount > 0
    ${NSD_GetState} $ChkOldDirs $RemoveOldDirs
    ${If} $RemoveOldDirs == ${BST_CHECKED}
      ${IfNot} ${Cmd} `MessageBox MB_YESNO|MB_ICONEXCLAMATION|MB_DEFBUTTON2 "למחוק $OldDirCount תיקיות של גרסאות ניסיון?$\r$\nאי אפשר לשחזר אותן אחרי המחיקה." IDYES`
        ${NSD_SetState} $ChkOldDirs ${BST_UNCHECKED}
        StrCpy $RemoveOldDirs ${BST_UNCHECKED}
        Abort
      ${EndIf}
    ${EndIf}
  ${EndIf}
FunctionEnd

Function .onInit
  Call CloseKtavyaWindow
  ; WebView2 – מותקן ב־Windows 10/11; בלעדיו החלון לא נפתח. בודקים אצל המשתמש ובמחשב
  checkRuntime:
  ReadRegStr $0 HKCU "${WEBVIEW2}" "pv"
  ${If} $0 == ""
  ${OrIf} $0 == "0.0.0.0"
    ReadRegStr $0 HKLM "${WEBVIEW2}" "pv"
  ${EndIf}
  ${If} $0 == ""
  ${OrIf} $0 == "0.0.0.0"
    IfSilent noRuntime
    MessageBox MB_YESNO|MB_DEFBUTTON2|MB_ICONQUESTION "לא נמצא רכיב Microsoft Edge WebView2, שנדרש לחלון של רושם. לפתוח את דף ההורדה של Microsoft? (אפשר להוריד את Evergreen Standalone Installer x64 ולהתקין גם בלי חיבור לאינטרנט.)" IDNO askRetry
    ExecShell "open" "https://developer.microsoft.com/microsoft-edge/webview2/#download-section"
    askRetry:
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "אחרי התקנת WebView2 לחצו על 'נסה שנית'. לביטול ההתקנה של רושם – 'ביטול'." IDRETRY checkRuntime
    noRuntime:
    SetErrorLevel 2
    Abort
  ${EndIf}
  StrCpy $RemoveOthers ${BST_CHECKED}
  StrCpy $RemoveOldDirs ${BST_UNCHECKED}
  Call FindOthers
  ; בהתקנה שקטה (/S) הדף לא מוצג – לא מסירים ולא מוחקים כלום בלי בחירה
  ${If} ${Silent}
    StrCpy $RemoveOthers ${BST_UNCHECKED}
  ${EndIf}
  ReadRegStr $0 HKCU "Software\Ktavya" "InstallDir"
  ${If} $0 != ""
    ${IfNot} ${FileExists} "$DESKTOP\${APPNAME}.lnk"
    ${AndIfNot} ${FileExists} "$DESKTOP\${OLDNAME}.lnk"
      !insertmacro UnselectSection ${SecDesktop}
    ${EndIf}
    ReadRegStr $1 HKCU "Software\Ktavya" "Assoc"
    ${If} $1 != "1"
      !insertmacro UnselectSection ${SecAssoc}
    ${EndIf}
  ${EndIf}
  !ifdef WORDDLL
    !insertmacro WL_Init
  !endif
FunctionEnd

Section "-un.stop"
  Call un.CloseKtavyaWindow
  nsExec::Exec 'taskkill /IM Ktavya.exe /F'
  Pop $0
  Sleep 300
SectionEnd

; ההגדרות, התצוגות לכל חיבור והרשימות האחרונות (רשומות ls/ במאגר) – המפעיל עצמו מוחק אותן (resetprefs.go,
; ‏--reset-prefs), ולכן לפני מחיקת הקבצים. הטיוטות והגרסאות נשארות.
Section /o "un.מחיקת ההגדרות" UnSecPrefs
  CreateDirectory "$LOCALAPPDATA\Ktavya\data"
  FileOpen $0 "$LOCALAPPDATA\Ktavya\data\reset-prefs.txt" w
  FileWrite $0 "reset"
  FileClose $0
  ${If} ${FileExists} "$INSTDIR\Ktavya.exe"
    ExecWait '"$INSTDIR\Ktavya.exe" --reset-prefs'
  ${EndIf}
  ; פרופיל החלון (WebView2, וגם של מפעיל Edge הישן): זום, בדיקת איות – נבנה מחדש בהפעלה הבאה
  RMDir /r "$LOCALAPPDATA\Ktavya\browser"
  RMDir /r "$LOCALAPPDATA\Ktavya\webview2"
SectionEnd

; מוסתר בקבוצה סגורה, עם אזהרה כשמסמנים ושאלה נוספת לפני המחיקה
SectionGroup "un.אפשרויות נוספות" UnGrpMore
  Section /o "un.מחיקת כל הנתונים – גם הטיוטות" UnSecData
    MessageBox MB_YESNO|MB_ICONEXCLAMATION|MB_DEFBUTTON2 "למחוק את כל הנתונים של ${APPNAME}?$\r$\n$\r$\nהטיוטות, הגרסאות השמורות, ההגדרות וחיבורים שלא נשמרו כקובץ יימחקו לצמיתות. קובצי ‎.ktav ו־Word ששמרתם לא נמחקים." /SD IDNO IDYES +2
    Return
    RMDir /r "$LOCALAPPDATA\Ktavya"
    RMDir /r "$LOCALAPPDATA\KtavYad-Studio"
  SectionEnd
SectionGroupEnd

; התוסף ל־Word – רק אם הותקן מכאן (רישום של התקנה נפרדת ישנה לא נמחק)
!ifdef WORDDLL
Section "-un.word"
  ${If} ${FileExists} "$INSTDIR\Word\RoshemWord.dll"
    !insertmacro WL_Uninstall
  ${EndIf}
SectionEnd
!endif

Section "un.${APPNAME} – קובצי התוכנה" UnSecMain
  SectionIn RO
  Delete "$INSTDIR\Ktavya.exe"
  Delete "$INSTDIR\Ktavya.ico"
  Delete "$INSTDIR\LICENSE-Wails.txt"
  Delete "$INSTDIR\THIRD-PARTY.txt"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  Delete "$SMPROGRAMS\${APPNAME}.lnk"
  Delete "$DESKTOP\${APPNAME}.lnk"
  Delete "$SMPROGRAMS\${OLDNAME}.lnk"
  Delete "$DESKTOP\${OLDNAME}.lnk"
  ; שיוך ‎.ktav: מוחקים רק את מה שרושם רשם (אם ‎.ktav כבר שויך לתוכנה אחרת – לא נוגעים בשיוך שלה)
  DeleteRegValue HKCU "Software\Classes\.ktav\OpenWithProgids" "${PROGID}"
  DeleteRegKey /ifempty HKCU "Software\Classes\.ktav\OpenWithProgids"
  ReadRegStr $0 HKCU "Software\Classes\.ktav" ""
  ${If} $0 == "${PROGID}"
    DeleteRegValue HKCU "Software\Classes\.ktav" ""
  ${EndIf}
  DeleteRegKey /ifempty HKCU "Software\Classes\.ktav"
  DeleteRegKey HKCU "Software\Classes\${PROGID}"
  DeleteRegValue HKCU "Software\Classes\.alon\OpenWithProgids" "${PROGID_ALON}"
  DeleteRegKey /ifempty HKCU "Software\Classes\.alon\OpenWithProgids"
  ReadRegStr $0 HKCU "Software\Classes\.alon" ""
  ${If} $0 == "${PROGID_ALON}"
    DeleteRegValue HKCU "Software\Classes\.alon" ""
  ${EndIf}
  DeleteRegKey /ifempty HKCU "Software\Classes\.alon"
  DeleteRegKey HKCU "Software\Classes\${PROGID_ALON}"
  ; 2.12: מועמדות ל־‎.docx (ברירת המחדל של ‎.docx לא נגעה)
  DeleteRegValue HKCU "Software\Classes\.docx\OpenWithProgids" "${PROGID_DOCX}"
  DeleteRegKey HKCU "Software\Classes\${PROGID_DOCX}"
  DeleteRegValue HKCU "Software\RegisteredApplications" "Ktavya"
  DeleteRegKey HKCU "Software\Classes\Applications\Ktavya.exe"
  DeleteRegKey HKCU "${UNINSTKEY}"
  DeleteRegKey HKCU "Software\Ktavya"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  ; הטיוטות וההגדרות נמחקות רק אם סומנו (למעלה). %LOCALAPPDATA%\KtavYad-Studio משמש גם את הקובץ הנייד
  ; Ktavya-X.Y.exe – מוחקים ממנו רק קובצי פתיחה זמניים.
  RMDir /r "$LOCALAPPDATA\KtavYad-Studio\open"
SectionEnd

Function un.onSelChange
  ${If} ${SectionIsSelected} ${UnSecData}
  ${AndIf} $DataWarned != 1
    StrCpy $DataWarned 1
    MessageBox MB_OK|MB_ICONEXCLAMATION "שימו לב: האפשרות הזו מוחקת לצמיתות את כל הטיוטות והגרסאות השמורות של ${APPNAME}, ולא רק את ההגדרות.$\r$\nחיבורים שלא נשמרו כקובץ ‎.ktav או Word יאבדו."
  ${EndIf}
FunctionEnd

!insertmacro MUI_UNFUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${UnSecPrefs} "ההגדרות, התצוגות והרשימות האחרונות חוזרות לברירת המחדל. הטיוטות והגרסאות השמורות נשארות."
  !insertmacro MUI_DESCRIPTION_TEXT ${UnGrpMore} "אפשרויות מחיקה נוספות."
  !insertmacro MUI_DESCRIPTION_TEXT ${UnSecData} "זהירות: מוחק לצמיתות גם את הטיוטות והגרסאות השמורות. קבצים ששמרתם (‎.ktav, Word) לא נמחקים."
  !insertmacro MUI_DESCRIPTION_TEXT ${UnSecMain} "קובצי התוכנה, קיצורי הדרך והרישום ב־Windows."
!insertmacro MUI_UNFUNCTION_DESCRIPTION_END
