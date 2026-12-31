# רושם

מעבד תמלילים לדברי תורה ועלונים: מערכות ביאורים, עימוד לדפוס, ייבוא וייצוא Word ו־PDF. ל־Windows.

גרסה 0.3.91 (בטא).

הפקדים של Word ואיפה הם ברושם: [docs/word-controls.md](docs/word-controls.md).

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
