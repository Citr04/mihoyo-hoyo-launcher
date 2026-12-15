declare module 'node-7z' {
  import type { EventEmitter } from 'events'
  interface SevenOptions {
    $bin?: string
    overwrite?: 'a' | 's' | 't' | 'u'
    [key: string]: unknown
  }
  const Seven: {
    extractFull: (archive: string, output: string, options?: SevenOptions) => EventEmitter
  }
  export default Seven
}

declare module '*.png' {
  const src: string
  export default src
}

declare module '*.ico' {
  const src: string
  export default src
}
