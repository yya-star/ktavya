// © רושם
// מסמך קטן ל־Node, במידה שהטופס המשותף צריך: אלמנטים, מאפיינים, מאזינים וחיפוש לפי תג, מזהה, מחלקה ומאפיין.
// לא דפדפן: בלי עיצוב, מידות או אירועים שעולים למעלה
const NAMED = { id: 'id', class: 'className' }

class Element {
  constructor(tag, document) {
    Object.assign(this, { tag, ownerDocument: document, childNodes: [], parent: null, attributes: {}, dataset: {} })
    Object.assign(this, { listeners: {}, className: '', id: '', scrollTop: 0, own: undefined })
    this.style = { setProperty: (k, v) => (this.style[k] = v) }
    this.validity = { valid: true, badInput: false }
  }
  get options() {
    return this.all().filter(e => e.tag === 'option')
  }
  // בדפדפן רשימה בלי ערך מתאים נשארת ריקה, וזה מה שנבדק
  get value() {
    return this.tag === 'select'
      ? this.options.find(o => String(o.value) === this.own)?.own?.toString() || ''
      : this.own
  }
  set value(v) {
    this.own = this.tag === 'select' ? String(v) : v
  }
  get firstChild() {
    return this.childNodes[0] || null
  }
  get textContent() {
    return this.childNodes.map(n => (typeof n === 'string' ? n : n.textContent)).join('')
  }
  set textContent(text) {
    this.childNodes = [String(text)]
  }
  append(...kids) {
    for (const k of kids) {
      if (k instanceof Element) k.parent = this
      this.childNodes.push(k instanceof Element ? k : String(k))
    }
  }
  replaceChildren(...kids) {
    this.childNodes = []
    this.append(...kids)
  }
  setAttribute(k, v) {
    this.attributes[k] = String(v)
    if (NAMED[k]) this[NAMED[k]] = String(v)
  }
  getAttribute(k) {
    return this.attributes[k] ?? null
  }
  addEventListener(type, fn) {
    ;(this.listeners[type] ||= []).push(fn)
  }
  fire(type, event = {}) {
    const all = [...(this.listeners[type] || []), this['on' + type]].filter(Boolean)
    for (const fn of all) fn({ type, target: this, preventDefault() {}, ...event })
  }
  click() {
    this.fire('click')
  }
  focus() {
    this.ownerDocument.activeElement = this
  }
  all() {
    return this.childNodes.flatMap(n => (n instanceof Element ? [n, ...n.all()] : []))
  }
  is(selector) {
    const [, tag, id, cls, attr, value] = /^([\w-]+)?(?:#([\w-]+))?(?:\.([\w-]+))?(?:\[([\w-]+)=([\w-]+)\])?$/.exec(
      selector
    )
    return (
      (!tag || this.tag === tag) &&
      (!id || this.id === id) &&
      (!cls || this.className.split(' ').includes(cls)) &&
      (!attr || this.getAttribute(attr) === value)
    )
  }
  /** תג, מזהה, מחלקה ומאפיין; צאצא (רווח); ו־‎:is(…)‎ בסוף */
  querySelectorAll(selector) {
    const [, above, last] = /^(?:(.*?) )?(:is\(.*\)|\S+)$/.exec(selector),
      any = last.startsWith(':is(') ? last.slice(4, -1).split(', ') : [last],
      roots = above ? this.querySelectorAll(above) : [this]
    return roots.flatMap(r => r.all().filter(e => any.some(x => e.is(x))))
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null
  }
}

exports.miniDocument = () => {
  const document = { activeElement: null, createElement: tag => new Element(tag, document) }
  return document
}
