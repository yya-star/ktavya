import { userPrefs } from '../../../ctx/prefs.js'
import { events } from '../../../ctx/events.js'

export function setNotesSide(side) {
  userPrefs.prefs.notesSide = side
  userPrefs.savePrefs()
  events.emit('ribbon')
}
export const notesSideItem = () =>
  userPrefs.prefs.notesSide === 'right'
    ? { label: 'כפתורי הביאורים במקומם הרגיל (שמאל)', run: () => setNotesSide('left') }
    : { label: 'כפתורי הביאורים בצד ימין של הסרגל', run: () => setNotesSide('right') }
