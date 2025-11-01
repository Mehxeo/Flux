// main.js - Electron main process for Flux Browser
// This file handles the main application lifecycle and window management

const { app, BrowserWindow, BrowserView, ipcMain, session, shell } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
const store = require('./store');

let mainWindow;
let tabs = [];
let activeTabId = null;
let nextTabId = 1;

const TOOLBAR_HEIGHT = 52; // keep in sync with CSS
const TABBAR_HEIGHT = 44;  // keep in sync with CSS

// Persistent state
let settings = null;
let bookmarks = [];
let downloadsState = { history: [] };
let recentlyClosed = [];

// Active downloads tracking
let downloadIdSeq = 1;
const activeDownloads = new Map();

// Create the main browser window with toolbar
function createWindow() {
  // Create the main window with a fixed toolbar height
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    title: 'Flux Browser',
    webPreferences: {
      // Security best practices
      contextIsolation: true,      // Isolate preload script context
      nodeIntegration: false,       // Don't expose Node.js in renderer
      sandbox: true,                // Enable sandbox for extra security
      preload: path.join(__dirname, 'preload.js')
    },
    backgroundColor: '#ffffff',
    titleBarStyle: 'default',
    show: false // Don't show until ready
  });

  // Load the toolbar UI (HTML)
  mainWindow.loadFile('index.html');

  // Create initial tabs based on startup behavior
  const startup = getStartupTabs();
  if (startup.length > 0) {
    startup.forEach((u, i) => {
      const t = createTab(u);
      if (i === 0) activateTab(t.id);
    });
  } else {
    const firstTab = createTab(getHomeUrlOrExternal());
    activateTab(firstTab.id);
  }

  // Show window when ready to prevent flickering
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // Update BrowserView bounds when window is resized
  mainWindow.on('resize', () => {
    updateBrowserViewBounds();
  });
}

function getHomeFileUrl() {
  const file = path.join(__dirname, 'home.html');
  return pathToFileURL(file).href;
}

function getHomeUrlOrExternal() {
  if (!settings) return getHomeFileUrl();
  const hp = settings.homepage || 'home';
  return hp === 'home' ? getHomeFileUrl() : hp;
}

function getStartupTabs() {
  if (settings?.startup === 'restore') {
    const saved = store.loadSession();
    recentlyClosed = saved.recentlyClosed || [];
    return (saved.tabs || []).map(t => t.url).filter(Boolean);
  }
  if (settings?.startup === 'homepage') {
    return [getHomeUrlOrExternal()];
  }
  return []; // new tab default handled above
}

// Update BrowserView bounds to fit below the toolbar
function updateBrowserViewBounds() {
  const bounds = mainWindow.getBounds();
  const topOffset = TOOLBAR_HEIGHT + TABBAR_HEIGHT;
  const view = getActiveView();
  if (view) {
    view.setBounds({
      x: 0,
      y: topOffset,
      width: bounds.width,
      height: bounds.height - topOffset
    });
  }
}

// IPC handlers for navigation controls
// These respond to button clicks from the renderer process

ipcMain.on('navigate-back', () => {
  const view = getActiveView();
  if (view && view.webContents.canGoBack()) {
    view.webContents.goBack();
  }
});

ipcMain.on('navigate-forward', () => {
  const view = getActiveView();
  if (view && view.webContents.canGoForward()) {
    view.webContents.goForward();
  }
});

ipcMain.on('reload-page', () => {
  const view = getActiveView();
  if (view) view.webContents.reload();
});

ipcMain.on('navigate-to', (event, url) => {
  // Ensure URL has a protocol
  let finalUrl = url.trim();
  
  // If no protocol specified, check if it's a search query or URL
  if (!finalUrl.match(/^https?:\/\//i)) {
    // If it contains spaces or doesn't have a dot, treat as search
    if (finalUrl.includes(' ') || !finalUrl.includes('.')) {
      finalUrl = `https://www.google.com/search?q=${encodeURIComponent(finalUrl)}`;
    } else {
      // Otherwise add https://
      finalUrl = `https://${finalUrl}`;
    }
  }
  const view = getActiveView();
  if (view) view.webContents.loadURL(finalUrl);
});

// Request current URL (for initial load)
ipcMain.handle('get-current-url', () => {
  const view = getActiveView();
  return view ? view.webContents.getURL() : '';
});

// Request navigation state
ipcMain.handle('get-navigation-state', () => {
  const view = getActiveView();
  return {
    canGoBack: view ? view.webContents.canGoBack() : false,
    canGoForward: view ? view.webContents.canGoForward() : false
  };
});

// Tabs: create, activate, close, list
ipcMain.on('create-tab', (event, url) => {
  const target = url && url.trim() ? url : getHomeUrlOrExternal();
  const tab = createTab(target);
  activateTab(tab.id);
});

ipcMain.on('activate-tab', (event, tabId) => {
  activateTab(tabId);
});

ipcMain.on('close-tab', (event, tabId) => {
  closeTab(tabId);
});

ipcMain.handle('get-tabs', () => {
  return tabs.map(({ id, title, url, favicon }) => ({ id, title, url, favicon, active: id === activeTabId }));
});

ipcMain.handle('get-active-tab-id', () => activeTabId);

// Helpers
function getActiveView() {
  const active = tabs.find(t => t.id === activeTabId);
  return active ? active.view : null;
}

function createTab(initialUrl) {
  const id = nextTabId++;
  const view = new BrowserView({
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'tab-preload.js')
    }
  });

  const tab = { id, view, title: 'New Tab', url: '', favicon: '' };
  tabs.push(tab);

  // Wire events for this tab
  view.webContents.on('did-start-loading', () => {
    if (mainWindow) mainWindow.webContents.send('tab-loading-started', { tabId: id });
  });
  view.webContents.on('did-stop-loading', () => {
    if (mainWindow) mainWindow.webContents.send('tab-loading-stopped', { tabId: id });
    // Update navigation state for active tab
    if (id === activeTabId) {
      mainWindow.webContents.send('navigation-state', {
        canGoBack: view.webContents.canGoBack(),
        canGoForward: view.webContents.canGoForward()
      });
    }
  });
  view.webContents.on('did-navigate', (event, url) => {
    tab.url = url;
    if (mainWindow) mainWindow.webContents.send('tab-url-changed', { tabId: id, url });
  });
  view.webContents.on('did-navigate-in-page', (event, url) => {
    tab.url = url;
    if (mainWindow) mainWindow.webContents.send('tab-url-changed', { tabId: id, url });
  });
  view.webContents.on('page-title-updated', (event, title) => {
    tab.title = title;
    if (id === activeTabId) mainWindow.setTitle(`${title} - Flux Browser`);
    if (mainWindow) mainWindow.webContents.send('tab-updated', { tabId: id, title });
  });
  view.webContents.on('page-favicon-updated', (event, favicons) => {
    if (favicons && favicons.length > 0) {
      tab.favicon = favicons[0];
      if (mainWindow) mainWindow.webContents.send('tab-updated', { tabId: id, favicon: tab.favicon });
    }
  });

  // Notify renderer
  if (mainWindow) mainWindow.webContents.send('tab-created', { tab: { id, title: tab.title, url: tab.url, favicon: tab.favicon } });

  // Preload URL
  if (initialUrl) {
    view.webContents.loadURL(initialUrl);
  }

  return tab;
}

function activateTab(id) {
  if (!mainWindow) return;
  const tab = tabs.find(t => t.id === id);
  if (!tab) return;

  // Remove old view
  const currentView = getActiveView();
  if (currentView) {
    try { mainWindow.removeBrowserView(currentView); } catch (_) {}
  }

  activeTabId = id;
  mainWindow.setBrowserView(tab.view);
  updateBrowserViewBounds();

  // Focus the webContents so keyboard works
  tab.view.webContents.focus();

  // Update window title
  if (tab.title) mainWindow.setTitle(`${tab.title} - Flux Browser`);

  // Inform renderer
  mainWindow.webContents.send('active-tab-changed', { tabId: id });
  mainWindow.webContents.send('tab-url-changed', { tabId: id, url: tab.view.webContents.getURL() });
  mainWindow.webContents.send('navigation-state', {
    canGoBack: tab.view.webContents.canGoBack(),
    canGoForward: tab.view.webContents.canGoForward()
  });
  persistSession();
}

function closeTab(id) {
  const idx = tabs.findIndex(t => t.id === id);
  if (idx === -1) return;
  const [tab] = tabs.splice(idx, 1);

  // Track recently closed
  if (tab.url) {
    recentlyClosed.unshift({ url: tab.url, title: tab.title });
    if (recentlyClosed.length > 20) recentlyClosed.length = 20;
    persistSession();
  }

  // If it's currently active, detach view first
  if (mainWindow && tab.view === getActiveView()) {
    try { mainWindow.removeBrowserView(tab.view); } catch (_) {}
  }

  // Destroy the view
  try { tab.view.webContents.destroy(); } catch (_) {}

  // Notify renderer
  if (mainWindow) mainWindow.webContents.send('tab-closed', { tabId: id });

  // Decide next active tab
  if (activeTabId === id) {
    const next = tabs[idx] || tabs[idx - 1] || tabs[0];
    if (next) {
      activateTab(next.id);
    } else {
      // No tabs left, create a new one
      const newTab = createTab(getHomeUrlOrExternal());
      activateTab(newTab.id);
    }
  }
}

// Persistence helpers
function persistSession() {
  const data = {
    tabs: tabs.map(t => ({ id: t.id, url: t.view.webContents.getURL(), title: t.title })),
    activeId: activeTabId,
    recentlyClosed
  };
  store.saveSession(data);
}

function persistDownloadsHistory() {
  store.saveDownloads(downloadsState);
}

// Bookmarks IPC
ipcMain.handle('bookmarks-get', () => bookmarks);
ipcMain.handle('bookmarks-add', (e, b) => {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2,7);
  const item = { id, title: b.title || b.url, url: b.url, folder: b.folder || null, createdAt: Date.now() };
  bookmarks.push(item);
  store.saveBookmarks(bookmarks);
  return item;
});
ipcMain.handle('bookmarks-remove', (e, id) => {
  bookmarks = bookmarks.filter(x => x.id !== id);
  store.saveBookmarks(bookmarks);
  return true;
});
ipcMain.handle('bookmarks-update', (e, b) => {
  const i = bookmarks.findIndex(x => x.id === b.id);
  if (i >= 0) {
    bookmarks[i] = { ...bookmarks[i], ...b };
    store.saveBookmarks(bookmarks);
    return bookmarks[i];
  }
  return null;
});

// Settings IPC
ipcMain.handle('settings-get', () => settings);
ipcMain.handle('settings-set', (e, partial) => {
  settings = { ...settings, ...partial };
  store.saveSettings(settings);
  return settings;
});

// Downloads IPC
ipcMain.handle('downloads-get', () => {
  const active = Array.from(activeDownloads.values()).map(x => ({
    id: x.id,
    filename: x.filename,
    receivedBytes: x.item.getReceivedBytes(),
    totalBytes: x.item.getTotalBytes(),
    state: x.item.isPaused() ? 'paused' : (x.completed ? 'completed' : 'progressing')
  }));
  return [...active, ...downloadsState.history];
});
ipcMain.handle('downloads-action', (e, { id, action }) => {
  const entry = activeDownloads.get(id);
  if (!entry) return false;
  if (action === 'pause') entry.item.pause();
  if (action === 'resume') entry.item.resume();
  if (action === 'cancel') entry.item.cancel();
  return true;
});

// Session IPC
ipcMain.handle('session-recently-closed', () => recentlyClosed);
ipcMain.handle('session-restore-last', () => {
  const saved = store.loadSession();
  if (!saved || !saved.tabs || saved.tabs.length === 0) return false;
  saved.tabs.forEach((t, idx) => {
    const tab = createTab(t.url);
    if (idx === 0) activateTab(tab.id);
  });
  return true;
});

function setupDownloadHandlers() {
  const sess = session.defaultSession;
  if (!sess) return;
  sess.on('will-download', (event, item) => {
    const id = downloadIdSeq++;
    const entry = { id, item, filename: item.getFilename(), completed: false };
    activeDownloads.set(id, entry);
    if (mainWindow) mainWindow.webContents.send('downloads-updated', { id, type: 'start' });

    item.on('updated', () => {
      if (mainWindow) mainWindow.webContents.send('downloads-updated', { id, type: 'progress' });
    });
    item.on('done', (e, state) => {
      const receivedBytes = item.getReceivedBytes();
      const totalBytes = item.getTotalBytes();
      activeDownloads.delete(id);
      const record = { id, filename: item.getFilename(), receivedBytes, totalBytes, state, completedAt: Date.now() };
      downloadsState.history.unshift(record);
      if (downloadsState.history.length > 100) downloadsState.history.length = 100;
      persistDownloadsHistory();
      if (mainWindow) mainWindow.webContents.send('downloads-updated', { id, type: 'done', state });
    });
  });
}

// App lifecycle management
app.whenReady().then(() => {
  // Load persisted state
  settings = store.loadSettings();
  bookmarks = store.loadBookmarks();
  downloadsState = store.loadDownloads();
  const sess = store.loadSession();
  recentlyClosed = sess.recentlyClosed || [];

  setupDownloadHandlers();
  createWindow();

  // On macOS, re-create window when dock icon is clicked
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// Quit when all windows are closed (except on macOS)
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    persistSession();
    app.quit();
  }
});
