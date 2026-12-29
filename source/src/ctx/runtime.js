// מצב ההפעלה של החלון (app/startup.js, io/fileops/tabs.js)
export const runtime = {
  ready: false,
  pendingTabIds: null, // לשוניות לשחזור אחרי טעינה
  storageWiped: false,
  exiting: false, // החלון נסגר – לא שומרים שוב
  _lastAuto: 0 // זמן הגיבוי האוטומטי האחרון
}
