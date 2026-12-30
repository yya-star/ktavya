// @ts-check
// הפס שמעל מסמך שסומן כסופי, עם "עריכה בכל זאת" (editor/finaldoc.js)
import { docState } from '../../ctx/doc.js'
import { services } from '../../ctx/services.js'
import { events } from '../../ctx/events.js'
import { isFinal, setFinal } from '../../editor/finaldoc.js'

const MESSAGE = 'המסמך סומן כסופי: אפשר לקרוא, להעתיק ולהדפיס, אבל לא לשנות.'

/** @type {WeakMap<object, boolean>} */
const shown = new WeakMap()
function sync() {
  const { tab } = docState
  if (!tab || !!shown.get(tab) === isFinal()) return
  shown.set(tab, isFinal())
  const key = 'final:' + tab.docId
  if (!isFinal()) return services.clearAlert?.(key)
  const actions = [{ label: 'עריכה בכל זאת', run: () => setFinal(false) }]
  services.alert?.(key, MESSAGE, actions, { tab, kind: 'info' })
}

export function installFinalBar() {
  events.on('tab', sync)
  events.on('meta', sync)
}
