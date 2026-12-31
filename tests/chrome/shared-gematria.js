// הספרייה המשותפת לקריאת מספר עברי, ב־Node בלבד: בלי דפדפן ובלי עורך
const path = require('path'),
  { pathToFileURL } = require('url')
const shared = path.join(__dirname, '..', '..', 'source', 'src', 'shared', 'gematria.js')
;(async () => {
  const { parseGematria, readGematria, writeGematria } = await import(pathToFileURL(shared).href)
  const words = [
    'א',
    'טו',
    'טז',
    'יא',
    'כ',
    'ך',
    'תשפ״ז',
    "ה'תשפ״ז",
    'ה׳תשפ״ז',
    'י״ה',
    'אב',
    'על',
    'יה',
    'ערב',
    'רעב',
    '',
    'abc'
  ]
  const o = {
    lenient: Object.fromEntries(words.map(w => [w, parseGematria(w)])),
    strict: Object.fromEntries(words.map(w => [w, readGematria(w)])),
    // כשהכתיב הרגיל הוא ערב ולא רעב
    reordered: ['ערב', 'רעב'].map(w => readGematria(w, s => (s === 'רעב' ? 'ערב' : s)))
  }
  const broken = []
  for (let n = 1; n < 6000; n++) {
    // אלפים עגולים נכתבים בגרש בלבד, ונקראים כאות אחת
    if (n % 1000 === 0) continue
    const s = writeGematria(n)
    if (parseGematria(s) !== n || readGematria(s) !== n) broken.push(n)
  }
  o.roundTrip = broken.slice(0, 10)
  console.log(JSON.stringify(o, null, 1))
})()
