"use strict";
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const sentinel = require("../src/core/sentinel-core.js");

describe("Battery 03 Wave 1 Regressions — Library Sentinel 6-Lamp Parity", () => {
  it("B3-W1-AN-02: lintApa7Title exposes titleChanged and respects extraProperNouns", () => {
    const raw = { title: "A Scale For Measuring Perceived Artist Authenticity In TensorFlow", itemType: "journalArticle" };
    const lintDefault = sentinel.lintApa7Title(raw, {});
    assert.equal(Boolean(lintDefault && (lintDefault.titleChanged || lintDefault.needsFix)), true, "Title-Cased item must light APA 7 lamp");

    const customClean = { title: "A scale for measuring perceived artist authenticity in TensorFlow", itemType: "journalArticle" };
    const lintCustom = sentinel.lintApa7Title(customClean, { extraProperNouns: "TensorFlow" });
    assert.equal(Boolean(lintCustom && (lintCustom.titleChanged || lintCustom.needsFix)), false, "extraProperNouns must pass APA 7 check");
  });

  it("B3-W1-AN-03: detectTagCaseCollisions matches items via lowerKey / canonicalTag / itemKeys", () => {
    const cols = sentinel.detectTagCaseCollisions([
      { key: "K1", tags: ["Methodology"] },
      { key: "K2", tags: ["methodology"] },
      { key: "K3", tags: ["methodology"] },
    ]);
    assert.equal(cols.length, 1);
    const itemTagSet = new Set(["methodology"]);
    const matched = cols.filter((c) => {
      const colKey = String(c.lowerKey || c.canonicalTag || c.canonical || "").toLowerCase();
      return (colKey && itemTagSet.has(colKey)) || (Array.isArray(c.itemKeys) && c.itemKeys.includes("K1"));
    });
    assert.equal(matched.length, 1, "collision must match item tags via lowerKey/canonicalTag");
  });

  it("B3-W1-AN-04: lintAttachmentFilenames with onlyOpaque: true passes clean Zotero PDFs while flagging opaque publisher filenames", () => {
    const cleanZot = [
      {
        id: "1",
        key: "A1",
        parentKey: "P1",
        filename: "Bourgeon-Renault et al. - 2024 - A scale for measuring perceived artist authenticity.pdf",
        title: "A scale for measuring perceived artist authenticity",
        creators: "Bourgeon-Renault",
        year: "2024",
      },
      {
        id: "2",
        key: "A2",
        parentKey: "P2",
        filename: "1-s2.0-S0148296324001234-main.pdf",
        title: "Opaque Elsevier filename",
        creators: "Smith",
        year: "2024",
      },
    ];
    const issues = sentinel.lintAttachmentFilenames(cleanZot, {
      pattern: "{{authorYear}} - {{title}}",
      onlyOpaque: true,
    });
    assert.equal(issues.some((i) => i.key === "A1"), false, "clean Zotero Author - Year - Title.pdf must reach CLEAN state");
    assert.equal(issues.some((i) => i.key === "A2"), true, "opaque ScienceDirect PDF filename must still flag OPAQUE");
  });
});
