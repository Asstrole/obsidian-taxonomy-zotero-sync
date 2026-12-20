# Changelog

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
