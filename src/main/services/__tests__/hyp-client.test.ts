import { describe, expect, it } from 'vitest'
import { extractFranchiseKey, HypClient } from '../hyp-client'
import type { RegionGameMeta } from '../../../shared/types'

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
