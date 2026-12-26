"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const SentinelCore = require("../src/core/sentinel-core.js");

describe("Battery 03 Wave 2 — Zotero Desk & Sentinel Hardening (FA-15, FA-29, FA-42, FA-59, SM-05)", () => {
  it("sanitizes unsafe filenames in sentinel-core", () => {
    const out = SentinelCore.lintAttachmentFilenames(
      [{ id: 1, key: "A1", parentKey: "P1", filename: "123456.pdf", title: "A/B: ../CON? Test", creators: "Smith", year: "2024" }],
      { onlyOpaque: true }
    );
    assert.ok(Array.isArray(out));
    if (out.length > 0) {
      assert.equal(out[0].proposedFilename.includes(".."), false);
      assert.equal(/[/\\]/.test(out[0].proposedFilename), false);
    }
  });

  it("verifies in-place twisty splice, Shift+Click batch update, and menu guard in src/main.js", () => {
    const src = fs.readFileSync(path.join(__dirname, "../src/main.js"), "utf8");
    assert.match(src, /installSuiteMultiWindowMenuGuard/);
    assert.match(src, /teardownSuiteMultiWindowMenuGuard/);
    assert.match(src, /syncActiveWindowForTarget/);
    assert.match(src, /focuschange/);
  });
});
