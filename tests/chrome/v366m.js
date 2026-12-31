// תפריט עם תפריטי משנה שנפתחים לצד הפריט: במעבר העכבר, במקלדת, ובחירה בתוכו
const { menu, closeMenu } = await import('ky/src/ui/dom.js')
const wait = ms => new Promise(r => setTimeout(r, ms))
const o = {}
let ran = ''
const anchor = { x: 700, y: 200 }
const open = () =>
  menu(anchor, [
    { label: 'ראשון', run: () => (ran = 'first') },
    {
      label: 'עיצוב',
      sub: [{ label: 'מודגש', run: () => (ran = 'bold') }, '-', { label: 'נטוי', run: () => (ran = 'italic') }]
    },
    { label: 'אחרון', run: () => (ran = 'last') }
  ])
open()
const rowOf = t => [...document.querySelectorAll('.menu .mi')].find(r => r.textContent.startsWith(t))
const hover = r => r.dispatchEvent(new MouseEvent('mouseenter'))
hover(rowOf('עיצוב'))
await wait(350)
const subs = () => document.querySelectorAll('.menu.msub')
o.hoverOpens = subs().length === 1 && rowOf('עיצוב').classList.contains('open')
const sr = subs()[0]?.getBoundingClientRect(),
  pr = rowOf('עיצוב').getBoundingClientRect()
o.besideLeft = sr && sr.right <= pr.left + 4
hover(rowOf('אחרון'))
await wait(350)
o.leaveCloses = subs().length === 0
// לחיצה בתוך תפריט המשנה מריצה וסוגרת הכל
hover(rowOf('עיצוב'))
await wait(350)
rowOf('נטוי').click()
o.subRun = ran === 'italic' && document.querySelectorAll('.menu').length === 0
// מקלדת: חץ שמאלה פותח ומתמקד, חץ ימינה חוזר
open()
const key = k => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }))
key('ArrowDown')
key('ArrowLeft')
o.keyOpen = document.activeElement?.textContent === 'מודגש'
key('ArrowRight')
o.keyBack = subs().length === 0 && document.activeElement?.textContent.startsWith('עיצוב')
key('Enter')
o.afterEnter = document.activeElement?.textContent
key('Enter')
o.keyRun = ran === 'bold'
closeMenu()
return o
