import fs from 'fs'
import path from 'path'
import { execFile } from 'child_process'
import { promisify } from 'util'
import type { Region, ScanResultItem } from '../../shared/types'

const execFileAsync = promisify(execFile)

export interface GameExecutableRule {
  franchiseKey: string
  region: Region
  executables: string[]
  channel: string
  subChannel: string
  cps: string
}

export const GAME_EXECUTABLE_RULES: GameExecutableRule[] = [
  {
    franchiseKey: 'hk4e',
    region: 'cn',
    executables: ['YuanShen.exe'],
    channel: '1',
    subChannel: '1',
    cps: 'mihoyo'
  },
  {
    franchiseKey: 'hk4e',
    region: 'os',
    executables: ['GenshinImpact.exe'],
    channel: '1',
    subChannel: '0',
    cps: 'hoyoverse'
  },
  {
    franchiseKey: 'hkrpg',
    region: 'cn',
    executables: ['StarRail.exe'],
    channel: '1',
    subChannel: '1',
    cps: 'mihoyo'
  },
  {
    franchiseKey: 'hkrpg',
    region: 'os',
    executables: ['StarRail.exe'],
    channel: '1',
    subChannel: '1',
    cps: 'hoyoverse'
  },
  {
    franchiseKey: 'nap',
    region: 'cn',
    executables: ['ZenlessZoneZero.exe'],
    channel: '1',
    subChannel: '1',
    cps: 'mihoyo'
  },
  {
    franchiseKey: 'nap',
    region: 'os',
    executables: ['ZenlessZoneZero.exe'],
    channel: '1',
    subChannel: '1',
    cps: 'hoyoverse'
  },
  {
    franchiseKey: 'bh3',
    region: 'cn',
    executables: ['BH3.exe'],
    channel: '1',
    subChannel: '1',
    cps: 'mihoyo'
  },
  {
    franchiseKey: 'bh3',
    region: 'os',
    executables: ['BH3.exe'],
    channel: '1',
    subChannel: '1',
    cps: 'hoyoverse'
  }
]

export function getExecutableRule(
  franchiseKey: string,
  region: Region
): GameExecutableRule | undefined {
  return GAME_EXECUTABLE_RULES.find(
    (r) => r.franchiseKey === franchiseKey && r.region === region
  )
}

export interface GameConfigIni {
  game_version?: string
  channel?: string
  sub_channel?: string
  cps?: string
  sdk_version?: string
  [key: string]: string | undefined
}

export function parseConfigIni(content: string): GameConfigIni {
  const result: GameConfigIni = {}
  const lines = content.split(/\r?\n/)
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line || line.startsWith('[') || line.startsWith(';') || line.startsWith('#')) {
      continue
    }
    const eqIdx = line.indexOf('=')
    if (eqIdx <= 0) continue
    const key = line.slice(0, eqIdx).trim()
    const value = line.slice(eqIdx + 1).trim()
    result[key] = value
  }
  return result
}

export function serializeConfigIni(config: GameConfigIni): string {
  const lines = ['[General]']
  for (const [key, value] of Object.entries(config)) {
    if (value !== undefined) {
      lines.push(`${key}=${value}`)
    }
  }
  return lines.join('\r\n') + '\r\n'
}

export function readGameConfigIni(installDir: string): GameConfigIni | null {
  const iniPath = path.join(installDir, 'config.ini')
  if (!fs.existsSync(iniPath)) return null
  try {
    const content = fs.readFileSync(iniPath, 'utf-8')
    return parseConfigIni(content)
  } catch {
    return null
  }
}

export function writeGameConfigIni(
  installDir: string,
  franchiseKey: string,
  region: Region,
  version: string
): void {
  const existing = readGameConfigIni(installDir) ?? {}
  const rule = getExecutableRule(franchiseKey, region)
  const merged: GameConfigIni = {
    channel: existing.channel ?? rule?.channel ?? '1',
    cps: existing.cps ?? rule?.cps ?? (region === 'cn' ? 'mihoyo' : 'hoyoverse'),
    sub_channel: existing.sub_channel ?? rule?.subChannel ?? '1',
    ...existing,
    game_version: version
  }
  const iniPath = path.join(installDir, 'config.ini')
  fs.writeFileSync(iniPath, serializeConfigIni(merged), 'utf-8')
}

export function findExecutableInDir(
  installDir: string,
  franchiseKey: string,
  region: Region
): string | null {
  if (!installDir || !fs.existsSync(installDir)) return null
  const rule = getExecutableRule(franchiseKey, region)
  if (rule) {
    for (const exeName of rule.executables) {
      const fullPath = path.join(installDir, exeName)
      if (fs.existsSync(fullPath)) {
        return fullPath
      }
    }
    return null
  }

  // Fallback for unknown future games: find first non-uninstaller .exe in root dir
  try {
    const entries = fs.readdirSync(installDir)
    const exe = entries.find(
      (name) =>
        name.toLowerCase().endsWith('.exe') &&
        !name.toLowerCase().includes('uninst') &&
        !name.toLowerCase().includes('crash') &&
        !name.toLowerCase().includes('zfgamebrowser')
    )
    return exe ? path.join(installDir, exe) : null
  } catch {
    return null
  }
}

export function inspectLocalGameDir(
  installDir: string,
  franchiseKey: string,
  region: Region
): { valid: boolean; executablePath: string | null; installedVersion: string | null; error?: string } {
  if (!installDir || !fs.existsSync(installDir)) {
    return { valid: false, executablePath: null, installedVersion: null, error: '目录不存在' }
  }

  const executablePath = findExecutableInDir(installDir, franchiseKey, region)
  if (!executablePath) {
    const rule = getExecutableRule(franchiseKey, region)
    const expected = rule ? rule.executables.join(' / ') : '游戏主程序 .exe'
    return {
      valid: false,
      executablePath: null,
      installedVersion: null,
      error: `未在目录中找到对应区服的可执行文件（期望：${expected}）`
    }
  }

  const ini = readGameConfigIni(installDir)
  // For games that share exe names (StarRail/ZZZ/BH3), warn if cps strongly mismatches
  if (ini?.cps && franchiseKey !== 'hk4e') {
    const cpsLower = ini.cps.toLowerCase()
    if (region === 'cn' && cpsLower.includes('hoyoverse')) {
      return {
        valid: false,
        executablePath,
        installedVersion: ini.game_version ?? null,
        error: '检测到该目录为国际服客户端，与当前选择的「国服」不匹配'
      }
    }
    if (region === 'os' && (cpsLower === 'mihoyo' || cpsLower.includes('bilibili'))) {
      return {
        valid: false,
        executablePath,
        installedVersion: ini.game_version ?? null,
        error: '检测到该目录为国服客户端，与当前选择的「国际服」不匹配'
      }
    }
  }

  return {
    valid: true,
    executablePath,
    installedVersion: ini?.game_version ?? null
  }
}

async function queryRegistryPaths(): Promise<string[]> {
  if (process.platform !== 'win32') return []
  const candidateDirs = new Set<string>()
  const regKeys = [
    'HKCU\\Software\\miHoYo\\HYP',
    'HKCU\\Software\\Cognosphere\\HYP',
    'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall'
  ]

  for (const key of regKeys) {
    try {
      const { stdout } = await execFileAsync('reg', ['query', key, '/s'], {
        timeout: 4000,
        windowsHide: true
      })
      const lines = stdout.split(/\r?\n/)
      for (const line of lines) {
        const match = line.match(/REG_SZ\s+([A-Za-z]:\\[^\r\n]+)/)
        if (!match) continue
        const rawPath = match[1].trim().replace(/^"|"$/g, '')
        const cleanDir = rawPath.toLowerCase().endsWith('.exe')
          ? path.dirname(rawPath)
          : rawPath
        if (fs.existsSync(cleanDir)) {
          candidateDirs.add(cleanDir)
          // Also check common child folder names used by HYP
          for (const sub of ['games', 'Genshin Impact game', 'Star Rail Games', 'ZenlessZoneZero Game', 'Games']) {
            const subPath = path.join(cleanDir, sub)
            if (fs.existsSync(subPath)) {
              candidateDirs.add(subPath)
            }
          }
        }
      }
    } catch {
      // Registry key might not exist on this PC
    }
  }

  return Array.from(candidateDirs)
}

export async function scanInstalledGamesOnWindows(): Promise<ScanResultItem[]> {
  const dirs = await queryRegistryPaths()
  const expandedDirs = new Set<string>(dirs)

  // Expand one level of subdirectories for container folders like "HoYoPlay/games"
  for (const dir of dirs) {
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true })
      for (const entry of entries) {
        if (entry.isDirectory()) {
          expandedDirs.add(path.join(dir, entry.name))
        }
      }
    } catch {
      // ignore unreadable dirs
    }
  }

  const found: ScanResultItem[] = []
  const seen = new Set<string>()

  for (const dir of expandedDirs) {
    for (const rule of GAME_EXECUTABLE_RULES) {
      const key = `${rule.franchiseKey}:${rule.region}`
      if (seen.has(key)) continue
      const inspected = inspectLocalGameDir(dir, rule.franchiseKey, rule.region)
      if (inspected.valid && inspected.executablePath) {
        seen.add(key)
        found.push({
          franchiseKey: rule.franchiseKey,
          region: rule.region,
          installPath: dir,
          installedVersion: inspected.installedVersion,
          executablePath: inspected.executablePath
        })
      }
    }
  }

  return found
}
