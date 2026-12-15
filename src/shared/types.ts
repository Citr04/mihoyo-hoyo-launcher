export type Region = 'cn' | 'os'

export type GameStatus =
  | 'not_installed'
  | 'ready'
  | 'update_available'
  | 'downloading'
  | 'verifying'
  | 'running'

export interface RegionGameMeta {
  id: string
  biz: string
  name: string
  iconUrl: string
  titleIconUrl: string
  backgroundUrl: string
  themeImageUrl?: string
  videoUrl?: string
  region: Region
}

export interface LocalGameState {
  installPath: string | null
  installedVersion: string | null
  latestVersion: string | null
  preDownloadVersion: string | null
  status: GameStatus
  executablePath: string | null
}

export interface UnifiedGameEntry {
  franchiseKey: string
  displayName: string
  pinnedRegion: Region
  availableRegions: Region[]
  variants: Partial<Record<Region, RegionGameMeta>>
  localState: LocalGameState
}

export interface GameBanner {
  id: string
  imageUrl: string
  link: string
}

export interface GamePost {
  id: string
  type: string
  title: string
  link: string
  date: string
}

export interface GameSocialMedia {
  id: string
  iconUrl: string
  hoverIconUrl?: string
  link: string
  title?: string
}

export interface GameContent {
  banners: GameBanner[]
  posts: GamePost[]
  socialMedia: GameSocialMedia[]
}

export interface VoicePackOption {
  language: string
  label: string
  sizeBytes?: number
}

export interface DownloadTaskProgress {
  franchiseKey: string
  region: Region
  mode: 'install' | 'update' | 'predownload' | 'verify'
  phase:
    | 'preparing'
    | 'downloading'
    | 'verifying'
    | 'extracting'
    | 'paused'
    | 'completed'
    | 'cancelled'
    | 'error'
  downloadedBytes: number
  totalBytes: number
  speedBytesPerSec: number
  etaSeconds: number
  processedFiles: number
  totalFiles: number
  repairedFiles?: number
  currentFile?: string
  errorMessage?: string
}

export interface AppSettings {
  pinnedRegions: Record<string, Region>
  installPaths: Record<string, string>
  selectedVoicePacks: Record<string, string[]>
  downloadConcurrency: number
}

export interface HypBranchInfo {
  gameId: string
  biz: string
  main?: {
    package_id: string
    branch: string
    password: string
    tag: string
    diff_tags: string[]
    categories: Array<{
      category_id: string
      matching_field: string
    }>
  }
  pre_download?: {
    package_id: string
    branch: string
    password: string
    tag: string
    diff_tags: string[]
    categories: Array<{
      category_id: string
      matching_field: string
    }>
  }
}

export interface HypArchivePackage {
  version: string
  gamePackages: Array<{
    url: string
    md5: string
    size: number
    decompressedSize: number
  }>
  audioPackages: Array<{
    language: string
    url: string
    md5: string
    size: number
    decompressedSize: number
  }>
}

export interface HypGamePackageInfo {
  gameId: string
  biz: string
  main?: HypArchivePackage
  preDownload?: HypArchivePackage
}

export interface ScanResultItem {
  franchiseKey: string
  region: Region
  installPath: string
  installedVersion: string | null
  executablePath: string
}

export interface HoyoBridgeAPI {
  getCatalog: (forceRefresh?: boolean) => Promise<UnifiedGameEntry[]>
  getGameContent: (franchiseKey: string, region: Region) => Promise<GameContent>
  pinRegion: (franchiseKey: string, region: Region) => Promise<UnifiedGameEntry[]>
  scanLocalGames: () => Promise<{ found: ScanResultItem[]; catalog: UnifiedGameEntry[] }>
  locateGameFolder: (
    franchiseKey: string,
    region: Region
  ) => Promise<{ ok: boolean; message?: string; catalog?: UnifiedGameEntry[] }>
  chooseInstallFolder: (franchiseKey: string, region: Region) => Promise<string | null>
  clearGamePath: (franchiseKey: string, region: Region) => Promise<UnifiedGameEntry[]>
  launchGame: (
    franchiseKey: string,
    region: Region
  ) => Promise<{ ok: boolean; message?: string }>
  startDownload: (params: {
    franchiseKey: string
    region: Region
    targetDir?: string
    mode: 'install' | 'update' | 'predownload'
    voicePacks?: string[]
  }) => Promise<{ ok: boolean; message?: string }>
  verifyGameFiles: (params: {
    franchiseKey: string
    region: Region
  }) => Promise<{ ok: boolean; message?: string }>
  pauseDownload: () => Promise<void>
  resumeDownload: () => Promise<void>
  cancelDownload: () => Promise<void>
  getSettings: () => Promise<AppSettings>
  updateVoicePacks: (
    franchiseKey: string,
    region: Region,
    voicePacks: string[]
  ) => Promise<AppSettings>
  openGameFolder: (franchiseKey: string, region: Region) => Promise<void>
  openExternalUrl: (url: string) => Promise<void>
  windowMinimize: () => void
  windowClose: () => void
  onDownloadProgress: (cb: (progress: DownloadTaskProgress) => void) => () => void
  onGameRunningChanged: (
    cb: (payload: { franchiseKey: string; region: Region; running: boolean }) => void
  ) => () => void
}
