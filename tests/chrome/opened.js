// המתנה לסיום הפתיחה של רושם אחרי goto: לפחות ms כמו קודם, וגם settle מרגע שהפתיחה באמת נגמרה.
// במחשב עמוס הפתיחה ארוכה מכל זמן קבוע, ואז הקשה ראשונה או קריאת תוצאה מקדימות את המסמך.
// 1.7 שניות: ההצעה של "מה חדש" עולה שנייה וחצי אחרי הפתיחה, והבדיקות נבנו על מצב שאחריה.
const wait = ms => new Promise(r => setTimeout(r, ms))
const opened = (p, ms = 2500, settle = 1700) =>
  Promise.all([
    wait(ms),
    p
      .waitForFunction(() => window.__ky?.ready, { timeout: 90000, polling: 50 })
      .catch(() => {})
      .then(() => wait(settle))
  ])
// המתנה למצב עצמו אחרי פעולה. אם הוא לא מגיע, הבדיקה ממשיכה ומדווחת על מה שיש בדף
opened.until = (p, f, ...a) => p.waitForFunction(f, { timeout: 30000, polling: 50 }, ...a).catch(() => {})
module.exports = opened
