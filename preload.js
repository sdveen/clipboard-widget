const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('clipboardAPI', {
  getHistory: () => ipcRenderer.invoke('get-history'),
  onUpdate: (callback) => {
    ipcRenderer.on('clipboard-updated', () => callback());
  },
  copyText: (text) => ipcRenderer.invoke('copy-text', text)
});