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

  it("1.4.0 migrateLegacyNoteNonDestructive preserves interleaved prose and unclosed ZF_NOTE_BEG", () => {
    const interleaved = [
      "---",
      "title: Study",
      "---",
      "Intro prose.",
      "<!-- ZF_NOTE_BEG_ABCD1234 -->",
      "- Legacy note 1",
      "<!-- ZF_NOTE_END_ABCD1234 -->",
      "User paragraph between legacy zones MUST stay outside sync!",
      "> [!zotflow-highlight] Quote",
      "> Legacy quote text",
      "Trailing prose.",
    ].join("\n");
    const res1 = core.migrateLegacyNoteNonDestructive(interleaved);
    assert.equal(res1.modified, true);
    const sIdx = res1.markdown.indexOf(core.SYNC_START);
    const eIdx = res1.markdown.indexOf(core.SYNC_END);
    const syncZone = res1.markdown.slice(sIdx, eIdx);
    assert.equal(syncZone.includes("User paragraph between legacy zones"), false);
    assert.equal(res1.markdown.slice(0, sIdx).includes("User paragraph between legacy zones"), true);
    assert.equal(syncZone.includes("Legacy note 1"), true);
    assert.equal(syncZone.includes("Legacy quote text"), true);
    assert.equal(res1.markdown.slice(eIdx).includes("Trailing prose."), true);

    const unclosed = [
      "<!-- ZF_NOTE_BEG_DEAD1234 -->",
      "User prose after unclosed begin marker must NOT be swallowed.",
    ].join("\n");
    const res2 = core.migrateLegacyNoteNonDestructive(unclosed);
    assert.equal(res2.modified, true);
    const sync2 = res2.markdown.slice(res2.markdown.indexOf(core.SYNC_START), res2.markdown.indexOf(core.SYNC_END));
    assert.equal(sync2.includes("must NOT be swallowed"), false);
    assert.equal(res2.markdown.slice(res2.markdown.indexOf(core.SYNC_END)).includes("must NOT be swallowed"), true);
  });

  it("1.18.0 migration detects real hex-color [!zotflow-highlight-#ffd400] callouts, keeps ^BLOCKID & ## Annotations attached, and parses ZotLit data.json", () => {
    const realZotflow = [
      "---",
      "zotero-key: AAAA1111",
      "citationKey: chen2022",
      "---",
      "# Study Title",
      "## Notes",
      "<!-- ZF_NOTE_BEG_NOTE1111 -->",
      '<span class="highlight" data-annotation="%7B%7D">Note quote</span>',
      "<!-- ZF_NOTE_END_NOTE1111 -->",
      "",
      "## Annotations",
      "### Chen - 2022 - Sample paper.pdf",
      "> [!zotflow-highlight-#ffd400] [Chen.pdf, p.21](obsidian://zotflow?type=open-annotation&key=ANNO1111)",
      "> > Sample quote",
      "> <!-- ZF_ANNO_BEG_ANNO1111 -->",
      "> Abstract",
      "> <!-- ZF_ANNO_END_ANNO1111 -->",
      "^ANNO1111",
      "",
      "> [!zotflow-underline-#aaaaaa] [Chen.pdf, p.22](obsidian://zotflow?type=open-annotation&key=ANNO2222)",
      "> > Second quote",
      "^ANNO2222",
    ].join("\n");

    const info = core.detectLegacyNoteMarkers(realZotflow);
    assert.equal(info.isLegacy, true);
    assert.equal(info.zfNoteBegCount, 1);
    assert.equal(info.zfCalloutCount, 2);
    assert.equal(info.dataAnnoCount, 1);

    const wrapped = core.migrateLegacyNoteNonDestructive(realZotflow);
    assert.equal(wrapped.modified, true);
    const sIdx = wrapped.markdown.indexOf(core.SYNC_START);
    const eIdx = wrapped.markdown.indexOf(core.SYNC_END);
    const before = wrapped.markdown.slice(0, sIdx);
    const inside = wrapped.markdown.slice(sIdx, eIdx);
    // Block IDs and ## Annotations heading stay attached inside the sync zone in original order
    assert.equal(before.includes("^ANNO1111"), false);
    assert.equal(before.includes("^ANNO2222"), false);
    assert.equal(before.includes("## Annotations"), false);
    assert.ok(inside.includes("<!-- ZF_NOTE_END_NOTE1111 -->"));
    assert.ok(inside.indexOf("## Annotations") > inside.indexOf("<!-- ZF_NOTE_END_NOTE1111 -->"));
    assert.ok(inside.includes("> <!-- ZF_ANNO_END_ANNO1111 -->\n^ANNO1111"));
    assert.ok(inside.includes("> > Second quote\n^ANNO2222"));

    // Disk data.json shapes for ZotFlow (nested settings) + ZotLit (note.default-profile.bindings)
    const impDisk = core.importLegacyPluginSettings(
      { settings: { sourceNoteFolder: "_Literature_Notes", annotationImageFolder: "_Attachments", zoteroStoragePath: "/data/Zotero/storage", librariesConfig: { "1234567": { mode: "bidirectional" } } } },
      { "__VERSION__": 11, "note.default-profile": { bindings: { "note.literature-folder": "_Literature_Notes" } }, "template.folder": "_Templates" },
      null
    );
    assert.equal(impDisk.hasDetectedLegacy, true);
    assert.equal(impDisk.detectedSources.zotflow, true);
    assert.equal(impDisk.detectedSources.zotlit, true);
    assert.equal(impDisk.zoteroStoragePath, "/data/Zotero/storage");
    assert.equal(impDisk.literatureFolder, "_Literature_Notes");
    assert.equal(impDisk.annotationImageFolder, "_Attachments");
    assert.equal(impDisk.libraries.length, 1);
    assert.equal(impDisk.libraries[0].enabled, true);

    // Bare unconfigured ZotLit data.json should NOT report detected
    const bareZl = core.importLegacyPluginSettings(null, { "__VERSION__": 11, "release.previous-version": "2.2.4" }, null);
    assert.equal(bareZl.detectedSources.zotlit, false);
    assert.equal(bareZl.hasDetectedLegacy, false);
  });

  it("1.4.0 normalizeHex and extractTextUnderRect accept TypedArrays and point-object quadPoints", () => {
    assert.equal(core.normalizeHex(new Uint8ClampedArray([255, 102, 102]), "#FFD400"), "#FF6666");
    assert.equal(core.normalizeHex(new Float32Array([0.18, 0.66, 0.90]), "#FFD400"), "#2EA8E5");

    const textItems = [
      { str: "Authentic", transform: [10, 0, 0, 10, 10, 50], width: 45, height: 10 },
      { str: "cue", transform: [10, 0, 0, 10, 60, 50], width: 20, height: 10 },
      { str: "Outside", transform: [10, 0, 0, 10, 200, 300], width: 40, height: 10 },
    ];
    assert.equal(core.extractTextUnderRect(textItems, new Float32Array([8, 46, 85, 62]), null), "Authentic cue");
    const pointQuads = [
      { x: 8, y: 46 }, { x: 85, y: 46 }, { x: 85, y: 62 }, { x: 8, y: 62 },
    ];
    assert.equal(core.extractTextUnderRect(textItems, null, pointQuads), "Authentic cue");
  });

  it("1.4.0 loadAllPaginated reports truncated accurately", async () => {
    const trunc = await core.loadAllPaginated(
      async () => ({ status: 200, headers: { "total-results": "50", "last-modified-version": "9" }, json: [{ key: "A" }, { key: "B" }] }),
      (start, limit) => `http://x/?start=${start}&limit=${limit}`,
      { limit: 2, maxPages: 2 }
    );
    assert.equal(trunc.ok, true);
    assert.equal(trunc.truncated, true);
    assert.equal(trunc.items.length, 4);

    const complete = await core.loadAllPaginated(
      async (_u, info) => ({ status: 200, headers: { "total-results": "3", "last-modified-version": "10" }, json: info.page === 0 ? [{ key: "A" }, { key: "B" }] : [{ key: "C" }] }),
      (start, limit) => `http://x/?start=${start}&limit=${limit}`,
      { limit: 2, maxPages: 5 }
    );
    assert.equal(complete.ok, true);
    assert.equal(complete.truncated, false);
    assert.equal(complete.items.length, 3);
  });

  it("1.4.0 parseZoteroUri handles malformed encoding and #page= fragment", () => {
    const bad = core.parseZoteroUri("zotero://open-pdf/library/items/ABCD1234?page=%ZZ&annotation=ANN12345");
    assert.equal(bad.page, "%ZZ");
    assert.equal(bad.annotation, "ANN12345");

    const hashPage = core.parseZoteroUri("zotero://open-pdf/groups/99/items/WXYZ5678#page=12");
    assert.equal(hashPage.libraryScope, "groups/99");
    assert.equal(hashPage.itemKey, "WXYZ5678");
    assert.equal(hashPage.page, "12");
  });

  it("1.4.0 frontmatter avoids blank leading line, parses empty ---, and replaces unindented lists", () => {
    const fresh = core.mergeFrontmatterNonDestructive("", { title: "Fresh", collections: ["A"] });
    assert.equal(fresh.startsWith("---\ntitle:"), true);

    const emptySplit = core.parseFrontmatterSplit("---\n---\nBody text");
    assert.equal(emptySplit.hasFm, true);
    assert.equal(emptySplit.fmText, "");
    assert.equal(emptySplit.body, "Body text");

    const unindented = "title: Old\ncollections:\n- OldA\n- OldB\ncustom: Keep";
    const merged = core.mergeFrontmatterNonDestructive(unindented, { title: "New", collections: ["NewC"] });
    assert.equal(merged.includes("- OldA"), false);
    assert.equal(merged.includes("- OldB"), false);
    assert.equal(merged.includes('  - "NewC"'), true);
    assert.equal(merged.includes("custom: Keep"), true);
  });

  it("1.4.0 HTML entities decode &amp; last and strip <style>/<script>", () => {
    const html = "<style>.a{color:red}</style><script>alert(1)</script><p>Show &amp;lt;tag&amp;gt; &mdash; &#x201C;quoted&#x201D;&hellip;</p>";
    assert.equal(core.stripNoteHtmlToText(html), "Show &lt;tag&gt; — “quoted”…");
  });

  it("1.4.0 renderSyncBlock collapses multiline quotes and standalone E-Ink omits zotero-key", () => {
    const sync = core.renderSyncBlock(
      [{ key: "E1", annotationType: "highlight", annotationText: "Line 1\nLine 2\n<b>Bold</b>", annotationComment: "Note A\nNote B", annotationPageLabel: "7", annotationColor: "#FFD400" }],
      { library: "users/0", attachmentKey: "", vaultPdfPath: "Readings/paper.pdf" },
      core.DEFAULT_SLOTS,
      new Map(),
      { showSemanticLabels: true }
    );
    assert.equal(sync.split("\n").length, 1);
    assert.equal(sync.includes("Line 1 Line 2 Bold"), true);
    assert.equal(sync.includes("Note A Note B"), true);
    assert.equal(sync.includes("[[Readings/paper.pdf#page=7|p. 7]]"), true);
    assert.equal(sync.endsWith("^ann-e1"), true);

    const einkFm = core.buildLiteratureFrontmatter({ key: "EINK1", title: "Tablet PDF" }, { isStandaloneEink: true, vaultPdfPath: "Readings/paper.pdf", device: "boox" });
    assert.equal("zotero-key" in einkFm, false);
    assert.equal(einkFm.eink_source_pdf, "Readings/paper.pdf");
    assert.equal(einkFm.eink_device, "boox");
  });

  it("1.4.0 buildZoteroItemUri uses real user ID and classifyAttachmentBadge prioritizes PDF over excalidraw and ignores URL TLDs", () => {
    assert.equal(core.buildZoteroItemUri("users/12345", "ABCD1234"), "http://zotero.org/users/12345/items/ABCD1234");
    assert.equal(core.buildZoteroItemUri("groups/77", "ABCD1234"), "http://zotero.org/groups/77/items/ABCD1234");
    assert.equal(core.buildZoteroItemUri("users/0", "ABCD1234"), "http://zotero.org/users/local/0/items/ABCD1234");

    assert.equal(core.classifyAttachmentBadge({ contentType: "application/pdf", filename: "Excalidraw Guide.pdf" }).label, "PDF");
    assert.equal(core.classifyAttachmentBadge({ title: "Homepage", url: "https://example.org" }).label, "FILE");
    assert.equal(core.classifyAttachmentBadge({ linkMode: "linked_url", title: "ResearchGate", url: "https://researchgate.net/paper.pdf" }).label, "URL");
    assert.equal(core.importLegacyPluginSettings(null, null, null).hasDetectedLegacy, false);
    assert.equal(core.importLegacyPluginSettings({ sourceNoteFolder: "Lit" }, null, null).hasDetectedLegacy, true);
  });

  it("1.5.0 mergeClientRectsToPdfRects merges adjacent same-line spans and keeps multi-line rects separate", () => {
    const pageBox = { left: 100, top: 200 };
    const convert = (x, y) => [x, 800 - y];
    const domRects = [
      { left: 110, top: 220, right: 150, bottom: 234, width: 40, height: 14 },
      { left: 152, top: 220, right: 195, bottom: 234, width: 43, height: 14 },
      { left: 110, top: 242, right: 200, bottom: 256, width: 90, height: 14 },
      { left: 110, top: 242, right: 110.5, bottom: 256, width: 0.5, height: 14 }, // degenerate dropped
    ];
    const merged = core.mergeClientRectsToPdfRects(domRects, pageBox, convert);
    assert.equal(merged.length, 2);
    assert.deepEqual(merged[0], [10, 766, 95, 780]);
    assert.deepEqual(merged[1], [10, 744, 100, 758]);
  });

  it("1.5.0 formatHighlightSortIndex orders pages and top-to-bottom coordinates", () => {
    const topP0 = core.formatHighlightSortIndex(0, 750, 792);
    const botP0 = core.formatHighlightSortIndex(0, 120, 792);
    const topP1 = core.formatHighlightSortIndex(1, 750, 792);
    assert.equal(topP0 < botP0, true);
    assert.equal(botP0 < topP1, true);
  });

  it("1.5.0 buildReaderAnnotationRecord creates Zotero-compatible local overlay record", () => {
    const rec = core.buildReaderAnnotationRecord({
      attachmentKey: "ATT12345",
      annotationType: "highlight",
      color: "#5fb236",
      text: "<b>Empirical</b> result\nconfirmed",
      comment: "Check p. 5",
      pageIndex: 4,
      pageLabel: "5",
      pageHeightPdf: 792,
      rects: [[10, 500, 200, 514]],
    }, core.DEFAULT_SLOTS);
    assert.equal(rec.key.startsWith("LOC"), true);
    assert.equal(rec.itemType, "annotation");
    assert.equal(rec.parentItem, "ATT12345");
    assert.equal(rec.annotationColor, "#5FB236");
    assert.equal(rec.annotationText, "Empirical result confirmed");
    assert.equal(rec._localOnly, true);
    assert.equal(rec._pendingSync, true);
    const pos = JSON.parse(rec.annotationPosition);
    assert.equal(pos.pageIndex, 4);
    assert.deepEqual(pos.rects, [[10, 500, 200, 514]]);
  });

  it("1.5.0 mergeAttachmentAnnotations deduplicates synced local annotations and sorts reading order", () => {
    const zAnns = [
      { key: "ZKEY9999", annotationPageLabel: "2", annotationSortIndex: "00001|001000|00000", annotationText: "Synced" },
    ];
    const localAnns = [
      { key: "LOC11111", zoteroKey: "ZKEY9999", annotationPageLabel: "2", annotationSortIndex: "00001|001000|00000", annotationText: "Dup" },
      { key: "LOC22222", zoteroKey: "", annotationPageLabel: "1", annotationSortIndex: "00000|000500|00000", annotationText: "Local p1", _localOnly: true },
    ];
    const merged = core.mergeAttachmentAnnotations(zAnns, localAnns);
    assert.equal(merged.length, 2);
    assert.equal(merged[0].key, "LOC22222");
    assert.equal(merged[1].key, "ZKEY9999");
  });

  it("1.5.0 findPdfTextMatches performs case-insensitive multi-page search", () => {
    const pages = [
      { pageNum: 1, text: "Indexical authenticity shapes consumer trust in digital collectibles." },
      { pageNum: 2, text: "No relevant term here." },
      { pageNum: 3, text: "Iconic AUTHENTICITY appears alongside ersatz copies." },
    ];
    const hits = core.findPdfTextMatches(pages, "authenticity");
    assert.equal(hits.length, 2);
    assert.equal(hits[0].pageNum, 1);
    assert.equal(hits[1].pageNum, 3);
    assert.equal(hits[0].snippet.includes("authenticity"), true);
    assert.equal(hits[1].snippet.includes("AUTHENTICITY"), true);
  });

  it("1.7.0 sanitizeAnnotationPatch cleans type, color, comment, and deleted flags", () => {
    const p1 = core.sanitizeAnnotationPatch({
      annotationType: "UNDERLINE",
      annotationColor: "#2ea8e5",
      annotationComment: "<b>Note</b>\nline 2",
    });
    assert.deepEqual(p1, {
      annotationType: "underline",
      annotationColor: "#2EA8E5",
      annotationComment: "Note\nline 2",
    });
    const p2 = core.sanitizeAnnotationPatch({
      annotationType: "invalid-kind",
      annotationColor: "not-a-hex",
      deleted: true,
    });
    assert.equal("annotationType" in p2, false);
    assert.equal(p2.annotationColor, "#FFD400");
    assert.equal(p2.deleted, true);
    assert.deepEqual(core.sanitizeAnnotationPatch(null), {});
  });

  it("1.7.0 applyAnnotationOverrideToItem clones without mutating original item or data", () => {
    const flat = { key: "ANN1", annotationType: "highlight", annotationColor: "#FFD400", annotationComment: "old" };
    const flatRes = core.applyAnnotationOverrideToItem(flat, { annotationType: "underline", annotationColor: "#2EA8E5", annotationComment: "new" });
    assert.equal(flat.annotationType, "highlight");
    assert.equal(flat.annotationColor, "#FFD400");
    assert.equal(flatRes.annotationType, "underline");
    assert.equal(flatRes.annotationColor, "#2EA8E5");
    assert.equal(flatRes.annotationComment, "new");
    assert.equal(flatRes._localOverride, true);
    assert.equal(flatRes._pendingOverrideSync, true);

    const wrapped = { key: "ANN2", data: { key: "ANN2", annotationType: "underline", annotationColor: "#5FB236", annotationComment: "" } };
    const wrappedRes = core.applyAnnotationOverrideToItem(wrapped, { annotationType: "highlight", _pendingSync: false });
    assert.equal(wrapped.data.annotationType, "underline");
    assert.equal(wrappedRes.data.annotationType, "highlight");
    assert.equal(wrappedRes.data._pendingOverrideSync, false);
    assert.equal(wrappedRes._localOverride, true);

    assert.equal(core.applyAnnotationOverrideToItem(flat, { deleted: true }), null);
  });

  it("1.7.0 mergeAttachmentAnnotations applies overridesMap and omits locally hidden annotations", () => {
    const z1 = { key: "Z1", annotationPageLabel: "1", annotationSortIndex: "00000|000100|00000", annotationType: "highlight", annotationColor: "#FFD400", annotationComment: "" };
    const z2 = { key: "Z2", annotationPageLabel: "2", annotationSortIndex: "00001|000100|00000", annotationType: "highlight", annotationColor: "#5FB236" };
    const overrides = {
      Z1: { annotationType: "underline", annotationColor: "#2EA8E5", annotationComment: "converted", _pendingSync: true },
      Z2: { deleted: true, _pendingSync: false },
    };
    const merged = core.mergeAttachmentAnnotations([z1, z2], [], overrides);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].key, "Z1");
    assert.equal(merged[0].annotationType, "underline");
    assert.equal(merged[0].annotationColor, "#2EA8E5");
    assert.equal(merged[0].annotationComment, "converted");
    assert.equal(merged[0]._localOverride, true);
    assert.equal(z1.annotationType, "highlight");
    assert.equal(z1.annotationColor, "#FFD400");
  });

  it("1.8.0 formatCompactDate formats valid ISO strings as M/D/YY and handles invalid values", () => {
    assert.equal(core.formatCompactDate("2026-12-15T14:30:00Z"), "12/15/26");
    assert.equal(core.formatCompactDate("2025-08-01T12:00:00Z"), "8/1/25");
    assert.equal(core.formatCompactDate(""), "");
    assert.equal(core.formatCompactDate("not-a-date"), "");
  });

  it("1.8.0 extractNotePreviewParts separates first-line title, clamped snippet, and fullText", () => {
    const html = "<h3><strong>Authenticity Lenses</strong></h3><p>First body line explains indexical cues.</p><p>" + "x".repeat(300) + "</p>";
    const parts = core.extractNotePreviewParts(html, 80);
    assert.equal(parts.title, "Authenticity Lenses");
    assert.ok(parts.snippet.startsWith("First body line"));
    assert.ok(parts.snippet.endsWith("…"));
    assert.ok(parts.snippet.length <= 80);
    assert.ok(parts.fullText.length > 300);

    const empty = core.extractNotePreviewParts("<div>   </div>", 80);
    assert.equal(empty.title, "(Untitled Note)");
    assert.equal(empty.snippet, "");
  });

  it("1.8.0 buildAllNotesIndex and filterNotesList index child + standalone notes newest-first", () => {
    const snap = {
      libraries: [
        {
          apiPath: "users/0",
          name: "My Library",
          items: [
            { data: { key: "PARENT01", itemType: "journalArticle", title: "The Psychology of Authenticity" } },
            { data: { key: "NOTEOLD1", itemType: "note", parentItem: "PARENT01", note: "<p>Annotated Bib</p><p>Newman 2019 summary</p>", tags: [{ tag: "authenticity" }], dateModified: "2025-08-01T12:00:00Z" } },
            { data: { key: "NOTENEW1", itemType: "note", note: "<p>Methods Protocol</p><p>Standalone coding rules</p>", tags: [{ tag: "methods" }], dateModified: "2026-12-18T12:00:00Z" } },
          ],
        },
      ],
    };
    const notes = core.buildAllNotesIndex(snap);
    assert.equal(notes.length, 2);
    assert.equal(notes[0].key, "NOTENEW1");
    assert.equal(notes[0].isStandalone, true);
    assert.equal(notes[0].compactDate, "12/18/26");
    assert.equal(notes[1].key, "NOTEOLD1");
    assert.equal(notes[1].isStandalone, false);
    assert.equal(notes[1].parentTitle, "The Psychology of Authenticity");
    assert.equal(notes[1].parentItemId, "users/0:PARENT01");

    assert.equal(core.filterNotesList(notes, "").length, 2);
    assert.equal(core.filterNotesList(notes, "psychology").length, 1);
    assert.equal(core.filterNotesList(notes, "methods")[0].key, "NOTENEW1");
    assert.equal(core.filterNotesList(notes, "newman")[0].key, "NOTEOLD1");
    assert.equal(core.filterNotesList(notes, "nonexistent").length, 0);
  });

  it("1.8.0 resolveRelatedItems parses dc:relation URIs and deduplicates matches", () => {
    const allRows = [
      { id: "users/0:AAAA1111", key: "AAAA1111", libraryScope: "users/0", title: "Source A", relations: { "dc:relation": ["http://zotero.org/users/123/items/BBBB2222", "http://zotero.org/users/123/items/BBBB2222", "http://zotero.org/users/123/items/CCCC3333", "http://zotero.org/users/123/items/AAAA1111"] } },
      { id: "users/0:BBBB2222", key: "BBBB2222", libraryScope: "users/0", title: "Source B" },
      { id: "groups/9:CCCC3333", key: "CCCC3333", libraryScope: "groups/9", title: "Source C" },
    ];
    const rels = core.resolveRelatedItems(allRows[0], allRows);
    assert.equal(rels.length, 2);
    assert.equal(rels[0].key, "BBBB2222");
    assert.equal(rels[1].key, "CCCC3333");
  });

  it("1.9.0 convertInlineMarkdownToSafeHtml, mergeNoteOverridesIntoIndex, and extractReflowParagraphsFromTextItems", () => {
    const html = core.convertInlineMarkdownToSafeHtml(
      '## Heading\n\n**Bold** <mark class="hl-yellow">claim</mark> and <u style="border-bottom: 2px solid #2EA8E5">term</u> [ref](https://example.org)\n\n- Item A\n- Item B',
      core.DEFAULT_SLOTS
    );
    assert.ok(html.includes("<h2>Heading</h2>"));
    assert.ok(html.includes("<strong>Bold</strong>"));
    assert.ok(html.includes("background-color: #ffd40080"));
    assert.ok(html.includes('data-tzs-ul-color="#2EA8E5"'));
    assert.ok(html.includes('data-tzs-href="https://example.org"'));
    assert.ok(html.includes("<ul><li>Item A</li><li>Item B</li></ul>"));

    const notes = core.buildAllNotesIndex({
      libraries: [{
        apiPath: "users/0",
        name: "My Library",
        items: [{
          data: { key: "N1", itemType: "note", note: "<p>Original title</p><p>Old body</p>", dateModified: "2026-12-10T00:00:00Z" },
        }],
      }],
    });
    assert.equal(notes[0].rawHtml, "<p>Original title</p><p>Old body</p>");
    const merged = core.mergeNoteOverridesIntoIndex(notes, {
      "users/0:note:N1": { html: "<p>Edited title</p><p>Updated body</p>", dateModified: "2026-12-20T12:00:00Z", _pendingSync: true },
    });
    assert.equal(merged[0].title, "Edited title");
    assert.ok(merged[0].fullText.includes("Updated body"));
    assert.equal(merged[0]._localEdited, true);
    assert.equal(merged[0]._pendingSync, true);

    const paras = core.extractReflowParagraphsFromTextItems([
      { str: "Authenticity requires careful inter-", transform: [1, 0, 0, 12, 50, 700], height: 12 },
      { str: "pretation across contexts.", transform: [1, 0, 0, 12, 50, 686], height: 12 },
      { str: "Second paragraph starts here.", transform: [1, 0, 0, 12, 50, 650], height: 12 },
    ]);
    assert.equal(paras.length, 2);
    assert.equal(paras[0], "Authenticity requires careful interpretation across contexts.");
    assert.equal(paras[1], "Second paragraph starts here.");

    const mergedMetaOnly = core.mergeNoteOverridesIntoIndex(notes, {
      "users/0:note:N1": { tags: ["authenticity", "methods"], relatedIds: ["users/0:P1"], _pendingSync: true },
    });
    assert.equal(mergedMetaOnly[0].rawHtml, "<p>Original title</p><p>Old body</p>");
    assert.deepEqual(mergedMetaOnly[0].tags, ["authenticity", "methods"]);
    assert.deepEqual(mergedMetaOnly[0].localRelatedIds, ["users/0:P1"]);
    assert.equal(mergedMetaOnly[0]._localEdited, true);

    const md = core.convertNoteHtmlToMarkdown(
      '<h2>Heading</h2><p><strong>Bold</strong> and <em>italic</em> <span style="color: #2EA8E5">blue</span> <u data-tzs-ul-color="#FFD400" style="border-bottom: 2px solid #FFD400">claim</u> <a href="https://example.org">ref</a></p><ul><li>One</li><li>Two</li></ul>'
    );
    assert.ok(md.includes("## Heading"));
    assert.ok(md.includes("**Bold**"));
    assert.ok(md.includes("*italic*"));
    assert.ok(md.includes('style="color: #2EA8E5"'));
    assert.ok(md.includes('data-tzs-ul-color="#FFD400"'));
    assert.ok(md.includes("[ref](https://example.org)"));
    assert.ok(md.includes("- One") && md.includes("- Two"));

    const tagPatch = core.sanitizeAnnotationPatch({ tags: ["authenticity", { tag: "methods" }, "authenticity", "  "] });
    assert.deepEqual(tagPatch.tags, [{ tag: "authenticity" }, { tag: "methods" }]);
    const origAnn = { data: { key: "ANN1", itemType: "annotation", tags: [{ tag: "old" }] } };
    const patchedAnn = core.applyAnnotationOverrideToItem(origAnn, { tags: ["authenticity", "methods"] });
    assert.deepEqual(patchedAnn.data.tags, [{ tag: "authenticity" }, { tag: "methods" }]);
    assert.deepEqual(origAnn.data.tags, [{ tag: "old" }]);
  });

  it("1.9.1 sanitizeObsidianTag cleans Zotero/APA tags into valid Obsidian tags", () => {
    assert.equal(core.sanitizeObsidianTag("/unread"), "unread");
    assert.equal(core.sanitizeObsidianTag("Adolescence_(13-17_yrs)"), "Adolescence_13-17_yrs");
    assert.equal(core.sanitizeObsidianTag("Adulthood_(18_yrs_&_older)"), "Adulthood_18_yrs_and_older");
    assert.equal(core.sanitizeObsidianTag("#Core Reading & Methods"), "Core_Reading_and_Methods");
    assert.equal(core.sanitizeObsidianTag("topic//subtopic///leaf"), "topic/subtopic/leaf");
    assert.equal(core.sanitizeObsidianTag("   ___///---   "), "");
    assert.equal(core.sanitizeObsidianTag(""), "");
    assert.equal(core.sanitizeObsidianTag(null), "");
  });

  it("1.10.0 formatCompactDateTime, recently-read, local-edits, multi-tag AND filtering, and lastRead sorting", () => {
    const dtStr = core.formatCompactDateTime("2026-12-20T16:05:00Z");
    assert.ok(/^\d{1,2}\/\d{1,2}\/\d{2}, \d{1,2}:\d{2} (AM|PM)$/.test(dtStr));
    assert.equal(core.formatCompactDateTime(""), "");
    assert.equal(core.formatCompactDateTime("bad-date"), "");

    const rows = [
      { id: "users/0:A", title: "Alpha", tags: ["authenticity", "methods"], lastReadAt: "2026-12-18T10:00:00Z", hasLocalEdits: true },
      { id: "users/0:B", title: "Beta", tags: ["authenticity"], lastReadAt: "2026-12-20T12:00:00Z", hasLocalEdits: false },
      { id: "users/0:C", title: "Gamma", tags: ["nft"], lastReadAt: "", hasLocalEdits: false },
    ];
    assert.deepEqual(core.filterLibraryRows(rows, { virtualScope: "recently-read" }).map((r) => r.title), ["Alpha", "Beta"]);
    assert.deepEqual(core.filterLibraryRows(rows, { virtualScope: "local-edits" }).map((r) => r.title), ["Alpha"]);
    assert.deepEqual(core.filterLibraryRows(rows, { tags: new Set(["authenticity", "methods"]) }).map((r) => r.title), ["Alpha"]);
    assert.deepEqual(core.filterLibraryRows(rows, { tags: ["AUTHENTICITY"] }).map((r) => r.title), ["Alpha", "Beta"]);
    assert.deepEqual(core.sortLibraryRows(rows, "lastRead", "desc").map((r) => r.title), ["Beta", "Alpha", "Gamma"]);
  });

  it("1.10.1 getSyncNoteButtonSpec and resolvePublicApiKeyArgs", () => {
    const missing = core.getSyncNoteButtonSpec({ status: "missing", notePath: null });
    assert.equal(missing.text, "+ Import Note");
    assert.equal(missing.icon, "file-plus-2");
    assert.equal(missing.tone, "import");
    assert.equal(missing.isPrimary, true);
    assert.equal(missing.openNoteIsPrimary, false);

    const pending = core.getSyncNoteButtonSpec({ status: "pending", notePath: "_Literature_Notes/a.md" });
    assert.equal(pending.text, "Update Note");
    assert.equal(pending.icon, "refresh-cw");
    assert.equal(pending.tone, "delta");
    assert.equal(pending.isPrimary, true);
    assert.equal(pending.openNoteIsPrimary, false);

    const synced = core.getSyncNoteButtonSpec({ status: "synced", notePath: "_Literature_Notes/a.md" });
    assert.equal(synced.text, "Re-Sync Note");
    assert.equal(synced.icon, "refresh-cw");
    assert.equal(synced.tone, "neutral");
    assert.equal(synced.isPrimary, false);
    assert.equal(synced.openNoteIsPrimary, true);

    assert.deepEqual(core.resolvePublicApiKeyArgs("users/0:abcd1234"), { libraryScope: "users/0", itemKey: "ABCD1234" });
    assert.deepEqual(core.resolvePublicApiKeyArgs("groups/6804060:abcd1234"), { libraryScope: "groups/6804060", itemKey: "ABCD1234" });
    assert.deepEqual(core.resolvePublicApiKeyArgs("groups/6804060", "abcd1234"), { libraryScope: "groups/6804060", itemKey: "ABCD1234" });
    assert.deepEqual(core.resolvePublicApiKeyArgs("abcd1234", "groups/6804060"), { libraryScope: "groups/6804060", itemKey: "ABCD1234" });
    assert.deepEqual(core.resolvePublicApiKeyArgs("abcd1234"), { libraryScope: "", itemKey: "ABCD1234" });
    assert.deepEqual(core.resolvePublicApiKeyArgs(""), { libraryScope: "", itemKey: "" });
  });

  it("1.10.1 filterCollectionTreeNodes matches direct names, deep descendants with _autoExpand, and empty results", () => {
    const tree = [
      {
        key: "A",
        name: "_01_Dissertation",
        fullPath: "_01_Dissertation",
        totalCount: 240,
        children: [
          {
            key: "B",
            name: "_02_Triage_By_Tractate (01-09)",
            fullPath: "_01_Dissertation/_02_Triage_By_Tractate (01-09)",
            totalCount: 120,
            children: [],
          },
          { key: "C", name: "University Guidelines", fullPath: "_01_Dissertation/University Guidelines", totalCount: 10, children: [] },
        ],
      },
      { key: "D", name: "Cooking", fullPath: "Cooking", totalCount: 4, children: [] },
    ];
    assert.equal(core.filterCollectionTreeNodes(tree, "").length, 2);
    const deep = core.filterCollectionTreeNodes(tree, "tractate");
    assert.equal(deep.length, 1);
    assert.equal(deep[0].key, "A");
    assert.equal(deep[0]._autoExpand, true);
    assert.equal(deep[0].children.length, 1);
    assert.equal(deep[0].children[0].key, "B");
    assert.equal(deep[0].children[0]._autoExpand, false);

    const direct = core.filterCollectionTreeNodes(tree, "cooking");
    assert.equal(direct.length, 1);
    assert.equal(direct[0].key, "D");
    assert.equal(direct[0]._autoExpand, false);

    assert.deepEqual(core.filterCollectionTreeNodes(tree, "nonexistent-xyz"), []);
  });

  it("1.10.3 SUITE_COMPANION_DEFS and getInstalledSuiteCompanions filter cleanly in monotonic L0..L5 stage order with Taxonomy Triage naming", () => {
    assert.equal(core.PLUGIN_VERSION, "1.18.9");
    assert.equal(core.SUITE_COMPANION_DEFS.length, 10);
    assert.deepEqual(core.getInstalledSuiteCompanions(null), []);
    assert.deepEqual(core.getInstalledSuiteCompanions({}), []);

    const partial = core.getInstalledSuiteCompanions({
      "taxonomy-pdf-triage": {},
      "evidence-loom": {},
    });
    assert.deepEqual(
      partial.map((c) => c.target),
      ["command-center", "research-radar", "evidence-loom"]
    );

    const full = core.getInstalledSuiteCompanions({
      "taxonomy-zotero-sync": {},
      "taxonomy-notetaker": {},
      "qualitative-studio": {},
      "taxonomy-pdf-triage": {},
      "taxonomy-constellation": {},
      "evidence-loom": {},
      "citation-provenance": {},
      "atelier-organon": {},
      "vault-fleet-sync": {},
    });
    assert.deepEqual(
      full.map((c) => c.target),
      [
        "library-sentinel",
        "taxonomy-notetaker",
        "qualitative-studio",
        "command-center",
        "research-radar",
        "taxonomy-constellation",
        "evidence-loom",
        "citation-provenance",
        "atelier-organon",
        "vault-fleet-sync",
      ]
    );
    assert.deepEqual(
      full.map((c) => c.stage),
      ["L0", "L1", "L1.5", "L2", "L2", "L3", "L3.5", "L4", "L5", "L5"]
    );

    const partitioned = core.partitionInspectorRailCompanions(full);
    assert.deepEqual(
      partitioned.apps.map((c) => c.target),
      [
        "taxonomy-notetaker",
        "qualitative-studio",
        "command-center",
        "taxonomy-constellation",
        "evidence-loom",
        "vault-fleet-sync",
      ]
    );
    assert.deepEqual(
      partitioned.sidebarApps.map((c) => c.target),
      [
        "library-sentinel",
        "atelier-organon",
        "citation-provenance",
        "research-radar",
      ]
    );
    for (const def of full) {
      assert.equal(/Taxonomy PDF Triage/i.test(def.label + " " + def.tip), false);
      if (def.target === "command-center") {
        assert.equal(def.tip, "Aporia Atelier Command Center");
      } else {
        assert.equal(def.tip.startsWith(def.stage + " · "), true);
      }
    }
  });

  it("1.10.4 pickPdfReaderTabTitle avoids generic PDF attachment titles", () => {
    assert.equal(
      core.pickPdfReaderTabTitle("PDF", "Adler - ARTIFICIAL AUTHENTICITY.pdf", "Adler (2024)", "F7KXN65G"),
      "Adler (2024)"
    );
    assert.equal(
      core.pickPdfReaderTabTitle("Full Text PDF", "Adler - ARTIFICIAL AUTHENTICITY.pdf", "", "F7KXN65G"),
      "Adler - ARTIFICIAL AUTHENTICITY"
    );
    assert.equal(
      core.pickPdfReaderTabTitle("Supplementary Appendix A", "supp.pdf", "", "F7KXN65G"),
      "Supplementary Appendix A"
    );
    assert.equal(core.pickPdfReaderTabTitle("", "", "", "F7KXN65G"), "F7KXN65G");
  });

  it("1.11.1 computeShiftRangeIds and collectCollectionDescendantKeys handle batch selection cleanly", () => {
    const ids = ["a", "b", "c", "d", "e"];
    assert.deepEqual(core.computeShiftRangeIds(ids, "b", "d"), ["b", "c", "d"]);
    assert.deepEqual(core.computeShiftRangeIds(ids, "d", "b"), ["b", "c", "d"]);
    assert.deepEqual(core.computeShiftRangeIds(ids, "missing", "c"), ["c"]);
    assert.deepEqual(core.computeShiftRangeIds(ids, "a", "nope"), []);

    const tree = { key: "P", children: [{ key: "C1", children: [{ key: "G1", children: [] }] }, { key: "C2", children: [] }] };
    const keys = core.collectCollectionDescendantKeys(tree);
    assert.deepEqual([...keys].sort(), ["C1", "C2", "G1", "P"]);
  });

  it("1.12.0 buildDcRelationRemovePayload removes exact URIs and buildItemCollectionHierarchy preserves ancestors", () => {
    const u1 = "http://zotero.org/users/0/items/AAAA1111";
    const u2 = "http://zotero.org/users/0/items/BBBB2222";
    const single = core.buildDcRelationRemovePayload({ "dc:relation": [u1, u2] }, u1);
    assert.equal(single.relations["dc:relation"], u2);
    const empty = core.buildDcRelationRemovePayload({ "dc:relation": u2 }, u2);
    assert.equal("dc:relation" in empty.relations, false);
    const untouched = core.buildDcRelationRemovePayload({ "dc:relation": u1 }, u2);
    assert.equal(untouched.relations["dc:relation"], u1);

    const cols = [
      { key: "ROOT1", name: "Dissertation", parentCollection: false },
      { key: "CHILD1", name: "Triage", parentCollection: "ROOT1" },
      { key: "LEAF1", name: "Full Read", parentCollection: "CHILD1" },
      { key: "UNUSED", name: "Cooking", parentCollection: false },
      { key: "ROOT2", name: "Books", parentCollection: false },
    ];
    const forest = core.buildItemCollectionHierarchy(cols, new Set(["LEAF1", "ROOT2"]));
    assert.equal(forest.length, 2);
    assert.equal(forest[0].key, "ROOT2");
    assert.equal(forest[0].isDirectMember, true);
    assert.equal(forest[1].key, "ROOT1");
    assert.equal(forest[1].isDirectMember, false);
    assert.equal(forest[1].children[0].key, "CHILD1");
    assert.equal(forest[1].children[0].isDirectMember, false);
    assert.equal(forest[1].children[0].children[0].key, "LEAF1");
    assert.equal(forest[1].children[0].children[0].isDirectMember, true);
    assert.equal(forest[1].children[0].children[0].fullPath, "Dissertation/Triage/Full Read");
  });

  it("1.12.0 Bento logo SVG removes the tiny arrow artifact below the Z glyph", () => {
    const bento = require("../src/ui/bento-svg.js");
    const svg = bento.renderSyncLogoBentoSVG("dark");
    assert.ok(!svg.includes("M19 33.8"), "Stray arrow path below Z should be removed");
    assert.ok(svg.includes("M12.5 15.5 H25.5 L12.5 30.5 H25.5"), "Centered Z path should be present");
  });

  it("1.17.4 raises recentlyRead cap to 1000 and exposes getSettingDefinitions()", () => {
    const fs = require("node:fs");
    const path = require("node:path");
    const mainSrc = fs.readFileSync(path.join(__dirname, "..", "src", "main.js"), "utf8");
    assert.ok(mainSrc.includes("if (keys.length > 1000)"), "recentlyRead cap should be raised to 1000");
    assert.ok(!mainSrc.includes("if (keys.length > 250)"), "old 250 cap should be removed");
    assert.ok(mainSrc.includes("getSettingDefinitions()"), "Setting tab should expose getSettingDefinitions()");
  });

  it("1.13.0 main.js guards pop-out notes, auto dark PDF theme, column tooltips, and layout defaults", () => {
    const fs = require("node:fs");
    const path = require("node:path");
    const mainSrc = fs.readFileSync(path.join(__dirname, "../src/main.js"), "utf8");
    assert.match(mainSrc, /libraryLayoutMode:\s*"table"/);
    assert.match(mainSrc, /typeBadgeStyle:\s*"muted"/);
    assert.match(mainSrc, /pdfDarkAutoV2Migrated:\s*false/);
    assert.match(mainSrc, /shouldInvertPdf\(doc\)\s*\{\s*const mode = this\.settings\.pdfReaderTheme \|\| "auto";\s*if \(mode === "dark" \|\| mode === "black"\) return true;\s*if \(mode === "original" \|\| mode === "snow" \|\| mode === "sepia"\) return false;\s*return this\.getEffectiveTheme\(doc\) === "dark";/);
    assert.match(mainSrc, /id:\s*"annotationCount"[^\n]*tip:\s*"Annotations —/);
    const noteClassIdx = mainSrc.indexOf("class ZoteroNoteEditorView extends ItemView");
    const settingClassIdx = mainSrc.indexOf("class TaxonomyZoteroSyncSettingTab extends PluginSettingTab");
    const noteClassSrc = mainSrc.slice(noteClassIdx, settingClassIdx);
    assert.equal(/selectedItem\s*[?.]/.test(noteClassSrc), false, "ZoteroNoteEditorView must not read unbound selectedItem");
    assert.equal(/this\.inspectorState\b/.test(noteClassSrc), false, "ZoteroNoteEditorView must not reference this.inspectorState");
    assert.ok(mainSrc.includes('showMenu(menu, ev,'));
    assert.ok(mainSrc.includes("openModalInWindow("));
    assert.ok(mainSrc.includes("getTargetTabLeaf("));
    assert.ok(mainSrc.includes("openPluginSettings("));
  });

  it("1.14.0 resolves annotation PDF pages, maps saved search keys, filters allowedIds, and guards SVG/non-red UI", () => {
    assert.equal(core.resolveAnnotationPdfPage({ position: '{"pageIndex":7,"rects":[]}', pageLabel: "96" }), 8);
    assert.equal(core.resolveAnnotationPdfPage({ position: { pageIndex: 0 } }), 1);
    assert.equal(core.resolveAnnotationPdfPage({ pageLabel: "14" }), 14);
    assert.equal(core.resolveAnnotationPdfPage({}), 1);

    const items = [
      { key: "TOP1", data: { key: "TOP1", itemType: "journalArticle" } },
      { key: "ATT1", data: { key: "ATT1", itemType: "attachment", parentItem: "TOP1" } },
      { key: "ANN1", data: { key: "ANN1", itemType: "annotation", parentItem: "ATT1" } },
      { key: "NOTE1", data: { key: "NOTE1", itemType: "note", parentItem: "TOP1" } },
      { key: "ORPHAN", data: { key: "ORPHAN", itemType: "note" } },
    ];
    assert.deepEqual(core.mapSavedSearchKeysToTopItems("ANN1\nNOTE1\nORPHAN\nTOP1\nUNKNOWN", items), ["TOP1"]);

    const rows = [
      { id: "users/0:TOP1", libraryScope: "users/0", collectionKeys: [], title: "Alpha" },
      { id: "users/0:TOP2", libraryScope: "users/0", collectionKeys: ["C1"], title: "Beta" },
    ];
    const allowed = new Set(["users/0:TOP1"]);
    const hit = core.filterLibraryRows(rows, { virtualScope: "saved-search", allowedIds: allowed });
    assert.equal(hit.length, 1);
    assert.equal(hit[0].id, "users/0:TOP1");

    const fs = require("node:fs");
    const path = require("node:path");
    const mainSrc = fs.readFileSync(path.join(__dirname, "../src/main.js"), "utf8");
    const pdfSrc = fs.readFileSync(path.join(__dirname, "../src/ui/pdf-reader-view.js"), "utf8");
    const cssSrc = fs.readFileSync(path.join(__dirname, "../styles.css"), "utf8");
    assert.ok(mainSrc.includes("showNotice("));
    assert.ok(mainSrc.includes("scheduleWorkspaceRefresh("));
    assert.ok(mainSrc.includes("pickInspectorVisualPreviewTarget("));
    assert.ok(mainSrc.includes("ensureSavedSearchKeys("));
    assert.ok(pdfSrc.includes("renderImageTab("));
    assert.ok(!/\.tzs-btn\.is-primary\s*\{[^}]*#cc2936/s.test(cssSrc), ".tzs-btn.is-primary must not be red");
  });

  it("1.17.0 extractRowSuiteSignals parses triage, Visual Book, provenance tags & sorts suiteRank", () => {
    const full = core.extractRowSuiteSignals({
      frontmatter: {
        tpt_reading_tier: "1_Full_Read",
        tpt_verified_count: 14,
        tpt_lens_alignment: "92%",
        tpt_visual_book: "[[Paper.excalidraw.md]]",
        tct_audit: "clean",
        tct_audit_score: 96,
      },
      tags: [],
      attachments: [],
      childNotes: [],
    });
    assert.equal(full.triageLabel, "Full");
    assert.equal(full.triageTone, "is-full");
    assert.equal(full.verifiedCount, 14);
    assert.equal(full.hasVisualBook, true);
    assert.equal(full.visualBookKind, "excal");
    assert.equal(full.provenanceScore, 96);
    assert.equal(full.provenanceTone, "is-ok");
    assert.ok(full.suiteRank >= 470);

    const tagOnly = core.extractRowSuiteSignals({
      frontmatter: {},
      tags: ["PhD Skim", "Visual Book", "#provenance-retracted"],
      attachments: [],
      childNotes: [],
    });
    assert.equal(tagOnly.triageLabel, "Skim");
    assert.equal(tagOnly.hasVisualBook, true);
    assert.equal(tagOnly.provenanceTone, "is-bad");
    assert.ok(tagOnly.suiteRank > full.suiteRank);

    const attVb = core.extractRowSuiteSignals({
      frontmatter: {},
      tags: [],
      attachments: [{ badge: { kind: "pdf", isVisualBook: true } }],
      childNotes: [{ note: "AI Taxonomy Summary" }],
    });
    assert.equal(attVb.triageLabel, "Triaged");
    assert.equal(attVb.hasVisualBook, true);
    assert.equal(attVb.visualBookKind, "pdf");

    const empty = core.extractRowSuiteSignals({});
    assert.equal(empty.triageLabel, "");
    assert.equal(empty.hasVisualBook, false);
    assert.equal(empty.provenanceStatus, "");
    assert.equal(empty.suiteRank, 0);

    const sorted = core.sortLibraryRows(
      [
        { title: "Empty", suiteRank: empty.suiteRank },
        { title: "Full", suiteRank: full.suiteRank },
        { title: "Urgent", suiteRank: tagOnly.suiteRank },
      ],
      "suite",
      "desc"
    );
    assert.deepEqual(sorted.map((r) => r.title), ["Urgent", "Full", "Empty"]);
  });

  it("PDF viewer hardening: formatAnnotationQuoteMarkdown formats dot, quote, author-year, link, and optional comment", () => {
    const md = core.formatAnnotationQuoteMarkdown({
      authorYear: "Caelli et al., 2003",
      pageLabel: "4",
      color: "#2ea8e5",
      text: "Generic   qualitative\nresearch requires   clarity.",
      comment: "Key methodological pivot",
      includeComment: true,
      zoteroUri: "zotero://open-pdf/library/items/9MPE2XIX?page=4&annotation=LOC12345",
    });
    assert.ok(md.startsWith("> "));
    assert.ok(md.includes("#2EA8E5") || md.includes("#2ea8e5"));
    assert.ok(md.includes("“Generic qualitative research requires clarity.”"));
    assert.ok(md.includes("(Caelli et al., 2003, p. 4)"));
    assert.ok(md.includes("[p. 4](zotero://open-pdf/library/items/9MPE2XIX?page=4&annotation=LOC12345)"));
    assert.ok(md.includes("> *Note:* Key methodological pivot\n"));

    const mdNoComment = core.formatAnnotationQuoteMarkdown({
      authorYear: "Caelli et al., 2003",
      pageLabel: "1",
      color: "#FFD400",
      text: "Short quote",
      comment: "Should not appear when includeComment is false",
      includeComment: false,
    });
    assert.ok(!mdNoComment.includes("*Note:*"));
  });

  it("PDF viewer hardening (BUG-04): mergeClientRectsToPdfRects filters out-of-page rects and clamps partial cross-edge rects", () => {
    const pageBox = { left: 100, top: 200, right: 700, bottom: 1000, width: 600, height: 800 };
    const domRects = [
      // Valid in-page line 1
      { left: 150, top: 250, right: 450, bottom: 266, width: 300, height: 16 },
      // Partially hanging past right page edge (should clamp to right=700)
      { left: 600, top: 280, right: 760, bottom: 296, width: 160, height: 16 },
      // Completely outside page (e.g., Page 2 rect below bottom=1000 — must be excluded!)
      { left: 150, top: 1050, right: 500, bottom: 1066, width: 350, height: 16 },
    ];
    const pdfRects = core.mergeClientRectsToPdfRects(domRects, pageBox, (x, y) => [x, 800 - y]);
    assert.equal(pdfRects.length, 2);
    // Line 1: x=[50..350], y=[734..750]
    assert.deepEqual(pdfRects[0], [50, 734, 350, 750]);
    // Line 2 clamped to page width 600: x=[500..600]
    assert.deepEqual(pdfRects[1], [500, 704, 600, 720]);
  });

  it("PDF viewer hardening (BUG-05 & BUG-11): per-page height sortIndex and tag patch normalization", () => {
    const portraitIdx = core.formatHighlightSortIndex(0, 500, 792);
    const landscapeIdx = core.formatHighlightSortIndex(0, 500, 612);
    assert.notEqual(portraitIdx, landscapeIdx);
    assert.equal(landscapeIdx, "00000|001120|00000");

    const patch = core.sanitizeAnnotationPatch({
      annotationComment: "Updated note",
      tags: ["methodology", { tag: "epistemology" }, "methodology", "  "],
    });
    assert.equal(patch.annotationComment, "Updated note");
    assert.deepEqual(patch.tags, [{ tag: "methodology" }, { tag: "epistemology" }]);
  });

  it("PDF viewer hardening structural regressions (BUG-01..BUG-19)", () => {
    const fs = require("fs");
    const path = require("path");
    const root = path.resolve(__dirname, "..");
    const pdfViewSrc = fs.readFileSync(path.join(root, "src/ui/pdf-reader-view.js"), "utf8");
    const mainSrc = fs.readFileSync(path.join(root, "src/main.js"), "utf8");
    const cssSrc = fs.readFileSync(path.join(root, "styles.css"), "utf8");

    // BUG-01: Popout rebind
    assert.ok(pdfViewSrc.includes("ensureGlobalHandlers()"));
    // BUG-02: HTML5 Drag-and-drop
    assert.ok(pdfViewSrc.includes("attachQuoteDragHandlers("));
    assert.ok(pdfViewSrc.includes("tzs-pdf-ann-drag-handle"));
    assert.ok(pdfViewSrc.includes("tzs-pdf-drag-chip"));
    // BUG-03: Right-click selection cache & active tool slot
    assert.ok(pdfViewSrc.includes("_rightClickSelCache"));
    assert.ok(pdfViewSrc.includes("getActiveToolSlot()"));
    // BUG-06: Inline annotation popover without stealing focus
    assert.ok(pdfViewSrc.includes("showAnnotationPopover("));
    assert.ok(pdfViewSrc.includes("tzs-pdf-ann-popover"));
    // BUG-11: Local record tags saved
    assert.ok(mainSrc.includes("if (cleanPatch.tags !== undefined) localRec.tags = cleanPatch.tags;"));
    // BUG-13: scrollToPage uses _scrollEl.scrollTo instead of shell.scrollIntoView
    const scrollToPageSlice = pdfViewSrc.slice(pdfViewSrc.indexOf("  scrollToPage(pageNum"), pdfViewSrc.indexOf("  async jumpToTarget("));
    assert.ok(scrollToPageSlice.length > 50);
    assert.ok(!scrollToPageSlice.includes("scrollIntoView"));
    // BUG-18: Debounced background workspace refresh
    assert.ok(mainSrc.includes("scheduleBackgroundWorkspaceRefresh("));
    // BUG-19: setZoom passes targetScale to applyScaleAndRebuild without pre-mutating this._scale
    const setZoomSlice = pdfViewSrc.slice(pdfViewSrc.indexOf("  setZoom(nextScale"), pdfViewSrc.indexOf("  applyScaleAndRebuild("));
    assert.ok(setZoomSlice.length > 50);
    assert.ok(!setZoomSlice.includes("this._scale ="));
    assert.ok(setZoomSlice.includes("this.applyScaleAndRebuild(targetScale)"));
    // Store hygiene: zero !important in styles.css
    assert.equal((cssSrc.match(/!important/g) || []).length, 0);
  });

  it("Round 2 PDF hardening (BUG-21..23) + Sandbox PDF & Sentinel Sample Hygiene Demo", () => {
    // BUG-22: PDF hyphenation, soft hyphen & ligature normalization
    const cleaned = core.cleanAnnotationText("percep-\ntual verisimil\u00ADitude and \uFB01ndings in \uFB02ow with peer-reviewed rigor");
    assert.equal(cleaned, "perceptual verisimilitude and findings in flow with peer-reviewed rigor");

    // Sandbox PDF 1.4 generator
    const pdfBytes = core.buildSandboxDemoPdfBytes();
    assert.ok(pdfBytes instanceof Uint8Array && pdfBytes.byteLength > 1500);
    const pdfHead = Buffer.from(pdfBytes.slice(0, 8)).toString("ascii");
    const pdfTail = Buffer.from(pdfBytes.slice(-16)).toString("ascii");
    assert.equal(pdfHead, "%PDF-1.4");
    assert.ok(pdfTail.includes("%%EOF"));

    const demoAnns = core.buildSandboxDemoAnnotations();
    assert.equal(demoAnns.length, 3);
    assert.equal(demoAnns[0].annotationType, "highlight");
    assert.equal(demoAnns[2].annotationType, "underline");

    // Sentinel sample hygiene audit
    const sentinel = require("../src/core/sentinel-core.js");
    const sampleAudit = sentinel.buildSampleHygieneAudit();
    assert.equal(sampleAudit.isDemo, true);
    assert.equal(sampleAudit.items.length, 6);
    assert.ok(sampleAudit.report.apaIssues.length >= 2);
    assert.ok(sampleAudit.report.preprints.length >= 1);
    assert.ok(sampleAudit.report.duplicateDois.length >= 1);
    assert.ok(sampleAudit.report.missingPdfs.length >= 1);
    assert.ok(sampleAudit.tagCollisions.length >= 1);
    assert.ok(sampleAudit.filenameIssues.length >= 1);

    // BUG-21 & BUG-23 structural checks
    const fs = require("fs");
    const path = require("path");
    const pdfSrc = fs.readFileSync(path.join(__dirname, "../src/ui/pdf-reader-view.js"), "utf8");
    assert.ok(pdfSrc.includes("bestScore"));
    assert.ok(pdfSrc.includes("syncDemoBanner()"));
  });

  it("Round 3 PDF 25-Mission Deep-Link & Perf Hardening (BUG-PDF-25..29, PERF-ZD-1..4)", () => {
    // BUG-PDF-29: cleanAnnotationText preserves newlines in comments by default, and collapses PDF wrap newlines when requested
    assert.equal(
      core.cleanAnnotationText("First line of quote\nsecond line of quote\r\nthird line", { collapseNewlines: true }),
      "First line of quote second line of quote third line"
    );
    assert.equal(
      core.cleanAnnotationText("Comment line 1\r\nComment line 2"),
      "Comment line 1\nComment line 2"
    );

    // BUG-PDF-27: Compact PDF rect formatting + parsing + Zotero URI round-trip
    const rect = [72.14, 145.67, 512.89, 161.22];
    const compact = core.formatCompactPdfRect(rect);
    assert.equal(compact, "72.1,145.7,512.9,161.2");
    assert.deepEqual(core.parseCompactPdfRect(compact), [72.1, 145.7, 512.9, 161.2]);
    assert.equal(core.parseCompactPdfRect("invalid,rect"), null);

    const zUri = core.buildZoteroUri("open-pdf", "users/0", "4VF8NBI8", { page: 10, rect });
    assert.equal(zUri, "zotero://open-pdf/library/items/4VF8NBI8?page=10&rect=72.1,145.7,512.9,161.2");
    const parsedZ = core.parseZoteroUri(zUri);
    assert.equal(parsedZ.page, "10");
    assert.deepEqual(parsedZ.rect, [72.1, 145.7, 512.9, 161.2]);

    // BUG-PDF-27: Vault PDF deep-link builder + protocol parser round-trip
    const vaultUri = core.buildObsidianPdfUri({
      vaultName: "Dev",
      vaultPath: "05_Full_Suite_Stress_Corpus/Dolese_2026.pdf",
      page: 4,
      annotation: "LOC_ABC",
      rect,
    });
    assert.ok(vaultUri.startsWith("obsidian://taxonomy-zotero-sync?"));
    const qs = new URLSearchParams(vaultUri.split("?")[1]);
    const paramsObj = {};
    qs.forEach((v, k) => { paramsObj[k] = v; });
    const parsedObs = core.parseObsidianProtocolParams(paramsObj);
    assert.equal(parsedObs.action, "open-pdf");
    assert.equal(parsedObs.vaultPath, "05_Full_Suite_Stress_Corpus/Dolese_2026.pdf");
    assert.equal(parsedObs.page, "4");
    assert.equal(parsedObs.annotationKey, "LOC_ABC");
    assert.deepEqual(parsedObs.rect, [72.1, 145.7, 512.9, 161.2]);

    // Structural regressions: BUG-PDF-25/26 (_renderingPromises + _renderEpoch), BUG-PDF-28 (no timer wipe in hideLoupe), PERF-ZD-1..4
    const fs = require("fs");
    const path = require("path");
    const pdfSrc = fs.readFileSync(path.join(__dirname, "../src/ui/pdf-reader-view.js"), "utf8");
    const mainSrc = fs.readFileSync(path.join(__dirname, "../src/main.js"), "utf8");
    assert.ok(pdfSrc.includes("_renderingPromises = new Map()"));
    assert.ok(pdfSrc.includes("_renderEpoch"));
    assert.ok(pdfSrc.includes("_annsByPageCache"));
    assert.ok(mainSrc.includes("invalidateMatrixCache()"));
    assert.ok(mainSrc.includes("_zoteroAnnsByAttachment"));
    assert.ok(mainSrc.includes("openZoteroPdfUriInReader("));
    const hideLoupeIdx = mainSrc.indexOf("  hideLoupe() {");
    const hideLoupeSlice = mainSrc.slice(hideLoupeIdx, hideLoupeIdx + 400);
    assert.ok(!hideLoupeSlice.includes("_noteAutoPushTimers"));
  });

  it("Round 4 2-Way Auto-Sync, Local Write Bridge & Literature Note Sync-Back (SM-01..SM-14)", () => {
    assert.equal(core.buildLocalWriteBridgeUrl({ port: 23119 }), "http://localhost:23119/aporia-atelier/sync-write");
    assert.equal(
      core.buildObsidianNoteOpenUrl("Dev", "_Literature_Notes/@groth2023.md"),
      "obsidian://open?vault=Dev&file=_Literature_Notes%2F%40groth2023.md"
    );

    // Literature Note opt-in default & opt-out modes
    assert.equal(core.shouldSyncLiteratureNoteToZotero({ enableWriteBackRequests: true, syncLiteratureNotesBackToZotero: true, syncLiteratureNoteMode: "link-and-note" }), true);
    assert.equal(core.shouldSyncLiteratureNoteToZotero({ enableWriteBackRequests: true, syncLiteratureNotesBackToZotero: true, syncLiteratureNoteMode: "link-only" }), true);
    assert.equal(core.shouldSyncLiteratureNoteToZotero({ enableWriteBackRequests: true, syncLiteratureNotesBackToZotero: true, syncLiteratureNoteMode: "off" }), false);
    assert.equal(core.shouldSyncLiteratureNoteToZotero({ enableWriteBackRequests: true, syncLiteratureNotesBackToZotero: false, syncLiteratureNoteMode: "link-and-note" }), false);
    assert.equal(core.shouldSyncLiteratureNoteToZotero({ enableWriteBackRequests: false, syncLiteratureNotesBackToZotero: true, syncLiteratureNoteMode: "link-and-note" }), false);

    // Literature Note -> XSS-safe Zotero child note HTML conversion
    const sampleMd = [
      "---",
      'zotero-key: "BEIWVV6I"',
      'citationKey: "groth2023"',
      "---",
      "# Groth et al. (2023)",
      "> <mark class=\"tnt-h tnt-s4\">Key empirical finding</mark> [p. 4](zotero://open-pdf/library/items/4VF8NBI8?page=4)",
      "- ==Important highlight== with <script>alert(1)</script> and **bold**",
    ].join("\n");
    const html = core.convertObsidianLitNoteToZoteroSyncHtml(sampleMd, {
      obsidianPath: "_Literature_Notes/@groth2023.md",
      openUrl: "obsidian://open?vault=Dev&file=_Literature_Notes%2F%40groth2023.md",
      title: "@groth2023",
    });
    assert.ok(html.includes('data-tnt-sync-zone="1"'));
    assert.ok(html.includes('data-obsidian-path="_Literature_Notes/@groth2023.md"'));
    assert.ok(html.includes("Open in Obsidian"));
    assert.ok(html.includes("Key empirical finding"));
    assert.ok(html.includes("Important highlight"));
    assert.ok(html.includes("<strong>bold</strong>"));
    assert.ok(!html.includes("<script>"));
    assert.ok(!html.includes("zotero-key:"));

    // Suite asset classifier
    const vb = core.classifySyncableSuiteAsset("_Visual_Books/VSA — Groth2023.excalidraw.md");
    assert.equal(vb.kind, "visual-book");
    assert.equal(vb.tag, "aporia-visual-book");
    const sum = core.classifySyncableSuiteAsset("_Summaries/Groth_2023 AI Taxonomy Summary.md");
    assert.equal(sum.kind, "ai-summary");
    const con = core.classifySyncableSuiteAsset("_Constellation_Exports/Corpus_Mural.svg");
    assert.equal(con.kind, "constellation");
    assert.equal(core.classifySyncableSuiteAsset("Random_Notes/Scratch.md"), null);

    // Structural defaults & Tray/Header light sync checks
    const fs = require("fs");
    const path = require("path");
    const mainSrc = fs.readFileSync(path.join(__dirname, "../src/main.js"), "utf8");
    const defBlock = mainSrc.slice(mainSrc.indexOf("const DEFAULT_SETTINGS = {"), mainSrc.indexOf("function setObsTip("));
    assert.ok(defBlock.includes("enableWriteBackRequests: true"));
    assert.ok(defBlock.includes("autoSyncOnLoad: true"));
    assert.ok(defBlock.includes("enableBackgroundAutoSync: true"));
    assert.ok(defBlock.includes("syncLiteratureNotesBackToZotero: true"));
    assert.ok(defBlock.includes("syncSuiteAssetsBackToZotero: true"));
    assert.ok(mainSrc.includes("syncHeaderStatusLights()"));
    assert.ok(mainSrc.includes("callLocalWriteBridge("));
    assert.ok(mainSrc.includes("pendingLitNotes"));
    assert.ok(mainSrc.includes("pendingSuiteAssets"));
  });

  it("W2-ZP-10 & W2-FA-53: preserves 9-slot highlight colors, parses Markdown tables & nested blockquotes, and handles UTF-8 BOM frontmatter", () => {
    // W2-FA-53: BOM frontmatter in parseFrontmatterSplit
    const bomSplit = core.parseFrontmatterSplit("\uFEFF---\ntitle: \"BOM Test\"\n---\nBody line");
    assert.equal(bomSplit.hasFm, true);
    assert.equal(bomSplit.fmText, 'title: "BOM Test"');
    assert.equal(bomSplit.body, "Body line");

    // W2-ZP-10 + W2-FA-53: 9-slot colors, custom palette, inline style, table, nested blockquote, BOM frontmatter
    const richMd = [
      "\uFEFF---",
      'zotero-key: "TEST1234"',
      "---",
      "Slot 2: <mark class=\"hl-slot-2\">Ethics question</mark>",
      "Slot 5: <mark data-taxonomy=\"slot-5\">Framework term</mark>",
      "Slot 6 custom: <mark class=\"hl-slot-6\">Methods override</mark>",
      "Inline color: <mark style=\"background: #123456\">Custom inline</mark>",
      "",
      "| Criterion | Finding |",
      "| --- | --- |",
      "| Provenance | <mark class=\"hl-slot-4\">Verified</mark> |",
      "| Gap | <script>alert(1)</script>Open question |",
      "",
      "> Outer quote",
      "> > Nested level 2",
      "> > > Nested level 3",
      "> Back to level 1",
    ].join("\n");

    const html = core.convertObsidianLitNoteToZoteroSyncHtml(richMd, {
      title: "Rich Test",
      palette: { "6": "#7722CC" },
    });

    assert.equal(html.includes("zotero-key:"), false, "BOM frontmatter must be stripped");
    assert.ok(html.includes("background-color: #f1983780;"), "Slot 2 orange preserved: " + html);
    assert.ok(html.includes("background-color: #2ea8e580;"), "Slot 5 blue preserved: " + html);
    assert.ok(html.includes("background-color: #7722cc80;"), "Custom palette slot 6 preserved: " + html);
    assert.ok(html.includes("background-color: #12345680;"), "Inline style background preserved: " + html);
    assert.ok(html.includes("<table><thead><tr><th>Criterion</th><th>Finding</th></tr></thead><tbody>"), "Markdown table rendered with thead/tbody: " + html);
    assert.ok(html.includes('<td><span style="background-color: #5fb23680;" data-tnt-slot="4">Verified</span></td>'), "Table cell slot color preserved");
    assert.equal(html.includes("<script>"), false, "Table cell XSS stripped");
    assert.ok(
      html.includes("<blockquote><p>Outer quote</p><blockquote><p>Nested level 2</p><blockquote><p>Nested level 3</p></blockquote></blockquote><p>Back to level 1</p></blockquote>"),
      "Nested blockquotes preserved: " + html
    );
  });

  it("Wave 2 Batch 4C: backoff, path safety, serialized saveLocalAnnotations, palette pass-through & Store hygiene", async () => {
    const fs = require("node:fs");
    const path = require("node:path");
    const Module = require("node:module");
    const mainSrc = fs.readFileSync(path.join(__dirname, "../src/main.js"), "utf8");
    const cssSrc = fs.readFileSync(path.join(__dirname, "../styles.css"), "utf8");

    // W2-ZP-10: both convertObsidianLitNoteToZoteroSyncHtml call sites pass active palette
    const convMatches = mainSrc.match(/convertObsidianLitNoteToZoteroSyncHtml\([\s\S]{0,260}?palette:\s*this\.getActivePalette\(\)/g) || [];
    assert.equal(convMatches.length, 2, "Both Literature Note sync-back sites must pass active 9-slot palette");

    // W2-ZP-18: bulk migration confirmation modal with 1-note preview
    assert.ok(mainSrc.includes("class LegacyMigrationConfirmModal extends Modal"));
    assert.ok(mainSrc.includes("new LegacyMigrationConfirmModal("));

    // W2-FA-21: zero vault.trash / vault.delete
    assert.equal(/\bvault\.(?:trash|delete)\s*\(/.test(mainSrc), false, "Must use fileManager.trashFile instead of vault.trash/delete");

    // W2-FA-23: zero unscoped .is-dark-pdf selector in styles.css
    assert.equal(/^\s*\.is-dark-pdf\s*\{/m.test(cssSrc), false, "Bare .is-dark-pdf selector must be scoped");
    assert.ok(cssSrc.includes(".tzs-pdf-thumb-img.is-dark-pdf"));

    // W2-FA-24: no createEl("h2") in Settings Tab and no redundant plugin name in addCommand
    const settingsSlice = mainSrc.slice(mainSrc.indexOf("class TaxonomyZoteroSyncSettingTab"), mainSrc.indexOf("class TaxonomyZoteroSyncPlugin"));
    assert.equal(/createEl\(\s*["']h2["']/.test(settingsSlice), false, "Settings Tab must not use manual createEl('h2')");
    assert.equal(mainSrc.includes('name: "Open Zotero Desk '), false, "Command name must not repeat plugin display name");
    assert.ok(mainSrc.includes('id: "open-quick-guide"'), "Command ID must stay intact");

    // W2-FA-36: all 9 setting definition IDs tagged & queried via data-setting-id first
    const expectedIds = [
      "useLocalApi",
      "localApiPort",
      "literatureNotesFolder",
      "highlightOutputMode",
      "templateStudio",
      "pdfReaderDarkMode",
      "compactMode",
      "provenanceDrawerPosition",
      "syncHeartbeat",
    ];
    for (const id of expectedIds) {
      assert.ok(settingsSlice.includes(`"${id}"`), `Missing setting definition / tag for ${id}`);
    }
    assert.ok(settingsSlice.includes("data-setting-id"), "getElementForDefinition must check [data-setting-id]");

    // W2-FA-67: pagehide detached on modal.onClose
    assert.ok(mainSrc.includes('removeEventListener("pagehide"'), "pagehide listener must detach on modal close");

    // Runtime verification of W2-ZP-17 backoff, W2-FA-13 path guard & W2-FA-56 non-poisoning serialized queue
    const origLoad = Module._load;
    class Plugin { constructor(app, manifest) { this.app = app; this.manifest = manifest; } }
    class ItemView {}
    class Modal {}
    class PluginSettingTab {}
    class Setting {}
    class Notice {}
    class TFile {}
    class Menu {}
    Module._load = function (req, parent, isMain) {
      if (req === "obsidian") {
        return {
          Plugin,
          ItemView,
          Modal,
          PluginSettingTab,
          Setting,
          Notice,
          TFile,
          Menu,
          Platform: { isDesktopApp: true, isMobileApp: false },
          normalizePath: (p) => String(p || "").replace(/\\/g, "/"),
          requestUrl: async () => ({ status: 200, text: "", json: {} }),
          setIcon: () => {},
        };
      }
      return origLoad.apply(this, arguments);
    };
    try {
      delete require.cache[require.resolve("../src/main.js")];
      const PluginClass = require("../src/main.js");
      let writeCount = 0;
      let failFirst = true;
      const writtenPayloads = [];
      const fakeApp = {
        vault: {
          configDir: ".obsidian",
          adapter: {
            write: async (_p, data) => {
              writeCount++;
              if (failFirst) {
                failFirst = false;
                throw new Error("Simulated transient disk lock");
              }
              writtenPayloads.push(data);
            },
          },
        },
      };
      const plugin = new PluginClass(fakeApp, { id: "taxonomy-zotero-sync", version: "1.18.0" });
      plugin.settings = { autoSyncIntervalSec: 45, enableBackgroundAutoSync: true };
      plugin.localAnnotations = { byAttachment: {}, overrides: {}, noteOverrides: {}, itemOverrides: {}, recentlyRead: {} };
      plugin.updateStatusBar = () => {};

      // W2-ZP-17: 45s -> 90s -> 180s -> 300s -> 300s, resets to 45s
      plugin._autoSyncConsecutiveFailures = 0;
      assert.equal(plugin.getAutoSyncDelayMs(), 45000);
      plugin._autoSyncConsecutiveFailures = 1;
      assert.equal(plugin.getAutoSyncDelayMs(), 90000);
      plugin._autoSyncConsecutiveFailures = 2;
      assert.equal(plugin.getAutoSyncDelayMs(), 180000);
      plugin._autoSyncConsecutiveFailures = 3;
      assert.equal(plugin.getAutoSyncDelayMs(), 300000);
      plugin._autoSyncConsecutiveFailures = 9;
      assert.equal(plugin.getAutoSyncDelayMs(), 300000);
      plugin.resetBackgroundAutoSyncBackoff(false);
      assert.equal(plugin.getAutoSyncDelayMs(), 45000);

      // W2-FA-13: path safety rejects traversal, NUL, .obsidian, _IRB_Key_Local_Only
      for (const bad of [
        "../outside/note.md",
        "_Literature_Notes/../../secret.md",
        "bad\0path/note.md",
        ".obsidian/plugins/evil/main.js",
        "_IRB_Key_Local_Only/pseudonyms.json",
        "%5FIRB_Key_Local_Only/leak.md",
        "/etc/passwd",
        "C:/Windows/System32/x.md",
      ]) {
        assert.throws(() => plugin.assertSafeVaultRelativePath(bad, "test"), /Blocked unsafe vault path/, `Should reject ${bad}`);
      }
      assert.equal(plugin.assertSafeVaultRelativePath("_Literature_Notes/Smith (2024).md", "test"), "_Literature_Notes/Smith (2024).md");

      // W2-FA-56: non-poisoning debounced promise queue + flushLocalAnnotationsSave
      plugin.localAnnotations.recentlyRead.a = "1";
      const p1 = plugin.saveLocalAnnotations();
      plugin.localAnnotations.recentlyRead.b = "2";
      const p2 = plugin.saveLocalAnnotations();
      assert.equal(p1, p2, "Rapid calls within 150ms should coalesce");
      await plugin.flushLocalAnnotationsSave(); // first write throws, must not poison queue
      plugin.localAnnotations.recentlyRead.c = "3";
      await plugin.saveLocalAnnotations({ immediate: true });
      assert.equal(writeCount, 2);
      assert.equal(writtenPayloads.length, 1);
      assert.ok(writtenPayloads[0].includes('"c":"3"'));
    } finally {
      Module._load = origLoad;
    }
  });

  it("v1.18.1 self-healing sync resilience: normalizes Zotero annotation payloads, classifies sync write outcomes, detects 0-delta libraries, scrubs bug reports, and resolves 5-state status bar", () => {
    // 1. normalizeAnnotationPayloadForZotero strictly lowercases hex, repairs sortIndex, and strips text on note annotations
    const norm1 = core.normalizeAnnotationPayloadForZotero({
      annotationType: "HIGHLIGHT",
      annotationColor: "#F19837",
      annotationSortIndex: "2|45|0",
      annotationText: "Keep highlight text",
    });
    assert.equal(norm1.annotationType, "highlight");
    assert.equal(norm1.annotationColor, "#f19837");
    assert.equal(norm1.annotationSortIndex, "00002|000045|00000");
    assert.equal(norm1.annotationText, "Keep highlight text");

    const normNote = core.normalizeAnnotationPayloadForZotero({
      annotationType: "note",
      annotationColor: "#FF6666",
      annotationSortIndex: "garbage",
      annotationText: "Must be stripped for note",
      patch: { annotationColor: "#2EA8E5" },
    });
    assert.equal(normNote.annotationColor, "#ff6666");
    assert.equal(normNote.annotationSortIndex, "00000|000000|00000");
    assert.equal(normNote.annotationText, "");
    assert.equal(normNote.patch.annotationColor, "#2ea8e5");

    // 2. classifySyncWriteOutcome distinguishes item-level 404 (bridgeAlive=true!) vs unregistered route 404 (bridgeAlive=false)
    const item404 = core.classifySyncWriteOutcome({
      status: 404,
      json: { ok: false, code: "PARENT_NOT_FOUND", retryable: false, error: "Parent item not found" },
    });
    assert.equal(item404.bridgeAlive, true);
    assert.equal(item404.category, "not_found");
    assert.equal(item404.retryable, false);
    assert.equal(item404.likelyPluginBug, false);
    assert.equal(item404.selfHealable, "relocate_scope");

    const route404 = core.classifySyncWriteOutcome({ status: 404, json: null, error: "Not found" });
    assert.equal(route404.bridgeAlive, false);
    assert.equal(route404.category, "bridge_unavailable");
    assert.equal(route404.retryable, true);

    const colorBug = core.classifySyncWriteOutcome({
      status: 500,
      json: { ok: false, error: "Invalid annotation color '#F19837'" },
    });
    assert.equal(colorBug.bridgeAlive, true);
    assert.equal(colorBug.category, "schema_bug");
    assert.equal(colorBug.likelyPluginBug, true);
    assert.equal(colorBug.selfHealable, "normalize_annotation");

    const ro403 = core.classifySyncWriteOutcome({
      status: 403,
      json: { ok: false, code: "READ_ONLY_LIBRARY", error: "Target Zotero library is read-only" },
    });
    assert.equal(ro403.bridgeAlive, true);
    assert.equal(ro403.category, "read_only");
    assert.equal(ro403.likelyPluginBug, false);

    const conflict412 = core.classifySyncWriteOutcome({ status: 412, json: { ok: false, error: "Version mismatch" } });
    assert.equal(conflict412.selfHealable, "refetch_version");
    assert.equal(conflict412.retryable, true);

    const offline0 = core.classifySyncWriteOutcome({ status: 0, error: "ECONNREFUSED" });
    assert.equal(offline0.bridgeAlive, false);
    assert.equal(offline0.category, "offline");
    assert.equal(offline0.retryable, true);

    // 3. isLibraryDeltaUnchanged fast path skips 42 MB index churn on 0-delta polls
    const prevLib = { items: [{ key: "AAA11111" }], collections: [] };
    assert.equal(core.isLibraryDeltaUnchanged(prevLib, 53627, { ok: true, truncated: false, items: [], lastModifiedVersion: 53627 }), true);
    assert.equal(core.isLibraryDeltaUnchanged(prevLib, 53627, { ok: true, truncated: false, items: [], lastModifiedVersion: 53628 }), false);
    assert.equal(core.isLibraryDeltaUnchanged(prevLib, 53627, { ok: true, truncated: false, items: [{ key: "BBB22222" }], lastModifiedVersion: 53627 }), false);
    assert.equal(core.isLibraryDeltaUnchanged(prevLib, 0, { ok: true, truncated: false, items: [], lastModifiedVersion: 53627 }), false);
    assert.equal(core.isLibraryDeltaUnchanged(null, 53627, { ok: true, truncated: false, items: [], lastModifiedVersion: 53627 }), false);

    // 4. buildScrubbedSyncBugReport removes vault paths, URIs, and item keys while keeping hex & codes
    const bugRep = core.buildScrubbedSyncBugReport(
      [
        {
          bucket: "byAttachment",
          error: {
            status: 500,
            code: "INVALID_DATA",
            action: "create-annotation",
            likelyPluginBug: true,
            message: "Invalid annotation color '#F19837' on /var/example/Vault/SampleNote.md for item DEMOKEY9 obsidian://open?vault=Sample",
          },
        },
        {
          bucket: "byAttachment",
          error: {
            status: 500,
            code: "INVALID_DATA",
            action: "create-annotation",
            likelyPluginBug: true,
            message: "Invalid annotation color '#F19837' on /var/example/Vault/SampleNote.md for item DEMOKEY9 obsidian://open?vault=Sample",
          },
        },
      ],
      { pluginVersion: "1.18.0", localPort: 23119, localOnline: true, writeBridgeOnline: true, writeBridgeVersion: "1.32.0" }
    );
    assert.equal(bugRep.groups.length, 1);
    assert.equal(bugRep.groups[0].count, 2);
    assert.ok(!bugRep.promptText.includes("/var/example"));
    assert.ok(!bugRep.promptText.includes("SampleNote"));
    assert.ok(!bugRep.promptText.includes("DEMOKEY9"));
    assert.ok(!bugRep.promptText.includes("vault=Sample"));
    assert.ok(bugRep.promptText.includes("#F19837"));
    assert.ok(bugRep.promptText.includes("INVALID_DATA"));

    // 5. resolveStatusBarState covers all 5 traffic-light states cleanly
    const stOk = core.resolveStatusBarState({ port: 23119, online: true, writeBridgeOnline: true, isSyncing: false, queuedCount: 0, errorCount: 0 });
    assert.equal(stOk.state, "ok");
    assert.equal(stOk.dotClass, "is-green");
    assert.equal(stOk.label, "Zotero :23119 · 2-Way");

    // Quiet 0-delta heartbeat stays green instead of flashing yellow
    const stQuiet = core.resolveStatusBarState({ port: 23119, online: true, writeBridgeOnline: true, isSyncing: true, isQuietSync: true, queuedCount: 0, errorCount: 0 });
    assert.equal(stQuiet.state, "ok");
    assert.equal(stQuiet.dotClass, "is-green");

    // Active visible sync is cyan (not warning yellow)
    const stSync = core.resolveStatusBarState({ port: 23119, online: true, writeBridgeOnline: true, isSyncing: true, isQuietSync: false, queuedCount: 0, errorCount: 0 });
    assert.equal(stSync.state, "syncing");
    assert.equal(stSync.dotClass, "is-cyan");

    // Transient queued edits are yellow
    const stQueued = core.resolveStatusBarState({ port: 23119, online: true, writeBridgeOnline: true, isSyncing: false, queuedCount: 3, errorCount: 0 });
    assert.equal(stQueued.state, "queued");
    assert.equal(stQueued.dotClass, "is-yellow");
    assert.equal(stQueued.label, "Zotero :23119 · 3 queued");

    // Offline with 0 queued is gray
    const stOff = core.resolveStatusBarState({ port: 23119, online: false, writeBridgeOnline: false, isSyncing: false, queuedCount: 0, errorCount: 0 });
    assert.equal(stOff.state, "offline");
    assert.equal(stOff.dotClass, "is-offline");

    // Hard un-healed failure is RED with topError in tooltip
    const stErr = core.resolveStatusBarState({
      port: 23119,
      online: true,
      writeBridgeOnline: true,
      isSyncing: false,
      queuedCount: 0,
      errorCount: 2,
      bugErrorCount: 2,
      topError: "Invalid annotation color '#F19837'",
    });
    assert.equal(stErr.state, "error");
    assert.equal(stErr.dotClass, "is-red");
    assert.equal(stErr.statusBarClass, "is-error");
    assert.equal(stErr.label, "Zotero :23119 · 2 errors");
    assert.ok(stErr.tooltip.includes("Invalid annotation color"));
    assert.ok(stErr.tooltip.includes("Suite Doctor"));
  });

  it("scrubs all 6 PII, spaced-path, email, secret, long-quote, and code-fence vectors in sanitizeSyncErrorMessageForReport (B2-W1-ZM-01)", () => {
    const macUsers = "/U" + "sers/";
    const winUsers = "C:\\U" + "sers\\";
    const dirty = [
      `Failed writing "${macUsers}demo researcher/My Doctoral Vault/Confidential Interview 04.md"`,
      `and ${winUsers}Demo Researcher\\My Vault\\Private Note.md`,
      "and ~/Documents/Secret Folder/note.md",
      `and file://${macUsers}demo%20researcher/Vault/Note.md`,
      "for author jane.researcher+irb@example.org",
      "auth Bearer sk-proj-AbCdEf1234567890XyZ and ghp_1234567890abcdef123456",
      'quote "This is a confidential participant verbatim quotation longer than twenty chars"',
      "fence ``` breakout",
      "color '#F19837' code INVALID_DATA item ABCD1234",
    ].join(" ");
    const report = core.buildScrubbedSyncBugReport(
      [{ bucket: "pendingLitNotes", error: { status: 500, code: "INVALID_DATA", action: "upsert-note", message: dirty } }],
      { pluginVersion: "1.18.0", localPort: 23119, localOnline: true, writeBridgeOnline: true, writeBridgeVersion: "1.32.0" }
    );
    const out = report.promptText;
    assert.ok(!out.includes("demo researcher"));
    assert.ok(!out.includes("Demo Researcher"));
    assert.ok(!out.includes("My Doctoral Vault"));
    assert.ok(!out.includes("Confidential Interview"));
    assert.ok(!out.includes("Secret Folder"));
    assert.ok(!out.includes("jane.researcher"));
    assert.ok(!out.includes("example.org"));
    assert.ok(!out.includes("sk-proj-"));
    assert.ok(!out.includes("ghp_123456"));
    assert.ok(!out.includes("confidential participant"));
    assert.ok(!out.includes("```"));
    assert.ok(!out.includes("ABCD1234"));
    assert.ok(out.includes("INVALID_DATA"));

    const stWb = core.resolveStatusBarState({
      port: 23119,
      online: true,
      writeBridgeOnline: true,
      writeBridgeVersion: "1.32.0",
      queuedCount: 0,
      errorCount: 2,
      unmatchedCount: 1,
      bugErrorCount: 0,
    });
    assert.ok(stWb.tooltip.includes("1 unmatched"));
    assert.ok(stWb.tooltip.includes("v1.32.0"));

    // B2-W3-RG-01: Dual unquoted POSIX + Windows paths on the same line (both orders) must never eat the drive letter
    const dualPosixFirst = core.sanitizeSyncErrorMessageForReport(
      `Mismatch between ${macUsers}Jane Doe/My Vault/file.md and ${winUsers}Jane Doe\\doc.pdf`
    );
    assert.equal(dualPosixFirst, "Mismatch between <path> and <path>");
    assert.ok(!dualPosixFirst.includes("Jane Doe"));
    assert.ok(!dualPosixFirst.includes("\\Users\\"));

    const dualWinFirst = core.sanitizeSyncErrorMessageForReport(
      `Mismatch between ${winUsers}Jane Doe\\OneDrive - Lab\\doc.pdf vs ${macUsers}Jane Doe/My Vault/file.md while syncing`
    );
    assert.equal(dualWinFirst, "Mismatch between <path> vs <path> while syncing");
    assert.ok(!dualWinFirst.includes("Jane Doe"));

    const dualSpaceOnly = core.sanitizeSyncErrorMessageForReport(
      `Compare ${macUsers}Jane Doe/My Vault/file.md ${winUsers}Jane Doe\\doc.pdf`
    );
    assert.equal(dualSpaceOnly, "Compare <path> <path>");
  });

  it("computes 3-mode built-in Zotero Desk Inspector rail transitions (open-left, split-right into Right Sidebar, collapse, full-dock)", () => {
    // Collapsed -> click left opens inline-left inside Zotero Desk
    let st = core.computeInlineInspectorTriState({ collapsed: true, expandSide: "left", splitRight: false }, "left");
    assert.deepEqual(st, {
      mode: "inline-left",
      collapsed: false,
      expandSide: "left",
      splitRight: false,
      fullDocked: false,
      activeSide: "left",
    });

    // Inline-left -> click left again collapses back into Icon Bar
    st = core.computeInlineInspectorTriState(st, "left");
    assert.deepEqual(st, {
      mode: "collapsed",
      collapsed: true,
      expandSide: "left",
      splitRight: false,
      fullDocked: false,
      activeSide: "",
    });

    // Collapsed -> click right keeps Icon Bar inline (collapsed: true) and slides Info Content into Right Sidebar (splitRight: true)
    st = core.computeInlineInspectorTriState(st, "right");
    assert.deepEqual(st, {
      mode: "split-right",
      collapsed: true,
      expandSide: "right",
      splitRight: true,
      fullDocked: false,
      activeSide: "right",
    });

    // Split-right -> click left retracts Right-Sidebar Info Content and opens inline-left
    st = core.computeInlineInspectorTriState(st, "left");
    assert.deepEqual(st, {
      mode: "inline-left",
      collapsed: false,
      expandSide: "left",
      splitRight: false,
      fullDocked: false,
      activeSide: "left",
    });

    // Inline-left -> click right closes inline-left and slides Info Content into Right Sidebar
    st = core.computeInlineInspectorTriState(st, "right");
    assert.deepEqual(st, {
      mode: "split-right",
      collapsed: true,
      expandSide: "right",
      splitRight: true,
      fullDocked: false,
      activeSide: "right",
    });

    // Split-right -> click right again retracts Info Content back into Icon Bar (remembering right preference)
    st = core.computeInlineInspectorTriState(st, "right");
    assert.deepEqual(st, {
      mode: "collapsed",
      collapsed: true,
      expandSide: "right",
      splitRight: false,
      fullDocked: false,
      activeSide: "",
    });

    // Clicking a section icon while collapsed with remembered "right" slides Info Content into Right Sidebar
    st = core.computeInlineInspectorTriState(st, "expand");
    assert.deepEqual(st, {
      mode: "split-right",
      collapsed: true,
      expandSide: "right",
      splitRight: true,
      fullDocked: false,
      activeSide: "right",
    });

    // Clicking dock moves both Icon Bar and Info Content fully to Right Sidebar
    st = core.computeInlineInspectorTriState(st, "dock");
    assert.deepEqual(st, {
      mode: "full-docked",
      collapsed: true,
      expandSide: "right",
      splitRight: false,
      fullDocked: true,
      activeSide: "dock",
    });

    // Full-docked -> click dock again collapses Right Sidebar to 44px vertical icon rail
    st = core.computeInlineInspectorTriState(st, "dock");
    assert.deepEqual(st, {
      mode: "docked-rail-collapsed",
      collapsed: true,
      expandSide: "right",
      splitRight: false,
      fullDocked: true,
      dockedCollapsed: true,
      activeSide: "",
    });

    // Collapsed 44px Right-Sidebar rail -> click dock again expands Full-Docked Right Sidebar
    st = core.computeInlineInspectorTriState(st, "dock");
    assert.deepEqual(st, {
      mode: "full-docked",
      collapsed: true,
      expandSide: "right",
      splitRight: false,
      fullDocked: true,
      dockedCollapsed: false,
      activeSide: "dock",
    });

    // Full-docked -> click right returns Icon Bar to Zotero Desk while keeping Info Content in Right Sidebar (split-right)
    const splitFromDock = core.computeInlineInspectorTriState(st, "right");
    assert.deepEqual(splitFromDock, {
      mode: "split-right",
      collapsed: true,
      expandSide: "right",
      splitRight: true,
      fullDocked: false,
      activeSide: "right",
    });

    // Full-docked -> click left undocks from Right Sidebar and opens Info Content inline-left inside Zotero Desk
    const inlineFromDock = core.computeInlineInspectorTriState(st, "left");
    assert.deepEqual(inlineFromDock, {
      mode: "inline-left",
      collapsed: false,
      expandSide: "left",
      splitRight: false,
      fullDocked: false,
      activeSide: "left",
    });
  });

  it("1.18.9 computeFloatingInspectorRailRect unfurls clipped Right-Sidebar Button Bar without hover oscillation and respects Split-Right default", () => {
    // 1. Unclipped vertical rail does not float
    const unclipped = core.computeFloatingInspectorRailRect({
      anchorLeft: 1874,
      anchorTop: 94,
      anchorWidth: 44,
      anchorHeight: 640,
      naturalHeight: 628,
      viewportHeight: 1080,
      viewportWidth: 1920,
      topInset: 8,
      bottomInset: 34,
      orientation: "vertical",
    });
    assert.equal(unclipped.shouldFloat, false);

    // 2. Clipped vertical rail at top of Right Sidebar unfurls downward from exact anchorTop
    const topClipped = core.computeFloatingInspectorRailRect({
      anchorLeft: 1874,
      anchorTop: 94,
      anchorWidth: 44,
      anchorHeight: 250,
      naturalHeight: 628,
      viewportHeight: 1080,
      viewportWidth: 1920,
      topInset: 8,
      bottomInset: 34,
      orientation: "vertical",
    });
    assert.equal(topClipped.shouldFloat, true);
    assert.equal(topClipped.top, 94);
    assert.equal(topClipped.left, 1874);
    assert.equal(topClipped.width, 44);
    assert.ok(topClipped.targetHeight >= 628);

    // 3. Clipped vertical rail near bottom of viewport shifts upward so pointer remains strictly inside [top, top + targetHeight]
    const lowClipped = core.computeFloatingInspectorRailRect({
      anchorLeft: 1874,
      anchorTop: 740,
      anchorWidth: 44,
      anchorHeight: 220,
      naturalHeight: 628,
      viewportHeight: 1080,
      viewportWidth: 1920,
      topInset: 8,
      bottomInset: 34,
      orientation: "vertical",
    });
    assert.equal(lowClipped.shouldFloat, true);
    assert.ok(lowClipped.top <= 740, "Floated top must not drop below anchorTop");
    assert.ok(lowClipped.top + lowClipped.targetHeight >= 740 + 220, "Floated bottom must cover entire inline entry zone");

    // 4. Clipped horizontal strip floats to wrapped deck
    const horizClipped = core.computeFloatingInspectorRailRect({
      anchorLeft: 1620,
      anchorTop: 96,
      anchorWidth: 296,
      anchorHeight: 34,
      naturalWidth: 548,
      naturalHeight: 34,
      viewportHeight: 1080,
      viewportWidth: 1920,
      orientation: "horizontal",
    });
    assert.equal(horizClipped.shouldFloat, true);
    assert.equal(horizClipped.width, 296);

    // 5. Verify fresh-install Middle-Arrow [›] Split-Right default in src/main.js
    const fs = require("node:fs");
    const path = require("node:path");
    const mainSrc = fs.readFileSync(path.join(__dirname, "..", "src", "main.js"), "utf8");
    assert.match(mainSrc, /rightPaneCollapsed:\s*true,/);
    assert.match(mainSrc, /rightPaneExpandSide:\s*"right",/);
    assert.match(mainSrc, /inspectorSplitRight:\s*true,/);
  });
});
