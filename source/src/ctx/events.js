// אירועים בין חלקי היישום (meta, pagewrite וכו')
export const events = {
  listeners: {},
  on(ev, f) {
    const list = (events.listeners[ev] ??= [])
    list.push(f)
    let active = true
    return () => {
      if (!active) return
      active = false
      const index = list.indexOf(f)
      if (index >= 0) list.splice(index, 1)
    }
  },
  /** הפעם הבאה שהאירוע קורה – במקום המתנה של זמן קבוע. אחרי ms בלי אירוע: null
   * @param {string} ev @param {number} [ms] @returns {Promise<any>} */
  once(ev, ms = 5000) {
    return new Promise(resolve => {
      const list = (events.listeners[ev] = events.listeners[ev] || [])
      const done = v => {
        clearTimeout(timer)
        const i = list.indexOf(handler)
        if (i >= 0) list.splice(i, 1)
        resolve(v)
      }
      const handler = (...a) => done(a.length ? a[0] : true)
      const timer = setTimeout(() => done(null), ms)
      list.push(handler)
    })
  },
  emit(ev, ...a) {
    // עותק של הרשימה: מאזין חד־פעמי (once) מסיר את עצמו תוך כדי, ובלי עותק היה מדלג על המאזין שאחריו
    for (const f of [...(events.listeners[ev] || [])])
      try {
        f(...a)
      } catch (e) {
        console.error(e)
      }
  }
}
