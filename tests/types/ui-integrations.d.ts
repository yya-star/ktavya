// Interfaces used by Roshem for the bundled browser libraries and the desktop launcher.
interface Window {
  __kyOpen?: { b64: string; name?: string } | null
  __kyInbox?: Array<{ id: string; t?: number; word?: boolean }> | null
}

declare module 'fuse' {
  export default class Fuse<T> {
    constructor(
      items: T[],
      options: {
        keys: Array<{ name: keyof T; weight: number }>
        threshold: number
        ignoreLocation: boolean
        minMatchCharLength: number
      }
    )
    search(term: string, options: { limit: number }): Array<{ item: T }>
  }
}

declare module 'floating-ui' {
  interface Middleware {
    name: string
  }
  export function flip(options: { padding: number }): Middleware
  export function shift(options: { padding: number }): Middleware
  export function offset(gap: number): Middleware
  export function size(options: { padding: number; apply(position: { availableHeight: number }): void }): Middleware
  export function computePosition(
    anchor: Element | { getBoundingClientRect(): DOMRectReadOnly },
    floating: HTMLElement,
    options: { strategy: 'fixed' | 'absolute'; placement: string; middleware: Middleware[] }
  ): Promise<{ x: number; y: number }>
}

declare module 'sortablejs' {
  interface Sortable {
    default?: Sortable
    create(
      list: HTMLElement,
      options: {
        onEnd(event: { oldDraggableIndex: number; newDraggableIndex: number }): void
        [key: string]: unknown
      }
    ): { destroy(): void }
  }
  const sortable: Sortable
  export default sortable
}

declare module 'moveable' {
  interface MoveableConstructor {
    default?: MoveableConstructor
    new (
      container: HTMLElement,
      options: Record<string, unknown>
    ): {
      target: Element | null
      elementGuidelines: Element[]
      updateRect(): void
      destroy(): void
    }
  }
  const moveable: MoveableConstructor
  export default moveable
}
