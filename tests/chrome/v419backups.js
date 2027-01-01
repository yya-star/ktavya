// אילו גיבויים אוטומטיים נשארים אחרי שנים של עבודה, בשני מקומות האחסון: השרת המקומי ומסד הנתונים של הדפדפן
const { driveStore } = await import('ky/src/io/disk.js')
const { store } = await import('ky/src/io/storage.js')
const RealDate = Date,
  originalFetch = window.fetch,
  MINUTE = 60 * 1000,
  DAY = 24 * 60 * MINUTE
let now = 0
class TestDate extends RealDate {
  constructor(...a) {
    super(...(a.length ? a : [now]))
  }
  static now() {
    return now
  }
}
const db = new Map()
const kv = async (path, opts) => {
  const { keys, key, value, prefix, items } = JSON.parse(opts.body)
  let out = {}
  if (path.endsWith('/load')) out = Object.fromEntries([...db].filter(([k]) => k.startsWith(prefix)))
  else if (path.endsWith('/del')) keys.forEach(k => db.delete(k))
  else for (const [k, v] of Object.entries(items || { [key]: value })) db.set(k, v)
  return new Response(JSON.stringify(out))
}
// שלוש שנים: גיבוי בכל עשרה ימים, ואז 40 ימים רצופים עם שלושה ביום, ויום אחד עם 20 בכל עשר דקות
const end = new RealDate(2026, 5, 20, 20).getTime(),
  times = []
for (let d = 1095; d > 40; d -= 10) times.push(end - d * DAY)
for (let d = 40; d >= 1; d--) for (const h of [8, 4, 0]) times.push(end - d * DAY - h * 60 * MINUTE)
for (let i = 19; i >= 0; i--) times.push(end - i * 10 * MINUTE)

async function run(where) {
  const id = 'backups' + RealDate.now()
  now = times[0] - 5 * DAY
  await where.addVersion(id, 'ידנית', '{"m":1}', 'manual')
  for (const t of times) {
    now = t
    await where.addVersion(id, 'גיבוי אוטומטי', JSON.stringify({ t }), 'auto')
  }
  const all = await where.versionIndex(id),
    auto = all.filter(v => v.kind === 'auto').map(v => new RealDate(v.time).getTime()),
    day = t => new RealDate(t).toDateString(),
    month = t => day(t).replace(/^\w+ (\w+) \d+/, '$1'),
    lastOf = by => [...new Map(times.map(t => [by(t), t])).values()]
  for (const v of all) await where.deleteVersion?.(v.vid)
  return {
    made: times.length,
    kept: auto.length,
    last15: times.slice(-15).every(t => auto.includes(t)),
    lastOf30Days: lastOf(day)
      .slice(-30)
      .every(t => auto.includes(t)),
    everyMonth: lastOf(month).every(t => auto.includes(t)),
    first: auto.includes(times[0]),
    manual: all.length - auto.length
  }
}
try {
  window.Date = TestDate
  const browser = await run(store)
  window.fetch = kv
  return { browser, server: await run(driveStore) }
} finally {
  window.Date = RealDate
  window.fetch = originalFetch
}
