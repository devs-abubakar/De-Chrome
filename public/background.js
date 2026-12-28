async function quickSave() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!tab?.url || !/^https?:/.test(tab.url)) return // ignore chrome:// pages etc.

  const favIconUrl =
    typeof tab.favIconUrl === 'string' && /^https?:/.test(tab.favIconUrl)
      ? tab.favIconUrl
      : undefined

  // Read-modify-write on an "inbox" queue in extension storage
  const { inbox = [] } = await chrome.storage.local.get('inbox')
  inbox.push({
    url: tab.url,
    title: tab.title || tab.url,
    savedAt: Date.now(),
    ...(favIconUrl ? { favIconUrl } : {}),
  })
  await chrome.storage.local.set({ inbox })

  chrome.action.setBadgeText({ text: '✓' })
  setTimeout(() => chrome.action.setBadgeText({ text: '' }), 1200)
}

chrome.commands.onCommand.addListener((cmd) => {
  if (cmd === 'quick-save') quickSave()
})
chrome.action.onClicked.addListener(quickSave) // clicking the icon also saves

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