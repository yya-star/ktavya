// כתיבה לקובץ שנבדקת לפני ההחלפה ואחריה
import { readText } from './fileops/slices.js'

// הדפדפן כותב לקובץ זמני עד הסגירה. גם המפעיל בודק את הקובץ שוב רגע לפני ההחלפה.
export async function writeVerified(handle, blob, expected, check, verify) {
  const w = handle.disk ? await handle.createWritable(expected) : await handle.createWritable()
  try {
    await check()
    await w.write(blob)
    // DiskHandle performs its compare-and-replace in the host. Browser
    // streams (also across realms) stage writes until close, so recheck first.
    if (!handle.disk && typeof w.abort === 'function') await check()
    await w.close()
  } catch (e) {
    try {
      await w.abort?.()
    } catch {}
    throw e
  }
  const file = await handle.getFile()
  if (!(await verify(file))) throw new Error('האימות נכשל: התוכן שנקרא מהקובץ שונה מהתוכן שנכתב')
  return file
}

/** blob – אותו טקסט, כשהוא כבר מוכן */
export async function writeHandle(
  handle,
  text,
  expected = null,
  check = async () => {},
  blob = new Blob([text], { type: 'application/json' })
) {
  await writeVerified(handle, blob, expected, check, async file => (await readText(file)) === text)
  return true
}
