// היסטוריית גרסאות וספריית הטיוטות
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { userPrefs } from '../../ctx/prefs.js'
import { services } from '../../ctx/services.js'
import { dialog, confirmDlg } from '../dom.js'
import { selectedVersion } from '../../io/versionHistory.js'
import { store } from '../../io/storage.js'
import { copiesSection } from '../folderbackup.js'

// ===================== גרסאות =====================
export async function versionsDialog() {
  const tab = docState.tab
  let list = []
  try {
    list =
      userPrefs.prefs.compactHistory === false ? await store.versions(tab.docId) : await store.versionIndex(tab.docId)
  } catch (e) {
    services.toast('אחסון הגרסאות אינו זמין כעת')
    return services.ui.compare()
  }
  if (docState.tab !== tab) return
  const kinds = {
    manual: 'נקודת שחזור',
    auto: 'גיבוי אוטומטי',
    beforeSave: 'לפני שמירה לקובץ',
    beforeOpen: 'טיוטה לפני פתיחת קובץ',
    beforeRestore: 'לפני שחזור',
    beforeImport: 'לפני ייבוא'
  }
  dialog({
    title: 'היסטוריית החיבור · ' + tab.meta.title,
    size: 'mid file-versions',
    body: (b, close) => {
      b.append(el('button', { class: 'btn', onclick: () => services.ui.compare() }, 'השוואה לקובץ או לגרסה'))
      b.append(
        el(
          'div',
          { class: 'hint' },
          'הגרסאות נשמרות במחשב זה. שחזור יוצר קודם נקודת שחזור למצב הנוכחי, כך שאפשר תמיד לחזור. ״פתיחה בלשונית״ אינה משנה את המסמך הנוכחי.'
        )
      )
      let busy = false
      const open = async (v, restore) => {
        if (busy) return
        busy = true
        try {
          const rec = await selectedVersion(store, v, tab.docId)
          if (docState.tab !== tab || !b.isConnected || rec.docId !== tab.docId) return
          close()
          await services.file.openVersion(rec, restore)
        } catch (e) {
          services.toast('פתיחת הגרסה נכשלה: ' + e.message)
        } finally {
          busy = false
        }
      }
      const usage = el('div', { class: 'hint', role: 'status' })
      function refresh() {
        const bytes = list.reduce((s, v) => s + (v.bytes ?? new Blob([v.json]).size), 0)
        usage.textContent =
          'נפח תוכן הגרסאות (MiB)' +
          ' ' +
          (bytes / 1048576).toFixed(1) +
          ' / 128 · ' +
          'מהגיבויים האוטומטיים נשמרים 15 האחרונים, אחד ליום ב־30 הימים האחרונים שעבדתם, אחד לכל חודש והראשון. יתר הגרסאות נשמרות עד למחיקה ידנית.' +
          (bytes > 128 * 1048576 ? ' ' + 'חריגה מהנפח המומלץ. כדאי לגבות לפני מחיקה.' : '')
      }
      refresh()
      if (list.length) b.append(usage)
      if (!list.length) b.append(el('div', { class: 'ol-empty' }, 'אין עדיין גרסאות. Ctrl+Alt+S שומר נקודת שחזור.'))
      const t = el('table', { class: 'tbl' })
      for (const v of [...list].reverse()) {
        t.append(
          el(
            'tr',
            {},
            el('td', {}, new Date(v.time).toLocaleString('he-IL')),
            el('td', {}, v.label || ''),
            el('td', { style: { color: 'var(--muted)' } }, kinds[v.kind] || v.kind),
            el(
              'td',
              { style: { color: 'var(--muted)', direction: 'ltr' } },
              Math.round((v.bytes ?? new Blob([v.json]).size) / 1024) + 'KB'
            ),
            el(
              'td',
              { style: { whiteSpace: 'nowrap' } },
              el('button', { class: 'btn sm', onclick: () => services.ui.compare(v.vid) }, 'הצגת שינויים'),
              el(
                'button',
                {
                  class: 'btn sm',
                  onclick: () => open(v, false)
                },
                'פתיחה בלשונית'
              ),
              el(
                'button',
                {
                  class: 'btn sm',
                  onclick: async () => {
                    if (
                      (await confirmDlg(
                        'שחזור גרסה',
                        'להחליף את התוכן הנוכחי בגרסה זו? המצב הנוכחי יישמר קודם כנקודת שחזור.',
                        'שחזור'
                      )) &&
                      docState.tab === tab
                    ) {
                      await open(v, true)
                    }
                  }
                },
                'שחזור'
              ),
              el(
                'button',
                {
                  class: 'btn sm danger',
                  onclick: async e => {
                    if (await confirmDlg('מחיקת גרסה', 'למחוק גרסה זו לצמיתות?', 'מחיקה', true)) {
                      await store.deleteVersion(v.vid)
                      list = list.filter(item => item !== v)
                      refresh()
                      e.target.closest('tr').remove()
                    }
                  }
                },
                '✕'
              )
            )
          )
        )
      }
      b.append(t, copiesSection(close))
    },
    buttons: [
      {
        label: 'שמירת נקודת שחזור עכשיו',
        cls: 'pri',
        click: async () => {
          await services.file.snapshot()
          return true
        }
      },
      { label: 'סגירה' }
    ]
  })
}

export async function libraryDialog() {
  // החלון נפתח מיד, כי הקריאה של טיוטות רבות נמשכת כמה שניות
  const reading = el('div', { class: 'ol-empty', role: 'status' }, 'קורא את הטיוטות…')
  /** @type {(list: any[]) => void} */
  let show
  const win = dialog({
    title: 'טיוטות – חיבורים שמורים במחשב',
    size: 'mid file-library',
    body: (b, close) => {
      const guided = userPrefs.prefs.uxFiles !== false
      const status = el('div', { role: 'status', 'aria-live': 'polite' })
      let opening = false
      const open = async d => {
        if (!guided) return services.file.openDraft(d.docId)
        if (opening) return
        opening = true
        status.textContent = 'פותח את הטיוטה…'
        try {
          await services.file.openDraft(d.docId)
          if (d.docId && docState.tab?.docId === d.docId) {
            close()
            return
          }
        } catch (e) {
          console.warn('openDraft', e)
        } finally {
          opening = false
        }
        status.textContent = 'הטיוטה לא נפתחה. נסו שוב או הורידו עותק של הטיוטה.'
      }
      // ברשימה אין תוכן, והוא נקרא רק כשמבקשים אותו
      const download = async d => {
        try {
          services.file.downloadDraft(await store.getDraft(d.docId))
        } catch (e) {
          console.warn('downloadDraft', e)
          services.toast('הטיוטה לא נקראה ולכן לא ירדה.')
        }
      }
      b.append(
        el(
          'div',
          { class: 'hint' },
          'הטיוטות נשמרות במחשב זה. לשמירה בקובץ לחצו Ctrl+S בחיבור הפתוח או הורידו עותק מהרשימה.'
        )
      )
      if (guided) b.append(status)
      b.append(reading)
      const row = d =>
        el(
          'tr',
          {},
          el('td', { style: { fontWeight: 600 } }, d.title || '(ללא שם)'),
          el('td', {}, new Date(d.modified).toLocaleString('he-IL')),
          el(
            'td',
            { class: d.dirtyFile ? 'draft-unsaved' : '', style: { color: d.dirtyFile ? '#9a6200' : 'var(--muted)' } },
            d.fileName ? (d.dirtyFile ? 'שינויים שלא נשמרו ל־' : 'שמור ב־') + d.fileName : 'לא נשמר לקובץ'
          ),
          el(
            'td',
            { style: { whiteSpace: 'nowrap' } },
            el(
              'button',
              {
                class: 'btn sm',
                'aria-label': 'פתיחת הטיוטה ' + (d.title || '(ללא שם)'),
                onclick: () => open(d)
              },
              'פתיחה'
            ),
            el('button', { class: 'btn sm', onclick: () => download(d) }, 'הורדה'),
            el(
              'button',
              {
                class: 'btn sm danger',
                onclick: async e => {
                  if (
                    await confirmDlg(
                      'מחיקת טיוטה',
                      'למחוק מהמחשב את הטיוטה ״' +
                        (d.title || 'ללא שם') +
                        '״? קובץ שנשמר בנפרד לא יימחק. אם החיבור פתוח, טיוטה תישמר שוב בשינוי הבא.',
                      'מחיקה',
                      true
                    )
                  ) {
                    await store.deleteDraft(d.docId)
                    e.target.closest('tr').remove()
                  }
                }
              },
              'מחיקה'
            )
          )
        )
      show = list =>
        reading.replaceWith(
          list.length ? el('table', { class: 'tbl' }, ...list.map(row)) : el('div', { class: 'ol-empty' }, 'אין טיוטות')
        )
    },
    buttons: [{ label: 'סגירה' }]
  })
  try {
    const list = await store.allDrafts({
      summary: true,
      progress: (done, all) => (reading.textContent = `קורא את הטיוטות… ${done} מתוך ${all}`)
    })
    show(list.sort((a, b) => (a.modified < b.modified ? 1 : -1)))
  } catch (e) {
    console.warn('libraryDialog', e)
    win.close()
    services.toast('אחסון מקומי אינו זמין')
  }
}
