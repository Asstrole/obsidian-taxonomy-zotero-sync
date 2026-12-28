"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const core = require("../src/core/zotero-sync-core.js");
const templateCore = require("../src/core/template-core.js");

test("Zotero 11 Parity — D4 Extended Historical, BCE, Range, Circa, Quoted & Original Date (1890/2020)", () => {
  // Standard ISO & YYYY-MM must remain untouched
  assert.equal(core.extractYear("2024-05-18"), "2024");
  assert.equal(core.extractYear("2024-05"), "2024");

  // Pre-1500 & historical CE
  assert.equal(core.extractYear("1215"), "1215");
  assert.equal(core.extractYear("79 CE"), "79 CE");
  assert.equal(core.parseExtendedZoteroDate("1215").sortYear, 1215);

  // BCE / BC dates with negative chronological sortYear & safe alphanumeric citekey token
  const bce = core.parseExtendedZoteroDate("429 BCE");
  assert.equal(bce.display, "429 BCE");
  assert.equal(bce.sortYear, -429);
  assert.equal(bce.citekeyToken, "429bce");
  assert.equal(core.resolveCitationKey({ creators: [{ lastName: "Sophocles" }], date: "429 BCE" }), "sophocles429bce");

  const bc = core.parseExtendedZoteroDate("44 B.C.");
  assert.equal(bc.display, "44 BC");
  assert.equal(bc.sortYear, -44);

  // Year ranges & approximate dates
  const rng = core.parseExtendedZoteroDate("1995-1996");
  assert.equal(rng.display, "1995–1996");
  assert.equal(rng.sortYear, 1995);
  assert.deepEqual(rng.years, [1995, 1996]);
  assert.equal(core.extractYear("1995–96"), "1995–96");
  assert.equal(core.extractYear("ca. 1995"), "ca. 1995");
  assert.equal(core.extractYear("c. 1850"), "ca. 1850");
  assert.equal(core.extractYear("~2002"), "~2002");
  assert.equal(core.extractYear("[1890]"), "[1890]");
  assert.equal(core.extractYear("1995?"), "1995?");

  // Zotero 11 quoted literal dates
  const lit = core.parseExtendedZoteroDate('"Spring 1998"');
  assert.equal(lit.isLiteral, true);
  assert.equal(lit.display, "Spring 1998");
  assert.equal(lit.sortYear, 1998);

  // Chronological sorting from 429 BCE -> 44 BC -> 1215 -> 1995–1996 -> 2026
  const rows = [
    { title: "Modern", year: "2026", date: "2026" },
    { title: "Magna Carta", year: "1215", date: "1215" },
    { title: "Oedipus Rex", year: "429 BCE", date: "429 BCE" },
    { title: "Cicero", year: "44 BC", date: "44 B.C." },
    { title: "Archive Range", year: "1995–1996", date: "1995-1996" },
  ];
  const asc = core.sortLibraryRows(rows, "year", "asc");
  assert.deepEqual(
    asc.map((r) => r.title),
    ["Oedipus Rex", "Cicero", "Magna Carta", "Archive Range", "Modern"]
  );

  // Original Date composite APA 7 (1890/2020) across core & template-core
  const reprintItem = {
    key: "JAMES90",
    title: "The principles of psychology",
    creators: [{ firstName: "William", lastName: "James" }],
    date: "2020",
    extra: "Original Date: 1890\nCitation Key: james1890principles",
    publisher: "Dover Publications",
  };
  assert.equal(core.extractOriginalDate(reprintItem), "1890");
  assert.equal(core.formatCompositePublicationYear(reprintItem), "1890/2020");
  assert.equal(core.formatAuthorYear(reprintItem), "James (1890/2020)");
  assert.equal(core.formatInTextCitation(reprintItem, "apa7"), "(James, 1890/2020)");
  const apaBib = core.formatBibliographyEntry(reprintItem, "apa7");
  assert.match(apaBib, /\(Original work published 1890\)/);
  const csl = JSON.parse(core.formatBibliographyEntry(reprintItem, "csl-json"));
  assert.deepEqual(csl["original-date"], { "date-parts": [[1890]] });
  const tplCite = templateCore.formatCitation(reprintItem, "apa7");
  assert.match(tplCite, /\(Original work published 1890\)/);
});

test("Zotero 11 Parity — D2 Smart Quick Search Field-Prefix Syntax & NFD Diacritic Folding", () => {
  assert.equal(core.foldSearchDiacritics("Epoché & Müller-Straße, Søren Łukasiewicz"), "epoche & muller-strasse, soren lukasiewicz");

  const sampleRows = [
    {
      id: "users/0:HUSSERL1",
      key: "HUSSERL1",
      itemType: "book",
      title: "Ideas Pertaining to a Pure Phenomenology: Epoché and Reduction",
      creators: "Husserl",
      rawCreators: [{ firstName: "Edmund", lastName: "Husserl" }],
      year: "1983",
      date: "1983",
      originalDate: "1913",
      citekey: "husserl1913ideas",
      publicationTitle: "Martinus Nijhoff",
      collectionNames: ["Phenomenology/Core"],
      collectionKeys: ["COL1"],
      tags: ["Phenomenology", "Core Reading"],
      hasPdf: true,
      annotationCount: 14,
      noteCount: 2,
      status: "synced",
      notePath: "_Literature_Notes/Husserl.md",
      doi: "10.1007/978-94-009-7445-6",
    },
    {
      id: "users/0:MULLER24",
      key: "MULLER24",
      itemType: "journalArticle",
      title: "Digital Verisimilitude in Contemporary Archives",
      creators: "Müller & Sørensen",
      rawCreators: [{ firstName: "Anna", lastName: "Müller" }, { firstName: "Søren", lastName: "Sørensen" }],
      year: "2024",
      date: "2024",
      citekey: "muller2024digital",
      publicationTitle: "Journal of Aesthetic Inquiry",
      collectionNames: ["Digital Art"],
      collectionKeys: ["COL2"],
      tags: ["Archives", "parked"],
      hasPdf: false,
      annotationCount: 0,
      noteCount: 0,
      status: "missing",
      doi: "10.1000/jai.2024.9",
    },
    {
      id: "users/0:SOPH429",
      key: "SOPH429",
      itemType: "book",
      title: "Oedipus Tyrannus",
      creators: "Sophocles",
      rawCreators: [{ name: "Sophocles" }],
      year: "429 BCE",
      date: "429 BCE",
      citekey: "sophocles429bce",
      collectionKeys: [],
      tags: ["Classical"],
      hasPdf: true,
      annotationCount: 3,
      noteCount: 0,
      status: "pending",
      retracted: false,
    },
  ];

  // NFD accent-insensitive free text
  assert.equal(core.filterLibraryRows(sampleRows, { query: "epoche" }).length, 1);
  assert.equal(core.filterLibraryRows(sampleRows, { query: "muller soren" }).length, 1);

  // Field operators, year ranges, BCE, Original Date, has:, is:, and -negation
  assert.deepEqual(
    core.filterLibraryRows(sampleRows, { query: "by:husserl orig:1913 has:pdf has:litnote" }).map((r) => r.key),
    ["HUSSERL1"]
  );
  assert.deepEqual(
    core.filterLibraryRows(sampleRows, { query: "type:article year:2020-2026" }).map((r) => r.key),
    ["MULLER24"]
  );
  assert.deepEqual(
    core.filterLibraryRows(sampleRows, { query: "year:bce is:unfiled has:highlights" }).map((r) => r.key),
    ["SOPH429"]
  );
  assert.deepEqual(
    core.filterLibraryRows(sampleRows, { query: 'tag:"Core Reading" @husserl1913ideas' }).map((r) => r.key),
    ["HUSSERL1"]
  );
  assert.deepEqual(
    core.filterLibraryRows(sampleRows, { query: "year:>=1980 -tag:parked" }).map((r) => r.key),
    ["HUSSERL1"]
  );
});

test("Zotero 11 Parity — D3 Automatic Active-PDF-Reader Page Locator Citations", () => {
  const row = {
    key: "SATO24",
    citekey: "sato2024verisimilitude",
    creators: "Sato & Okonkwo",
    rawCreators: [
      { firstName: "Kenji", lastName: "Sato" },
      { firstName: "David", lastName: "Okonkwo" },
    ],
    year: "2024",
    date: "2024",
  };

  assert.equal(core.formatInTextCitation(row, "apa7", { pageLabel: "14" }), "(Sato & Okonkwo, 2024, p. 14)");
  assert.equal(core.formatInTextCitation(row, "apa7", { pageLabel: "14–16" }), "(Sato & Okonkwo, 2024, pp. 14–16)");
  assert.equal(core.formatInTextCitation(row, "chicago", { pageLabel: "14" }), "(Sato and Okonkwo 2024, 14)");
  assert.equal(core.formatInTextCitation(row, "mla9", { pageLabel: "14" }), "(Sato and Okonkwo 14)");
  assert.equal(core.formatInTextCitation(row, "ieee", { pageLabel: "14", indexNum: 3 }), "[3, p. 14]");
  assert.equal(core.formatInTextCitation(row, "pandoc", { pageLabel: "14" }), "[@sato2024verisimilitude, p. 14]");
});

test("Zotero 11 Parity — Sub-Item Composition Telemetry & UI Invariants (D1, Sub-Item Pill, Slim Add Wand)", () => {
  const comp = core.summarizeSubItemComposition([
    { subType: "attachment", badge: { kind: "pdf", isVisualBook: false } },
    { subType: "vault", isLiteratureNote: true, badge: { kind: "md", isVisualBook: false } },
    { subType: "attachment", badge: { kind: "svg", isVisualBook: true } },
    { subType: "note", badge: { kind: "note", isVisualBook: false } },
    { subType: "note", badge: { kind: "note", isVisualBook: false } },
  ]);
  assert.equal(comp.total, 5);
  assert.deepEqual(comp.counts, { pdf: 1, md: 1, vb: 1, note: 2, other: 0 });
  assert.deepEqual(
    comp.segments.map((s) => s.short),
    ["PDF", "MD", "VB", "2 Notes"]
  );

  const mainSrc = fs.readFileSync(path.join(__dirname, "../src/main.js"), "utf8");
  const cssSrc = fs.readFileSync(path.join(__dirname, "../styles.css"), "utf8");

  // D1 Library Tabs methods & context menu hooks
  assert.match(mainSrc, /renderLibraryTabsBar\(/);
  assert.match(mainSrc, /openNewLibraryTab\(/);
  assert.match(mainSrc, /resolveActiveReaderPageForItem\(/);
  assert.match(mainSrc, /renderInteractiveSubItemPill\(/);
  assert.doesNotMatch(mainSrc, /text:\s*"🪄 \+ Add"/);
  assert.match(mainSrc, /applyIcon\(addLibBtn,\s*"wand-2",\s*"\+"\)/);

  // Zero !important and zero innerHTML invariants
  assert.equal(/!important/i.test(cssSrc), false, "styles.css must contain zero !important declarations");
  assert.equal(/\.innerHTML\s*=/.test(mainSrc), false, "src/main.js must contain zero innerHTML assignments");
});

test("Zotero 11 Tag Parity — Exact-Case Tag Selection, Unified 20px Inspector Tag Chips & Assign/Rename/Split/Delete Editor Menu", () => {
  const rows = [
    { id: "users/0:T1", title: "Upper", tags: ["UnreadPhD 🎯", "METHODOLOGY"] },
    { id: "users/0:T2", title: "Lower", tags: ["unreadphd 🎯", "methodology."] },
  ];
  // Default programmatic filter stays case-insensitive, while UI tagCaseSensitive: true selects only exact variant
  assert.equal(core.filterLibraryRows(rows, { tags: ["UnreadPhD 🎯"] }).length, 2);
  assert.deepEqual(
    core.filterLibraryRows(rows, { tags: ["UnreadPhD 🎯"], tagCaseSensitive: true }).map((r) => r.title),
    ["Upper"]
  );
  assert.deepEqual(
    core.filterLibraryRows(rows, { tags: ["unreadphd 🎯"], tagCaseSensitive: true }).map((r) => r.title),
    ["Lower"]
  );

  const mainSrc = fs.readFileSync(path.join(__dirname, "../src/main.js"), "utf8");
  assert.match(mainSrc, /class AssignTagColorModal extends Modal/);
  assert.match(mainSrc, /class SplitTagModal extends Modal/);
  assert.match(mainSrc, /class ConfirmDeleteTagModal extends Modal/);
  assert.match(mainSrc, /async splitZoteroTag\(/);
  assert.match(mainSrc, /openRenameTagModal\(/);
  assert.match(mainSrc, /const realName = \(info && info\.name\) \? String\(info\.name\) : coloredLow;/);
});

test("Live PDF Hover-Crop Loupe — Optical Mousewheel Zoom, Isotropic Wide-Page Pullback, Cursor Focal Clamping & Zero-Invert Border", () => {
  // 1. Default 1.0x crop matches exact baseSw x baseSh full-bleed
  const r1 = core.computeLoupeViewportRect({
    pageW: 1600,
    pageH: 2200,
    baseSw: 960,
    baseSh: 320,
    zoom: 1,
    centerX: 480,
    centerY: 700,
  });
  assert.equal(r1.zoom, 1);
  assert.equal(Math.round(r1.sw), 960);
  assert.equal(Math.round(r1.sh), 320);
  assert.equal(r1.dxNorm, 0);
  assert.equal(r1.dwNorm, 1);

  // 2. Zooming IN (2.0x) halves the source aperture isotropically while clamping within page bounds
  const rIn = core.computeLoupeViewportRect({
    pageW: 1600,
    pageH: 2200,
    baseSw: 960,
    baseSh: 320,
    zoom: 2,
    centerX: 80, // near left margin -> clamps to halfW = 240
    centerY: 700,
  });
  assert.equal(Math.round(rIn.sw), 480);
  assert.equal(Math.round(rIn.sh), 160);
  assert.equal(Math.round(rIn.centerX), 240);
  assert.equal(rIn.sx, 0);

  // 3. Zooming OUT (0.5x) pulls back across the full page width and expands vertical context without aspect distortion
  const rOut = core.computeLoupeViewportRect({
    pageW: 1600,
    pageH: 2200,
    baseSw: 960,
    baseSh: 320,
    zoom: 0.5,
    centerX: 480,
    centerY: 700,
  });
  assert.equal(Math.round(rOut.sw), 1600);
  assert.equal(Math.round(rOut.sh), 640);
  assert.ok(rOut.dxNorm > 0 && rOut.dwNorm < 1, "centers full page horizontally when virtual aperture exceeds pageW");

  // 4. CSS invariant: .tzs-loupe-canvas has border: none so filter: invert() never produces a white outline
  const cssSrc = fs.readFileSync(path.join(__dirname, "../styles.css"), "utf8");
  assert.match(cssSrc, /\.tzs-loupe-canvas\s*\{[^}]*border:\s*none;/);
  assert.equal(/:has\(/.test(cssSrc), false, "styles.css must preserve zero :has() selectors");
  assert.equal(/!important/i.test(cssSrc), false, "styles.css must preserve zero !important declarations");
});
