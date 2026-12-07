# בדיקות Chrome (מ־1.5)
דרושים Node.js ו־Chrome. בתיקייה זו: `npm i puppeteer-core@23`, ואז:

    python ../../source/build.py /tmp/ky.html
    node harness.js /tmp/ky.html mb1.js /tmp/shot     # צילומי עמודים: /tmp/shot-0.png ...

בקובץ harness.js נתיב Chrome הוא /usr/bin/google-chrome; שנו לפי הצורך. משתני סביבה: KEEP=<דוגמה> משאיר את הדוגמה מעומדת לצילום (ex.js), NPARA=<מספר> קובע מספר סעיפים ב־mb1.js.

## מ־2.0
- `band.js`: גמרא, שו״ע, מקביל וטורים עם ביאורים בתחתית. משתני סביבה: `TPL=gemara|sa|parallel|columns`, `NPARA=<מספר סעיפים>`, `SHORT=1` לסעיפים קצרים. לדוגמה: `TPL=sa NPARA=20 node harness.js /tmp/ky.html band.js /tmp/sa`.
- `texttools.js`: כלי טקסט עברי והקלדת גרשיים. `docx2.js`: ייצוא וייבוא Word הלוך ושוב.
