export type TaskTag = 'high' | 'medium' | 'low' | 'due'

export interface PanelOffset {
  x: number
  y: number
}

export interface TaskItem {
  id: string
  title: string
  completed: boolean
  tag?: string
  tagTone?: TaskTag
  createdAt: number
}

export interface BookmarkItem {
  id: string
  title: string
  url: string
  iconKey?: string
  cachedFavicon?: string
  createdAt: number
}

export interface DockItem {
  id: string
  title: string
  url: string
  iconKey?: string
  cachedFavicon?: string
}

export type GlassMode = 'auto' | 'light' | 'dark'
export type SearchEngine = 'google' | 'duckduckgo' | 'brave'
export type WallpaperKind = 'image' | 'video'

export interface ThemeTokens {
  mode: 'light' | 'dark'
  sourceHex: string
  accentHex: string
  surfaceGlass: string
  surfaceSolid: string
  surfaceCard: string
  surfaceCardHover: string
  surfaceInput: string
  borderGlass: string
  borderSubtle: string
  highlightInset: string
  textPrimary: string
  textMuted: string
  accentSoft: string
  accentText: string
  dangerSoft: string
  dangerText: string
  warnSoft: string
  warnText: string
  flipBg: string
  flipDivider: string
  flipText: string
  wordmarkColor: string
  shadowTint: string
}

export interface ProfileSettings {
  name: string
  avatarKey: string | null
  wallpaperPreset: 'default' | 'custom'
  wallpaperKind: WallpaperKind
  wallpaperPaused: boolean
  customWallpaperKey: string | null
  autoTheme: boolean
  glassMode: GlassMode
  manualAccent: string
  tintStrength: number // 0 to 1
  showSearch: boolean
  showSearchWordmark: boolean
  searchEngine: SearchEngine
  tasksPinned: boolean
  showCompletedTasks: boolean
  use24Hour: boolean
  tasksOffset: PanelOffset
  bookmarksOffset: PanelOffset
}

export interface QuickSaveEntry {
  url: string
  title: string
  savedAt: number
}

export interface BackupPayload {
  version: 1
  exportedAt: string
  tasks: TaskItem[]
  bookmarks: BookmarkItem[]
  dockItems: DockItem[]
  settings: Omit<ProfileSettings, 'avatarKey' | 'customWallpaperKey'>
}
