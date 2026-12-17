const assert = require('node:assert/strict')
require('./open.cjs')(async p => {
  for (const width of [360, 390, 550, 680, 779]) {
    await p.setViewportSize({ width, height: 850 })
    await p.waitForTimeout(300)
    const results = await p.evaluate(() => {
      const a = __ky,
        issues = [],
        ids = []
      for (const lab of [false, true]) {
        Object.assign(a.prefs, { lookLab: lab, look: 'office', ribbonTab: 'home', ribbonCollapsed: false })
        a.instance.constructor.applyTheme()
        a.emit('ribbon')
        for (const t of [...document.querySelectorAll('.ribbon-narrow-tabs option')]) {
          const tabs = document.querySelector('.ribbon-narrow-tabs')
          tabs.value = t.value
          tabs.onchange()
          const picker = document.querySelector('.ribbon-narrow-groups'),
            r = document.querySelector('.ribbon')
          if (!picker) continue
          for (const g of picker.options) {
            picker.value = g.value
            picker.onchange()
            ids.push(g.value)
            const item = r.querySelector('.rgroup:not(.ribbon-narrow-off)')
            if (
              r.scrollWidth > r.clientWidth + 1 ||
              item.scrollWidth > item.clientWidth + 2 ||
              item.scrollHeight > item.clientHeight + 2
            )
              issues.push([
                lab,
                g.value,
                r.scrollWidth,
                item.clientWidth,
                item.scrollWidth,
                item.clientHeight,
                item.scrollHeight
              ])
          }
        }
      }
      return { groups: ids.length, issues }
    })
    assert.ok(results.groups > 0)
    assert.deepEqual(results.issues, [])
    console.log(width, results.groups, 'compact groups, no container overflow')
  }
})
