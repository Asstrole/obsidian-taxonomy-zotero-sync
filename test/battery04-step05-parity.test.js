"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");

const syncCore = require("../src/core/zotero-sync-core.js");
const sentinelCore = require("../src/core/sentinel-core.js");
const templateCore = require("../src/core/template-core.js");

function loadPluginClassWithMockObsidian(noticesOut) {
  const origLoad = Module._load;
  class MockTFile {
    constructor(p) {
      this.path = p;
      this.name = path.basename(p);
      this.extension = path.extname(p).replace(/^\./, "");
      this.basename = this.name.replace(/\.[^.]+$/, "");
    }
  }
  const obsidianMock = {
    Plugin: class {
      constructor(app, manifest) {
        this.app = app;
        this.manifest = manifest;
      }
    },
    ItemView: class {},
    Modal: class {
      constructor(app) { this.app = app; this.contentEl = {}; }
      open() {}
      close() {}
    },
    PluginSettingTab: class {},
    Setting: class {},
    Menu: class {},
    Notice: function (msg) {
      noticesOut.push(typeof msg === "string" ? msg : String(msg));
    },
    TFile: MockTFile,
    TFolder: class {},
    normalizePath: (p) => String(p || "").replace(/\\/g, "/").replace(/\/+/g, "/"),
    requestUrl: async () => ({ status: 503, text: "", json: null, headers: {} }),
    setIcon: () => {},
    setTooltip: () => {},
    Platform: { isMobile: false, isDesktopApp: true },
  };
  Module._load = function (request, parent, isMain) {
    if (request === "obsidian") return obsidianMock;
    return origLoad.call(this, request, parent, isMain);
  };
  try {
    delete require.cache[require.resolve("../src/main.js")];
    return { PluginClass: require("../src/main.js"), MockTFile };
  } finally {
    Module._load = origLoad;
  }
}

describe("Battery 04 Step 05 — Zotero Desk Feature Parity & Zero-API-Key Local Write Bridge", () => {
  it("enforces onlyOpaque: true PDF filename lint parity with Zotero Library Sentinel (B4-S4-05)", () => {
    const rows = [
      {
        id: "users/0:CLEAN001",
        key: "CLEAN001",
        title: "A scale for measuring perceived artist authenticity",
        creators: "Bourgeon-Renault",
        year: "2024",
        hasPdf: true,
        attachments: [
          {
            key: "ATTCLEAN",
            parentKey: "CLEAN001",
            contentType: "application/pdf",
            filename: "Bourgeon-Renault et al. - 2024 - A scale for measuring perceived artist authenticity.pdf",
          },
        ],
      },
      {
        id: "users/0:OPAQ0002",
        key: "OPAQ0002",
        title: "Provenance and Digital Aura",
        creators: "Keller",
        year: "2026",
        hasPdf: true,
        attachments: [
          {
            key: "ATTOPAQ2",
            parentKey: "OPAQ0002",
            contentType: "application/pdf",
            filename: "2303.08774v2.pdf",
          },
        ],
      },
    ];
    const summary = syncCore.computeUnifiedHygieneSummary(rows, sentinelCore);
    assert.equal(summary.counts.filenameIssueCount, 1, "Clean Zotero PDF filename must not trigger false positive");
    assert.equal(summary.filenameIssues[0].key, "ATTOPAQ2");
  });

  it("supports 3-tier searchScope (tcy, fields-tags, everything), AND/OR tagMatchMode, and retracted virtualScope (B4-S3-10/14/16)", () => {
    const rows = [
      {
        id: "users/0:R1",
        key: "R1",
        libraryScope: "users/0",
        title: "Constructivist Inquiry",
        creators: "Lincoln & Guba",
        year: "1985",
        tags: ["qualitative", "constructivism"],
        abstractNote: "UniqueAbstractTokenHermeneutics",
        extra: "",
      },
      {
        id: "users/0:R2",
        key: "R2",
        libraryScope: "users/0",
        title: "Retracted Trial Paper",
        creators: "Doe",
        year: "2021",
        tags: ["qualitative", "_retracted"],
        abstractNote: "",
        extra: "Status: Retracted",
      },
    ];

    assert.equal(syncCore.filterLibraryRows(rows, { query: "hermeneutics", searchScope: "tcy" }).length, 0);
    assert.equal(syncCore.filterLibraryRows(rows, { query: "hermeneutics", searchScope: "fields-tags" }).length, 0);
    assert.equal(syncCore.filterLibraryRows(rows, { query: "hermeneutics", searchScope: "everything" }).length, 1);
    assert.equal(
      syncCore.filterLibraryRows(rows, {
        query: "marginaliaquote",
        searchScope: "everything",
        extraSearchTextForRow: (r) => (r.key === "R1" ? "MarginaliaQuote p. 14" : ""),
      }).length,
      1
    );

    assert.equal(syncCore.filterLibraryRows(rows, { tags: ["qualitative", "constructivism"], tagMatchMode: "all" }).length, 1);
    assert.equal(syncCore.filterLibraryRows(rows, { tags: ["constructivism", "_retracted"], tagMatchMode: "any" }).length, 2);
    assert.equal(syncCore.filterLibraryRows(rows, { virtualScope: "retracted" }).length, 1);
  });

  it("formats single & batch bibliographies across APA 7, Chicago, MLA 9, IEEE, BibTeX, RIS, CSL-JSON, CSV, and Report (.md) (B4-S3-08)", () => {
    const items = [
      {
        key: "LOCH2015",
        citekey: "locher2015art",
        itemType: "journalArticle",
        title: "Art and authenticity: Behavioral and eye-movement findings",
        creators: "Locher & Krupinski",
        rawCreators: [
          { creatorType: "author", firstName: "Paul", lastName: "Locher" },
          { creatorType: "author", firstName: "Elizabeth A.", lastName: "Krupinski" },
        ],
        year: "2015",
        publicationTitle: "Psychology of Aesthetics",
        volume: "9",
        issue: "4",
        pages: "356-367",
        doi: "10.1037/aca0000026",
        tags: ["authenticity", "eye-tracking"],
        abstractNote: "Examines viewer perception of original vs surrogate artworks.",
      },
      {
        key: "BENJ1936",
        citekey: "benjamin1936work",
        itemType: "bookSection",
        title: 'The work of art in the age of "mechanical" reproduction',
        creators: "Benjamin",
        rawCreators: [{ creatorType: "author", firstName: "Walter", lastName: "Benjamin" }],
        year: "1936",
        publisher: "Schocken",
        place: "New York",
      },
    ];

    assert.equal(syncCore.formatInTextCitation(items[0], "apa7"), "(Locher & Krupinski, 2015)");
    assert.equal(syncCore.formatInTextCitation(items[0], "pandoc"), "[@locher2015art]");
    assert.match(syncCore.formatBibliographyBatch(items, "apa7"), /Locher, P\., & Krupinski, E\. A\. \(2015\)\./);
    assert.match(syncCore.formatBibliographyBatch(items, "chicago"), /"Art and authenticity/);
    assert.match(syncCore.formatBibliographyBatch(items, "mla9"), /vol\. 9, no\. 4/);
    assert.match(syncCore.formatBibliographyBatch(items, "ieee"), /\[1\] W\. Benjamin/);
    assert.match(syncCore.formatBibliographyBatch(items, "bibtex"), /@article\{locher2015art,/);
    assert.match(syncCore.formatBibliographyBatch(items, "ris"), /TY  - JOUR[\s\S]*ER  - /);
    const csl = JSON.parse(syncCore.formatBibliographyBatch(items, "csl-json"));
    assert.equal(csl.length, 2);
    assert.equal(csl[0].id, "benjamin1936work");
    const csv = syncCore.formatBibliographyBatch(items, "csv");
    assert.ok(csv.includes('""mechanical""'), "CSV must RFC-4180 escape embedded double quotes");
    assert.match(syncCore.formatBibliographyBatch(items, "markdown-report"), /# Zotero Item Report \(2 Items\)/);
  });

  it("renders italicized journal titles as <em> HTML in child note templates without raw asterisks (B4-S3-13)", () => {
    for (const preset of ["reading_memo", "active_studio_template"]) {
      const html = templateCore.renderChildNoteHtmlFromTemplate(
        preset,
        {
          key: "ITEM0001",
          itemType: "journalArticle",
          title: "NFT Provenance",
          creators: [{ creatorType: "author", firstName: "Jane", lastName: "Frye" }],
          date: "2020",
          publicationTitle: "Cardozo Arts & Entertainment",
          volume: "37",
          issue: "3",
        },
        [],
        { library: "users/0", attachmentKey: "" },
        syncCore.DEFAULT_SLOTS,
        {}
      );
      assert.ok(html.includes("<em>Cardozo Arts &amp; Entertainment</em>"), `Journal title must render inside <em> tags for ${preset}`);
      assert.equal(html.includes("*Cardozo"), false, `Raw Markdown *asterisks* must never leak into Zotero HTML notes for ${preset}`);
    }
  });

  it("routes all Zotero Desk mutations through Local Write Bridge (/aporia-atelier/sync-write) with ZERO Web API key (B4-S3-01/02)", async () => {
    const notices = [];
    const { PluginClass } = loadPluginClassWithMockObsidian(notices);
    const mockApp = {
      vault: {
        getMarkdownFiles: () => [],
        getFiles: () => [],
        getAbstractFileByPath: () => null,
        adapter: { exists: async () => false },
      },
      workspace: { getLeavesOfType: () => [] },
      plugins: { plugins: {} },
    };
    const plugin = new PluginClass(mockApp, { id: "taxonomy-zotero-sync", version: "1.32.0" });
    plugin.settings = {
      useLocalApi: true,
      localPort: 23129,
      enableWriteBackRequests: true,
      useWebApiFallback: false,
      webUserId: "",
      literatureFolder: "_Literature_Notes",
      libraryCursors: {},
    };
    plugin.getApiKey = () => ""; // Strictly ZERO Web API key!
    plugin.zoteroLocalOnline = true;
    plugin.zoteroWriteBridgeOnline = true;
    plugin.browserState = {
      libraryFilter: "users/0",
      activeCollectionKey: null,
      activeVirtualScope: null,
      expandedCollections: new Set(),
      expandedItemIds: new Set(),
      activeTags: new Set(),
    };
    plugin.localAnnotations = { byAttachment: {}, overrides: {}, noteOverrides: {}, itemOverrides: {} };
    plugin.searchIndex = [];
    plugin.snapshot = {
      libraries: [
        {
          type: "user",
          id: "0",
          apiPath: "users/0",
          uriScope: "library",
          name: "My Library",
          editable: true,
          collections: [],
          trashItems: [],
          items: [
            { key: "PAPER001", version: 1, data: { key: "PAPER001", version: 1, itemType: "journalArticle", title: "Paper 1", collections: [], tags: [{ tag: "OldTag" }], relations: {} } },
            { key: "PAPER002", version: 1, data: { key: "PAPER002", version: 1, itemType: "journalArticle", title: "Paper 2", collections: [], tags: [], relations: {} } },
            { key: "ATTPDF01", version: 1, data: { key: "ATTPDF01", version: 1, itemType: "attachment", parentItem: "PAPER001", contentType: "application/pdf", filename: "paper1.pdf" } },
          ],
        },
      ],
    };
    plugin.saveIndexCache = async () => {};
    plugin.saveLocalAnnotations = async () => {};
    plugin.saveSettings = async () => {};
    plugin.refreshWorkspaceViews = () => {};
    plugin.refreshPdfReaderViews = () => {};
    plugin.refreshSyncViews = () => {};
    plugin.syncNow = async () => ({ ok: true });

    const bridgeCalls = [];
    let seq = 1;
    plugin.callLocalWriteBridge = async (payload) => {
      bridgeCalls.push(payload);
      const k = "NEWK" + String(seq++).padStart(4, "0");
      return { ok: true, bridgeAlive: true, key: payload.itemKey || payload.collectionKey || k, version: 10 + seq };
    };

    // 1. Collection CRUD without Web API key
    assert.equal(await plugin.createZoteroCollection("users/0", "Test Collection", null), true);
    const createdColKey = plugin.snapshot.libraries[0].collections[0].key;
    assert.equal(await plugin.renameZoteroCollection("users/0", createdColKey, "Renamed Collection"), true);

    // 2. Collection filing & bidirectional native relationsAddKeys without Web API key
    const memRes = await plugin.toggleItemCollectionMembership("users/0", "PAPER001", { key: createdColKey, name: "Renamed Collection" }, "add");
    assert.equal(memRes.ok, true);
    assert.equal(memRes.mode, "zotero");

    const rows = plugin.getSyncMatrixRows();
    const r1 = rows.find((r) => r.key === "PAPER001");
    const r2 = rows.find((r) => r.key === "PAPER002");
    assert.equal(await plugin.toggleRelatedItems(r1, [r2], "add"), true);
    assert.ok(bridgeCalls.some((c) => c.action === "patch-item" && Array.isArray(c.patch.relationsAddKeys) && c.patch.relationsAddKeys[0] === "PAPER002"));

    // 3. Push local PDF annotations & delete session-promoted annotation via delete-annotation
    const sk = plugin.getAttachmentScopeKey("users/0", "ATTPDF01", "");
    plugin.localAnnotations.byAttachment[sk] = [
      { key: "LOCANN1", _localOnly: true, _pendingSync: true, annotationType: "highlight", annotationColor: "#5fb236", annotationText: "Quote", annotationPageLabel: "3", annotationPosition: { pageIndex: 2, rects: [] } },
    ];
    const pushedCount = await plugin.pushLocalAnnotationsForAttachment("users/0", "ATTPDF01");
    assert.equal(pushedCount, 1);
    const promotedZotKey = plugin.localAnnotations.byAttachment[sk][0].zoteroKey;
    assert.ok(promotedZotKey);
    await plugin.deleteReaderAnnotation(sk, "LOCANN1", { libraryScope: "users/0", attachmentKey: "ATTPDF01", parentKey: "PAPER001" });
    assert.ok(bridgeCalls.some((c) => c.action === "delete-annotation" && c.itemKey === promotedZotKey));

    // 4. Standalone Note + Metadata Edit + Tag Rename + Trash & Restore
    const sn = await plugin.createStandaloneNote("users/0", { initialHtml: "<h1>Memo</h1>" });
    assert.ok(sn && sn.key);
    assert.ok(bridgeCalls.some((c) => c.action === "upsert-note" && c.standalone === true));

    assert.equal(await plugin.patchItemMetadata(r1, { title: "APA 7 sentence case title" }), true);
    assert.equal(await plugin.renameZoteroTag("users/0", "OldTag", "new-tag"), true);
    assert.equal(await plugin.trashZoteroItems([r2]), true);
    const trashedRow = plugin.snapshot.libraries[0].trashItems[0];
    assert.equal(await plugin.restoreZoteroItems([trashedRow]), true);
    assert.equal(await plugin.deleteZoteroCollection("users/0", createdColKey, { deleteItems: false }), true);

    assert.equal(
      notices.some((n) => /Web API key and User ID/i.test(n)),
      false,
      "Zero-API-key Local Write Bridge mutations must never emit Web-API-key roadblock Notices"
    );
  });
});
