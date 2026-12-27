# 🔖 Bookmark Board

**Your bookmarks, but you'll actually use them.**

We've all been there: a bookmarks bar stuffed with 200 tiny unreadable icons, a folder called "Misc (2)", and a vague memory of saving *that one article* somewhere. Bookmark Board turns your new tab into a visual, drag-and-drop dashboard so the stuff you saved is the stuff you can find.

## Why this exists

The goal is simple: **give Chrome an interactive, visual home for your links, so you get to what you need faster and with less friction.**

- **Productivity:** one keystroke to save, one click to open. No digging through nested folders.
- **Accessibility:** everything lives on one clean screen, laid out the way *you* think about your work, not buried in menus.
- **Local by default:** your data lives in your browser. No account, no server, no tracking.

## What it does

| Feature | What you get |
|---|---|
| **Visual boards** | Group bookmarks into boards and drag cards between them |
| **Multiple pages** | Separate spaces for Work, Personal, Side Projects, whatever you like |
| **Quick save** | Hit `Ctrl+B` (`Cmd+B` on Mac) or click the toolbar icon to save the current tab |
| **Privacy mode** | One click blurs every title and URL, handy when you're screen sharing |
| **Persistent** | Reload, close the tab, restart Chrome. Your boards stay put |

## Under the hood

- **React + TypeScript** on **Vite** for the UI
- **Zustand** for state (normalized: flat maps keyed by ID, not nested arrays)
- **Chrome Extension (Manifest V3)** for quick save and new-tab takeover
- **Fractional ordering**: dragging a card rewrites *one* record instead of renumbering the whole list

## Getting started

### Run it as a normal web app

```bash
npm install
npm run dev
```

Open the URL Vite prints. Everything works except quick save, since that needs the extension.

### Run it as a Chrome extension

```bash
npm run build
```

1. Go to `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and pick the **`dist/`** folder
4. Open a new tab. You're in.

Changed some code? Rebuild, then hit the reload ↻ icon on the extension card. Chrome doesn't hot-reload extensions.

### Using it

- **Save a page:** press `Ctrl+B` (or click the extension icon) on any `https://` page. A ✓ badge confirms it. The page lands in your first board.
- **Organize:** drag a card onto another card to insert it before that one, or onto a board to add it at the end.
- **Add manually:** paste a URL into the input at the bottom of any board and hit Enter.
- **Hide everything:** toggle **Privacy** in the top bar.

> **Shortcut not working?** Another extension (or Chrome) may own `Ctrl+B`. Rebind it at `chrome://extensions/shortcuts`.

## Project structure

```
bookmark-demo/
├── public/
│   ├── manifest.json        # extension config
│   └── background.js        # service worker: handles quick save
├── src/
│   ├── main.tsx             # entry point
│   ├── App.tsx              # top bar + page/board layout
│   ├── store.ts             # Zustand store (all state + actions)
│   ├── types.ts             # Page, Board, Bookmark
│   ├── index.css
│   ├── lib/
│   │   ├── order.ts         # fractional ordering helper
│   │   └── inbox.ts         # pulls quick-saves into the app
│   └── components/
│       ├── Board.tsx
│       └── BookmarkCard.tsx
└── vite.config.ts
```

## How quick save works

The background service worker can't touch the React app directly, so it drops saved tabs into `chrome.storage.local` as a small "inbox". When the new-tab page loads (or while it's open), `inbox.ts` drains that queue into the store. It's a simple handoff, and it's the first thing on the roadmap to replace.

## Known limitations (being upfront)

- **Storage is `localStorage` right now.** It's fine for a few hundred bookmarks, but it's synchronous and size-capped.
- **Ordering uses plain floats.** After many drags into the same gap, precision eventually runs out.
- **The quick-save inbox can race** if two saves land at the same instant.
- **Drag and drop is native HTML5**, so touch and keyboard support is limited.

## Roadmap

- [ ] Move storage to **IndexedDB (Dexie)** so the extension and app share one database
- [ ] Swap native drag and drop for **dnd-kit** (keyboard and touch friendly)
- [ ] **Import** from Chrome's exported bookmarks file
- [ ] **Search** with a `Cmd+K` command palette
- [ ] Proper string-based **fractional indexing**
- [ ] **Sync** across devices (optional, encrypted, local-first)
- [ ] Tests for the ordering and move logic (Vitest)
- [ ] Semantic search using an in-browser embedding model

## Contributing

It's a learning project, so ideas, bug reports and pull requests are all welcome. If you're poking around, start with `src/store.ts` (`moveBookmark` is the interesting bit) and `src/lib/order.ts`.

## License

MIT