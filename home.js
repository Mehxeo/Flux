// home.js - logic for Flux home page (runs in BrowserView via tab-preload)

(function(){
  // Guard if API not available (e.g., if opened in external context)
  if (!window.electronTabAPI) return;

  const api = window.electronTabAPI;

  // Elements
  const searchInput = document.getElementById('searchInput');
  const searchBtn = document.getElementById('searchBtn');
  const settingsBtn = document.getElementById('settingsBtn');
  const quickLinksEl = document.getElementById('quickLinks');
  const bookmarksListEl = document.getElementById('bookmarksList');
  const downloadsListEl = document.getElementById('downloadsList');
  const recentlyClosedEl = document.getElementById('recentlyClosed');
  const restoreSessionBtn = document.getElementById('restoreSessionBtn');
  const addQuickLinkBtn = document.getElementById('addQuickLinkBtn');

  // Settings dialog elements
  const settingsBackdrop = document.getElementById('settingsBackdrop');
  const settingsDialog = document.getElementById('settingsDialog');
  const homepageInput = document.getElementById('homepage');
  const searchSelect = document.getElementById('search');
  const startupSelect = document.getElementById('startup');
  const closeSettingsBtn = document.getElementById('closeSettingsBtn');
  const saveSettingsBtn = document.getElementById('saveSettingsBtn');

  let settings = null;
  let bookmarks = [];
  let downloads = [];
  let recentlyClosed = [];

  function computeSearchUrl(query) {
    const q = encodeURIComponent(query);
    switch (settings?.defaultSearch) {
      case 'duckduckgo': return `https://duckduckgo.com/?q=${q}`;
      case 'bing': return `https://www.bing.com/search?q=${q}`;
      default: return `https://www.google.com/search?q=${q}`;
    }
  }

  function goSearchOrNavigate() {
    const value = searchInput.value.trim();
    if (!value) return;
    let target = value;
    if (!/^https?:\/\//i.test(value) && (value.includes(' ') || !value.includes('.'))) {
      target = computeSearchUrl(value);
    } else if (!/^https?:\/\//i.test(value)) {
      target = 'https://' + value;
    }
    api.navigate(target);
  }

  function applyTheme() {
    const theme = settings?.theme || 'dark';
    document.documentElement.setAttribute('data-theme', theme);
    const accent = settings?.accent || 'lavender';
    const map = { lavender: ['#a78bfa','#60a5fa'], blue: ['#60a5fa','#3b82f6'], teal: ['#14b8a6','#06b6d4'] };
    const [a1, a2] = map[accent] || map.lavender;
    document.documentElement.style.setProperty('--accent1', a1);
    document.documentElement.style.setProperty('--accent2', a2);
  }

  function renderQuickLinks() {
    quickLinksEl.innerHTML = '';
    const links = settings?.quickLinks || [];
    links.forEach(link => {
      const row = document.createElement('div');
      row.className = 'quick-link';
      row.innerHTML = `<img class="ql-fav" src="https://www.google.com/s2/favicons?domain=${encodeURIComponent(link.url)}&sz=32" alt=""/> <div class="ql-title"></div>`;
      row.querySelector('.ql-title').textContent = link.title || link.url;
      row.addEventListener('click', () => api.navigate(link.url));
      quickLinksEl.appendChild(row);
    });
  }

  function renderBookmarks() {
    bookmarksListEl.innerHTML = '';
    (bookmarks || []).slice(0, 8).forEach(b => {
      const item = document.createElement('div');
      item.className = 'list-item';
      item.innerHTML = `<div class="title">${b.title || b.url}</div><div class="actions"><button class="btn open">Open</button><button class="btn remove">Remove</button></div>`;
      item.querySelector('.open').addEventListener('click', () => api.navigate(b.url));
      item.querySelector('.remove').addEventListener('click', async () => {
        await api.removeBookmark(b.id);
        bookmarks = await api.getBookmarks();
        renderBookmarks();
      });
      bookmarksListEl.appendChild(item);
    });
  }

  function renderDownloads() {
    downloadsListEl.innerHTML = '';
    (downloads || []).slice(0, 6).forEach(d => {
      const pct = d.totalBytes > 0 ? Math.floor((d.receivedBytes / d.totalBytes) * 100) : (d.state === 'completed' ? 100 : 0);
      const item = document.createElement('div');
      item.className = 'list-item';
      item.innerHTML = `
        <div class="title">${d.filename} ${d.state !== 'completed' ? `• ${pct}%` : ''}</div>
        <div class="actions"></div>
      `;
      const actions = item.querySelector('.actions');
      if (d.state === 'progressing') {
        const pauseBtn = document.createElement('button'); pauseBtn.className = 'btn'; pauseBtn.textContent = 'Pause';
        pauseBtn.onclick = () => api.controlDownload({ id: d.id, action: 'pause' });
        const cancelBtn = document.createElement('button'); cancelBtn.className = 'btn'; cancelBtn.textContent = 'Cancel';
        cancelBtn.onclick = () => api.controlDownload({ id: d.id, action: 'cancel' });
        actions.append(pauseBtn, cancelBtn);
      } else if (d.state === 'paused') {
        const resumeBtn = document.createElement('button'); resumeBtn.className = 'btn'; resumeBtn.textContent = 'Resume';
        resumeBtn.onclick = () => api.controlDownload({ id: d.id, action: 'resume' });
        const cancelBtn = document.createElement('button'); cancelBtn.className = 'btn'; cancelBtn.textContent = 'Cancel';
        cancelBtn.onclick = () => api.controlDownload({ id: d.id, action: 'cancel' });
        actions.append(resumeBtn, cancelBtn);
      }
      const bar = document.createElement('div'); bar.className = 'progress';
      const fill = document.createElement('span'); fill.style.width = pct + '%';
      bar.appendChild(fill); item.appendChild(bar);
      downloadsListEl.appendChild(item);
    });
  }

  function renderRecentlyClosed() {
    recentlyClosedEl.innerHTML = '';
    (recentlyClosed || []).slice(0, 8).forEach(rc => {
      const item = document.createElement('div'); item.className = 'list-item';
      item.innerHTML = `<div class="title">${rc.title || rc.url}</div><div class="actions"><button class="btn reopen">Reopen</button></div>`;
      item.querySelector('.reopen').addEventListener('click', () => api.openNewTab(rc.url));
      recentlyClosedEl.appendChild(item);
    });
  }

  function openSettings(open) {
    settingsBackdrop.classList.toggle('open', open);
    settingsDialog.classList.toggle('open', open);
  }

  function hydrateSettingsUI() {
    homepageInput.value = settings?.homepage || 'home';
    searchSelect.value = settings?.defaultSearch || 'google';
    startupSelect.value = settings?.startup || 'restore';
    const theme = settings?.theme || 'dark';
    document.querySelectorAll('input[name="theme"]').forEach(r => r.checked = r.value === theme);
  }

  // Events
  searchBtn.addEventListener('click', goSearchOrNavigate);
  searchInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') goSearchOrNavigate(); });
  settingsBtn.addEventListener('click', () => openSettings(true));
  closeSettingsBtn.addEventListener('click', () => openSettings(false));
  saveSettingsBtn.addEventListener('click', async () => {
    const theme = [...document.querySelectorAll('input[name="theme"]')].find(r => r.checked)?.value || 'dark';
    await api.setSettings({
      homepage: homepageInput.value.trim() || 'home',
      defaultSearch: searchSelect.value,
      startup: startupSelect.value,
      theme
    });
    settings = await api.getSettings();
    applyTheme();
    openSettings(false);
  });

  document.querySelectorAll('.accent-dot').forEach(dot => {
    dot.addEventListener('click', async () => {
      await api.setSettings({ accent: dot.dataset.accent });
      settings = await api.getSettings();
      applyTheme();
    });
  });

  addQuickLinkBtn.addEventListener('click', async () => {
    const url = prompt('Enter URL to add to Quick Links:');
    if (!url) return;
    const title = prompt('Title (optional):') || url;
    const links = settings.quickLinks || [];
    links.push({ title, url });
    await api.setSettings({ quickLinks: links });
    settings = await api.getSettings();
    renderQuickLinks();
  });

  restoreSessionBtn.addEventListener('click', async () => {
    await api.restoreLastSession();
  });

  // Live download updates
  api.onDownloadEvent(async () => {
    downloads = await api.getDownloads();
    renderDownloads();
  });

  // Initial load
  (async function init(){
    settings = await api.getSettings();
    bookmarks = await api.getBookmarks();
    downloads = await api.getDownloads();
    recentlyClosed = await api.getRecentlyClosed();

    applyTheme();
    hydrateSettingsUI();
    renderQuickLinks();
    renderBookmarks();
    renderDownloads();
    renderRecentlyClosed();

    // If navigated with #settings, open dialog automatically
    if (location.hash.replace('#','') === 'settings') {
      openSettings(true);
    }
  })();
})();
