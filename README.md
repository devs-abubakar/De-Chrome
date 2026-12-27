<div align="center">
  <img src="./public/Logo.png" alt="De-chrome logo" width="88" height="88" />
  <h1>De-chrome</h1>
  <p><strong>An offline-first Chrome New Tab dashboard with a macOS-style dock, split-flap clock, tasks, bookmarks, and wallpaper-adaptive Material 3 theming.</strong></p>

  <p>
    <img src="https://img.shields.io/badge/Manifest-V3-27272a?style=flat-square" alt="Chrome Manifest V3" />
    <img src="https://img.shields.io/badge/React-19-27272a?style=flat-square&logo=react" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-6-27272a?style=flat-square&logo=typescript" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Vite-8-27272a?style=flat-square&logo=vite" alt="Vite 8" />
    <img src="https://img.shields.io/badge/Storage-100%25%20Offline-27272a?style=flat-square" alt="100% Offline Storage" />
  </p>
</div>

---

## Overview

De-chrome replaces Chrome's default New Tab page with a calm, customizable workspace designed to keep your daily links and focus tasks one glance away—without accounts, servers, or external network dependencies.

All state, custom wallpapers, looping live videos, avatars, and cached favicons live locally in your browser via **IndexedDB** and the **Cache API**.

## Features

| Area | What you get |
| :--- | :--- |
| **macOS-style Dock** | Pure-CSS magnification wave that expands real icon boxes so neighbors part cleanly without overlapping, dynamic bottom hover shadow, floating tooltips, live pointer-capture reordering, right-click editing, and optional **Tinted dock icons**. |
| **Wallpaper-adaptive theming** | Powered by `@material/material-color-utilities` (`DynamicScheme` + `MaterialDynamicColors`). Choose from 7 scheme variants (`Tonal Spot`, `Content`, `Fidelity`, `Vibrant`, `Neutral`, `Monochrome`, `Expressive`), Auto / Light / Dark glass modes, surface opacity slider, live role swatch strip, or manual accent override. |
| **Static & live wallpapers** | Upload images (auto-compressed to WebP) or looping **MP4 / WebM** live wallpapers with a Pause / Play toggle. Adaptive colors are extracted directly from the wallpaper or video frame. |
| **CSS-3D Split-Flap Clock** | Lightweight pure-CSS 3D flip clock with crisp hinge crease, date pill, and 12-hour / 24-hour toggle. |
| **Tasks Panel** | Draggable & collapsible panel with active counter, priority/due tags, left-click inline editing (`Enter` save, `Escape` cancel, outside-click close), grip-handle drag reordering, and a collapsible **Done** section with **Clear done**. |
| **Bookmarks Panel** | Matching draggable & collapsible panel with offline brand icons, Chrome `_favicon` caching, grip-handle reordering, right-click / hover editing, and one-click **Pin to Dock**. |
| **Quick Save** | Press `Alt+Shift+B` (or click the extension toolbar icon) on any `https://` page to save it straight into your Bookmarks inbox with deduplication and toast feedback. |
| **Centered Search Bar** | Toggleable search bar and wordmark (`Google`, `DuckDuckGo`, or `Brave`) that opens URLs directly and filters local bookmarks & tasks offline. |
| **Stacked Undo Toasts** | Powered by `sonner`. Deleting multiple tasks, bookmarks, or dock shortcuts stacks independent Undo toasts with truncated item names. |
| **Low-RAM / Lite Mode** | Disables GPU `backdrop-filter` blur surfaces and unmounts live `<video>` playback to a lightweight WebP poster frame. |
| **Responsive & Backup** | Single-mount responsive layout adapts cleanly from wide desktops down to phones, with full JSON **Export / Import** backup inside Profile. |

## Keyboard & Mouse Shortcuts

| Action | Shortcut |
| :--- | :--- |
| Focus search bar | `/` or `Ctrl+K` (`Cmd+K` on Mac) |
| Clear & blur search | `Escape` |
| Quick-save active tab to Bookmarks | `Alt+Shift+B` *(rebindable at `chrome://extensions/shortcuts`)* |
| Save / cancel inline task edit | `Enter` / `Escape` |
| Reset dragged Tasks or Bookmarks position | Double-click the panel header |
| Edit dock shortcut or bookmark | Right-click the item |

## Performance & Architecture

Built to stay fast and lean even when multiple New Tabs are open:

- **Zero heavy animation/clock runtimes:** Replaced `motion`, `@pqina/flip`, and `@icons-pack/react-simple-icons` with pure-CSS transitions, a pure CSS-3D flip clock, pointer-capture dragging/reordering, and an 11 KB inline brand SVG map.
- **Code splitting:** `ProfileContent` (`~39 kB`, preloaded on hover/focus) and `themeExtractor` (`~97 kB`, Material Color Utilities) are dynamically split out of the initial load.
- **Single-mount responsive grid:** `ProfilePopover`, `FlipClock`, and `SearchCenter` each mount exactly once across mobile and desktop via CSS Grid `grid-template-areas`.
- **Shared bitmap & video unloading:** Custom static wallpapers are served through a Cache API `fetch` handler in `public/background.js` so multiple open New Tabs share one decoded bitmap. Hidden tabs, Low-RAM mode, and `prefers-reduced-motion` unmount `<video>` elements completely and display a captured WebP poster frame.
- **Hover-scoped GPU layers:** `will-change` on dock icons is enabled only while hovering or dragging.
- **Fully offline assets:** Geist Variable `.woff2` fonts and 17 brand SVG paths are bundled inside `dist/` with zero CDN calls.

## Getting Started

### Run as a web app (dev mode)

```bash
npm install
npm run dev
```

Open the local URL Vite prints. Everything works except Chrome extension APIs (`quick-save`, `_favicon` fetching, and `chrome.identity` email initial).

### Load as a Chrome extension

```bash
npm install
npm run build
```

1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select the **`dist/`** folder.
3. Open a new tab.

After rebuilding, click the reload icon on the **De-chrome** card in `chrome://extensions` so Chrome picks up updated bundles and service worker changes.

## Permissions & Privacy

De-chrome collects zero analytics and talks to no backend servers. Manifest V3 permissions used:

| Permission | Purpose |
| :--- | :--- |
| `activeTab` | Reads the current tab's URL and title only when you trigger quick-save. |
| `storage` | Passes quick-saved links from `background.js` to the New Tab page via `chrome.storage.local`. |
| `favicon` | Fetches site icons via Chrome's local `/_favicon/` API and caches them offline in IndexedDB. |
| `identity`, `identity.email` | Silently reads your Chrome profile email to display a default avatar initial when no custom name or photo is set. |

## Project Structure

```text
dechrome/
├── public/
│   ├── manifest.json            # Chrome Extension Manifest V3 config
│   ├── background.js            # Quick-save worker + Cache API wallpaper handler
│   ├── Logo.png                 # Brand logo
│   ├── favicon.svg / .ico       # Tab favicons
│   └── icon-{16,32,48,128}.png  # Extension toolbar & store icons
├── src/
│   ├── main.tsx                 # Entry point, Geist font import, ErrorBoundary
│   ├── App.tsx                  # Wallpaper layer, theme sync, inbox drain, grid layout
│   ├── index.css                # Tailwind v4, M3 CSS variables, dock/flip/grid styles
│   ├── types.ts                 # Shared TypeScript interfaces
│   ├── assets/base_image.webp   # Optimized default wallpaper
│   ├── store/
│   │   └── useDashboardStore.ts # Zustand store persisted to IndexedDB
│   ├── hooks/
│   │   └── usePanelDrag.ts      # Pointer-capture panel dragging + viewport clamping
│   ├── lib/
│   │   ├── brandIcons.ts        # 17 inlined brand SVG paths
│   │   ├── favicons.ts          # O(1) domain map + IndexedDB favicon cache
│   │   ├── imageCompress.ts     # Client-side WebP resizing for uploads
│   │   ├── inbox.ts             # Chrome quick-save inbox + identity helpers
│   │   ├── notify.ts            # Truncated Sonner notification / Undo helpers
│   │   ├── storage.ts           # idb-keyval state adapter + Blob helpers
│   │   ├── themeExtractor.ts    # Lazy MCU quantization & DynamicScheme generator
│   │   ├── themeTokens.ts       # Lightweight CSS variable applier + sync cache
│   │   ├── url.ts               # URL normalization & search engine builders
│   │   ├── viewport.ts          # Panel offset clamping math
│   │   └── wallpaperCache.ts    # Video poster capture + Cache API helpers
│   └── components/
│       ├── BookmarksPanel.tsx
│       ├── Dock.tsx
│       ├── ErrorBoundary.tsx
│       ├── FlipClock.tsx
│       ├── ProfileContent.tsx   # Lazy-loaded Profile & Appearance panel
│       ├── ProfilePopover.tsx
│       ├── SearchCenter.tsx
│       ├── SiteIcon.tsx
│       ├── TasksPanel.tsx
│       └── ui/                  # Radix Select, Switch, and Sonner Toaster
└── vite.config.ts
```

## Contributing

Issues and pull requests are welcome. Before opening a PR, run:

```bash
npm run build
npm run lint
```

## License

MIT
