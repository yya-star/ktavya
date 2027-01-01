// @ts-check
// הגדרות: מתי נשמרת טיוטה במחשב, ומתי נשמר הקובץ עצמו
import { userPrefs } from '../../../ctx/prefs.js'
import { restartDraftTimers } from '../../../io/fileops/drafts.js'
import { folderRow } from '../../folderbackup.js'
import { setAutosave } from '../../shell/autosave.js'
import { row, sel } from '../controls.js'

const TIMES = [
  ['1', 'כל דקה'],
  ['2', 'כל 2 דקות'],
  ['5', 'כל 5 דקות'],
  ['10', 'כל 10 דקות'],
  ['15', 'כל 15 דקות']
]

export const saveRows = () => {
  const p = userPrefs.prefs,
    draft = sel(TIMES, String(p.draftMin ?? 10), v => {
      p.draftMin = +v
      userPrefs.savePrefs()
      restartDraftTimers()
    })
  draft.title = 'בכתיבה רצופה. טיוטה נשמרת גם בהפסקה בכתיבה, במעבר לחלון אחר ובסגירה.'
  return [
    ...row('שמירת טיוטה במחשב', draft, 'me'),
    ...row(
      'שמירה אוטומטית לקובץ',
      sel([['0', 'כבויה (רק טיוטה במחשב)'], ...TIMES], String(p.autosaveMin ?? 5), v => setAutosave(+v)),
      'me'
    ),
    ...folderRow()
  ]
}
