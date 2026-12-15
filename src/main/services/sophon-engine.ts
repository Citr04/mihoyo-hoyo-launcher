import crypto from 'crypto'
import fs from 'fs'
import path from 'path'
import { decompress } from 'fzstd'
import type { DownloadTaskProgress, HypBranchInfo, Region } from '../../shared/types'
import { REGION_ENDPOINTS } from './hyp-client'
import { decodeSophonManifest, isZstdBuffer, type SophonAssetProperty } from './sophon-proto'
import { writeGameConfigIni } from './game-scanner'

interface SophonBuildResponse {
  retcode: number
  message: string
  data?: {
    build_id: string
    tag: string
    manifests: Array<{
      category_id: string
      category_name: string
      matching_field: string
      manifest: {
        id: string
        checksum: string
        compressed_size: string
        uncompressed_size: string
      }
      manifest_download: {
        encryption: number
        password: string
        compression: number
        url_prefix: string
        url_suffix: string
      }
      chunk_download: {
        encryption: number
        password: string
        compression: number
        url_prefix: string
        url_suffix: string
      }
      stats: {
        compressed_size: string
        uncompressed_size: string
        file_count: string
        chunk_count: string
      }
    }>
  }
}

export async function computeFileMd5(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('md5')
    const stream = fs.createReadStream(filePath)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('error', reject)
    stream.on('end', () => resolve(hash.digest('hex').toLowerCase()))
  })
}

export function computeBufferMd5(buf: Uint8Array): string {
  return crypto.createHash('md5').update(buf).digest('hex').toLowerCase()
}

export interface TaskControl {
  signal: AbortSignal
  waitIfPaused: () => Promise<void>
}

export class SophonEngine {
  private readonly fetchFn: typeof fetch

  constructor(fetchFn: typeof fetch = fetch) {
    this.fetchFn = fetchFn
  }

  async fetchBuildInfo(
    region: Region,
    branchSpec: NonNullable<HypBranchInfo['main']>
  ): Promise<NonNullable<SophonBuildResponse['data']>> {
    const ep = REGION_ENDPOINTS[region]
    const qs = new URLSearchParams({
      branch: branchSpec.branch,
      package_id: branchSpec.package_id,
      password: branchSpec.password,
      plat_app: ep.platApp
    })
    const url = `${ep.downloaderApiBase}/getBuild?${qs.toString()}`

    let res = await this.fetchFn(url, {
      method: 'POST',
      headers: { 'User-Agent': 'HoYoUnifiedLauncher/1.0' }
    })
    if (res.status === 405) {
      res = await this.fetchFn(url, {
        method: 'GET',
        headers: { 'User-Agent': 'HoYoUnifiedLauncher/1.0' }
      })
    }
    if (!res.ok) {
      throw new Error(`Sophon getBuild HTTP ${res.status}`)
    }
    const json = (await res.json()) as SophonBuildResponse
    if (json.retcode !== 0 || !json.data) {
      throw new Error(`Sophon getBuild error ${json.retcode}: ${json.message}`)
    }
    return json.data
  }

  private selectCategories(
    manifests: NonNullable<SophonBuildResponse['data']>['manifests'],
    voicePacks: string[]
  ) {
    const wantedVoices = new Set(voicePacks.map((v) => v.toLowerCase()))
    return manifests.filter((m) => {
      const field = (m.matching_field || '').toLowerCase()
      if (field === 'game' || field === '' || field === 'base') return true
      if (wantedVoices.has(field)) return true
      if (field.startsWith('audio_') && wantedVoices.has(field.slice('audio_'.length))) return true
      return false
    })
  }

  private async downloadBuffer(url: string, signal: AbortSignal): Promise<Uint8Array> {
    const res = await this.fetchFn(url, {
      headers: { 'User-Agent': 'HoYoUnifiedLauncher/1.0' },
      signal
    })
    if (!res.ok) {
      throw new Error(`Download failed HTTP ${res.status}: ${url}`)
    }
    const arr = await res.arrayBuffer()
    return new Uint8Array(arr)
  }

  private async downloadAssetChunks(
    asset: SophonAssetProperty,
    chunkUrlPrefix: string,
    chunkUrlSuffix: string,
    targetDir: string,
    control: TaskControl,
    onChunkBytes: (bytes: number) => void
  ): Promise<void> {
    const destPath = path.join(targetDir, asset.assetName)
    const destDir = path.dirname(destPath)
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true })
    }

    // Empty file
    if (asset.assetSize === 0 || asset.assetChunks.length === 0) {
      fs.writeFileSync(destPath, Buffer.alloc(0))
      return
    }

    const tempPath = `${destPath}.hoyo_part`
    const fh = await fs.promises.open(tempPath, 'w')
    try {
      await fh.truncate(asset.assetSize)
      for (const chunk of asset.assetChunks) {
        await control.waitIfPaused()
        if (control.signal.aborted) {
          throw new Error('ABORTED')
        }

        const prefix = chunkUrlPrefix.endsWith('/') ? chunkUrlPrefix : `${chunkUrlPrefix}/`
        const chunkUrl = `${prefix}${chunk.chunkName}${chunkUrlSuffix || ''}`
        let rawChunk = await this.downloadBuffer(chunkUrl, control.signal)
        onChunkBytes(rawChunk.byteLength)

        const data = isZstdBuffer(rawChunk) ? decompress(rawChunk) : rawChunk
        if (chunk.chunkDecompressedHashMd5) {
          const actualMd5 = computeBufferMd5(data)
          if (actualMd5 !== chunk.chunkDecompressedHashMd5.toLowerCase()) {
            // Retry once on transient corruption
            rawChunk = await this.downloadBuffer(chunkUrl, control.signal)
            const retryData = isZstdBuffer(rawChunk) ? decompress(rawChunk) : rawChunk
            const retryMd5 = computeBufferMd5(retryData)
            if (retryMd5 !== chunk.chunkDecompressedHashMd5.toLowerCase()) {
              throw new Error(`分块校验失败: ${asset.assetName} (${chunk.chunkName})`)
            }
            await fh.write(retryData, 0, retryData.byteLength, chunk.chunkOnFileOffset)
            continue
          }
        }
        await fh.write(data, 0, data.byteLength, chunk.chunkOnFileOffset)
      }
    } catch (err) {
      await fh.close().catch(() => {})
      await fs.promises.unlink(tempPath).catch(() => {})
      throw err
    }

    await fh.close()

    if (asset.assetHashMd5) {
      const actualFileMd5 = await computeFileMd5(tempPath)
      if (actualFileMd5 !== asset.assetHashMd5.toLowerCase()) {
        await fs.promises.unlink(tempPath).catch(() => {})
        throw new Error(`文件 MD5 校验失败: ${asset.assetName}`)
      }
    }

    await fs.promises.rename(tempPath, destPath)
  }

  async runDownloadOrVerify(params: {
    franchiseKey: string
    region: Region
    targetDir: string
    branchSpec: NonNullable<HypBranchInfo['main']>
    mode: 'install' | 'update' | 'predownload' | 'verify'
    voicePacks: string[]
    concurrency: number
    control: TaskControl
    onProgress: (progress: DownloadTaskProgress) => void
  }): Promise<void> {
    const {
      franchiseKey,
      region,
      targetDir,
      branchSpec,
      mode,
      voicePacks,
      concurrency,
      control,
      onProgress
    } = params

    const emit = (partial: Partial<DownloadTaskProgress>) => {
      onProgress({
        franchiseKey,
        region,
        mode,
        phase: 'preparing',
        downloadedBytes: 0,
        totalBytes: 0,
        speedBytesPerSec: 0,
        etaSeconds: 0,
        processedFiles: 0,
        totalFiles: 0,
        ...partial
      })
    }

    emit({ phase: 'preparing', currentFile: '正在拉取 Sophon 清单...' })
    const buildData = await this.fetchBuildInfo(region, branchSpec)
    const selected = this.selectCategories(buildData.manifests, voicePacks)
    if (selected.length === 0) {
      throw new Error('未找到匹配的 Sophon 资源清单')
    }

    interface AssetWorkItem {
      asset: SophonAssetProperty
      chunkPrefix: string
      chunkSuffix: string
    }

    const allItems: AssetWorkItem[] = []
    for (const cat of selected) {
      await control.waitIfPaused()
      if (control.signal.aborted) throw new Error('ABORTED')

      const mPrefix = cat.manifest_download.url_prefix.endsWith('/')
        ? cat.manifest_download.url_prefix
        : `${cat.manifest_download.url_prefix}/`
      const manifestUrl = `${mPrefix}${cat.manifest.id}${cat.manifest_download.url_suffix || ''}`
      const manifestBuf = await this.downloadBuffer(manifestUrl, control.signal)
      const parsed = decodeSophonManifest(manifestBuf)

      for (const asset of parsed.assets) {
        // AssetType === 64 indicates directory entry in Sophon
        if (asset.assetType === 64 || !asset.assetName) continue
        allItems.push({
          asset,
          chunkPrefix: cat.chunk_download.url_prefix,
          chunkSuffix: cat.chunk_download.url_suffix || ''
        })
      }
    }

    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true })
    }

    // Step 1: Scan existing local files to determine what needs download / repair
    const pendingItems: AssetWorkItem[] = []
    let checkedCount = 0
    const totalFiles = allItems.length

    for (const item of allItems) {
      await control.waitIfPaused()
      if (control.signal.aborted) throw new Error('ABORTED')

      const destPath = path.join(targetDir, item.asset.assetName)
      let valid = false
      if (fs.existsSync(destPath)) {
        try {
          const stat = fs.statSync(destPath)
          if (stat.size === item.asset.assetSize) {
            if (!item.asset.assetHashMd5) {
              valid = true
            } else {
              const md5 = await computeFileMd5(destPath)
              valid = md5 === item.asset.assetHashMd5.toLowerCase()
            }
          }
        } catch {
          valid = false
        }
      }

      if (!valid) {
        pendingItems.push(item)
      }
      checkedCount++
      if (checkedCount % 25 === 0 || checkedCount === totalFiles) {
        emit({
          phase: 'verifying',
          processedFiles: checkedCount,
          totalFiles,
          currentFile: item.asset.assetName
        })
      }
    }

    // Step 2: Download missing / corrupted files concurrently
    const totalDownloadBytes = pendingItems.reduce(
      (sum, it) => sum + it.asset.assetChunks.reduce((s, c) => s + (c.chunkSize || 0), 0),
      0
    )

    let downloadedBytes = 0
    let repairedFiles = 0
    let cursor = 0
    let lastTickTime = Date.now()
    let lastTickBytes = 0
    let currentSpeed = 0

    const reportProgress = (currentFile?: string) => {
      const now = Date.now()
      const elapsedSec = (now - lastTickTime) / 1000
      if (elapsedSec >= 0.5) {
        currentSpeed = Math.max(0, (downloadedBytes - lastTickBytes) / elapsedSec)
        lastTickTime = now
        lastTickBytes = downloadedBytes
      }
      const remaining = Math.max(0, totalDownloadBytes - downloadedBytes)
      const eta = currentSpeed > 0 ? Math.ceil(remaining / currentSpeed) : 0
      emit({
        phase: 'downloading',
        downloadedBytes,
        totalBytes: totalDownloadBytes,
        speedBytesPerSec: currentSpeed,
        etaSeconds: eta,
        processedFiles: totalFiles - pendingItems.length + repairedFiles,
        totalFiles,
        repairedFiles,
        currentFile
      })
    }

    const workerCount = Math.max(1, Math.min(concurrency, pendingItems.length || 1))
    const workers: Promise<void>[] = []

    for (let w = 0; w < workerCount; w++) {
      workers.push(
        (async () => {
          while (true) {
            await control.waitIfPaused()
            if (control.signal.aborted) throw new Error('ABORTED')

            const idx = cursor++
            if (idx >= pendingItems.length) break
            const item = pendingItems[idx]

            await this.downloadAssetChunks(
              item.asset,
              item.chunkPrefix,
              item.chunkSuffix,
              targetDir,
              control,
              (bytes) => {
                downloadedBytes += bytes
                reportProgress(item.asset.assetName)
              }
            )
            repairedFiles++
            reportProgress(item.asset.assetName)
          }
        })()
      )
    }

    await Promise.all(workers)

    // Write config.ini for install / update (not predownload)
    if (mode !== 'predownload') {
      writeGameConfigIni(targetDir, franchiseKey, region, buildData.tag || branchSpec.tag)
    }

    emit({
      phase: 'completed',
      downloadedBytes: totalDownloadBytes,
      totalBytes: totalDownloadBytes,
      processedFiles: totalFiles,
      totalFiles,
      repairedFiles
    })
  }
}
