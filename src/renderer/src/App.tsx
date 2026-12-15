import React, { useCallback, useEffect, useMemo, useState } from 'react'
import type {
  AppSettings,
  DownloadTaskProgress,
  GameContent,
  Region,
  UnifiedGameEntry
} from '../../shared/types'
import { TitleBar } from './components/TitleBar'
import { GameSidebar } from './components/GameSidebar'
import { GameHero } from './components/GameHero'
import { ActionBar } from './components/ActionBar'
import { GameSettingsModal } from './components/GameSettingsModal'

export default function App() {
  const [games, setGames] = useState<UnifiedGameEntry[]>([])
  const [selectedFranchise, setSelectedFranchise] = useState<string | null>(null)
  const [content, setContent] = useState<GameContent | null>(null)
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [progress, setProgress] = useState<DownloadTaskProgress | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev))
    }, 3600)
  }, [])

  const loadCatalog = useCallback(
    async (forceRefresh = false) => {
      try {
        if (forceRefresh) setRefreshing(true)
        const [catalog, appSettings] = await Promise.all([
          window.hoyoAPI.getCatalog(forceRefresh),
          window.hoyoAPI.getSettings()
        ])
        setGames(catalog)
        setSettings(appSettings)
        setSelectedFranchise((prev) => {
          if (prev && catalog.some((g) => g.franchiseKey === prev)) return prev
          const firstInstalled = catalog.find((g) => g.localState.status !== 'not_installed')
          return firstInstalled?.franchiseKey ?? catalog[0]?.franchiseKey ?? null
        })
      } catch (err) {
        showToast(`拉取双服官方数据失败：${err instanceof Error ? err.message : String(err)}`)
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [showToast]
  )

  useEffect(() => {
    void loadCatalog(false)
  }, [loadCatalog])

  const selectedGame = useMemo(
    () => games.find((g) => g.franchiseKey === selectedFranchise) ?? games[0] ?? null,
    [games, selectedFranchise]
  )

  const activeMeta = selectedGame
    ? selectedGame.variants[selectedGame.pinnedRegion] ??
      selectedGame.variants.cn ??
      selectedGame.variants.os
    : null

  useEffect(() => {
    if (!selectedGame) return
    let cancelled = false
    setContent(null)
    window.hoyoAPI
      .getGameContent(selectedGame.franchiseKey, selectedGame.pinnedRegion)
      .then((res) => {
        if (!cancelled) setContent(res)
      })
      .catch(() => {
        if (!cancelled) setContent({ banners: [], posts: [], socialMedia: [] })
      })
    return () => {
      cancelled = true
    }
  }, [selectedGame?.franchiseKey, selectedGame?.pinnedRegion])

  useEffect(() => {
    const offProgress = window.hoyoAPI.onDownloadProgress((p) => {
      setProgress(p)
      if (p.phase === 'completed') {
        showToast(
          p.mode === 'verify'
            ? `文件校验完成，共修复 ${p.repairedFiles ?? 0} 个文件`
            : '下载与更新已完成！'
        )
        void loadCatalog(false)
      } else if (p.phase === 'error') {
        showToast(`任务失败：${p.errorMessage ?? '未知错误'}`)
        void loadCatalog(false)
      } else if (p.phase === 'cancelled') {
        showToast('任务已取消')
        void loadCatalog(false)
      }
    })

    const offRunning = window.hoyoAPI.onGameRunningChanged(() => {
      void loadCatalog(false)
    })

    return () => {
      offProgress()
      offRunning()
    }
  }, [loadCatalog, showToast])

  const handlePinRegion = async (region: Region) => {
    if (!selectedGame || selectedGame.pinnedRegion === region) return
    const updated = await window.hoyoAPI.pinRegion(selectedGame.franchiseKey, region)
    setGames(updated)
    showToast(
      `已将「${selectedGame.displayName}」固定为${region === 'os' ? '国际服' : '国服'}`
    )
  }

  const handleScanLocal = async () => {
    setScanning(true)
    try {
      const res = await window.hoyoAPI.scanLocalGames()
      setGames(res.catalog)
      if (res.found.length > 0) {
        showToast(`自动扫描完成，发现 ${res.found.length} 个已安装游戏`)
      } else {
        showToast('未在系统注册表中发现已安装游戏，请点击「定位游戏」手动选择目录')
      }
    } finally {
      setScanning(false)
    }
  }

  const handleLocateGame = async () => {
    if (!selectedGame) return
    const res = await window.hoyoAPI.locateGameFolder(
      selectedGame.franchiseKey,
      selectedGame.pinnedRegion
    )
    if (res.ok && res.catalog) {
      setGames(res.catalog)
      showToast('已成功关联本地游戏目录')
    } else if (res.message && res.message !== '已取消') {
      showToast(res.message)
    }
  }

  const handlePrimaryAction = async () => {
    if (!selectedGame) return
    const { franchiseKey, pinnedRegion, localState } = selectedGame

    if (localState.status === 'ready') {
      const res = await window.hoyoAPI.launchGame(franchiseKey, pinnedRegion)
      if (!res.ok && res.message) {
        showToast(res.message)
      } else {
        showToast(`正在启动 ${selectedGame.displayName}...`)
      }
      return
    }

    if (localState.status === 'update_available') {
      const res = await window.hoyoAPI.startDownload({
        franchiseKey,
        region: pinnedRegion,
        mode: 'update'
      })
      if (!res.ok && res.message) showToast(res.message)
      return
    }

    if (localState.status === 'not_installed') {
      const targetDir = await window.hoyoAPI.chooseInstallFolder(franchiseKey, pinnedRegion)
      if (!targetDir) return
      const res = await window.hoyoAPI.startDownload({
        franchiseKey,
        region: pinnedRegion,
        targetDir,
        mode: 'install'
      })
      if (!res.ok && res.message) showToast(res.message)
    }
  }

  const handleStartPreDownload = async () => {
    if (!selectedGame) return
    const res = await window.hoyoAPI.startDownload({
      franchiseKey: selectedGame.franchiseKey,
      region: selectedGame.pinnedRegion,
      mode: 'predownload'
    })
    if (!res.ok && res.message) showToast(res.message)
  }

  const handleVerifyFiles = async () => {
    if (!selectedGame) return
    const res = await window.hoyoAPI.verifyGameFiles({
      franchiseKey: selectedGame.franchiseKey,
      region: selectedGame.pinnedRegion
    })
    if (!res.ok && res.message) showToast(res.message)
  }

  const currentVoicePacks = useMemo(() => {
    if (!selectedGame || !settings) return ['zh-cn']
    const key = `${selectedGame.franchiseKey}:${selectedGame.pinnedRegion}`
    return settings.selectedVoicePacks[key] ?? ['zh-cn']
  }, [selectedGame, settings])

  const handleToggleVoicePack = async (lang: string) => {
    if (!selectedGame) return
    const exists = currentVoicePacks.includes(lang)
    const next = exists
      ? currentVoicePacks.filter((v) => v !== lang)
      : [...currentVoicePacks, lang]
    const safeNext = next.length > 0 ? next : ['zh-cn']
    const updated = await window.hoyoAPI.updateVoicePacks(
      selectedGame.franchiseKey,
      selectedGame.pinnedRegion,
      safeNext
    )
    setSettings(updated)
  }

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#0e1017] text-white">
      {/* Full-bleed background wallpaper or video */}
      <div className="pointer-events-none absolute inset-0 z-0">
        {activeMeta?.videoUrl ? (
          <video
            key={activeMeta.videoUrl}
            src={activeMeta.videoUrl}
            poster={activeMeta.backgroundUrl}
            autoPlay
            loop
            muted
            playsInline
            className="h-full w-full object-cover"
          />
        ) : activeMeta?.backgroundUrl ? (
          <img
            key={activeMeta.backgroundUrl}
            src={activeMeta.backgroundUrl}
            alt="background"
            className="h-full w-full object-cover transition-opacity duration-500"
          />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-[#131829] via-[#0e1017] to-[#1a1523]" />
        )}
        {/* Readability vignette overlays */}
        <div className="absolute inset-0 bg-gradient-to-r from-black/65 via-black/15 to-black/45" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/35" />
      </div>

      {/* Custom Frameless TitleBar */}
      <TitleBar
        onRefresh={() => void loadCatalog(true)}
        onScan={() => void handleScanLocal()}
        refreshing={refreshing}
        scanning={scanning}
      />

      {/* Body: Left Sidebar + Right Hero & Action Area */}
      <div className="relative z-10 flex flex-1 overflow-hidden">
        <GameSidebar
          games={games}
          selectedFranchise={selectedGame?.franchiseKey ?? null}
          onSelect={(key) => setSelectedFranchise(key)}
        />

        <main className="relative flex flex-1 flex-col overflow-hidden">
          {loading ? (
            <div className="flex flex-1 items-center justify-center">
              <div className="rounded-2xl bg-black/55 px-6 py-4 text-sm text-white/80 backdrop-blur-md border border-white/10">
                正在连接国服与国际服官方接口...
              </div>
            </div>
          ) : (
            <>
              <GameHero game={selectedGame} content={content} />
              <ActionBar
                game={selectedGame}
                progress={progress}
                onPinRegion={(r) => void handlePinRegion(r)}
                onPrimaryAction={() => void handlePrimaryAction()}
                onLocateGame={() => void handleLocateGame()}
                onOpenSettings={() => setSettingsOpen(true)}
                onStartPreDownload={() => void handleStartPreDownload()}
                onPause={() => void window.hoyoAPI.pauseDownload()}
                onResume={() => void window.hoyoAPI.resumeDownload()}
                onCancel={() => void window.hoyoAPI.cancelDownload()}
              />
            </>
          )}
        </main>
      </div>

      {/* Settings Modal */}
      {settingsOpen && selectedGame && (
        <GameSettingsModal
          game={selectedGame}
          selectedVoicePacks={currentVoicePacks}
          onClose={() => setSettingsOpen(false)}
          onPinRegion={(r) => void handlePinRegion(r)}
          onLocateGame={() => void handleLocateGame()}
          onOpenFolder={() =>
            void window.hoyoAPI.openGameFolder(
              selectedGame.franchiseKey,
              selectedGame.pinnedRegion
            )
          }
          onClearPath={async () => {
            const updated = await window.hoyoAPI.clearGamePath(
              selectedGame.franchiseKey,
              selectedGame.pinnedRegion
            )
            setGames(updated)
            showToast('已解除本地目录关联')
          }}
          onVerifyFiles={() => void handleVerifyFiles()}
          onToggleVoicePack={(lang) => void handleToggleVoicePack(lang)}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 rounded-2xl bg-black/85 px-5 py-2.5 text-xs font-medium text-white shadow-2xl border border-white/15 backdrop-blur-xl">
          {toast}
        </div>
      )}
    </div>
  )
}
