// Opens a prepared lab folder in Chrome without a window and saves report.json (and a picture of a page) in it.
// Usage: node run.js <folder> [page]      CHROME and PUPPETEER may point to other places.
const http = require('http')
const fs = require('fs')
const path = require('path')
const puppeteer = require(
  process.env.PUPPETEER || path.join(__dirname, '../../tests/chrome/node_modules/puppeteer-core')
)
const folder = path.resolve(process.argv[2])
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png'
}
let done
const reported = new Promise(resolve => (done = resolve))
const server = http.createServer((ask, answer) => {
  const name = decodeURIComponent(new URL(ask.url, 'http://lab').pathname)
  if (name === '/report') {
    const parts = []
    ask.on('data', part => parts.push(part)).on('end', () => (answer.end(), done(Buffer.concat(parts))))
    return
  }
  const file = path.join(folder, name === '/' ? 'index.html' : name)
  if (!file.startsWith(folder) || !fs.existsSync(file)) return answer.writeHead(404).end()
  answer.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' })
  fs.createReadStream(file).pipe(answer)
})
server.listen(0, '127.0.0.1', async () => {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args: ['--enable-precise-memory-info']
  })
  const page = await browser.newPage()
  await page.setViewport({ width: 1700, height: 1250 })
  const failed = new Promise(resolve => {
    page.on('pageerror', e => resolve('page error: ' + (e.stack || e)))
    setTimeout(() => resolve('no report after 60 seconds'), 60000).unref()
  })
  page.on('console', m => m.type() === 'error' && console.error(m.text()))
  await page.goto(`http://127.0.0.1:${server.address().port}/`)
  const result = await Promise.race([reported, failed])
  if (typeof result === 'string') {
    console.error(result)
    process.exitCode = 1
  } else {
    fs.writeFileSync(path.join(folder, 'report.json'), result)
    const pair = (await page.$$('.pair'))[+process.argv[3] || 0]
    if (pair) await pair.screenshot({ path: path.join(folder, 'pair.png') })
  }
  await browser.close()
  server.close()
})
