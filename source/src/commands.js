// הפקודות של רושם – חזית. כל פקודה נרשמת ב־def (registry), והתיאור המלא של כל תחום – בראש הקובץ שלו.
//   הרצה         registry – מפת הפקודות, def ועזרים · keys – קיצורים והרצה · repeat – F4
//                availability – מה אי אפשר במסמך Word · transaction – האם מותר לכתוב, והחלת השינוי
//                textrange – על איזה טקסט פועלים · metaedit – הגדרות וטקסט בצעד אחד
//   טקסט ופסקה   format – תווים, פסקה וסגנונות, ומצרף את fontsteps, charkeys, changecase, clearformat ו־painter
//                lists – רשימות · moveblocks – הזזת פסקאות · clipboard – גזירה, העתקה והדבקה
//   הוספה        insert – טבלה, תמונה, מפריד והערות · coverpage, titlepage – דפי שער ועיטוריהם · breaks – מעבר עמוד או טור במקום הסמן
//   דף           layout – תצוגת דפים, מפרידים, כותרות צד, אותיות, יישור, סעיפים · paracols – טורים לפסקה
//   הפניות       refs – קישורים, הפניות צולבות, מפתח ותוכן עניינים
//   סקירה        comments – הערות מגיה · track – מעקב אחר שינויים · compare – השוואה ושילוב
//   app – עריכה, קובץ, תצוגה ועלון · help – המדריך · office – שאר התחומים (רשימה בראש הקובץ)
// היכן כל פקודה מופיעה: ui/shell/ribbon (tabs, familiar, places), ui/contextmenu.js. מה כבוי במסמך Word: WORD_OFF
export * from './commands/registry.js'
export * from './commands/format.js'
export * from './commands/lists.js'
export * from './commands/insert.js'
export * from './commands/coverpage.js'
export * from './commands/titlepage.js'
export * from './commands/app.js'
export * from './commands/clipboard.js'
export * from './commands/moveblocks.js'
export * from './commands/layout.js'
export * from './commands/refs.js'
export * from './commands/comments.js'
export * from './commands/track.js'
export * from './commands/compare.js'
export * from './commands/keys.js'
export * from './commands/office.js'
export * from './commands/help.js'
