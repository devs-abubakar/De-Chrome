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
import { getHostname } from '../lib/url'
import type {
  BackupPayload,
  BookmarkItem,
  DockItem,
  ExtractedPalette,
  ProfileSettings,
  QuickSaveEntry,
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
}

interface DashboardState {
  tasks: TaskItem[]
  bookmarks: BookmarkItem[]
  dockItems: DockItem[]
  settings: ProfileSettings
  themeTokens: ThemeTokens
  extractedPalette: ExtractedPalette | null
  paletteCacheKey: string | null
  hydrated: boolean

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
  setThemeTokens: (tokens: ThemeTokens) => void
  setExtractedPalette: (palette: ExtractedPalette, cacheKey: string) => void

  // Backup / Reset
  createBackup: () => BackupPayload
  restoreBackup: (payload: BackupPayload) => void
  resetAll: () => Promise<void>
  setHydrated: (value: boolean) => void
}

export const useDashboardStore = create<DashboardState>()(
  persist(
    (set, get) => ({
      tasks: DEFAULT_TASKS,
      bookmarks: DEFAULT_BOOKMARKS,
      dockItems: DEFAULT_DOCK_ITEMS,
      settings: DEFAULT_SETTINGS,
      themeTokens: readCachedThemeTokens() ?? DEFAULT_THEME_TOKENS,
      extractedPalette: null,
      paletteCacheKey: null,
      hydrated: false,

      addTask: (title, tag, tagTone) => {
        const cleanTitle = title.trim()
        if (!cleanTitle) return
        const cleanTag = tag?.trim() || undefined
        set((state) => ({
          tasks: [
            {
              id: uid('task'),
              title: cleanTitle,
              completed: false,
              tag: cleanTag,
              tagTone: cleanTag ? (tagTone ?? 'due') : undefined,
              createdAt: Date.now(),
            },
            ...state.tasks,
          ],
        }))
      },

      toggleTask: (id) =>
        set((state) => ({
          tasks: state.tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)),
        })),

      updateTask: (id, patch) =>
        set((state) => ({
          tasks: state.tasks.map((t) => {
            if (t.id !== id) return t
            const nextTitle = patch.title !== undefined ? patch.title.trim() || t.title : t.title
            const nextTag = patch.tag !== undefined ? patch.tag.trim() || undefined : t.tag
            return {
              ...t,
              title: nextTitle,
              tag: nextTag,
              tagTone: nextTag ? (patch.tagTone ?? t.tagTone ?? 'due') : undefined,
            }
          }),
        })),

      deleteTask: (id) => {
        const prev = get().tasks
        const idx = prev.findIndex((t) => t.id === id)
        if (idx === -1) return
        const removed = prev[idx]
        set({ tasks: prev.filter((t) => t.id !== id) })
        notifyUndo({
          title: 'Task deleted',
          itemName: removed.title,
          onUndo: () => {
            set((state) => {
              if (state.tasks.some((t) => t.id === removed.id)) return state
              const next = [...state.tasks]
              next.splice(Math.min(idx, next.length), 0, removed)
              return { tasks: next }
            })
          },
        })
      },

      clearCompletedTasks: () => {
        const prev = get().tasks
        const completed = prev.filter((t) => t.completed)
        if (completed.length === 0) return
        set({ tasks: prev.filter((t) => !t.completed) })
        notifyUndo({
          title: `Cleared ${completed.length} completed ${completed.length === 1 ? 'task' : 'tasks'}`,
          itemName: completed.map((t) => t.title).join(', '),
          onUndo: () => {
            set((state) => {
              const existing = new Set(state.tasks.map((t) => t.id))
              const restore = completed.filter((t) => !existing.has(t.id))
              return restore.length > 0 ? { tasks: [...state.tasks, ...restore] } : state
            })
          },
        })
      },

      reorderActiveTasks: (reorderedActive) =>
        set((state) => {
          const completed = state.tasks.filter((t) => t.completed)
          return { tasks: [...reorderedActive, ...completed] }
        }),

      addBookmark: (title, url, iconKey, cachedFavicon) => {
        const id = uid('bm')
        const cleanTitle = title.trim() || getHostname(url)
        set((state) => ({
          bookmarks: [
            ...state.bookmarks,
            {
              id,
              title: cleanTitle,
              url,
              iconKey,
              cachedFavicon,
              createdAt: Date.now(),
            },
          ],
        }))
        return id
      },

      updateBookmark: (id, patch) =>
        set((state) => ({
          bookmarks: state.bookmarks.map((b) => (b.id === id ? { ...b, ...patch } : b)),
        })),

      deleteBookmark: (id) => {
        const prev = get().bookmarks
        const idx = prev.findIndex((b) => b.id === id)
        if (idx === -1) return
        const removed = prev[idx]
        set({ bookmarks: prev.filter((b) => b.id !== id) })
        notifyUndo({
          title: 'Bookmark removed',
          itemName: removed.title,
          onUndo: () => {
            set((state) => {
              if (state.bookmarks.some((b) => b.id === removed.id)) return state
              const next = [...state.bookmarks]
              next.splice(Math.min(idx, next.length), 0, removed)
              return { bookmarks: next }
            })
          },
        })
      },

      setBookmarks: (bookmarks) => set({ bookmarks }),

      importQuickSaves: (entries) => {
        if (entries.length === 0) return 0
        const existingUrls = new Set(get().bookmarks.map((b) => b.url.replace(/\/+$/, '')))
        const added: BookmarkItem[] = []
        for (const entry of entries) {
          const normalized = entry.url.replace(/\/+$/, '')
          if (existingUrls.has(normalized)) continue
          existingUrls.add(normalized)
          added.push({
            id: uid('bm'),
            title: (entry.title || getHostname(entry.url)).slice(0, 64),
            url: entry.url,
            createdAt: entry.savedAt || Date.now(),
          })
        }
        if (added.length > 0) {
          set((state) => ({ bookmarks: [...added, ...state.bookmarks] }))
          for (const entry of entries) {
            const normalized = entry.url.replace(/\/+$/, '')
            if (
              !detectIconKey(entry.url) &&
              added.some((b) => b.url.replace(/\/+$/, '') === normalized)
            ) {
              void fetchOfflineFavicon(entry.url, { preferredIconUrl: entry.favIconUrl })
            }
          }
        }
        return added.length
      },

      addDockItem: (title, url, iconKey, cachedFavicon) => {
        const id = uid('dock')
        const cleanTitle = title.trim() || getHostname(url)
        set((state) => ({
          dockItems: [...state.dockItems, { id, title: cleanTitle, url, iconKey, cachedFavicon }],
        }))
        return id
      },

      updateDockItem: (id, patch) =>
        set((state) => ({
          dockItems: state.dockItems.map((d) => (d.id === id ? { ...d, ...patch } : d)),
        })),

      deleteDockItem: (id) => {
        const prev = get().dockItems
        const idx = prev.findIndex((d) => d.id === id)
        if (idx === -1) return
        const removed = prev[idx]
        set({ dockItems: prev.filter((d) => d.id !== id) })
        notifyUndo({
          title: 'Removed from Dock',
          itemName: removed.title,
          onUndo: () => {
            set((state) => {
              if (state.dockItems.some((d) => d.id === removed.id)) return state
              const next = [...state.dockItems]
              next.splice(Math.min(idx, next.length), 0, removed)
              return { dockItems: next }
            })
          },
        })
      },

      setDockItems: (dockItems) => set({ dockItems }),

      updateSettings: (patch) =>
        set((state) => ({
          settings: { ...state.settings, ...patch },
        })),

      setThemeTokens: (tokens) => {
        writeCachedThemeTokens(tokens)
        set({ themeTokens: tokens })
      },

      setExtractedPalette: (palette, cacheKey) =>
        set({ extractedPalette: palette, paletteCacheKey: cacheKey }),

      createBackup: () => {
        const { tasks, bookmarks, dockItems, settings } = get()
        const { avatarKey: _a, customWallpaperKey: _w, ...portableSettings } = settings
        void _a
        void _w
        return {
          version: 1,
          exportedAt: new Date().toISOString(),
          tasks,
          bookmarks,
          dockItems,
          settings: portableSettings,
        }
      },

      restoreBackup: (payload) => {
        set((state) => ({
          tasks: Array.isArray(payload.tasks) ? payload.tasks : state.tasks,
          bookmarks: Array.isArray(payload.bookmarks) ? payload.bookmarks : state.bookmarks,
          dockItems: Array.isArray(payload.dockItems) ? payload.dockItems : state.dockItems,
          settings: {
            ...state.settings,
            ...payload.settings,
          },
        }))
      },

      resetAll: async () => {
        const { avatarKey, customWallpaperKey, wallpaperPosterKey } = get().settings
        if (avatarKey) await deleteBlobAsset(avatarKey)
        if (customWallpaperKey) await deleteBlobAsset(customWallpaperKey)
        if (wallpaperPosterKey) await deleteBlobAsset(wallpaperPosterKey)
        await pruneFaviconCache([])
        writeCachedThemeTokens(DEFAULT_THEME_TOKENS)
        set({
          tasks: DEFAULT_TASKS,
          bookmarks: DEFAULT_BOOKMARKS,
          dockItems: DEFAULT_DOCK_ITEMS,
          settings: DEFAULT_SETTINGS,
          themeTokens: DEFAULT_THEME_TOKENS,
          extractedPalette: null,
          paletteCacheKey: null,
        })
      },

      setHydrated: (value) => set({ hydrated: value }),
    }),
    {
      name: 'dechrome-dashboard-v1',
      storage: createJSONStorage(() => idbStateStorage),
      partialize: (state) => ({
        tasks: state.tasks,
        bookmarks: state.bookmarks,
        dockItems: state.dockItems,
        settings: state.settings,
        themeTokens: state.themeTokens,
        extractedPalette: state.extractedPalette,
        paletteCacheKey: state.paletteCacheKey,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          // Migrate any legacy inline base64 favicons out of JS heap into dedicated IDB keys
          const cleanBookmarks = state.bookmarks.map((bm) => {
            if (!bm.cachedFavicon) return bm
            void migrateLegacyFavicon(bm.url, 32, bm.cachedFavicon)
            const rest = { ...bm }
            delete rest.cachedFavicon
            return rest
          })
          const cleanDock = state.dockItems.map((d) => {
            if (!d.cachedFavicon) return d
            void migrateLegacyFavicon(d.url, 64, d.cachedFavicon)
            const rest = { ...d }
            delete rest.cachedFavicon
            return rest
          })
          if (state.bookmarks.some((b) => b.cachedFavicon)) state.setBookmarks(cleanBookmarks)
          if (state.dockItems.some((d) => d.cachedFavicon)) state.setDockItems(cleanDock)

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
            name: state.settings.name === 'Local Profile' ? '' : (state.settings.name ?? ''),
          })
          state.setHydrated(true)
        }
      },
    },
  ),
)
