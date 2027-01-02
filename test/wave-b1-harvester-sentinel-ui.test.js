"use strict";
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const SentinelCore = require("../src/core/sentinel-core.js");

const ROOT_DIR = path.resolve(__dirname, "..");
const MAIN_SRC = fs.readFileSync(path.join(ROOT_DIR, "src/main.js"), "utf8");
const PDF_VIEW_SRC = fs.readFileSync(path.join(ROOT_DIR, "src/ui/pdf-reader-view.js"), "utf8");
const STYLES_CSS = fs.readFileSync(path.join(ROOT_DIR, "styles.css"), "utf8");

describe("Wave B1 — Whole-File Harvester, 3-Mode Browsers, Broadcast Import, Tags & Sentinel UI", () => {
  it("routes whole-file PDF & Markdown harvesting through sentinel.harvestDocumentReferences with $0.00 in-text counts & library diagnostics", () => {
    assert.ok(
      MAIN_SRC.includes("sentinel.harvestDocumentReferences(mdText,") &&
        MAIN_SRC.includes('sourceKind: "markdown"'),
      "Markdown vault notes must route through sentinel.harvestDocumentReferences"
    );
    assert.ok(
      MAIN_SRC.includes("sentinel.harvestDocumentReferences(fullExtractedText,") &&
        MAIN_SRC.includes('sourceKind: "pdf"'),
      "PDF files must route through sentinel.harvestDocumentReferences with full-document scan support"
    );

    const mdSample = [
      "# Cognitive Load & Institutional Governance Synthesis",
      "",
      "Prior work by @sweller1988 and [@ostrom1990; @sweller1988] highlights structural constraints.",
      "Recent transformer architectures (arXiv:1706.03762) and reporting standards (10.1136/bmj.n71) extend [[@sweller1988]].",
    ].join("\n");
    const libRows = [
      {
        key: "SW88KEY1",
        libraryScope: "users/0",
        citekey: "sweller1988",
        title: "Cognitive load during problem solving: Effects on learning",
        creators: "Sweller, John",
        year: "1988",
        doi: "10.1207/s15516709cog1202_4",
        hasPdf: true,
        hasLitNote: true,
        notePath: "_Literature_Notes/@sweller1988.md",
        readingTier: "Tier 1 · Deep Read",
      },
    ];
    const res = SentinelCore.harvestDocumentReferences(mdSample, {
      libraryItems: libRows,
      maxEntries: 250,
      sourceKind: "markdown",
    });
    assert.equal(res.ok, true);
    assert.ok(res.entries.length >= 4);
    const swEntry = res.entries.find((e) => e.citekey === "sweller1988");
    assert.ok(swEntry, "Expected @sweller1988 harvested from note body without ## References heading");
    assert.ok(swEntry.inTextCount >= 3, "Expected @sweller1988 in-text citation count >= 3");
    assert.equal(Boolean(swEntry.existingItem), true);
  });

  it("exposes PDF Reader top toolbar Harvest Refs button and zero-selection context menus across PDF Reader, Editor & File Explorer", () => {
    assert.ok(
      PDF_VIEW_SRC.includes('text: "📚 Harvest Refs"') &&
        PDF_VIEW_SRC.includes(
          "Harvest all references and citations from this PDF into Library Sentinel → Citation & Bibliography Chaser, flagging items already in your Zotero library"
        ),
      "PDF Reader top toolbar must render 📚 Harvest Refs with full self-teaching tooltip"
    );
    assert.ok(
      PDF_VIEW_SRC.includes("📚 Harvest All References from This PDF (Library Sentinel)"),
      "PDF Reader right-click context menu must offer whole-PDF reference harvest even with 0 selected text"
    );
    assert.ok(
      MAIN_SRC.includes("📚 Harvest All References & Citations from This Note") &&
        MAIN_SRC.includes("📚 Harvest References & Citations (Library Sentinel)"),
      "Markdown editor-menu and File Explorer file-menu must offer zero-selection whole-file harvesting"
    );
  });

  it("enforces [A1] candidate validation in verifySingleQueueEntry and [A3/C1/C2/C3/C4/C5] Sentinel upgrades", () => {
    assert.ok(
      MAIN_SRC.includes("parsedEntry: entry") &&
        MAIN_SRC.includes("sentinel.selectBestCitationChaserCandidate([crCand, oaCand], entry)"),
      "[A1] Chaser verification must pass parsedEntry and select winner via selectBestCitationChaserCandidate"
    );

    const ostromEntry = SentinelCore.parseSelectedReferenceText(
      "3. Ostrom, E. (1990). Governing the commons: The evolution of institutions for collective action. Cambridge University Press."
    );
    const kirjatNoise = SentinelCore.parseCitationChaserCandidate(
      {
        message: {
          items: [
            {
              title: ["Kirjat"],
              author: [{ family: "Virtanen", given: "M." }],
              issued: { "date-parts": [[1991]] },
              DOI: "10.9999/kirjat.review",
              type: "journal-article",
            },
          ],
        },
      },
      "crossref",
      { parsedEntry: ostromEntry }
    );
    const oaExact = SentinelCore.parseCitationChaserCandidate(
      {
        results: [
          {
            id: "https://openalex.org/W2126396244",
            display_name: "Governing the Commons: The Evolution of Institutions for Collective Action",
            publication_year: 1990,
            type: "book",
            authorships: [{ author: { display_name: "Elinor Ostrom" } }],
          },
        ],
      },
      "openalex",
      { parsedEntry: ostromEntry }
    );
    const best = SentinelCore.selectBestCitationChaserCandidate([kirjatNoise, oaExact], ostromEntry);
    assert.equal(kirjatNoise, null, "Unrelated Kirjat review must be rejected");
    assert.ok(best && /Governing the Commons/i.test(best.title), "Exact Ostrom (1990) record must win");

    assert.ok(
      MAIN_SRC.includes("frontierDays: 1825") &&
        MAIN_SRC.includes('frontierSort: "relevance"') &&
        MAIN_SRC.includes('{ value: "1095", label: "Last 3 years"') &&
        MAIN_SRC.includes('{ value: "1825", label: "Last 5 years"') &&
        MAIN_SRC.includes('{ value: "3650", label: "Last 10 years"'),
      "[A3+C1] Tab 1 must default to Last 5 years (1825) + Relevance and expose 3y/5y/10y windows"
    );
    assert.ok(
      MAIN_SRC.includes("extractOpenAlexResponseMeta") &&
        MAIN_SRC.includes("+ Load Next 25 (") &&
        MAIN_SRC.includes("frontierHistoryStack") &&
        MAIN_SRC.includes("+ Import Parsed Metadata") &&
        MAIN_SRC.includes("renderScholarlyExportMenuButton"),
      "[C2-C5] Pagination, multi-hop Back stack, fallback metadata import, and Export menu must be wired"
    );
    assert.ok(
      MAIN_SRC.includes('mode: "chaser"') &&
        MAIN_SRC.includes("SENTINEL_WORKSPACE_VIEW_TYPE") &&
        MAIN_SRC.includes('role: "tablist"') &&
        MAIN_SRC.includes('role: "tab"'),
      "[A9-A11] Chaser gauge opts, Sentinel header LED sync, and ARIA tablist/tab attributes must be wired"
    );
  });

  it("enforces 100% 3-Mode Browsers, purple dashed is-import-violet, 2-way Undo -> Trash, and Global + Item-Level Import Tags", () => {
    assert.ok(
      MAIN_SRC.includes("tzs-chaser-source-picker") &&
        MAIN_SRC.includes("3-Mode Browser ▾") &&
        !MAIN_SRC.includes("tzs-chaser-file-sel"),
      "Tab 2 source picker must use the 3-Mode PdfPickerModal browser with zero flat file dropdowns"
    );
    assert.ok(
      MAIN_SRC.includes("class VaultFolderPickerModal extends Modal") &&
        MAIN_SRC.includes("↺ Use Global Default (") &&
        MAIN_SRC.includes("onResetDefault"),
      "Per-item collection picker and Vault folder export picker must use 3-Mode Browser modals"
    );
    assert.ok(
      MAIN_SRC.includes("is-import-violet") &&
        MAIN_SRC.includes("📡 Import Preselected (") &&
        MAIN_SRC.includes("📥 Import All New (") &&
        MAIN_SRC.includes("renderLatchedSessionImportUndoButton") &&
        MAIN_SRC.includes("this.plugin.trashZoteroItems("),
      "Import buttons must use purple dashed is-import-violet and support 2-way click-again Undo to Zotero Trash"
    );
    assert.ok(
      MAIN_SRC.includes("globalImportTags") &&
        MAIN_SRC.includes("openAvionicsImportTagPopover") &&
        MAIN_SRC.includes("renderCardTagPreselector"),
      "Global and item-level Zotero tag assignment controls must be wired on Tab 1 and Tab 2"
    );

    const planned = SentinelCore.planZoteroImportItem(
      {
        title: "Attention Is All You Need",
        creators: [{ creatorType: "author", firstName: "Ashish", lastName: "Vaswani" }],
        year: "2017",
        publicationTitle: "Advances in Neural Information Processing Systems",
        doi: "10.48550/arxiv.1706.03762",
        itemType: "journalArticle",
      },
      {
        via: "citation-chaser",
        applyApa7Title: true,
        extraTags: ["global-batch", "transformer-architecture"],
      }
    );
    assert.ok(planned.tags.includes("#library-sentinel-chased"));
    assert.ok(planned.tags.includes("global-batch"));
    assert.ok(planned.tags.includes("transformer-architecture"));
  });

  it("passes all Avionics static UIX gates across styles.css, src/main.js, and src/ui/pdf-reader-view.js", () => {
    assert.equal(/!important/i.test(STYLES_CSS), false, "styles.css must contain 0 !important");
    assert.equal(/:has\s*\(/.test(STYLES_CSS), false, "styles.css must contain 0 :has()");
    assert.ok(
      STYLES_CSS.includes("@container (max-width: 580px)") &&
        STYLES_CSS.includes(".tzs-pdf-chaser-split-footer") &&
        STYLES_CSS.includes(".tzs-pdf-harvest-btn"),
      "Responsive container queries and PDF Harvest button rules must exist in styles.css"
    );

    const srcDir = path.join(ROOT_DIR, "src");
    const walkJs = (dir) => {
      const acc = [];
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) acc.push(...walkJs(full));
        else if (ent.name.endsWith(".js")) acc.push(full);
      }
      return acc;
    };
    for (const file of walkJs(srcDir)) {
      const txt = fs.readFileSync(file, "utf8");
      const rel = path.relative(ROOT_DIR, file);
      assert.equal(
        /\.(?:innerHTML|outerHTML|insertAdjacentHTML)\b/.test(txt),
        false,
        `${rel} must contain 0 innerHTML / outerHTML / insertAdjacentHTML`
      );
      assert.equal(
        /createEl\(\s*["']select["']|createElement\(\s*["']select["']/.test(txt),
        false,
        `${rel} must create 0 native <select> elements`
      );
      assert.equal(/!important/i.test(txt), false, `${rel} must contain 0 inline !important`);
    }

    assert.equal(
      /Living Frontier|Fetch Frontier/.test(PDF_VIEW_SRC),
      false,
      "pdf-reader-view.js must contain 0 legacy Living/Fetch Frontier UI labels"
    );
  });

  it("enforces 3-row cockpit, 36px left-folding drawers, Vault Folder import + Trash undo, multi-select batch bar, progressive inline tags, and Law-6 pills", () => {
    // 1. 3-Row Vertical Order: Parked Routing Bar over 36px Left-Folding Drawers + Pixel-1 Results Main
    assert.ok(
      MAIN_SRC.includes("is-parked-over-drawers") &&
        MAIN_SRC.includes("tzs-parked-routing-bar") &&
        MAIN_SRC.includes("tzs-sent-workbench-shell") &&
        MAIN_SRC.includes("tzs-sent-drawer-rail-stack") &&
        MAIN_SRC.includes("tzs-sent-open-drawer") &&
        MAIN_SRC.includes("tzs-sent-results-main") &&
        MAIN_SRC.includes("◀ Fold"),
      "Both Tab 1 and Tab 2 must render Row-2 parked routing bar above Row-3 36px left-folding drawer shell and Pixel-1 results main"
    );
    assert.ok(
      MAIN_SRC.includes("frontierActiveDrawer") &&
        MAIN_SRC.includes("Search & Snowball") &&
        MAIN_SRC.includes("Study Seeds") &&
        MAIN_SRC.includes("Intake Rules") &&
        MAIN_SRC.includes("✎ Refine Search"),
      "Tab 1 must wire 3 left-folding drawers (Search & Snowball, Study Seeds, Intake Rules) and ✎ Refine Search toggle"
    );
    assert.ok(
      MAIN_SRC.includes("chaserActiveDrawer") &&
        MAIN_SRC.includes("Harvest File") &&
        MAIN_SRC.includes('"split-pdf"') &&
        MAIN_SRC.includes("Split PDF") &&
        MAIN_SRC.includes("Paste Lines") &&
        MAIN_SRC.includes("📖 Open Split-Right PDF"),
      "Tab 2 must wire 4 left-folding drawers (Harvest File, Split PDF, Paste Lines, Intake Rules)"
    );

    // 2. Vault Folder Destination -> Dynamic + Import to Vault (+ 2-Way Obsidian Trash Undo)
    assert.ok(
      MAIN_SRC.includes("allowVaultFolders: true") &&
        MAIN_SRC.includes("vault::") &&
        MAIN_SRC.includes("Vault Folders (") &&
        MAIN_SRC.includes("+ New Vault Folder") &&
        MAIN_SRC.includes("importCandidateToVaultFolder") &&
        MAIN_SRC.includes("+ Import to Vault") &&
        MAIN_SRC.includes("✓ In Vault · ") &&
        MAIN_SRC.includes("this.app.fileManager.trashFile("),
      "3-Mode Destination Picker and Tab 1/2 cards must support Obsidian Vault Folder routing, + Import to Vault, and 2-way Obsidian Trash undo"
    );

    // 3. Multi-Checked [✓] Selection Batch Bar on Tab 1 & Tab 2
    assert.ok(
      MAIN_SRC.includes("renderMultiSelectBatchBar") &&
        MAIN_SRC.includes("tzs-selection-batch-bar") &&
        MAIN_SRC.includes("Set Destination (") &&
        !MAIN_SRC.includes("📁") &&
        MAIN_SRC.includes("🏷️ Add Tag (") &&
        MAIN_SRC.includes("+ Import Selected (") &&
        MAIN_SRC.includes("Clear ✓") &&
        MAIN_SRC.includes("chaserSelectedIds"),
      "Checking >= 1 cards on Tab 1 or Tab 2 must reveal the multi-select batch bar (vector Set Destination, Add Tag, + Import Selected, Clear ✓)"
    );

    // 4. Progressive Inline Tag Selectables ([🏷️ tag ×] -> [+ Tag ▾])
    assert.ok(
      MAIN_SRC.includes("renderProgressiveTagSelectables") &&
        MAIN_SRC.includes("tzs-prog-tag-strip") &&
        MAIN_SRC.includes("swapIndex") &&
        MAIN_SRC.includes("closeOnPick: true"),
      "Global and per-card tag strips must render progressive inline tag pills with click-to-swap and trailing + Tag ▾"
    );

    // 5. Law-6 Leaf-Only Card Destination Pill & @container (max-width: 760px) Responsive Drawer Stacking
    assert.ok(
      MAIN_SRC.includes("tzs-card-dest-lbl") &&
        MAIN_SRC.includes("tzs-frontier-acts") &&
        STYLES_CSS.includes(".tzs-card-dest-lbl") &&
        STYLES_CSS.includes("max-width: 145px") &&
        STYLES_CSS.includes("@container (max-width: 760px)"),
      "Card action rows must wrap cleanly, truncate leaf destination labels at 145px, and stack open drawers above results at <= 760px"
    );
  });

  it("enforces Wave U1 Sentinel & Zotero Desk UX refinements (theme observers, Zotero Blue vs Vault Color swatches, sticky tabs, 52px clearance, open Seeds, Source Paper UX, Reset & docked Collections rail)", () => {
    // 1. SHOWING RESULTS FOR kicker matches masthead typography
    assert.ok(
      STYLES_CSS.includes(".tzs-frontier-showing-kicker") &&
        STYLES_CSS.includes("font-family: var(--font-interface)") &&
        STYLES_CSS.includes("font-weight: 800") &&
        STYLES_CSS.includes("letter-spacing: 0.055em"),
      "SHOWING RESULTS FOR kicker must use bold masthead typography and uppercase tracking"
    );

    // 2. Theme re-render listeners (css-change + body.classList MutationObserver) on both workspace views
    assert.ok(
      MAIN_SRC.includes("function bindViewBodyThemeObserver(view, doc)") &&
        MAIN_SRC.includes("function disconnectViewBodyThemeObserver(view)") &&
        MAIN_SRC.includes('attributeFilter: ["class"]'),
      "Workspace views must observe body class theme flips and disconnect cleanly on close"
    );
    const deskViewSlice = MAIN_SRC.slice(
      MAIN_SRC.indexOf("class TaxonomyZoteroSyncView"),
      MAIN_SRC.indexOf("class LibrarySentinelWorkspaceView")
    );
    const sentinelViewSlice = MAIN_SRC.slice(
      MAIN_SRC.indexOf("class LibrarySentinelWorkspaceView"),
      MAIN_SRC.indexOf("class CollectionsSidebarView") > 0
        ? MAIN_SRC.indexOf("class CollectionsSidebarView")
        : MAIN_SRC.length
    );
    assert.ok(
      deskViewSlice.includes('this.app.workspace.on("css-change"') &&
        deskViewSlice.includes("bindViewBodyThemeObserver(this,") &&
        deskViewSlice.includes("disconnectViewBodyThemeObserver(this)"),
      "TaxonomyZoteroSyncView must bind css-change and body MutationObserver"
    );
    assert.ok(
      sentinelViewSlice.includes('this.app.workspace.on("css-change"') &&
        sentinelViewSlice.includes("bindViewBodyThemeObserver(this,") &&
        sentinelViewSlice.includes("disconnectViewBodyThemeObserver(this)"),
      "LibrarySentinelWorkspaceView must bind css-change and body MutationObserver"
    );

    // 3 & 4. Configurable Vault Destination Accent Color (default Warm Gold #fbbf24) vs Zotero Blue (#38bdf8) + zero yellow folder emoji
    assert.ok(
      MAIN_SRC.includes('vaultDestAccentColor: "gold"') &&
        MAIN_SRC.includes('text: "Vault Color:"') &&
        MAIN_SRC.includes("tzs-vault-color-dot") &&
        MAIN_SRC.includes("is-zotero-dest-blue") &&
        MAIN_SRC.includes("is-vault-dest-colored") &&
        !MAIN_SRC.includes("📁"),
      "Destination browser, IMPORT TO, cards, and batch bar must pair Zotero Blue with configurable Vault accent color and zero yellow folder emojis"
    );
    assert.ok(
      STYLES_CSS.includes("--tzs-vault-dest-accent: #fbbf24") &&
        STYLES_CSS.includes(".is-zotero-dest-blue") &&
        STYLES_CSS.includes(".is-vault-dest-colored"),
      "styles.css must define --tzs-vault-dest-accent (#fbbf24 default) and Zotero Blue (.is-zotero-dest-blue)"
    );

    // 5. 52px bottom scroll clearance above Obsidian floating .status-bar
    assert.ok(
      STYLES_CSS.includes("padding-bottom: 52px") &&
        STYLES_CSS.includes(".tzs-cc-root .tzs-cc-scroll") &&
        STYLES_CSS.includes(".tzs-sent-results-main") &&
        STYLES_CSS.includes(".tzs-3pane"),
      "Scrollable workspace containers and .tzs-3pane must include 52px bottom clearance"
    );

    // 6 & 8. Study Seeds drawer stays open on seed click + sticky top 3-tab bar
    assert.ok(
      MAIN_SRC.includes('hs.frontierActiveDrawer = "seeds"') &&
        MAIN_SRC.includes("keepDrawerOpen: true") &&
        MAIN_SRC.includes("tzs-cc-tabs-tray") &&
        STYLES_CSS.includes("position: sticky") &&
        STYLES_CSS.includes("z-index: 14"),
      "Clicking a Study Seed must keep the seeds drawer open and the 3-tab bar must stay sticky at top"
    );

    // 9. Verify All New (N) secondary blue pairing
    assert.ok(
      MAIN_SRC.includes("is-verify-secondary") &&
        STYLES_CSS.includes("button.tzs-btn.is-verify-secondary"),
      "Verify All New (N) must use .is-verify-secondary pairing with Verify Next 25 New"
    );

    // Chat Item #1 & #2: Plain-English Source Paper link, dedicated Unlink, clean-slate Reset on Tab 1 & Tab 2
    assert.ok(
      MAIN_SRC.includes("🔗 LINK TO SOURCE PAPER IN ZOTERO (OPTIONAL)") &&
        MAIN_SRC.includes(
          "When harvesting references from a paper in your Zotero library, optionally connect newly imported items to that source paper under Zotero's 'Related' tab (also shown as citation links in Taxonomy Constellation)."
        ) &&
        MAIN_SRC.includes('Add Zotero \\"Related\\" Link') &&
        MAIN_SRC.includes("None — standalone import (no Zotero Related link)") &&
        MAIN_SRC.includes("+ Choose Source Paper…") &&
        MAIN_SRC.includes("✕ Unlink") &&
        MAIN_SRC.includes("hasCitingParent && qTotal > 0") &&
        MAIN_SRC.includes("Select a PDF or Markdown file…") &&
        MAIN_SRC.includes('text: "↺ Reset"'),
      "Source Paper plain-English UI, dedicated Unlink buttons, and clean-slate ↺ Reset must be wired"
    );

    // Chat Item #3: Zotero Desk slim › COLLECTIONS rail when docked in collapsed Left Sidebar
    assert.ok(
      deskViewSlice.includes("else if (!collectionsVisible)") &&
        deskViewSlice.includes("Reveal Zotero Collections in Left Sidebar (Alt+Click to move inline)") &&
        deskViewSlice.includes("this.plugin.undockCollectionsToInline()") &&
        deskViewSlice.includes("this.plugin.dockCollectionsToLeftSidebar()"),
      "Zotero Desk must render the slim › COLLECTIONS left rail when Collections is docked in a collapsed Left Sidebar"
    );
  });
});
