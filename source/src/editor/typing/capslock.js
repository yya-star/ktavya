// @ts-check
// האם Caps Lock דלוק: הדפדפן מגלה את זה רק עם כל מקש שנלחץ. משמש את התיקון של "cAPS" (correct.js)
let on = false
document.addEventListener('keydown', e => (on = !!e.getModifierState?.('CapsLock')), true)
export const capsLockOn = () => on
