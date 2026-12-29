// הספרייה שכל תוסף מקבל בדף שלו (window.ktavya). הדף מבודד (iframe בלי גישה לרושם),
// וכל קריאה היא הודעה (postMessage) שרושם בודק בשער (plugins/api.js) ועונה עליה.
// command ו־mark מגיעים גם לפני שהתוסף נרשם (למשל פקודה שהפעילה את התוסף) – נשמרים עד שיש מטפל.
export const SDK = `(() => {
  let next = 0
  const waiting = new Map(), subs = {}, held = { command: [], mark: [] }
  const fire = (event, data) =>
    (subs[event] || []).forEach(f => { try { f(data) } catch (err) { console.error(err) } })
  addEventListener('message', e => {
    if (e.source !== parent) return
    const m = e.data
    if (!m || m.ky !== 1) return
    if (m.event) {
      if (!(subs[m.event] || []).length && held[m.event]) return held[m.event].push(m.data)
      return fire(m.event, m.data)
    }
    const w = waiting.get(m.id)
    if (!w) return
    waiting.delete(m.id)
    m.error ? w[1](new Error(m.error)) : w[0](m.result)
  })
  const call = (method, params) =>
    new Promise((res, rej) => {
      const id = ++next
      waiting.set(id, [res, rej])
      parent.postMessage({ ky: 1, id, method, params }, '*')
    })
  window.ktavya = {
    call,
    info: () => call('info'),
    on(event, fn) {
      ;(subs[event] ||= []).push(fn)
      const p = call('events.subscribe', { event })
      if (held[event]?.length) p.then(() => held[event].splice(0).forEach(d => fire(event, d)))
      return p
    },
    doc: {
      text: () => call('doc.text'),
      selection: () => call('doc.selection'),
      context: chars => call('doc.context', { chars }),
      paragraphs: () => call('doc.paragraphs'),
      paragraph: key => call('doc.paragraph', { key }),
      cursor: () => call('doc.cursor'),
      goto: (para, offset) => call('doc.goto', { para, offset }),
      systems: () => call('doc.systems')
    },
    edit: {
      insertText: text => call('edit.insertText', { text }),
      replaceSelection: text => call('edit.replaceSelection', { text }),
      replaceRange: (para, start, end, text) => call('edit.replaceRange', { para, start, end, text }),
      insertNote: (system, text) => call('edit.insertNote', { system, text })
    },
    marks: {
      set: marks => call('marks.set', { marks }),
      clear: () => call('marks.clear')
    },
    layout: {
      get: () => call('layout.get'),
      systems: () => call('layout.systems'),
      applyPreset: preset => call('layout.applyPreset', { preset }),
      set: (where, field, value) => call('layout.set', { where, field, value }),
      addSystem: (name, color) => call('layout.addSystem', { name, color }),
      setSystem: (id, field, value) => call('layout.setSystem', { id, field, value })
    },
    helper: { call: (method, params) => call('helper.call', { method, params }) },
    ui: {
      toast: text => call('ui.toast', { text }),
      openPane: () => call('ui.openPane')
    },
    settings: { get: key => call('settings.get', { key }), set: (key, value) => call('settings.set', { key, value }) }
  }
})()`
