# כתביא

מעבד תמלילים לספרי תורה ועלונים: מערכות ביאורים, עימוד לדפוס, ייבוא וייצוא Word ו־PDF. ל־Windows.

גרסה 3.64 (בטא).

## בנייה

```
cd source
python build.py KtavYad.html
```

המפעיל והמתקין: `source/windows-wails` (Go, Wails), `source/installer` (NSIS).

## בדיקות

```
cd tests/chrome
npm i puppeteer-core
node run-all.js ../../source/KtavYad.html
```
