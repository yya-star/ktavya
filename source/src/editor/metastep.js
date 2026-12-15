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
