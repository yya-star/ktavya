// "עמודי Word": המנוע (word-pages/src/lib.rs) רץ כאן, ולא בדף, כדי שהכתיבה לא תמתין לעימוד.
// בקשה היא רשימת פעולות שרצות זו אחר זו בלי שאחרת תיכנס ביניהן: { id, calls: [[שם, ...ערכים]] }.
// המפעיל שולח לפני הקובץ הזה את word-pages-glue.js, שמופק עם המנוע ומגדיר את wasm_bindgen (word-pages.go).
/* global wasm_bindgen */
let engine = null
const json = s => (s == null ? null : JSON.parse(s))
const does = {
  async start(wasm) {
    await wasm_bindgen({ module_or_path: wasm })
    engine = new wasm_bindgen.Engine()
  },
  fonts(files) {
    let n = 0
    for (const f of files) n += wasm_bindgen.addFont(f)
    if (n) engine.forget()
    return n
  },
  hasFont: name => wasm_bindgen.hasFont(name),
  missing: () => engine.missingFonts(),
  open: docx => engine.open(docx),
  edit: (path, off, del, text, like, likeOff) =>
    engine.edit(Uint32Array.from(path), off, del, text, Uint32Array.from(like), likeOff),
  editNote: (nth, had, off, del, text, like) => engine.editNote(nth, had, off, del, text, like),
  split: (path, off) => engine.split(Uint32Array.from(path), off),
  join: path => engine.join(Uint32Array.from(path)),
  layout: () => engine.layout(),
  begin: blocks => engine.begin(blocks),
  changed: () => engine.changed() ?? null,
  paragraphs: () => json(engine.paragraphs()),
  hit: (page, x, y) => json(engine.hit(page, x, y)),
  object: (page, x, y) => json(engine.object(page, x, y)),
  objectAt: (path, off, near) => json(engine.objectAt(Uint32Array.from(path), off, near)),
  caret: (path, off, near) => engine.caret(Uint32Array.from(path), off, near) ?? null,
  marked: (a, x, b, y) => engine.marked(Uint32Array.from(a), x, Uint32Array.from(b), y),
  line: (path, off, x, down, near) => json(engine.line(Uint32Array.from(path), off, x ?? undefined, down, near)),
  ends: (path, off, near) => engine.lineEnds(Uint32Array.from(path), off, near) ?? null,
  draw(page, scale) {
    const d = engine.draw(page, scale)
    if (!d) return null
    const out = { width: d.width, height: d.height, pixels: d.take() }
    d.free()
    return out
  },
  pdf: title => engine.pdf(title)
}
let turn = Promise.resolve()
self.onmessage = e => {
  const { id, calls } = e.data
  turn = turn.then(async () => {
    try {
      const out = []
      for (const [name, ...args] of calls) out.push(await does[name](...args))
      const given = out.flatMap(r => (r?.pixels ? [r.pixels.buffer] : []))
      self.postMessage({ id, out }, given)
    } catch (err) {
      self.postMessage({ id, error: String(err?.message || err) })
    }
  })
}
