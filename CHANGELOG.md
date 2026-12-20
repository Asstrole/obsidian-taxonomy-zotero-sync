# Changelog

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
