# Mind Map

A keyboard-first, 100% client-side offline mind mapping tool for desktop browsers, tablets, and phones. Built to eliminate account walls, 3-map limits, and export watermarks.

**Planned official URL (pending GH Publisher deployment):** `https://peterkuo.github.io/mind-map/`  
**Directory:** `https://peterkuo.github.io/webApps/`

## Core features (`v001 · Beta`)

- **Rapid keyboard workflow:** Press `Tab` to add a child node, `Enter` to add a sibling, `Space` to collapse/expand branches, `F2` (or double-click) to edit inline, `Arrow` keys to jump to nearby nodes, `Alt+↑/↓` to reorder siblings, `Delete` to remove (with `Ctrl/⌘+Z` Undo & `Ctrl/⌘+Y` Redo).
- **3 automatic layouts:** Balanced two-sided Mind Map, Right Tree, and top-down Org Chart — zero manual box dragging required.
- **Unlimited local boards:** Create, switch, duplicate, delete, and manage boards stored exclusively in your browser. Opens immediately with a ready-to-explore sample map.
- **Watermark-free local export:** Download crisp **SVG** vector graphics, high-DPI **PNG** images (with iOS Safari canvas-size safeguards), structured **Markdown (.md)** (with live preview and one-click copy), and **JSON** backups (single board or full workspace restore/import).
- **Dual-view Outline & Search:** Toggle the synchronized Outline panel (ideal for rapid typing on mobile) and press `Ctrl/⌘+F` to search and jump directly to matching nodes (auto-expanding collapsed branches).
- **Mobile & touch ready:** Responsive layout (`1280×800` desktop & `390×844` mobile), bottom thumb-zone action dock, single-finger pan, and two-finger pinch zoom.
- **Zero backend, zero ads:** No login, no external CDNs, no tracking of map content.

## Languages

`v001 · Beta` ships with full **English (`en`)** and **Traditional Chinese (`zh-TW`)** UI translations, plus the shared 18-language Help/install/update chrome and 18 localized directory names in `tools/directory-names.json`. Remaining 16 languages fall back to English for mind-map workspace controls until post-Beta localization.

## Privacy and page views

All mind maps and preferences stay locally in your browser. Nothing is ever uploaded.

On the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/mind-map/` with a fixed title and random cache buster, excluding URL parameters, fragments, map content, and offline usage. Local previews, offline launches, and downloaded HTML files skip counting.

## Updates and offline use

Browser tabs check for a new release when opened or reloaded. An installed Home Screen app keeps a separate copy and updates only when you choose **? → Check for updates and install**. Both modes work offline using their last complete cached copy.

Press `Ctrl+S` / `⌘S` or use **? → Download offline HTML** to save a standalone, fixed-version HTML file. Download again when a newer release is published.

## Development

Use Node.js 22.15+ or 24+ and Git. Run from this project root:

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Open [the local preview](http://127.0.0.1:4173/). Check `docs/HANDOFF.md` for release status and GH Publisher handoff notes.

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md) · [Knowledge](docs/KNOWLEDGE.md) · [Rights](docs/RIGHTS.md)
