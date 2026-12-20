# Changelog

## 1.3.0

- **In-App Media & PDF Lightbox (`MediaLightboxModal`):** Clicking or double-clicking PDFs (configurable in Settings: Lightbox vs Zotero Reader), SVGs, PNG/JPG/WebP/GIF images, WAV/M4A/MP3 audio, and MP4/WebM video opens natively inside Obsidian with page nav, zoom, Dark PDF toggle, Dark/Light image backdrop toggle, and 1-click Zotero Reader fallback.
- **Smart File Type Audit & Cross-Vault Excalidraw Handling:** Classified `linked_url` attachments (e.g., ResearchGate `.pdf` links) as `URL` instead of false `PDF` badges; added `PNG`/`JPG`/`WAV`/`M4A`/`MP4`/`DOCX`/`XLSX`/`PPTX`/`MOBI` classification; resolved `obsidian://open?vault=...` links in the current vault first and surfaced a clear cross-vault `Notice` instead of Obsidian's `Vault not found.` modal.
- **Multi-Rect Loupe & Dark PDF Mode:** Fixed `renderPdfCropInto()` to crop the **union bounding box across all `rects`** (instead of only `rects[0]`) with translucent highlight overlays and `scale: 1.5`, plus Zotero-style dark-mode PDF inversion (`☾ Dark PDF` / `☀ Original` toggle in Loupe, Search & Loupe, Lightbox, and Settings).
- **Full Zotero Columns & Interactive Sidebar Toggles:** Expanded `Columns` menu to include `Item Type (Kind)`, `Date Added`, `Date Modified`, `Publisher`, `Publication`, `Attachments`, `Notes`, `Extra`, `Citekey`, and `DOI`; converted `Left Sidebar` and `Right Sidebar` toolbar pills into true ON/OFF dock toggles; tightened `.tzs-type-pill` tags (`9px`).
- **Full-Pane Zotero Note Reader:** Selecting a Zotero child note fills the entire Right Inspector pane (`← Back to Item`, `Card View` toggle, `Copy Note Text`, `Open in Zotero`).
- **Right-Click Context Menus Everywhere:** Added native Obsidian `Menu` context menus on Library parent rows, sub-items, Inspector `Attachments & Notes`, Collection tree rows, and Search results with `New Tab`, `Split Right`, `Split Down (Lower Pane)`, `New Window`, `Preview in Lightbox`, Zotero actions, Copy, and write-back items.
- **Clean Search & Graceful Opening:** Sanitized inline HTML tags (`<b>`, `<i>`, `&nbsp;`, etc.) inside `buildSearchIndex()` so Quick Search shows zero tag noise; double-clicking search results opens Literature Notes or PDF Lightbox natively in Obsidian (never hits `"No active Markdown editor"`).
- **Tighter Migration Table:** Replaced wide headers with `ZF¹`, `Callouts²`, `Data³` + tooltips + footnote legend and fixed layout (`0px` overflow) with clickable `Note Path` links.

## 1.2.0

- **Zotero-Style Expandable Sub-Items (`▸`/`▾` & `→`/`←`):**
  - Expand any parent item row (or click **`▸ Expand`** / **`▾ Collapse`** in the toolbar) to reveal indented child rows for **Zotero Attachments** (primary PDF, secondary PDFs, Visual Books, Visual Board SVGs, linked Excalidraw URLs, HTML snapshots), **linked Obsidian Vault files** (`MD` Literature Note, `.excalidraw.md`, `.svg`), and **Zotero Child Notes** (`NOTE`), each with 1-click `Open` / `Read` actions and double-click launching.
  - Clicking a Zotero child note opens a clean HTML-stripped plain-text **Note Preview** card inside the docked or inline **Item Inspector** (with `Open in Zotero` and `Copy Note Text`); the Inspector also includes an `Attachments & Notes (N)` section accessible even when rows are collapsed.
- **Zero-Scroll Default Table Fit (`Library & Sync`):** Switched to fixed-layout compact table columns so all 7 default columns (`checkbox`, `Title`, `Creator(s)`, `Year`, `Type`, `Anns`, `Status`) stay visible with zero horizontal scrolling at docked sidebar widths (`759px`+).
- **Resizable Columns & Visibility Toggle Menu:** Added draggable resize handles on every column header (live resize, double-click to reset, persisted in `columnWidths`, pop-out safe) plus a native Obsidian `Menu` (`Columns` toolbar button and right-click on `<thead>`) to toggle columns on/off (including optional `Publication`, `Kind`, `Citekey`, and `Modified`) and reset widths/visibility.
- **Suite-Unified `Type` Pill Badges (matching `Taxonomy Triage > Command Center > Assets`):** Added clickable semantic `PDF`, `EXCAL`, `SVG`, `MD`, `HTML`, and `NOTE` badges (plus `ARTICLE` / `BOOK` / `CHAPTER` / `THESIS` / `REPORT` / `PREPRINT` / `CONF` / `WEB` item-kind badges) in both the table and Item Inspector using a single-pass `buildVaultAssetIndex()` scan plus pure-JS `classifyAttachmentBadge()` that detects Zotero-linked Excalidraw Visual Books and SVGs.
- **Core Helpers:** Added `classifyAttachmentBadge()`, `stripNoteHtmlToText()`, `extractNoteTitleSnippet()`, and `publicationTitle`/`itemType` sorting in `src/core/zotero-sync-core.js`.
- **Roll-Up Graphic Banner, Compact Mode & Full-Rail Clickable Drawers:** Added a persisted `▴`/`▾` roll-up toggle on the tab graphic banner, a persisted **`Compact` / `Full`** header toggle (and `Toggle Compact Mode` command) that shrinks header padding/logo, hides the banner, and tightens table rows for smaller screens, plus full-rail click targets with hover highlights on inline `COLLECTIONS` / `INSPECTOR` collapse rails.
- **Inspector & Checkbox Polish:** Prevented long `@citekey` pills from overflowing `.tzs-inspector-meta` via ellipsis truncation and balanced `th.tzs-col-chk` padding so the header checkbox centers cleanly.

## 1.1.0

- **Zotero-Native 3-Pane Library Browser (`Library & Sync` tab):**
  - **Left collapsible pane (`Libraries & Collections`):** Nested hierarchical Zotero collection tree with recursive unique item counts (`buildCollectionTree`, `collectDescendantCollectionKeys`), `All Libraries` / `My Library` / Group Library scopes, Quick Views (`Unfiled`, `With PDFs`, `Synced Notes`, `Pending Delta`, `Unimported`), and collapsible searchable tag chips.
  - **Center pane:** Wide non-clipping search toolbar with active filter breadcrumbs and focus preservation, contextual multi-select batch action bar (`Sync Selected`, `Open in Zotero`, `Copy Citekeys`, `Clear`), sticky multi-column sortable item table (`Title`, `Creator(s)`, `Year`, `PDF`, `Anns`, `Status`), keyboard navigation (`↑`/`↓`, `Enter`), and incremental `+200` / `Show all` pagination for large libraries.
  - **Right collapsible pane (`Item Inspector`):** Rich bibliographic metadata card, clickable `@citekey` copy pill, primary non-Visual-Book PDF badge, anti-overwrite zone protection pill, 1-click actions (`Sync Note`, `Open Note`, `Open PDF`, `Open Zotero`, `+ Tag`, `+ Collection`, `+ dc:relation`), and 9-slot color + origin-filtered annotations with `Insert Quote`, `Copy Z-Link`, and inline `Preview Region` (`loadPdfJs()`).
  - **Persisted layout & auto-probe:** Draggable pixel resizers (`leftPanePx`, `rightPanePx`), collapse rail persistence, sort persistence, and non-blocking `probeLocalApi()` on view open so `● Local API Online` updates automatically.
- **Dockable Left & Right Companion Sidebar Views (`Zotero Collections` & `Zotero Inspector`):**
  - Click **`◧`** to dock `Zotero Collections` (`taxonomy-zotero-sync-collections`) into Obsidian's Left Sidebar, and **`◨`** to dock `Zotero Inspector` (`taxonomy-zotero-sync-inspector`) into Obsidian's Right Sidebar (also available as commands).
  - Shared `browserState` keeps tree selection, Quick Views, tag chips, table rows, and Inspector live-synchronized across views, and `Zotero Inspector` auto-follows active synced Literature Notes via `active-leaf-change`. Click **`◧ Inline`** / **`◨ Inline`** inside either sidebar pane to return to the classic inline 3-pane layout.
- **Theme Contrast & CDP Polish:** Added explicit Light and OLED control specificity overrides (zero `!important`) for buttons, chips, pills, inputs, selects, and textareas; shortened the center search placeholder so it fits cleanly without clipping; front-loaded multi-PDF disambiguation badges in `PdfPickerModal` (`[Zotero] [shortTag] ...`); and switched `syncItem()` primary PDF resolution to `pickPrimaryPdfAttachment()`.

## 1.0.2

- **Picker Ellipsis Rendering (`styles.css`):** Changed `.tzs-picker-item` to `display: block` so Chromium renders proper `…` ellipsis on truncated long labels in both `PdfPickerModal` and `CollectionPickerModal`.
- **Multi-PDF Label Disambiguation (`src/core/zotero-sync-core.js`, `src/main.js`):** Added `formatDualPdfLabel()` so items with multiple PDF attachments append the attachment title/filename (or attachment key if identical to parent title), keeping single-PDF labels clean.

## 1.0.1

- Renamed user-facing display name to **Zotero Desk** (internal plugin ID `taxonomy-zotero-sync` remains unchanged for compatibility with existing vaults, BRAT, Vault Fleet Sync, and Suite Registry).
- Updated brand accent palette from coral (`#fb7185` → `#be123c`) to Zotero Brand Crimson Red (`#cc2936` → `#991b1b`) with high-contrast white button labels and updated Bento SVG logo, tab banners, and documentation graphics.
- Switched default Obsidian Command Center theme mode to follow Obsidian's native neutral theme tokens (`var(--background-primary)`, `var(--background-secondary)`, `var(--background-modifier-border)`, `var(--text-normal)`), keeping OLED Dark (`#05070a`) and Light as explicit toggle modes.
- Replaced overflowing Dual-PDF `<select>` controls with searchable, left-aligned truncated PDF picker modals (`PdfPickerModal`), added live search filtering and left alignment to `CollectionPickerModal`, and ensured horizontal table scroll containment in narrow splits.
- Filtered out Taxonomy Triage Visual Book / Visual Board PDFs in Dual-PDF source selection when a regular article PDF exists for the same item.
- Removed the default `Ctrl+Shift+O` hotkey from `Library & Annotation Search` to eliminate collisions with ZotFlow / other search plugins.

## 1.0.0

Initial release of **Taxonomy Zotero Sync** — Layer 0 of the Asstrole Researcher Suite.

- Direct sync with Zotero 7/8/10 official Local HTTP API (`http://localhost:23119/api`) with `Zotero-Allowed-Request: 1` and `Zotero-API-Version: 3`.
- Full pagination and incremental per-library `since=<lastVersion>` delta cursors across Personal (`users/0`) and Group Libraries (`groups/<groupID>`).
- Native Zotero 8 `citationKey` and `Extra: Citation Key:` resolution with zero Better BibTeX requirement.
- Optional Zotero Web API v3 fallback (`api.zotero.org`, disabled by default) with `SecretStorage` API key management (`taxonomy-zotero-sync-api-key`).
- Zero-config Literature Note generator with surgical anti-overwrite `TNT_META_START/END` and `TNT_SYNC_START/END` zones and `^block-id` anchor preservation by `annotationKey`.
- 9-slot color-to-taxonomy mapping synced from Layer 1 (`taxonomy-notetaker`) via `window.__researcherSuiteRegistry`, using true-color circular dots (`●`).
- `<50ms` in-memory Library & Annotation Search modal (`Ctrl+Shift+O`) with multi-facet filters and keyboard actions (`Enter`, `Shift+Enter`, `Ctrl+Enter`).
- Live PDF Hover-Crop Loupe powered by Obsidian's built-in `loadPdfJs()` with vault PDF, auto-discovered Zotero storage, and Local API fallback.
- Organizational Write-Back Action Bar on Literature Notes (opt-in tags, collections, bidirectional `dc:relation`).
- Side-by-Side Dual-PDF Dialectical Pair split view emitting Layer 4 Provenance-compatible `[!quote]` callouts.
- Tablet & E-Ink PDF `/Annots` normalizer (`iPad`, `Onyx Boox`, `reMarkable`, `Kindle Scribe`) with CIE Lab color-snapping confirmation table.
- Passive 1-click ZotLit + ZotFlow Bridge migration wizard wrapping legacy blocks non-destructively into `TNT_SYNC_START/END`.
- Optional Collection Tree Mirroring, `obsidian://taxonomy-zotero-sync?...` protocol handler, and Obsidian `1.13+` `getSettingDefinitions()`.
- Unified Zotero Coral-Crimson (`#fb7185` → `#be123c`) Bento SVG logo, `144×56` tab banners, and Command Center UI chrome.
