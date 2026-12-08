// דיאלוגים: הגדרות, פסקה, גופן, גרסאות, טיוטות, ספירה, עזרה
import { el, clone, MARK_FORMATS, HEADING_FORMATS, newId } from '../util.js'
import { app } from '../ctx.js'
import { dialog, confirmDlg, promptDlg, menu } from './dom.js'
import { fontSelect, canQueryLocal, queryLocal, systemFonts } from '../doc/fonts.js'
import { RULE_STYLES, ruleStyle, setRuleStyle, SIDE_PLACES, sideConf, setSideConf } from '../doc/notelook.js'
import { sideHeadsDialog } from './notes/sideheads.js'
import { makeSortable, moveItem } from './sortable.js'
import { qaList, QA_DEFAULT } from './shell/titlebar.js'
import { FONTS, ROLES, HEADING_DECOS, TEMPLATES, PAGE_SIZES, pageSizes, templateLayout, ensureSystemsAssigned, BOOK_SPACING, bookSpacingOf } from '../doc/model.js'
import { commands, shortcutMap, setParaAttrs, effective, eachTextblock, setMarkAttr, WORD_SPACING, wordToLh, lhToWord } from '../commands.js'
import { keyName, NOTE_EDIT_MODES } from '../editor/notes.js'
import { RIBBON } from './shell/ribbon.js'
import { schema } from '../doc/schema.js'
import { store } from '../io/storage.js'
import { MARK_POSITIONS, MARK_GAPS } from '../doc/docstyles.js'
import { BIDI_MODES } from '../editor/bidi.js'

const sel = (opts, val, on) => {
  if (opts === 'font-opt' || opts === 'font-req') return fontSelect({ empty: opts === 'font-opt' ? '(ברירת מחדל)' : null, current: val == null ? '' : String(val) }, on)
  const s = el('select', {})
  for (const [k, n] of opts) s.append(el('option', { value: k }, n))
  s.value = val == null ? '' : String(val)
  s.addEventListener('change', () => on(s.value))
  return s
}
const num = (val, on, step = 0.5, min = 0, max = 999) => {
  const i = el('input', { type: 'number', value: val ?? '', step, min, max })
  i.addEventListener('change', () => on(i.value === '' ? null : +i.value))
  return i
}
const txt = (val, on, attrs = {}) => { const i = el('input', { type: 'text', value: val || '', ...attrs }); i.addEventListener('change', () => on(i.value)); return i }
const chk = (val, on, label) => el('label', { style: { display: 'inline-flex', gap: '5px', alignItems: 'center' } }, el('input', { type: 'checkbox', checked: val ? true : null, onchange: e => on(e.target.checked) }), label || '')
const scope = k => el('span', { class: 'scope ' + (k === 'doc' ? 'doc' : 'me') }, k === 'doc' ? 'נשמר בחיבור' : 'העדפה אישית')
const row = (label, ctrl, sc) => [el('label', { class: 'l' }, label, sc ? scope(sc) : null), ctrl]
const MARGIN_PRESETS = [['צרים', { top: 12, bottom: 12, inner: 14, outer: 12 }], ['רגילים', { top: 20, bottom: 20, inner: 22, outer: 18 }], ['רחבים', { top: 25, bottom: 28, inner: 28, outer: 25 }], ['ספר קודש', { top: 18, bottom: 26, inner: 20, outer: 30 }], ['כמו Word', { top: 25.4, bottom: 25.4, inner: 25.4, outer: 25.4 }]]
// 2.12: רשימות הגופנים בקבוצות (מוטמעים / עבריים / כל השפות) – src/fonts.js
const fontOpts = 'font-opt', fontOptsReq = 'font-req'

// ===================== הגדרות =====================
export function settingsDialog(startTab = 'common') {
  const meta = app.meta
  const backup = clone({ systems: meta.systems, styles: meta.styles, layout: meta.layout, settings: meta.settings, profiles: meta.profiles, profile: meta.profile })
  const prefsBackup = clone(app.prefs)
  let tab = startTab
  const changed = () => app.metaChanged()
  const tabs = [['common', 'נפוץ'], ['write', 'כתיבה'], ['systems', 'מערכות הערות'], ['styles', 'סגנונות וטיפוגרפיה'], ['layout', 'עימוד ומדורים'], ['keys', 'קיצורי מקלדת'], ['ui', 'ממשק וסרגל']]
  const d = dialog({
    title: 'הגדרות',
    body: (b) => {
      const head = el('div', { class: 'tabs2' })
      const content = el('div', {})
      // חיפוש בכל ההגדרות ובפקודות (מ־1.9)
      let query = ''
      const search = el('input', { type: 'search', class: 'set-search', placeholder: '🔎 חיפוש הגדרה או פקודה (למשל: שוליים, ציון, כיוון)…' })
      search.addEventListener('input', () => { query = search.value.trim(); draw() })
      b.append(search, head, content)
      const builders = { common: tCommon, write: tWrite, systems: tSystems, styles: tStyles, layout: tLayout, keys: tKeys, ui: tUI }
      function draw() {
        head.innerHTML = ''
        for (const [k, n] of tabs) head.append(el('button', { class: 'tab2' + (tab === k && !query ? ' active' : ''), onclick: () => { tab = k; query = ''; search.value = ''; draw() } }, n))
        content.innerHTML = ''
        if (query) return drawSearch()
        builders[tab](content, draw)
      }
      function drawSearch() {
        const q = query
        let found = 0
        for (const [k, n] of tabs) {
          const sec = el('div', { class: 'set-sec' })
          builders[k](sec, draw)
          let any = false
          for (const h of sec.querySelectorAll('.frm-sec')) h.hidden = true
          for (const f of sec.querySelectorAll('.frm')) {
            for (const l of f.querySelectorAll(':scope > label.l')) {
              const hit = l.textContent.includes(q) || (l.nextElementSibling?.textContent || '').includes(q)
              l.hidden = !hit; if (l.nextElementSibling) l.nextElementSibling.hidden = !hit
              if (hit) { any = true; found++ }
            }
          }
          for (const ch of [...sec.children]) {
            if (ch.classList.contains('frm')) ch.hidden = !ch.querySelector(':scope > label.l:not([hidden])')
            else if (!ch.classList.contains('hint') && ch.textContent.includes(q)) { any = true; found++ }
            else ch.hidden = true
          }
          if (!any && n.includes(q)) { for (const ch of sec.children) ch.hidden = false; any = true; found++ }
          if (any) content.append(el('h3', { class: 'set-h' }, n, el('button', { class: 'btn sm', onclick: () => { tab = k; query = ''; search.value = ''; draw() } }, 'פתיחת הלשונית')), sec)
        }
        const cmds = [...commands.values()].filter(c => c.name && c.name.includes(q)).slice(0, 12)
        if (cmds.length) content.append(el('h3', { class: 'set-h' }, 'פקודות'), el('div', { class: 'set-cmds' }, ...cmds.map(c => el('button', { class: 'btn sm', onclick: () => { d.close?.(); setTimeout(() => c.run(), 0) } }, c.name))))
        if (!found && !cmds.length) content.append(el('div', { class: 'hint' }, 'לא נמצאה הגדרה או פקודה בשם הזה.'))
      }
      draw()
      setTimeout(() => search.focus(), 0)
    },
    buttons: [
      { label: 'סגירה', cls: 'pri' },
      { label: 'ביטול כל השינויים מאז הפתיחה', click: () => { Object.assign(meta, clone(backup)); app.prefs = Object.assign(app.prefs, prefsBackup); app.savePrefs(); changed(); app.emit('ribbon') } },
    ],
  })

  // 2.14: הדברים הנפוצים במקום אחד – גופן וריווח הגוף, הזחה, עמוד ושוליים, פתיחה ושמירה
  function tCommon(c, redraw) {
    const B = meta.styles.para[meta.settings.defaultStyle] || meta.styles.para.body, P = meta.layout.page, p = app.prefs
    c.append(el('div', { class: 'hint' }, 'ההגדרות שמשנים הכי הרבה. כל השאר בלשוניות שלמעלה, ואפשר גם לחפש.'))
    c.append(el('div', { class: 'frm' },
      el('h4', { class: 'frm-sec' }, 'גוף החיבור'),
      ...row('גופן', sel(fontOptsReq, B.font, v => { B.font = v; changed() }), 'doc'),
      ...row('גודל (נק׳)', num(B.size, v => { B.size = v || 12; changed() }, 0.5, 6, 72), 'doc'),
      ...row('יישור', sel([['justify', 'שני הצדדים'], ['right', 'ימין'], ['center', 'מרכז'], ['left', 'שמאל']], B.align || 'justify', v => { B.align = v; changed() }), 'doc'),
      ...row('הזחה מיוחדת', specialIndentCtl({ firstIndent: B.firstIndent, indent2: B.indent2 }, ch => { B.indent2 = !!ch.indent2; if (ch.firstIndent) B.firstIndent = ch.firstIndent; else delete B.firstIndent; if (ch.hang && !B.indent) B.indent = ch.hang; changed() }, false), 'doc'),
      ...row('ריווח הספר', sel(Object.entries(BOOK_SPACING).map(([k, v]) => [k, v.name]).concat(bookSpacingOf(meta) ? [] : [['', 'מותאם אישית']]), bookSpacingOf(meta) || '', v => { if (v) commands.get('book_spacing_' + v)?.run() }), 'doc'),
      el('h4', { class: 'frm-sec' }, 'עמוד'),
      ...row('גודל עמוד', sel(Object.keys(pageSizes(P)).map(k => [k, k]), P.size, v => { const [w, h] = pageSizes(P)[v]; Object.assign(P, { size: v, w, h }); changed() }), 'doc'),
      ...row('שוליים', el('div', { style: { display: 'flex', gap: '4px', flexWrap: 'wrap' } }, ...MARGIN_PRESETS.map(([name, m]) => el('button', { class: 'btn sm', title: `עליון ${m.top} · תחתון ${m.bottom} · פנימי ${m.inner} · חיצוני ${m.outer} מ״מ`, onclick: () => { Object.assign(P, m); changed(); redraw() } }, name))), 'doc'),
      ...row('תבנית העימוד', el('div', { style: { display: 'flex', gap: '6px', alignItems: 'center' } }, el('span', {}, TEMPLATES[meta.layout.template]?.name || meta.layout.template || ''), el('button', { class: 'btn sm', onclick: () => { tab = 'layout'; redraw() } }, 'החלפה…')), 'doc'),
      el('h4', { class: 'frm-sec' }, 'פתיחה ושמירה'),
      ...row('בפתיחת התוכנה', sel([['0', 'המשך בחיבורים האחרונים (ברירת מחדל)'], ['1', 'חיבור חדש וריק (החיבורים הקודמים נשארים בלשוניות)']], p.startNew === true ? '1' : '0', v => { p.startNew = v === '1'; app.savePrefs() }), 'me'),
      ...row('שמירה אוטומטית לקובץ', sel([['0', 'כבויה (רק טיוטה בדפדפן)'], ['1', 'כל דקה'], ['2', 'כל 2 דקות'], ['5', 'כל 5 דקות'], ['10', 'כל 10 דקות'], ['15', 'כל 15 דקות']], String(p.autosaveMin ?? 5), v => { p.autosaveMin = +v; app.savePrefs() }), 'me'),
      ...row('פתיחת מסמכי Word', sel([['word', 'כמסמך Word במצב תאימות (ברירת מחדל)'], ['convert', 'תצוגה מקדימה והמרה לחיבור כתביא']], p.docxOpen === 'convert' ? 'convert' : 'word', v => { p.docxOpen = v; app.savePrefs() }), 'me'),
      ...row('סרגל הביאורים', sel([['top', 'למעלה, מתחת לרצועה'], ['bottom', 'למטה, מעל שורת המצב'], ['side', 'בצד'], ['off', 'מוסתר']], ['top', 'bottom', 'side', 'off'].includes(p.noteStrip) ? p.noteStrip : 'top', v => { p.noteStrip = v; app.savePrefs(); app.emit('notestrip') }), 'me'),
      ...row('ערכת צבעים', sel([['light', 'בהיר'], ['sepia', 'קלף'], ['dark', 'כהה']], p.theme, v => { p.theme = v; app.savePrefs(); app.applyTheme() }), 'me'),
    ))
  }

  function tWrite(c) {
    const S = meta.settings
    c.append(el('div', { class: 'hint' }, 'הגדרות הכתיבה נשמרות בחיבור עצמו, כך שהן נשמרות גם כשפותחים אותו במחשב אחר.'))
    c.append(el('div', { class: 'frm' },
      el('h4', { class: 'frm-sec' }, 'הקלדה'),
      ...row('גרשיים בזמן ההקלדה', chk(S.gershayim !== false, v => { S.gershayim = v; changed() }, 'ר"ת ← ר״ת, ר\' ← ר׳ (רק בין אותיות עבריות; מירכאות רגילות לא משתנות)'), 'doc'),
      ...row('בדיקת איות', chk(!!app.prefs.spellcheck, v => { app.prefs.spellcheck = v; app.savePrefs(); app.view.dispatch(app.view.state.tr) }, 'סימון שגיאות כתיב של הדפדפן (לפי מילון השפה במחשב)')),
      el('h4', { class: 'frm-sec' }, 'כיווניות'),
      ...row('אנגלית ומספרים (כיווניות)', sel(BIDI_MODES, S.bidi || 'smart', v => { S.bidi = v; changed() }), 'doc'),
      ...row('כיוון פסקה מהמקלדת', chk(S.dirKeys !== false, v => { S.dirKeys = v; changed() }, 'Ctrl+Shift ימני = מימין לשמאל, Ctrl+Shift שמאלי = משמאל לימין (כמו ב־Word)'), 'doc'),
      el('h4', { class: 'frm-sec' }, 'ביאורים בזמן הכתיבה'),
      ...row('תווי פתיחה וסגירה של ביאור', chk(S.triggers, v => { S.triggers = v; changed() }, 'פעיל (למשל { פותח ביאור ו-} סוגר; התווים מוגדרים לכל מערכת)'), 'doc'),
      ...row('ציון קיים באותה מילה',chk(S.reopenMarker!==false,v=>{S.reopenMarker=v;changed()},'פתיחה חוזרת באותו קיצור')),
      ...row('ביאור חדש וריק', chk(S.keepEmptyNotes, v => {
        S.keepEmptyNotes = v
        changed()
      }, 'לשמור את הציון להשלמה מאוחרת'), 'doc'),
      ...row('ביאור מתחת לשורה', chk(S.keepNotesOpen !== false, v => { S.keepNotesOpen = v; changed() }, 'נשאר פתוח כשחוזרים לכתוב בגוף (נסגר ב־Esc, באותו קיצור או ב־✕)'), 'doc'),
      ...row('צורת העריכה של הביאורים', sel(NOTE_EDIT_MODES, S.noteEdit || 'line', v => { S.noteEdit = v; changed() }), 'doc'),
      ...row('', el('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' } },
        el('span', { class: 'hint' }, 'כל המערכות נכתבות באותה צורה, חוץ ממערכת שנבחרה לה צורה משלה (במערכות הביאור › עריכה). המיקום בעמוד המודפס לא משתנה.'),
        el('button', { class: 'btn sm', onclick: () => { meta.systems.forEach(x => { if (!['foot', 'side'].includes(x.role)) x.edit = 'default' }); changed(); app.toast('כל הביאורים (חוץ מהערות שוליים וכותרות צד) נכתבים עכשיו בצורה האחידה') } }, 'איחוד כל המערכות לצורה האחידה')), 'doc'),
      ...row('Backspace אחרי ציון', sel([['char', 'מוחק את התו שלפני הציון (ברירת מחדל)'], ['note', 'מוחק את הציון והביאור (ניתן לביטול)']], S.backspaceMarker, v => { S.backspaceMarker = v; changed() }), 'doc'),
      el('h4', { class: 'frm-sec' }, 'מחיקה ושורות'),
      ...row('מחיקת אות מנוקדת', sel([['1', 'Backspace מוחק אות עם כל ניקודה'], ['0', 'Backspace מוחק סימן ניקוד אחד בכל פעם']], S.graphemeDelete ? '1' : '0', v => { S.graphemeDelete = v === '1'; changed() }), 'doc'),
      ...row('Shift+Enter', sel([['break', 'שורה חדשה בתוך הפסקה'], ['paragraph', 'פסקה חדשה (כמו Enter)']], S.shiftEnter, v => { S.shiftEnter = v; changed() }), 'doc'),
      el('h4', { class: 'frm-sec' }, 'העתקה והדבקה'),
      ...row('קיצור של סדרה אחרת בתוך ביאור', chk(S.returnOnOtherSeries !== false, v => { S.returnOnOtherSeries = v; changed() }, 'חזרה למקום הכתיבה'), 'doc'),
      ...row('העתקה והדבקה', chk(S.copyNotes, v => { S.copyNotes = v; changed() }, 'לכלול את תוכן הביאורים בהעתקה'), 'doc'),
      ...row('הדבקה מבחוץ', sel([['match', 'התאמה לסגנון היעד (ללא גופנים וצבעים)'], ['keep', 'שמירת העיצוב המקורי']], S.pasteMode, v => { S.pasteMode = v; changed() }), 'doc'),
      el('h4', { class: 'frm-sec' }, 'פסקאות'),
      ...row('סגנון ברירת מחדל לפסקה', sel(Object.entries(meta.styles.para).filter(([k]) => k !== 'note').map(([k, s]) => [k, s.name]), S.defaultStyle, v => { S.defaultStyle = v; changed() }), 'doc'),
    ))
  }

  function tSystems(c, redraw) {
    c.append(el('div', { class: 'hint' }, 'כל מערכת ממוספרת בנפרד, ומשויכת למדור בעימוד. אותו קיצור פותח וסוגר את הביאור. עריכה: ״כמו כולם״ משתמש בצורה האחידה שבהגדרות › כתיבה; אפשר לבחור למערכת צורה משלה.'))
    const t = el('table', { class: 'tbl' })
    t.append(el('tr', {}, ...['שם', 'תפקיד', 'קיצור', 'ציון בגוף', 'סימון בהערה', 'קידומת/סיומת', 'מוגבה', 'גודל', 'איפוס', 'עריכה', 'צבע', 'פתיחה/סגירה', ''].map(h => el('th', {}, h))))
    meta.systems.forEach((s, i) => {
      const fmtOpts = Object.entries(MARK_FORMATS).map(([k, f]) => [k, f.name])
      const keyIn = el('input', { type: 'text', class: 'keyin', value: keyName(s.key), readonly: true, title: 'לחץ והקש צירוף מקשים; Delete לביטול' })
      recordKey(keyIn, k => { s.key = k; keyIn.value = keyName(k); changed() })
      t.append(el('tr', {},
        el('td', {}, txt(s.name, v => { s.name = v; changed() })),
        el('td', {}, sel(Object.entries(ROLES), s.role, v => { s.role = v; changed() })),
        el('td', { style: { width: '90px' } }, keyIn),
        el('td', {}, sel(fmtOpts, s.markFmt, v => { s.markFmt = v; changed() })),
        el('td', {}, sel(fmtOpts, s.labelFmt || s.markFmt, v => { s.labelFmt = v; changed() })),
        el('td', { style: { display: 'flex', gap: '2px' } }, txt(s.prefix, v => { s.prefix = v; changed() }, { style: 'width:34px' }), txt(s.suffix, v => { s.suffix = v; changed() }, { style: 'width:34px' })),
        el('td', {}, el('input', { type: 'checkbox', checked: s.raise || null, onchange: e => { s.raise = e.target.checked; s.markPos = s.raise ? 'super' : 'base'; changed(); redraw() } })),
        el('td', {}, num(s.markSize, v => { s.markSize = v || 0.75; changed() }, 0.05, 0.4, 1.5)),
        el('td', {}, sel([['none', 'רציף'], ['h1', 'בכל כותרת 1'], ['h2', 'בכל כותרת 2'], ['h3', 'בכל כותרת 3']], s.reset, v => { s.reset = v; changed() })),
        el('td', {}, sel([['default', 'כמו כולם (אחיד)'], ['line','מתחת לשורה'],['paragraph','מתחת לפסקה'],['popup', 'חלון צף'], ['inline', 'מסגרת בתוך הטקסט'], ['panel', 'חלונית תחתונה']], s.edit || 'default', v => { s.edit = v; changed() })),
        el('td', {}, el('input', { type: 'color', value: s.color, onchange: e => { s.color = e.target.value; changed() } })),
        el('td', { style: { display: 'flex', gap: '2px' } }, txt(s.open, v => { s.open = v.slice(0, 2); changed() }, { style: 'width:30px;text-align:center', title: 'תו פתיחה' }), txt(s.close, v => { s.close = v.slice(0, 2); changed() }, { style: 'width:30px;text-align:center', title: 'תו סגירה' })),
        el('td', { style: { whiteSpace: 'nowrap' } },
          el('button', { class: 'btn sm', title: 'הזזה למעלה', onclick: () => { if (i > 0) { meta.systems.splice(i - 1, 0, meta.systems.splice(i, 1)[0]); changed(); redraw() } } }, '▲'),
          el('button', { class: 'btn sm danger', title: 'מחיקת המערכת (רק אם אין בה הערות)', onclick: async () => {
            let used = 0
            app.view.state.doc.descendants(n => { if (n.type.name === 'note' && n.attrs.sys === s.id) used++; return true })
            if ((app.tab._keys.orphanKey.getState(app.view.state)?.bin||[]).some(b=>JSON.stringify(b.json).includes(JSON.stringify(s.id))))used++;
            if (used) { app.toast(`במערכת זו ${used} הערות – אי אפשר למחוק. אפשר לשנות לה שם או להסתיר את המדור.`); return }
            meta.systems.splice(i, 1)
            for (const sec of meta.layout.sections) sec.systems = sec.systems.filter(x => x !== s.id)
            changed(); redraw()
          } }, '✕')),
      ))
    })
    c.append(t)
    const extra=el('div',{class:'system-detail-grid'})
    for(const s of meta.systems)extra.append(el('div',{class:'system-detail'},el('b',{},s.name),
      el('label',{},'מפריד המערכת ',sel([['','לפי ברירת המחדל'], ...RULE_STYLES], s.separator || '', v => { setRuleStyle(meta, v, s.id); changed() })),
      ...[['ruleWidth','רוחב המפריד באחוזים',5,100,1],['ruleThickness','עובי הקו בנקודות',0.25,6,0.25],['ruleSpace','רווח אחרי המפריד בנקודות',0,36,0.5]].map(([key,label,min,max,step]) =>
        el('label',{},label,num(s[key],v=>{ if(v==null) delete s[key]; else if(v>=min && v<=max) s[key]=v; changed() },step,min,max))),
      el('label',{},'צבע המפריד',el('input',{type:'color',value:s.ruleColor || '#9b8f7c',onchange:e=>{s.ruleColor=e.target.value;changed()}})),
      el('button',{class:'btn sm',onclick:()=>{for(const k of ['ruleWidth','ruleThickness','ruleSpace','ruleColor']) delete s[k];changed();redraw()}},'איפוס מידות וצבע'),
      sel([['after','ציון אחרי המילה'],['before','ציון לפני המילה']],s.markSide||'after',v=>{s.markSide=v;changed()}),
      chk(s.smartIndent,v=>{s.smartIndent=v;changed()},'הזחת שורה שנייה'),
      chk(s.lastCenter,v=>{s.lastCenter=v;changed()},'מרכוז אחרונה'),
      el('label',{class:'sd-l'},'מיקום הציון'),
      sel(MARK_POSITIONS,s.markPos||(s.raise?'super':'base'),v=>{s.markPos=v;s.raise=v==='super'||v==='half';changed();redraw()}),
      sel(MARK_GAPS,s.markGap||'thin',v=>{s.markGap=v;changed()}),
      chk(s.markBold!==false,v=>{s.markBold=v;changed()},'ציון מודגש'),
      sel([['text','צבע הציון בעמוד: כמו הטקסט'],['system','צבע הציון בעמוד: צבע המערכת']],s.markColor||'text',v=>{s.markColor=v;changed()}),
      el('label',{class:'sd-l'},'גופן הציון'),
      sel(fontOpts,s.markFont,v=>{s.markFont=v;changed()})))
    c.append(extra)
    c.append(el('div', { style: { marginTop: '8px', display: 'flex', gap: '6px' } },
      el('button', { class: 'btn', onclick: () => {
        const id = 's' + Math.random().toString(36).slice(2, 6)
        const n = meta.systems.length + 1
        meta.systems.push({ ...clone(meta.systems[0] || {}), id, name: 'מערכת ' + n, role: 'other', key: n <= 9 ? 'Mod-' + n : '', markFmt: 'num', labelFmt: 'num', color: '#555555', open: '', close: '', edit: 'popup' })
        ensureSystemsAssigned(meta); changed(); redraw()
      } }, '+ מערכת חדשה')))
  }

  function tStyles(c, redraw) {
    const P = meta.styles.para
    c.append(el('h4', { style: { margin: '4px 0' } }, 'סגנונות פסקה ', scope('doc')))
    const t = el('table', { class: 'tbl' })
    t.append(el('tr', {}, ...['שם', 'גופן', 'גודל', 'ריווח', 'יישור', 'שורה אחרונה במרכז', 'הזחה מיוחדת', 'מילים מודגשות', 'רווח אחרי', 'הבא'].map(h => el('th', {}, h))))
    for (const [id, s] of Object.entries(P)) {
      t.append(el('tr', {},
        el('td', {}, txt(s.name, v => { s.name = v; changed() })),
        el('td', {}, sel(fontOptsReq, s.font, v => { s.font = v; changed() })),
        el('td', {}, num(s.size, v => { s.size = v || 12; changed() })),
        el('td', {}, num(s.lh, v => { s.lh = v || 1.5; changed() }, 0.05, 1, 3)),
        el('td', {}, sel([['justify', 'שני הצדדים'], ['right', 'ימין'], ['center', 'מרכז'], ['left', 'שמאל']], s.align, v => { s.align = v; changed() })),
        el('td', {}, el('input', { type: 'checkbox', checked: s.lastCenter || null, onchange: e => { s.lastCenter = e.target.checked; changed() } })),
        el('td', {}, specialIndentCtl({ firstIndent: s.firstIndent, indent2: s.indent2 }, ch => { s.indent2 = !!ch.indent2; if (ch.firstIndent) s.firstIndent = ch.firstIndent; else delete s.firstIndent; if (ch.hang && !s.indent) s.indent = ch.hang; changed() }, false)),
        el('td', {}, num(s.lead, v => { s.lead = v || 0; changed() }, 1, 0, 12)),
        el('td', {}, num(s.spaceAfter, v => { s.spaceAfter = v || 0; changed() })),
        el('td', {}, sel(Object.entries(P).map(([k, x]) => [k, x.name]), s.next || id, v => { s.next = v; changed() })),
      ))
    }
    c.append(t)
    c.append(el('div', { style: { margin: '6px 0 12px' } }, el('button', { class: 'btn sm', onclick: async () => {
      const name = await promptDlg('סגנון פסקה חדש', 'שם הסגנון:', 'סגנון חדש'); if (!name) return
      P['u' + Math.random().toString(36).slice(2, 6)] = { ...clone(P.body), name }; changed(); redraw()
    } }, '+ סגנון פסקה חדש')))
    c.append(el('h4', { style: { margin: '4px 0' } }, 'כותרות ', scope('doc')))
    const h = el('table', { class: 'tbl' })
    h.append(el('tr', {}, ...['רמה', 'גופן', 'גודל', 'עיצוב', 'מספור', 'יישור'].map(x => el('th', {}, x))))
    for (const lv of [1, 2, 3, 4]) {
      const s = meta.styles.heading[lv]
      h.append(el('tr', {},
        el('td', {}, 'כותרת ' + lv),
        el('td', {}, sel(fontOptsReq, s.font, v => { s.font = v; changed() })),
        el('td', {}, num(s.size, v => { s.size = v || 14; changed() })),
        el('td', {}, sel(Object.entries(HEADING_DECOS), s.deco, v => { s.deco = v; changed() })),
        el('td', {}, sel(Object.entries(HEADING_FORMATS).filter(([k]) => k !== 'hier').map(([k, f]) => [k, f.name]), s.num, v => { s.num = v; changed() })),
        el('td', {}, sel([['center', 'מרכז'], ['right', 'ימין'], ['justify', 'שני הצדדים']], s.align, v => { s.align = v; changed() })),
      ))
    }
    c.append(h)
    c.append(el('div', { style: { margin: '6px 0 12px' } }, chk(meta.styles.headingNumbering.hier, v => { meta.styles.headingNumbering.hier = v; changed() }, 'מספור היררכי לכל הכותרות (1, 1.1, 1.1.1)')))
    c.append(el('h4', { style: { margin: '4px 0' } }, 'סגנונות תווים ', scope('doc')))
    const ct = el('table', { class: 'tbl' })
    ct.append(el('tr', {}, ...['סגנון', 'מודגש', 'גופן', 'קנה מידה'].map(x => el('th', {}, x))))
    for (const [k, s] of Object.entries(meta.styles.chars)) {
      ct.append(el('tr', {},
        el('td', {}, s.name),
        el('td', {}, el('input', { type: 'checkbox', checked: s.bold || null, onchange: e => { s.bold = e.target.checked; changed() } })),
        el('td', {}, sel(fontOpts, s.font, v => { s.font = v; changed() })),
        el('td', {}, num(s.scale, v => { s.scale = v || 1; changed() }, 0.05, 0.5, 2)),
      ))
    }
    c.append(ct)
  }

  function tLayout(c, redraw) {
    const L = meta.layout, P = L.page
    c.append(el('div', { class: 'hint' }, 'כל הגדרות העימוד נשמרות בחיבור. החלפת תבנית שומרת את ההגדרות של התבנית הקודמת, כך שאפשר לחזור אליה.'))
    const cards = el('div', { class: 'tplcards' })
    for (const [k, t] of Object.entries(TEMPLATES)) {
      cards.append(el('div', { class: 'tplcard' + (L.template === k ? ' on' : ''), onclick: () => { app.ui.setTemplate(k); redraw() } },
        el('div', { class: 'tp-ic' }, { regular: '▭', mb: '▤', sa: '▥', gemara: '▦' }[k]), el('div', {}, t.name), el('div', { class: 'tp-d' }, t.desc)))
    }
    c.append(cards)
    c.append(el('div', { class: 'frm' },
      ...row('שיטת עימוד',sel([['adaptive','רוחב משתנה לפי הטקסט'],['classic','מדורים קלאסיים ברוחב קבוע']],L.body.engine||'adaptive',v=>{L.body.engine=v;changed()})),
      ...row('משנה ברורה',chk(L.body.expand!==false,v=>{L.body.expand=v;changed()},'הרחבת הפירוש מתחת למדור הקצר')),
      ...row('חלקו של הטור הימני',num(L.body.pairRatio||.5,v=>{L.body.pairRatio=Math.max(.2,Math.min(.8,v||.5));changed()},.05,.2,.8)),
      ...row('שורות פתיחה בדף גמרא',num(L.body.crownLines??4,v=>{L.body.crownLines=Math.max(0,Math.min(10,Math.round(v||0)));changed()},1,0,10)),
      ...row('ביאורים תחתונים בגמרא, שו״ע, מקביל וטורים',sel([['page','בתחתית העמוד (מ־2.0)'],['group','אחרי כל פסקה (כמו עד 1.9)']],L.body.notesPlace||'page',v=>{L.body.notesPlace=v;changed()})),
      ...row('טורים בעימוד רגיל',sel([['1','טור אחד'],['2','שני טורים'],['3','שלושה טורים']],L.body.columns||1,v=>{L.body.columns=+v;changed()})),
      ...row('גודל עמוד', sel(Object.keys(pageSizes(P)).map(k => [k, k]), P.size, v => { const [w, h] = pageSizes(P)[v]; Object.assign(P, { size: v, w, h }); changed() }), 'doc'),
      ...row('שוליים (מ״מ): עליון / תחתון', el('div', { style: { display: 'flex', gap: '4px' } }, num(P.top, v => { P.top = v || 0; changed() }), num(P.bottom, v => { P.bottom = v || 0; changed() }))),
      ...row('שוליים: פנימי (שדרה) / חיצוני', el('div', { style: { display: 'flex', gap: '4px' } }, num(P.inner, v => { P.inner = v || 0; changed() }), num(P.outer, v => { P.outer = v || 0; changed() }))),
      ...row('עמודים זוגיים ואי-זוגיים', chk(P.mirror, v => { P.mirror = v; changed() }, 'שוליים מראה (פנימי/חיצוני מתחלפים)')),
      ...row('שוליים מוכנים', el('div', { style: { display: 'flex', gap: '4px', flexWrap: 'wrap' } }, ...MARGIN_PRESETS.map(([name, m]) => el('button', { class: 'btn sm', title: `עליון ${m.top} · תחתון ${m.bottom} · פנימי ${m.inner} · חיצוני ${m.outer} מ״מ`, onclick: () => { Object.assign(P, m); changed(); redraw() } }, name)))),
      ...row('תוספת לכריכה (מ״מ)', num(P.gutter || 0, v => { P.gutter = Math.max(0, v || 0); changed() }, 1, 0, 40)),
      ...row('מרחק כותרת רצה / מספר עמוד (מ״מ)', el('div', { style: { display: 'flex', gap: '4px' } }, num(P.headerGap ?? 9, v => { P.headerGap = Math.max(2, v ?? 9); changed() }, .5, 2, 40), num(P.footerGap ?? 3.5, v => { P.footerGap = Math.max(1, v ?? 3.5); changed() }, .5, 1, 40))),
      ...row('מספור עמודים', el('div', { style: { display: 'flex', gap: '4px' } },
        sel([['bottom-center', 'למטה במרכז'], ['bottom-outer', 'למטה בצד החיצוני'], ['bottom-inner', 'למטה בצד הפנימי'], ['top-center', 'למעלה במרכז'], ['top-outer', 'למעלה בכותרת'], ['', 'ללא']], P.pageNum, v => { P.pageNum = v; changed() }),
        sel([['heb', 'אותיות'], ['num', 'ספרות']], P.pageNumFmt, v => { P.pageNumFmt = v; changed() }),
        el('span', { class: 'hint', style: { margin: '0 4px' } }, 'מתחיל מ:'), num(P.firstPage || 1, v => { P.firstPage = v || 1; changed() }, 1, 1))),
      ...row('כותרת רצה', el('div', { style: { display: 'flex', gap: '4px' } },
        sel([['1', 'מוצגת'], ['0', 'מוסתרת']], P.header ? '1' : '0', v => { P.header = v === '1'; changed() }),
        sel([['auto', 'הפרק הנוכחי'], ['book', 'שם הספר בעמוד ימני, הפרק בשמאלי'], ['title', 'שם החיבור']], ['title', 'book'].includes(P.headerText) ? P.headerText : 'auto', v => { P.headerText = v; changed() }),
        chk(P.headerRule, v => { P.headerRule = v; changed() }, 'קו מתחת'))),
      ...row('רוחב פירושי צד (חלק מהטור)', num(L.body.sideWidth, v => { L.body.sideWidth = v || 0.26; changed() }, 0.01, 0.1, 0.45)),
      ...row('פתיחת פרק', el('div', { style: { display: 'flex', gap: '4px', flexWrap: 'wrap' } },
        sel([['none', 'כרגיל, בהמשך העמוד'], ['page', 'בעמוד חדש'], ['odd', 'בעמוד אי־זוגי (כמו פתיחת ספר, עם עמוד ריק אם צריך)'], ['even', 'בעמוד זוגי']], L.chapterStart?.mode || 'none', v => { L.chapterStart = { ...(L.chapterStart || {}), mode: v, level: L.chapterStart?.level || 1 }; changed() }),
        sel([['1', 'כותרת 1'], ['2', 'כותרות 1–2'], ['3', 'כותרות 1–3']], String(L.chapterStart?.level || 1), v => { L.chapterStart = { mode: L.chapterStart?.mode || 'none', level: +v }; changed() }))),
      ...row('שורות יתומות / אלמנות (מינימום)', el('div', { style: { display: 'flex', gap: '4px' } }, num(L.orphans, v => { L.orphans = v || 1; changed() }, 1, 1, 5), num(L.widows, v => { L.widows = v || 1; changed() }, 1, 1, 5))),
      ...row('רווח בין הגוף להערות (מ״מ)', num(L.notesGap, v => { L.notesGap = v || 0; changed() })),
      ...row('מילוי עמודים', chk(L.fillPage !== false, v => { L.fillPage = v; changed() }, 'בלי רווח ריק בין הגוף לביאורים (ביאור אחרון רשאי להתחיל בעמוד הבא)')),
      ...row('אורך קו ההפרדה (חלק מהרוחב)', num(L.ruleWidth, v => { L.ruleWidth = v || 0; changed() }, 0.05, 0, 1)),
      ...row('מפריד מעל ההערות', sel(RULE_STYLES, ruleStyle(meta), v => { setRuleStyle(meta, v); changed() })),
      ...row('כותרות צד', el('div', { style: { display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' } },
        sel(SIDE_PLACES, sideConf(meta).side, v => { setSideConf(meta, { side: v }); changed() }),
        el('button', { class: 'btn sm', onclick: () => sideHeadsDialog('side') }, 'עיצוב כותרות הצד…'))),
    ))
    c.append(el('h4', { style: { margin: '14px 0 6px' } }, 'מדורים ', scope('doc')))
    c.append(el('div', { class: 'hint' }, 'כל מדור מקבל מערכת אחת או יותר. מיקום: תחתית העמוד, צד פנימי/חיצוני, שוליים (כותרות צד), סוף החיבור, בתוך הטקסט, או מוסתר. ״רציף״ = ההערות זו אחר זו בפסקה אחת כמו במשנה ברורה.'))
    c.append(el('div', { style: { margin: '4px 0 8px' } }, el('button', { class: 'btn sm', onclick: () => app.ui.notesForm() }, '☷ צורת המפרשים: רציף, ללא ציון, דיבור המתחיל…')))
    // 3.0: גרירה בידית ⠿ לסידור המדורים (וגם ▲/▼)
    const secList = el('div', { class: 'sec-list' }); c.append(secList)
    makeSortable(secList, { handle: '.sc-drag', onMove: (a, b) => { moveItem(L.sections, a, b); changed(); redraw() } })
    L.sections.forEach((s, i) => {
      const chips = el('div', { class: 'chips' })
      for (const sy of meta.systems) {
        chips.append(el('span', { class: 'chip' + (s.systems.includes(sy.id) ? ' on' : ''), onclick: () => {
          for (const o of L.sections) o.systems = o.systems.filter(x => x !== sy.id)
          s.systems.push(sy.id); changed(); redraw()
        } }, sy.name))
      }
      secList.append(el('div', { class: 'sec-card' },
        el('div', { class: 'sc-head' }, el('span', { class: 'sc-drag', title: 'גרירה לשינוי הסדר' }, '⠿'), txt(s.title, v => { s.title = v; changed() }),
          el('button', { class: 'btn sm', onclick: () => { if (i > 0) { L.sections.splice(i - 1, 0, L.sections.splice(i, 1)[0]); changed(); redraw() } } }, '▲'),
          el('button', { class: 'btn sm', onclick: () => { if (i < L.sections.length - 1) { L.sections.splice(i + 1, 0, L.sections.splice(i, 1)[0]); changed(); redraw() } } }, '▼'),
          el('button', { class: 'btn sm danger', onclick: () => { if (s.systems.length) { app.toast('העבר תחילה את המערכות למדור אחר'); return } L.sections.splice(i, 1); changed(); redraw() } }, '✕')),
        el('div', { style: { margin: '2px 0 6px' } }, el('span', { class: 'hint' }, 'מערכות: '), chips),
        el('div', { class: 'sec-grid' },
          el('label', {}, 'מיקום'), sel([['bottom', 'תחתית העמוד'], ['inner', 'צד פנימי'], ['outer', 'צד חיצוני'], ['right', 'צד ימין'], ['left', 'צד שמאל'], ['margin', 'כותרות צד בשוליים'], ['end', 'סוף החיבור'], ['inline', 'בתוך הטקסט בסוגריים'], ['hidden', 'מוסתר']], s.position, v => { s.position = v; changed() }),
          el('label', {}, 'טורים'), num(s.columns, v => { s.columns = Math.max(1, Math.min(4, v || 1)); changed() }, 1, 1, 4),
          el('label', {}, 'רוחב'), num(s.widthFrac, v => { s.widthFrac = v || 1; changed() }, 0.05, 0.2, 1),
          el('label', {}, 'לצד הקודם'), el('input', { type: 'checkbox', checked: s.sideBySide || null, onchange: e => { s.sideBySide = e.target.checked; changed() } }),
          el('label', {}, 'צורה'), sel([['1', 'רציף'], ['0', 'כל הערה בשורה חדשה']], s.runIn ? '1' : '0', v => { s.runIn = v === '1'; changed() }),
          el('label', {}, 'גופן'), sel(fontOptsReq, s.font, v => { s.font = v; changed() }),
          el('label', {}, 'גודל'), num(s.fontSize, v => { s.fontSize = v || 10; changed() }),
          el('label', {}, 'ריווח'), num(s.lh, v => { s.lh = v || 1.4; changed() }, 0.05, 1, 2.5),
          el('label', {}, 'כותרת המדור'), el('input', { type: 'checkbox', checked: s.showTitle || null, onchange: e => { s.showTitle = e.target.checked; changed() } }),
          el('label', {}, 'דיבור המתחיל'), sel([['none', 'ללא'], ['until', 'עד הנקודה'], ['words', 'מילים ראשונות']], s.lead, v => { s.lead = v; changed() }),
          el('label', {}, 'סימון מודגש'), el('input', { type: 'checkbox', checked: s.labelBold || null, onchange: e => { s.labelBold = e.target.checked; changed() } }),
          el('label', {}, '״המשך״ בעמוד הבא'), el('input', { type: 'checkbox', checked: s.contMark || null, onchange: e => { s.contMark = e.target.checked; changed() } }),
        )))
    })
    c.append(el('button', { class: 'btn sm', onclick: () => { L.sections.push({ ...clone(templateLayout('regular', []).sections[3]), id: 'x' + newId(), title: 'מדור חדש', systems: [] }); changed(); redraw() } }, '+ מדור חדש'))
    // פרופילים
    c.append(el('h4', { style: { margin: '14px 0 6px' } }, 'פרופילי הפקה ', scope('doc')))
    c.append(el('div', { class: 'hint' }, 'פרופיל מסתיר מדורים בתצוגה ובהדפסה בלבד – התוכן נשאר בקובץ.'))
    for (const p of meta.profiles) {
      const chips = el('div', { class: 'chips' })
      for (const s of L.sections) chips.append(el('span', { class: 'chip' + (p.hide.includes(s.id) ? '' : ' on'), title: 'לחיצה: הצגה/הסתרה', onclick: () => { p.hide = p.hide.includes(s.id) ? p.hide.filter(x => x !== s.id) : [...p.hide, s.id]; changed(); redraw() } }, s.title))
      c.append(el('div', { class: 'sec-card' }, el('div', { class: 'sc-head' }, el('input', { type: 'radio', name: 'prof', checked: meta.profile === p.id || null, onchange: () => { meta.profile = p.id; changed() } }), txt(p.name, v => { p.name = v; changed() })), chips))
    }
    c.append(el('button', { class: 'btn sm', onclick: () => { meta.profiles.push({ id: 'p' + newId(), name: 'דף לשיעור', hide: [] }); changed(); redraw() } }, '+ פרופיל'))
  }

  function tKeys(c, redraw) {
    c.append(el('div', { class: 'hint' }, 'לחץ על תא הקיצור והקש צירוף חדש. Delete מבטל את הקיצור. אם הדפדפן תופס צירוף מסוים, הפקודה זמינה תמיד גם בפלטת הפקודות (F2) ובסרגל. קיצורי מערכות ההערות נקבעים בלשונית ״מערכות הערות״.'))
    const t = el('table', { class: 'tbl' })
    t.append(el('tr', {}, el('th', {}, 'קבוצה'), el('th', {}, 'פקודה'), el('th', {}, 'קיצור'), el('th', {}, '')))
    const over = app.prefs.keys
    for (const cmd of commands.values()) {
      const cur = cmd.id in over ? over[cmd.id] : cmd.key
      const inp = el('input', { type: 'text', class: 'keyin', readonly: true, value: keyName(cur || '') })
      recordKey(inp, k => { over[cmd.id] = k; app.savePrefs(); inp.value = keyName(k); app.emit('ribbon') })
      t.append(el('tr', {}, el('td', { style: { color: 'var(--muted)' } }, cmd.group), el('td', {}, cmd.name), el('td', { style: { width: '150px' } }, inp),
        el('td', {}, cmd.id in over ? el('button', { class: 'btn sm', onclick: () => { delete over[cmd.id]; app.savePrefs(); redraw() } }, 'ברירת מחדל') : null)))
    }
    c.append(scope('me'), t)
  }

  function tUI(c, redraw) {
    const p = app.prefs
    c.append(el('div', { class: 'frm' },
      ...row('צפיפות הסרגל', chk(p.compactRibbon, v => {
        p.compactRibbon = v
        app.savePrefs()
        app.emit('ribbon')
      }, 'כפתורים קומפקטיים'), 'me'),
      ...row('ערכת צבעים', sel([['light', 'בהיר'], ['sepia', 'קלף'], ['dark', 'כהה']], p.theme, v => { p.theme = v; app.savePrefs(); app.applyTheme() }), 'me'),
      ...row('חלונית מבנה', chk(p.outline, v => { p.outline = v; app.savePrefs(); app.ui.applyLayout() }, 'מוצגת'), 'me'),
      ...row('כפתורי הוספת ביאור', sel([['left', 'במקומם הרגיל (בצד שמאל של הסרגל)'], ['right', 'בצד ימין של הסרגל']], p.notesSide === 'right' ? 'right' : 'left', v => { p.notesSide = v; app.savePrefs(); app.emit('ribbon') }), 'me'),
      ...row('מקום הכתיבה', chk(p.rememberPlace !== false, v => { p.rememberPlace = v; app.savePrefs() }, 'חזרה לפסקה ולמיקום הסמן כשפותחים חיבור'), 'me'),
      ...row('פתיחת מסמכי Word', sel([['word', 'כמסמך Word במצב תאימות – בצורתו, שמירה ל־‎.docx (ברירת מחדל)'], ['convert', 'תצוגה מקדימה והמרה לחיבור כתביא']], p.docxOpen === 'convert' ? 'convert' : 'word', v => { p.docxOpen = v; app.savePrefs() }), 'me'),
      ...row('בפתיחת התוכנה', sel([['0', 'המשך בחיבור האחרון (ברירת מחדל)'], ['1', 'חיבור חדש וריק (החיבורים הקודמים נשארים בלשוניות)']], p.startNew === true ? '1' : '0', v => { p.startNew = v === '1'; app.savePrefs() }), 'me'),
      ...row('שמירה אוטומטית לקובץ', sel([['0', 'כבויה (רק טיוטה בדפדפן)'], ['1', 'כל דקה'], ['2', 'כל 2 דקות'], ['5', 'כל 5 דקות'], ['10', 'כל 10 דקות'], ['15', 'כל 15 דקות']], String(p.autosaveMin ?? 5), v => { p.autosaveMin = +v; app.savePrefs() }), 'me'),
    ))
    // 3.0: סרגל הגישה המהירה – הוספה, הסרה, וסידור בגרירה או ב־▲/▼
    c.append(el('h4', { style: { margin: '12px 0 6px' } }, 'סרגל הגישה המהירה ', scope('me')))
    c.append(el('div', { class: 'hint' }, 'הכפתורים שליד הלשוניות. אפשר לגרור אותם גם בסרגל עצמו.'))
    const qa = qaList(), qaBox = el('div', { class: 'qa-cust' })
    const qaSave = () => { app.prefs.qa = qa; app.savePrefs(); app.emit('qa'); redraw() }
    qa.forEach((id, i) => qaBox.append(el('div', { class: 'qa-row' }, el('span', { class: 'sc-drag', title: 'גרירה לשינוי הסדר' }, '⠿'),
      el('span', { class: 'qa-name' }, id === '|' ? '— קו מפריד —' : (commands.get(id)?.name || id)),
      el('button', { class: 'btn sm', title: 'למעלה', onclick: () => { if (i > 0) { moveItem(qa, i, i - 1); qaSave() } } }, '▲'),
      el('button', { class: 'btn sm', title: 'למטה', onclick: () => { if (i < qa.length - 1) { moveItem(qa, i, i + 1); qaSave() } } }, '▼'),
      el('button', { class: 'btn sm danger', title: 'הסרה', onclick: () => { qa.splice(i, 1); qaSave() } }, '✕'))))
    makeSortable(qaBox, { handle: '.sc-drag', onMove: (a, b) => { moveItem(qa, a, b); qaSave() } })
    const addSel = el('select', { 'aria-label': 'הוספת כפתור לסרגל הגישה המהירה' }, el('option', { value: '' }, '+ הוספת פקודה…'), el('option', { value: '|' }, '— קו מפריד —'),
      ...[...commands.values()].filter(x => x.name && !qa.includes(x.id)).sort((a, b) => a.name.localeCompare(b.name, 'he')).map(x => el('option', { value: x.id }, x.name)))
    addSel.onchange = () => { if (addSel.value) { qa.push(addSel.value); qaSave() } }
    c.append(qaBox, el('div', { style: { display: 'flex', gap: '6px', margin: '6px 0' } }, addSel, el('button', { class: 'btn sm', onclick: () => { qa.splice(0, qa.length, ...QA_DEFAULT); qaSave() } }, 'ברירת מחדל')))
    c.append(el('h4', { style: { margin: '12px 0 6px' } }, 'התאמת הסרגל ', scope('me')))
    c.append(el('div', { class: 'hint' }, 'סמן אילו קבוצות וכפתורים יוצגו, וסדר את הקבוצות בכל לשונית. לחיצה ימנית על כפתור בסרגל מסתירה אותו במהירות.'))
    const grid = el('div', { class: 'rib-cust' })
    for (const t of RIBBON) {
      if (t.id === 'all') continue
      const order = (p.ribbon.order[t.id] = p.ribbon.order[t.id] && p.ribbon.order[t.id].length ? p.ribbon.order[t.id] : t.groups.map(g => g.id))
      const gs = [...t.groups].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
      const box = el('div', { class: 'rc-g' }, el('h4', {}, t.name))
      // 3.0: גרירת קבוצה (בידית ⠿) לשינוי הסדר בלשונית
      makeSortable(box, { handle: '.sc-drag', draggable: '.rc-line', onMove: (a, b) => { const ids = gs.map(g => g.id); moveItem(ids, a, b); order.splice(0, order.length, ...ids); app.savePrefs(); app.emit('ribbon'); redraw() } })
      gs.forEach((g, gi) => {
        const hidden = p.ribbon.hidden.includes(g.id)
        const line = el('div', { class: 'rc-line', style: { borderTop: '1px solid #eee', padding: '3px 0' } },
          el('span', { class: 'sc-drag', title: 'גרירה לשינוי הסדר' }, '⠿'), el('label', { style: { fontWeight: 600 } }, el('input', { type: 'checkbox', checked: hidden ? null : true, onchange: e => { toggleHidden(g.id, !e.target.checked) } }), g.name),
          el('button', { class: 'btn sm', style: { marginInlineStart: '6px' }, onclick: () => { const i = order.indexOf(g.id); if (i > 0) { order.splice(i - 1, 0, order.splice(i, 1)[0]); app.savePrefs(); app.emit('ribbon'); redraw() } } }, '▲'),
          el('div', {}, ...g.items.filter(x => typeof x === 'string' && !x.startsWith('@') && x !== '|').map(x => x.split(':')[0]).map(id => {
            const cmd = commands.get(id); if (!cmd) return null
            return el('label', {}, el('input', { type: 'checkbox', checked: p.ribbon.hidden.includes(id) ? null : true, onchange: e => toggleHidden(id, !e.target.checked) }), cmd.name)
          })))
        box.append(line)
      })
      grid.append(box)
    }
    c.append(grid)
    c.append(el('div', { style: { marginTop: '8px' } }, el('button', { class: 'btn', onclick: () => { p.ribbon = { hidden: [], order: {} }; app.savePrefs(); app.emit('ribbon'); redraw() } }, 'שחזור הסרגל לברירת המחדל')))
    function toggleHidden(id, hide) {
      p.ribbon.hidden = p.ribbon.hidden.filter(x => x !== id)
      if (hide) p.ribbon.hidden.push(id)
      app.savePrefs(); app.emit('ribbon')
    }
  }
  return d
}

function recordKey(inp, onKey) {
  inp.addEventListener('click', () => { inp.classList.add('rec'); inp.value = 'הקש צירוף…' })
  inp.addEventListener('blur', () => inp.classList.remove('rec'))
  inp.addEventListener('keydown', e => {
    if (!inp.classList.contains('rec')) return
    e.preventDefault(); e.stopPropagation()
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return
    if (e.key === 'Delete' || e.key === 'Backspace') { onKey(''); inp.classList.remove('rec'); return }
    if (e.key === 'Escape') { inp.classList.remove('rec'); return }
    let k = e.key.length === 1 ? (e.code.startsWith('Digit') ? e.code.slice(5) : e.code.startsWith('Key') ? e.code.slice(3).toLowerCase() : e.key) : e.key
    if (k === ' ') k = 'Space'
    const mods = (e.ctrlKey || e.metaKey ? 'Mod-' : '') + (e.altKey ? 'Alt-' : '') + (e.shiftKey ? 'Shift-' : '')
    onKey(mods + k)
    inp.classList.remove('rec')
  })
}

// ===================== פסקה =====================
export function paraDialog() {
  const v = app.view
  let first = null
  eachTextblock(v.state, n => { if (!first) first = n })
  if (!first) { app.toast('הצב את הסמן בפסקה'); return }
  const a = { ...first.attrs }
  const tri = val => val == null ? '' : (val ? '1' : '0')
  const fromTri = s => s === '' ? null : s === '1'
  const f = {}
  const st = first.type.name === 'paragraph' ? (app.meta.styles.para[a.style || app.meta.settings.defaultStyle] || app.meta.styles.para.body) : null
  const eff = k => effective(first, k)
  const inheritLbl = k => '(לפי הסגנון: ' + (eff(k) === true ? 'כן' : eff(k) === false || eff(k) == null ? 'לא' : eff(k)) + ')'
  dialog({
    title: 'הגדרות פסקה', size: 'mid',
    body: b => {
      b.append(el('div', { class: 'hint' }, 'שדה ריק = לפי הסגנון. השינוי חל על כל הפסקאות שבבחירה, וניתן לביטול ב-Ctrl+Z.'))
      b.append(el('div', { class: 'frm' },
        ...row('סגנון', first.type.name === 'paragraph' ? sel(Object.entries(app.meta.styles.para).filter(([k]) => k !== 'note').map(([k, s]) => [k, s.name]), a.style || 'body', x => { f.style = x === 'body' ? null : x }) : el('span', {}, 'כותרת רמה ' + a.level)),
        ...row('יישור', sel([['', 'לפי הסגנון'], ['justify', 'שני הצדדים'], ['right', 'ימין'], ['center', 'מרכז'], ['left', 'שמאל']], a.align || '', x => { f.align = x || null })),
        ...row('שורה אחרונה במרכז', sel([['', 'לפי הסגנון ' + inheritLbl('lastCenter')], ['1', 'כן'], ['0', 'לא']], tri(a.lastCenter), x => { f.lastCenter = fromTri(x) })),
        ...row('מילים פותחות מודגשות', num(a.lead, x => { f.lead = x }, 1, 0, 12)),
        ...row('דיבור המתחיל עד נקודה', chk(!!a.leadEnd, x => { f.leadEnd = x ? '.' : null })),
        ...row('אות פתיחה מוגדלת', chk(!!a.dropcap, x => { f.dropcap = x || null })),
        el('h4', { class: 'frm-sec' }, 'הזחה'),
        ...row('הזחה מההתחלה (em)', num(a.indent, x => { f.indent = x })),
        ...row('הזחה מיוחדת', specialIndentCtl({ firstIndent: a.firstIndent, indent2: a.indent2 }, ch => {
          f.firstIndent = ch.firstIndent; f.indent2 = ch.indent2
          if (ch.hang && a.indent == null && f.indent == null) f.indent = ch.hang
        }, true, st ? describeIndent(st) : '')),
        el('h4', { class: 'frm-sec' }, 'ריווח'),
        ...row('רווח לפני / אחרי (נק׳)', el('div', { style: { display: 'flex', gap: '4px', alignItems: 'center' } }, num(a.spaceBefore, x => { f.spaceBefore = x }), num(a.spaceAfter, x => { f.spaceAfter = x }), el('span', { class: 'hint' }, st ? '(לפי הסגנון: ' + (st.spaceBefore || 0) + ' / ' + (st.spaceAfter || 0) + ')' : ''))),
        ...row('ריווח שורות', lineSpacingCtl(a, f, st)),
        el('h4', { class: 'frm-sec' }, 'גופן ועימוד'),
        ...row('גופן', sel(fontOpts, a.font || '', x => { f.font = x || null })),
        ...row('גודל (נק׳)', num(a.size, x => { f.size = x })),
        ...row('שמור עם הפסקה הבאה', chk(!!a.keepNext, x => { f.keepNext = x || null })),
      ))
      b.append(el('div', { class: 'hint', style: { marginTop: '10px' } }, 'כשיש התנגשות: ״שורה אחרונה במרכז״ גוברת על היישור בשורה האחרונה בלבד. ״שורה שנייה עד המילה השנייה״ חלה רק על השורה השנייה ואילך, ואינה מוסיפה רווחים לטקסט. בפסקה שממשיכה לעמוד הבא, ממורכזת השורה שמסיימת את הפסקה עצמה.'))
    },
    buttons: [{ label: 'החלה', cls: 'pri', click: () => {
      const tr = v.state.tr
      eachTextblock(v.state, (n, pos) => {
        const na = { ...n.attrs }
        for (const [k, val] of Object.entries(f)) if (k in na) na[k] = val
        tr.setNodeMarkup(pos, null, na)
      })
      v.dispatch(tr); v.focus()
    } }, ...(st ? [{ label: 'עדכון הסגנון לפי הפסקה', title: 'כל הפסקאות בסגנון "' + st.name + '" יקבלו את העיצוב הזה', click: () => updateStyleFromPara(first, f) }] : []), { label: 'ביטול' }],
  })
}

// 2.6: ריווח שורות כמו ב־Word – יחיד / 1.15 / 1.5 / כפול / מכפיל / בדיוק (נק׳)
function lineSpacingCtl(a, f, st) {
  let mode = '', val = null
  if (a.lineExact) { mode = 'exact'; val = a.lineExact }
  else if (a.lineHeight) { const w = lhToWord(a.lineHeight); const hit = WORD_SPACING.find(([x]) => Math.abs(x - w) < 0.005); mode = hit ? String(hit[0]) : 'mult'; val = w }
  const box = el('div', { style: { display: 'flex', gap: '4px', alignItems: 'center' } })
  const n = el('input', { type: 'number', step: 0.05, min: 0.5, max: 72, value: val ?? '', style: { width: '70px' } })
  const unit = el('span', { class: 'hint' })
  const styleW = st && st.lh ? lhToWord(st.lh) : null
  const s = sel([['', 'לפי הסגנון' + (styleW ? ' (' + styleW + ')' : '')], ...WORD_SPACING.map(([w, name]) => [String(w), name]), ['mult', 'מכפיל'], ['exact', 'בדיוק (נקודות)']], mode, () => sync(true))
  function sync(changed) {
    const m = s.value
    n.style.display = m === 'mult' || m === 'exact' ? '' : 'none'
    unit.textContent = m === 'exact' ? 'נק׳' : m === 'mult' ? '× (1 = יחיד)' : ''
    if (changed && m === 'exact' && !n.value) n.value = Math.round((st ? st.size * st.lh : 18) * 2) / 2
    if (changed && m === 'mult' && !n.value) n.value = styleW || 1.2
    if (!changed) return
    apply()
  }
  function apply() {
    const m = s.value
    if (m === '') { f.lineHeight = null; f.lineExact = null }
    else if (m === 'exact') { f.lineExact = +n.value || null; f.lineHeight = null }
    else if (m === 'mult') { f.lineHeight = n.value ? wordToLh(+n.value) : null; f.lineExact = null }
    else { f.lineHeight = wordToLh(+m); f.lineExact = null }
  }
  n.addEventListener('change', apply)
  box.append(s, n, unit); sync(false)
  return box
}
// 2.14: הזחה מיוחדת אחת, כמו "מיוחדת" ב־Word: ללא / שורה ראשונה / תלויה / שורה שנייה עד המילה השנייה (של כתביא).
// cur = { firstIndent, indent2 } (null = לפי הסגנון); set(changes) מקבל את השינויים. inherit=false בסגנון עצמו (אין "לפי הסגנון").
function describeIndent(st) {
  if (st.indent2) return 'שורה שנייה עד המילה השנייה'
  if (st.firstIndent > 0) return 'שורה ראשונה ' + st.firstIndent
  if (st.firstIndent < 0) return 'תלויה ' + (-st.firstIndent)
  return 'ללא'
}
export function specialIndentCtl(cur, set, inherit = true, hint = '') {
  const fi = cur.firstIndent
  const mode = cur.indent2 === true ? 'indent2' : fi == null ? (inherit ? '' : 'none') : fi > 0 ? 'first' : fi < 0 ? 'hang' : 'none'
  const n = el('input', { type: 'number', step: 0.5, min: 0, max: 20, value: fi ? Math.abs(fi) : '', style: { width: '64px' }, 'aria-label': 'מידת ההזחה (em)' })
  const unit = el('span', { class: 'hint' }, 'em')
  const opts = [...(inherit ? [['', 'לפי הסגנון' + (hint ? ' (' + hint + ')' : '')]] : []), ['none', 'ללא'], ['first', 'שורה ראשונה פנימה'], ['hang', 'הזחה תלויה (שאר השורות פנימה)'], ['indent2', 'שורה שנייה ואילך עד המילה השנייה']]
  const s = sel(opts, mode, () => { if ((s.value === 'first' || s.value === 'hang') && !n.value) n.value = 1.5; apply() })
  s.setAttribute('aria-label', 'הזחה מיוחדת')
  function show() { const m = s.value; n.style.display = unit.style.display = m === 'first' || m === 'hang' ? '' : 'none' }
  function apply() {
    const m = s.value, x = +n.value || 0
    show()
    if (m === '') set({ firstIndent: null, indent2: null })
    else if (m === 'indent2') set({ firstIndent: inherit ? 0 : null, indent2: true })
    else set({ firstIndent: m === 'none' ? (inherit ? 0 : null) : m === 'first' ? x : -x, indent2: inherit ? false : false, hang: m === 'hang' ? x : 0 })
  }
  n.addEventListener('change', apply)
  show()
  return el('div', { style: { display: 'flex', gap: '4px', alignItems: 'center', flexWrap: 'wrap' } }, s, n, unit)
}
// עדכון סגנון הפסקה לפי ההגדרות המקומיות שלה (כמו "עדכן סגנון כך שיתאים לבחירה" ב־Word)
const STYLE_FROM_PARA = { align: 'align', lastCenter: 'lastCenter', indent2: 'indent2', lead: 'lead', indent: 'indent', firstIndent: 'firstIndent', spaceBefore: 'spaceBefore', spaceAfter: 'spaceAfter', lineHeight: 'lh', font: 'font', size: 'size' }
function updateStyleFromPara(node, f) {
  const v = app.view, a = { ...node.attrs, ...f }
  const id = a.style || app.meta.settings.defaultStyle || 'body'
  const st = app.meta.styles.para[id]; if (!st) return
  for (const [k, sk] of Object.entries(STYLE_FROM_PARA)) if (a[k] != null) st[sk] = a[k]
  if (a.lineExact && st.size) st.lh = Math.round(a.lineExact / st.size * 1000) / 1000
  if (app.meta.word && st.word) st.wordDirty = true // 2.12: נשמר גם בקובץ ה־Word
  // הפסקאות שבבחירה מאבדות את החריגה המקומית (הערכים עברו לסגנון)
  const tr = v.state.tr
  eachTextblock(v.state, (n, pos) => { const na = { ...n.attrs }; for (const k of [...Object.keys(STYLE_FROM_PARA), 'lineExact']) na[k] = null; tr.setNodeMarkup(pos, null, na) })
  v.dispatch(tr)
  app.metaChanged()
  app.toast('הסגנון "' + st.name + '" עודכן')
}

export function fontDialog() {
  const fam = fontSelect({ empty: '(ללא שינוי)' })
  const more = canQueryLocal() && !systemFonts().length ? el('button', { class: 'btn', type: 'button', onclick: async () => { try { const n = await queryLocal(); more.textContent = 'נטענו ' + n + ' גופנים'; more.disabled = true } catch (e) { more.textContent = 'הדפדפן לא אישר גישה לגופנים' } } }, 'הצגת כל הגופנים שמותקנים במחשב') : null
  const size = el('input', { type: 'number', step: 0.5, min: 6, max: 72 })
  const prev = el('div', { class: 'ky-doc', style: { border: '1px solid var(--line)', padding: '12px', marginTop: '10px', fontSize: '16pt', background: '#fff', textAlign: 'center' } }, 'בְּרֵאשִׁית בָּרָא – אבגדהוזחטיכלמנסעפצקרשת 123')
  fam.onchange = () => { prev.style.fontFamily = `"${fam.value}"` }
  size.oninput = () => { prev.style.fontSize = (size.value || 16) + 'pt' }
  dialog({ title: 'גופן וגודל', size: 'small', body: el('div', {}, el('div', { class: 'frm' }, ...row('גופן', fam), ...row('גודל (נק׳)', size)), more, prev), buttons: [{ label: 'החלה על הבחירה', cls: 'pri', click: () => { if (fam.value) setMarkAttr(schema.marks.font, { family: fam.value }); if (size.value) setMarkAttr(schema.marks.size, { pt: +size.value }); app.activeView().focus() } }, { label: 'ביטול' }] })
}

// ===================== גרסאות =====================
export async function versionsDialog() {
  const tab = app.tab
  let list = []
  try { list = await store.versions(tab.docId) } catch (e) { app.toast('אחסון הגרסאות אינו זמין בדפדפן זה'); return app.ui.compare() }
  if (app.tab !== tab) return
  const kinds = { manual: 'נקודת שחזור', auto: 'גיבוי אוטומטי', beforeSave: 'לפני שמירה לקובץ', beforeOpen: 'טיוטה לפני פתיחת קובץ', beforeRestore: 'לפני שחזור', beforeImport: 'לפני ייבוא' }
  dialog({
    title: 'היסטוריית החיבור · ' + tab.meta.title, size: 'mid',
    body: (b,close) => {
      b.append(el('button',{class:'btn',onclick:()=>app.ui.compare()},'השוואה לקובץ או לגרסה'))
      b.append(el('div', { class: 'hint' }, 'הגרסאות נשמרות בדפדפן במחשב זה. שחזור יוצר קודם נקודת שחזור למצב הנוכחי, כך שאפשר תמיד לחזור. ״פתיחה בלשונית״ אינה משנה את המסמך הנוכחי.'))
      if (!list.length) b.append(el('div', { class: 'ol-empty' }, 'אין עדיין גרסאות. Ctrl+Alt+S שומר נקודת שחזור.'))
      const t = el('table', { class: 'tbl' })
      for (const v of [...list].reverse()) {
        t.append(el('tr', {},
          el('td', {}, new Date(v.time).toLocaleString('he-IL')),
          el('td', {}, v.label || ''),
          el('td', { style: { color: 'var(--muted)' } }, kinds[v.kind] || v.kind),
          el('td', { style: { color: 'var(--muted)', direction: 'ltr' } }, Math.round(v.size / 1024) + 'KB'),
          el('td', { style: { whiteSpace: 'nowrap' } },
            el('button',{class:'btn sm',onclick:()=>app.ui.compare(v.vid)},'הצגת שינויים'),
            el('button', { class: 'btn sm', onclick: () => { close();app.file.openVersion(v, false); } }, 'פתיחה בלשונית'),
            el('button', { class: 'btn sm', onclick: async () => { if (await confirmDlg('שחזור גרסה', 'להחליף את התוכן הנוכחי בגרסה זו? המצב הנוכחי יישמר קודם כנקודת שחזור.', 'שחזור') && app.tab===tab) {close();app.file.openVersion(v,true).catch(e=>app.toast('השחזור נכשל: '+e.message))} } }, 'שחזור'),
            el('button', { class: 'btn sm danger', onclick: async (e) => { if (await confirmDlg('מחיקת גרסה', 'למחוק גרסה זו לצמיתות?', 'מחיקה', true)) { await store.deleteVersion(v.vid); e.target.closest('tr').remove() } } }, '✕'))))
      }
      b.append(t)
    },
    buttons: [{ label: 'שמירת נקודת שחזור עכשיו', cls: 'pri', click: async () => { await app.file.snapshot(); return true } }, { label: 'סגירה' }],
  })
}

export async function libraryDialog() {
  let list = []
  try { list = await store.allDrafts() } catch (e) { app.toast('אחסון מקומי אינו זמין'); return }
  list.sort((a, b) => a.modified < b.modified ? 1 : -1)
  dialog({
    title: 'חיבורים שמורים בדפדפן (טיוטות)', size: 'mid',
    body: b => {
      b.append(el('div', { class: 'hint' }, 'כל חיבור נשמר אוטומטית בדפדפן תוך כדי עבודה. לגיבוי אמיתי שמור גם לקובץ (Ctrl+S) או הורד עותק.'))
      const t = el('table', { class: 'tbl' })
      for (const d of list) {
        t.append(el('tr', {},
          el('td', { style: { fontWeight: 600 } }, d.title || '(ללא שם)'),
          el('td', {}, new Date(d.modified).toLocaleString('he-IL')),
          el('td', { style: { color: d.dirtyFile ? '#9a6200' : 'var(--muted)' } }, d.fileName ? (d.dirtyFile ? 'שינויים שלא נשמרו ל־' : 'שמור ב־') + d.fileName : 'לא נשמר לקובץ'),
          el('td', { style: { whiteSpace: 'nowrap' } },
            el('button', { class: 'btn sm', onclick: () => { app.file.openDraft(d.docId) } }, 'פתיחה'),
            el('button', { class: 'btn sm', onclick: () => app.file.downloadDraft(d) }, 'הורדה'),
            el('button', { class: 'btn sm danger', onclick: async (e) => { if (await confirmDlg('מחיקת טיוטה', 'למחוק את הטיוטה ״' + d.title + '״ מהדפדפן? אם החיבור פתוח בלשונית, הוא יישמר שוב בשינוי הבא.', 'מחיקה', true)) { await store.deleteDraft(d.docId); e.target.closest('tr').remove() } } }, 'מחיקה'))))
      }
      b.append(t)
      if (!list.length) b.append(el('div', { class: 'ol-empty' }, 'אין טיוטות'))
    },
    buttons: [{ label: 'סגירה' }],
  })
}

// ===================== ספירה =====================
export function wordCount() {
  const doc = app.view.state.doc
  let bodyText = ''
  const per = {}
  doc.descendants((n, pos, parent) => {
    if (n.type.name === 'note') {
      const s = n.attrs.sys
      per[s] = per[s] || { notes: 0, text: '' }
      per[s].notes++
      per[s].text += ' ' + directText(n)
      return true
    }
    if (n.isTextblock) { bodyText += ' ' + directText(n) }
    return true
  })
  const wc = t => (t.match(/[^\s￼]+/g) || []).length
  const cc = t => t.replace(/[\s￼]/g, '').length
  const t = el('table', { class: 'tbl' })
  t.append(el('tr', {}, el('th', {}, ''), el('th', {}, 'מילים'), el('th', {}, 'תווים (ללא רווחים)'), el('th', {}, 'הערות')))
  t.append(el('tr', {}, el('td', {}, 'גוף החיבור'), el('td', {}, wc(bodyText)), el('td', {}, cc(bodyText)), el('td', {}, '')))
  let tw = wc(bodyText), tc = cc(bodyText)
  for (const s of app.meta.systems) {
    const p = per[s.id]; if (!p) continue
    tw += wc(p.text); tc += cc(p.text)
    t.append(el('tr', {}, el('td', {}, s.name), el('td', {}, wc(p.text)), el('td', {}, cc(p.text)), el('td', {}, p.notes)))
  }
  t.append(el('tr', { style: { fontWeight: 700 } }, el('td', {}, 'סך הכול'), el('td', {}, tw), el('td', {}, tc), el('td', {}, '')))
  dialog({ title: 'ספירת מילים ותווים', size: 'small', body: t, buttons: [{ label: 'סגירה' }] })
}
function directText(n) { let s = ''; n.forEach(c => { if (c.isText) s += c.text; else if (c.type.name === 'note') s += '￼'; else s += ' ' }); return s }

// ===================== עזרה =====================
export function helpDialog() {
  const keys = shortcutMap()
  const t = el('table', { class: 'tbl' })
  const rows = Object.entries(keys).map(([k, id]) => {
    const name = id.startsWith('note:') ? 'ביאור: ' + app.sys(id.slice(5)).name + ' (פתיחה וסגירה)' : (commands.get(id) || {}).name
    return [keyName(k), name, id.startsWith('note:') ? 'הערות' : (commands.get(id) || {}).group]
  }).sort((a, b) => (a[2] || '').localeCompare(b[2] || ''))
  for (const [k, n, g] of rows) t.append(el('tr', {}, el('td', { style: { color: 'var(--muted)' } }, g), el('td', {}, n), el('td', { style: { direction: 'ltr', textAlign: 'right', fontFamily: 'monospace' } }, k)))
  dialog({
    title: 'עזרה – ״כתביא״', size: 'mid',
    body: el('div', {},
      el('div', { style: { lineHeight: 1.7, marginBottom: '10px' } },
        el('b', {}, 'עיקרי העבודה: '), 'כותבים בגוף החיבור. כדי להוסיף ביאור, מקישים על קיצור המערכת (למשל Ctrl+1) – גם באמצע מילה – והציון נכנס אחרי המילה השלמה. כותבים את הביאור ומקישים שוב על אותו קיצור או Esc, והסמן חוזר בדיוק למקום שממנו יצאתם. ',
        'לחיצה על ציון פותחת את הביאור, ולחיצה נוספת סוגרת. בביאור אפשר להוסיף ביאור מקונן. ',
        el('br'), el('b', {}, 'עימוד: '), 'בתצוגה ״כתיבה לצד העימוד״ (F6) העמודים מתעדכנים תוך כדי כתיבה. לחיצה כפולה על מקום בעמוד מעבירה אליו בעורך. ',
        el('br'), el('b', {}, 'שמירה: '), 'כל שינוי נשמר מיד בטיוטה בדפדפן. Ctrl+S שומר לקובץ ‎.ktav (פורמט JSON פתוח). Ctrl+Alt+S שומר נקודת שחזור. ',
        el('br'), el('b', {}, 'פלטת פקודות: '), 'F2 – חיפוש של כל פעולה בשמה, גם פעולות שאינן בסרגל.'),
      t),
    buttons: [{ label: 'סגירה' }],
  })
}
