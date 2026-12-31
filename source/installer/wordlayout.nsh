; רושם ל־Word (word-layout\): תוסף COM ל־Word, מותקן מתוך המתקין של רושם (ktavya.nsi) כאפשרות מסומנת.
; הרישום כמו של regasm /codebase, למשתמש הנוכחי, גם ל־Office של 32 וגם של 64 סיביות.
; בנייה: makensis -DWORDENGINE=<התיקייה engine שלידו> -DWORDDLL=<נתיב ל־RoshemWord.dll> -DWORDVER=0.6.0 (release.ps1 בונה את ה־DLL ב־word-layout\build.ps1)

!define WL_ADDIN "Software\Microsoft\Office\Word\Addins\Roshem.LayoutAddin"
!define WL_CLS_ADDIN "{82DE836A-AB60-4C9C-9263-E0A6723BB240}"
!define WL_CLS_PANE "{887C25A1-413A-4856-9A72-B37627BDB438}"
!define WL_CATEGORY "{62C8FE65-4EBB-45E7-B440-6E39B2CDBF29}"
!define WL_ASM "RoshemWord, Version=${WORDVER}.0, Culture=neutral, PublicKeyToken=null"
; ההתקנה הנפרדת הקודמת (0.2–0.5) – מוחלפת בזו
!define WL_OLDKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\RoshemWordPreview02"

; מחלקת COM אחת. ‏InprocServer32 נמחק קודם, כדי שלא יישארו מפתחות של גרסאות קודמות
!macro WL_Class CLSID PROGID CLASS CODEBASE
  WriteRegStr HKCU "Software\Classes\${PROGID}" "" "${CLASS}"
  WriteRegStr HKCU "Software\Classes\${PROGID}\CLSID" "" "${CLSID}"
  WriteRegStr HKCU "Software\Classes\CLSID\${CLSID}" "" "${CLASS}"
  WriteRegStr HKCU "Software\Classes\CLSID\${CLSID}\ProgId" "" "${PROGID}"
  WriteRegStr HKCU "Software\Classes\CLSID\${CLSID}\Implemented Categories\${WL_CATEGORY}" "" ""
  DeleteRegKey HKCU "Software\Classes\CLSID\${CLSID}\InprocServer32"
  WriteRegStr HKCU "Software\Classes\CLSID\${CLSID}\InprocServer32" "" "mscoree.dll"
  WriteRegStr HKCU "Software\Classes\CLSID\${CLSID}\InprocServer32" "ThreadingModel" "Both"
  !insertmacro WL_Server "Software\Classes\CLSID\${CLSID}\InprocServer32" "${CLASS}" "${CODEBASE}"
  !insertmacro WL_Server "Software\Classes\CLSID\${CLSID}\InprocServer32\${WORDVER}.0" "${CLASS}" "${CODEBASE}"
!macroend
!macro WL_Server KEY CLASS CODEBASE
  WriteRegStr HKCU "${KEY}" "Class" "${CLASS}"
  WriteRegStr HKCU "${KEY}" "Assembly" "${WL_ASM}"
  WriteRegStr HKCU "${KEY}" "RuntimeVersion" "v4.0.30319"
  WriteRegStr HKCU "${KEY}" "CodeBase" "${CODEBASE}"
!macroend
!macro WL_Register CODEBASE
  !insertmacro WL_Class "${WL_CLS_ADDIN}" "Roshem.LayoutAddin" "Roshem.Word.Connect" "${CODEBASE}"
  !insertmacro WL_Class "${WL_CLS_PANE}" "Roshem.LayoutPane" "Roshem.Word.Pane" "${CODEBASE}"
  WriteRegStr HKCU "Software\Classes\CLSID\${WL_CLS_PANE}\Control" "" ""
  WriteRegStr HKCU "${WL_ADDIN}" "FriendlyName" "רושם ל־Word"
  WriteRegStr HKCU "${WL_ADDIN}" "Description" "תצוגת עימוד עברי, ופתיחה ברושם"
  WriteRegDWORD HKCU "${WL_ADDIN}" "LoadBehavior" 3
!macroend
!macro WL_Unregister
  DeleteRegKey HKCU "${WL_ADDIN}"
  DeleteRegKey HKCU "Software\Classes\CLSID\${WL_CLS_ADDIN}"
  DeleteRegKey HKCU "Software\Classes\CLSID\${WL_CLS_PANE}"
  DeleteRegKey HKCU "Software\Classes\Roshem.LayoutAddin"
  DeleteRegKey HKCU "Software\Classes\Roshem.LayoutPane"
!macroend

; Word מותקן במחשב, ו־‎.NET Framework 4.8 ומעלה (Release 528040)
Function WL_Usable
  StrCpy $0 0
  ReadRegStr $1 HKCR "Word.Application\CLSID" ""
  ReadRegDWORD $2 HKLM "SOFTWARE\Microsoft\NET Framework Setup\NDP\v4\Full" "Release"
  ${If} $1 != ""
  ${AndIf} $2 >= 528040
    StrCpy $0 1
  ${EndIf}
FunctionEnd

Section "רושם ל־Word (תוסף)" SecWord
  Call WL_Usable
  ${If} $0 != 1
    DetailPrint "רושם ל־Word לא הותקן: נדרשים Word ו־‎.NET Framework 4.8"
    Return
  ${EndIf}
  SetOutPath "$INSTDIR\Word"
  ; קובץ שנטען ב־Word נעול – סוגרים את Word או מדלגים על התוסף (רושם עצמו כבר הותקן)
  retry:
  Delete "$INSTDIR\Word\RoshemWord.dll"
  ${If} ${FileExists} "$INSTDIR\Word\RoshemWord.dll"
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "כדי לעדכן את רושם ל־Word יש לסגור את Word.$\r$\nסגרו את Word ולחצו 'נסה שנית', או 'ביטול' כדי לדלג על התוסף." /SD IDCANCEL IDRETRY retry
    DetailPrint "רושם ל־Word לא עודכן: Word פתוח"
    Return
  ${EndIf}
  File "/oname=RoshemWord.dll" "${WORDDLL}"
  ; הדפים של המנוע של רושם (word-layout\engine), לבחירה בתוך החלונית
  RMDir /r "$INSTDIR\Word\engine"
  !ifdef WORDENGINE
    SetOutPath "$INSTDIR\Word\engine"
    File /r "${WORDENGINE}\*.*"
    ; רישיונות הגופנים והספריות שבדפים האלה
    File "..\windows-wails\THIRD-PARTY.txt"
  !endif
  SetOutPath "$INSTDIR\Word"
  ${WordReplace} "$INSTDIR\Word\RoshemWord.dll" "\" "/" "+" $1
  SetRegView 64
  !insertmacro WL_Register "file:///$1"
  SetRegView 32
  !insertmacro WL_Register "file:///$1"
  SetRegView default
  WriteRegStr HKCU "Software\Ktavya" "WordAddin" "1"
  ; ההתקנה הנפרדת הקודמת: הרישום כבר הוחלף; מוחקים את הקבצים ואת הרשומה ב"אפליקציות מותקנות"
  DeleteRegKey HKCU "${WL_OLDKEY}"
  Delete /REBOOTOK "$LOCALAPPDATA\RoshemWordPreview02\RoshemWord.dll"
  Delete /REBOOTOK "$LOCALAPPDATA\RoshemWordPreview02\Maintenance.exe"
  RMDir "$LOCALAPPDATA\RoshemWordPreview02"
SectionEnd

; בחירה שלא לסמן נשמרת לשדרוג הבא
Section "-WordChoice"
  ${IfNot} ${SectionIsSelected} ${SecWord}
    WriteRegStr HKCU "Software\Ktavya" "WordAddin" "0"
  ${EndIf}
SectionEnd

; ב־.onInit: בלי Word או ‎.NET 4.8 – לא מסומן; בשדרוג – לפי הבחירה הקודמת
!macro WL_Init
  Call WL_Usable
  ReadRegStr $1 HKCU "Software\Ktavya" "WordAddin"
  ${If} $0 != 1
  ${OrIf} $1 == "0"
    !insertmacro UnselectSection ${SecWord}
  ${EndIf}
!macroend

!macro WL_Uninstall
  SetRegView 64
  !insertmacro WL_Unregister
  SetRegView 32
  !insertmacro WL_Unregister
  SetRegView default
  DeleteRegKey HKCU "Software\RoshemWord"
  ; Word פתוח: הקובץ נמחק באתחול הבא. הרישום כבר הוסר, ולכן Word לא יטען אותו שוב
  Delete /REBOOTOK "$INSTDIR\Word\RoshemWord.dll"
  RMDir /r "$INSTDIR\Word\engine"
  RMDir "$INSTDIR\Word"
!macroend
