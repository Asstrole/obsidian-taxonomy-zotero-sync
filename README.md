# Zotero Desk

**Layer 0 of the Asstrole Researcher Suite** (internal plugin ID: `taxonomy-zotero-sync`) — a first-party, zero-dependency Obsidian plugin that syncs directly with **Zotero 7 / 8 / 10's official Local HTTP API** (`http://localhost:23119/api`) with zero reliance on ZotLit, ZotFlow, Better BibTeX, or Zotero Cloud Storage.

![Zotero Desk Command Center](docs/preview.svg)

## Key Capabilities

- **Zotero-Native 3-Pane Library Browser (`Library & Sync`):** Collapsible Libraries & nested Collections tree (with recursive counts, Quick Views, and searchable tag chips), sticky sortable paginated item table with expandable Zotero-style sub-items (`▸`/`▾`, `→`/`←` — attachments, Visual Books, linked Vault files, and Zotero child notes), keyboard navigation, resizable & toggleable columns (`Columns` button or right-click header, persisted widths/visibility), suite-unified clickable `PDF` / `EXCAL` / `SVG` / `MD` / `HTML` / `NOTE` badges, batch actions (`Sync Selected`, `Open in Zotero`, `Copy Citekeys`), and collapsible Item Inspector with Zotero note previews, `Attachments & Notes`, write-back actions, and inline `loadPdfJs()` region previews.
- **Dockable Companion Sidebars (`Zotero Collections` & `Zotero Inspector`):** Pop out the Collections tree (`◧`) to Obsidian's Left Sidebar and the Item Inspector (`◨`) to Obsidian's Right Sidebar to maximize table width; both stay live-synced with the Command Center and active Literature Notes, and return inline in one click.
- **Roll-Up Banner & Compact Mode:** Collapse the tab graphic banner into a single-line strip (`▴`/`▾`), toggle **`Compact` / `Full`** mode from the header (or Command Palette) for small screens, or collapse inline Left/Right panes to slim clickable rails.
- **In-App Media & PDF Lightbox + Dark PDF Mode:** Preview PDFs (multi-page, zoom, Zotero-style dark-mode inversion), SVGs, raster images, audio, and video natively inside Obsidian with 1-click Zotero Reader fallback; smart cross-vault `obsidian://` resolution avoids `Vault not found.` errors.
- **Right-Click Context Menus & Full-Pane Notes:** Native Obsidian menus on items, sub-items, collections, and search hits (`New Tab`, `Split Right`, `Split Down`, `New Window`, `Preview in Lightbox`, Zotero actions), full-height Zotero child note reading in the Inspector, compact Migration table footnotes, and HTML-sanitized instant annotation search.
- **Official Local HTTP API Sync (`localhost:23119/api`):** Connects directly using `Zotero-Allowed-Request: 1` and `Zotero-API-Version: 3` across **Personal (`users/0`)** and **Group Libraries (`groups/<groupID>`)**, with full pagination and incremental per-library `since=<lastVersion>` delta cursors.
- **Native Citation Keys (BBT Optional):** Resolves Zotero 8 `citationKey` or `Extra: Citation Key:` directly, with a clean synthetic fallback.
- **Optional Mobile / Remote Fallback (Web API v3):** Disabled by default. When enabled, reads `api.zotero.org` using an API key stored strictly inside Obsidian `SecretStorage` (`taxonomy-zotero-sync-api-key`).
- **Surgical Anti-Overwrite Literature Notes:** Manages `<!-- TNT_META_START -->...<!-- TNT_META_END -->` and `<!-- TNT_SYNC_START -->...<!-- TNT_SYNC_END -->` zones while preserving existing `^block-id` anchors by `annotationKey`. User prose, atomic links, Dialectical Pairs, `<!-- TNT_AI_SUMMARY_START -->`, and manual underlines are never overwritten.
- **9-Slot Color-to-Taxonomy Mapping:** Pulls the active 9-slot palette from **Taxonomy Note-Taker** (Layer 1) via `window.__researcherSuiteRegistry` and renders true-color circular dots (`●`).
- **`<50ms` Library & Annotation Search (assign any hotkey):** Multi-facet filtering by 9-slot color, library, collection, origin (`manual`, `#ai-first-pass`, `e-ink`), and type. `Enter` inserts quote + deep-link, `Shift+Enter` copies Z-Link, `Ctrl+Enter` opens PDF page in Zotero Reader.
- **Live PDF Hover-Crop Loupe:** Renders crisp floating PDF region crops via Obsidian's built-in `loadPdfJs()` from Vault PDFs, auto-discovered Zotero storage (`profiles.ini` / `prefs.js`), or Local API `/items/<attKey>/file`.
- **Dual-PDF Dialectical Pair Split:** Compares two PDFs side-by-side (`Supports`, `Contradicts`, `Extends`, `Methodological Critique`) and emits **Layer 4 Provenance-compatible** `[!quote]` callouts plus optional bidirectional `dc:relation`.
- **Tablet & E-Ink PDF `/Annots` Normalizer:** Imports annotated PDFs from iPad, Onyx Boox, reMarkable, and Kindle Scribe with an interactive CIE76 Lab color-snap confirmation table.
- **Passive 1-Click Legacy Migration Wizard:** Imports ZotLit / ZotFlow Bridge settings and wraps legacy `<!-- ZF_NOTE_BEG_... -->`, `[!zotflow-*]`, and `data-annotation` zones non-destructively inside `<!-- TNT_SYNC_START/END -->`.
- **Organizational Write-Back Bar:** Opt-in `+ Tag`, `+ Collection`, and `+ dc:relation` controls directly on Literature Notes.
- **Optional Collection Tree Mirroring & Protocol Handler:** Supports `obsidian://taxonomy-zotero-sync?action=open|sync|search|dual-pdf|eink|migrate`.

## Architecture

![Layer 0 Architecture](docs/architecture.svg)

All sync logic, Lab color snapping, anti-overwrite merging, search indexing, legacy migration, and callout formatting live in pure JS (`src/core/zotero-sync-core.js`) with zero DOM, zero Node built-ins, zero network globals, and zero regex lookbehinds (`isDesktopOnly: false`).

## Development

```bash
npm install
npm run check
npm run build
npm test
npm run pii
```

## License

MIT © Asstrole
