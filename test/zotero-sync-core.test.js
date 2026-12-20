"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const core = require("../src/core/zotero-sync-core.js");

describe("Taxonomy Zotero Sync — Pure-JS Core Engine", () => {
  it("exports globalThis.TaxonomyZoteroSyncCore and avoids bare loopback IP", () => {
    assert.equal(globalThis.TaxonomyZoteroSyncCore, core);
    assert.equal(core.ZOTERO_LOCAL_BASE, "http://localhost:23119/api");
    assert.equal(core.sanitizeLocalHost("example.com"), "localhost");
    assert.equal(core.sanitizeLocalHost("localhost"), "localhost");
  });

  it("builds Local API URLs for Personal and Group Libraries with required headers", () => {
    const personal = core.buildLocalApiUrl("users/0", "items", { format: "json", since: 42, limit: 100 });
    assert.equal(personal, "http://localhost:23119/api/users/0/items?format=json&since=42&limit=100");

    const groupsRoot = core.buildLocalApiUrl("root", "groups", { format: "json" });
    assert.equal(groupsRoot, "http://localhost:23119/api/groups?format=json");

    const groupItems = core.buildLocalApiUrl({ type: "group", id: "412", name: "Lab Group" }, "items", { start: 100, limit: 100 });
    assert.equal(groupItems, "http://localhost:23119/api/groups/412/items?start=100&limit=100");

    const headers = core.getLocalHeaders();
    assert.equal(headers["Zotero-Allowed-Request"], "1");
    assert.equal(headers["Zotero-API-Version"], "3");

    const webUrl = core.buildWebApiUrl("users/98765", "items", { limit: 50 });
    assert.equal(webUrl, "https://api.zotero.org/users/98765/items?limit=50");
    assert.equal(core.getWebHeaders("SECRET123")["Zotero-API-Key"], "SECRET123");
  });

  it("builds and parses Zotero deep-links for Personal and Group Libraries", () => {
    const uri = core.buildZoteroUri("open-pdf", "groups/412", "abcd1234", { page: "14", annotation: "wxyz5678" });
    assert.equal(uri, "zotero://open-pdf/groups/412/items/ABCD1234?page=14&annotation=WXYZ5678");
    const parsed = core.parseZoteroUri(uri);
    assert.equal(parsed.action, "open-pdf");
    assert.equal(parsed.groupId, "412");
    assert.equal(parsed.libraryScope, "groups/412");
    assert.equal(parsed.itemKey, "ABCD1234");
    assert.equal(parsed.page, "14");
    assert.equal(parsed.annotation, "WXYZ5678");
  });

  it("paginates completely and advances per-library since delta cursors safely", async () => {
    const total = 250;
    const requestedUrls = [];
    const res = await core.loadAllPaginated(
      async (url) => {
        requestedUrls.push(url);
        const startM = /start=(\d+)/.exec(url);
        const start = startM ? Number(startM[1]) : 0;
        const size = Math.min(100, Math.max(0, total - start));
        const batch = Array.from({ length: size }, (_, idx) => ({
          key: "IT" + String(start + idx).padStart(4, "0"),
          version: 10 + start + idx,
        }));
        return {
          status: 200,
          headers: { "Total-Results": String(total), "Last-Modified-Version": "300" },
          json: batch,
        };
      },
      (start, limit) => core.buildLocalApiUrl("users/0", "items", { start, limit }),
      { limit: 100 }
    );

    assert.equal(res.ok, true);
    assert.equal(res.pages, 3);
    assert.equal(res.items.length, 250);
    assert.equal(res.lastModifiedVersion, 300);
    assert.equal(requestedUrls.length, 3);

    assert.equal(core.computeNextDeltaCursor(120, 300, res.items), 300);
    assert.equal(core.computeNextDeltaCursor(350, 300, []), 350);
  });

  it("resolves citationKey natively from Zotero 8, Extra field, or synthetic fallback", () => {
    assert.equal(core.resolveCitationKey({ citationKey: "okafor2024coding", title: "X" }), "okafor2024coding");
    assert.equal(
      core.resolveCitationKey({ extra: "DOI: 10.1000/xyz\nCitation Key: patel2025audit\n", creators: [{ lastName: "Patel" }], date: "2025" }),
      "patel2025audit"
    );
    assert.equal(
      core.resolveCitationKey({ creators: [{ lastName: "Smith", firstName: "Jordan" }], date: "2023-06-11" }),
      "smith2023"
    );
    assert.equal(
      core.formatDisplayLabel({ creators: [{ lastName: "Okafor" }, { lastName: "Chen" }], date: "2024", title: "Reflexive Coding Workflows" }),
      "Okafor & Chen (2024) — Reflexive Coding Workflows"
    );
  });

  it("snaps arbitrary E-Ink and Zotero colors to the 9-slot palette with zero flower glyphs", () => {
    const exact = core.snapColorToSlot("#FFD400");
    assert.equal(exact.slot.id, "yellow");
    assert.equal(exact.exact, true);

    const zoteroViolet = core.snapColorToSlot("#a28ae5");
    assert.equal(zoteroViolet.slot.id, "violet");

    // PDF.js unit RGB array for green-ish highlight
    const unitGreen = core.snapColorToSlot([0.36, 0.72, 0.22]);
    assert.equal(unitGreen.slot.id, "green");

    // Warm reddish-coral from tablet PDF app
    const coral = core.snapColorToSlot("#F87171");
    assert.equal(coral.slot.id, "red");

    const whiteDot = core.formatSlotDotHtml("#FFFFFF");
    assert.ok(whiteDot.includes("is-white-dot"));
    assert.ok(whiteDot.includes("●"));
    assert.ok(!whiteDot.includes("\uD83C\uDF38"));
  });

  it("merges literature notes surgically without overwriting user prose, AI summaries, or ^block-ids", () => {
    const item = {
      key: "ITEM1234",
      itemType: "journalArticle",
      title: "Archival Metadata Models",
      citationKey: "smith2023archival",
      creators: [{ lastName: "Smith", firstName: "Jordan" }],
      date: "2023",
      publicationTitle: "Journal of Information",
    };

    const existing = [
      "---",
      'title: "Old Title"',
      "custom_user_field: keep-me",
      "tct_audit: pass",
      "---",
      "",
      "<!-- TNT_META_START -->",
      "old meta",
      "<!-- TNT_META_END -->",
      "",
      "## My Personal Synthesis",
      "Do NOT touch this paragraph or [[Atomic Link]].",
      'Manual <u style="color:#5FB236">underline note</u> stays intact.',
      "",
      "<!-- TNT_AI_SUMMARY_START -->",
      "Existing Triage summary preserved.",
      "<!-- TNT_AI_SUMMARY_END -->",
      "",
      "> [!quote] Contradicts — Smith (2023) ↔ Patel (2025)",
      '> - "Existing Dialectical Pair stays untouched."',
      "",
      "<!-- TNT_SYNC_START -->",
      '- <span class="tzs-dot" style="color: #FFD400;">●</span> **Yellow** “Old quote” ([p. 4](zotero://open-pdf/library/items/ATT00001?page=4&annotation=ANN00001)) ^my-stable-anchor',
      "<!-- TNT_SYNC_END -->",
      "",
    ].join("\n");

    const updatedAnns = [
      {
        key: "ANN00001",
        parentItem: "ATT00001",
        annotationType: "highlight",
        annotationText: "Refined highlight text from Zotero",
        annotationComment: "Updated comment",
        annotationColor: "#5FB236",
        annotationPageLabel: "4",
      },
      {
        key: "ANN00002",
        parentItem: "ATT00001",
        annotationType: "note",
        annotationComment: "New sticky note",
        annotationColor: "#2EA8E5",
        annotationPageLabel: "9",
      },
    ];

    const merged = core.mergeLiteratureNote(existing, item, updatedAnns, {
      library: "users/0",
      attachmentKey: "ATT00001",
    }, core.DEFAULT_SLOTS, { syncedAtIso: "2026-12-20T12:00:00.000Z" });

    assert.ok(merged.includes("custom_user_field: keep-me"));
    assert.ok(merged.includes("tct_audit: pass"));
    assert.ok(merged.includes('title: "Archival Metadata Models"'));
    assert.ok(merged.includes("Do NOT touch this paragraph or [[Atomic Link]]."));
    assert.ok(merged.includes('Manual <u style="color:#5FB236">underline note</u> stays intact.'));
    assert.ok(merged.includes("Existing Triage summary preserved."));
    assert.ok(merged.includes("Existing Dialectical Pair stays untouched."));
    assert.ok(merged.includes("Refined highlight text from Zotero"));
    assert.ok(merged.includes("^my-stable-anchor"));
    assert.ok(merged.includes("New sticky note"));
    assert.ok(merged.includes("^ann-ann00002"));
    assert.ok(!merged.includes("old meta"));
    assert.ok(!merged.includes("Old quote"));
  });

  it("wraps legacy ZotFlow/ZotLit notes non-destructively and is idempotent", () => {
    const legacy = [
      "---",
      'citationKey: "chen2022"',
      "---",
      "",
      "My reflection before annotations.",
      "",
      "<!-- ZF_NOTE_BEG_NOTE1234 -->",
      "> [!zotflow-highlight] p. 12",
      '> <span class="highlight" data-annotation="%7B%22annotationKey%22%3A%22AAAA1111%22%7D">Legacy quote</span> ^kept-anchor',
      "<!-- ZF_NOTE_END_NOTE1234 -->",
      "",
      "My reflection after annotations.",
    ].join("\n");

    const pass1 = core.migrateLegacyNoteNonDestructive(legacy);
    assert.equal(pass1.modified, true);
    assert.ok(pass1.markdown.includes(core.SYNC_START));
    assert.ok(pass1.markdown.includes(core.SYNC_END));
    assert.ok(pass1.markdown.includes("My reflection before annotations."));
    assert.ok(pass1.markdown.includes("My reflection after annotations."));
    assert.ok(pass1.markdown.includes("^kept-anchor"));

    const pass2 = core.migrateLegacyNoteNonDestructive(pass1.markdown);
    assert.equal(pass2.modified, false);
    assert.equal(pass2.alreadyMigrated, true);

    const imported = core.importLegacyPluginSettings(
      {
        zoteroStoragePath: "/data/zotero/storage",
        sourceNoteFolder: "LitNotes",
        librariesConfig: { "1": { name: "Personal", libraryType: "user" }, "412": { name: "Team", libraryType: "group" } },
      },
      {},
      {}
    );
    assert.equal(imported.zoteroStoragePath, "/data/zotero/storage");
    assert.equal(imported.literatureFolder, "LitNotes");
    assert.equal(imported.libraries.length, 2);
    assert.equal(imported.libraries[1].type, "group");
  });

  it("formats Layer 4 Provenance-compatible multi-bullet Dialectical Pair callouts", () => {
    const md = core.formatDialecticalPairCallout({
      relation: "Methodological Critique",
      synthesisNote: "Sampling assumptions diverge sharply.",
      passageA: {
        authorYear: "Okafor (2024)",
        author: "Okafor",
        year: "2024",
        pageLabel: "11",
        quote: "Purposive sampling captured diverse practitioner perspectives.",
        slot: core.DEFAULT_SLOTS[5],
        hex: "#9956BE",
        zoteroUri: "zotero://open-pdf/library/items/ATTAAAAA?page=11",
      },
      passageB: {
        authorYear: "Patel (2025)",
        author: "Patel",
        year: "2025",
        pageLabel: "27",
        quote: "Self-selected panels can distort saturation judgments.",
        slot: core.DEFAULT_SLOTS[2],
        hex: "#FF6666",
        zoteroUri: "zotero://open-pdf/groups/412/items/ATTBBBBB?page=27",
      },
    });
    assert.ok(md.startsWith("> [!quote] Methodological Critique — Okafor (2024) ↔ Patel (2025)"));
    assert.ok(md.includes("> *Sampling assumptions diverge sharply.*"));
    const bullets = md.split("\n").filter((l) => l.startsWith("> - "));
    assert.equal(bullets.length, 2);
    assert.ok(bullets[0].includes('"Purposive sampling captured diverse practitioner perspectives."'));
    assert.ok(bullets[1].includes('"Self-selected panels can distort saturation judgments."'));
  });

  it("builds and searches 2,500+ indexed annotations in under 50ms", () => {
    const items = [
      { key: "PAR00001", itemType: "journalArticle", title: "Spatial Indexing Study", citationKey: "tanaka2022", creators: [{ lastName: "Tanaka" }], date: "2022", collections: ["COL1"], tags: [] },
      { key: "ATT00001", itemType: "attachment", parentItem: "PAR00001", contentType: "application/pdf", filename: "tanaka2022.pdf" },
    ];
    for (let i = 0; i < 2500; i++) {
      items.push({
        key: "ANN" + String(i).padStart(5, "0"),
        itemType: "annotation",
        parentItem: "ATT00001",
        annotationType: i % 5 === 0 ? "underline" : "highlight",
        annotationColor: i % 2 === 0 ? "#5FB236" : "#FFD400",
        annotationPageLabel: String((i % 80) + 1),
        annotationText: i === 1234 ? "Unique needle phrase about delta cursors" : "Sample observation passage number " + i,
        annotationComment: i % 10 === 0 ? "#ai-first-pass auto note" : "",
      });
    }
    const index = core.buildSearchIndex({
      libraries: [{ type: "user", id: "0", name: "My Library", items, collections: [{ key: "COL1", name: "Methods" }] }],
    }, core.DEFAULT_SLOTS);
    assert.equal(index.length, 2500);

    const t0 = performance.now();
    const hits = core.searchIndexRecords(index, "delta cursors", { slotId: "green", origin: "manual" });
    const dt = performance.now() - t0;
    assert.equal(hits.length, 1);
    assert.equal(hits[0].annotationKey, "ANN01234");
    assert.equal(hits[0].displayLabel, "Tanaka (2022) — Spatial Indexing Study");
    assert.ok(dt < 50, "Expected <50ms search, took " + dt.toFixed(2) + "ms");
  });

  it("extracts E-Ink PDF rect text, applies overrides, and builds write-back payloads", () => {
    const items = [
      { str: "Incremental", transform: [12, 0, 0, 12, 100, 500], width: 60, height: 12 },
      { str: "sync", transform: [12, 0, 0, 12, 165, 500], width: 28, height: 12 },
      { str: "outside", transform: [12, 0, 0, 12, 100, 200], width: 40, height: 12 },
    ];
    const extracted = core.extractTextUnderRect(items, [95, 495, 200, 520]);
    assert.equal(extracted, "Incremental sync");

    const rec = core.normalizePdfAnnotToRecord({ subtype: "Highlight", color: [0.95, 0.4, 0.4], rect: [95, 495, 200, 520], contents: "Important point" }, 3, "3", core.DEFAULT_SLOTS, items);
    assert.equal(rec.slotId, "red");
    assert.equal(rec.annotationText, "Incremental sync");

    const overridden = core.applyColorOverrides([rec], { [rec.sourceHex]: "violet" }, core.DEFAULT_SLOTS);
    assert.equal(overridden[0].slotId, "violet");

    const writePayload = core.buildZoteroAnnotationWritePayload(overridden[0], "ATT00009");
    assert.equal(writePayload.parentItem, "ATT00009");
    assert.equal(writePayload.annotationColor, "#9956BE");

    const rel = core.buildDcRelationPatchPayload({}, core.buildZoteroItemUri("groups/412", "abcd1234"));
    assert.equal(rel.relations["dc:relation"], "http://zotero.org/groups/412/items/ABCD1234");
    const tags = core.buildTagPatchPayload([{ tag: "alpha" }], ["beta"], ["alpha"]);
    assert.deepEqual(tags.tags, [{ tag: "beta" }]);
    const cols = core.buildCollectionPatchPayload(["COL1"], "COL2", null);
    assert.deepEqual(cols.collections, ["COL1", "COL2"]);
  });

  it("builds cycle-safe hierarchical collection tree paths", () => {
    const paths = core.buildCollectionPaths([
      { key: "C1", name: "Methods" },
      { key: "C2", name: "Qualitative", parentCollection: "C1" },
      { key: "C3", name: "Coding", parentCollection: "C2" },
    ]);
    assert.equal(paths.get("C3"), "Methods/Qualitative/Coding");
  });

  it("identifies Visual Book PDFs and prefers primary article PDF attachments", () => {
    assert.equal(core.isVisualBookAttachment({ filename: "Smith_2024_Visual Book.pdf" }), true);
    assert.equal(core.isVisualBookAttachment({ title: "Taxonomy Visual Summary", contentType: "application/pdf" }), true);
    assert.equal(core.isVisualBookAttachment({ filename: "board.pdf", tags: [{ tag: "#visual-book" }] }), true);
    assert.equal(core.isVisualBookAttachment({ filename: "Smith_2024_Article.pdf", tags: [{ tag: "core" }] }), false);

    const visualOnly = [{ key: "VIS1", contentType: "application/pdf", filename: "Visual Book.pdf" }];
    assert.equal(core.pickPrimaryPdfAttachment(visualOnly).key, "VIS1");

    const mixed = [
      { key: "HTML1", contentType: "text/html", filename: "snapshot.html" },
      { key: "VIS1", contentType: "application/pdf", filename: "Taxonomy Visual Board.pdf" },
      { key: "ART1", contentType: "application/pdf", filename: "smith2024.pdf" },
    ];
    assert.equal(core.pickPrimaryPdfAttachment(mixed).key, "ART1");
    assert.equal(core.pickPrimaryPdfAttachment([{ key: "HTML1", contentType: "text/html" }]), null);
  });

  it("disambiguates multi-PDF Dual-PDF labels with front-loaded prefix badges", () => {
    const parent = {
      key: "PAR1",
      title: "NotebookLM Slide Deck",
      creators: [{ lastName: "Studio" }],
      date: "2026",
    };
    const single = core.formatDualPdfLabel(parent, { key: "ATT1", filename: "deck-ch1.pdf" }, 1);
    assert.equal(single, "[Zotero] Studio (2026) — NotebookLM Slide Deck");

    const multiDistinct = core.formatDualPdfLabel(parent, { key: "ATT1", title: "Chapter 1 Deck.pdf" }, 3);
    assert.equal(multiDistinct, "[Zotero] [Chapter 1 Deck] Studio (2026) — NotebookLM Slide Deck");

    const multiLong = core.formatDualPdfLabel(parent, { key: "ATT2", title: "T08: Very Long Slide Deck Attachment Title For Testing Truncation.pdf" }, 3);
    assert.ok(multiLong.startsWith("[Zotero] [T08: Very Long Slide Deck Attachmen…] "));

    const multiSameTitle = core.formatDualPdfLabel(parent, { key: "att9", title: "NotebookLM Slide Deck" }, 2);
    assert.equal(multiSameTitle, "[Zotero] [ATT9] Studio (2026) — NotebookLM Slide Deck");

    const orphan = core.formatDualPdfLabel(null, { key: "ORP1", filename: "standalone.pdf" }, 1);
    assert.equal(orphan, "[Zotero] standalone.pdf");
  });

  it("maps item types, builds cycle-safe collection trees, filters, and sorts rows", () => {
    assert.equal(core.getItemTypeMeta("journalArticle").label, "Article");
    assert.equal(core.getItemTypeMeta("book").label, "Book");
    assert.equal(core.getItemTypeMeta("unknownType").label, "Item");

    const rows = [
      { id: "users/0:A", key: "A", itemType: "journalArticle", libraryScope: "users/0", libraryName: "My Library", title: "Beta Paper", displayLabel: "Beta", creators: "Smith", year: "2024", citekey: "smith2024", doi: "10.1/a", publicationTitle: "Journal Z", collectionKeys: ["C2"], collectionLabel: "Root/Child", tags: ["core"], hasPdf: true, annotationCount: 5, status: "synced", dateModified: "2026-01-02T00:00:00Z" },
      { id: "users/0:B", key: "B", itemType: "book", libraryScope: "users/0", libraryName: "My Library", title: "Alpha Book", displayLabel: "Alpha", creators: "Adams", year: "2019", citekey: "adams2019", doi: "", publicationTitle: "Alpha Press", collectionKeys: [], collectionLabel: "", tags: ["theory"], hasPdf: false, annotationCount: 1, status: "missing", dateModified: "2026-01-05T00:00:00Z" },
      { id: "users/0:C", key: "C", itemType: "report", libraryScope: "users/0", libraryName: "My Library", title: "Gamma Note", displayLabel: "Gamma", creators: "Chen", year: "2022", citekey: "chen2022", doi: "", publicationTitle: "Middle Review", collectionKeys: ["C1"], collectionLabel: "Root", tags: ["core", "methods"], hasPdf: true, annotationCount: 9, status: "pending", dateModified: "2026-01-03T00:00:00Z" },
    ];
    const cols = [
      { key: "C1", name: "Root" },
      { key: "C2", name: "Child", parentCollection: "C1" },
      { key: "CYC1", name: "LoopA", parentCollection: "CYC2" },
      { key: "CYC2", name: "LoopB", parentCollection: "CYC1" },
    ];
    const tree = core.buildCollectionTree(cols, rows, "users/0");
    const rootNode = tree.find((n) => n.key === "C1");
    assert.equal(rootNode.directCount, 1);
    assert.equal(rootNode.totalCount, 2);
    assert.equal(rootNode.children[0].fullPath, "Root/Child");

    const descKeys = core.collectDescendantCollectionKeys(tree, "C1");
    assert.equal(descKeys.has("C1"), true);
    assert.equal(descKeys.has("C2"), true);
    assert.equal(core.filterLibraryRows(rows, { collectionKey: "C1", collectionKeySet: descKeys }).length, 2);
    assert.equal(core.filterLibraryRows(rows, { virtualScope: "unfiled" }).length, 1);
    assert.equal(core.filterLibraryRows(rows, { virtualScope: "with-pdf" }).length, 2);
    assert.equal(core.filterLibraryRows(rows, { virtualScope: "synced" }).length, 1);
    assert.equal(core.filterLibraryRows(rows, { virtualScope: "pending" }).length, 1);
    assert.equal(core.filterLibraryRows(rows, { virtualScope: "unimported" }).length, 1);
    assert.equal(core.filterLibraryRows(rows, { tag: "CORE" }).length, 2);
    assert.equal(core.filterLibraryRows(rows, { query: "10.1/a" }).length, 1);

    assert.deepEqual(core.sortLibraryRows(rows, "year", "desc").map((r) => r.key), ["A", "C", "B"]);
    assert.deepEqual(core.sortLibraryRows(rows, "year", "asc").map((r) => r.key), ["B", "C", "A"]);
    assert.deepEqual(core.sortLibraryRows(rows, "annotationCount", "desc").map((r) => r.key), ["C", "A", "B"]);
    assert.deepEqual(core.sortLibraryRows(rows, "title", "asc").map((r) => r.key), ["B", "A", "C"]);
    assert.deepEqual(core.sortLibraryRows(rows, "status", "desc").map((r) => r.key), ["C", "B", "A"]);
    assert.deepEqual(core.sortLibraryRows(rows, "publicationTitle", "asc").map((r) => r.key), ["B", "A", "C"]);
    assert.deepEqual(core.sortLibraryRows(rows, "itemType", "asc").map((r) => r.key), ["B", "A", "C"]);
    const rows2 = [
      { id: "1", key: "X", title: "X", dateAdded: "2024-01-01T00:00:00Z", publisher: "MIT", extra: "z", doi: "10.2/b", attachmentCount: 1, noteCount: 4 },
      { id: "2", key: "Y", title: "Y", dateAdded: "2026-01-01T00:00:00Z", publisher: "APA", extra: "a", doi: "10.1/a", attachmentCount: 5, noteCount: 0 },
    ];
    assert.deepEqual(core.sortLibraryRows(rows2, "dateAdded", "desc").map((r) => r.key), ["Y", "X"]);
    assert.deepEqual(core.sortLibraryRows(rows2, "publisher", "asc").map((r) => r.key), ["Y", "X"]);
    assert.deepEqual(core.sortLibraryRows(rows2, "extra", "asc").map((r) => r.key), ["Y", "X"]);
    assert.deepEqual(core.sortLibraryRows(rows2, "doi", "asc").map((r) => r.key), ["Y", "X"]);
    assert.deepEqual(core.sortLibraryRows(rows2, "attachmentCount", "desc").map((r) => r.key), ["Y", "X"]);
    assert.deepEqual(core.sortLibraryRows(rows2, "noteCount", "desc").map((r) => r.key), ["X", "Y"]);
  });

  it("classifies attachment badges, cleans annotation HTML, and parses obsidian:// URLs", () => {
    assert.deepEqual(core.classifyAttachmentBadge({ contentType: "application/pdf", filename: "paper.pdf", title: "Full text PDF" }), { kind: "pdf", label: "PDF", cls: "is-type-pdf", isVisualBook: false, isExternalUrl: false, canLightbox: "pdf" });
    assert.deepEqual(core.classifyAttachmentBadge({ contentType: "application/pdf", filename: "Visual Book — Study.pdf", title: "Visual Book" }), { kind: "pdf", label: "PDF", cls: "is-type-pdf", isVisualBook: true, isExternalUrl: false, canLightbox: "pdf" });
    assert.equal(core.classifyAttachmentBadge({ linkMode: "linked_url", title: "ResearchGate Link", url: "https://example.org/paper.pdf" }).label, "URL");
    assert.equal(core.classifyAttachmentBadge({ contentType: "image/svg+xml", filename: "Visual Board — Study.svg" }).label, "SVG");
    assert.equal(core.classifyAttachmentBadge({ contentType: "image/svg+xml", filename: "Visual Board — Study.svg" }).canLightbox, "image");
    assert.equal(core.classifyAttachmentBadge({ contentType: "image/png", filename: "fig1.png" }).label, "PNG");
    assert.equal(core.classifyAttachmentBadge({ contentType: "audio/wav", filename: "podcast.wav" }).label, "WAV");
    assert.equal(core.classifyAttachmentBadge({ contentType: "audio/wav", filename: "podcast.wav" }).canLightbox, "audio");
    assert.equal(core.classifyAttachmentBadge({ contentType: "video/mp4", filename: "talk.mp4" }).canLightbox, "video");
    assert.equal(core.classifyAttachmentBadge({ contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", filename: "notes.docx" }).label, "DOCX");
    assert.equal(core.classifyAttachmentBadge({ contentType: "text/html", linkMode: "linked_url", title: "Visual Book (Excalidraw): Study", url: "obsidian://open?vault=PhD&file=test.excalidraw.md" }).label, "EXCAL");
    assert.equal(core.classifyAttachmentBadge({ contentType: "text/html", title: "Snapshot" }).label, "HTML");
    assert.equal(core.classifyAttachmentBadge({ contentType: "application/epub+zip", filename: "book.epub" }).label, "EPUB");

    const html = "<h2>Heading&nbsp;One</h2><p>First &amp; second <b>point</b>.</p><ul><li>Item &lt;A&gt;</li><li>Item &#39;B&#39;</li></ul>";
    assert.equal(core.stripNoteHtmlToText(html), "Heading One\nFirst & second point.\n• Item <A>\n• Item 'B'");
    assert.equal(core.extractNoteTitleSnippet(html, 28), "Heading One First & second…");

    assert.equal(core.cleanAnnotationText("An <b>indexical</b> &amp; <i>historical</i>&nbsp;cue"), "An indexical & historical cue");
    const idx = core.buildSearchIndex({
      libraries: [{
        type: "user", id: "0", name: "My Library", collections: [],
        items: [
          { key: "PAR1", itemType: "journalArticle", title: "Test", creators: [{ lastName: "Newman" }], date: "2019" },
          { key: "ATT1", itemType: "attachment", parentItem: "PAR1", contentType: "application/pdf" },
          { key: "ANN1", itemType: "annotation", parentItem: "ATT1", annotationText: "<b>Original</b> <i>Picasso</i>&nbsp;painting", annotationComment: "<i>Key</i> note" },
        ],
      }],
    }, core.DEFAULT_SLOTS);
    assert.equal(idx[0].text, "Original Picasso painting");
    assert.equal(idx[0].comment, "Key note");

    assert.deepEqual(
      core.parseObsidianOpenUrl("obsidian://open?vault=PhD&file=_Visual_Summaries_Artwork%2FVSA%20%E2%80%94%20Lehman.excalidraw.md"),
      { vault: "PhD", file: "_Visual_Summaries_Artwork/VSA — Lehman.excalidraw.md", basename: "VSA — Lehman.excalidraw.md" }
    );
    assert.equal(core.parseObsidianOpenUrl("https://example.org/file.pdf"), null);
  });
});
