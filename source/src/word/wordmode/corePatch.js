// @ts-check
// מאפייני הקובץ בשמירה של מסמך Word: רק מה שהשתנה ברושם נכתב (מחבר, נושא..., וסימון כסופי)
import { strToU8 } from 'fflate'
import { markFinal, patchCore } from '../../io/docxcore.js'

const CORE = 'docProps/core.xml'
/** @param {{ files: Record<string, Uint8Array>, text: (name: string) => string | null, meta: any }} o files משתנה במקום */
export function patchProps({ files, text, meta }) {
  const was = meta.word.props
  // טיוטה מגרסה קודמת לא זוכרת מה היה בקובץ, ולכן לא נוגעים בו
  if (!was) return
  const core = text(CORE),
    next = core && patchCore(core, meta, was)
  if (next && next !== core) files[CORE] = strToU8(next)
  if (!!was.final !== !!meta.settings.final)
    markFinal(text, (name, xml) => (files[name] = strToU8(xml)), !!meta.settings.final)
}
