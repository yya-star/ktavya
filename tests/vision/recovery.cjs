const assert = require('node:assert/strict')
require('./open.cjs')(async page => {
  const checks = await page.evaluate(async () => {
    const F = await import('ky/src/io/fileops.js')
    const { docState: D } = await import('ky/src/ctx/doc.js')
    const { store } = await import('ky/src/io/storage.js')
    const { ls, disk } = await import('ky/src/io/disk.js')
    const { newDocMeta } = await import('ky/src/doc/model.js')
    const { userPrefs } = await import('ky/src/ctx/prefs.js')
    const { userTemplates } = await import('ky/src/io/fileops/templates.js')
    const a = D.tab
    await F.saveDraft(a)
    const b = F.addTab(F.makeTab(F.emptyDoc('ב'), newDocMeta()), false, false)
    const oldPut = store.putDraft,
      oldVersion = store.addVersion
    const key = 'ktav-studio-last-edit-' + a.docId
    const out = {}
    const fail = async () => {
      throw Error('simulated write failure')
    }
    try {
      a.dirty = true
      store.putDraft = record => (record.docId === a.docId ? fail() : oldPut.call(store, record))
      const result = await F.saveDraft(a)
      await F.saveDraft(b)
      out.isolated =
        result === false &&
        !!a.draftDirty &&
        !!a.draftError &&
        !b.draftError &&
        !!document.querySelector('.savestate.err')
      out.emergency = !!F.readJournal(a.docId)?.json
      const close = F.closeTab(a)
      for (let i = 0; i < 50; i++) {
        const discard = [...document.querySelectorAll('.dlg button')].find(el => el.textContent === 'סגירה בלי לשמור')
        if (discard) {
          discard.click()
          break
        }
        await new Promise(r => setTimeout(r, 10))
      }
      const closed = await Promise.race([close, new Promise(r => setTimeout(() => r('timeout'), 300))])
      out.close = closed === false && D.tabs.includes(a)
      if (!D.tabs.includes(a)) F.addTab(a, true, false)
      store.putDraft = oldPut
      await F.saveDraft(a)
      out.retry = !a.draftDirty && !a.draftError && !F.readJournal(a.docId)
      const good = await store.getDraft(a.docId)
      const corrupt = { ...good, json: '{', modified: '2999-01-01T00:00:00.000Z' }
      ls.setItem(key, JSON.stringify(corrupt))
      out.badJournal = (await F.latestDraft(a.docId))?.json === good.json
      ls.setItem(key, JSON.stringify(good))
      await store.putDraft(corrupt)
      out.badDraft = (await F.latestDraft(a.docId))?.json === good.json
      await store.putDraft(good)
      const future = {
        ...good,
        modified: corrupt.modified,
        json: JSON.stringify({ ...JSON.parse(good.json), version: 999999 })
      }
      ls.setItem(key, JSON.stringify(future))
      out.futurePreserved = (await F.latestDraft(a.docId)).json === future.json
      ls.removeItem(key)
      const previousKeys = a._keys
      try {
        a._keys = null
        out.serialization = (await F.saveDraft(a)) === false && a.draftDirty && a.draftError
      } finally {
        a._keys = previousKeys
      }
      await F.saveDraft(a)
      let release, started
      const pending = new Promise(r => {
        started = r
      })
      store.putDraft = () =>
        new Promise(resolve => {
          release = resolve
          started()
        })
      const inFlight = F.saveDraft(a)
      await pending
      a.revision = (a.revision || 0) + 1
      a.draftDirty = true
      ls.setItem(key, JSON.stringify({ ...good, modified: '2000-01-01T00:00:00.000Z' }))
      release()
      await inFlight
      out.editWhileSaving = !!a.draftDirty && !!F.readJournal(a.docId)
      store.putDraft = oldPut
      await F.saveDraft(a)
      out.pendingCleared = !a.draftDirty && !F.readJournal(a.docId)
      a.lastAutoVersion = 0
      store.addVersion = fail
      await F.saveDraft(a)
      out.backup = !!a.backupError && !a.draftError && !a.draftDirty && a.lastAutoVersion === 0
      let count = 0
      store.addVersion = async () => {
        count++
      }
      await F.saveDraft(a)
      out.backupRetry = count === 1 && !a.backupError && a.lastAutoVersion > 0
    } finally {
      store.putDraft = oldPut
      store.addVersion = oldVersion
    }
    const oldFetch = window.fetch,
      oldSave = userPrefs.savePrefs
    try {
      disk.on = true
      userPrefs.prefs.userTemplates = [{ id: 'legacy15', name: 'עיצוב', meta: {} }]
      let saves = 0
      userPrefs.savePrefs = () => saves++
      window.fetch = fail
      userTemplates()
      await ls.flush()
      out.retainLegacy = userPrefs.prefs.userTemplates.length === 1 && saves === 0
      const writes = []
      window.fetch = async (url, opts) => {
        writes.push(JSON.parse(opts.body))
        return new Response('{"ok":true}')
      }
      ls.setItem('sync-test', 'new')
      await ls.flush()
      out.persisted =
        !!writes[0]?.items?.['ls/ktav-studio-templates'] &&
        writes[0].items['ls/sync-test'] === 'new' &&
        !userPrefs.prefs.userTemplates.length &&
        saves === 1 &&
        !disk.writeError
    } finally {
      disk.on = false
      window.fetch = oldFetch
      userPrefs.savePrefs = oldSave
    }
    const { ImageDialog } = await import('ky/src/ui/imagedlg.js')
    const { ImageFigure } = await import('ky/src/editor/figure.js')
    const { ImageView } = await import('ky/src/editor/imageview.js')
    const makeImage = () => ({
      type: { name: 'image' },
      attrs: {
        src: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==',
        natW: 0,
        natH: 0,
        width: 60
      }
    })
    let target = makeImage()
    const view = { state: { doc: { content: { size: 1 }, nodeAt: () => target } } }
    const getSize = ImageFigure.natSize,
      apply = ImageView.setAttrs
    try {
      let resolve
      ImageFigure.natSize = () =>
        new Promise(r => {
          resolve = r
        })
      const opening = ImageDialog.open(view, 0)
      F.switchTab(b)
      resolve([1, 1])
      await opening
      const dlg = () => document.querySelector('.dlg[aria-label="מאפייני תמונה"]')
      out.staleLoad = !dlg()
      if (dlg()) dlg().querySelector('button').click()
      F.switchTab(a)
      const original = target
      let writes = 0
      ImageView.setAttrs = () => {
        writes++
      }
      target.attrs.natW = target.attrs.natH = 1
      await ImageDialog.open(view, 0)
      target = makeImage()
      dlg().querySelector('.btn.pri').click()
      await Promise.resolve()
      out.staleApply = writes === 0
      target = original
      await ImageDialog.open(view, 0)
      dlg().querySelector('.btn.pri').click()
      await Promise.resolve()
      out.currentImage = writes === 1
    } finally {
      ImageFigure.natSize = getSize
      ImageView.setAttrs = apply
    }
    return out
  })
  await page.evaluate(async () => {
    const { menu } = await import('ky/src/ui/dom.js')
    menu({ x: 100, y: 100 }, [{ cls: 'mhead', label: 'קבוצה' }, '-', { label: 'ענף', sub: [{ label: 'בחירה' }] }])
    document.querySelector('.menu [aria-haspopup=menu]').focus()
  })
  await page.keyboard.press('ArrowLeft')
  checks.submenu = (await page.locator('.menu').getByText('בחירה', { exact: true }).count()) === 1
  await page.keyboard.press('ArrowRight')
  checks.returnMenu = (await page.locator('.menu [aria-haspopup=menu]').count()) === 1
  await page.keyboard.press('Escape')
  console.log(checks)
  assert.deepEqual(
    Object.keys(checks).filter(k => !checks[k]),
    []
  )
})
