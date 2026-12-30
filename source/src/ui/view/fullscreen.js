// @ts-check
// מסך מלא: בלי מסגרת הדפדפן ובלי הסרגלים. Esc (של הדפדפן) או הפקודה שוב – חזרה למצב הקודם
let addedFocus = false

const focused = () => document.body.classList.contains('focus')
export const isFullScreen = () => !!document.fullscreenElement

/** @param {boolean} on @returns {Promise<boolean>} false – הדפדפן לא מאפשר */
export async function setFullScreen(on) {
  if (on === isFullScreen()) return true
  try {
    await (on ? document.documentElement.requestFullscreen() : document.exitFullscreen())
    return true
  } catch {
    return false
  }
}

export async function toggleFullScreen() {
  if (isFullScreen()) return setFullScreen(false)
  if (!focused()) {
    addedFocus = true
    document.body.classList.add('focus')
  }
  return setFullScreen(true)
}

document.addEventListener('fullscreenchange', () => {
  if (isFullScreen() || !addedFocus) return
  addedFocus = false
  document.body.classList.remove('focus')
})
