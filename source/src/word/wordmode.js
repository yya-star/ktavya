// @ts-check
// מצב תאימות Word – חזית.
// מסמך Word נפתח במראה שלו (סגנונות, מספור, מידות עמוד), נערך בתצוגת דפים, ונשמר חזרה ל־‎.docx.
// בשמירה החבילה המקורית נשמרת כמו שהיא (סגנונות, כותרות, ערכת נושא, הגדרות), ופסקה שלא נערכה נכתבת בדיוק כמו במקור.
//   view – פקודות כבויות, מטא־נתונים, חבילה, מספור, CSS · write – writeWordDocx · styles – עדכון styles.xml
export * from './wordmode/view.js'
export * from './wordmode/write.js'
export * from './wordmode/styles.js'
