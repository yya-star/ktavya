// @ts-check
// "טקסט מקובץ" (כמו הוספה › אובייקט ב־Word): התוכן של קובץ נכנס במקום הסמן, עם ההערות שלו. סוג הערה וסגנון טקסט שאין
// כאן עוברים כמו בהדבקה מחיבור אחר, ובתוך הערה נכנס הטקסט בלבד, שורה אחרי שורה.
import { Fragment, Slice } from 'prosemirror-model'
import { docState } from '../ctx/doc.js'
import { services } from '../ctx/services.js'
import { canWrite, commit } from '../commands/transaction.js'
import { V } from '../commands/registry.js'
import { editorHooks } from '../ctx/editor.js'
import { PasteFilters } from '../editor/paste.js'
import { carryOver } from '../editor/pastecarry.js'
import { forCell, insertSlice } from '../editor/pastecells.js'
import { READABLE, readContent } from '../io/fileops/foreign.js'
import { pickFileInput } from '../io/storage.js'

/** @param {any} view @param {{ doc: any, systems: any[] | null, textStyles: any, sources?: any[] }} content */
export function insertContent(view, { doc, systems, textStyles, sources }) {
  const { meta } = docState
  // מעבר מקטע שייך לעימוד של הקובץ השני
  const blocks = doc.children.filter(n => n.type.name !== 'section_break')
  const { $from, empty } = view.state.selection
  // בפסקה ריקה הקובץ מחליף אותה; באמצע פסקה – הפסקה הראשונה והאחרונה מתחברות לטקסט שמסביב, כמו ב־Word
  const inside = !(empty && !$from.parent.content.size) && blocks[0]?.isTextblock && blocks.at(-1)?.isTextblock
  let slice = new Slice(Fragment.from(blocks), inside ? 1 : 0, inside ? 1 : 0)
  if (view.state.doc.inlineContent)
    slice = PasteFilters.stripNotes(PasteFilters.forNote(new Slice(Fragment.from(blocks), 1, 1), view))
  const own = PasteFilters.textStyleMap(slice, meta, textStyles)
  // בלי doc: מזהים חדשים לכל בלוק והערה, והערות המגיה של הקובץ השני לא עוברות
  slice = PasteFilters.regenIds(slice, null, meta.systems, own, systems)
  if (carryOver(slice.content, meta, { sources })) queueMicrotask(() => editorHooks.metaChanged?.())
  const { tr } = view.state
  if (slice.openStart || view.state.doc.inlineContent || forCell(tr, slice)) insertSlice(tr, slice)
  else {
    const at =
      $from.depth && !$from.parent.content.size ? [$from.before(), $from.after()] : [$from.pos, view.state.selection.to]
    tr.replaceRange(at[0], at[1], slice)
  }
  if (!tr.docChanged) return false
  commit(view, tr.setMeta('paste', true))
  return true
}

export async function insertFromFile(picked) {
  const view = V(),
    { tab } = docState
  if (!canWrite(view)) return services.toast('אי אפשר להוסיף כאן טקסט')
  const file = picked || (await pickFileInput(READABLE))
  if (!file) return
  let content
  try {
    content = await readContent(file)
  } catch (e) {
    services.logError?.(e, 'insert file')
    return services.toast('לא ניתן לקרוא את "' + file.name + '": ' + /** @type {Error} */ (e).message)
  }
  if (!content) return
  if (docState.tab !== tab || !canWrite(view)) return services.toast('החיבור התחלף. עמדו במקום הרצוי ונסו שוב.')
  if (insertContent(view, content)) services.toast('נוסף הטקסט של "' + file.name + '" (Ctrl+Z מבטל)')
  else services.toast('אי אפשר להוסיף כאן את התוכן של הקובץ')
}
