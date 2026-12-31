// הקשר משותף של היישום. כל אזור מוצהר בקובץ משלו ב־ctx/, עם הערה ליד כל שדה; הערכים נקבעים באתחול
// (main.js, app/startup.js) ובקבצים שמצוינים שם. מודול חדש לא מוסיף שדה בלי להצהיר עליו באזור המתאים.
// app מרכיב את כל האזורים: קריאה וכתיבה של app.x עוברות לאזור שבו x מוצהר, כך שאותו ערך נראה משני הכיוונים.
import { docState } from './ctx/doc.js'
import { userPrefs } from './ctx/prefs.js'
import { services } from './ctx/services.js'
import { editorHooks } from './ctx/editor.js'
import { runtime } from './ctx/runtime.js'
import { events } from './ctx/events.js'

function compose(areas) {
  const app = {}
  for (const area of areas)
    for (const key of Object.keys(area)) {
      if (key in app) throw new Error('ctx: השדה ' + key + ' מוצהר ביותר מאזור אחד')
      Object.defineProperty(app, key, {
        enumerable: true,
        get: () => area[key],
        set: v => {
          area[key] = v
        }
      })
    }
  return app
}

/** @type {typeof docState & typeof userPrefs & typeof services & typeof editorHooks & typeof runtime & typeof events} */
export const app = compose([docState, userPrefs, services, editorHooks, runtime, events])
