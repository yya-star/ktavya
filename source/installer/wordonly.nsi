; מתקין לתוסף "רושם ל־Word" לבדו, מעל רושם מותקן: מחליף את ה־DLL ואת הרישום שהמתקין המלא יצר.
; ההסרה נשארת של רושם (ktavya.nsi). חזרה לגרסה קודמת – הרצת המתקין המלא של אותה גרסה.
; בנייה: word-layout\setup.ps1
Unicode true
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "Sections.nsh"
!include "WordFunc.nsh"
!insertmacro WordReplace

Name "רושם ל־Word ${WORDVER}"
OutFile "${OUTFILE}"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText " "
ShowInstDetails nevershow
VIProductVersion "${WORDVER}.0"
VIAddVersionKey "ProductName" "Roshem for Word"
VIAddVersionKey "FileDescription" "Roshem for Word Setup"
VIAddVersionKey "FileVersion" "${WORDVER}"
VIAddVersionKey "LegalCopyright" "Roshem"

!define MUI_ICON "..\windows-exe-go\ktavya.ico"
!define MUI_WELCOMEPAGE_TITLE "רושם ל־Word ${WORDVER} – גרסת ניסיון"
!define MUI_WELCOMEPAGE_TEXT "המתקין מעדכן רק את התוסף ל־Word. רושם עצמו, המסמכים וההגדרות לא משתנים.$\r$\n$\r$\nסגרו את Word לפני שממשיכים.$\r$\n$\r$\nהחדש בגרסה זו: בחלונית העימוד, עימוד ← מנוע העימוד. אפשר לבחור במנוע של רושם, לניסיון."
!define MUI_FINISHPAGE_TITLE "התוסף עודכן"
!define MUI_FINISHPAGE_TEXT "פתחו את Word, ובכרטיסיית רושם לחצו על חלונית עימוד.$\r$\nהבחירה נמצאת בתפריט עימוד ← מנוע העימוד. ברירת המחדל לא השתנתה.$\r$\n$\r$\nחזרה לתוסף הקודם: הרצת המתקין המלא של רושם."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_LANGUAGE "Hebrew"

!include "wordlayout.nsh"

; המתקין המלא מדלג על התוסף כש־Word פתוח וממשיך. כאן אין מה להמשיך, ולכן זו שגיאה
Section "-Verify"
  SetRegView 64
  ReadRegStr $0 HKCU "Software\Classes\CLSID\${WL_CLS_ADDIN}\InprocServer32" "Assembly"
  SetRegView default
  ${If} $0 != "${WL_ASM}"
  ${OrIfNot} ${FileExists} "$INSTDIR\Word\RoshemWord.dll"
    SetErrorLevel 2
    MessageBox MB_OK|MB_ICONSTOP "התוסף לא עודכן. ודאו ש־Word סגור והריצו שוב את המתקין." /SD IDOK
    Abort
  ${EndIf}
SectionEnd

Function .onInit
  ReadRegStr $INSTDIR HKCU "Software\Ktavya" "InstallDir"
  ${If} $INSTDIR == ""
  ${OrIfNot} ${FileExists} "$INSTDIR\Ktavya.exe"
    MessageBox MB_OK|MB_ICONSTOP "רושם אינו מותקן במחשב. התקינו קודם את רושם." /SD IDOK
    Abort
  ${EndIf}
  Call WL_Usable
  ${If} $0 != 1
    MessageBox MB_OK|MB_ICONSTOP "נדרשים Word ו־‎.NET Framework 4.8." /SD IDOK
    Abort
  ${EndIf}
FunctionEnd
