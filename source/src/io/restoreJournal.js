// @ts-check
import { hashString, newId } from '../util.js'
import { sha256 } from './fileops/content.js'
import { versionSummary } from './versionHistory.js'

// לכל גיבוי שנקטע יש מרחב מזהים קבוע. תוכן הספרים נשאר בקובץ שהמשתמש בחר.
/** @param {any} api @param {ArrayBuffer | Uint8Array} file תוכן הקובץ @param {number} count */
export async function prepareRestore(api, file, count) {
  const digest = await sha256(file)
  if (!digest) throw Error('לא ניתן לזהות את קובץ הגיבוי בבטחה.')
  const key = 'restore/' + digest
  const raw = (await api('/api/kv/get', { keys: [key] }))[key]
  const state =
    raw === undefined
      ? {
          done: 0,
          ids: Array.from({ length: count }, () => newId('d')),
          time: new Date().toISOString(),
          base: 4000000000000000 + Math.floor(Math.random() * 1000000000000000)
        }
      : JSON.parse(raw)
  if (
    !state ||
    !Array.isArray(state.ids) ||
    state.ids.length !== count ||
    state.ids.some(id => typeof id !== 'string' || !/^d[a-z0-9]+$/.test(id)) ||
    new Set(state.ids).size !== count ||
    !Number.isSafeInteger(state.done) ||
    state.done < 0 ||
    state.done > count ||
    !Number.isSafeInteger(state.base) ||
    state.base < 4000000000000000 ||
    state.base >= 5000000000000000 ||
    !Number.isFinite(Date.parse(state.time))
  )
    throw Error('יומן השחזור אינו תקין.')
  const save = () => api('/api/kv/put', { key, value: JSON.stringify(state) })
  return {
    ids: state.ids,
    resuming: raw !== undefined,
    async run(store, entries) {
      if (entries.length !== count || entries.some(({ draft }, i) => draft.docId !== state.ids[i]))
        throw Error('יומן השחזור אינו תקין.')
      const opened = []
      let vid = state.base
      try {
        if (raw === undefined) await save()
        for (const [i, entry] of entries.entries()) {
          const { draft, versions } = entry
          if (i < state.done) {
            vid += versions.length
            continue
          }
          const docId = draft.docId
          // ייתכן שכתיבת הטיוטה הצליחה עוד לפני שמירת ההתקדמות, ומאז נערכה.
          if (!(await store.getDraft(docId))) {
            await store.putDraft(draft)
            opened.push(entry)
          }
          for (const v of versions) {
            vid++
            const versionKey = 'v/' + vid
            const existing = (await api('/api/kv/get', { keys: [versionKey] }))[versionKey]
            let rec
            if (existing !== undefined) {
              rec = JSON.parse(existing)
              if (rec?.docId !== docId || rec.vid !== vid || rec.json !== v.json) throw Error('מזהה גרסה נמצא בשימוש.')
            } else {
              rec = {
                vid,
                docId,
                json: v.json,
                kind: 'restored',
                time: v.time || state.time,
                label: v.label,
                size: v.json.length,
                hash: hashString(v.json)
              }
              await api('/api/kv/put', { key: versionKey, value: JSON.stringify(rec) })
            }
            // קודם תוכן ורק אחריו אינדקס, כדי שגרסה חלקית לא תוצג למשתמש.
            await api('/api/kv/put', { key: 'vi/' + docId + '/' + vid, value: JSON.stringify(versionSummary(rec)) })
          }
          state.done = i + 1
          await save()
        }
        await api('/api/kv/del', { keys: [key] })
        return opened
      } catch (err) {
        throw new Error(
          'חיבורים שהושלמו: ' + state.done + ' מתוך ' + count + '. ' + 'להמשך השחזור בחרו שוב באותו קובץ גיבוי.',
          { cause: err }
        )
      }
    }
  }
}
