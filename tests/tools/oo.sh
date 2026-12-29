#!/bin/bash
# 3.20: ONLYOFFICE ככלי בדיקה בלבד (לא חלק מהתוכנה). ממיר DOCX ל־PDF או שומר DOCX מחדש דרך x2t של ONLYOFFICE Document Server.
# usage: tests/tools/oo.sh <in.docx> <out.pdf|out.docx>   (docx→docx = שמירה מחדש ב־ONLYOFFICE)      (OO=<תיקיית documentserver>, ברירת מחדל /opt/onlyoffice-ds)
# התקנה בסביבת הבדיקה (פעם אחת):
#   curl -L -o ds.deb https://github.com/ONLYOFFICE/DocumentServer/releases/latest/download/onlyoffice-documentserver_amd64.deb
#   dpkg-deb -x ds.deb x && mkdir -p /opt/onlyoffice-ds && mv x/var/www/onlyoffice/documentserver/* /opt/onlyoffice-ds/
#   tests/tools/oo.sh --fonts      (מפיק AllFonts.js – x2t לא עובד בלעדיו; הנתיבים בו מוחלטים: להריץ שוב אחרי העברת התיקייה)
set -e
OO=${OO:-/opt/onlyoffice-ds}; B=$OO/server/FileConverter/bin
[ -x "$B/x2t" ] || { echo "no x2t in $B" >&2; exit 3; }
if [ "$1" = "--fonts" ]; then
  mkdir -p "$OO/fonts"
  cd "$B" && LD_LIBRARY_PATH="$B" "$OO/server/tools/allfontsgen" --input="$OO/core-fonts" --allfonts-web="$OO/sdkjs/common/AllFonts.js" --allfonts="$B/AllFonts.js" \
    --images="$OO/sdkjs/common/Images" --selection="$B/font_selection.bin" --output-web="$OO/fonts" --use-system=true --use-system-user-fonts=false
  exit 0
fi
[ -f "$B/AllFonts.js" ] || { echo "run: $0 --fonts" >&2; exit 3; }
IN=$(realpath "$1"); OUT=$(realpath -m "$2")
cd "$B"
x2t() { LD_LIBRARY_PATH="$B" timeout 180 ./x2t "$1" "$2" >/dev/null 2>&1; }
# DOCX → DOCX: x2t מעתיק בלי לגעת, לכן עוברים דרך הפורמט הפנימי (DOCY .bin) – כך הקובץ נכתב מחדש בכותב של ONLYOFFICE
if [[ "$IN" == *.docx && "$OUT" == *.docx ]]; then T=$(mktemp -d); x2t "$IN" "$T/x.bin" && x2t "$T/x.bin" "$OUT"; rm -rf "${T:?}"; else x2t "$IN" "$OUT"; fi
[ -s "$OUT" ]
