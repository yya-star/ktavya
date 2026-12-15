// הגדרות › נפוץ: גוף החיבור, עמוד ושוליים, פתיחה ושמירה
// (הוצא מתוך חלון ההגדרות; ctx = { meta, changed, setTab } מהחלון)
import { el } from '../../../util.js'
import { userPrefs } from '../../../ctx/prefs.js'
import { services } from '../../../ctx/services.js'
import { events } from '../../../ctx/events.js'
import { TEMPLATES, pageSizes, BOOK_SPACING, bookSpacingOf } from '../../../doc/model.js'
import { commands } from '../../../commands.js'
import { MARGIN_PRESETS, chk, fontOptsReq, num, row, sel } from '../controls.js'
import { specialIndentCtl } from '../paragraph.js'

export function tCommon(c, redraw, ctx) {
  const { meta, changed } = ctx
  const B = meta.styles.para[meta.settings.defaultStyle] || meta.styles.para.body,
    P = meta.layout.page,
    p = userPrefs.prefs
  c.append(el('div', { class: 'hint' }, 'כל השאר – בנושאים שבצד, ואפשר גם לחפש.'))
  c.append(
    el(
      'div',
      { class: 'frm' },
      el('h4', { class: 'frm-sec' }, 'גוף החיבור'),
      ...row(
        'גופן',
        sel(fontOptsReq, B.font, v => {
          B.font = v
          changed()
        }),
        'doc'
      ),
      ...row(
        'גודל (נק׳)',
        num(
          B.size,
          v => {
            B.size = v || 12
            changed()
          },
          0.5,
          6,
          72
        ),
        'doc'
      ),
      ...row(
        'יישור',
        sel(
          [
            ['justify', 'שני הצדדים'],
            ['right', 'ימין'],
            ['center', 'מרכז'],
            ['left', 'שמאל']
          ],
          B.align || 'justify',
          v => {
            B.align = v
            changed()
          }
        ),
        'doc'
      ),
      ...row(
        'הזחה מיוחדת',
        specialIndentCtl(
          { firstIndent: B.firstIndent, indent2: B.indent2 },
          ch => {
            B.indent2 = !!ch.indent2
            if (ch.firstIndent) B.firstIndent = ch.firstIndent
            else delete B.firstIndent
            if (ch.hang && !B.indent) B.indent = ch.hang
            changed()
          },
          false
        ),
        'doc'
      ),
      ...row(
        'שורה אחרונה',
        chk(
          !!B.lastCenter,
          v => {
            B.lastCenter = v
            changed()
          },
          'במרכז (בכל פסקה בגוף החיבור)'
        ),
        'doc'
      ),
      ...row(
        'ריווח הספר',
        sel(
          Object.entries(BOOK_SPACING)
            .map(([k, v]) => [k, v.name])
            .concat(bookSpacingOf(meta) ? [] : [['', 'מותאם אישית']]),
          bookSpacingOf(meta) || '',
          v => {
            if (v) commands.get('book_spacing_' + v)?.run()
          }
        ),
        'doc'
      ),
      el('h4', { class: 'frm-sec' }, 'עמוד'),
      ...row(
        'טורי מדורי הביאורים',
        chk(
          meta.settings.colsFollowBody !== false,
          v => {
            meta.settings.colsFollowBody = v
            changed()
          },
          'התאמת המדורים שלא הוגדרו ידנית לטורי הגוף'
        ),
        'doc'
      ),
      ...row(
        'גודל עמוד',
        sel(
          Object.keys(pageSizes(P)).map(k => [k, k]),
          P.size,
          v => {
            const [w, h] = pageSizes(P)[v]
            Object.assign(P, { size: v, w, h })
            changed()
          }
        ),
        'doc'
      ),
      ...row(
        'שוליים',
        el(
          'div',
          { style: { display: 'flex', gap: '4px', flexWrap: 'wrap' } },
          ...MARGIN_PRESETS.map(([name, m]) =>
            el(
              'button',
              {
                class: 'btn sm',
                title: `עליון ${m.top} · תחתון ${m.bottom} · פנימי ${m.inner} · חיצוני ${m.outer} מ״מ`,
                onclick: () => {
                  Object.assign(P, m)
                  changed()
                  redraw()
                }
              },
              name
            )
          )
        ),
        'doc'
      ),
      ...row(
        'תבנית העימוד',
        el(
          'div',
          { style: { display: 'flex', gap: '6px', alignItems: 'center' } },
          el('span', {}, TEMPLATES[meta.layout.template]?.name || meta.layout.template || ''),
          el(
            'button',
            {
              class: 'btn sm',
              onclick: () => {
                ctx.setTab('layout')
                redraw()
              }
            },
            'החלפה…'
          )
        ),
        'doc'
      ),
      el('h4', { class: 'frm-sec' }, 'פתיחה ושמירה'),
      ...row(
        'בפתיחת התוכנה',
        sel(
          [
            ['0', 'המשך בחיבורים האחרונים (ברירת מחדל)'],
            ['1', 'חיבור חדש וריק (החיבורים הקודמים נשארים בלשוניות)']
          ],
          p.startNew === true ? '1' : '0',
          v => {
            p.startNew = v === '1'
            userPrefs.savePrefs()
          }
        ),
        'me'
      ),
      ...row(
        'שמירה אוטומטית לקובץ',
        sel(
          [
            ['0', 'כבויה (רק טיוטה במחשב)'],
            ['1', 'כל דקה'],
            ['2', 'כל 2 דקות'],
            ['5', 'כל 5 דקות'],
            ['10', 'כל 10 דקות'],
            ['15', 'כל 15 דקות']
          ],
          String(p.autosaveMin ?? 5),
          v => {
            p.autosaveMin = +v
            userPrefs.savePrefs()
          }
        ),
        'me'
      ),
      ...row(
        'פתיחת מסמכי Word',
        sel(
          [
            ['word', 'כמסמך Word במצב תאימות (ברירת מחדל)'],
            ['convert', 'תצוגה מקדימה והמרה לחיבור כתביא']
          ],
          p.docxOpen === 'convert' ? 'convert' : 'word',
          v => {
            p.docxOpen = v
            userPrefs.savePrefs()
          }
        ),
        'me'
      ),
      ...row(
        'סרגל הביאורים',
        sel(
          [
            ['top', 'למעלה, מתחת לרצועה'],
            ['bottom', 'למטה, מעל שורת המצב'],
            ['side', 'בצד'],
            ['off', 'מוסתר']
          ],
          ['top', 'bottom', 'side', 'off'].includes(p.noteStrip) ? p.noteStrip : 'top',
          v => {
            p.noteStrip = v
            userPrefs.savePrefs()
            events.emit('notestrip')
          }
        ),
        'me'
      ),
      ...row(
        'ערכת צבעים',
        sel(
          [
            ['light', 'בהיר'],
            ['sepia', 'קלף'],
            ['dark', 'כהה']
          ],
          p.theme,
          v => {
            p.theme = v
            userPrefs.savePrefs()
            services.applyTheme()
          }
        ),
        'me'
      ),
      ...row(
        'מראה הממשק',
        sel(
          [
            ['office', 'כמו אופיס'],
            ['classic', 'כתביא הקלאסי']
          ],
          p.look === 'classic' ? 'classic' : 'office',
          v => {
            p.look = v
            userPrefs.savePrefs()
            services.applyTheme()
            events.emit('ribbon')
            events.emit('qa')
          }
        ),
        'me'
      ),
      ...row(
        '"כתיבה על הדף"',
        sel(
          [
            ['off', 'מוסתרת (ברירת מחדל – עדיין בפיתוח)'],
            ['on', 'בבורר התבניות של חלונית העימוד']
          ],
          p.onPageUI ? 'on' : 'off',
          v => {
            p.onPageUI = v === 'on'
            userPrefs.savePrefs()
            services.applyTheme()
            events.emit('onpage-ui')
          }
        ),
        'me'
      ),
      ...row(
        'לשונית "קובץ" (במראה אופיס)',
        sel(
          [
            ['tab', 'כלשונית רגילה'],
            ['window', 'בחלון מלא']
          ],
          p.fileWindow ? 'window' : 'tab',
          v => {
            p.fileWindow = v === 'window'
            userPrefs.savePrefs()
          }
        ),
        'me'
      )
    )
  )
}
