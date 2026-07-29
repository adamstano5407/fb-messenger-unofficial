const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('settingsAPI', {
    get: (key) => ipcRenderer.invoke('settings:get', key),

    getAll: () => ipcRenderer.invoke('settings:get-all'),

    set: (key, value) =>
        ipcRenderer.invoke('settings:set', key, value),
});