const { chromium } = require('playwright'),
  path = require('path'),
  fs = require('fs')
const assert = require('node:assert/strict')
;(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox'] })
  try {
    let results = [],
      errors = []
    for (const [version, file] of [['13', process.argv[2]]]) {
      const p = await browser.newPage()
      p.on('pageerror', e => errors.push(String(e).slice(0, 150)))
      await p.goto('file://' + path.resolve(file))
      await p.waitForFunction(() => window.__ky?.ready)
      for (const width of [1920, 1600, 1440, 1366, 1280, 1024, 800]) {
        await p.setViewportSize({ width, height: 900 })
        await p.waitForTimeout(220)
        const data = await p.evaluate(
          async ({ version, width }) => {
            const { app } = await import('ky/src/ctx.js')
            await document.fonts.ready
            const data = []
            for (const lab of [false, true]) {
              app.prefs.lookLab = lab
              app.prefs.look = 'office'
              app.instance.constructor.applyTheme()
              for (const tab of [
                'home',
                'layout',
                'file',
                'notes',
                'insert',
                'torah',
                'view',
                'headings',
                'review',
                'references'
              ]) {
                app.prefs.ribbonTab = tab
                app.prefs.ribbonCollapsed = false
                app.emit('ribbon')
                const el = document.querySelector('.ribbon')
                el.scrollLeft = 0
                data.push({
                  version,
                  width,
                  lab,
                  tab,
                  overflow: el.scrollWidth - el.clientWidth,
                  clipped:
                    (tab === 'home' || tab === 'layout') &&
                    [...el.querySelectorAll(tab === 'home' ? '.om-actions button' : '.om-measures input')].some(
                      item => {
                        const frame = el.getBoundingClientRect(),
                          rect = item.getBoundingClientRect()
                        return (
                          !item.offsetWidth ||
                          rect.top < frame.top - 1 ||
                          rect.bottom > frame.bottom + 1 ||
                          rect.left < frame.left - 1 ||
                          rect.right > frame.right + 1
                        )
                      }
                    ),
                  folded: [...el.querySelectorAll('.ribbon-folded')].map(g => g.dataset.g),
                  offscreen: [...el.querySelectorAll('.rgroup')]
                    .filter(g => g.getBoundingClientRect().left < 0)
                    .map(g => g.dataset.g),
                  direct: !!el.querySelector('[data-cmd=cols_2]')?.offsetWidth
                })
              }
            }
            return data
          },
          { version, width }
        )
        results.push(...data)
        fs.writeFileSync('evidence/matrix.json', JSON.stringify({ results, errors }, null, 1))
        console.log(version, width)
      }
      await p.close()
    }
    assert.equal(results.length, 140)
    assert.deepEqual(errors, [])
    assert.deepEqual(
      results.filter(row => row.overflow || row.clipped || row.offscreen.length),
      []
    )
    assert.equal(results.filter(row => row.tab === 'layout' && row.direct).length, 14)
  } finally {
    await browser.close()
  }
})()
