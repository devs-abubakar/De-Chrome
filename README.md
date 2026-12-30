<div align="center">
  <img src="./public/icon-128.png" alt="reTab logo" width="88" height="88" />
  <h1>reTab</h1>
  <p><strong>An offline-first Chrome New Tab dashboard with a GPU-composited macOS-style dock, split-flap clock, multi-page boards, tasks, bookmarks, and wallpaper-adaptive Material 3 theming.</strong></p>

  <p>
    <img src="https://img.shields.io/badge/Manifest-V3-27272a?style=flat-square" alt="Chrome Manifest V3" />
    <img src="https://img.shields.io/badge/React-19-27272a?style=flat-square&logo=react" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-6-27272a?style=flat-square&logo=typescript" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Vite-8-27272a?style=flat-square&logo=vite" alt="Vite 8" />
    <img src="https://img.shields.io/badge/Storage-Local%20First-27272a?style=flat-square" alt="Local-First Storage" />
  </p>
</div>

---

## Overview

reTab replaces the default New Tab page with a calm, customizable workspace designed to keep your daily links, boards, and focus tasks one glance away — with zero accounts, zero analytics, and zero backend servers.

All state, custom wallpapers, looping live videos, avatars, and cached favicons live locally in your browser via **IndexedDB**, **`chrome.storage.local`**, and the **Cache API**.

<p align="center">
  <img src="./docs/demo.gif" alt="reTab live demo" width="100%" />
</p>

## Preview

<p align="center">
  <img src="./docs/everything-in-one-tab.jpeg" alt="Everything you need, one tab — quick bookmarks, workspace switcher, tasks, and smooth dock" width="100%" />
</p>

<table>
  <tr>
    <td width="50%">
      <img src="./docs/live-wallpapers.jpeg" alt="Live MP4 and WebM wallpaper support with adaptive colors" width="100%" />
      <br />
      <div align="center"><sub><strong>Live Wallpapers</strong> — looping MP4 / WebM with Pause/Play</sub></div>
    </td>
    <td width="50%">
      <img src="./docs/light-and-dark-mode.jpeg" alt="Dark and light glass modes with wallpaper-adaptive Material 3 theming" width="100%" />
      <br />
      <div align="center"><sub><strong>Dark &amp; Light Modes</strong> — Auto, Light, or Dark glass</sub></div>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="./docs/productive-by-nature.jpeg" alt="Tasks manager, bookmarks, custom theme, and flip clock widgets" width="100%" />
      <br />
      <div align="center"><sub><strong>Productive by Nature</strong> — tasks, bookmarks &amp; flip clock</sub></div>
    </td>
    <td width="50%">
      <img src="./docs/fast-and-effecient.jpeg" alt="Minimal high-performance interface with custom apps dock" width="100%" />
      <br />
      <div align="center"><sub><strong>Fast &amp; Minimal</strong> — GPU-composited dock &amp; zero clutter</sub></div>
    </td>
  </tr>
</table>

## Features

| Area | What you get |
| :--- | :--- |
| **macOS-style Dock** | 100% GPU-composited magnification wave (`translate3d` + `scale`) with zero layout reflow, symmetrical glass-pill expansion, crisp unscaled tooltips, radial-gradient soft shadows, live pointer-capture reordering, right-click editing, and optional **Tinted dock icons**. |
| **Multi-Page Boards** | Dynamic-island **PagesBar** switcher with separate tasks, bookmarks, and dock shortcuts per board while sharing appearance settings globally. Add, rename, duplicate, or delete boards seamlessly. |
| **Right-Click Save & Multi-Page Picker** | Right-click any `http://` / `https://` webpage or link and pick **Add to reTab** inside the browser's native menu (preserving all default Chrome/Brave options). Add directly to **Bookmarks** or **Dock**, pick a specific page submenu when you have multiple boards, or open **Choose multiple pages…** to save to multiple boards and targets at once with duplicate prevention. |
| **Wallpaper-Adaptive Theming** | Powered by `@material/material-color-utilities` (`DynamicScheme` + `MaterialDynamicColors`). Choose from 7 scheme variants (`Tonal Spot`, `Content`, `Fidelity`, `Vibrant`, `Neutral`, `Monochrome`, `Expressive`), Auto / Light / Dark glass modes, surface opacity slider, live role swatch strip, or manual accent override. |
| **Static & Live Wallpapers** | Upload images (auto-compressed to WebP) or looping **MP4 / WebM** live wallpapers with a Pause / Play toggle. Adaptive colors wait for the matching newly loaded wallpaper/poster before extracting. |
| **CSS-3D Split-Flap Clock** | Lightweight pure-CSS 3D flip clock with crisp hinge crease, date pill, and 12-hour / 24-hour toggle. |
| **Tasks Panel** | Draggable & collapsible panel with active counter, priority/due tags with live color swatches, left-click inline editing (`Enter` save, `Escape` cancel, outside-click close), grip-handle drag reordering, and a collapsible **Done** section with **Clear done**. |
| **Bookmarks Panel** | Matching draggable & collapsible panel with sliding hover/active highlight, offline brand icons, local `/_favicon/` + Cache API caching, grip-handle reordering, right-click / hover editing, and one-click **Pin to Dock**. |
| **Quick Save** | Press `Alt+Shift+B` (or click the extension toolbar icon) on any `http://` / `https://` page to save it straight into the active board's Bookmarks with deduplication and badge/toast feedback. |
| **Two-Step Onboarding** | Minimal live-preview setup shown once on first install (name, search engine, glass mode, optional wallpaper/video, shortcut hints, and **Keep starters / Start blank**). Replayable anytime via **Show welcome guide** in Profile. |
| **Centered Search Bar** | Toggleable search bar and wordmark (`Google`, `DuckDuckGo`, or `Brave`) that opens URLs directly and filters local bookmarks & tasks offline. |
| **Stacked Undo Toasts** | Powered by `sonner`. Deleting multiple tasks, bookmarks, dock shortcuts, or pages stacks independent Undo toasts with truncated item names. |
| **Low-RAM / Lite Mode** | Disables GPU `backdrop-filter` blur surfaces and unmounts live `<video>` playback to a lightweight WebP poster frame. |
| **Responsive & Backup** | Single-mount responsive layout adapts cleanly from wide desktops down to phones, with full JSON **Export / Import** backup (`retab-backup-YYYY-MM-DD.json`) inside Profile. |

## Keyboard & Mouse Shortcuts

| Action | Shortcut |
| :--- | :--- |
| Focus search bar | `/` or `Ctrl+K` (`Cmd+K` on Mac) |
| Clear & blur search | `Escape` |
| Quick-save active tab to Bookmarks | `Alt+Shift+B` *(rebindable at `chrome://extensions/shortcuts`)* |
| Save a webpage or link to Bookmarks / Dock / multiple pages | Right-click → **Add to reTab** |
| Save / cancel inline task edit | `Enter` / `Escape` |
| Reset dragged Tasks or Bookmarks position | Double-click the panel header |
| Edit dock shortcut or bookmark | Right-click the item |

## Performance & Architecture

Built to stay fast and lean even with many open New Tabs:

- **Zero heavy animation/clock runtimes:** Uses pure-CSS transitions, a pure CSS-3D flip clock, pointer-capture dragging/reordering, a frame-rate-independent `rAF` dock lerp loop that halts at 0% idle CPU, and inlined brand SVG paths.
- **GPU-composited Dock:** Hover magnification, neighbor parting, glass-pill scaling, and unscaled tooltip clearance animate strictly via `transform` and `opacity` with zero layout reflows and no per-frame CSS blur filters on shadows or hidden tooltips.
- **Smart code splitting & caching:** `ProfileContent` (`~36 kB`, preloaded on hover/focus), `OnboardingModal` (`~21 kB`, `0 KB` loaded once completed), and `themeExtractor` (`~97 kB`, skipped completely on cold start when `themeConfigKey` matches) are dynamically split out of the initial load.
- **Debounced persistence & lean re-renders:** IndexedDB state writes are debounced (`250 ms`) with `visibilitychange`/`pagehide` flush; `App` mirrors page metadata via `store.subscribe(...)`; `PagesBar` selects a compact primitive signature; switching boards keeps panel subtrees mounted.
- **Shared bitmap & video unloading:** Custom static wallpapers and normalized `64×64` WebP favicons are served through Cache API `fetch` handlers in `public/background.js` so multiple open New Tabs share decoded bitmaps. Cache pruning is throttled to once per 24 hours. Hidden tabs, Low-RAM mode, and `prefers-reduced-motion` unmount `<video>` elements completely to a captured WebP poster frame.
- **Split service worker storage keys:** `pageNames` is updated only when board IDs or names change, preventing bookmark/dock edits from waking the background service worker.
- **Bundled offline fonts & icons:** Geist Variable `.woff2` fonts and 17 brand SVG paths are bundled directly in `dist/` with zero CDN calls.

## Getting Started

### Run as a web app (dev mode)

```bash
npm install
npm run dev
```

Open the local URL Vite prints. Everything works except Chrome extension APIs (`quick-save`, `/_favicon/` fetching, and right-click context menus).

### Load as a Chrome / Brave extension

```bash
npm install
npm run build
```

1. Open `chrome://extensions` (or `brave://extensions`) and enable **Developer mode**.
2. Click **Load unpacked** and select the **`dist/`** folder.
3. Open a new tab.

After rebuilding, click the reload icon on the **reTab** card in `chrome://extensions` so the browser picks up updated bundles, manifest permissions, and service worker changes.

### Package for the Chrome Web Store

Zip the **contents** of `dist/` (so `manifest.json` is at the root of the `.zip`, not inside a `dist/` subfolder):
- `manifest.json`, `background.js`, `index.html`, `picker.html`
- `icon-16.png`, `icon-32.png`, `icon-48.png`, `icon-128.png`
- `favicon.ico`, `favicon.svg`
- `assets/`

## Permissions & Privacy

reTab collects **zero analytics**, uses **no account/identity permissions**, and talks to **no developer-operated backend servers**.

| Permission | Purpose |
| :--- | :--- |
| `activeTab` | Reads the active tab's URL and title only when you trigger quick-save or the right-click menu. |
| `storage` | Syncs the quick-save inbox, lightweight page names/URLs, and picker state between `background.js` and extension pages via `chrome.storage.local`. |
| `contextMenus` | Adds the **Add to reTab** submenu to the browser's native right-click menu on `http://` and `https://` pages and links. |
| `favicon` | Fetches site icons via Chrome's local `/_favicon/` API and caches normalized WebP icons in the Cache API. |
| `https://icons.duckduckgo.com/*` | Optional online host fallback used only when a saved bookmark/dock site's icon is missing or smaller than `32 px` from Chrome's local `/_favicon/` endpoint. |

## Project Structure

```text
dechrome/
├── docs/
│   ├── demo.gif                 # README demo animation
│   └── *.jpeg                   # README & store showcase graphics
├── public/
│   ├── manifest.json            # Chrome Extension Manifest V3 config
│   ├── background.js            # Context menus, quick-save worker & Cache API handler
│   ├── favicon.svg / .ico       # Tab favicons (vector SVG + multi-size ICO)
│   └── icon-{16,32,48,128}.png  # Extension toolbar & store icons
├── index.html                   # New Tab HTML entry
├── picker.html                  # Multi-page right-click picker popup entry
├── src/
│   ├── main.tsx                 # New Tab entry point, Geist font import, ErrorBoundary
│   ├── picker.tsx               # Multi-page picker popup entry point
│   ├── App.tsx                  # Wallpaper layer, theme sync, inbox drain, grid layout
│   ├── index.css                # Tailwind v4, M3 CSS variables, dock/flip/grid styles
│   ├── types.ts                 # Shared TypeScript interfaces
│   ├── assets/base_image.webp   # Bundled default wallpaper
│   ├── store/
│   │   └── useDashboardStore.ts # Zustand store persisted to IndexedDB (v2)
│   ├── hooks/
│   │   └── usePanelDrag.ts      # Pointer-capture panel dragging + viewport clamping
│   ├── lib/
│   │   ├── brandIcons.ts        # 17 inlined brand SVG paths
│   │   ├── favicons.ts          # O(1) domain map + memoized Cache API favicon pipeline
│   │   ├── imageCompress.ts     # Client-side WebP resizing for uploads
│   │   ├── inbox.ts             # Quick-save inbox, split pageNames/pageUrls & picker helpers
│   │   ├── notify.ts            # Truncated Sonner notification / Undo helpers
│   │   ├── storage.ts           # Debounced idb-keyval state adapter + Blob helpers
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
│       ├── OnboardingModal.tsx  # Lazy-loaded two-step live-preview onboarding
│       ├── PagesBar.tsx         # Dynamic-island multi-board switcher
│       ├── PickerApp.tsx        # Multi-page right-click save popup UI
│       ├── ProfileContent.tsx   # Lazy-loaded Profile & Appearance panel
│       ├── ProfilePopover.tsx
│       ├── SearchCenter.tsx
│       ├── SiteIcon.tsx
│       ├── TasksPanel.tsx
│       └── ui/                  # Radix Select, Switch, SlidingHighlight & Sonner Toaster
└── vite.config.ts               # Multi-page Vite build (index.html + picker.html)
```

## Contributing

Issues and pull requests are welcome. Before opening a PR, run:

```bash
npm run build
npm run lint
```

## License

MIT
