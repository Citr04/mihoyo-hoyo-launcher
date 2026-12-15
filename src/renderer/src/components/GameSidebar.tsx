import React, { useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { UnifiedGameEntry } from '../../../shared/types'

interface GameSidebarProps {
  games: UnifiedGameEntry[]
  selectedFranchise: string | null
  onSelect: (franchiseKey: string) => void
}

export const GameSidebar: React.FC<GameSidebarProps> = ({
  games,
  selectedFranchise,
  onSelect
}) => {
  const [uninstalledExpanded, setUninstalledExpanded] = useState(false)

  const { installedGames, uninstalledGames } = useMemo(() => {
    const installed: UnifiedGameEntry[] = []
    const uninstalled: UnifiedGameEntry[] = []
    for (const g of games) {
      if (g.localState.status !== 'not_installed') {
        installed.push(g)
      } else {
        uninstalled.push(g)
      }
    }
    return { installedGames: installed, uninstalledGames: uninstalled }
  }, [games])

  const renderGameButton = (game: UnifiedGameEntry, muted = false) => {
    const active = game.franchiseKey === selectedFranchise
    const meta = game.variants[game.pinnedRegion] ?? game.variants.cn ?? game.variants.os
    const isGlobal = game.pinnedRegion === 'os'
    const isInstalled = game.localState.status !== 'not_installed'

    return (
      <button
        key={game.franchiseKey}
        type="button"
        onClick={() => onSelect(game.franchiseKey)}
        title={`${game.displayName} (${isGlobal ? '国际服' : '国服'}${isInstalled ? '' : ' · 未安装'})`}
        className={`group relative flex h-13 w-13 shrink-0 items-center justify-center rounded-2xl transition-all duration-200 cursor-pointer ${
          active
            ? 'ring-2 ring-amber-400 scale-105 shadow-[0_0_18px_rgba(251,191,36,0.45)] opacity-100'
            : muted
              ? 'opacity-55 hover:opacity-95 hover:scale-105 ring-1 ring-white/10'
              : 'opacity-85 hover:opacity-100 hover:scale-105 ring-1 ring-white/15'
        }`}
      >
        {meta?.iconUrl ? (
          <img
            src={meta.iconUrl}
            alt={game.displayName}
            className="h-full w-full rounded-2xl object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center rounded-2xl bg-slate-800 text-xs font-bold text-white/80">
            {game.displayName.slice(0, 2)}
          </div>
        )}

        {/* Region corner badge */}
        <span
          className={`absolute -bottom-1 -right-1 rounded-md px-1 py-[1px] text-[9px] font-bold leading-tight shadow-md border border-black/40 ${
            isGlobal
              ? 'bg-sky-500 text-white'
              : 'bg-amber-400 text-slate-950'
          }`}
        >
          {isGlobal ? '国际' : '国服'}
        </span>

        {/* Installed indicator dot */}
        {isInstalled && (
          <span
            className={`absolute -top-0.5 -left-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0e1017] ${
              game.localState.status === 'running'
                ? 'bg-emerald-400 animate-pulse'
                : game.localState.status === 'update_available'
                  ? 'bg-amber-400'
                  : 'bg-emerald-500'
            }`}
          />
        )}
      </button>
    )
  }

  return (
    <aside className="relative z-20 flex w-[78px] shrink-0 flex-col items-center gap-3 py-4 px-2 bg-black/55 backdrop-blur-xl border-r border-white/10 overflow-y-auto">
      {/* Installed games always visible */}
      {installedGames.map((game) => renderGameButton(game, false))}

      {/* Collapsible section for uninstalled games */}
      {uninstalledGames.length > 0 && (
        <>
          {installedGames.length > 0 && <div className="my-0.5 h-px w-9 bg-white/15 shrink-0" />}

          <button
            type="button"
            onClick={() => setUninstalledExpanded((prev) => !prev)}
            title={
              uninstalledExpanded
                ? '收起未安装游戏'
                : `展开未安装游戏 (${uninstalledGames.length})`
            }
            aria-label={uninstalledExpanded ? '收起未安装游戏' : '展开未安装游戏'}
            className="flex h-7 w-12 shrink-0 items-center justify-center rounded-xl bg-transparent text-white/45 hover:bg-white/10 hover:text-white/90 transition-all duration-200 cursor-pointer"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-200 ${
                uninstalledExpanded ? 'rotate-180' : 'rotate-0'
              }`}
            />
          </button>

          {uninstalledExpanded && (
            <div className="flex flex-col items-center gap-3">
              {uninstalledGames.map((game) => renderGameButton(game, true))}
            </div>
          )}
        </>
      )}
    </aside>
  )
}
