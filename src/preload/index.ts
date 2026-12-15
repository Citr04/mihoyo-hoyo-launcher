import { contextBridge, ipcRenderer } from 'electron'
import type { DownloadTaskProgress, HoyoBridgeAPI, Region } from '../shared/types'

const api: HoyoBridgeAPI = {
  getCatalog: (forceRefresh) => ipcRenderer.invoke('hyp:getCatalog', forceRefresh),
  getGameContent: (franchiseKey, region) =>
    ipcRenderer.invoke('hyp:getGameContent', franchiseKey, region),
  pinRegion: (franchiseKey, region) =>
    ipcRenderer.invoke('game:pinRegion', franchiseKey, region),
  scanLocalGames: () => ipcRenderer.invoke('game:scanLocalGames'),
  locateGameFolder: (franchiseKey, region) =>
    ipcRenderer.invoke('game:locateFolder', franchiseKey, region),
  chooseInstallFolder: (franchiseKey, region) =>
    ipcRenderer.invoke('game:chooseInstallFolder', franchiseKey, region),
  clearGamePath: (franchiseKey, region) =>
    ipcRenderer.invoke('game:clearPath', franchiseKey, region),
  launchGame: (franchiseKey, region) =>
    ipcRenderer.invoke('game:launch', franchiseKey, region),
  startDownload: (params) => ipcRenderer.invoke('download:start', params),
  verifyGameFiles: (params) => ipcRenderer.invoke('game:verifyFiles', params),
  pauseDownload: () => ipcRenderer.invoke('download:pause'),
  resumeDownload: () => ipcRenderer.invoke('download:resume'),
  cancelDownload: () => ipcRenderer.invoke('download:cancel'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateVoicePacks: (franchiseKey, region, voicePacks) =>
    ipcRenderer.invoke('settings:updateVoicePacks', franchiseKey, region, voicePacks),
  openGameFolder: (franchiseKey, region) =>
    ipcRenderer.invoke('shell:openGameFolder', franchiseKey, region),
  openExternalUrl: (url) => ipcRenderer.invoke('shell:openExternalUrl', url),
  windowMinimize: () => ipcRenderer.send('window:minimize'),
  windowClose: () => ipcRenderer.send('window:close'),
  onDownloadProgress: (cb) => {
    const handler = (_event: Electron.IpcRendererEvent, progress: DownloadTaskProgress) =>
      cb(progress)
    ipcRenderer.on('download:progress', handler)
    return () => ipcRenderer.removeListener('download:progress', handler)
  },
  onGameRunningChanged: (cb) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      payload: { franchiseKey: string; region: Region; running: boolean }
    ) => cb(payload)
    ipcRenderer.on('game:runningChanged', handler)
    return () => ipcRenderer.removeListener('game:runningChanged', handler)
  }
}

contextBridge.exposeInMainWorld('hoyoAPI', api)
