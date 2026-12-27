import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { idbStateStorage, deleteBlobAsset } from '../lib/storage'
import { DEFAULT_THEME_TOKENS } from '../lib/themeExtractor'
import { getHostname } from '../lib/url'
import type {
  BackupPayload,
  BookmarkItem,
  DockItem,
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
  customWallpaperKey: null,
  autoTheme: true,
  glassMode: 'auto',
  manualAccent: '#475569',
  tintStrength: 0.45,
  showSearch: true,
  showSearchWordmark: true,
  searchEngine: 'google',
  tasksPinned: true,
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
  hydrated: boolean

  // Tasks
  addTask: (title: string, tag?: string, tagTone?: TaskTag) => void
  toggleTask: (id: string) => void
  updateTask: (id: string, patch: { title?: string; tag?: string; tagTone?: TaskTag }) => void
  deleteTask: (id: string) => void

  // Bookmarks
  addBookmark: (title: string, url: string, iconKey?: string) => string
  updateBookmark: (id: string, patch: Partial<Pick<BookmarkItem, 'title' | 'url' | 'iconKey' | 'cachedFavicon'>>) => void
  deleteBookmark: (id: string) => void
  importQuickSaves: (entries: QuickSaveEntry[]) => number

  // Dock
  addDockItem: (title: string, url: string, iconKey?: string) => string
  updateDockItem: (id: string, patch: Partial<Pick<DockItem, 'title' | 'url' | 'iconKey' | 'cachedFavicon'>>) => void
  deleteDockItem: (id: string) => void

  // Profile & Theme
  updateSettings: (patch: Partial<ProfileSettings>) => void
  setThemeTokens: (tokens: ThemeTokens) => void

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
      themeTokens: DEFAULT_THEME_TOKENS,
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

      deleteTask: (id) =>
        set((state) => ({
          tasks: state.tasks.filter((t) => t.id !== id),
        })),

      addBookmark: (title, url, iconKey) => {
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

      deleteBookmark: (id) =>
        set((state) => ({
          bookmarks: state.bookmarks.filter((b) => b.id !== id),
        })),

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
        }
        return added.length
      },

      addDockItem: (title, url, iconKey) => {
        const id = uid('dock')
        const cleanTitle = title.trim() || getHostname(url)
        set((state) => ({
          dockItems: [...state.dockItems, { id, title: cleanTitle, url, iconKey }],
        }))
        return id
      },

      updateDockItem: (id, patch) =>
        set((state) => ({
          dockItems: state.dockItems.map((d) => (d.id === id ? { ...d, ...patch } : d)),
        })),

      deleteDockItem: (id) =>
        set((state) => ({
          dockItems: state.dockItems.filter((d) => d.id !== id),
        })),

      updateSettings: (patch) =>
        set((state) => ({
          settings: { ...state.settings, ...patch },
        })),

      setThemeTokens: (tokens) => set({ themeTokens: tokens }),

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
        const { avatarKey, customWallpaperKey } = get().settings
        if (avatarKey) await deleteBlobAsset(avatarKey)
        if (customWallpaperKey) await deleteBlobAsset(customWallpaperKey)
        set({
          tasks: DEFAULT_TASKS,
          bookmarks: DEFAULT_BOOKMARKS,
          dockItems: DEFAULT_DOCK_ITEMS,
          settings: DEFAULT_SETTINGS,
          themeTokens: DEFAULT_THEME_TOKENS,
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
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          // Ensure newly added settings fields exist for users upgrading from earlier state
          state.updateSettings({
            tasksOffset: state.settings.tasksOffset ?? { x: 0, y: 0 },
            bookmarksOffset: state.settings.bookmarksOffset ?? { x: 0, y: 0 },
            name: state.settings.name === 'Local Profile' ? '' : (state.settings.name ?? ''),
          })
          state.setHydrated(true)
        }
      },
    },
  ),
)
