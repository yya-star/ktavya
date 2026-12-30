// @ts-check
// עריכת שם ההערות (שם המערכת) ישירות מכותרת תיבת הכתיבה – לחיצה על השם, Enter לשמירה, Esc לביטול.
// אותה פעולה כמו בדפי הכתיבה (doc/model.js renameSystem – גם כותרת המדור בכל העימודים).
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { editorHooks } from '../../ctx/editor.js'
import { renameSystem } from '../../doc/model.js'

/** הופך את span לשם הניתן לעריכה בלחיצה. back – לאן מחזירים את הפוקוס אחרי העריכה */
export function makeSysNameEditable(span, sysId, back) {
  span.classList.add('sys-name-edit')
  span.title = 'לחיצה לשינוי שם ההערות'
  span.addEventListener('mousedown', e => {
    if (e.button !== 0 || span.isContentEditable) {
      e.stopPropagation()
      return
    }
    e.preventDefault()
    e.stopPropagation()
    editSysName(span, sysId, back)
  })
}

export function editSysName(span, sysId, back) {
  editNameField(
    span,
    txt => {
      if (docState.meta.systems.some(x => x.id === sysId)) {
        renameSystem(docState.meta, sysId, txt)
        editorHooks.metaChanged()
        services.toast('שם ההערות: ' + txt)
      }
    },
    () => setTimeout(() => back?.(), 0)
  )
}

export function editNameField(span, commit, finish) {
  const old = span.textContent
  span.contentEditable = 'plaintext-only'
  if (span.contentEditable !== 'plaintext-only') span.contentEditable = 'true'
  span.classList.add('editing')
  span.focus()
  const r = document.createRange()
  r.selectNodeContents(span)
  const s = getSelection()
  s.removeAllRanges()
  s.addRange(r)
  const done = save => {
    span.removeEventListener('blur', onBlur)
    span.removeEventListener('keydown', onKey)
    span.contentEditable = 'false'
    span.classList.remove('editing')
    const txt = span.textContent.replace(/\s+/g, ' ').trim()
    if (!save || !txt || txt === old) span.textContent = old
    else commit(txt)
    finish(save)
  }
  const onBlur = () => done(true)
  const onKey = e => {
    e.stopPropagation()
    if (e.key === 'Enter') {
      e.preventDefault()
      span.blur()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      done(false)
    }
  }
  span.addEventListener('blur', onBlur)
  span.addEventListener('keydown', onKey)
}
