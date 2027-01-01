// @ts-check
// קובץ הגיבוי הנייד (‎.kybackup): JSON אחד, שכל גרסה בו בשורה משלה.
// גיבוי עם תמונות רבות ארוך ממחרוזת אחת שהדפדפן מסוגל להחזיק, ולכן הוא נכתב בחלקים, ונקרא שורה אחר שורה
const HEAD = '"books":['
const WHOLE = 200 * 1024 * 1024 // עד כאן הקובץ נקרא בבת אחת, וכך נקראים גם גיבויים מגרסאות קודמות

const TYPE = 'application/json;charset=utf-8'

export class LibraryWriter {
  /** @param {(part: Blob) => any} [write] לאן נכתב כל חלק; בלעדיו הכול נאסף ל־result */
  constructor(write) {
    this.date = new Date().toISOString()
    this.count = 0
    this.result = new Blob([], { type: TYPE })
    this.write = write || (part => (this.result = new Blob([this.result, part], { type: TYPE })))
  }
  async start() {
    await this.write(new Blob([`{"format":"ktav-library","version":1,"date":"${this.date}",${HEAD}\n`]))
  }
  /** @param {string} json החיבור @param {AsyncIterable<any> | any[]} versions */
  async add(json, versions) {
    await this.write(new Blob([this.count++ ? ',\n' : '', '{"json":', JSON.stringify(json), ',"versions":[\n']))
    let first = true
    for await (const { json, label, time } of versions) {
      await this.write(new Blob([first ? '' : ',\n', JSON.stringify({ json, label, time })]))
      first = false
    }
    await this.write(new Blob(['\n]}']))
  }
  async end() {
    await this.write(new Blob(['\n]}']))
  }
}

/** הדפדפן מגביל את הזיכרון לקבצים כאלה, וקובץ שחרג ממנו נוצר לכאורה אבל אי אפשר לקרוא אותו @param {Blob} blob */
export const readable = blob =>
  blob
    .slice(-1)
    .arrayBuffer()
    .then(
      b => b.byteLength === 1,
      () => false
    )

/** @param {Blob} file @returns {AsyncGenerator<string>} */
async function* linesOf(file) {
  const reader = file.stream().pipeThrough(new TextDecoderStream()).getReader()
  let rest = []
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    const lines = value.split('\n')
    for (const line of lines.slice(0, -1)) {
      yield [...rest, line].join('')
      rest = []
    }
    rest.push(lines.at(-1))
  }
  yield rest.join('')
}

/** @param {Blob} file @param {number} [whole] @returns {Promise<any>} כמו JSON.parse על הקובץ כולו */
export async function readLibrary(file, whole = WHOLE) {
  const head = (await file.slice(0, 300).text()).split('\n')[0]
  if (file.size <= whole || !head.endsWith(HEAD)) return JSON.parse(await file.text())
  const library = JSON.parse(head + ']}')
  let book = null
  for await (const line of linesOf(file)) {
    const text = line.replace(/,$/, '')
    if (line === head || text === '') continue
    if (text === ']}') {
      if (!book) return library // סוף הקובץ
      library.books.push(book)
      book = null
    } else if (book) book.versions.push(JSON.parse(text))
    else book = JSON.parse(text + ']}')
  }
  throw Error('קובץ הגיבוי קטוע.')
}
