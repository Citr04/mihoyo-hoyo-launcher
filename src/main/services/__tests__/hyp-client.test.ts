import { describe, expect, it } from 'vitest'
import {
  compareVersionStrings,
  extractFranchiseKey,
  HypClient,
  resolveGameVersions
} from '../hyp-client'
import type { HypBranchInfo, HypGamePackageInfo, RegionGameMeta } from '../../../shared/types'

describe('HypClient dual-region merging', () => {
  it('extracts franchise key from biz identifier', () => {
    expect(extractFranchiseKey('hk4e_cn')).toBe('hk4e')
    expect(extractFranchiseKey('hk4e_global')).toBe('hk4e')
    expect(extractFranchiseKey('hkrpg_cn')).toBe('hkrpg')
    expect(extractFranchiseKey('nap_global')).toBe('nap')
  })

  it('merges CN and Global games and defaults Genshin to OS and others to CN', () => {
    const cnGames: RegionGameMeta[] = [
      {
        id: '1Z8W5NHUQb',
        biz: 'hk4e_cn',
        name: '原神',
        iconUrl: 'cn-gi-icon',
        titleIconUrl: '',
        backgroundUrl: 'cn-gi-bg',
        region: 'cn'
      },
      {
        id: '64kMb5iAWu',
        biz: 'hkrpg_cn',
        name: '崩坏：星穹铁道',
        iconUrl: 'cn-sr-icon',
        titleIconUrl: '',
        backgroundUrl: 'cn-sr-bg',
        region: 'cn'
      },
      {
        id: 'x6znKlJ0xK',
        biz: 'nap_cn',
        name: '绝区零',
        iconUrl: 'cn-zzz-icon',
        titleIconUrl: '',
        backgroundUrl: 'cn-zzz-bg',
        region: 'cn'
      }
    ]

    const osGames: RegionGameMeta[] = [
      {
        id: 'gopR6Cufr3',
        biz: 'hk4e_global',
        name: '原神',
        iconUrl: 'os-gi-icon',
        titleIconUrl: '',
        backgroundUrl: 'os-gi-bg',
        region: 'os'
      },
      {
        id: '4ziVpqTX8c',
        biz: 'hkrpg_global',
        name: '崩坏：星穹铁道',
        iconUrl: 'os-sr-icon',
        titleIconUrl: '',
        backgroundUrl: 'os-sr-bg',
        region: 'os'
      }
    ]

    const merged = HypClient.mergeDualRegionGames(cnGames, osGames)
    expect(merged.map((g) => g.franchiseKey)).toEqual(['hk4e', 'hkrpg', 'nap'])

    const genshin = merged.find((g) => g.franchiseKey === 'hk4e')!
    expect(genshin.pinnedRegion).toBe('os')
    expect(genshin.availableRegions).toEqual(['cn', 'os'])

    const starRail = merged.find((g) => g.franchiseKey === 'hkrpg')!
    expect(starRail.pinnedRegion).toBe('cn')
    expect(starRail.availableRegions).toEqual(['cn', 'os'])

    const zzz = merged.find((g) => g.franchiseKey === 'nap')!
    expect(zzz.pinnedRegion).toBe('cn')
    expect(zzz.availableRegions).toEqual(['cn'])
  })
})

describe('resolveGameVersions & compareVersionStrings', () => {
  it('compares multi-digit semantic version strings numerically', () => {
    expect(compareVersionStrings('3.4.0', '3.3.0')).toBeGreaterThan(0)
    expect(compareVersionStrings('7.10.0', '7.2.0')).toBeGreaterThan(0)
    expect(compareVersionStrings('3.4.0', '3.4')).toBe(0)
    expect(compareVersionStrings('3.3.0', '3.4.0')).toBeLessThan(0)
  })

  it('ignores stale getGamePackages pre_download when Sophon main branch exists', () => {
    const branch: HypBranchInfo = {
      gameId: 'x6znKlJ0xK',
      biz: 'nap_cn',
      main: {
        package_id: 'pkg-main',
        branch: 'main',
        password: 'pwd',
        tag: '3.4.0',
        diff_tags: ['3.3.0'],
        categories: []
      }
    }
    const pkg: HypGamePackageInfo = {
      gameId: 'x6znKlJ0xK',
      biz: 'nap_cn',
      main: { version: '3.2.0', gamePackages: [], audioPackages: [] },
      preDownload: { version: '3.3.0', gamePackages: [], audioPackages: [] }
    }

    expect(resolveGameVersions(branch, pkg, '3.4.0')).toEqual({
      latestVersion: '3.4.0',
      preDownloadVersion: null
    })
  })

  it('returns active Sophon pre_download when newer than main and installed version', () => {
    const branch: HypBranchInfo = {
      gameId: '1Z8W5NHUQb',
      biz: 'hk4e_cn',
      main: {
        package_id: 'pkg-main',
        branch: 'main',
        password: 'pwd',
        tag: '7.2.0',
        diff_tags: [],
        categories: []
      },
      pre_download: {
        package_id: 'pkg-pre',
        branch: 'predownload',
        password: 'pwd',
        tag: '7.3.0',
        diff_tags: ['7.2.0'],
        categories: []
      }
    }

    expect(resolveGameVersions(branch, undefined, '7.2.0')).toEqual({
      latestVersion: '7.2.0',
      preDownloadVersion: '7.3.0'
    })
    expect(resolveGameVersions(branch, undefined, '7.3.0')).toEqual({
      latestVersion: '7.2.0',
      preDownloadVersion: null
    })
  })

  it('uses legacy package preDownload only when no Sophon main exists and version is newer', () => {
    const pkg: HypGamePackageInfo = {
      gameId: 'legacy',
      biz: 'demo_cn',
      main: { version: '3.2.0', gamePackages: [], audioPackages: [] },
      preDownload: { version: '3.3.0', gamePackages: [], audioPackages: [] }
    }

    expect(resolveGameVersions(undefined, pkg, '3.2.0')).toEqual({
      latestVersion: '3.2.0',
      preDownloadVersion: '3.3.0'
    })
    expect(resolveGameVersions(undefined, pkg, '3.3.0')).toEqual({
      latestVersion: '3.2.0',
      preDownloadVersion: null
    })
  })
})
