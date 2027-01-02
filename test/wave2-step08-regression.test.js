"use strict";
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const SyncCore = require("../src/core/zotero-sync-core.js");
const SentinelCore = require("../src/core/sentinel-core.js");

describe("Wave 2 Step 08 Regressions — Zotero Desk & Library Sentinel", () => {
  it("B2-W2-FA-17: sanitizeSyncErrorMessageForReport redacts gsk_/xai/hf/Basic/URL creds and preserves /aporia-atelier/sync-write & CONFLICT", () => {
    const msg = "POST /aporia-atelier/sync-write CONFLICT gsk_1234567890abcdefghijkl https://alice:secretpass@example.org/api";
    const out = SyncCore.sanitizeSyncErrorMessageForReport(msg);
    assert.equal(out.includes("gsk_1234567890"), false, "Groq gsk_ key must be redacted");
    assert.equal(out.includes("secretpass"), false, "URL credentials must be redacted");
    assert.ok(out.includes("/aporia-atelier/sync-write"), "canonical bridge path preserved");
    assert.ok(out.includes("CONFLICT"), "status word CONFLICT preserved");
  });

  it("B2-W2-FA-57: isLibraryDeltaUnchanged triggers resync when lmv < prevCursor and loadAllPaginated(null) fails cleanly", async () => {
    const unchangedOnRollback = SyncCore.isLibraryDeltaUnchanged(
      { items: [], collections: [] },
      18940,
      { ok: true, items: [], lastModifiedVersion: 12 }
    );
    assert.equal(unchangedOnRollback, false, "lmv < prevCursor after backup restore must NOT short-circuit as unchanged");

    const unchangedExact = SyncCore.isLibraryDeltaUnchanged(
      { items: [], collections: [] },
      18940,
      { ok: true, items: [], lastModifiedVersion: 18940 }
    );
    assert.equal(unchangedExact, true);

    const nullRes = await SyncCore.loadAllPaginated(
      async () => null,
      () => "http://127.0.0.1:23119/api/users/0/items"
    );
    assert.equal(nullRes.ok, false, "null HTTP response must return ok:false, never notModified:true");
  });

  it("B2-W2-FA-60: sentinel-core.js normalizeTitleKey preserves non-Latin/CJK titles", () => {
    const key = SentinelCore.normalizeTitleKey("デジタルアートにおける真正性の心理学的研究");
    assert.ok(key.length >= 10, `Expected non-empty Unicode title key, got ${JSON.stringify(key)}`);
  });

  it("00_ZoteroTortureTest D1: resolveZoteroRowIconSpec maps parent types, Level-1 primary sub-items, and Level-2 taxonomy annotations", () => {
    assert.equal(SyncCore.resolveZoteroRowIconSpec({ itemType: "journalArticle" }).glyph, "article");
    assert.equal(SyncCore.resolveZoteroRowIconSpec({ itemType: "book" }).glyph, "book");
    assert.equal(SyncCore.resolveZoteroRowIconSpec({ itemType: "bookSection" }).glyph, "book-section");
    assert.equal(SyncCore.resolveZoteroRowIconSpec({ itemType: "thesis" }).glyph, "thesis");
    assert.equal(SyncCore.resolveZoteroRowIconSpec({ itemType: "webpage" }).glyph, "webpage");

    const zNote = SyncCore.resolveZoteroRowIconSpec({ rowKind: "subitem", subType: "note" });
    assert.equal(zNote.glyph, "zotero-note");
    assert.equal(zNote.accent, "#eab308");

    const pdfSub = SyncCore.resolveZoteroRowIconSpec({
      rowKind: "subitem",
      subType: "attachment",
      badge: { kind: "pdf", isVisualBook: false },
    });
    assert.equal(pdfSub.glyph, "pdf");
    assert.equal(pdfSub.accent, "#dc2626");

    const webLinkSub = SyncCore.resolveZoteroRowIconSpec({
      rowKind: "subitem",
      subType: "attachment",
      badge: { kind: "url", isExternalUrl: true, isVisualBook: true },
    });
    assert.equal(webLinkSub.glyph, "web-link");
    assert.equal(webLinkSub.isVisualBook, true);

    const mdSub = SyncCore.resolveZoteroRowIconSpec({
      rowKind: "subitem",
      subType: "vault",
      isLiteratureNote: true,
      badge: { kind: "md" },
    });
    assert.equal(mdSub.glyph, "vault-md");

    const hlAnn = SyncCore.resolveZoteroRowIconSpec({
      rowKind: "annotation",
      annotationType: "highlight",
      color: "#2EA8E5",
      slotName: "Blue",
    });
    assert.equal(hlAnn.glyph, "ann-highlight");
    assert.equal(hlAnn.color, "#2EA8E5");
    assert.equal(hlAnn.isNearWhite, false);

    const whiteAnn = SyncCore.resolveZoteroRowIconSpec({
      rowKind: "annotation",
      annotationType: "note",
      color: "#FFFFFF",
    });
    assert.equal(whiteAnn.glyph, "ann-note");
    assert.equal(whiteAnn.isNearWhite, true);
    assert.notEqual(SyncCore.resolveTwirlDisplayColor("#FFFFFF", true), "#FFFFFF");
    assert.notEqual(SyncCore.resolveTwirlDisplayColor("#FFD400", true), "#FFD400");
  });

  it("00_ZoteroTortureTest D1: buildVisibleDeskSubrows supports independent Main Twirl vs Colored Annotation Twirl", () => {
    const children = [
      { id: "users/0:P1:att:PDF1", subType: "attachment", attachmentKey: "PDF1", badge: { kind: "pdf" }, label: "Paper.pdf" },
      { id: "users/0:P1:vault:md", subType: "vault", isLiteratureNote: true, badge: { kind: "md" }, label: "Paper.md" },
      { id: "users/0:P1:note:N1", subType: "note", badge: { kind: "note" }, label: "Researcher Note" },
    ];
    const annotations = [
      { id: "a2", annotationKey: "ANN2", attachmentKey: "PDF1", pageLabel: "11", color: "#2EA8E5", slotName: "Blue", text: "Later quote" },
      { id: "a1", annotationKey: "ANN1", attachmentKey: "PDF1", pageLabel: "2", color: "#2EA8E5", slotName: "Blue", text: "Earlier quote" },
      { id: "a3", annotationKey: "ANN3", attachmentKey: "PDF1", pageLabel: "4", color: "#5FB236", slotName: "Green", text: "Findings quote" },
    ];
    const org = SyncCore.organizeItemAnnotationsForDesk(children, annotations);
    assert.equal(org.totalCount, 3);
    assert.equal(org.dominantColor, "#2EA8E5");
    assert.deepEqual(org.sortedAnnotations.map((a) => a.annotationKey), ["ANN1", "ANN3", "ANN2"]);

    // Main ON, Annotations OFF -> only Level-1 primary sub-items
    const mainOnly = SyncCore.buildVisibleDeskSubrows({ children, organized: org, mainExpanded: true, annExpanded: false });
    assert.equal(mainOnly.length, 3);
    assert.ok(mainOnly.every((r) => r.kind === "child" && r.level === 1));

    // Main OFF, Annotations ON -> independent Level-2 annotations twirled out while primary sub-items stay closed
    const annOnly = SyncCore.buildVisibleDeskSubrows({ children, organized: org, mainExpanded: false, annExpanded: true });
    assert.equal(annOnly.length, 3);
    assert.ok(annOnly.every((r) => r.kind === "annotation" && r.level === 2));

    // Main ON, Annotations ON -> annotations subordinated directly beneath PDF1 before Paper.md & Researcher Note
    const bothOpen = SyncCore.buildVisibleDeskSubrows({ children, organized: org, mainExpanded: true, annExpanded: true });
    assert.deepEqual(
      bothOpen.map((r) => (r.kind === "child" ? r.child.label : r.ann.annotationKey)),
      ["Paper.pdf", "ANN1", "ANN3", "ANN2", "Paper.md", "Researcher Note"]
    );

    // Per-PDF mini-twirl collapse leaves PDF1 collapsed while Main + Ann stay armed
    const collapsedSet = new Set(["users/0:P1:att:PDF1"]);
    const perPdfCollapsed = SyncCore.buildVisibleDeskSubrows({
      children,
      organized: org,
      mainExpanded: true,
      annExpanded: true,
      collapsedAttachmentIds: collapsedSet,
    });
    assert.equal(perPdfCollapsed.length, 3);

    // Progressive maxAnnotations cap emits annotation-more pager row for large textbooks
    const capped = SyncCore.buildVisibleDeskSubrows({
      children,
      organized: org,
      mainExpanded: false,
      annExpanded: true,
      maxAnnotations: 2,
    });
    assert.equal(capped.length, 3);
    assert.equal(capped[2].kind, "annotation-more");
    assert.equal(capped[2].shownCount, 2);
    assert.equal(capped[2].remainingCount, 1);

    // Linked obsidian:// Zotero attachment renders web-link glyph whereas local vault board renders visual-board
    assert.equal(
      SyncCore.resolveZoteroRowIconSpec({
        rowKind: "subitem",
        subType: "attachment",
        openUrl: "obsidian://open?vault=ResearchVault&file=Board",
        badge: { kind: "excal", isVisualBook: true },
      }).glyph,
      "web-link"
    );
    assert.equal(
      SyncCore.resolveZoteroRowIconSpec({
        rowKind: "subitem",
        subType: "vault",
        badge: { kind: "excal", isVisualBook: true },
      }).glyph,
      "visual-board"
    );

    // Solo-sidedock 40px tab-header reclamation covers all 4 Zotero Desk sidebar instruments without !important
    const cssText = fs.readFileSync(path.join(__dirname, "..", "styles.css"), "utf8");
    for (const viewType of [
      "taxonomy-zotero-sync-sentinel",
      "taxonomy-zotero-sync-inspector",
      "taxonomy-zotero-sync-collections",
      "taxonomy-zotero-sync-pdf-annotations",
    ]) {
      assert.ok(
        cssText.includes(`[data-type="${viewType}"]`),
        `styles.css must include solo-sidedock :only-child selector for ${viewType}`
      );
    }
    assert.equal(cssText.includes("!important"), false, "styles.css must contain zero !important rules");
  });

  it("Battery 03 Step 10: subordinate Zotero Item Notes, Child Note Templates, Tab Tray pills, and matrix cache invalidation", () => {
    const TemplateCore = require("../src/core/template-core.js");
    // 1. Offline-first subordinate child notes synthesize cleanly under parent & merge into All Notes index
    const ovMap = {
      "users/0:note:LOCALN123": {
        key: "LOCALN123",
        parentKey: "G6U3FZ5M",
        parentTitle: "Bourgeon-Renault et al. (2024)",
        libraryScope: "users/0",
        libraryName: "My Library",
        html: "<h1>Reading Memo — Bourgeon-Renault et al. (2024)</h1><p>Key cognition scale claim.</p>",
        tags: ["memo"],
        dateAdded: "2026-12-25T21:40:00Z",
        dateModified: "2026-12-25T21:41:00Z",
        _pendingSync: true,
        _createNew: true,
      },
    };
    const pendingChildren = SyncCore.collectPendingLocalChildNotes(ovMap, "users/0", "G6U3FZ5M");
    assert.equal(pendingChildren.length, 1);
    assert.equal(pendingChildren[0].key, "LOCALN123");
    assert.equal(pendingChildren[0].parentItem, "G6U3FZ5M");
    assert.equal(SyncCore.collectPendingLocalChildNotes(ovMap, "groups/99", "G6U3FZ5M").length, 0);

    const mergedNotes = SyncCore.mergeNoteOverridesIntoIndex([], ovMap);
    assert.equal(mergedNotes.length, 1);
    assert.equal(mergedNotes[0].parentItemId, "users/0:G6U3FZ5M");
    assert.ok(mergedNotes[0].title.includes("Reading Memo"));
    assert.equal(mergedNotes[0]._createNew, true);

    // 2. Child Note Template Engine presets + XSS HTML escaping
    assert.ok(Array.isArray(TemplateCore.CHILD_NOTE_PRESETS) && TemplateCore.CHILD_NOTE_PRESETS.length >= 5);
    const sample = TemplateCore.createSyntheticPreviewSample();
    assert.equal(TemplateCore.renderChildNoteHtmlFromTemplate("blank", sample.item, sample.annotations), "<p></p>");

    const memoHtml = TemplateCore.renderChildNoteHtmlFromTemplate(
      "reading_memo",
      Object.assign({}, sample.item, { title: 'Test <img src=x onerror=alert(1)> Title' }),
      sample.annotations,
      { library: "users/0", attachmentKey: sample.attachmentKey }
    );
    assert.ok(memoHtml.includes("<h1>Reading Memo"));
    assert.equal(memoHtml.includes("<img"), false, "Child note template must escape raw HTML in titles");
    assert.ok(memoHtml.includes("&lt;img"));

    const digestHtml = TemplateCore.renderChildNoteHtmlFromTemplate(
      "annotations_digest",
      sample.item,
      sample.annotations,
      { library: "users/0", attachmentKey: sample.attachmentKey }
    );
    assert.ok(digestHtml.includes("zotero://open-pdf/library/items/ATT9001"));
    assert.ok(digestHtml.includes("background-color:"));

    const studioHtml = TemplateCore.renderChildNoteHtmlFromTemplate(
      "active_studio_template",
      sample.item,
      sample.annotations,
      { library: "users/0", attachmentKey: sample.attachmentKey }
    );
    assert.ok(studioHtml.includes("<h1>Sato &amp; Okonkwo (2024)"));

    // 3. Source invariants: Tab Tray pills, createChildNoteForItem, syncItem cache invalidation, zero !important
    const mainSrc = fs.readFileSync(path.join(__dirname, "..", "src", "main.js"), "utf8");
    assert.ok(mainSrc.includes("async createChildNoteForItem("), "createChildNoteForItem must exist");
    assert.ok(mainSrc.includes("tzs-suite-icon-btn tzs-tab-util-btn tzs-tray-action-pill is-litnote"), "Tab Tray Lit Note icon pill must exist");
    assert.ok(mainSrc.includes("tzs-suite-icon-btn tzs-tab-util-btn tzs-tray-action-pill is-childnote"), "Tab Tray + Item Note icon pill must exist");
    assert.ok(mainSrc.includes("tzs-suite-icon-btn tzs-tab-util-btn tzs-tray-action-pill is-templates"), "Tab Tray Templates icon pill must exist");
    assert.ok(
      /await this\.loadIndexCache\(\);\s*if \(migratedDefaults\) this\.saveSettings\(\)\.catch\(\(\) => \{\}\);\s*this\.refreshWorkspaceViews\(\);/.test(mainSrc),
      "onload() must immediately call this.refreshWorkspaceViews() after loadIndexCache() so restored leaves never stay blank on 0-delta cold boots"
    );
    assert.equal(
      mainSrc.includes("if (fullResync) {\n      this.settings.libraryCursors = {};\n    }"),
      false,
      "_runSyncNow must not wipe libraryCursors upfront before itemsRes.ok succeeds"
    );
    const cssText = fs.readFileSync(path.join(__dirname, "..", "styles.css"), "utf8");
    assert.equal(cssText.includes("!important"), false, "styles.css must contain zero !important rules");
  });

  it("Step 1 Standalone Library Sentinel Workspace App: 76x46 Bento, 3-Tab Console, Desk 5-Tab Trim, Inspector Discovery & Zero Living Frontier UI Strings", async () => {
    const BentoSvg = require("../src/ui/bento-svg.js");
    const Module = require("node:module");

    // 1. Bento SVGs: 76x46 Sentinel logo + dedicated chaser & openalex 144x56 banners with zero Living Frontier aria-label
    for (const theme of ["dark", "light"]) {
      const logo = BentoSvg.renderSentinelLogoBentoSVG(theme);
      assert.match(logo, /viewBox="0 0 76 46" width="76" height="46"/);
      const oaBanner = BentoSvg.renderTabBannerSVG("openalex", theme);
      assert.match(oaBanner, /aria-label="OpenAlex discovery and citation snowballing banner"/);
      assert.equal(/living frontier/i.test(oaBanner), false);
      const chaserBanner = BentoSvg.renderTabBannerSVG("chaser", theme);
      assert.match(chaserBanner, /aria-label="Citation and bibliography chaser banner"/);
    }

    // 2. Source & CSS invariants across zotero-sync
    const mainSrc = fs.readFileSync(path.join(__dirname, "..", "src", "main.js"), "utf8");
    const pdfSrc = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "pdf-reader-view.js"), "utf8");
    const bentoSrc = fs.readFileSync(path.join(__dirname, "..", "src", "ui", "bento-svg.js"), "utf8");
    const cssText = fs.readFileSync(path.join(__dirname, "..", "styles.css"), "utf8");

    assert.ok(mainSrc.includes('const SENTINEL_WORKSPACE_VIEW_TYPE = "taxonomy-library-sentinel-workspace";'));
    assert.ok(mainSrc.includes("class LibrarySentinelWorkspaceView extends ItemView"));
    assert.ok(mainSrc.includes('id: "open-library-sentinel"'));
    assert.ok(mainSrc.includes('makeZoteroSection("discovery", "Literature Discovery", "OpenAlex · Chaser"'));
    assert.ok(mainSrc.includes('text: "↗ Library Hygiene"'));
    assert.ok(mainSrc.includes('text: "🧭 Literature Discovery"'));
    assert.ok(mainSrc.includes("Harvest & chase this paper's bibliography in Library Sentinel (Citation & Bibliography Chaser)"));
    assert.equal(mainSrc.includes("↗ Hygiene Workspace"), false, "Zero duplicate Hygiene Workspace buttons in LibrarySentinelSidebarView");
    assert.ok(pdfSrc.includes('text: "🧭 Discover"'));
    assert.equal(/living\s+frontier|fetch\s+frontier/i.test(mainSrc), false, "Zero Living/Fetch Frontier UI strings in src/main.js");
    assert.equal(/living\s+frontier|fetch\s+frontier|🧭\s*Frontier/i.test(pdfSrc), false, "Zero Living/Fetch/Compass Frontier strings in pdf-reader-view.js");
    assert.equal(/living\s+frontier/i.test(bentoSrc), false, "Zero Living Frontier strings in bento-svg.js");
    assert.equal(cssText.includes("!important"), false);
    assert.equal(cssText.includes(":has("), false);
    assert.ok(cssText.includes('[data-type="taxonomy-library-sentinel-workspace"]'));

    // 3. Runtime delegation: openCommandCenter("hygiene"|"frontier"|"chaser") routes to SENTINEL_WORKSPACE_VIEW_TYPE & normalizes channels
    const origLoad = Module._load;
    Module._load = function (req) {
      if (req === "obsidian") {
        return {
          Plugin: class { constructor(app, manifest) { this.app = app; this.manifest = manifest; } },
          ItemView: class { constructor(leaf) { this.leaf = leaf; this.containerEl = { children: [null, null] }; } },
          Modal: class {},
          PluginSettingTab: class {},
          Setting: class {},
          Menu: class {},
          Notice: function () {},
          TFile: class {},
          Platform: { isDesktopApp: true, isMobileApp: false },
          normalizePath: (p) => String(p || ""),
          requestUrl: async () => ({ status: 200, text: "{}", json: {} }),
          setIcon: () => {},
        };
      }
      return origLoad.apply(this, arguments);
    };
    try {
      delete require.cache[require.resolve("../src/main.js")];
      const PluginClass = require("../src/main.js");
      const registeredViews = new Map();
      const openedStates = [];
      let activeSentinelLeaf = null;
      const fakeApp = {
        workspace: {
          getLeavesOfType: (vt) => (vt === "taxonomy-library-sentinel-workspace" && activeSentinelLeaf ? [activeSentinelLeaf] : []),
          getLeaf: () => {
            const leaf = {
              view: null,
              setViewState: async (st) => {
                openedStates.push(st);
                const factory = registeredViews.get(st.type);
                if (factory) {
                  leaf.view = factory(leaf);
                  leaf.view.render = () => {};
                }
                if (st.type === "taxonomy-library-sentinel-workspace") activeSentinelLeaf = leaf;
              },
            };
            return leaf;
          },
          revealLeaf: () => {},
        },
        plugins: { plugins: {} },
      };
      const plugin = new PluginClass(fakeApp, { id: "taxonomy-zotero-sync", version: "1.18.16" });
      plugin.registerView = (vt, factory) => registeredViews.set(vt, factory);
      plugin.settings = { literatureFolder: "_Literature_Notes" };

      // Register both workspace views
      registeredViews.set("taxonomy-library-sentinel-workspace", (l) => {
        const v = Object.create(PluginClass.prototype);
        void v;
        return null;
      });
      // Exercise ensureSentinelState + openCommandCenter delegation directly
      const hs = plugin.ensureSentinelState();
      assert.equal(hs.category, "apa");

      let sentinelCalls = [];
      plugin.openSentinelWorkspace = async (tabId, subCat) => {
        sentinelCalls.push([tabId, subCat]);
        return null;
      };
      await plugin.openCommandCenter("hygiene", "tags");
      await plugin.openCommandCenter("frontier", "chaser");
      await plugin.openCommandCenter("openalex");
      assert.deepEqual(sentinelCalls, [
        ["hygiene", "tags"],
        ["frontier", "chaser"],
        ["openalex", undefined],
      ]);

      // Rail vs center-workspace Apps dock routing for openSuiteCompanion("library-sentinel")
      let sidebarOpened = 0;
      plugin.openSentinelSidebar = async () => { sidebarOpened++; };
      sentinelCalls = [];
      plugin.openSuiteCompanion("library-sentinel", null, { closest: () => null }, null);
      assert.equal(sentinelCalls.length, 1, "Center workspace Apps dock opens Library Sentinel main-pane workspace");
      assert.equal(sidebarOpened, 0);

      plugin.openSuiteCompanion("library-sentinel", null, { closest: (sel) => (sel.includes(".tzs-sidenav-rail") ? {} : null) }, null);
      assert.equal(sidebarOpened, 1, "Inspector rail opens Right-Sidebar LibrarySentinelSidebarView card");
    } finally {
      Module._load = origLoad;
    }
  });
});
