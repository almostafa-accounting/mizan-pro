const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('mizanDesktop', {
  loadSync: () => ipcRenderer.sendSync('mz-load'),
  save: (t) => ipcRenderer.send('mz-save', t),
  info: () => ipcRenderer.invoke('mz-info'),
  open: () => ipcRenderer.invoke('mz-open'),
  pickMirror: () => ipcRenderer.invoke('mz-pick-mirror'),
  clearMirror: () => ipcRenderer.invoke('mz-clear-mirror'),
  exportTo: (t) => ipcRenderer.invoke('mz-export', t),
  backupNow: (t) => ipcRenderer.invoke('mz-backup', t),
});
