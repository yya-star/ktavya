// "עימוד של מסמכי Word (ניסיוני)" (prefs.wordLayout): כבוי בהתקנה חדשה ואצל מי שכבר יש לו העדפות, נשמר כשמדליקים,
// ערך שבור ואיפוס מחזירים לכבוי, והשורה נמצאת ב"הגדרות › למפתחים"
const { app } = await import('ky/src/ctx.js')
const S = await import('ky/src/io/storage.js')
const { tDev } = await import('ky/src/ui/dialogs/settings/dev.js')
const en = await import('ky/src/ui/i18n/en.json').catch(() => null)
const NAME = 'עימוד של מסמכי Word (ניסיוני)'
const box = () => {
  const c = document.createElement('div')
  tDev(c, () => {})
  const label = [...c.querySelectorAll('label.l')].find(e => e.textContent.trim().startsWith(NAME))
  return label ? c.querySelector('#' + label.htmlFor) : null
}
const flip = on => {
  const b = box()
  if (!b) return null
  b.checked = on
  b.dispatchEvent(new Event('change', { bubbles: true }))
  return { live: app.prefs.wordLayout, saved: S.loadPrefs().wordLayout }
}
const out = {
  fresh: S.PREF_DEFAULTS.wordLayout,
  existing: S.checkPrefs({ prefsVer: S.PREFS_VERSION, theme: 'light' }).prefs.wordLayout,
  now: app.prefs.wordLayout,
  row: !!box(),
  english: !!(en?.default || en)?.[NAME],
  shown: box()?.checked,
  on: flip(true),
  shownOn: box()?.checked,
  off: flip(false),
  broken: (r => ({ value: r.prefs.wordLayout, fixed: r.fixed.includes('wordLayout') }))(
    S.checkPrefs({ prefsVer: S.PREFS_VERSION, wordLayout: 'yes' })
  )
}
out.reset = S.resetPrefs({ wordLayout: true }).wordLayout
return out
