import React from 'react'
import {
  Play,
  Download,
  RefreshCw,
  Settings,
  Pause,
  XCircle,
  ShieldCheck,
  FolderSearch,
  Globe
} from 'lucide-react'
import type { DownloadTaskProgress, Region, UnifiedGameEntry } from '../../../shared/types'

interface ActionBarProps {
  game: UnifiedGameEntry | null
  progress: DownloadTaskProgress | null
  onPinRegion: (region: Region) => void
  onPrimaryAction: () => void
  onLocateGame: () => void
  onOpenSettings: () => void
  onStartPreDownload: () => void
  onPause: () => void
  onResume: () => void
  onCancel: () => void
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let idx = 0
  let val = bytes
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024
    idx++
  }
  return `${val.toFixed(idx >= 2 ? 2 : 0)} ${units[idx]}`
}

function formatEta(seconds: number): string {
  if (seconds <= 0) return '--'
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  if (h > 0) return `${h}时${m}分`
  if (m > 0) return `${m}分${s}秒`
  return `${s}秒`
}

export const ActionBar: React.FC<ActionBarProps> = ({
  game,
  progress,
  onPinRegion,
  onPrimaryAction,
  onLocateGame,
  onOpenSettings,
  onStartPreDownload,
  onPause,
  onResume,
  onCancel
}) => {
  if (!game) return null

  const isThisGameActive =
    progress &&
    progress.franchiseKey === game.franchiseKey &&
    progress.region === game.pinnedRegion &&
    !['completed', 'cancelled', 'error'].includes(progress.phase)

  const status = game.localState.status
  const canSwitchRegion = game.availableRegions.length > 1

  const percent =
    isThisGameActive && progress
      ? progress.phase === 'verifying' && progress.totalFiles > 0
        ? Math.min(100, Math.round((progress.processedFiles / progress.totalFiles) * 100))
        : progress.totalBytes > 0
          ? Math.min(100, Math.round((progress.downloadedBytes / progress.totalBytes) * 100))
          : 0
      : 0

  return (
    <div className="pointer-events-auto absolute bottom-6 right-6 z-20 flex flex-col items-end gap-3">
      {/* Version & Region Switcher Row */}
      <div className="flex items-center gap-2">
        {game.localState.latestVersion && (
          <div className="rounded-xl bg-black/55 px-3 py-1.5 text-xs text-white/80 backdrop-blur-md border border-white/10">
            {game.localState.installedVersion ? (
              <span>
                本地 <strong className="text-white">{game.localState.installedVersion}</strong>
                {game.localState.installedVersion !== game.localState.latestVersion && (
                  <span className="text-amber-300">
                    {' '}
                    → 最新 {game.localState.latestVersion}
                  </span>
                )}
              </span>
            ) : (
              <span>最新版本 {game.localState.latestVersion}</span>
            )}
          </div>
        )}

        {/* Pin Region Toggle Pill */}
        {canSwitchRegion && (
          <div className="flex items-center rounded-xl bg-black/60 p-1 backdrop-blur-md border border-white/15">
            <Globe className="mx-1.5 h-3.5 w-3.5 text-white/60" />
            <button
              type="button"
              disabled={Boolean(isThisGameActive)}
              onClick={() => onPinRegion('cn')}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                game.pinnedRegion === 'cn'
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              国服
            </button>
            <button
              type="button"
              disabled={Boolean(isThisGameActive)}
              onClick={() => onPinRegion('os')}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                game.pinnedRegion === 'os'
                  ? 'bg-sky-500 text-white shadow'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              国际服
            </button>
          </div>
        )}
      </div>

      {/* Active Download / Verify Progress Card */}
      {isThisGameActive && progress ? (
        <div className="w-[380px] rounded-2xl bg-black/75 p-4 backdrop-blur-xl border border-white/15 shadow-2xl">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-semibold text-amber-300 flex items-center gap-1.5">
              {progress.phase === 'verifying' ? (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  正在校验文件 ({progress.processedFiles}/{progress.totalFiles})
                </>
              ) : progress.phase === 'extracting' ? (
                '正在解压资源...'
              ) : progress.phase === 'paused' ? (
                '已暂停'
              ) : progress.phase === 'preparing' ? (
                '正在拉取官方资源清单...'
              ) : (
                `正在下载 ${percent}%`
              )}
            </span>
            <div className="flex items-center gap-1.5">
              {progress.phase === 'paused' ? (
                <button
                  type="button"
                  onClick={onResume}
                  title="继续"
                  className="rounded-lg bg-amber-400/20 p-1 text-amber-300 hover:bg-amber-400/35 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onPause}
                  title="暂停"
                  className="rounded-lg bg-white/10 p-1 text-white/80 hover:bg-white/20 cursor-pointer"
                >
                  <Pause className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onCancel}
                title="取消"
                className="rounded-lg bg-rose-500/20 p-1 text-rose-300 hover:bg-rose-500/35 cursor-pointer"
              >
                <XCircle className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-yellow-300 transition-all duration-300"
              style={{ width: `${percent}%` }}
            />
          </div>

          <div className="mt-2 flex items-center justify-between text-[11px] text-white/65">
            <span className="truncate max-w-[200px]">
              {progress.currentFile ||
                `${formatBytes(progress.downloadedBytes)} / ${formatBytes(progress.totalBytes)}`}
            </span>
            <span>
              {progress.speedBytesPerSec > 0
                ? `${formatBytes(progress.speedBytesPerSec)}/s · 剩余 ${formatEta(progress.etaSeconds)}`
                : progress.totalBytes > 0
                  ? `${formatBytes(progress.downloadedBytes)} / ${formatBytes(progress.totalBytes)}`
                  : ''}
            </span>
          </div>
        </div>
      ) : (
        /* Main Action Buttons */
        <div className="flex items-center gap-2.5">
          {game.localState.preDownloadVersion && status === 'ready' && (
            <button
              type="button"
              onClick={onStartPreDownload}
              className="flex h-13 items-center gap-2 rounded-2xl bg-black/60 px-4 text-sm font-semibold text-amber-300 border border-amber-400/40 backdrop-blur-md hover:bg-amber-400/15 transition cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>预下载 {game.localState.preDownloadVersion}</span>
            </button>
          )}

          {status === 'not_installed' && (
            <button
              type="button"
              onClick={onLocateGame}
              className="flex h-13 items-center gap-2 rounded-2xl bg-black/60 px-4 text-sm font-medium text-white/90 border border-white/15 backdrop-blur-md hover:bg-white/15 transition cursor-pointer"
            >
              <FolderSearch className="h-4 w-4" />
              <span>定位游戏</span>
            </button>
          )}

          <button
            type="button"
            onClick={onPrimaryAction}
            disabled={status === 'running'}
            className={`flex h-13 min-w-[200px] items-center justify-center gap-2.5 rounded-2xl px-7 text-base font-bold shadow-[0_8px_28px_rgba(251,191,36,0.35)] transition-all cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed ${
              status === 'running'
                ? 'bg-emerald-500/90 text-white'
                : 'bg-gradient-to-r from-[#ffcf33] to-[#f5b700] text-[#1a1a1a] hover:brightness-105 active:scale-[0.98]'
            }`}
          >
            {status === 'ready' && (
              <>
                <Play className="h-5 w-5 fill-current" />
                <span>开始游戏</span>
              </>
            )}
            {status === 'update_available' && (
              <>
                <RefreshCw className="h-5 w-5" />
                <span>更新游戏</span>
              </>
            )}
            {status === 'not_installed' && (
              <>
                <Download className="h-5 w-5" />
                <span>获取游戏</span>
              </>
            )}
            {status === 'running' && <span>游戏运行中</span>}
            {(status === 'downloading' || status === 'verifying') && <span>处理中...</span>}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            title="游戏设置与文件校验"
            className="flex h-13 w-13 items-center justify-center rounded-2xl bg-black/60 text-white/85 border border-white/15 backdrop-blur-md hover:bg-white/15 hover:text-white transition cursor-pointer"
          >
            <Settings className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  )
}
