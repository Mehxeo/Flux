// preload.js - Secure bridge between main and renderer processes
// This file exposes safe IPC functions to the renderer while maintaining security

const { contextBridge, ipcRenderer } = require('electron');

// Expose protected methods to the renderer process via contextBridge
// This maintains security by not exposing the entire ipcRenderer
contextBridge.exposeInMainWorld('electronAPI', {
  // Navigation controls - send messages to main process
  navigateBack: () => ipcRenderer.send('navigate-back'),
  navigateForward: () => ipcRenderer.send('navigate-forward'),
  reloadPage: () => ipcRenderer.send('reload-page'),
  navigateTo: (url) => ipcRenderer.send('navigate-to', url),
  createTab: (url) => ipcRenderer.send('create-tab', url),
  activateTab: (tabId) => ipcRenderer.send('activate-tab', tabId),
  closeTab: (tabId) => ipcRenderer.send('close-tab', tabId),
  
  // Get current state - async requests to main process
  getCurrentUrl: () => ipcRenderer.invoke('get-current-url'),
  getNavigationState: () => ipcRenderer.invoke('get-navigation-state'),
  getTabs: () => ipcRenderer.invoke('get-tabs'),
  getActiveTabId: () => ipcRenderer.invoke('get-active-tab-id'),
  
  // Listen for events from main process
  onTabCreated: (callback) => {
    ipcRenderer.on('tab-created', (event, data) => callback(data));
  },
  onTabUpdated: (callback) => {
    ipcRenderer.on('tab-updated', (event, data) => callback(data));
  },
  onTabClosed: (callback) => {
    ipcRenderer.on('tab-closed', (event, data) => callback(data));
  },
  onActiveTabChanged: (callback) => {
    ipcRenderer.on('active-tab-changed', (event, data) => callback(data));
  },
  onTabUrlChanged: (callback) => {
    ipcRenderer.on('tab-url-changed', (event, data) => callback(data));
  },
  onTabLoadingStarted: (callback) => {
    ipcRenderer.on('tab-loading-started', (event, data) => callback(data));
  },
  onTabLoadingStopped: (callback) => {
    ipcRenderer.on('tab-loading-stopped', (event, data) => callback(data));
  },
  onNavigationState: (callback) => {
    ipcRenderer.on('navigation-state', (event, data) => callback(data));
  },

  // Optional: toolbar access to settings/bookmarks (read-only examples)
  getSettings: () => ipcRenderer.invoke('settings-get'),
  getBookmarks: () => ipcRenderer.invoke('bookmarks-get')
});
