import type {
  GameContent,
  HypBranchInfo,
  HypGamePackageInfo,
  Region,
  RegionGameMeta,
  UnifiedGameEntry
} from '../../shared/types'
import { getDefaultRegionForFranchise } from './config-store'

export interface RegionEndpointConfig {
  region: Region
  hypApiBase: string
  downloaderApiBase: string
  launcherId: string
  language: string
  platApp: string
}

export const REGION_ENDPOINTS: Record<Region, RegionEndpointConfig> = {
  cn: {
    region: 'cn',
    hypApiBase: 'https://hyp-api.mihoyo.com/hyp/hyp-connect/api',
    downloaderApiBase: 'https://downloader-api.mihoyo.com/downloader/sophon_chunk/api',
    launcherId: 'jGHBHlcOq1',
    language: 'zh-cn',
    platApp: 'ddxf5qt290cg'
  },
  os: {
    region: 'os',
    hypApiBase: 'https://sg-hyp-api.hoyoverse.com/hyp/hyp-connect/api',
    downloaderApiBase: 'https://sg-downloader-api.hoyoverse.com/downloader/sophon_chunk/api',
    launcherId: 'VYTpXlbWo8',
    language: 'zh-cn',
    platApp: 'ddxf6vlr1reo'
  }
}

const FRANCHISE_ORDER: Record<string, number> = {
  hk4e: 1,
  hkrpg: 2,
  nap: 3,
  bh3: 4,
  nxx: 5
}

export function extractFranchiseKey(biz: string): string {
  const normalized = biz.trim().toLowerCase()
  const idx = normalized.indexOf('_')
  if (idx > 0) {
    return normalized.slice(0, idx)
  }
  return normalized
}

export function compareVersionStrings(a: string, b: string): number {
  const normalize = (v: string): string[] =>
    v
      .trim()
      .replace(/^v/i, '')
      .split(/[._-]/)
      .filter(Boolean)

  const pa = normalize(a)
  const pb = normalize(b)
  const len = Math.max(pa.length, pb.length)
  for (let i = 0; i < len; i++) {
    const sa = pa[i] ?? '0'
    const sb = pb[i] ?? '0'
    const na = /^\d+$/.test(sa) ? Number(sa) : NaN
    const nb = /^\d+$/.test(sb) ? Number(sb) : NaN
    if (!Number.isNaN(na) && !Number.isNaN(nb)) {
      if (na !== nb) return na > nb ? 1 : -1
    } else if (sa !== sb) {
      return sa.localeCompare(sb)
    }
  }
  return 0
}

export function resolveGameVersions(
  branch?: HypBranchInfo,
  pkg?: HypGamePackageInfo,
  installedVersion?: string | null
): { latestVersion: string | null; preDownloadVersion: string | null } {
  const hasSophonMain = Boolean(branch?.main?.tag)
  const latestVersion = hasSophonMain ? branch!.main!.tag : (pkg?.main?.version ?? null)

  // If the game is served by Sophon (getGameBranches), never fall back to legacy
  // getGamePackages pre_download which may contain stale historical versions.
  let preDownloadVersion = hasSophonMain
    ? (branch?.pre_download?.tag ?? null)
    : (pkg?.preDownload?.version ?? null)

  if (preDownloadVersion) {
    if (latestVersion && compareVersionStrings(preDownloadVersion, latestVersion) <= 0) {
      preDownloadVersion = null
    } else if (
      installedVersion &&
      compareVersionStrings(preDownloadVersion, installedVersion) <= 0
    ) {
      preDownloadVersion = null
    }
  }

  return { latestVersion, preDownloadVersion }
}

interface HypApiResponse<T> {
  retcode: number
  message: string
  data: T
}

interface RawGameItem {
  id: string
  biz: string
  display?: {
    name?: string
    icon?: { url?: string }
    title?: string
    background?: { url?: string }
    logo?: { url?: string }
  }
}

interface RawBasicInfoItem {
  game: { id: string; biz: string }
  backgrounds?: Array<{
    id?: string
    background?: { url?: string }
    icon?: { url?: string }
    video?: { url?: string }
    theme?: { url?: string }
  }>
}

interface RawGameContentData {
  content?: {
    banners?: Array<{
      id: string
      image?: { url?: string; link?: string }
    }>
    posts?: Array<{
      id: string
      type: string
      title: string
      link: string
      date: string
    }>
    social_media_list?: Array<{
      id: string
      icon?: { url?: string; hover_url?: string; link?: string; title?: string }
    }>
  }
}

interface RawGameBranchItem {
  game: { id: string; biz: string }
  main?: HypBranchInfo['main']
  pre_download?: HypBranchInfo['pre_download']
}

interface RawGamePackageItem {
  game: { id: string; biz: string }
  main?: {
    major?: {
      version: string
      game_pkgs?: Array<{ url: string; md5: string; size: string; decompressed_size: string }>
      audio_pkgs?: Array<{
        language: string
        url: string
        md5: string
        size: string
        decompressed_size: string
      }>
    }
  }
  pre_download?: {
    major?: {
      version: string
      game_pkgs?: Array<{ url: string; md5: string; size: string; decompressed_size: string }>
      audio_pkgs?: Array<{
        language: string
        url: string
        md5: string
        size: string
        decompressed_size: string
      }>
    }
  }
}

export type FetchFn = typeof fetch

export class HypClient {
  private readonly fetchFn: FetchFn
  private regionMetaCache: Partial<Record<Region, RegionGameMeta[]>> = {}
  private branchCache: Partial<Record<Region, Map<string, HypBranchInfo>>> = {}
  private packageCache: Partial<Record<Region, Map<string, HypGamePackageInfo>>> = {}
  private contentCache = new Map<string, GameContent>()

  constructor(fetchFn: FetchFn = fetch) {
    this.fetchFn = fetchFn
  }

  clearCache(): void {
    this.regionMetaCache = {}
    this.branchCache = {}
    this.packageCache = {}
    this.contentCache.clear()
  }

  private async requestJson<T>(url: string, timeoutMs = 12000): Promise<T> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const res = await this.fetchFn(url, {
        headers: {
          'User-Agent': 'HoYoUnifiedLauncher/1.0'
        },
        signal: controller.signal
      })
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} for ${url}`)
      }
      const json = (await res.json()) as HypApiResponse<T>
      if (json.retcode !== 0) {
        throw new Error(`HYP API error ${json.retcode}: ${json.message}`)
      }
      return json.data
    } finally {
      clearTimeout(timer)
    }
  }

  async fetchRegionGames(region: Region, forceRefresh = false): Promise<RegionGameMeta[]> {
    if (!forceRefresh && this.regionMetaCache[region]) {
      return this.regionMetaCache[region]!
    }
    const ep = REGION_ENDPOINTS[region]
    const gamesUrl = `${ep.hypApiBase}/getGames?launcher_id=${ep.launcherId}&language=${ep.language}`
    const basicUrl = `${ep.hypApiBase}/getAllGameBasicInfo?launcher_id=${ep.launcherId}&language=${ep.language}`

    const [gamesData, basicData] = await Promise.all([
      this.requestJson<{ games?: RawGameItem[] }>(gamesUrl),
      this.requestJson<{ game_info_list?: RawBasicInfoItem[] }>(basicUrl).catch(() => ({
        game_info_list: []
      }))
    ])

    const basicMap = new Map<string, RawBasicInfoItem>()
    for (const item of basicData.game_info_list ?? []) {
      basicMap.set(item.game.id, item)
    }

    const result: RegionGameMeta[] = (gamesData.games ?? []).map((g) => {
      const basic = basicMap.get(g.id)
      const firstBg = basic?.backgrounds?.[0]
      return {
        id: g.id,
        biz: g.biz,
        name: g.display?.name || g.biz,
        iconUrl: g.display?.icon?.url || '',
        titleIconUrl: g.display?.logo?.url || g.display?.icon?.url || '',
        backgroundUrl: firstBg?.background?.url || g.display?.background?.url || '',
        themeImageUrl: firstBg?.theme?.url || '',
        videoUrl: firstBg?.video?.url || '',
        region
      }
    })

    this.regionMetaCache[region] = result
    return result
  }

  async fetchRegionBranches(
    region: Region,
    forceRefresh = false
  ): Promise<Map<string, HypBranchInfo>> {
    if (!forceRefresh && this.branchCache[region]) {
      return this.branchCache[region]!
    }
    const ep = REGION_ENDPOINTS[region]
    const url = `${ep.hypApiBase}/getGameBranches?launcher_id=${ep.launcherId}`
    const data = await this.requestJson<{ game_branches?: RawGameBranchItem[] }>(url)
    const map = new Map<string, HypBranchInfo>()
    for (const item of data.game_branches ?? []) {
      map.set(item.game.id, {
        gameId: item.game.id,
        biz: item.game.biz,
        main: item.main,
        pre_download: item.pre_download
      })
    }
    this.branchCache[region] = map
    return map
  }

  async fetchRegionPackages(
    region: Region,
    forceRefresh = false
  ): Promise<Map<string, HypGamePackageInfo>> {
    if (!forceRefresh && this.packageCache[region]) {
      return this.packageCache[region]!
    }
    const ep = REGION_ENDPOINTS[region]
    const url = `${ep.hypApiBase}/getGamePackages?launcher_id=${ep.launcherId}`
    const data = await this.requestJson<{ game_packages?: RawGamePackageItem[] }>(url)
    const map = new Map<string, HypGamePackageInfo>()
    for (const item of data.game_packages ?? []) {
      const mapMajor = (major?: {
        version: string
        game_pkgs?: Array<{ url: string; md5: string; size: string; decompressed_size: string }>
        audio_pkgs?: Array<{
          language: string
          url: string
          md5: string
          size: string
          decompressed_size: string
        }>
      }) => {
        if (!major) return undefined
        return {
          version: major.version,
          gamePackages: (major.game_pkgs ?? []).map((p) => ({
            url: p.url,
            md5: p.md5,
            size: Number(p.size) || 0,
            decompressedSize: Number(p.decompressed_size) || 0
          })),
          audioPackages: (major.audio_pkgs ?? []).map((a) => ({
            language: a.language,
            url: a.url,
            md5: a.md5,
            size: Number(a.size) || 0,
            decompressedSize: Number(a.decompressed_size) || 0
          }))
        }
      }

      map.set(item.game.id, {
        gameId: item.game.id,
        biz: item.game.biz,
        main: mapMajor(item.main?.major),
        preDownload: mapMajor(item.pre_download?.major)
      })
    }
    this.packageCache[region] = map
    return map
  }

  async fetchGameContent(region: Region, gameId: string): Promise<GameContent> {
    const cacheKey = `${region}:${gameId}`
    const cached = this.contentCache.get(cacheKey)
    if (cached) {
      return cached
    }
    const ep = REGION_ENDPOINTS[region]
    const url = `${ep.hypApiBase}/getGameContent?launcher_id=${ep.launcherId}&game_id=${gameId}&language=${ep.language}`
    const data = await this.requestJson<RawGameContentData>(url)
    const content: GameContent = {
      banners: (data.content?.banners ?? []).map((b) => ({
        id: b.id,
        imageUrl: b.image?.url || '',
        link: b.image?.link || ''
      })),
      posts: (data.content?.posts ?? []).map((p) => ({
        id: p.id,
        type: p.type,
        title: p.title,
        link: p.link,
        date: p.date
      })),
      socialMedia: (data.content?.social_media_list ?? []).map((s) => ({
        id: s.id,
        iconUrl: s.icon?.url || '',
        hoverIconUrl: s.icon?.hover_url || '',
        link: s.icon?.link || '',
        title: s.icon?.title || ''
      }))
    }
    this.contentCache.set(cacheKey, content)
    return content
  }

  /**
   * 合并国服与国际服游戏列表，并按系列归并
   */
  static mergeDualRegionGames(
    cnGames: RegionGameMeta[],
    osGames: RegionGameMeta[],
    pinnedRegionResolver: (franchiseKey: string, availableRegions: Region[]) => Region = (
      key,
      avail
    ) => {
      const def = getDefaultRegionForFranchise(key)
      return avail.includes(def) ? def : avail[0]
    }
  ): UnifiedGameEntry[] {
    const merged = new Map<string, Partial<Record<Region, RegionGameMeta>>>()

    for (const g of cnGames) {
      const key = extractFranchiseKey(g.biz)
      const entry = merged.get(key) ?? {}
      entry.cn = g
      merged.set(key, entry)
    }

    for (const g of osGames) {
      const key = extractFranchiseKey(g.biz)
      const entry = merged.get(key) ?? {}
      entry.os = g
      merged.set(key, entry)
    }

    const list: UnifiedGameEntry[] = []
    for (const [franchiseKey, variants] of merged.entries()) {
      const availableRegions: Region[] = []
      if (variants.cn) availableRegions.push('cn')
      if (variants.os) availableRegions.push('os')
      if (availableRegions.length === 0) continue

      const pinnedRegion = pinnedRegionResolver(franchiseKey, availableRegions)
      const activeMeta = variants[pinnedRegion] ?? variants.cn ?? variants.os!

      list.push({
        franchiseKey,
        displayName: activeMeta.name,
        pinnedRegion,
        availableRegions,
        variants,
        localState: {
          installPath: null,
          installedVersion: null,
          latestVersion: null,
          preDownloadVersion: null,
          status: 'not_installed',
          executablePath: null
        }
      })
    }

    list.sort((a, b) => {
      const oa = FRANCHISE_ORDER[a.franchiseKey] ?? 99
      const ob = FRANCHISE_ORDER[b.franchiseKey] ?? 99
      if (oa !== ob) return oa - ob
      return a.franchiseKey.localeCompare(b.franchiseKey)
    })

    return list
  }
}
