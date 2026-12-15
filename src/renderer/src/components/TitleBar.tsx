import React from 'react'
import { Minus, X, RefreshCw, HardDriveDownload } from 'lucide-react'
import launcherIcon from '../assets/launcher-icon.png'

interface TitleBarProps {
  onRefresh: () => void
  onScan: () => void
  refreshing: boolean
  scanning: boolean
}

export const TitleBar: React.FC<TitleBarProps> = ({
  onRefresh,
  onScan,
  refreshing,
  scanning
}) => {
  return (
    <header className="app-drag relative z-30 flex h-11 w-full items-center justify-between px-4 bg-gradient-to-b from-black/75 via-black/45 to-transparent">
      <div className="flex items-center gap-2.5">
        <img
          src={launcherIcon}
          alt="米Hoyo启动器"
          className="h-6 w-6 rounded-md shadow-sm object-contain"
        />
        <span className="text-sm font-semibold tracking-wide text-white/95 drop-shadow">
          米Hoyo启动器
        </span>
        <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-amber-300/90 border border-white/10">
          国服 · 国际服聚合
        </span>
      </div>

      <div className="app-no-drag flex items-center gap-1.5">
        <button
          type="button"
          onClick={onScan}
          disabled={scanning}
          title="自动扫描本机已安装的国服/国际服游戏"
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs text-white/80 hover:bg-white/12 hover:text-white transition disabled:opacity-50 cursor-pointer"
        >
          <HardDriveDownload className={`h-3.5 w-3.5 ${scanning ? 'animate-pulse' : ''}`} />
          <span>{scanning ? '扫描中...' : '扫描本地游戏'}</span>
        </button>

        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          title="刷新双服官方数据"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-white/75 hover:bg-white/12 hover:text-white transition cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
        </button>

        <div className="mx-1 h-4 w-px bg-white/15" />

        <button
          type="button"
          onClick={() => window.hoyoAPI.windowMinimize()}
          title="最小化"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-white/75 hover:bg-white/15 hover:text-white transition cursor-pointer"
        >
          <Minus className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => window.hoyoAPI.windowClose()}
          title="关闭"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-white/75 hover:bg-rose-500/80 hover:text-white transition cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </header>
  )
}
