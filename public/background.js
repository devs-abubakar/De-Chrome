async function quickSave() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!tab?.url || !/^https?:/.test(tab.url)) return // ignore chrome:// pages etc.

  // Read-modify-write on an "inbox" queue in extension storage
  const { inbox = [] } = await chrome.storage.local.get('inbox')
  inbox.push({ url: tab.url, title: tab.title || tab.url, savedAt: Date.now() })
  await chrome.storage.local.set({ inbox })

  chrome.action.setBadgeText({ text: '✓' })
  setTimeout(() => chrome.action.setBadgeText({ text: '' }), 1200)
}

chrome.commands.onCommand.addListener((cmd) => {
  if (cmd === 'quick-save') quickSave()
})
chrome.action.onClicked.addListener(quickSave) // clicking the icon also saves

// Serve the active custom static wallpaper from Cache API under one deterministic
// extension URL so multiple open New Tabs share a single decoded bitmap in RAM/VRAM.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (url.origin !== self.location.origin || url.pathname !== '/__dechrome_wallpaper__') return
  event.respondWith(
    caches.open('dechrome-wallpapers-v1').then(async (cache) => {
      const cached = await cache.match('/__dechrome_wallpaper__')
      return cached || new Response(null, { status: 404 })
    }),
  )
})