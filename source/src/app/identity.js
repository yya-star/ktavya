// The edition's name, from identity.json (build.py puts it on the page). Another
// edition, such as an experimental one installed beside the regular program,
// shows its own name in the title bar and the window title.
const id = globalThis.KY_APP || {}

export const APP_NAME = id.name || 'רושם'
export const APP_TAGLINE = id.tagline ?? 'כתיבה שעושה רושם'
