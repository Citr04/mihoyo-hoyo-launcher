import fs from 'fs'
import path from 'path'
import type { AppSettings, Region } from '../../shared/types'

const DEFAULT_PINNED_REGIONS: Record<string, Region> = {
  hk4e: 'os', // 原神默认国际服
  hkrpg: 'cn', // 崩坏：星穹铁道默认国服
  nap: 'cn', // 绝区零默认国服
  bh3: 'cn' // 崩坏3默认国服
}

export function getDefaultRegionForFranchise(franchiseKey: string): Region {
  return DEFAULT_PINNED_REGIONS[franchiseKey] ?? 'cn'
}

export function makeInstallKey(franchiseKey: string, region: Region): string {
  return `${franchiseKey}:${region}`
}

export class ConfigStore {
  private readonly filePath: string
  private data: AppSettings

  constructor(configFilePath: string) {
    this.filePath = configFilePath
    this.data = this.load()
  }

  private load(): AppSettings {
    const fallback: AppSettings = {
      pinnedRegions: { ...DEFAULT_PINNED_REGIONS },
      installPaths: {},
      selectedVoicePacks: {},
      downloadConcurrency: 6
    }

    try {
      if (!fs.existsSync(this.filePath)) {
        return fallback
      }
      const raw = fs.readFileSync(this.filePath, 'utf-8')
      const parsed = JSON.parse(raw) as Partial<AppSettings>
      return {
        pinnedRegions: {
          ...DEFAULT_PINNED_REGIONS,
          ...(parsed.pinnedRegions ?? {})
        },
        installPaths: { ...(parsed.installPaths ?? {}) },
        selectedVoicePacks: { ...(parsed.selectedVoicePacks ?? {}) },
        downloadConcurrency:
          typeof parsed.downloadConcurrency === 'number' && parsed.downloadConcurrency >= 1
            ? Math.min(16, Math.floor(parsed.downloadConcurrency))
            : 6
      }
    } catch {
      return fallback
    }
  }

  private save(): void {
    const dir = path.dirname(this.filePath)
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
    }
    fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf-8')
  }

  getAll(): AppSettings {
    return {
      pinnedRegions: { ...this.data.pinnedRegions },
      installPaths: { ...this.data.installPaths },
      selectedVoicePacks: { ...this.data.selectedVoicePacks },
      downloadConcurrency: this.data.downloadConcurrency
    }
  }

  getPinnedRegion(franchiseKey: string, availableRegions?: Region[]): Region {
    const pinned = this.data.pinnedRegions[franchiseKey] ?? getDefaultRegionForFranchise(franchiseKey)
    if (availableRegions && availableRegions.length > 0 && !availableRegions.includes(pinned)) {
      return availableRegions[0]
    }
    return pinned
  }

  setPinnedRegion(franchiseKey: string, region: Region): void {
    this.data.pinnedRegions[franchiseKey] = region
    this.save()
  }

  getInstallPath(franchiseKey: string, region: Region): string | null {
    return this.data.installPaths[makeInstallKey(franchiseKey, region)] ?? null
  }

  setInstallPath(franchiseKey: string, region: Region, installPath: string | null): void {
    const key = makeInstallKey(franchiseKey, region)
    if (installPath) {
      this.data.installPaths[key] = installPath
    } else {
      delete this.data.installPaths[key]
    }
    this.save()
  }

  getVoicePacks(franchiseKey: string, region: Region): string[] {
    const key = makeInstallKey(franchiseKey, region)
    const saved = this.data.selectedVoicePacks[key]
    if (saved && saved.length > 0) {
      return saved
    }
    return ['zh-cn']
  }

  setVoicePacks(franchiseKey: string, region: Region, voicePacks: string[]): void {
    const key = makeInstallKey(franchiseKey, region)
    this.data.selectedVoicePacks[key] = voicePacks.length > 0 ? voicePacks : ['zh-cn']
    this.save()
  }

  getDownloadConcurrency(): number {
    return this.data.downloadConcurrency
  }
}
