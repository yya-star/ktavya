// Load the same ES modules that the offline application imports, without a browser.
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { execFileSync } = require('node:child_process')
const os = require('node:os')

async function buildModules() {
  const source = path.resolve(__dirname, '../../source')
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'roshem-ux-'))
  try {
    const output = path.join(tmp, 'app.html')
    execFileSync(process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3'), [
      path.join(source, 'build.py'),
      output
    ])
    const html = fs.readFileSync(output, 'utf8')
    const imports = JSON.parse(html.split('<script type="importmap">')[1].split('</script>')[0]).imports
    global.window = global
    global.matchMedia = () => ({ matches: false })
    global.addEventListener = () => {}
    global.localStorage = { getItem: () => null }
    vm.runInThisContext(fs.readFileSync(path.join(source, 'vendor/runtime.js'), 'utf8'))
    global.document = {
      createElement: () => ({ style: {}, setAttribute() {}, addEventListener() {} }),
      addEventListener() {},
      querySelector: () => null
    }
    const mods = new Map(
      Object.entries(imports).map(([name, url]) => [
        name,
        new vm.SourceTextModule(Buffer.from(url.split(',')[1], 'base64').toString(), { identifier: name })
      ])
    )
    const module = async name => {
      const item = mods.get('ky/src/' + name + '.js')
      if (item.status === 'unlinked') await item.link(key => mods.get(key))
      await item.evaluate()
      return item.namespace
    }
    return { module, mods }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}
module.exports = { buildModules }
