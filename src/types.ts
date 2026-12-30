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

export interface DashboardPage {
  id: string
  name: string
  tasks: TaskItem[]
  bookmarks: BookmarkItem[]
  dockItems: DockItem[]
}

export type GlassMode = 'auto' | 'light' | 'dark'
export type SearchEngine = 'google' | 'duckduckgo' | 'brave'
export type WallpaperKind = 'image' | 'video'

export type ColorSchemeVariant =
  | 'tonal-spot'
  | 'content'
  | 'fidelity'
  | 'vibrant'
  | 'neutral'
  | 'monochrome'
  | 'expressive'

export interface ExtractedPalette {
  surfaceArgb: number
  accentArgb: number
  luminance: number
  isMonochrome: boolean
}

export interface ThemeTokens {
  mode: 'light' | 'dark'
  sourceHex: string
  // Core Material 3 / Ambxst semantic roles
  primaryHex: string
  onPrimaryHex: string
  primaryContainer: string
  onPrimaryContainer: string
  secondaryHex: string
  secondaryContainer: string
  onSecondaryContainer: string
  tertiaryHex: string
  tertiaryContainer: string
  onTertiaryContainer: string
  errorHex: string
  onErrorHex: string
  errorContainer: string
  onErrorContainer: string
  outline: string
  outlineVariant: string
  // Elevated glass surfaces
  surfaceGlass: string
  surfaceSolid: string
  surfaceCard: string
  surfaceCardHover: string
  surfaceInput: string
  hoverOverlay: string
  borderGlass: string
  borderSubtle: string
  highlightInset: string
  textPrimary: string
  textMuted: string
  // Compatibility aliases & widgets
  accentHex: string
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
  wallpaperPosterKey: string | null
  lowRamMode: boolean
  autoTheme: boolean
  glassMode: GlassMode
  colorScheme: ColorSchemeVariant
  tintedDockIcons: boolean
  manualAccent: string
  tintStrength: number // 0 to 1
  showSearch: boolean
  showSearchWordmark: boolean
  searchEngine: SearchEngine
  tasksPinned: boolean
  bookmarksExpanded: boolean
  showCompletedTasks: boolean
  use24Hour: boolean
  tasksOffset: PanelOffset
  bookmarksOffset: PanelOffset
  onboardingCompleted: boolean
}

export type QuickSaveTarget = 'bookmark' | 'dock'

export interface QuickSaveEntry {
  url: string
  title: string
  savedAt: number
  favIconUrl?: string
  targets?: QuickSaveTarget[]
  pageIds?: string[]
}

export interface PageMetaEntry {
  id: string
  name: string
  bookmarkUrls: string[]
  dockUrls: string[]
}

export interface PendingPickerPayload {
  url: string
  title: string
  favIconUrl?: string
  defaultTargets: QuickSaveTarget[]
  createdAt: number
}

export interface BackupPayload {
  version: 1
  exportedAt: string
  tasks: TaskItem[]
  bookmarks: BookmarkItem[]
  dockItems: DockItem[]
  pages?: DashboardPage[]
  activePageId?: string
  settings: Omit<
    ProfileSettings,
    'avatarKey' | 'customWallpaperKey' | 'wallpaperPosterKey' | 'onboardingCompleted'
  > & { onboardingCompleted?: boolean }
}
