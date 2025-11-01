// tab-preload.js - Preload for BrowserView contents (tabs)
// Provides a restricted API to the internal home page only.

const { contextBridge, ipcRenderer } = require('electron');

function isHomeContext() {
  try {
    return location.protocol === 'file:' && /\bhome.html$/.test(location.pathname);
  } catch (_) {
    return false;
  }
}

if (isHomeContext()) {
  contextBridge.exposeInMainWorld('electronTabAPI', {
    // Navigation
    navigate: (url) => ipcRenderer.send('navigate-to', url),
    openNewTab: (url) => ipcRenderer.send('create-tab', url || null),

    // Bookmarks
    getBookmarks: () => ipcRenderer.invoke('bookmarks-get'),
    addBookmark: (b) => ipcRenderer.invoke('bookmarks-add', b),
    removeBookmark: (id) => ipcRenderer.invoke('bookmarks-remove', id),
    updateBookmark: (b) => ipcRenderer.invoke('bookmarks-update', b),

    // Settings
    getSettings: () => ipcRenderer.invoke('settings-get'),
    setSettings: (partial) => ipcRenderer.invoke('settings-set', partial),

    // Downloads
    getDownloads: () => ipcRenderer.invoke('downloads-get'),
    controlDownload: ({ id, action }) => ipcRenderer.invoke('downloads-action', { id, action }),
    onDownloadEvent: (cb) => ipcRenderer.on('downloads-updated', (e, payload) => cb(payload)),

    // Session
    getRecentlyClosed: () => ipcRenderer.invoke('session-recently-closed'),
    restoreLastSession: () => ipcRenderer.invoke('session-restore-last'),
  });
}
