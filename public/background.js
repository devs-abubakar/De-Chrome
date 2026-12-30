const INBOX_KEY = 'inbox'
const PAGE_NAMES_KEY = 'pageNames'
const PAGE_URLS_KEY = 'pageUrls'
const PAGE_META_KEY = 'pageMeta' // legacy fallback read only
const ACTIVE_PAGE_KEY = 'activePageId'
const PENDING_PICKER_KEY = 'pendingPicker'

const MENU_ROOT = 'dechrome-root'
const MENU_BOOKMARKS = 'dechrome-bookmarks'
const MENU_DOCK = 'dechrome-dock'
const MENU_BM_PREFIX = 'dechrome-bm-page:'
const MENU_DOCK_PREFIX = 'dechrome-dock-page:'
const MENU_BM_SEP = 'dechrome-bm-sep'
const MENU_DOCK_SEP = 'dechrome-dock-sep'
const MENU_ROOT_SEP = 'dechrome-root-sep'
const MENU_PICKER_BM = 'dechrome-picker-bookmarks'
const MENU_PICKER_DOCK = 'dechrome-picker-dock'
const MENU_PICKER_ROOT = 'dechrome-picker-root'

const HTTP_URL_PATTERNS = ['http://*/*', 'https://*/*']
const CONTEXTS = ['page', 'link']

let badgeTimer = null
let menuQueue = Promise.resolve()
let lastMenuSignature = null

function normalizeUrlKey(raw) {
  return String(raw || '').trim().replace(/\/+$/, '').toLowerCase()
}

function escapeMenuTitle(name) {
  return String(name || 'Page').replace(/&/g, '&&')
}

function formatLinkTitle(rawUrl) {
  try {
    const parsed = new URL(rawUrl)
    const host = parsed.hostname.replace(/^www\./i, '')
    const path = parsed.pathname.replace(/\/+$/, '')
    if (!path || path === '/') return host
    const cleanPath = decodeURIComponent(path).slice(0, 40)
    return `${host}${cleanPath}${path.length > 40 ? '…' : ''}`
  } catch {
    return rawUrl
  }
}

function flashBadge(text, color) {
  if (badgeTimer !== null) {
    clearTimeout(badgeTimer)
    badgeTimer = null
  }
  if (color && chrome.action.setBadgeBackgroundColor) {
    chrome.action.setBadgeBackgroundColor({ color })
  }
  chrome.action.setBadgeText({ text })
  badgeTimer = setTimeout(() => {
    chrome.action.setBadgeText({ text: '' })
    badgeTimer = null
  }, 1300)
}

async function getStoredPageMeta() {
  const data = await chrome.storage.local.get([
    PAGE_NAMES_KEY,
    PAGE_URLS_KEY,
    PAGE_META_KEY,
    ACTIVE_PAGE_KEY,
  ])
  const activePageId =
    typeof data[ACTIVE_PAGE_KEY] === 'string' ? data[ACTIVE_PAGE_KEY] : 'page-home'

  const rawNames = Array.isArray(data[PAGE_NAMES_KEY]) ? data[PAGE_NAMES_KEY] : null
  const rawUrls =
    data[PAGE_URLS_KEY] && typeof data[PAGE_URLS_KEY] === 'object' ? data[PAGE_URLS_KEY] : {}

  let pages = []
  if (rawNames && rawNames.length > 0) {
    pages = rawNames
      .filter((p) => typeof p === 'object' && p !== null && typeof p.id === 'string' && p.id.length > 0)
      .map((p) => {
        const urls = rawUrls[p.id]
        return {
          id: p.id,
          name: typeof p.name === 'string' && p.name.trim() ? p.name.trim() : 'Page',
          bookmarkUrls: Array.isArray(urls?.bookmarkUrls) ? urls.bookmarkUrls : [],
          dockUrls: Array.isArray(urls?.dockUrls) ? urls.dockUrls : [],
        }
      })
  } else {
    const rawPages = Array.isArray(data[PAGE_META_KEY]) ? data[PAGE_META_KEY] : []
    pages = rawPages.filter(
      (p) => typeof p === 'object' && p !== null && typeof p.id === 'string' && p.id.length > 0,
    )
  }

  if (pages.length === 0) {
    return {
      pages: [{ id: activePageId, name: 'Home', bookmarkUrls: [], dockUrls: [] }],
      activePageId,
    }
  }
  return { pages, activePageId }
}

function getMenuSignature(pages) {
  return pages.map((p) => `${p.id}\0${p.name}`).join('\n')
}

function createMenuItem(props) {
  return new Promise((resolve) => {
    chrome.contextMenus.create(props, () => {
      // Read lastError so Chromium doesn't log unchecked runtime errors on rapid updates
      void chrome.runtime.lastError
      resolve()
    })
  })
}

function rebuildContextMenus(force = false) {
  menuQueue = menuQueue
    .then(async () => {
      if (!chrome.contextMenus) return
      const { pages } = await getStoredPageMeta()
      const signature = getMenuSignature(pages)
      if (!force && signature === lastMenuSignature) return
      lastMenuSignature = signature

      await new Promise((resolve) => {
        chrome.contextMenus.removeAll(() => resolve())
      })

      await createMenuItem({
        id: MENU_ROOT,
        title: 'Add to De-chrome',
        contexts: CONTEXTS,
        documentUrlPatterns: HTTP_URL_PATTERNS,
      })

      await createMenuItem({
        id: MENU_BOOKMARKS,
        parentId: MENU_ROOT,
        title: 'Add to Bookmarks',
        contexts: CONTEXTS,
      })

      await createMenuItem({
        id: MENU_DOCK,
        parentId: MENU_ROOT,
        title: 'Add to Dock',
        contexts: CONTEXTS,
      })

      if (pages.length > 1) {
        for (const page of pages) {
          const safeTitle = escapeMenuTitle(page.name)
          await createMenuItem({
            id: `${MENU_BM_PREFIX}${page.id}`,
            parentId: MENU_BOOKMARKS,
            title: safeTitle,
            contexts: CONTEXTS,
          })
          await createMenuItem({
            id: `${MENU_DOCK_PREFIX}${page.id}`,
            parentId: MENU_DOCK,
            title: safeTitle,
            contexts: CONTEXTS,
          })
        }

        await createMenuItem({
          id: MENU_BM_SEP,
          parentId: MENU_BOOKMARKS,
          type: 'separator',
          contexts: CONTEXTS,
        })
        await createMenuItem({
          id: MENU_PICKER_BM,
          parentId: MENU_BOOKMARKS,
          title: 'Choose multiple pages…',
          contexts: CONTEXTS,
        })

        await createMenuItem({
          id: MENU_DOCK_SEP,
          parentId: MENU_DOCK,
          type: 'separator',
          contexts: CONTEXTS,
        })
        await createMenuItem({
          id: MENU_PICKER_DOCK,
          parentId: MENU_DOCK,
          title: 'Choose multiple pages…',
          contexts: CONTEXTS,
        })

        await createMenuItem({
          id: MENU_ROOT_SEP,
          parentId: MENU_ROOT,
          type: 'separator',
          contexts: CONTEXTS,
        })
        await createMenuItem({
          id: MENU_PICKER_ROOT,
          parentId: MENU_ROOT,
          title: 'Choose multiple pages…',
          contexts: CONTEXTS,
        })
      }
    })
    .catch(() => {})

  return menuQueue
}

function isAlreadySaved(urlKey, target, pageId, pages, inbox, activePageId) {
  const page = pages.find((p) => p.id === pageId)
  if (page) {
    const existing = target === 'dock' ? page.dockUrls : page.bookmarkUrls
    if (Array.isArray(existing) && existing.some((u) => normalizeUrlKey(u) === urlKey)) {
      return true
    }
  }

  for (const entry of inbox) {
    if (!entry || typeof entry.url !== 'string') continue
    if (normalizeUrlKey(entry.url) !== urlKey) continue
    const targets =
      Array.isArray(entry.targets) && entry.targets.length > 0 ? entry.targets : ['bookmark']
    if (!targets.includes(target)) continue
    const pageIds =
      Array.isArray(entry.pageIds) && entry.pageIds.length > 0 ? entry.pageIds : [activePageId]
    if (pageIds.includes(pageId)) return true
  }

  return false
}

async function saveSiteToTarget(site, target, pageId) {
  const { pages, activePageId } = await getStoredPageMeta()
  const { [INBOX_KEY]: rawInbox = [] } = await chrome.storage.local.get(INBOX_KEY)
  const inbox = Array.isArray(rawInbox) ? rawInbox : []
  const targetPageId = pageId || activePageId
  const urlKey = normalizeUrlKey(site.url)

  if (isAlreadySaved(urlKey, target, targetPageId, pages, inbox, activePageId)) {
    flashBadge('✓', '#6b7280')
    return
  }

  inbox.push({
    url: site.url,
    title: site.title,
    savedAt: Date.now(),
    ...(site.favIconUrl ? { favIconUrl: site.favIconUrl } : {}),
    targets: [target],
    pageIds: [targetPageId],
  })
  await chrome.storage.local.set({ [INBOX_KEY]: inbox })
  flashBadge('✓', '#16a34a')
}

async function openMultiPagePicker(site, defaultTargets) {
  await chrome.storage.local.set({
    [PENDING_PICKER_KEY]: {
      url: site.url,
      title: site.title,
      ...(site.favIconUrl ? { favIconUrl: site.favIconUrl } : {}),
      defaultTargets,
      createdAt: Date.now(),
    },
  })

  await chrome.windows.create({
    url: chrome.runtime.getURL('picker.html'),
    type: 'popup',
    width: 400,
    height: 520,
    focused: true,
  })
}

function resolveSiteFromClick(info, tab) {
  if (typeof info.linkUrl === 'string' && /^https?:/i.test(info.linkUrl)) {
    const selectionTitle =
      typeof info.selectionText === 'string' ? info.selectionText.trim() : ''
    return {
      url: info.linkUrl,
      title: selectionTitle || formatLinkTitle(info.linkUrl),
      favIconUrl: undefined,
    }
  }

  const pageUrl =
    typeof tab?.url === 'string' && /^https?:/i.test(tab.url)
      ? tab.url
      : typeof info.pageUrl === 'string' && /^https?:/i.test(info.pageUrl)
        ? info.pageUrl
        : null
  if (!pageUrl) return null

  const favIconUrl =
    typeof tab?.favIconUrl === 'string' && /^https?:/i.test(tab.favIconUrl)
      ? tab.favIconUrl
      : undefined

  return {
    url: pageUrl,
    title: (tab?.title && tab.title.trim()) || formatLinkTitle(pageUrl),
    favIconUrl,
  }
}

async function quickSave() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!tab?.url || !/^https?:/i.test(tab.url)) return

  const favIconUrl =
    typeof tab.favIconUrl === 'string' && /^https?:/i.test(tab.favIconUrl)
      ? tab.favIconUrl
      : undefined

  const { activePageId } = await getStoredPageMeta()
  await saveSiteToTarget(
    {
      url: tab.url,
      title: (tab.title && tab.title.trim()) || formatLinkTitle(tab.url),
      favIconUrl,
    },
    'bookmark',
    activePageId,
  )
}

chrome.runtime.onInstalled.addListener(() => {
  void rebuildContextMenus(true)
})

chrome.runtime.onStartup.addListener(() => {
  void rebuildContextMenus(true)
})

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return
  if (PAGE_NAMES_KEY in changes) {
    void rebuildContextMenus(false)
  }
})

chrome.contextMenus.onClicked.addListener((info, tab) => {
  const site = resolveSiteFromClick(info, tab)
  if (!site) return

  const id = String(info.menuItemId || '')
  if (id === MENU_PICKER_BM) {
    void openMultiPagePicker(site, ['bookmark'])
    return
  }
  if (id === MENU_PICKER_DOCK) {
    void openMultiPagePicker(site, ['dock'])
    return
  }
  if (id === MENU_PICKER_ROOT) {
    void openMultiPagePicker(site, ['bookmark', 'dock'])
    return
  }
  if (id.startsWith(MENU_BM_PREFIX)) {
    const pageId = id.slice(MENU_BM_PREFIX.length)
    void saveSiteToTarget(site, 'bookmark', pageId)
    return
  }
  if (id.startsWith(MENU_DOCK_PREFIX)) {
    const pageId = id.slice(MENU_DOCK_PREFIX.length)
    void saveSiteToTarget(site, 'dock', pageId)
    return
  }
  if (id === MENU_BOOKMARKS) {
    void getStoredPageMeta().then(({ pages, activePageId }) => {
      const targetPageId = pages.length === 1 ? pages[0].id : activePageId
      return saveSiteToTarget(site, 'bookmark', targetPageId)
    })
    return
  }
  if (id === MENU_DOCK) {
    void getStoredPageMeta().then(({ pages, activePageId }) => {
      const targetPageId = pages.length === 1 ? pages[0].id : activePageId
      return saveSiteToTarget(site, 'dock', targetPageId)
    })
  }
})

chrome.runtime.onMessage.addListener((message) => {
  if (message && message.type === 'dechrome-badge' && typeof message.text === 'string') {
    flashBadge(message.text, typeof message.color === 'string' ? message.color : undefined)
  }
})

chrome.commands.onCommand.addListener((cmd) => {
  if (cmd === 'quick-save') void quickSave()
})
chrome.action.onClicked.addListener(() => {
  void quickSave()
})

// Serve active wallpaper and normalized 64x64 site icons from Cache API under
// deterministic same-origin extension URLs so multiple open New Tabs share a
// single decoded bitmap in RAM/VRAM instead of duplicating base64 strings.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (url.origin !== self.location.origin) return

  if (url.pathname === '/__dechrome_wallpaper__') {
    event.respondWith(
      caches.open('dechrome-wallpapers-v1').then(async (cache) => {
        const cached = await cache.match('/__dechrome_wallpaper__')
        return cached || new Response(null, { status: 404 })
      }),
    )
    return
  }

  if (url.pathname.startsWith('/__dechrome_favicon__/')) {
    event.respondWith(
      caches.open('dechrome-favicons-v1').then(async (cache) => {
        const cached = await cache.match(url.pathname)
        return cached || new Response(null, { status: 404 })
      }),
    )
  }
})
