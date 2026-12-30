// @ts-check
import { StepMap } from 'prosemirror-transform'
// Metadata shares the same undo stack as writing. Its position map is empty:
// a page-size or section-style change never moves a character or an anchor.
export class MetadataStep {
  constructor(before, after) {
    this.before = before
    this.after = after
  }
  apply(doc) {
    return { doc, failed: null }
  }
  invert() {
    return new MetadataStep(this.after, this.before)
  }
  map() {
    return this
  }
  merge() {
    return null
  }
  getMap() {
    return StepMap.empty
  }
}

/** מחליף את תוכן ההגדרות של החיבור באותו אובייקט @param {any} meta @param {string} json */
export function adoptMeta(meta, json) {
  const next = JSON.parse(json)
  for (const key of Object.keys(meta)) if (!Object.hasOwn(next, key)) delete meta[key]
  Object.assign(meta, next)
}
