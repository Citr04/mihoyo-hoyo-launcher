import path from 'path'
import fs from 'fs'
import { app, BrowserWindow, dialog, ipcMain, nativeImage, shell } from 'electron'
import type {
  DownloadTaskProgress,
  HypBranchInfo,
  HypGamePackageInfo,
  Region,
  UnifiedGameEntry
} from '../shared/types'
import { ConfigStore } from './services/config-store'
import { HypClient } from './services/hyp-client'
import { inspectLocalGameDir, scanInstalledGamesOnWindows } from './services/game-scanner'
import { GameLauncher } from './services/game-launcher'
import { DownloadTaskManager } from './services/task-manager'

const APP_NAME = '米Hoyo启动器'

let mainWindow: BrowserWindow | null = null
let configStore: ConfigStore
const hypClient = new HypClient()
const gameLauncher = new GameLauncher()
const taskManager = new DownloadTaskManager()

function resolveAppIconPath(): string | undefined {
  const candidates = [
    path.join(process.resourcesPath, 'icon.ico'),
    path.join(process.resourcesPath, 'icon.png'),
    path.join(__dirname, '../../resources/icon.ico'),
    path.join(__dirname, '../../resources/icon.png')
  ]
  return candidates.find((p) => fs.existsSync(p))
}

async function buildUnifiedCatalog(forceRefresh = false): Promise<UnifiedGameEntry[]> {
  if (forceRefresh) {
    hypClient.clearCache()
  }

  const [cnGames, osGames, cnBranches, osBranches, cnPkgs, osPkgs] = await Promise.all([
    hypClient.fetchRegionGames('cn', forceRefresh).catch(() => []),
    hypClient.fetchRegionGames('os', forceRefresh).catch(() => []),
    hypClient.fetchRegionBranches('cn', forceRefresh).catch(() => new Map<string, HypBranchInfo>()),
    hypClient.fetchRegionBranches('os', forceRefresh).catch(() => new Map<string, HypBranchInfo>()),
    hypClient.fetchRegionPackages('cn', forceRefresh).catch(() => new Map<string, HypGamePackageInfo>()),
    hypClient.fetchRegionPackages('os', forceRefresh).catch(() => new Map<string, HypGamePackageInfo>())
  ])

  const merged = HypClient.mergeDualRegionGames(cnGames, osGames, (franchiseKey, avail) =>
    configStore.getPinnedRegion(franchiseKey, avail)
  )

  for (const entry of merged) {
    const region = entry.pinnedRegion
    const meta = entry.variants[region]
    if (!meta) continue

    const branches = region === 'cn' ? cnBranches : osBranches
    const pkgs = region === 'cn' ? cnPkgs : osPkgs
    const branch = branches.get(meta.id)
    const pkg = pkgs.get(meta.id)

    const latestVersion = branch?.main?.tag ?? pkg?.main?.version ?? null
    const preDownloadVersion = branch?.pre_download?.tag ?? pkg?.preDownload?.version ?? null

    const savedPath = configStore.getInstallPath(entry.franchiseKey, region)
    let installedVersion: string | null = null
    let executablePath: string | null = null
    let status: UnifiedGameEntry['localState']['status'] = 'not_installed'

    if (savedPath) {
      const inspected = inspectLocalGameDir(savedPath, entry.franchiseKey, region)
      if (inspected.valid && inspected.executablePath) {
        installedVersion = inspected.installedVersion
        executablePath = inspected.executablePath
        if (gameLauncher.isRunning(entry.franchiseKey, region)) {
          status = 'running'
        } else if (latestVersion && installedVersion && installedVersion !== latestVersion) {
          status = 'update_available'
        } else {
          status = 'ready'
        }
      }
    }

    if (taskManager.getActiveKey() === `${entry.franchiseKey}:${region}`) {
      status = 'downloading'
    }

    entry.localState = {
      installPath: savedPath,
      installedVersion,
      latestVersion,
      preDownloadVersion,
      status,
      executablePath
    }
  }

  return merged
}

function createWindow(): void {
  const iconPath = resolveAppIconPath()
  const icon = iconPath ? nativeImage.createFromPath(iconPath) : undefined

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 730,
    minWidth: 1080,
    minHeight: 640,
    frame: false,
    title: APP_NAME,
    icon,
    backgroundColor: '#0e1017',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
}

function registerIpcHandlers(): void {
  ipcMain.handle('hyp:getCatalog', async (_event, forceRefresh = false) => {
    return buildUnifiedCatalog(Boolean(forceRefresh))
  })

  ipcMain.handle('hyp:getGameContent', async (_event, franchiseKey: string, region: Region) => {
    const games = await hypClient.fetchRegionGames(region).catch(() => [])
    const meta = games.find((g) => g.biz.toLowerCase().startsWith(`${franchiseKey}_`))
    if (!meta) {
      return { banners: [], posts: [], socialMedia: [] }
    }
    return hypClient.fetchGameContent(region, meta.id).catch(() => ({
      banners: [],
      posts: [],
      socialMedia: []
    }))
  })

  ipcMain.handle('game:pinRegion', async (_event, franchiseKey: string, region: Region) => {
    configStore.setPinnedRegion(franchiseKey, region)
    return buildUnifiedCatalog(false)
  })

  ipcMain.handle('game:scanLocalGames', async () => {
    const found = await scanInstalledGamesOnWindows()
    for (const item of found) {
      configStore.setInstallPath(item.franchiseKey, item.region, item.installPath)
    }
    const catalog = await buildUnifiedCatalog(false)
    return { found, catalog }
  })

  ipcMain.handle('game:locateFolder', async (_event, franchiseKey: string, region: Region) => {
    if (!mainWindow) return { ok: false, message: '窗口未就绪' }
    const res = await dialog.showOpenDialog(mainWindow, {
      title: `定位本地游戏目录 (${region === 'cn' ? '国服' : '国际服'})`,
      properties: ['openDirectory']
    })
    if (res.canceled || res.filePaths.length === 0) {
      return { ok: false, message: '已取消' }
    }
    const dir = res.filePaths[0]
    const inspected = inspectLocalGameDir(dir, franchiseKey, region)
    if (!inspected.valid) {
      return { ok: false, message: inspected.error ?? '目录校验失败' }
    }
    configStore.setInstallPath(franchiseKey, region, dir)
    const catalog = await buildUnifiedCatalog(false)
    return { ok: true, catalog }
  })

  ipcMain.handle('game:chooseInstallFolder', async (_event, _franchiseKey: string, region: Region) => {
    if (!mainWindow) return null
    const res = await dialog.showOpenDialog(mainWindow, {
      title: `选择游戏安装目录 (${region === 'cn' ? '国服' : '国际服'})`,
      properties: ['openDirectory', 'createDirectory']
    })
    if (res.canceled || res.filePaths.length === 0) return null
    return res.filePaths[0]
  })

  ipcMain.handle('game:clearPath', async (_event, franchiseKey: string, region: Region) => {
    configStore.setInstallPath(franchiseKey, region, null)
    return buildUnifiedCatalog(false)
  })

  ipcMain.handle('game:launch', async (_event, franchiseKey: string, region: Region) => {
    const installPath = configStore.getInstallPath(franchiseKey, region)
    if (!installPath) {
      return { ok: false, message: '尚未配置游戏安装路径' }
    }
    const inspected = inspectLocalGameDir(installPath, franchiseKey, region)
    if (!inspected.valid || !inspected.executablePath) {
      return { ok: false, message: inspected.error ?? '未找到游戏可执行文件' }
    }
    return gameLauncher.launch(franchiseKey, region, inspected.executablePath, (running) => {
      mainWindow?.webContents.send('game:runningChanged', { franchiseKey, region, running })
    })
  })

  const runTask = async (params: {
    franchiseKey: string
    region: Region
    targetDir?: string
    mode: 'install' | 'update' | 'predownload' | 'verify'
    voicePacks?: string[]
  }) => {
    const { franchiseKey, region, mode } = params
    const targetDir = params.targetDir || configStore.getInstallPath(franchiseKey, region)
    if (!targetDir) {
      return { ok: false, message: '请先选择安装目录或定位本地游戏目录' }
    }

    const games = await hypClient.fetchRegionGames(region).catch(() => [])
    const meta = games.find((g) => g.biz.toLowerCase().startsWith(`${franchiseKey}_`))
    if (!meta) {
      return { ok: false, message: '未获取到该区服的游戏信息' }
    }

    const [branches, pkgs] = await Promise.all([
      hypClient.fetchRegionBranches(region).catch(() => new Map<string, HypBranchInfo>()),
      hypClient.fetchRegionPackages(region).catch(() => new Map<string, HypGamePackageInfo>())
    ])

    const voicePacks = params.voicePacks ?? configStore.getVoicePacks(franchiseKey, region)
    configStore.setInstallPath(franchiseKey, region, targetDir)

    // Start async task without blocking IPC response
    void taskManager.start({
      franchiseKey,
      region,
      targetDir,
      mode,
      voicePacks,
      concurrency: configStore.getDownloadConcurrency(),
      branchInfo: branches.get(meta.id),
      packageInfo: pkgs.get(meta.id),
      onProgress: (progress: DownloadTaskProgress) => {
        mainWindow?.webContents.send('download:progress', progress)
      }
    })

    return { ok: true }
  }

  ipcMain.handle('download:start', async (_event, params) => runTask(params))
  ipcMain.handle('game:verifyFiles', async (_event, params) =>
    runTask({ ...params, mode: 'verify' })
  )
  ipcMain.handle('download:pause', () => taskManager.pause())
  ipcMain.handle('download:resume', () => taskManager.resume())
  ipcMain.handle('download:cancel', () => taskManager.cancel())

  ipcMain.handle('settings:get', () => configStore.getAll())
  ipcMain.handle(
    'settings:updateVoicePacks',
    (_event, franchiseKey: string, region: Region, voicePacks: string[]) => {
      configStore.setVoicePacks(franchiseKey, region, voicePacks)
      return configStore.getAll()
    }
  )

  ipcMain.handle('shell:openGameFolder', async (_event, franchiseKey: string, region: Region) => {
    const dir = configStore.getInstallPath(franchiseKey, region)
    if (dir && fs.existsSync(dir)) {
      await shell.openPath(dir)
    }
  })

  ipcMain.handle('shell:openExternalUrl', async (_event, url: string) => {
    if (url && /^https?:\/\//i.test(url)) {
      await shell.openExternal(url)
    }
  })

  ipcMain.on('window:minimize', () => mainWindow?.minimize())
  ipcMain.on('window:close', () => mainWindow?.close())
}

app.whenReady().then(() => {
  app.setName(APP_NAME)
  configStore = new ConfigStore(path.join(app.getPath('userData'), 'config.json'))
  registerIpcHandlers()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  gameLauncher.dispose()
  taskManager.cancel()
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
