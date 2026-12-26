"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const sentinel = require("../src/core/sentinel-core.js");
const pipeCore = require("../src/core/pipeline-guide-core.js");

describe("Library Sentinel Study Chronicle Staleness Detector (Auto / On / Off)", () => {
  const buildChronicle = () => {
    let c = pipeCore.createEmptyStudyChronicle("Sentinel Watch Study");
    c = pipeCore.applyLevelReportToChronicle(c, {
      levelCode: "L0",
      runAt: "2026-12-20T10:00:00.000Z",
      headline: "Initial 2-item cohort",
      rehydration: { citekeys: ["arxivPaper2025", "cleanPaper2024"] },
    });
    c = pipeCore.applyLevelReportToChronicle(c, {
      levelCode: "L2",
      runAt: "2026-12-20T11:00:00.000Z",
      headline: "Triaged 2-item cohort",
      rehydration: { citekeys: ["arxivPaper2025", "cleanPaper2024"] },
    });
    return c;
  };

  const libraryItems = [
    {
      key: "ITEM0001",
      itemType: "preprint",
      citekey: "arxivPaper2025",
      title: "Indexical provenance in digital art archives",
      creators: "Lin, M.",
      year: "2025",
      doi: "10.48550/arXiv.2501.01234",
      hasPdf: false,
      dateModified: "2026-12-22T15:00:00.000Z",
      tags: ["retracted"],
    },
    {
      key: "ITEM0002",
      itemType: "journalArticle",
      citekey: "cleanPaper2024",
      title: "Qualitative dependability in studio inquiry",
      creators: "Kowalski, E.",
      year: "2024",
      doi: "10.1177/1609406924100001",
      hasPdf: true,
      dateModified: "2026-12-19T08:00:00.000Z",
      tags: [],
    },
  ];

  it("flags active study stale in default 'auto' mode and skips inactive studies", () => {
    const chron = buildChronicle();
    const activeRes = sentinel.evaluateStudyChronicleStaleness(chron, libraryItems, {
      mode: "auto",
      isActiveStudy: true,
    });
    assert.equal(activeRes.evaluated, true);
    assert.equal(activeRes.stale, true);
    assert.equal(activeRes.severity, "orange");
    assert.equal(activeRes.counts.retractions, 1);
    assert.equal(activeRes.counts.preprints, 1);
    assert.equal(activeRes.counts.missingPdfs, 1);
    assert.equal(activeRes.counts.modifiedSinceRun, 1);

    const lights = pipeCore.computeChronicleTrafficLights(chron, {
      sentinelReport: activeRes,
      sentinelStaleMode: "auto",
      isActiveStudy: true,
    });
    assert.equal(lights.overallStatus, "orange");
    assert.equal(lights.byLevel.L0.light, "orange");
    assert.equal(lights.byLevel.L2.light, "orange");

    // In 'auto' mode, an inactive stored Chronicle is NOT flagged
    const inactiveRes = sentinel.evaluateStudyChronicleStaleness(chron, libraryItems, {
      mode: "auto",
      isActiveStudy: false,
    });
    assert.equal(inactiveRes.evaluated, false);
    assert.equal(inactiveRes.stale, false);
  });

  it("evaluates inactive Chronicles when mode is 'on' and disables completely when 'off'", () => {
    const chron = buildChronicle();
    const onRes = sentinel.evaluateStudyChronicleStaleness(chron, libraryItems, {
      mode: "on",
      isActiveStudy: false,
    });
    assert.equal(onRes.evaluated, true);
    assert.equal(onRes.stale, true);

    const offRes = sentinel.evaluateStudyChronicleStaleness(chron, libraryItems, {
      mode: "off",
      isActiveStudy: true,
    });
    assert.equal(offRes.evaluated, false);
    assert.equal(offRes.stale, false);
    assert.equal(offRes.severity, "green");
  });

  it("detects missing DOI, APA 7 title-case regression, #tag case collisions, and newly added un-triaged study items", () => {
    const chron = buildChronicle();
    const regressed = [
      {
        key: "ITEM0002",
        itemType: "journalArticle",
        citekey: "cleanPaper2024",
        title: "QUALITATIVE DEPENDABILITY IN STUDIO INQUIRY.",
        creators: "Kowalski, E.",
        year: "2024",
        doi: "",
        hasPdf: true,
        dateModified: "2026-12-19T08:00:00.000Z",
        tags: ["study/qual", "#Provenance"],
      },
      {
        key: "ITEM0003",
        itemType: "journalArticle",
        citekey: "newPaper2026",
        title: "Newly added paper in study scope",
        creators: "Sato, H.",
        year: "2026",
        doi: "10.1000/new.2026.01",
        hasPdf: true,
        dateAdded: "2026-12-23T12:00:00.000Z",
        tags: ["study/qual", "#provenance"],
      },
    ];
    const res = sentinel.evaluateStudyChronicleStaleness(chron, regressed, {
      mode: "auto",
      isActiveStudy: true,
      studyTags: ["study/qual"],
    });
    assert.equal(res.stale, true);
    assert.equal(res.counts.missingDois, 1);
    assert.equal(res.counts.apaTitleIssues, 1);
    assert.equal(res.counts.tagCollisions, 1);
    assert.equal(res.counts.untriagedNewItems, 1);
  });

  it("W1-U-02 & W1-U-05: normalizes matrix rows for Sentinel staleness watch and unifies Duplicate + PDF Filename counts with bounded hygieneScore", () => {
    const syncCore = require("../src/core/zotero-sync-core.js");
    const matrixRows = [
      {
        id: "users/0:ITEM0001",
        key: "ITEM0001",
        citekey: "arxivPaper2025",
        doi: "10.48550/arXiv.2501.01234",
        title: "Indexical provenance in digital art archives",
        itemType: "preprint",
        creators: "Lin, M.",
        year: "2025",
        hasPdf: true,
        notePath: "_Literature_Notes/arxivPaper2025.md",
        tags: ["retracted", "Provenance"],
        dateAdded: "2026-12-18T10:00:00.000Z",
        dateModified: "2026-12-22T15:00:00.000Z",
        children: [
          {
            key: "ATT0001",
            filename: "fulltext.pdf",
            badge: { kind: "pdf" },
          },
        ],
      },
      {
        id: "users/0:ITEM0002",
        key: "ITEM0002",
        citekey: "cleanPaper2024",
        doi: "10.1177/1609406924100001",
        title: "Qualitative dependability in studio inquiry",
        itemType: "journalArticle",
        creators: "Kowalski, E.",
        year: "2024",
        publicationTitle: "International Journal of Qualitative Methods",
        hasPdf: true,
        notePath: null,
        tags: ["provenance"],
        dateAdded: "2026-12-10T08:00:00.000Z",
        dateModified: "2026-12-19T08:00:00.000Z",
        children: [
          {
            key: "ATT0002",
            filename: "2401.99999.pdf",
            badge: { kind: "pdf" },
          },
        ],
      },
      {
        id: "users/0:ITEM0003",
        key: "ITEM0003",
        citekey: "cleanPaper2024Dup",
        doi: "10.1177/1609406924100001",
        title: "Qualitative dependability in studio inquiry",
        itemType: "journalArticle",
        creators: "Kowalski, E.",
        year: "2024",
        publicationTitle: "International Journal of Qualitative Methods",
        hasPdf: false,
        notePath: null,
        tags: [],
        dateAdded: "2026-12-10T09:00:00.000Z",
        dateModified: "2026-12-19T08:00:00.000Z",
        children: [],
      },
    ];

    const cohortItems = syncCore.normalizeSentinelCohortItems(matrixRows, sentinel);
    assert.equal(cohortItems.length, 3);
    assert.equal(cohortItems[0].retracted, true);
    assert.equal(cohortItems[0].isPreprint, true);
    assert.equal(cohortItems[0].notePath, "_Literature_Notes/arxivPaper2025.md");
    assert.equal(cohortItems[1].retracted, false);
    assert.equal(cohortItems[1].isPreprint, false);

    const chron = buildChronicle();
    const staleRes = sentinel.evaluateStudyChronicleStaleness(chron, cohortItems, {
      mode: "auto",
      isActiveStudy: true,
    });
    assert.equal(staleRes.evaluated, true);
    assert.equal(staleRes.stale, true);
    assert.equal(staleRes.counts.retractions, 1);
    assert.equal(staleRes.counts.preprints, 1);
    assert.equal(staleRes.counts.modifiedSinceRun, 1);
    assert.equal(staleRes.counts.metadataDrift, 0);
    assert.equal(staleRes.counts.tagCollisions, 1);
    assert.equal(staleRes.reasons.some((r) => r.includes("[object Object]")), false);
    assert.equal(staleRes.reasons.some((r) => /#tag case collision.* vs /i.test(r)), true);

    const unified = syncCore.computeUnifiedHygieneSummary(matrixRows, sentinel);
    assert.equal(Number.isInteger(unified.hygieneScore), true);
    assert.equal(unified.hygieneScore >= 0 && unified.hygieneScore <= 100, true);
    assert.equal(unified.counts.duplicateCount, 1);
    assert.equal(unified.counts.filenameIssueCount, 2);
    assert.equal(unified.counts.tagCollisionCount, 1);
    assert.equal(unified.counts.duplicateCount, unified.report.summary.duplicateGroupCount);
    assert.equal(unified.counts.filenameIssueCount, unified.filenameIssues.length);
  });

  it("W2-FA-28, W2-FA-52, W2-FA-53, W2-FA-74: safe chronicle filenames, non-Latin/prototype-safe studyIds, single rehydration banner, BOM frontmatter, and NaN-free SVGs", () => {
    // W2-FA-28: reject .., NUL, drive prefix, .obsidian, _IRB_Key_Local_Only in folder & studyName
    for (const badFolder of ["../../.obsidian", "_IRB_Key_Local_Only", "C:\\Users\\evil", "chron\u0000bad", "../escape"]) {
      const fn = pipeCore.buildChronicleFilenames("Clean Study", badFolder);
      assert.ok(fn.overallPath.startsWith("_Study_Chronicles/"), `Unsafe folder must fallback: ${badFolder} -> ${fn.overallPath}`);
      assert.equal(/\.\.|\.obsidian|_IRB_Key_Local_Only|\u0000|^[A-Za-z]:/i.test(fn.overallPath), false);
    }
    const badStudyNames = pipeCore.buildChronicleFilenames("../../.obsidian", "_Study_Chronicles");
    assert.equal(badStudyNames.studyName, "Active Research Study");
    const badIrbName = pipeCore.buildChronicleFilenames("_IRB_Key_Local_Only", "_Study_Chronicles");
    assert.equal(badIrbName.studyName, "Active Research Study");

    // W2-FA-52: Non-Latin studies never collide & reserved prototype keys hash safely
    const id1 = pipeCore.slugifyStudyId("研究一");
    const id2 = pipeCore.slugifyStudyId("研究二");
    assert.match(id1, /^study-[0-9a-f]{8}$/);
    assert.match(id2, /^study-[0-9a-f]{8}$/);
    assert.notEqual(id1, id2);
    assert.equal(id1, pipeCore.slugifyStudyId("研究一"));
    for (const protoKey of ["constructor", "toString", "valueOf", "hasOwnProperty", "__proto__", "prototype"]) {
      const slug = pipeCore.slugifyStudyId(protoKey);
      assert.match(slug, /^study-[0-9a-f]{8}$/, `Reserved key ${protoKey} must hash cleanly`);
    }
    // Prototype-safe store.studies lookups
    const store = pipeCore.normalizeChronicleStore({ activeStudyId: "constructor", inspectingStudyId: "toString", studies: {} });
    assert.notEqual(store.activeStudyId, "constructor");
    assert.equal(store.inspectingStudyId, "");
    const actBad = pipeCore.planChronicleActivation(store, "toString");
    assert.equal(actBad.ok, false);

    // W2-FA-52 & W2-FA-53: Repeated upserts never duplicate rehydration banner AND preserve UTF-8 BOM frontmatter cleanly
    let md = "\uFEFF" + pipeCore.formatOverallStudyChronicleMD(pipeCore.createEmptyStudyChronicle("Banner Test"));
    for (let k = 1; k <= 5; k++) {
      md = pipeCore.upsertChronicleLevelInMarkdown(md, {
        levelCode: "L2",
        headline: `Pass ${k}`,
        runAt: `2026-12-24T10:0${k}:00.000Z`,
      });
    }
    const bannerMatches = md.match(/Aporia Atelier Machine Rehydration State/g) || [];
    assert.equal(bannerMatches.length, 1, `Expected exactly 1 rehydration banner after 5 writes, got ${bannerMatches.length}`);
    const fmDashes = md.match(/^---$/gm) || [];
    assert.equal(fmDashes.length, 2, `BOM frontmatter must not produce duplicate YAML blocks (got ${fmDashes.length} --- lines)`);

    // W2-FA-74: Defensive SVG math on empty/malformed inputs
    const ribbonSvg = pipeCore.renderPipelineTelemetryRibbonSVG({}, "dark");
    const lightsSvg = pipeCore.renderChronicleTrafficLightsSVG({ stages: [] }, "light");
    const funnelSvg = pipeCore.renderChronicleExecutiveFunnelSVG({}, { stages: [] }, "dark");
    for (const svg of [ribbonSvg, lightsSvg, funnelSvg]) {
      assert.ok(svg.startsWith("<svg ") && svg.endsWith("</svg>"));
      assert.equal(/NaN|Infinity|undefined/.test(svg), false, "SVG must not contain NaN/Infinity/undefined: " + svg);
    }
  });
});
