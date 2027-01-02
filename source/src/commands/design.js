// @ts-check
// לשונית "עיצוב" כמו ב־Word: ערכות סגנון, צבעי ערכה, גופני ערכה, ריווח פסקאות וברירת המחדל של מסמך חדש.
// כל פקודה היא צעד ביטול אחד; הנתונים והחישוב – doc/stylesets.js ו־doc/theme.js
import { docState } from '../ctx/doc.js'
import { userPrefs } from '../ctx/prefs.js'
import { services } from '../ctx/services.js'
import { events } from '../ctx/events.js'
import { newId } from '../util.js'
import { STYLE_SETS, applyStyleSet, cleanSet, currentSet, fieldsOf, resetSpacing, setFields } from '../doc/stylesets.js'
import {
  PALETTES,
  PARA_SPACINGS,
  paraSpacingOf,
  setPalette,
  setParaSpacing,
  setThemeFonts,
  themePalette
} from '../doc/theme.js'
import { promptDlg } from '../ui/dom.js'
import { DESIGN_ICONS } from '../ui/designicons.js'
import { def } from './registry.js'
import { editDocument } from './metaedit.js'
import { wordFonts, wordPalette, wordReset, wordSet, wordSetFields, wordSpacing } from './wordlook.js'

const MAX_SETS = 20
const ready = () => {
  if (docState.meta && !docState.meta.leaflet) return true
  services.toast('עיצוב המסמך זמין בחיבור רגיל, ולא בעלון')
  return false
}
/** @param {(meta: any, tr: any) => void} change @param {string} message */
function design(change, message) {
  if (!ready()) return false
  const done = editDocument(change)
  services.toast(done ? message + ' (Ctrl+Z מבטל)' : 'החיבור כבר נראה כך')
  docState.activeView()?.focus()
  return true
}

// ---------- ערכות סגנון ----------
/** הערכות ששמר המשתמש, רק התקינות */
export const mySets = () => (userPrefs.prefs.styleSets || []).map(cleanSet).filter(s => s !== null)
function storeSets(list) {
  userPrefs.prefs.styleSets = list
  userPrefs.savePrefs()
  events.emit('ribbon')
}
/** @param {{ id: string, name: string, look: Record<string, any> }} set */
export const useSet = ({ id, name, look }) =>
  docState.meta?.word
    ? void wordSet({ id, name, look })
    : design(meta => applyStyleSet(meta, look), `ערכת הסגנון "${name}" הוחלה על כל החיבור`)
export const nowSet = () => {
  const { meta } = docState
  if (!meta) return ''
  return meta.word ? meta.word.look?.set?.id || '' : currentSet(meta, mySets())
}
/** @param {string} id */
export const deleteSet = id => storeSets((userPrefs.prefs.styleSets || []).filter(s => s?.id !== id))

for (const set of STYLE_SETS)
  def(
    'style_set_' + set.id,
    'ערכת סגנון: ' + set.name,
    'סגנונות',
    () => useSet({ id: set.id, name: set.name, look: setFields(set) }),
    {
      icon: DESIGN_ICONS.sets,
      short: set.name,
      desc: 'הטקסט, הציטוטים, ההערות והכותרות בכל החיבור מקבלים את המראה הזה'
    }
  )

async function saveSet() {
  if (!ready()) return false
  const { meta } = docState,
    look = meta.word ? await wordSetFields() : fieldsOf(meta)
  if (!look) {
    services.toast('בקובץ הזה אין סגנונות, ולכן אין ערכה לשמור')
    return false
  }
  const name = (await promptDlg('שמירה כערכת סגנון חדשה', 'שם הערכה (המראה של הטקסט, ההערות והכותרות בחיבור הזה)', ''))
    ?.trim()
    .slice(0, 60)
  if (!name) return false
  const others = mySets().filter(s => s.name !== name)
  if (others.length >= MAX_SETS) {
    services.toast(`אפשר לשמור עד ${MAX_SETS} ערכות. מחקו ערכה ישנה ברשימת הערכות.`)
    return false
  }
  storeSets([...others, { id: 'my-' + newId().slice(-8), name, look }])
  services.toast(`הערכה "${name}" נשמרה, ואפשר להחיל אותה על כל חיבור`)
  return true
}
def('style_set_save', 'שמירה כערכת סגנון חדשה…', 'סגנונות', () => void saveSet(), {
  icon: DESIGN_ICONS.save,
  short: 'שמירת ערכה',
  desc: 'המראה של הסגנונות בחיבור הזה נשמר, וניתן להחלה בלחיצה על חיבורים אחרים'
})
def(
  'style_set_reset',
  'איפוס לערכת ברירת המחדל',
  'סגנונות',
  () =>
    docState.meta?.word
      ? void wordReset()
      : useSet({ id: STYLE_SETS[0].id, name: STYLE_SETS[0].name, look: setFields(STYLE_SETS[0]) }),
  {
    icon: DESIGN_ICONS.reset,
    desc: 'הסגנונות חוזרים למראה של חיבור חדש ברושם, ובמסמך Word פתוח – למה שהיה בקובץ. עיצוב שנקבע ישירות בפסקאות נשאר'
  }
)

// ---------- צבעים, גופנים וריווח ----------
for (const palette of PALETTES)
  def(
    'theme_color_' + palette.id,
    'צבעי ערכה: ' + palette.name,
    'סגנונות',
    () =>
      docState.meta?.word
        ? void wordPalette(palette)
        : design((meta, tr) => setPalette(meta, palette, tr), `הכותרות וסגנונות הטבלה בצבע ${palette.name}`),
    {
      icon: DESIGN_ICONS.colors,
      short: palette.name,
      active: () => !!docState.meta && themePalette(docState.meta) === palette.id
    }
  )

/** @param {string} heading @param {string} body */
export const useFonts = (heading, body) =>
  docState.meta?.word
    ? void wordFonts(heading, body)
    : design(meta => setThemeFonts(meta, heading, body), `הגופנים בכל החיבור: כותרות ${heading}, טקסט ${body}`)
def(
  'theme_fonts',
  'גופני ערכה מותאמים…',
  'סגנונות',
  () => {
    if (ready()) import('../ui/dialogs/themefonts.js').then(m => m.themeFontsDialog())
  },
  {
    icon: DESIGN_ICONS.fonts,
    short: 'גופנים אחרים',
    desc: 'גופן אחד לכל הכותרות וגופן אחד לטקסט ולהערות, בכל החיבור'
  }
)

for (const [id, name, after, line] of PARA_SPACINGS)
  def(
    'doc_spacing_' + id,
    'ריווח פסקאות במסמך: ' + name,
    'סגנונות',
    () =>
      docState.meta?.word
        ? void wordSpacing(id)
        : design(meta => setParaSpacing(meta, id), `ריווח הפסקאות בכל החיבור: ${name}`),
    {
      icon: DESIGN_ICONS.spacing,
      short: name,
      desc: `ריווח שורות ${line}, ו־${after} נקודות אחרי כל פסקה`,
      active: () => !!docState.meta && paraSpacingOf(docState.meta) === id
    }
  )

def(
  'doc_spacing_reset',
  'ריווח הפסקאות הרגיל של רושם',
  'סגנונות',
  () => (docState.meta?.word ? void wordSpacing('') : design(resetSpacing, 'ריווח הפסקאות חזר לריווח של חיבור חדש')),
  { icon: DESIGN_ICONS.reset, short: 'הריווח הרגיל' }
)

// ---------- ברירת המחדל ----------
def(
  'design_default',
  'קביעה כברירת מחדל…',
  'סגנונות',
  () => {
    if (ready()) import('../ui/dialogs/newdocdesign.js').then(m => void m.newDocDesignDialog())
  },
  {
    icon: DESIGN_ICONS.preset,
    short: 'ברירת מחדל',
    desc: 'הסגנונות, השוליים, גודל הדף והכותרות של החיבור הזה יהיו גם במסמכים חדשים'
  }
)
