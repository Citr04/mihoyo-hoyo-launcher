import fs from 'fs'
import path from 'path'
import { execFile } from 'child_process'
import { promisify } from 'util'
import type { Region } from '../../shared/types'

const execFileAsync = promisify(execFile)

export class GameLauncher {
  private runningGames = new Set<string>()
  private watchers = new Map<string, NodeJS.Timeout>()

  isRunning(franchiseKey: string, region: Region): boolean {
    return this.runningGames.has(`${franchiseKey}:${region}`)
  }

  async launch(
    franchiseKey: string,
    region: Region,
    executablePath: string,
    onRunningChanged: (running: boolean) => void
  ): Promise<{ ok: boolean; message?: string }> {
    if (!fs.existsSync(executablePath)) {
      return { ok: false, message: `找不到游戏可执行文件：${executablePath}` }
    }

    const key = `${franchiseKey}:${region}`
    const workingDir = path.dirname(executablePath)
    const exeName = path.basename(executablePath)

    try {
      if (process.platform === 'win32') {
        // Use PowerShell Start-Process so Windows handles UAC elevation cleanly with proper WorkingDirectory
        const escapedExe = executablePath.replace(/'/g, "''")
        const escapedDir = workingDir.replace(/'/g, "''")
        await execFileAsync(
          'powershell.exe',
          [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            `Start-Process -FilePath '${escapedExe}' -WorkingDirectory '${escapedDir}'`
          ],
          { windowsHide: true }
        )
      } else {
        await execFileAsync(executablePath, [], { cwd: workingDir })
      }

      this.runningGames.add(key)
      onRunningChanged(true)
      this.watchProcess(key, exeName, onRunningChanged)
      return { ok: true }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      return { ok: false, message: `启动游戏失败：${msg}` }
    }
  }

  private watchProcess(
    key: string,
    exeName: string,
    onRunningChanged: (running: boolean) => void
  ): void {
    const existing = this.watchers.get(key)
    if (existing) clearInterval(existing)

    let missedChecks = 0
    const timer = setInterval(async () => {
      try {
        const { stdout } = await execFileAsync(
          'tasklist',
          ['/FI', `IMAGENAME eq ${exeName}`, '/NH'],
          { windowsHide: true, timeout: 3000 }
        )
        const alive = stdout.toLowerCase().includes(exeName.toLowerCase())
        if (alive) {
          missedChecks = 0
        } else {
          missedChecks++
          // Allow 2 consecutive misses (covers UAC prompt delay right after launch)
          if (missedChecks >= 3) {
            clearInterval(timer)
            this.watchers.delete(key)
            this.runningGames.delete(key)
            onRunningChanged(false)
          }
        }
      } catch {
        // Ignore transient tasklist failures
      }
    }, 4000)

    this.watchers.set(key, timer)
  }

  dispose(): void {
    for (const timer of this.watchers.values()) {
      clearInterval(timer)
    }
    this.watchers.clear()
    this.runningGames.clear()
  }
}
