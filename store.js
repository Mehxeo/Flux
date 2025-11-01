// store.js - Lightweight JSON persistence for Flux
// Stores settings, bookmarks, downloads history, and session state under app.getPath('userData')

const fs = require('fs');
const path = require('path');
const { app } = require('electron');

function ensureDir(p) {
  try { fs.mkdirSync(p, { recursive: true }); } catch (_) {}
}

function readJSON(filePath, defaultValue) {
  try {
    if (!fs.existsSync(filePath)) return defaultValue;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (e) {
    console.error('Failed to read JSON', filePath, e);
    return defaultValue;
  }
}

function writeJSON(filePath, data) {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  } catch (e) {
    console.error('Failed to write JSON', filePath, e);
  }
}

function getDataDir() {
  const dir = path.join(app.getPath('userData'), 'flux-data');
  ensureDir(dir);
  return dir;
}

function file(name) {
  return path.join(getDataDir(), name);
}

const defaults = {
  settings: {
    homepage: 'home', // 'home' for internal page, or a URL
    defaultSearch: 'google', // 'google' | 'duckduckgo' | 'bing'
    theme: 'dark', // 'dark' | 'light'
    startup: 'restore', // 'restore' | 'newtab' | 'homepage'
    accent: 'lavender', // 'lavender' | 'blue' | 'teal'
    quickLinks: [
      { title: 'Google', url: 'https://www.google.com' },
      { title: 'GitHub', url: 'https://github.com' },
      { title: 'YouTube', url: 'https://www.youtube.com' },
      { title: 'Wikipedia', url: 'https://www.wikipedia.org' }
    ]
  },
  bookmarks: [],
  downloads: { history: [] },
  session: { tabs: [], activeId: null, recentlyClosed: [] }
};

module.exports = {
  // Generic
  read(name, defKey) {
    const def = defaults[defKey] ?? {};
    return readJSON(file(name), def);
  },
  write(name, data) { writeJSON(file(name), data); },

  // Typed helpers
  loadSettings() { return readJSON(file('settings.json'), defaults.settings); },
  saveSettings(s) { writeJSON(file('settings.json'), s); },

  loadBookmarks() { return readJSON(file('bookmarks.json'), defaults.bookmarks); },
  saveBookmarks(b) { writeJSON(file('bookmarks.json'), b); },

  loadDownloads() { return readJSON(file('downloads.json'), defaults.downloads); },
  saveDownloads(d) { writeJSON(file('downloads.json'), d); },

  loadSession() { return readJSON(file('session.json'), defaults.session); },
  saveSession(s) { writeJSON(file('session.json'), s); }
};
