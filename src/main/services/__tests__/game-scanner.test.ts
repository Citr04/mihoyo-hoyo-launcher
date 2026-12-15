import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  inspectLocalGameDir,
  parseConfigIni,
  serializeConfigIni,
  writeGameConfigIni
} from '../game-scanner'

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hoyo-scanner-test-'))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('game-scanner', () => {
  it('parses and serializes config.ini accurately', () => {
    const raw = '[General]\r\nchannel=1\r\ncps=hoyoverse\r\ngame_version=5.4.0\r\nsub_channel=0\r\n'
    const parsed = parseConfigIni(raw)
    expect(parsed.game_version).toBe('5.4.0')
    expect(parsed.cps).toBe('hoyoverse')

    const serialized = serializeConfigIni(parsed)
    expect(serialized).toContain('[General]')
    expect(serialized).toContain('game_version=5.4.0')
  })

  it('validates Global Genshin executable and rejects CN mismatch', () => {
    const dir = makeTempDir()
    fs.writeFileSync(path.join(dir, 'GenshinImpact.exe'), 'mock-exe')
    writeGameConfigIni(dir, 'hk4e', 'os', '5.4.0')

    const osCheck = inspectLocalGameDir(dir, 'hk4e', 'os')
    expect(osCheck.valid).toBe(true)
    expect(osCheck.installedVersion).toBe('5.4.0')

    const cnCheck = inspectLocalGameDir(dir, 'hk4e', 'cn')
    expect(cnCheck.valid).toBe(false)
  })

  it('detects region mismatch via cps for shared exe names like StarRail.exe', () => {
    const dir = makeTempDir()
    fs.writeFileSync(path.join(dir, 'StarRail.exe'), 'mock-exe')
    writeGameConfigIni(dir, 'hkrpg', 'cn', '3.1.0')

    expect(inspectLocalGameDir(dir, 'hkrpg', 'cn').valid).toBe(true)
    expect(inspectLocalGameDir(dir, 'hkrpg', 'os').valid).toBe(false)
  })
})
