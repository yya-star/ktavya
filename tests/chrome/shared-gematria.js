// הספרייה המשותפת לקריאת מספר עברי, ב־Node בלבד: בלי דפדפן ובלי עורך
const path = require('path'),
  { pathToFileURL } = require('url')
const shared = path.join(__dirname, '..', '..', 'source', 'src', 'shared', 'gematria.js')
;(async () => {
  const { parseGematria, readGematria, writeGematria, reorderNumber, NUMBER_REORDER } = await import(
    pathToFileURL(shared).href
  )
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
    // כל צירוף מוחלף נקרא כמו המקורי, גם אחרי אותיות אחרות ועם גרשיים
    reordered: NUMBER_REORDER.map(([plain, swapped]) =>
      [plain, swapped, 'ת' + swapped, 'ה׳ת' + swapped.slice(0, -1) + '״' + swapped.slice(-1)].map(readGematria)
    ),
    // סדר אותיות אחר של אותו מספר אינו מספר
    notNumbers: ['עבר', 'בער', 'חרצ', 'דמש', 'מדש', 'ערג', 'עבת'].map(readGematria)
  }
  const broken = []
  for (let n = 1; n < 6000; n++) {
    // אלפים עגולים נכתבים בגרש בלבד, ונקראים כאות אחת
    if (n % 1000 === 0) continue
    const s = writeGematria(n)
    const swapped = writeGematria(n, reorderNumber)
    if ([s, swapped].some(x => parseGematria(x) !== n || readGematria(x) !== n)) broken.push(n)
  }
  o.roundTrip = broken.slice(0, 10)
  console.log(JSON.stringify(o, null, 1))
})()
