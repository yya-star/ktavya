// ערכות עיצוב לממשק – שמירת הסידור הנוכחי (סרגל, הסתרות, סדר, גישה מהירה) בשם, ומעבר בין ערכות.
// הערכות נשמרות בהעדפות (userPrefs.prefs.uiSets: { שם: נתוני exportData }), והערכה הפעילה – userPrefs.prefs.uiSet.
import { el } from '../../../util.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { confirmDlg, promptDlg, toast } from '../../dom.js'
import { exportData, importData } from '../../shell/ribbon/custom.js'

export const uiSets = () =>
  userPrefs.prefs.uiSets && typeof userPrefs.prefs.uiSets === 'object'
    ? userPrefs.prefs.uiSets
    : (userPrefs.prefs.uiSets = {})

export function saveSet(name) {
  uiSets()[name] = JSON.parse(JSON.stringify(exportData()))
  userPrefs.prefs.uiSet = name
}
export function loadSet(name) {
  const s = uiSets()[name]
  if (!s) return false
  importData(s)
  userPrefs.prefs.uiSet = name
  return true
}
export function deleteSet(name) {
  delete uiSets()[name]
  if (userPrefs.prefs.uiSet === name) delete userPrefs.prefs.uiSet
}

export function ribbonSets(c, save) {
  const sets = uiSets(),
    names = Object.keys(sets).sort((a, b) => a.localeCompare(b, 'he')),
    cur = userPrefs.prefs.uiSet
  const pick = el(
    'select',
    { 'aria-label': 'ערכת עיצוב', class: 'rc-setsel' },
    el('option', { value: '' }, names.length ? '— בחירת ערכה —' : '(אין ערכות שמורות)'),
    ...names.map(n => el('option', { value: n, selected: n === cur ? true : null }, n))
  )
  c.append(
    el(
      'div',
      { class: 'rc-sets' },
      el('b', {}, 'ערכות עיצוב: '),
      pick,
      el(
        'button',
        {
          class: 'btn sm',
          disabled: names.length ? null : true,
          onclick: () => {
            if (pick.value && loadSet(pick.value)) {
              save()
              toast('נטענה הערכה "' + pick.value + '"')
            }
          }
        },
        'מעבר לערכה'
      ),
      el(
        'button',
        {
          class: 'btn sm',
          onclick: async () => {
            const n = (
              await promptDlg('שמירת ערכת עיצוב', 'שם הערכה (שם קיים יוחלף בסידור הנוכחי)', cur || 'הממשק שלי')
            )?.trim()
            if (!n) return
            if (
              sets[n] &&
              n !== cur &&
              !(await confirmDlg('החלפת ערכה', 'כבר יש ערכה בשם "' + n + '". להחליף אותה?', 'החלפה'))
            )
              return
            saveSet(n)
            save()
            toast('הסידור הנוכחי נשמר כערכה "' + n + '"')
          }
        },
        'שמירת הסידור כערכה…'
      ),
      el(
        'button',
        {
          class: 'btn sm danger',
          disabled: names.length ? null : true,
          onclick: async () => {
            const n = pick.value
            if (
              n &&
              (await confirmDlg('מחיקת ערכה', 'למחוק את הערכה "' + n + '"? הסידור הנוכחי לא משתנה.', 'מחיקה', true))
            ) {
              deleteSet(n)
              save()
            }
          }
        },
        'מחיקה'
      )
    )
  )
}
