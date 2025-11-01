// renderer.js - Handles UI logic, tabs, and navigation

// UI references
const backBtn = document.getElementById('back-btn');
const forwardBtn = document.getElementById('forward-btn');
const reloadBtn = document.getElementById('reload-btn');
const addressBar = document.getElementById('address-bar');
const loadingIndicator = document.getElementById('loading-indicator');
const tabsContainer = document.getElementById('tabs');
const newTabBtn = document.getElementById('new-tab-btn');
const menuBtn = document.getElementById('menu-btn');
const menuPopover = document.getElementById('menu-popover');
const menuNewTab = document.getElementById('menu-new-tab');
const menuCopyUrl = document.getElementById('menu-copy-url');

// In-memory tab state for rendering
let tabs = [];
let activeTabId = null;
let isLoading = false;

// Small helpers
function $(sel, el=document) { return el.querySelector(sel); }
function createEl(tag, cls) { const el = document.createElement(tag); if (cls) el.className = cls; return el; }

// Render the tab strip
function renderTabs() {
  tabsContainer.innerHTML = '';
  const frag = document.createDocumentFragment();

  tabs.forEach(tab => {
    const el = createEl('div', 'tab' + (tab.id === activeTabId ? ' active' : ''));
    el.dataset.id = String(tab.id);

    const fav = createEl('img', 'tab-favicon');
    fav.alt = '';
    fav.referrerPolicy = 'no-referrer';
    fav.src = tab.favicon || 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="%23bbb"><circle cx="8" cy="8" r="6"/></svg>');

    const title = createEl('div', 'tab-title');
    title.textContent = tab.title || 'New Tab';

    const close = createEl('button', 'tab-close');
    close.innerHTML = '&times;';
    close.title = 'Close tab';
    close.addEventListener('click', (e) => {
      e.stopPropagation();
      // animate then close
      el.classList.add('closing');
      setTimeout(() => window.electronAPI.closeTab(tab.id), 180);
    });

    el.appendChild(fav);
    el.appendChild(title);
    el.appendChild(close);

    el.addEventListener('click', () => {
      if (activeTabId !== tab.id) {
        window.electronAPI.activateTab(tab.id);
      }
    });

    frag.appendChild(el);
  });

  tabsContainer.appendChild(frag);
}

// Sync navigation buttons
async function updateNavigationButtons() {
  const state = await window.electronAPI.getNavigationState();
  backBtn.disabled = !state.canGoBack;
  forwardBtn.disabled = !state.canGoForward;
}

// Initialize on load
async function initialize() {
  const list = await window.electronAPI.getTabs();
  const active = await window.electronAPI.getActiveTabId();
  tabs = list || [];
  activeTabId = active || (tabs[0] ? tabs[0].id : null);
  renderTabs();

  const currentUrl = await window.electronAPI.getCurrentUrl();
  if (currentUrl) addressBar.value = currentUrl;
  updateNavigationButtons();
}

// Navigation buttons
backBtn.addEventListener('click', () => { window.electronAPI.navigateBack(); });
forwardBtn.addEventListener('click', () => { window.electronAPI.navigateForward(); });
reloadBtn.addEventListener('click', () => { window.electronAPI.reloadPage(); });

// New tab
newTabBtn.addEventListener('click', () => {
  // Let main decide based on settings (homepage or home.html)
  window.electronAPI.createTab(null);
});

// Menu popover
if (menuBtn && menuPopover) {
  function closeMenu() {
    menuPopover.classList.remove('open');
    menuBtn.setAttribute('aria-expanded', 'false');
    document.removeEventListener('click', onDocClick, true);
  }
  function onDocClick(e) {
    if (!menuPopover.contains(e.target) && e.target !== menuBtn) closeMenu();
  }
  menuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = menuPopover.classList.toggle('open');
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) document.addEventListener('click', onDocClick, true);
  });

  menuNewTab?.addEventListener('click', () => {
    window.electronAPI.createTab(null);
    closeMenu();
  });
  menuCopyUrl?.addEventListener('click', async () => {
    try {
      if (addressBar?.value) await navigator.clipboard.writeText(addressBar.value);
    } catch (_) {}
    closeMenu();
  });
}

// Address bar
addressBar.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    const url = addressBar.value.trim();
    if (url) {
      window.electronAPI.navigateTo(url);
      addressBar.blur();
    }
  }
});
addressBar.addEventListener('focus', () => addressBar.select());

// Events from main
window.electronAPI.onTabCreated((data) => {
  const { tab } = data;
  tabs.push({ id: tab.id, title: tab.title || 'New Tab', url: tab.url || '', favicon: tab.favicon || '' });
  renderTabs();
});

window.electronAPI.onTabUpdated(({ tabId, title, favicon }) => {
  const t = tabs.find(t => t.id === tabId);
  if (!t) return;
  if (typeof title === 'string') t.title = title;
  if (typeof favicon === 'string') t.favicon = favicon;
  renderTabs();
});

window.electronAPI.onTabClosed(({ tabId }) => {
  tabs = tabs.filter(t => t.id !== tabId);
  renderTabs();
});

window.electronAPI.onActiveTabChanged(({ tabId }) => {
  activeTabId = tabId;
  renderTabs();
  // Sync URL and nav state will come via other events/requests
  updateNavigationButtons();
});

window.electronAPI.onTabUrlChanged(({ tabId, url }) => {
  const t = tabs.find(t => t.id === tabId);
  if (t) t.url = url;
  if (tabId === activeTabId && url) {
    addressBar.value = url;
  }
});

window.electronAPI.onTabLoadingStarted(({ tabId }) => {
  if (tabId === activeTabId) {
    isLoading = true;
    loadingIndicator.classList.add('active');
    reloadBtn.classList.add('loading');
  }
});

window.electronAPI.onTabLoadingStopped(({ tabId }) => {
  if (tabId === activeTabId) {
    isLoading = false;
    loadingIndicator.classList.remove('active');
    reloadBtn.classList.remove('loading');
    updateNavigationButtons();
  }
});

window.electronAPI.onNavigationState((state) => {
  // When active tab changed or stop loading
  backBtn.disabled = !state.canGoBack;
  forwardBtn.disabled = !state.canGoForward;
});

// Start
initialize();
