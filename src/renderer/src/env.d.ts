import type { HoyoBridgeAPI } from '../../shared/types'

declare global {
  interface Window {
    hoyoAPI: HoyoBridgeAPI
  }
}

export {}
