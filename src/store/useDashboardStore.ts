import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { deleteBlobAsset, idbStateStorage } from '../lib/storage'
import {
  detectIconKey,
  fetchOfflineFavicon,
  migrateLegacyFavicon,
  pruneFaviconCache,
} from '../lib/favicons'
import { notifyUndo } from '../lib/notify'
import {
  DEFAULT_THEME_TOKENS,
  readCachedThemeTokens,
  writeCachedThemeTokens,
} from '../lib/themeTokens'
import { getHostname, normalizeUrlKey } from '../lib/url'
import type {
  BackupPayload,
  BookmarkItem,
  DashboardPage,
  DockItem,
  ExtractedPalette,
  ProfileSettings,
  QuickSaveEntry,
  QuickSaveTarget,
  TaskItem,
  TaskTag,
  ThemeTokens,
} from '../types'

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

const DEFAULT_TASKS: TaskItem[] = [
  {
    id: 'task-1',
    title: 'Design extension landing page',
    completed: false,
    tag: 'high',
    tagTone: 'high',
    createdAt: 1,
  },
  {
    id: 'task-2',
    title: 'Review code PR #24',
    completed: false,
    tag: 'Due 2:00 PM',
    tagTone: 'due',
    createdAt: 2,
  },
  {
    id: 'task-3',
    title: 'Update bookmark icons',
    completed: true,
    createdAt: 3,
  },
]

const DEFAULT_BOOKMARKS: BookmarkItem[] = [
  { id: 'bm-1', title: 'GitHub', url: 'https://github.com', iconKey: 'github', createdAt: 1 },
  {
    id: 'bm-2',
    title: 'Stack Overflow',
    url: 'https://stackoverflow.com',
    iconKey: 'stackoverflow',
    createdAt: 2,
  },
  {
    id: 'bm-3',
    title: 'Wikipedia',
    url: 'https://www.wikipedia.org',
    iconKey: 'wikipedia',
    createdAt: 3,
  },
  {
    id: 'bm-4',
    title: 'MDN Docs',
    url: 'https://developer.mozilla.org',
    iconKey: 'mdn',
    createdAt: 4,
  },
  { id: 'bm-5', title: 'Figma', url: 'https://www.figma.com', iconKey: 'figma', createdAt: 5 },
  { id: 'bm-6', title: 'YouTube', url: 'https://www.youtube.com', iconKey: 'youtube', createdAt: 6 },
]

const DEFAULT_DOCK_ITEMS: DockItem[] = [
  { id: 'dock-1', title: 'Gmail', url: 'https://mail.google.com', iconKey: 'gmail' },
  { id: 'dock-2', title: 'Calendar', url: 'https://calendar.google.com', iconKey: 'gcalendar' },
  { id: 'dock-3', title: 'Drive', url: 'https://drive.google.com', iconKey: 'gdrive' },
  { id: 'dock-4', title: 'YouTube', url: 'https://www.youtube.com', iconKey: 'youtube' },
  { id: 'dock-5', title: 'Notion', url: 'https://www.notion.so', iconKey: 'notion' },
  { id: 'dock-6', title: 'GitHub', url: 'https://github.com', iconKey: 'github' },
  { id: 'dock-7', title: 'Figma', url: 'https://www.figma.com', iconKey: 'figma' },
  { id: 'dock-8', title: 'Spotify', url: 'https://open.spotify.com', iconKey: 'spotify' },
]

const DEFAULT_SETTINGS: ProfileSettings = {
  name: '',
  avatarKey: null,
  wallpaperPreset: 'default',
  wallpaperKind: 'image',
  wallpaperPaused: false,
  customWallpaperKey: null,
  wallpaperPosterKey: null,
  lowRamMode: false,
  autoTheme: true,
  glassMode: 'auto',
  colorScheme: 'tonal-spot',
  tintedDockIcons: false,
  manualAccent: '#475569',
  tintStrength: 0.45,
  showSearch: true,
  showSearchWordmark: true,
  searchEngine: 'google',
  tasksPinned: true,
  bookmarksExpanded: true,
  showCompletedTasks: false,
  use24Hour: false,
  tasksOffset: { x: 0, y: 0 },
  bookmarksOffset: { x: 0, y: 0 },
  onboardingCompleted: false,
}

const DEFAULT_PAGE_ID = 'page-home'

function createDefaultPages(): DashboardPage[] {
  return [
    {
      id: DEFAULT_PAGE_ID,
      name: 'Home',
      tasks: DEFAULT_TASKS,
      bookmarks: DEFAULT_BOOKMARKS,
      dockItems: DEFAULT_DOCK_ITEMS,
    },
  ]
}

function updatePageById(
  pages: DashboardPage[],
  pageId: string,
  updater: (page: DashboardPage) => DashboardPage,
): DashboardPage[] {
  return pages.map((p) => (p.id === pageId ? updater(p) : p))
}

function syncActivePage(
  state: Pick<DashboardState, 'pages' | 'activePageId'>,
  patch: Partial<Pick<DashboardPage, 'tasks' | 'bookmarks' | 'dockItems'>>,
): DashboardPage[] {
  return updatePageById(state.pages, state.activePageId, (p) => ({ ...p, ...patch }))
}

interface DashboardState {
  pages: DashboardPage[]
  activePageId: string
  tasks: TaskItem[]
  bookmarks: BookmarkItem[]
  dockItems: DockItem[]
  settings: ProfileSettings
  themeTokens: ThemeTokens
  themeConfigKey: string | null
  extractedPalette: ExtractedPalette | null
  paletteCacheKey: string | null
  hydrated: boolean

  // Pages / Boards (share the same settings across every board)
  switchPage: (id: string) => void
  addPage: (name: string) => string
  renamePage: (id: string, name: string) => void
  duplicatePage: (id: string) => string | null
  deletePage: (id: string) => void

  // Tasks
  addTask: (title: string, tag?: string, tagTone?: TaskTag) => void
  toggleTask: (id: string) => void
  updateTask: (id: string, patch: { title?: string; tag?: string; tagTone?: TaskTag }) => void
  deleteTask: (id: string) => void
  clearCompletedTasks: () => void
  reorderActiveTasks: (reorderedActive: TaskItem[]) => void

  // Bookmarks
  addBookmark: (title: string, url: string, iconKey?: string, cachedFavicon?: string) => string
  updateBookmark: (
    id: string,
    patch: Partial<Pick<BookmarkItem, 'title' | 'url' | 'iconKey' | 'cachedFavicon'>>,
  ) => void
  deleteBookmark: (id: string) => void
  setBookmarks: (bookmarks: BookmarkItem[]) => void
  importQuickSaves: (entries: QuickSaveEntry[]) => number

  // Dock
  addDockItem: (title: string, url: string, iconKey?: string, cachedFavicon?: string) => string
  updateDockItem: (
    id: string,
    patch: Partial<Pick<DockItem, 'title' | 'url' | 'iconKey' | 'cachedFavicon'>>,
  ) => void
  deleteDockItem: (id: string) => void
  setDockItems: (items: DockItem[]) => void

  // Profile & Theme
  updateSettings: (patch: Partial<ProfileSettings>) => void
  setThemeTokens: (tokens: ThemeTokens, configKey?: string) => void
  setExtractedPalette: (palette: ExtractedPalette, cacheKey: string) => void

  // Backup / Reset
  clearStarterContent: () => void
  createBackup: () => BackupPayload
  restoreBackup: (payload: BackupPayload) => void
  resetAll: () => Promise<void>
  setHydrated: (value: boolean) => void
}

export const useDashboardStore = create<DashboardState>()(
  persist(
    (set, get) => ({
      pages: createDefaultPages(),
      activePageId: DEFAULT_PAGE_ID,
      tasks: DEFAULT_TASKS,
      bookmarks: DEFAULT_BOOKMARKS,
      dockItems: DEFAULT_DOCK_ITEMS,
      settings: DEFAULT_SETTINGS,
      themeTokens: readCachedThemeTokens() ?? DEFAULT_THEME_TOKENS,
      themeConfigKey: null,
      extractedPalette: null,
      paletteCacheKey: null,
      hydrated: false,

      switchPage: (id) => {
        const state = get()
        if (id === state.activePageId) return
        const target = state.pages.find((p) => p.id === id)
        if (!target) return
        const syncedPages = syncActivePage(state, {
          tasks: state.tasks,
          bookmarks: state.bookmarks,
          dockItems: state.dockItems,
        })
        const nextActive = syncedPages.find((p) => p.id === id) ?? target
        set({
          pages: syncedPages,
          activePageId: nextActive.id,
          tasks: nextActive.tasks,
          bookmarks: nextActive.bookmarks,
          dockItems: nextActive.dockItems,
        })
      },

      addPage: (name) => {
        const state = get()
        const cleanName = name.trim() || `Page ${state.pages.length + 1}`
        const id = uid('page')
        const newPage: DashboardPage = {
          id,
          name: cleanName.slice(0, 40),
          tasks: [],
          bookmarks: [],
          dockItems: [],
        }
        const syncedPages = syncActivePage(state, {
          tasks: state.tasks,
          bookmarks: state.bookmarks,
          dockItems: state.dockItems,
        })
        set({
          pages: [...syncedPages, newPage],
          activePageId: id,
          tasks: [],
          bookmarks: [],
          dockItems: [],
        })
        return id
      },

      renamePage: (id, name) => {
        const cleanName = name.trim().slice(0, 40)
        if (!cleanName) return
        set((state) => ({
          pages: updatePageById(state.pages, id, (p) => ({ ...p, name: cleanName })),
        }))
      },

      duplicatePage: (id) => {
        const state = get()
        const syncedPages = syncActivePage(state, {
          tasks: state.tasks,
          bookmarks: state.bookmarks,
          dockItems: state.dockItems,
        })
        const source = syncedPages.find((p) => p.id === id)
        if (!source) return null
        const newId = uid('page')
        const copy: DashboardPage = {
          id: newId,
          name: `${source.name} Copy`.slice(0, 40),
          tasks: source.tasks.map((t) => ({ ...t, id: uid('task') })),
          bookmarks: source.bookmarks.map((b) => ({ ...b, id: uid('bm') })),
          dockItems: source.dockItems.map((d) => ({ ...d, id: uid('dock') })),
        }
        const sourceIdx = syncedPages.findIndex((p) => p.id === id)
        const nextPages = [...syncedPages]
        nextPages.splice(sourceIdx + 1, 0, copy)
        set({
          pages: nextPages,
          activePageId: newId,
          tasks: copy.tasks,
          bookmarks: copy.bookmarks,
          dockItems: copy.dockItems,
        })
        return newId
      },

      deletePage: (id) => {
        const state = get()
        if (state.pages.length <= 1) return
        const syncedPages = syncActivePage(state, {
          tasks: state.tasks,
          bookmarks: state.bookmarks,
          dockItems: state.dockItems,
        })
        const idx = syncedPages.findIndex((p) => p.id === id)
        if (idx === -1) return
        const removed = syncedPages[idx]
        const remaining = syncedPages.filter((p) => p.id !== id)
        const nextActive =
          id === state.activePageId
            ? remaining[Math.max(0, idx - 1)]
            : remaining.find((p) => p.id === state.activePageId) ?? remaining[0]
        set({
          pages: remaining,
          activePageId: nextActive.id,
          tasks: nextActive.tasks,
          bookmarks: nextActive.bookmarks,
          dockItems: nextActive.dockItems,
        })
        notifyUndo({
          title: 'Page deleted',
          itemName: removed.name,
          onUndo: () => {
            set((cur) => {
              if (cur.pages.some((p) => p.id === removed.id)) return cur
              const nextPages = [...cur.pages]
              nextPages.splice(Math.min(idx, nextPages.length), 0, removed)
              return { pages: nextPages }
            })
          },
        })
      },

      addTask: (title, tag, tagTone) => {
        const cleanTitle = title.trim()
        if (!cleanTitle) return
        const cleanTag = tag?.trim() || undefined
        set((state) => {
          const nextTasks: TaskItem[] = [
            {
              id: uid('task'),
              title: cleanTitle,
              completed: false,
              tag: cleanTag,
              tagTone: cleanTag ? (tagTone ?? 'due') : undefined,
              createdAt: Date.now(),
            },
            ...state.tasks,
          ]
          return {
            tasks: nextTasks,
            pages: syncActivePage(state, { tasks: nextTasks }),
          }
        })
      },

      toggleTask: (id) =>
        set((state) => {
          const nextTasks = state.tasks.map((t) =>
            t.id === id ? { ...t, completed: !t.completed } : t,
          )
          return {
            tasks: nextTasks,
            pages: syncActivePage(state, { tasks: nextTasks }),
          }
        }),

      updateTask: (id, patch) =>
        set((state) => {
          const nextTasks = state.tasks.map((t) => {
            if (t.id !== id) return t
            const nextTitle = patch.title !== undefined ? patch.title.trim() || t.title : t.title
            const nextTag = patch.tag !== undefined ? patch.tag.trim() || undefined : t.tag
            return {
              ...t,
              title: nextTitle,
              tag: nextTag,
              tagTone: nextTag ? (patch.tagTone ?? t.tagTone ?? 'due') : undefined,
            }
          })
          return {
            tasks: nextTasks,
            pages: syncActivePage(state, { tasks: nextTasks }),
          }
        }),

      deleteTask: (id) => {
        const state = get()
        const targetPageId = state.activePageId
        const prev = state.tasks
        const idx = prev.findIndex((t) => t.id === id)
        if (idx === -1) return
        const removed = prev[idx]
        const nextTasks = prev.filter((t) => t.id !== id)
        set({
          tasks: nextTasks,
          pages: updatePageById(state.pages, targetPageId, (p) => ({ ...p, tasks: nextTasks })),
        })
        notifyUndo({
          title: 'Task deleted',
          itemName: removed.title,
          onUndo: () => {
            set((cur) => {
              const targetPage = cur.pages.find((p) => p.id === targetPageId)
              if (!targetPage || targetPage.tasks.some((t) => t.id === removed.id)) return cur
              const restored = [...targetPage.tasks]
              restored.splice(Math.min(idx, restored.length), 0, removed)
              return {
                pages: updatePageById(cur.pages, targetPageId, (p) => ({ ...p, tasks: restored })),
                ...(cur.activePageId === targetPageId ? { tasks: restored } : {}),
              }
            })
          },
        })
      },

      clearCompletedTasks: () => {
        const state = get()
        const targetPageId = state.activePageId
        const prev = state.tasks
        const completed = prev.filter((t) => t.completed)
        if (completed.length === 0) return
        const nextTasks = prev.filter((t) => !t.completed)
        set({
          tasks: nextTasks,
          pages: updatePageById(state.pages, targetPageId, (p) => ({ ...p, tasks: nextTasks })),
        })
        notifyUndo({
          title: `Cleared ${completed.length} completed ${completed.length === 1 ? 'task' : 'tasks'}`,
          itemName: completed.map((t) => t.title).join(', '),
          onUndo: () => {
            set((cur) => {
              const targetPage = cur.pages.find((p) => p.id === targetPageId)
              if (!targetPage) return cur
              const existing = new Set(targetPage.tasks.map((t) => t.id))
              const restore = completed.filter((t) => !existing.has(t.id))
              if (restore.length === 0) return cur
              const restored = [...targetPage.tasks, ...restore]
              return {
                pages: updatePageById(cur.pages, targetPageId, (p) => ({ ...p, tasks: restored })),
                ...(cur.activePageId === targetPageId ? { tasks: restored } : {}),
              }
            })
          },
        })
      },

      reorderActiveTasks: (reorderedActive) =>
        set((state) => {
          const completed = state.tasks.filter((t) => t.completed)
          const nextTasks = [...reorderedActive, ...completed]
          return {
            tasks: nextTasks,
            pages: syncActivePage(state, { tasks: nextTasks }),
          }
        }),

      addBookmark: (title, url, iconKey, cachedFavicon) => {
        const id = uid('bm')
        const cleanTitle = title.trim() || getHostname(url)
        set((state) => {
          const nextBookmarks = [
            ...state.bookmarks,
            {
              id,
              title: cleanTitle,
              url,
              iconKey,
              cachedFavicon,
              createdAt: Date.now(),
            },
          ]
          return {
            bookmarks: nextBookmarks,
            pages: syncActivePage(state, { bookmarks: nextBookmarks }),
          }
        })
        return id
      },

      updateBookmark: (id, patch) =>
        set((state) => {
          const nextBookmarks = state.bookmarks.map((b) => (b.id === id ? { ...b, ...patch } : b))
          return {
            bookmarks: nextBookmarks,
            pages: syncActivePage(state, { bookmarks: nextBookmarks }),
          }
        }),

      deleteBookmark: (id) => {
        const state = get()
        const targetPageId = state.activePageId
        const prev = state.bookmarks
        const idx = prev.findIndex((b) => b.id === id)
        if (idx === -1) return
        const removed = prev[idx]
        const nextBookmarks = prev.filter((b) => b.id !== id)
        set({
          bookmarks: nextBookmarks,
          pages: updatePageById(state.pages, targetPageId, (p) => ({
            ...p,
            bookmarks: nextBookmarks,
          })),
        })
        notifyUndo({
          title: 'Bookmark removed',
          itemName: removed.title,
          onUndo: () => {
            set((cur) => {
              const targetPage = cur.pages.find((p) => p.id === targetPageId)
              if (!targetPage || targetPage.bookmarks.some((b) => b.id === removed.id)) return cur
              const restored = [...targetPage.bookmarks]
              restored.splice(Math.min(idx, restored.length), 0, removed)
              return {
                pages: updatePageById(cur.pages, targetPageId, (p) => ({
                  ...p,
                  bookmarks: restored,
                })),
                ...(cur.activePageId === targetPageId ? { bookmarks: restored } : {}),
              }
            })
          },
        })
      },

      setBookmarks: (bookmarks) =>
        set((state) => ({
          bookmarks,
          pages: syncActivePage(state, { bookmarks }),
        })),

      importQuickSaves: (entries) => {
        if (entries.length === 0) return 0
        const state = get()
        const syncedPages = syncActivePage(state, {
          tasks: state.tasks,
          bookmarks: state.bookmarks,
          dockItems: state.dockItems,
        })

        // Clone per-page bookmark/dock arrays lazily only for pages we actually touch
        const pendingBookmarks = new Map<string, BookmarkItem[]>()
        const pendingDock = new Map<string, DockItem[]>()
        const bookmarkKeysByPage = new Map<string, Set<string>>()
        const dockKeysByPage = new Map<string, Set<string>>()
        const pagesById = new Map(syncedPages.map((p) => [p.id, p]))
        const faviconsToFetch = new Map<string, string | undefined>()

        let addedCount = 0

        for (const entry of entries) {
          const normUrl = normalizeUrlKey(entry.url)
          if (!normUrl) continue
          const targets: QuickSaveTarget[] =
            entry.targets && entry.targets.length > 0 ? entry.targets : ['bookmark']
          const pageIds =
            entry.pageIds && entry.pageIds.length > 0 ? entry.pageIds : [state.activePageId]
          const cleanTitle = (entry.title || getHostname(entry.url)).slice(0, 64)
          const hasPresetIcon = Boolean(detectIconKey(entry.url))

          for (const pageId of pageIds) {
            const page = pagesById.get(pageId)
            if (!page) continue

            if (targets.includes('bookmark')) {
              let keys = bookmarkKeysByPage.get(pageId)
              if (!keys) {
                keys = new Set(page.bookmarks.map((b) => normalizeUrlKey(b.url)))
                bookmarkKeysByPage.set(pageId, keys)
              }
              if (!keys.has(normUrl)) {
                keys.add(normUrl)
                const additions = pendingBookmarks.get(pageId) ?? []
                additions.push({
                  id: uid('bm'),
                  title: cleanTitle,
                  url: entry.url,
                  createdAt: entry.savedAt || Date.now(),
                })
                pendingBookmarks.set(pageId, additions)
                addedCount++
                if (!hasPresetIcon && !faviconsToFetch.has(normUrl)) {
                  faviconsToFetch.set(normUrl, entry.favIconUrl)
                }
              }
            }

            if (targets.includes('dock')) {
              let keys = dockKeysByPage.get(pageId)
              if (!keys) {
                keys = new Set(page.dockItems.map((d) => normalizeUrlKey(d.url)))
                dockKeysByPage.set(pageId, keys)
              }
              if (!keys.has(normUrl)) {
                keys.add(normUrl)
                const additions = pendingDock.get(pageId) ?? []
                additions.push({
                  id: uid('dock'),
                  title: cleanTitle,
                  url: entry.url,
                })
                pendingDock.set(pageId, additions)
                addedCount++
                if (!hasPresetIcon && !faviconsToFetch.has(normUrl)) {
                  faviconsToFetch.set(normUrl, entry.favIconUrl)
                }
              }
            }
          }
        }

        if (addedCount > 0) {
          const nextPages = syncedPages.map((page) => {
            const addedBm = pendingBookmarks.get(page.id)
            const addedDock = pendingDock.get(page.id)
            if (!addedBm && !addedDock) return page
            return {
              ...page,
              ...(addedBm ? { bookmarks: [...addedBm, ...page.bookmarks] } : {}),
              ...(addedDock ? { dockItems: [...page.dockItems, ...addedDock] } : {}),
            }
          })
          const nextActive = nextPages.find((p) => p.id === state.activePageId) ?? nextPages[0]
          set({
            pages: nextPages,
            bookmarks: nextActive.bookmarks,
            dockItems: nextActive.dockItems,
          })

          for (const entry of entries) {
            const normUrl = normalizeUrlKey(entry.url)
            if (faviconsToFetch.has(normUrl)) {
              const preferredIconUrl = faviconsToFetch.get(normUrl)
              faviconsToFetch.delete(normUrl)
              void fetchOfflineFavicon(entry.url, { preferredIconUrl })
            }
          }
        }

        return addedCount
      },

      addDockItem: (title, url, iconKey, cachedFavicon) => {
        const id = uid('dock')
        const cleanTitle = title.trim() || getHostname(url)
        set((state) => {
          const nextDock = [...state.dockItems, { id, title: cleanTitle, url, iconKey, cachedFavicon }]
          return {
            dockItems: nextDock,
            pages: syncActivePage(state, { dockItems: nextDock }),
          }
        })
        return id
      },

      updateDockItem: (id, patch) =>
        set((state) => {
          const nextDock = state.dockItems.map((d) => (d.id === id ? { ...d, ...patch } : d))
          return {
            dockItems: nextDock,
            pages: syncActivePage(state, { dockItems: nextDock }),
          }
        }),

      deleteDockItem: (id) => {
        const state = get()
        const targetPageId = state.activePageId
        const prev = state.dockItems
        const idx = prev.findIndex((d) => d.id === id)
        if (idx === -1) return
        const removed = prev[idx]
        const nextDock = prev.filter((d) => d.id !== id)
        set({
          dockItems: nextDock,
          pages: updatePageById(state.pages, targetPageId, (p) => ({ ...p, dockItems: nextDock })),
        })
        notifyUndo({
          title: 'Removed from Dock',
          itemName: removed.title,
          onUndo: () => {
            set((cur) => {
              const targetPage = cur.pages.find((p) => p.id === targetPageId)
              if (!targetPage || targetPage.dockItems.some((d) => d.id === removed.id)) return cur
              const restored = [...targetPage.dockItems]
              restored.splice(Math.min(idx, restored.length), 0, removed)
              return {
                pages: updatePageById(cur.pages, targetPageId, (p) => ({
                  ...p,
                  dockItems: restored,
                })),
                ...(cur.activePageId === targetPageId ? { dockItems: restored } : {}),
              }
            })
          },
        })
      },

      setDockItems: (dockItems) =>
        set((state) => ({
          dockItems,
          pages: syncActivePage(state, { dockItems }),
        })),

      updateSettings: (patch) =>
        set((state) => ({
          settings: { ...state.settings, ...patch },
        })),

      setThemeTokens: (tokens, configKey) => {
        writeCachedThemeTokens(tokens)
        set(configKey !== undefined ? { themeTokens: tokens, themeConfigKey: configKey } : { themeTokens: tokens })
      },

      setExtractedPalette: (palette, cacheKey) =>
        set({ extractedPalette: palette, paletteCacheKey: cacheKey }),

      clearStarterContent: () =>
        set((state) => {
          const nextPages = syncActivePage(state, {
            tasks: [],
            bookmarks: [],
            dockItems: [],
          })
          return {
            pages: nextPages,
            tasks: [],
            bookmarks: [],
            dockItems: [],
          }
        }),

      createBackup: () => {
        const state = get()
        const syncedPages = syncActivePage(state, {
          tasks: state.tasks,
          bookmarks: state.bookmarks,
          dockItems: state.dockItems,
        })
        const {
          avatarKey: _a,
          customWallpaperKey: _w,
          wallpaperPosterKey: _p,
          ...portableSettings
        } = state.settings
        void _a
        void _w
        void _p
        return {
          version: 1,
          exportedAt: new Date().toISOString(),
          tasks: state.tasks,
          bookmarks: state.bookmarks,
          dockItems: state.dockItems,
          pages: syncedPages,
          activePageId: state.activePageId,
          settings: portableSettings,
        }
      },

      restoreBackup: (payload) => {
        set((state) => {
          const mergedSettings: ProfileSettings = {
            ...state.settings,
            ...payload.settings,
            onboardingCompleted: true,
          }
          if (Array.isArray(payload.pages) && payload.pages.length > 0) {
            const activeId = payload.pages.some((p) => p.id === payload.activePageId)
              ? (payload.activePageId as string)
              : payload.pages[0].id
            const active = payload.pages.find((p) => p.id === activeId) ?? payload.pages[0]
            return {
              pages: payload.pages,
              activePageId: active.id,
              tasks: active.tasks,
              bookmarks: active.bookmarks,
              dockItems: active.dockItems,
              settings: mergedSettings,
            }
          }
          const nextTasks = Array.isArray(payload.tasks) ? payload.tasks : state.tasks
          const nextBookmarks = Array.isArray(payload.bookmarks) ? payload.bookmarks : state.bookmarks
          const nextDock = Array.isArray(payload.dockItems) ? payload.dockItems : state.dockItems
          const pages = createDefaultPages()
          pages[0] = {
            ...pages[0],
            tasks: nextTasks,
            bookmarks: nextBookmarks,
            dockItems: nextDock,
          }
          return {
            pages,
            activePageId: pages[0].id,
            tasks: nextTasks,
            bookmarks: nextBookmarks,
            dockItems: nextDock,
            settings: mergedSettings,
          }
        })
      },

      resetAll: async () => {
        const { avatarKey, customWallpaperKey, wallpaperPosterKey } = get().settings
        if (avatarKey) await deleteBlobAsset(avatarKey)
        if (customWallpaperKey) await deleteBlobAsset(customWallpaperKey)
        if (wallpaperPosterKey) await deleteBlobAsset(wallpaperPosterKey)
        await pruneFaviconCache([])
        writeCachedThemeTokens(DEFAULT_THEME_TOKENS)
        set({
          pages: createDefaultPages(),
          activePageId: DEFAULT_PAGE_ID,
          tasks: DEFAULT_TASKS,
          bookmarks: DEFAULT_BOOKMARKS,
          dockItems: DEFAULT_DOCK_ITEMS,
          settings: DEFAULT_SETTINGS,
          themeTokens: DEFAULT_THEME_TOKENS,
          themeConfigKey: null,
          extractedPalette: null,
          paletteCacheKey: null,
        })
      },

      setHydrated: (value) => set({ hydrated: value }),
    }),
    {
      name: 'dechrome-dashboard-v1',
      version: 2,
      storage: createJSONStorage(() => idbStateStorage),
      migrate: (persistedState: unknown, version: number) => {
        const persisted = persistedState as Partial<DashboardState> | undefined
        if (!persisted || typeof persisted !== 'object') return persistedState as DashboardState
        // Existing v0/v1 users upgrading skip the first-run onboarding automatically
        if (version < 2 && persisted.settings && persisted.settings.onboardingCompleted === undefined) {
          return {
            ...persisted,
            settings: {
              ...DEFAULT_SETTINGS,
              ...persisted.settings,
              onboardingCompleted: true,
            },
          } as DashboardState
        }
        return persisted as DashboardState
      },
      partialize: (state) => ({
        pages: state.pages,
        activePageId: state.activePageId,
        settings: state.settings,
        themeTokens: state.themeTokens,
        themeConfigKey: state.themeConfigKey,
        extractedPalette: state.extractedPalette,
        paletteCacheKey: state.paletteCacheKey,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          // Ensure pages array exists (migrate seamlessly from older single-board state)
          const rawPages =
            Array.isArray(state.pages) && state.pages.length > 0
              ? state.pages
              : [
                  {
                    id: DEFAULT_PAGE_ID,
                    name: 'Home',
                    tasks: state.tasks ?? DEFAULT_TASKS,
                    bookmarks: state.bookmarks ?? DEFAULT_BOOKMARKS,
                    dockItems: state.dockItems ?? DEFAULT_DOCK_ITEMS,
                  },
                ]

          // Migrate any legacy inline base64 favicons out of JS heap across ALL pages
          const cleanedPages = rawPages.map((page) => {
            const cleanBookmarks = (page.bookmarks ?? []).map((bm) => {
              if (!bm.cachedFavicon) return bm
              void migrateLegacyFavicon(bm.url, 32, bm.cachedFavicon)
              const rest = { ...bm }
              delete rest.cachedFavicon
              return rest
            })
            const cleanDock = (page.dockItems ?? []).map((d) => {
              if (!d.cachedFavicon) return d
              void migrateLegacyFavicon(d.url, 64, d.cachedFavicon)
              const rest = { ...d }
              delete rest.cachedFavicon
              return rest
            })
            return {
              ...page,
              tasks: page.tasks ?? [],
              bookmarks: cleanBookmarks,
              dockItems: cleanDock,
            }
          })

          const activePage =
            cleanedPages.find((p) => p.id === state.activePageId) ?? cleanedPages[0]

          useDashboardStore.setState({
            pages: cleanedPages,
            activePageId: activePage.id,
            tasks: activePage.tasks,
            bookmarks: activePage.bookmarks,
            dockItems: activePage.dockItems,
          })

          state.updateSettings({
            tasksOffset: state.settings.tasksOffset ?? { x: 0, y: 0 },
            bookmarksOffset: state.settings.bookmarksOffset ?? { x: 0, y: 0 },
            wallpaperKind: state.settings.wallpaperKind ?? 'image',
            wallpaperPaused: state.settings.wallpaperPaused ?? false,
            wallpaperPosterKey: state.settings.wallpaperPosterKey ?? null,
            lowRamMode: state.settings.lowRamMode ?? false,
            showCompletedTasks: state.settings.showCompletedTasks ?? false,
            bookmarksExpanded: state.settings.bookmarksExpanded ?? true,
            colorScheme: state.settings.colorScheme ?? 'tonal-spot',
            tintedDockIcons: state.settings.tintedDockIcons ?? false,
            onboardingCompleted: state.settings.onboardingCompleted ?? false,
            name: state.settings.name === 'Local Profile' ? '' : (state.settings.name ?? ''),
          })
          state.setHydrated(true)
        }
      },
    },
  ),
)
