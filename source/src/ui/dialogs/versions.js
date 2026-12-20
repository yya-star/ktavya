// היסטוריית גרסאות וספריית הטיוטות
import { el } from '../../util.js'
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { dialog, confirmDlg } from '../dom.js'
import { store } from '../../io/storage.js'

// ===================== גרסאות =====================
export async function versionsDialog() {
  const tab = docState.tab
  let list = []
  try {
    list = await store.versions(tab.docId)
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
    size: 'mid',
    body: (b, close) => {
      b.append(el('button', { class: 'btn', onclick: () => services.ui.compare() }, 'השוואה לקובץ או לגרסה'))
      b.append(
        el(
          'div',
          { class: 'hint' },
          'הגרסאות נשמרות במחשב זה. שחזור יוצר קודם נקודת שחזור למצב הנוכחי, כך שאפשר תמיד לחזור. ״פתיחה בלשונית״ אינה משנה את המסמך הנוכחי.'
        )
      )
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
            el('td', { style: { color: 'var(--muted)', direction: 'ltr' } }, Math.round(v.size / 1024) + 'KB'),
            el(
              'td',
              { style: { whiteSpace: 'nowrap' } },
              el('button', { class: 'btn sm', onclick: () => services.ui.compare(v.vid) }, 'הצגת שינויים'),
              el(
                'button',
                {
                  class: 'btn sm',
                  onclick: () => {
                    close()
                    services.file.openVersion(v, false)
                  }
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
                      close()
                      services.file.openVersion(v, true).catch(e => services.toast('השחזור נכשל: ' + e.message))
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
      b.append(t)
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
  let list = []
  try {
    list = await store.allDrafts()
  } catch (e) {
    services.toast('אחסון מקומי אינו זמין')
    return
  }
  list.sort((a, b) => (a.modified < b.modified ? 1 : -1))
  dialog({
    title: 'טיוטות – חיבורים שמורים במחשב',
    size: 'mid',
    body: b => {
      b.append(
        el(
          'div',
          { class: 'hint' },
          'כל חיבור נשמר אוטומטית בטיוטות תוך כדי עבודה. לגיבוי אמיתי שמור גם לקובץ (Ctrl+S) או הורד עותק.'
        )
      )
      const t = el('table', { class: 'tbl' })
      for (const d of list) {
        t.append(
          el(
            'tr',
            {},
            el('td', { style: { fontWeight: 600 } }, d.title || '(ללא שם)'),
            el('td', {}, new Date(d.modified).toLocaleString('he-IL')),
            el(
              'td',
              { style: { color: d.dirtyFile ? '#9a6200' : 'var(--muted)' } },
              d.fileName ? (d.dirtyFile ? 'שינויים שלא נשמרו ל־' : 'שמור ב־') + d.fileName : 'לא נשמר לקובץ'
            ),
            el(
              'td',
              { style: { whiteSpace: 'nowrap' } },
              el(
                'button',
                {
                  class: 'btn sm',
                  onclick: () => {
                    services.file.openDraft(d.docId)
                  }
                },
                'פתיחה'
              ),
              el('button', { class: 'btn sm', onclick: () => services.file.downloadDraft(d) }, 'הורדה'),
              el(
                'button',
                {
                  class: 'btn sm danger',
                  onclick: async e => {
                    if (
                      await confirmDlg(
                        'מחיקת טיוטה',
                        'למחוק את הטיוטה ״' + d.title + '״ מהדפדפן? אם החיבור פתוח בלשונית, הוא יישמר שוב בשינוי הבא.',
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
        )
      }
      b.append(t)
      if (!list.length) b.append(el('div', { class: 'ol-empty' }, 'אין טיוטות'))
    },
    buttons: [{ label: 'סגירה' }]
  })
}
