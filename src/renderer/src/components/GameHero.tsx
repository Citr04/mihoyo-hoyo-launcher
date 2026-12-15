import React, { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react'
import type { GameContent, UnifiedGameEntry } from '../../../shared/types'

interface GameHeroProps {
  game: UnifiedGameEntry | null
  content: GameContent | null
}

const POST_TABS = [
  { key: 'POST_TYPE_ACTIVITY', label: '活动' },
  { key: 'POST_TYPE_ANNOUNCE', label: '公告' },
  { key: 'POST_TYPE_INFO', label: '资讯' }
]

export const GameHero: React.FC<GameHeroProps> = ({ game, content }) => {
  const [bannerIdx, setBannerIdx] = useState(0)
  const [activeTab, setActiveTab] = useState<string>('POST_TYPE_ACTIVITY')

  const banners = content?.banners ?? []
  const posts = content?.posts ?? []
  const socialMedia = content?.socialMedia ?? []

  useEffect(() => {
    setBannerIdx(0)
  }, [game?.franchiseKey, game?.pinnedRegion])

  useEffect(() => {
    if (banners.length <= 1) return
    const timer = setInterval(() => {
      setBannerIdx((prev) => (prev + 1) % banners.length)
    }, 5500)
    return () => clearInterval(timer)
  }, [banners.length])

  const filteredPosts = posts.filter((p) => p.type === activeTab)
  const displayPosts = filteredPosts.length > 0 ? filteredPosts.slice(0, 4) : posts.slice(0, 4)

  const currentBanner = banners[bannerIdx]

  return (
    <div className="relative z-10 flex flex-1 flex-col justify-between p-6 pb-5 pointer-events-none">
      {/* Top row: Game title badge + right social links */}
      <div className="flex items-start justify-between">
        <div className="pointer-events-auto flex flex-col gap-1.5">
          {game && (
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-wide text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
                {game.displayName}
              </h1>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold shadow backdrop-blur-md border ${
                  game.pinnedRegion === 'os'
                    ? 'bg-sky-500/80 border-sky-300/40 text-white'
                    : 'bg-amber-400/90 border-amber-200/50 text-slate-950'
                }`}
              >
                {game.pinnedRegion === 'os' ? 'HoYoPlay 国际服' : '米哈游 国服'}
              </span>
            </div>
          )}
        </div>

        {/* Social Media Icons */}
        {socialMedia.length > 0 && (
          <div className="pointer-events-auto flex flex-col gap-2 rounded-2xl bg-black/45 p-2 backdrop-blur-md border border-white/10">
            {socialMedia.slice(0, 5).map((item) => (
              <button
                key={item.id}
                type="button"
                title={item.title || '官方社区'}
                onClick={() => item.link && window.hoyoAPI.openExternalUrl(item.link)}
                className="flex h-8 w-8 items-center justify-center rounded-xl hover:bg-white/15 transition cursor-pointer"
              >
                <img
                  src={item.iconUrl}
                  alt={item.title || ''}
                  className="h-5 w-5 object-contain"
                />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Bottom-left: Official Banner Carousel + News Card */}
      <div className="pointer-events-auto flex flex-col gap-3 w-[360px] max-w-full">
        {currentBanner && currentBanner.imageUrl && (
          <div className="group relative h-[155px] w-full overflow-hidden rounded-2xl border border-white/15 bg-black/50 shadow-2xl">
            <img
              src={currentBanner.imageUrl}
              alt="Official Banner"
              onClick={() =>
                currentBanner.link && window.hoyoAPI.openExternalUrl(currentBanner.link)
              }
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] cursor-pointer"
            />
            {banners.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setBannerIdx((prev) => (prev - 1 + banners.length) % banners.length)
                  }
                  className="absolute left-2 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white/85 opacity-0 group-hover:opacity-100 hover:bg-black/80 transition cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setBannerIdx((prev) => (prev + 1) % banners.length)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white/85 opacity-0 group-hover:opacity-100 hover:bg-black/80 transition cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1.5">
                  {banners.map((b, idx) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBannerIdx(idx)}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        idx === bannerIdx ? 'w-5 bg-amber-400' : 'w-1.5 bg-white/50'
                      }`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {displayPosts.length > 0 && (
          <div className="rounded-2xl bg-black/55 backdrop-blur-xl border border-white/12 p-3.5 shadow-xl">
            <div className="mb-2 flex items-center gap-4 border-b border-white/10 pb-2">
              {POST_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`text-xs font-semibold transition cursor-pointer ${
                    activeTab === tab.key
                      ? 'text-amber-300'
                      : 'text-white/60 hover:text-white/90'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <ul className="space-y-1.5">
              {displayPosts.map((post) => (
                <li key={post.id}>
                  <button
                    type="button"
                    onClick={() => post.link && window.hoyoAPI.openExternalUrl(post.link)}
                    className="group flex w-full items-center justify-between gap-2 text-left text-xs text-white/85 hover:text-amber-300 transition cursor-pointer"
                  >
                    <span className="truncate flex-1">{post.title}</span>
                    <span className="shrink-0 text-[11px] text-white/45 group-hover:text-amber-300/80 flex items-center gap-1">
                      {post.date}
                      <ExternalLink className="h-3 w-3 opacity-0 group-hover:opacity-100 transition" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  )
}
