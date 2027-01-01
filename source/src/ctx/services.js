// שירותים שנקבעים באתחול (main.js), הודעות ויומן התקלות
export const services = {
  ui: null, // פעולות ממשק: תצוגות, חלונות, הדפסה
  file: null, // שמירה, פתיחה, המרה
  disk: null, // אחסון בדיסק דרך המפעיל
  desk: null, // שולחן ההערות
  pv: null, // חלונית העימוד
  pageWrite: null, // דפי הכתיבה
  wordPages: null, // "עמודי Word" (ui/wordpages)
  leaflet: null, // עורך העלון
  footArea: null,
  schema: null,
  newId: null,
  instance: null, // מזהה החלון (כמה חלונות פתוחים)
  handleKey: null, // מקשים גלובליים
  alert: null, // פס התראה
  clearAlert: null,
  applyTheme: null,
  bootErrors: null, // תקלות בזמן הטעינה
  /** @type {(msg: string, actions?: any[], ms?: number) => void} */
  toast: () => {},
  // יומן תקלות (מוצג ב"דוח תקלות")
  errors: [],
  logError(e, where = '') {
    services.errors.push({
      t: new Date().toISOString(),
      where:
        String(where)
          .split(/[.: ]/)[0]
          .match(/^(window|promise|command|startup|dispatch|pdf|print|fonts|docx|pagewrite|wordpages|boot|find|wordnum)$/)?.[0] ||
        'app',
      msg: [
        'TypeError',
        'RangeError',
        'SyntaxError',
        'ReferenceError',
        'AbortError',
        'QuotaExceededError',
        'NotFoundError',
        'NotAllowedError',
        'NetworkError'
      ].includes(e?.name)
        ? e.name
        : 'Error'
    })
    if (services.errors.length > 60) services.errors.shift()
  }
}
