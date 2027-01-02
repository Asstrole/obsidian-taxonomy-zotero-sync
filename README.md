<div align="center">

<img src="docs/aporia-atelier-pill.svg" width="308" alt="Aporia Atelier">
<br>
<img src="docs/aporia-atelier-orb.svg" width="140" alt="Aporia Atelier Emblem (Beta)">
<br>
<img src="docs/release-date-badge.svg" height="26" alt="Public Beta · Zotero 7–11 &amp; Obsidian">

<h1>Zotero Desk</h1>

<img src="docs/layer-badge.svg" height="26" alt="L0 · LIBRARY">

<p><strong>Layer 0 · Library &amp; Sync Suite Plugin for Aporia Atelier</strong><br>
<sub>Obsidian (Desktop &amp; Mobile) · <code>v1.18.16</code> · Local-First · Verbatim-Grounded · Companion: <a href="https://github.com/Asstrole/zotero-library-sentinel">Zotero Library Sentinel</a></sub></p>

<p><sub><strong>L0 · Zotero Desk</strong> · <a href="https://github.com/Asstrole/zotero-library-sentinel">L0 · Sentinel</a> · <a href="https://github.com/Asstrole/obsidian-taxonomy-notetaker">L1 · Note-Taker</a> · <a href="https://github.com/Asstrole/obsidian-qualitative-studio">L1.5 · Qualitative</a> · <a href="https://github.com/Asstrole/obsidian-taxonomy-triage">L2 · Triage</a> · <a href="https://github.com/Asstrole/obsidian-taxonomy-constellation">L3 · Constellation</a> · <a href="https://github.com/Asstrole/obsidian-evidence-loom">L3.5 · Loom</a> · <a href="https://github.com/Asstrole/obsidian-citation-provenance">L4 · Provenance</a> · <a href="https://github.com/Asstrole/obsidian-atelier-organon">L5 · Organon</a> · <a href="https://github.com/Asstrole/obsidian-vault-fleet-sync">Fleet Sync</a> · <a href="https://github.com/Asstrole/aporia-atelier-mcp">MCP</a></sub></p>

<p><sub><strong>Jump to:</strong> <a href="#whats-new-in-v11815">What's New</a> · <a href="#60-second-setup--installation">Install</a> · <a href="#unified-library-sentinel-literature-discovery-whole-file-harvester--3-mode-broadcast-import">Library Sentinel &amp; Harvester</a> · <a href="#interactive-000-demos-zero-zotero-setup-needed">60s Demo &amp; Quick Start</a> · <a href="#key-capabilities">Features</a> · <a href="TESTING.md">Testing &amp; Status</a> · <a href="#citing-in-academic-work-apa-7th--bibtex">Cite (APA 7)</a> · <a href="CHANGELOG.md">Changelog</a></sub></p>

</div>

<!-- AA_BETA_CALLOUTS_START -->
<table>
  <tr>
    <td width="86" align="center" valign="middle"><img src="docs/bento-beta-alert.svg" width="72" alt="Beta Alert"></td>
    <td valign="middle"><strong>ALERT:</strong> This software is in <strong>Public Beta</strong>. Core workflows are feature-complete and heavily tested, though rough edges may remain: back up your vault and Zotero library first, and press <code>F4</code> (<strong>Organon Suite Doctor</strong>) or use the built-in reporting tools to file PII-scrubbed feedback effortlessly.</td>
  </tr>
  <tr>
    <td width="86" align="center" valign="middle"><img src="docs/bento-suite-install.svg" width="72" alt="Suite Quick Install"></td>
    <td valign="middle"><strong>NOTE:</strong> Bootstrap <strong>Vault Fleet Sync</strong> or <strong>Taxonomy Triage</strong> via <strong>BRAT</strong> (or a GitHub Release <code>.xpi</code> / <code>.zip</code>), then copy companion BRAT slugs in 1 click (or download Zotero <code>.xpi</code> releases) from <strong>Vault Fleet Sync</strong> or <strong>Taxonomy Triage&#39;s Command Center (Cockpit Tab)</strong>. Suggestions and feedback are encouraged for future updates.</td>
  </tr>
</table>
<!-- AA_BETA_CALLOUTS_END -->

**Layer 0 of the Aporia Atelier Scholarly Research Suite** (internal plugin ID: `taxonomy-zotero-sync`) — a first-party, zero-dependency Obsidian plugin that syncs directly with **Zotero 7 / 8 / 10's official Local HTTP API** (`http://localhost:23119/api`) with zero reliance on ZotLit, ZotFlow, Better BibTeX, or Zotero Cloud Storage.

![Zotero Desk Command Center](docs/preview.svg)

![Interactive PDF Highlighting, Recoloring, Deep-Link Jump Back & Visual Import Template Studio](docs/pdf-highlight-drag-jump.gif)

![Native PDF Reader, WYSIWYG Notes, Visual Template Studio & Provenance Drawer](docs/template-studio-and-reader.svg)

![Full 9-Tab Sentinel Hygiene Parity & Multi-Window Visual Guide](docs/hygiene-parity-preview.svg)

### What's New in v1.18.16

- **Namable Research Sessions (`● SESSION: <Name> ▾`), `📊 PRISMA 2020 Flow Diagram` SVG Lightbox, 5-Section Reports & `▶ Triage Session (N)` (`L0 → L2`):** Record OpenAlex queries, `🎯 Study Seeds`, `🕳️ Missing From Collection` co-citation sweeps, `📂 Screen .ris / .bib / .nbib` passes, `🔗 Cited By` / `📚 References` snowball hops, file harvests, **`✕ Skip`** 4-reason PRISMA exclusions (`[● Hide Skipped]`), and imports with zero extra clicks (pruning undone items on 2-way Trash Undo and syncing live across **Obsidian ⇄ Zotero over `:23119`**). Open the **`📊 PRISMA 2020 Flow Diagram` SVG Lightbox** (**`Slate | Light | Paper`** themes; **`.svg`**, **`2× .png`**, **`.md`**, and **`🎁 Share Kit`** exports), export 5-section PRISMA `.md` reports via **`📄 Session Report ▾` (`[📄 Report | ⧉]`)**, and hand off the session's imported cohort straight into **Taxonomy Triage** via **`▶ Triage Session (N)`**.
- **`🕳️ Missing From Collection` Co-Citation Ranker (`Cited by K/N`) & `📂 Screen .ris / .bib / .nbib` Pre-Import Sandbox:** Rank unowned foundational works co-cited most frequently across any Zotero Collection or Vault Folder (**`Cited by K/N`** cohort frequency pills), or load Scopus / Web of Science / PubMed (`.nbib`) / PsycINFO exports into **`📂 Screen .ris / .bib / .nbib`** for **`$0.00` library duplicate checks**, embedded-abstract **`UV Skim`**, and 4-reason **`✕ Skip`** exclusions before importing only keepers.
- **Expanded `Library Hygiene` — Broken Linked-File Dry-Run Relinker, Scanned-PDF `ocrmypdf`/Vision Pre-Flight & Fuzzy/Auto-Tag (`type=1`) Bulk Cleaner:** Preview and relink moved OS/NAS linked PDF paths safely without blind writes, flag image-only scanned PDFs (`< 45` text chars across `>= 2` pages) with 1-click **`ocrmypdf`** / **Taxonomy Triage** Vision pre-flight guidance, and bulk-clean fuzzy near-duplicate tags plus noisy publisher automatic tags (**`type=1`**) alongside APA 7 titles, preprints, duplicates, missing PDFs, and opaque filenames.
- **Persistent Cross-Session `📌 Follow-Up` Queue, University Library Proxy & In-App Article Browser Windows (`[↗ Web | ⧉]`):** Arm **`[● Auto-Queue Imports Missing PDF | ON]`** (or click **`📌 + Follow-Up`** from Sentinel or **Citation Provenance**) to track items across **`🔒 Needs PDF`**, **`📕 Book / ILL`**, **`🔎 Verify`**, and **`⏳ Skim Later`** with `$0.00` live PDF arrival detection (**`✓ PDF Now in Library (@citekey)`**), **`📋 Copy ILL Request`**, and joined **`[↗ Web | ⧉]`** / **`[🏛️ Library Proxy | ⧉]`** openers launching publisher pages inside an in-app Obsidian **Article Browser Window** that preserves university SSO login sessions.
- **Portable 4-Channel `UV Skim` Optical Lens (`aporia-uv-lens.json`), `Split PDF` / `⧉ Pop-Out PDF` & 6-Engine Chaser + OpenAIRE Waterfall:** Skim Sentinel abstracts, `Zotero Inspector`, and in-tab PDFs (with a **`6px` right-edge Radar Tick Rail** + **`‹ / ›`** hit jumper) using fluorescent letter-only channels (**`Query/Seed`**, **`Active Study`**, **`Methods & N=`**, **`IMRaD Landmarks`**, **`🎨 Colors`** 8-swatch studio, and **`+ Term`** chips — synced portably with `Research Radar`, `Qualitative Studio`, and `Taxonomy Note-Taker`). Pair **`Split PDF`** directly beside `Citation & Bibliography Chaser` (or float **`⧉ Pop-Out PDF`** onto a second monitor), verify references across a **6-engine fallback + OpenAIRE OA waterfall**, inspect **`Journal · Year · FWCI`** + **`✓ PEER-REVIEWED`** card badges, and launch `Library Sentinel` in 1 click from the **emerald Shield sidebar launcher**.
- **Single-Line Slim Avionics Sidebar Accordion Rack & Unified `Collections` Header Card:** Compact `28px` stage-railed accordion bars (`[▾/▸] [STAGE-COLORED TITLE] ── [quick action] [🛒N when N>0] [🗀]`), content-aware sidebar height auto-fit, VS-Code-style native top-tab click-to-fold, `21px` machined `Collections` header keys (`[📁+] ── [🔍] [≡] [︾] [◧ Inline]`), midnight-slate `Library Sentinel` cards, illuminated Crimson-Rose `Zotero Desk` workspace tabs, and upgraded 6-tab `[?]` Visual Studio Guides.

### What's New in v1.18.14

- **Unified 3-Tab `Library Sentinel` (`Literature Discovery & Hygiene`) & Focused 5-Tab `Zotero Desk`:** Consolidated literature discovery, snowballing, bibliography chasing, and 7-channel hygiene into the unified 3-tab **`Library Sentinel`** workspace (**`OpenAlex & Snowballing`** | **`Citation & Bibliography Chaser`** | **`Library Hygiene`**) alongside **`Zotero Desk`**'s single-row **5-tab** console (**`Library`**, **`Search & Loupe`**, **`Dual-PDF`**, **`E-Ink`**, **`Migration`**) and **`Zotero Inspector`**'s **`Literature Discovery`** section (`🔗 Cited By`, `📚 References`, `🔎 Harvest Refs`). Features `36px` left-folding vertical mode drawers (auto-folding so loaded results start at Pixel 1), `Last 5 years` + `Relevance` defaults, `+ Load Next 25` OpenAlex pagination, multi-hop `← Back` snowball history, reconstructed abstracts, repository/figshare/zenodo filtering, the **`OA FULL TEXT %` Semicircular SVG Readiness Gauge** + 4-Lamp Filter Annunciator, `$0.00` local filtering, `.md`/`.bib`/`.ris`/`APA 7` scholarly exports, and 2-way latched `🎁 + Share Kit` staging.
- **Whole-File `.pdf` & `.md` Harvester (`📚 Harvest Refs`), `🧭 Discover` / `🔎 Chase` Selection Bars & 3-Mode Broadcast Import + 2-Way Trash Undo:** Harvest complete reference lists, `@citekeys`, DOIs, and arXiv IDs from any Zotero PDF, Vault PDF, or Vault Markdown note via the **3-Mode File Browser**, the PDF Reader top-toolbar **`📚 Harvest Refs`** button, zero-selection right-click menus, or floating **`🧭 Discover` / `🔎 Chase`** selection bars (with non-hijacking **`Split-Right PDF`** inspection). Computes `$0.00` **`Cited N× in text`** frequency + 5 sort modes, rich **`✓ IN LIBRARY`** diagnostics (`@citekey`, `📄 PDF Ready` / `⚠ Missing PDF`, `📝 Open Lit Note`, reading tier), Ostrom-safe book-review candidate scoring, inline `✎ Edit Line` + `+ Import Parsed Metadata` rescue, progressive inline `🏷️ + Tag ▾` chaining, **3-Mode Zotero Collection & Obsidian Vault Folder Broadcast Import** (`+ Import to Zotero` / `+ Import to Vault` / multi-checked `[✓]` batch routing), bidirectional `dc:relation` citing-paper links, and **2-Way Zotero & Obsidian Trash Undo**.
- **7-Channel `Library Hygiene`, Dual-Open `[Open ... | ⧉]` Pop-Out Parity, `100%` Wayland Zero-`<select>` Avionics Selectors & Upgraded `[?]` Studio Guides:** Full 7-channel Hygiene deck (APA 7 Titles, Preprints, Full Text PDF, Duplicates, Metadata Gaps, Tag Case, PDF Filenames + `auto/on/off` Chronicle staleness watch), joined **`[Open Note | ⧉]`** & **`[Open PDF | ⧉]`** pop-out window clusters, custom Dark/Light Avionics selectors across every view, modal, and Settings tab (`0` native GTK `<select>` dropdowns on Linux/Wayland, with Modal `Escape`-key popover isolation), atomic `.tmp`/`.bak` cross-session `[🛒]` Atelier Cart persistence, `41`-module in-suite Organon Component Picker parity, and context-aware `[?]` Visual Studio Guides routing directly to active `Library Sentinel` discovery, chaser, and hygiene tabs.

### What's New in v1.18.0

- **Always-On 2-Way Auto-Sync, Zero-API-Key Local Write Bridge, 0-Delta Fast Path & 5-State Status LEDs:** Startup delta sync, 45-second background heartbeat (with `Last-Modified-Version` 0-delta fast path running quiet polls in `~45 ms`), window-focus check, and bounded 1-shot self-healing 2-way write-back are **ON by default**. When **Taxonomy Triage for Zotero 7–11** (`v1.32.0+`) is running in Zotero Desktop, PDF highlights/underlines/sticky notes/crops/recolors/deletes, WYSIWYG Zotero note edits, item tags/collections/`dc:relation`, Literature Notes, and Suite Assets (Visual Books, AI Summaries, Constellation exports) write straight into Zotero's local SQLite database over localhost (`POST /aporia-atelier/sync-write`, zero Zotero Web API key needed, with seamless Web API v3 remote/mobile fallback). Both Obsidian's bottom **Status Bar (`● Zotero :23119`)** and Zotero Desk's **Header Sync Pill** display synchronized **5-state glowing LEDs** (`🟢 Green` 2-Way/Online, `🔵 Cyan` Syncing…, `🟡 Yellow` `N` queued, `⚪ Gray` Offline, `🔴 Red` `N` error(s)), backed by a live **Error & Pending Queue Inspector** (`Retry All`, `Clear Unmatched 404`, `Re-link`) and 1-click **`F4` Organon Suite Doctor** escalation.
- **Literature Note Sync-Back with Explicit Opt-Out:** Every Literature Note created or edited in Zotero Desk (both citekey-named notes and individual item notes with `zotero-key`) syncs back to its parent Zotero item automatically (**`Link + Note`** mode by default — creating a deduplicated `obsidian://` attachment plus an XSS-sanitized `<div data-tnt-sync-zone="1">` Zotero child note). Researchers who prefer keeping Literature Notes strictly inside Obsidian can switch **Settings → Literature Note Sync-Back Mode** to **`Link Only`** or **`Off — Keep in Obsidian Only`** (or toggle **`Sync Literature Notes back to Zotero`** off).
- **Exact-Coordinate PDF Deep-Link Round-Trips & Vault PDF Backlinks:** Dragged or inserted excerpts from both annotated highlights (`?page=X&annotation=KEY`) and raw text selections (`?page=X&rect=x1,y1,x2,y2`) jump straight back to the exact vertical location on the target PDF page (clicking any `zotero://open-pdf/...` link inside Markdown opens directly in Zotero Desk's in-tab PDF Reader — hold `Shift+Click` to bypass to Zotero Desktop). Standalone Vault PDFs now emit clickable `obsidian://taxonomy-zotero-sync?action=open-pdf&vaultPath=...` links too.
- **High-Speed Workspace Caching (`1,800+` Items · `16,000+` Annotations):** Versioned matrix & tag memoization, `O(1)` in-place docked row selection (`<1 ms`), `O(1)` attachment annotation lookup maps, per-page parsed annotation overlay caches, and `_renderEpoch` race-free zoom rendering keep large libraries snappy.
- **Unified 3-Tab `Library Sentinel` Parity & Right-Sidebar `6-Lamp` Annunciator:** Dockable **Library Sentinel** right-sidebar view (`taxonomy-zotero-sync-sentinel`, featuring the **`6-Lamp` `Library Sentinel` Avionics Annunciator**, live tag-collision fault strip, and quick launchers for `↗ Library Hygiene`, `🧭 Literature Discovery`, `🔎 Citation Chaser`, and `🧪 Sample Audit`) paired with the unified 3-tab **`Library Sentinel`** workspace (**`OpenAlex & Snowballing`** | **`Citation & Bibliography Chaser`** | **`Library Hygiene`**).
- **Interactive `$0.00` PDF Sandbox & Sample Hygiene Demo:** Launch a built-in CC-BY 4.0 2-page PDF Sandbox (`Launch Interactive PDF Sandbox`) or 6-item Sample Hygiene Audit right from Zotero Desk with 1-click **Clear Demo** cleanup.
- **`📜 L0 Study Chronicle` Telemetry, `auto/on/off` Chronicle Staleness Watch & Wrong-File Guards:** Feeds live `L0 · LIBRARY` collection, sync, and hygiene scores into the suite Study Chronicle, supports configurable **`auto / on / off`** Chronicle staleness watch alerts inside Sentinel Hygiene, guards Template Studio JSON imports against mismatched binary/Markdown files, and integrates **`F4` Organon Suite Doctor**.
- **Interactive `L0 · LIBRARY` Pipeline Pill, Purple `?` Guide & Multi-Window Modal Routing:** Click the `L0` stage pill in any header to open the Aporia Atelier Pipeline Navigator (`L0–L5`); `? Guide` and **Open Template Studio** route cleanly onto the invoking window (`openModalInWindow`).

### What's New in v1.17.5

- **Shared `sentinel-core.js` Hygiene Extensions:** Added pure `detectTagCaseCollisions` (`#llm` vs `#LLM`) and `lintAttachmentFilenames` (`{{authorYear}} - {{title}}.pdf`) byte-synced (`cmp -s`) with Zotero Library Sentinel `v1.2.1`.
- **Standalone `? Guide` Command & Unified Aporia Atelier Header Chrome:** Added `open-quick-guide` standalone fallback, 6-tab `Zotero Desk` + 4-tab `Template Studio` + 5-tab `Library Sentinel` Visual Studio Guides, Privacy Capture Cart 2.0 (`[BETA]`), and unified top-right `[BETA] [🛒] [🩺] [?] [Orb]` chrome across Zotero Desk, Template Studio, Media Lightbox, Search, PDF Reader, and Settings.

## 60-Second Setup & Installation

1. **Enable Zotero Local API (Step 0):** In Zotero Desktop (`7`, `8`, or `10`), open **Edit → Settings → Advanced** (macOS: **Zotero → Settings → Advanced**) and check **`Allow other applications on this computer to communicate with Zotero`**.
2. **Install in Obsidian:**
   - **Via BRAT:** Add beta repository `Asstrole/obsidian-taxonomy-zotero-sync`, then enable **Zotero Desk** in **Settings → Community plugins**.
   - **Manual:** Copy `main.js`, `manifest.json`, and `styles.css` into `<Vault>/.obsidian/plugins/taxonomy-zotero-sync/`.
3. **Open & Sync:** Click the **Zotero Desk** ribbon icon (or **`? Guide`** inside the Zotero Desk header) to browse your Personal & Group libraries, read PDFs in-tab, or customize Literature Note exports in **Template Studio**.

> **Network & Privacy Disclosure:** By default, Zotero Desk communicates **strictly over localhost** (`http://127.0.0.1:23119/api`) with your running Zotero Desktop instance (zero cloud telemetry). Remote `https://api.zotero.org` sync runs **only** if you explicitly enable Mobile/Web Fallback in Settings and provide a key stored in Obsidian `SecretStorage`.

## Key Capabilities

- **Zotero-Native 3-Pane Library Browser (`Library` + Saved Searches & Trash):** Collapsible Personal & Group Libraries, nested Collections, **Saved Searches**, and **Trash** tree (with recursive counts, Quick Views, and searchable tag chips), sticky sortable paginated item table with a stacked `24px` **Checkbox + Twisty column** (`.tzs-col-check-stack`) and expandable Zotero-style sub-items (`▸`/`▾`, `→`/`←` — attachments, Visual Books, linked Vault files, and Zotero child notes), **`Suite` status column** (`Triage · VB · Audit` badges + `⋯` action menu), Dual-Open **`[Open Note / Open PDF | ⧉]`** pop-out clusters, keyboard navigation, resizable & toggleable columns, batch actions (`Sync Selected`, `Open in Zotero`, `Copy Citekeys`), and collapsible Item Inspector (`[‹] [›] [◧]` capsule, `4-Lamp` Source Readiness `LIT NOTE`, `PDF FILE`, `HIGHLIGHT`, `DOI`, 2-deck Quick-Launch Keypad, and `5-LED` **Embedded Layer 4 Citation Provenance Drawer**).
- **Native In-Tab PDF Reader, Portable 4-Channel `UV Skim` Lens & WYSIWYG Zotero Note Editor:** Click any `PDF` badge to read, highlight, area-crop, and code (`Alt+1..9` 9-slot palette + `Aa` OLED/Sepia/Light paper appearance popover) directly inside an Obsidian tab (or float **`⧉ Pop-Out PDF`** onto a second monitor), toggle the portable 4-channel **`UV Skim` Optical Lens** (`aporia-uv-lens.json` + **`6px` right-edge Radar Tick Rail** & `‹ / ›` jumper), pair **`Split PDF`** side-by-side with `Citation & Bibliography Chaser`, or open any Zotero child note in the native **WYSIWYG Zotero Note Editor**.
- **Visual Import Template Studio:** Interactive side-by-side `{{token}}` template builder (`TemplateStudioModal`) with preset gallery, conditional blocks, 9-slot callout customization, and live Literature Note preview.
- **Emerald Shield Sidebar Launcher, `:23119` Cross-Host Sync & Unified `Library Sentinel`:** Launch the 3-tab **`Library Sentinel`** workspace in 1 click via the **emerald Shield sidebar launcher** (synced live across Obsidian ⇄ Zotero over `:23119` for sessions, `📌 Follow-Up`, and `aporia-uv-lens.json`) for **`📊 PRISMA 2020 Flow Diagram`** exports, **`🕳️ Missing From Collection`** co-citation ranking, **`📂 Screen .ris / .bib / .nbib`** pre-import screening, 6-engine Citation Chasing + OpenAIRE OA resolution, the persistent **`📌 Follow-Up` & University Proxy Queue** (`[🏛️ Library Proxy | ⧉]` In-App Article Browser Windows), and deep Library Hygiene.
- **Dockable Companion Sidebars (`Zotero Collections` & `Zotero Inspector`):** Pop out the unified **`COLLECTIONS` (`N items · M Lib.`)** tree (`◧`) to Obsidian's Left Sidebar and **`ZOTERO INSPECTOR`** (`◨` — `4-Lamp` Source Readiness, 2-deck Quick-Launch Keypad, `5-LED` Provenance drawer) to Obsidian's Right Sidebar — both carrying the accessible **`Apps ▾`** floating companion dock and returning inline in one click.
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
- **Dual-PDF Dialectical Pair Split (`1:1` Obsidian & Zotero Desktop `⚖️ Dual-PDF` Parity):** Compares two PDFs side-by-side (`Supports`, `Contradicts`, `Extends`, `Methodological Critique`) and emits **Layer 4 Provenance-compatible** `[!quote]` callouts plus optional bidirectional `dc:relation` — matched by Zotero Desktop's 2-Document **`⚖️ Dual-PDF`** Side-by-Side Comparison Stage.
- **Tablet & E-Ink PDF `/Annots` Normalizer:** Imports annotated PDFs from iPad, Onyx Boox, reMarkable, and Kindle Scribe with an interactive CIE76 Lab color-snap confirmation table.
- **Passive 1-Click Legacy Migration Wizard:** Imports ZotLit / ZotFlow Bridge settings and wraps legacy `<!-- ZF_NOTE_BEG_... -->`, `[!zotflow-*]`, and `data-annotation` zones non-destructively inside `<!-- TNT_SYNC_START/END -->`.
- **Organizational Write-Back Bar:** Opt-in `+ Tag`, `+ Collection`, and `+ dc:relation` controls directly on Literature Notes.
- **Optional Collection Tree Mirroring & Protocol Handler:** Supports `obsidian://taxonomy-zotero-sync?action=open|sync|search|dual-pdf|eink|migrate`.

## Always-On 2-Way Auto-Sync & Literature Note Sync-Back Controls

Zotero Desk runs **continuous, dependable 2-way auto-sync out of the box** (all sync toggles are **ON by default**):

- **Transport Priority:** Uses Zotero 7–11's Local HTTP API (`http://localhost:23119/api`) for reads + **Local Write Bridge** (`POST /aporia-atelier/sync-write`, provided by *Taxonomy Triage for Zotero 7–11*) for instant 100% local SQLite writes with zero cloud/API key setup. Falls back automatically to **Zotero Web API v3** (`https://api.zotero.org`) when configured for remote or mobile use.
- **What Syncs Automatically Back to Zotero:**
  - **PDF Reader Annotations:** New highlights, underlines, area crops, sticky notes, color changes, comment edits, tags, and deletes (queued safely offline and flushed automatically when Zotero Desktop reconnects).
  - **Zotero Child & Standalone Notes:** WYSIWYG note edits inside Zotero Desk or standalone note tabs.
  - **Item Metadata:** Tags, collection memberships, and bidirectional `dc:relation` links.
  - **Literature Notes (Citekey & Individual Item Notes):** Deduplicated `obsidian://open?...` linked attachment + XSS-sanitized `<div data-tnt-sync-zone="1">` Zotero child note.
  - **Suite Assets:** Newly generated Visual Books (`.excalidraw.md`, `.svg`, `.pdf`), AI Summaries, and Constellation Exports linked back to their parent Zotero item.
- **5-State Live Status LEDs & Self-Healing Queue Inspector:** Obsidian's bottom **Status Bar (`● Zotero :23119`)** and Zotero Desk's **Header Sync Pill** update simultaneously across 5 states (`🟢 Green` 2-Way/Online, `🔵 Cyan` Syncing…, `🟡 Yellow` `N` queued, `⚪ Gray` Offline, `🔴 Red` `N` error(s)). Left-click forces an immediate delta + flush sync; right-click opens **`Reconnect / Test Zotero API`**, **`Force Full Resync`**, and **`Sync & Auto-Sync Settings…`** (housing the live **Error & Pending Queue Inspector** with `Retry All`, `Clear Unmatched 404`, per-item `Re-link`, and 1-click **`F4` Organon Suite Doctor** escalation).
- **Opting Out of Literature Note Sync-Back:** Some researchers prefer keeping citekey-named or individual Literature Notes strictly inside Obsidian while still syncing PDF highlights and Zotero notes. Open **Settings → Zotero Desk → 2-Way Auto-Sync & Write-Back** and choose:
  - **`Link + Note` (Default):** Syncs both a clickable `obsidian://` attachment and an updated HTML child note back to Zotero.
  - **`Link Only`:** Adds only a lightweight clickable `obsidian://` shortcut on the Zotero item (no HTML copy of your Markdown note).
  - **`Off — Keep in Obsidian Only`** (or toggle **`Sync Literature Notes back to Zotero`** off): Sends zero Literature Note writes to Zotero while keeping PDF annotation and metadata sync active.

## Unified `Library Sentinel`: Literature Discovery, Whole-File Harvester & 3-Mode Broadcast Import

Zotero Desk shares `sentinel-core.js` byte-identically (`cmp -s`) with **Library Sentinel for Zotero 7–11**, pairing a focused **5-tab `Zotero Desk`** (`Library`, `Search & Loupe`, `Dual-PDF`, `E-Ink`, `Migration` + `Zotero Inspector` `Literature Discovery`) with the unified **3-tab `Library Sentinel`** (`Literature Discovery & Hygiene`) workspace — accessible in 1 click from the **emerald Shield sidebar launcher**, `[Ⓐ]` Orb, or Command Palette:

1. **Tab 1 — `OpenAlex & Snowballing`, `🕳️ Missing From Collection`, `📂 Screen .ris / .bib / .nbib` & `📊 PRISMA 2020`:**
   - **Command-Center `36px` Left-Folding Mode Drawers (`Search & Snowball` | `Study Seeds` | `Intake Rules`):** Auto-folds once results load so cards start at **Pixel 1**, defaulting to `Last 5 years` + `Relevance` with `+ Load Next 25` pagination, multi-hop **`← Back`** snowball history across **`🔗 Cited By`** and **`📚 References`**, **`🕳️ Missing From Collection`** Co-Citation Frequency Ranker (**`Cited by K/N`**), **`📂 Screen .ris / .bib / .nbib`** Pre-Import Screening Sandbox (`$0.00` duplicate check + embedded-abstract `UV Skim`), **`Journal · Year · FWCI`** impact metadata, and **`✓ PEER-REVIEWED`** corner badges.
   - **Namable Research Sessions (`● SESSION: <Name> ▾`), `📊 PRISMA 2020 Flow Diagram`, `:23119` Cross-Host Sync & `▶ Triage Session (N)` (`L0 → L2`):** Automatically logs queries, snowball hops, `.ris`/`.bib`/`.nbib` screens, harvests, **`✕ Skip`** 4-reason PRISMA exclusions (`[● Hide Skipped]`), and imports (syncing sessions, `📌 Follow-Up`, and `aporia-uv-lens.json` live across Obsidian ⇄ Zotero over `:23119`). Open the **`📊 PRISMA 2020 Flow Diagram` SVG Lightbox** (`Slate | Light | Paper`; `.svg` / `2× .png` / `.md` / `🎁 Share Kit`), export 5-section PRISMA `.md` reports via **`[📄 Report | ⧉]`**, or click **`▶ Triage Session (N)`** to send the cohort directly into **Taxonomy Triage**.
   - **Portable 4-Channel `UV Skim` Optical Lens (`aporia-uv-lens.json`):** Fluorescent letter-only skimming across **`Query/Seed`**, **`Active Study`**, **`Methods & N=`**, and **`IMRaD Landmarks`** (with **`🎨 Colors`** 8-swatch studio and **`+ Term`** custom chips), synchronized across Sentinel abstracts, in-tab PDF Readers (**`6px` right-edge Radar Tick Rail** + `‹ / ›` jumper), `Zotero Inspector`, `Research Radar`, `Qualitative Studio`, and `Taxonomy Note-Taker`.
2. **Tab 2 — 6-Engine `Citation & Bibliography Chaser`, `Split PDF` / `⧉ Pop-Out PDF` & In-App Article Browsers:**
   - **Whole-File `.pdf` & `.md` Harvester, `Split PDF` & `⧉ Pop-Out PDF`:** Select any Zotero PDF, Vault PDF, or Vault `.md` note in the **3-Mode File Browser** (or click **`📚 Harvest Refs`** in the PDF Reader toolbar) to extract bibliography entries, `@citekeys`, DOIs, and arXiv IDs at `$0.00` offline with **`Cited N× in text`** frequency badges — paired side-by-side with a live **`Split PDF`** Reader (`🧭 Discover` · `🔎 Chase Selection` · `📚 Harvest Refs`) or floating **`⧉ Pop-Out PDF`** second-monitor window.
   - **6-Engine Fallback, OpenAIRE OA Waterfall & Joined `[↗ Web | ⧉]` In-App Article Browser Windows:** Existing library items display **`✓ IN LIBRARY · @citekey`** diagnostics; unowned items resolve across a **6-engine cascade** (Crossref, OpenAlex, Semantic Scholar, Europe PMC, PubMed/NCBI, OpenCitations/DataCite) plus an **OpenAIRE / Unpaywall OA full-text waterfall** (also triggered directly from **Citation Provenance** via **`🔎 Chase in Sentinel`**). Joined **`[↗ Web | ⧉]`** and **`[🏛️ Library Proxy | ⧉]`** openers launch publisher pages inside an in-app Obsidian **Article Browser Window** so university SSO sessions stay authenticated, alongside 3-Mode Zotero/Vault Broadcast Import, bidirectional `dc:relation` provenance (`🔗 Link All Owned`), and **2-Way Zotero & Obsidian Trash Undo**.
3. **Persistent Cross-Session `📌 Follow-Up & Institutional Library Proxy Queue`:**
   - Keep **`[● Auto-Queue Imports Missing PDF | ON]`** enabled (or click **`📌 + Follow-Up`** on any Sentinel or **Citation Provenance** card) to track manual-retrieval items across **`🔒 Needs PDF`**, **`📕 Book / ILL`**, **`🔎 Verify`**, and **`⏳ Skim Later`**. Features **`$0.00` live library PDF arrival detection** (**`✓ PDF Now in Library (@citekey)`**), institutional EZproxy / OpenAthens **`[🏛️ Library Proxy | ⧉]`** routing, and 1-click **`📋 Copy ILL Request`** slips.
4. **Tab 3 — `Library Hygiene` (Annunciator Deck, Broken-Link Relinker, Scanned-PDF OCR Pre-Flight & Tag Bulk Cleaner):**
   - Audits **APA 7 Titles**, **Preprints**, **Full Text PDF**, **Broken Linked-File Dry-Run Relinker**, **Scanned/No-Text PDF `ocrmypdf` / Vision Pre-Flight**, **Duplicates**, **Metadata Gaps**, **Fuzzy Tag & Publisher Auto-Tag (`type=1`) Bulk Cleaner** (plus `#tag` case collisions), and **PDF Filenames** at `$0.00` offline with live search filtering, `auto/on/off` Study Chronicle staleness watch, and a self-teaching 6-tab **`[?]` Visual Studio Guide** (`api._rev = 10`).

## Interactive `$0.00` Demos (Zero Zotero Setup Needed)

Try Zotero Desk immediately before connecting a real library:
- **Interactive PDF Sandbox:** Open **Zotero Desk → `?` Guide → Launch Interactive PDF Sandbox** (or run the command) to open a self-contained CC-BY 4.0 2-page PDF pre-loaded with 3 semantic highlights. Practice `Alt+1..9` highlighting, recoloring, Underline toggling, Area Crops, Sticky Notes, `Aa` Dark/OLED/Sepia paper themes, and drag-and-drop quote extraction into Markdown notes. Click **Clear Demo** in the top banner to remove all sandbox files cleanly.
- **Sample Library Hygiene Audit:** Inside the **Hygiene** tab (or right-sidebar **Library Sentinel** view), click **Load Sample Hygiene Demo** to test APA 7 sentence-case fixing, preprint-to-published DOI upgrades, duplicate DOI detection, tag case collisions, and PDF filename linting on 6 synthetic records without touching your live Zotero database.

## Visual Import Template Studio — Complete Authoring Guide

![Visual Import Template Studio](docs/template-studio-walkthrough.png)

Open **Zotero Desk → Template Studio** (or Command Palette: **`Zotero Desk: Open Visual Import Template Studio`**) to design reusable, item-type-aware Literature Note templates with zero hand-coded Handlebars guesswork:

1. **Choose or Clone a Starter Preset:** Pick from 4 built-in presets — **`Aporia Atelier Suite`** (9-slot callout native), **`Clean Minimal Markdown`**, **`Structured Reading Notes`**, or **`ZotLit-Style Familiar`** — or click **`+ New`** / **`Duplicate`** to author custom templates.
2. **Item-Type Auto-Matching & Highlight Output Mode:** Bind any template to specific Zotero item types (`Article`, `Book`, `Chapter`, `Preprint`, `Conf`, `Thesis`, `Webpage`, or `Any`) and select how highlights render (**Note-Taker Native** `<mark class="tnt-h">`, **Zotero HTML**, or **Plain `==MD==`**).
3. **Filename, Folder & Frontmatter Builder:** Click pill tokens (`{{authorYear}}`, `{{citekey}}`, `{{year}}`, `{{firstAuthor}}`, `{{title}}`, `{{itemKey}}`) to build safe filenames and choose flat, mirror-collections, or custom output folders. Toggle YAML properties (`zotero-key` stays locked to guarantee non-destructive surgical sync) or add custom YAML keys.
4. **Section Blocks & Live Real-Paper Preview:** Drag or reorder section blocks (Metadata callout, Abstract, Grouped Highlights by Page or 9-Slot Color as bullets/callouts/blockquotes/tables, Inline or Linked Zotero Child Notes, and protected user prose zones) while inspecting either **Markdown Source** or **Rendered Preview** against a real library paper.
5. **Share Across Vaults & Colleagues:** Click **`Export JSON`** / **`Import JSON`** to back up templates, share them with lab mates, or synchronize them across vaults via **Vault Fleet Sync v2.0**.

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

## Citing in Academic Work (APA 7th & BibTeX)

Machine-readable citation metadata is available in [`CITATION.cff`](CITATION.cff) (used by GitHub's *Cite this repository* sidebar), and offline test scope plus Public Beta limitations are documented in [`TESTING.md`](TESTING.md).

**APA 7th Edition (§10.10 Computer Software):**
> Aporia Atelier. (2026). *Zotero Desk* (Version 1.18.16) [Computer software]. https://github.com/Asstrole/obsidian-taxonomy-zotero-sync

**BibTeX:**
```bibtex
@software{aporia_atelier_zotero_desk_2026,
  author  = {{Aporia Atelier}},
  title   = {Zotero Desk},
  version = {1.18.16},
  year    = {2026},
  url     = {https://github.com/Asstrole/obsidian-taxonomy-zotero-sync},
  license = {MIT}
}
```

**Sample Methods-Section Transparency Note (adapt as needed):**
> Literature organization and quote-to-source verification were conducted locally using *Zotero Desk* (Aporia Atelier, 2026). Direct quotations and page locators were verified deterministically against local source documents prior to manuscript compilation. *(If optional LLM features were used, specify the model/provider and note that model outputs were checked against deterministic text-layer matching and researcher review; if offline mode was used, note that zero external LLM or cloud requests were executed.)*

## License

MIT © 2026 Aporia Atelier
