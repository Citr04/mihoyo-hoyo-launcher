import React from 'react'
import { X, FolderOpen, FolderSearch, ShieldCheck, Trash2, Globe } from 'lucide-react'
import type { Region, UnifiedGameEntry } from '../../../shared/types'

interface GameSettingsModalProps {
  game: UnifiedGameEntry
  selectedVoicePacks: string[]
  onClose: () => void
  onPinRegion: (region: Region) => void
  onLocateGame: () => void
  onOpenFolder: () => void
  onClearPath: () => void
  onVerifyFiles: () => void
  onToggleVoicePack: (lang: string) => void
}

const VOICE_OPTIONS = [
  { code: 'zh-cn', label: '汉语语音 (zh-cn)' },
  { code: 'ja-jp', label: '日语语音 (ja-jp)' },
  { code: 'en-us', label: '英语语音 (en-us)' },
  { code: 'ko-kr', label: '韩语语音 (ko-kr)' }
]

export const GameSettingsModal: React.FC<GameSettingsModalProps> = ({
  game,
  selectedVoicePacks,
  onClose,
  onPinRegion,
  onLocateGame,
  onOpenFolder,
  onClearPath,
  onVerifyFiles,
  onToggleVoicePack
}) => {
  const isInstalled = game.localState.status !== 'not_installed'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-3xl bg-[#161924] border border-white/12 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="text-base font-bold text-white">{game.displayName} · 游戏设置</h2>
            <p className="text-xs text-white/55 mt-0.5">
              当前固定区服：{game.pinnedRegion === 'os' ? 'HoYoPlay 国际服' : '米哈游 国服'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-xl text-white/60 hover:bg-white/10 hover:text-white transition cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6 text-sm">
          {/* Region pinning */}
          <div>
            <label className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-white/70">
              <Globe className="h-3.5 w-3.5" />
              固定启动与更新区服
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {(['cn', 'os'] as Region[]).map((r) => {
                const available = game.availableRegions.includes(r)
                const selected = game.pinnedRegion === r
                return (
                  <button
                    key={r}
                    type="button"
                    disabled={!available}
                    onClick={() => onPinRegion(r)}
                    className={`rounded-xl px-4 py-2.5 text-xs font-semibold border transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                      selected
                        ? r === 'os'
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-amber-400/20 border-amber-400 text-amber-200'
                        : 'bg-white/5 border-white/10 text-white/70 hover:bg-white/10'
                    }`}
                  >
                    {r === 'cn' ? '国服（米哈游启动器）' : '国际服（HoYoPlay）'}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Install directory */}
          <div>
            <label className="mb-2 block text-xs font-semibold text-white/70">
              本地游戏目录
            </label>
            <div className="rounded-xl bg-black/35 border border-white/10 px-3.5 py-2.5 text-xs text-white/80 break-all">
              {game.localState.installPath || '尚未关联本地目录'}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onLocateGame}
                className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/18 transition cursor-pointer"
              >
                <FolderSearch className="h-3.5 w-3.5" />
                重新定位目录
              </button>
              {isInstalled && (
                <>
                  <button
                    type="button"
                    onClick={onOpenFolder}
                    className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/18 transition cursor-pointer"
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                    打开文件夹
                  </button>
                  <button
                    type="button"
                    onClick={onClearPath}
                    className="flex items-center gap-1.5 rounded-xl bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/25 transition cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    解除关联
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Voice packs */}
          <div>
            <label className="mb-2 block text-xs font-semibold text-white/70">
              下载 / 更新包含的语音包
            </label>
            <div className="grid grid-cols-2 gap-2">
              {VOICE_OPTIONS.map((v) => {
                const checked = selectedVoicePacks.includes(v.code)
                return (
                  <button
                    key={v.code}
                    type="button"
                    onClick={() => onToggleVoicePack(v.code)}
                    className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs border transition cursor-pointer ${
                      checked
                        ? 'bg-amber-400/15 border-amber-400/60 text-amber-200'
                        : 'bg-white/5 border-white/10 text-white/65 hover:bg-white/10'
                    }`}
                  >
                    <span>{v.label}</span>
                    <span
                      className={`h-3.5 w-3.5 rounded-full border ${
                        checked
                          ? 'bg-amber-400 border-amber-300'
                          : 'border-white/30 bg-transparent'
                      }`}
                    />
                  </button>
                )
              })}
            </div>
          </div>

          {/* Integrity verification */}
          <div className="flex items-center justify-between rounded-2xl bg-white/5 border border-white/10 p-3.5">
            <div>
              <div className="text-xs font-semibold text-white">文件完整性校验与修复</div>
              <div className="text-[11px] text-white/55 mt-0.5">
                基于官方 Sophon 清单逐一核对 MD5 并修复异常文件
              </div>
            </div>
            <button
              type="button"
              disabled={!isInstalled}
              onClick={() => {
                onClose()
                onVerifyFiles()
              }}
              className="flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-bold text-slate-950 hover:brightness-105 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ShieldCheck className="h-4 w-4" />
              立即校验
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
