import fs from 'fs'
import path from 'path'
import Seven from 'node-7z'
import sevenBin from '7zip-bin'
import type { DownloadTaskProgress, HypArchivePackage, Region } from '../../shared/types'
import { computeFileMd5, type TaskControl } from './sophon-engine'
import { writeGameConfigIni } from './game-scanner'

export class ArchiveDownloader {
  private readonly fetchFn: typeof fetch

  constructor(fetchFn: typeof fetch = fetch) {
    this.fetchFn = fetchFn
  }

  private async downloadFileWithResume(
    url: string,
    destPath: string,
    expectedMd5: string,
    control: TaskControl,
    onDeltaBytes: (bytes: number) => void
  ): Promise<void> {
    let existingSize = 0
    if (fs.existsSync(destPath)) {
      const stat = fs.statSync(destPath)
      existingSize = stat.size
      if (expectedMd5 && existingSize > 0) {
        const md5 = await computeFileMd5(destPath)
        if (md5 === expectedMd5.toLowerCase()) {
          onDeltaBytes(existingSize)
          return
        }
      }
    }

    const headers: Record<string, string> = {
      'User-Agent': 'HoYoUnifiedLauncher/1.0'
    }
    if (existingSize > 0) {
      headers['Range'] = `bytes=${existingSize}-`
    }

    const res = await this.fetchFn(url, { headers, signal: control.signal })
    if (!res.ok && res.status !== 206) {
      throw new Error(`压缩包下载失败 HTTP ${res.status}: ${url}`)
    }

    const isResume = res.status === 206 && existingSize > 0
    if (isResume) {
      onDeltaBytes(existingSize)
    }

    const writeStream = fs.createWriteStream(destPath, {
      flags: isResume ? 'a' : 'w'
    })

    if (!res.body) {
      writeStream.close()
      throw new Error('响应流为空')
    }

    const reader = res.body.getReader()
    try {
      while (true) {
        await control.waitIfPaused()
        if (control.signal.aborted) {
          throw new Error('ABORTED')
        }
        const { done, value } = await reader.read()
        if (done) break
        if (value) {
          writeStream.write(value)
          onDeltaBytes(value.byteLength)
        }
      }
    } finally {
      await new Promise<void>((resolve) => writeStream.end(resolve))
    }

    if (expectedMd5) {
      const actualMd5 = await computeFileMd5(destPath)
      if (actualMd5 !== expectedMd5.toLowerCase()) {
        fs.unlinkSync(destPath)
        throw new Error(`压缩包 MD5 校验失败: ${path.basename(destPath)}`)
      }
    }
  }

  private async extractArchive(archivePath: string, targetDir: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const stream = Seven.extractFull(archivePath, targetDir, {
        $bin: sevenBin.path7za,
        overwrite: 'a'
      })
      stream.on('end', () => resolve())
      stream.on('error', (err: unknown) => reject(err))
    })
  }

  async runArchiveInstall(params: {
    franchiseKey: string
    region: Region
    targetDir: string
    pkg: HypArchivePackage
    mode: 'install' | 'update' | 'predownload'
    voicePacks: string[]
    control: TaskControl
    onProgress: (progress: DownloadTaskProgress) => void
  }): Promise<void> {
    const { franchiseKey, region, targetDir, pkg, mode, voicePacks, control, onProgress } = params

    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true })
    }

    const wantedVoices = new Set(voicePacks.map((v) => v.toLowerCase()))
    const filesToDownload = [
      ...pkg.gamePackages,
      ...pkg.audioPackages.filter((a) => wantedVoices.has(a.language.toLowerCase()))
    ]

    const totalBytes = filesToDownload.reduce((s, f) => s + f.size, 0)
    let downloadedBytes = 0
    let lastTick = Date.now()
    let lastBytes = 0
    let speed = 0

    const tempDir = path.join(targetDir, '.hoyo_temp')
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true })
    }

    const downloadedPaths: string[] = []

    for (let i = 0; i < filesToDownload.length; i++) {
      const item = filesToDownload[i]
      const fileName = path.basename(new URL(item.url).pathname)
      const destPath = path.join(tempDir, fileName)

      await this.downloadFileWithResume(item.url, destPath, item.md5, control, (delta) => {
        downloadedBytes += delta
        const now = Date.now()
        const sec = (now - lastTick) / 1000
        if (sec >= 0.5) {
          speed = Math.max(0, (downloadedBytes - lastBytes) / sec)
          lastTick = now
          lastBytes = downloadedBytes
        }
        const eta = speed > 0 ? Math.ceil(Math.max(0, totalBytes - downloadedBytes) / speed) : 0
        onProgress({
          franchiseKey,
          region,
          mode,
          phase: 'downloading',
          downloadedBytes,
          totalBytes,
          speedBytesPerSec: speed,
          etaSeconds: eta,
          processedFiles: i,
          totalFiles: filesToDownload.length,
          currentFile: fileName
        })
      })
      downloadedPaths.push(destPath)
    }

    if (mode !== 'predownload') {
      // Extract only primary archives (for split .001/.002, extract only .001)
      const extractTargets = downloadedPaths.filter((p) => {
        const lower = p.toLowerCase()
        if (/\.\d{3}$/.test(lower)) {
          return lower.endsWith('.001')
        }
        return true
      })

      for (let i = 0; i < extractTargets.length; i++) {
        const archive = extractTargets[i]
        onProgress({
          franchiseKey,
          region,
          mode,
          phase: 'extracting',
          downloadedBytes: totalBytes,
          totalBytes,
          speedBytesPerSec: 0,
          etaSeconds: 0,
          processedFiles: i,
          totalFiles: extractTargets.length,
          currentFile: `正在解压 ${path.basename(archive)}...`
        })
        await this.extractArchive(archive, targetDir)
      }

      // Cleanup temporary archives
      for (const p of downloadedPaths) {
        fs.unlinkSync(p)
      }
      fs.rmSync(tempDir, { recursive: true, force: true })

      writeGameConfigIni(targetDir, franchiseKey, region, pkg.version)
    }

    onProgress({
      franchiseKey,
      region,
      mode,
      phase: 'completed',
      downloadedBytes: totalBytes,
      totalBytes,
      speedBytesPerSec: 0,
      etaSeconds: 0,
      processedFiles: filesToDownload.length,
      totalFiles: filesToDownload.length
    })
  }
}
