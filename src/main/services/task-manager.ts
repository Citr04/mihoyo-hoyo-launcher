import type { DownloadTaskProgress, HypBranchInfo, HypGamePackageInfo, Region } from '../../shared/types'
import { compareVersionStrings } from './hyp-client'
import { SophonEngine, type TaskControl } from './sophon-engine'
import { ArchiveDownloader } from './archive-downloader'

export class DownloadTaskManager {
  private readonly sophon = new SophonEngine()
  private readonly archive = new ArchiveDownloader()
  private activeController: AbortController | null = null
  private paused = false
  private resumeResolvers: Array<() => void> = []
  private activeTaskKey: string | null = null

  isBusy(): boolean {
    return this.activeController !== null
  }

  getActiveKey(): string | null {
    return this.activeTaskKey
  }

  private createControl(): TaskControl {
    const controller = new AbortController()
    this.activeController = controller
    this.paused = false
    this.resumeResolvers = []

    return {
      signal: controller.signal,
      waitIfPaused: async () => {
        if (!this.paused) return
        await new Promise<void>((resolve) => {
          this.resumeResolvers.push(resolve)
        })
      }
    }
  }

  pause(): void {
    this.paused = true
  }

  resume(): void {
    this.paused = false
    const list = this.resumeResolvers.splice(0)
    for (const resolve of list) {
      resolve()
    }
  }

  cancel(): void {
    this.resume()
    if (this.activeController) {
      this.activeController.abort()
      this.activeController = null
    }
    this.activeTaskKey = null
  }

  async start(params: {
    franchiseKey: string
    region: Region
    targetDir: string
    mode: 'install' | 'update' | 'predownload' | 'verify'
    voicePacks: string[]
    concurrency: number
    branchInfo?: HypBranchInfo
    packageInfo?: HypGamePackageInfo
    onProgress: (progress: DownloadTaskProgress) => void
  }): Promise<void> {
    if (this.isBusy()) {
      throw new Error('当前已有下载或校验任务正在进行，请先完成或取消当前任务')
    }

    const { franchiseKey, region, targetDir, mode, voicePacks, concurrency, branchInfo, packageInfo, onProgress } =
      params

    this.activeTaskKey = `${franchiseKey}:${region}`
    const control = this.createControl()

    const emitWrapped = (p: DownloadTaskProgress) => {
      if (this.paused && p.phase === 'downloading') {
        onProgress({ ...p, phase: 'paused', speedBytesPerSec: 0 })
      } else {
        onProgress(p)
      }
    }

    try {
      const branchSpec =
        mode === 'predownload' ? branchInfo?.pre_download : branchInfo?.main

      if (branchSpec && branchSpec.package_id) {
        await this.sophon.runDownloadOrVerify({
          franchiseKey,
          region,
          targetDir,
          branchSpec,
          mode,
          voicePacks,
          concurrency,
          control,
          onProgress: emitWrapped
        })
        return
      }

      if (mode === 'verify') {
        throw new Error('当前游戏未提供 Sophon 资源清单，暂不支持按块校验修复')
      }

      if (mode === 'predownload' && branchInfo?.main?.package_id) {
        throw new Error('当前版本暂无可用的官方预下载资源')
      }

      const pkg = mode === 'predownload' ? packageInfo?.preDownload : packageInfo?.main
      if (
        mode === 'predownload' &&
        pkg &&
        packageInfo?.main?.version &&
        compareVersionStrings(pkg.version, packageInfo.main.version) <= 0
      ) {
        throw new Error('当前版本暂无可用的官方预下载资源')
      }

      if (pkg && pkg.gamePackages.length > 0) {
        await this.archive.runArchiveInstall({
          franchiseKey,
          region,
          targetDir,
          pkg,
          mode,
          voicePacks,
          control,
          onProgress: emitWrapped
        })
        return
      }

      throw new Error('未能从官方接口获取到可用的下载资源包')
    } catch (err) {
      if (control.signal.aborted || (err instanceof Error && err.message === 'ABORTED')) {
        onProgress({
          franchiseKey,
          region,
          mode,
          phase: 'cancelled',
          downloadedBytes: 0,
          totalBytes: 0,
          speedBytesPerSec: 0,
          etaSeconds: 0,
          processedFiles: 0,
          totalFiles: 0
        })
      } else {
        const msg = err instanceof Error ? err.message : String(err)
        onProgress({
          franchiseKey,
          region,
          mode,
          phase: 'error',
          downloadedBytes: 0,
          totalBytes: 0,
          speedBytesPerSec: 0,
          etaSeconds: 0,
          processedFiles: 0,
          totalFiles: 0,
          errorMessage: msg
        })
      }
    } finally {
      this.activeController = null
      this.activeTaskKey = null
      this.paused = false
    }
  }
}
