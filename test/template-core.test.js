"use strict";
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const core = require("../src/core/zotero-sync-core.js");
const tplCore = require("../src/core/template-core.js");

describe("Zotero Desk 1.15.0 — Highlight-Preserving HTML-to-Markdown Walker", () => {
  it("parses nested HTML trees cleanly and strips script/style blocks", () => {
    const html = '<style>.x{color:red}</style><script>alert(1)</script><p>A <strong><span style="background-color: rgba(46, 168, 229, 0.5);">blue bold</span></strong> B</p>';
    const tree = core.parseHtmlTree(html);
    assert.equal(tree.children.length, 1);
    assert.equal(tree.children[0].tag, "p");
    const md = core.convertNoteHtmlToMarkdown(html, { highlightMode: "notetaker" });
    assert.ok(!md.includes("alert(1)") && !md.includes("color:red"));
    assert.ok(md.includes('<mark class="hl-blue">blue bold</mark>'), md);
  });

  it("extracts personal & group Zotero data-annotation JSON metadata and builds open-pdf URIs", () => {
    const personal = encodeURIComponent(JSON.stringify({
      attachmentURI: "http://zotero.org/users/100001/items/VY3LJWJM",
      annotationKey: "3IVTMHJD",
      color: "#2ea8e5",
      pageLabel: "10",
    }));
    const metaP = core.extractDataAnnotationMeta(personal);
    assert.equal(metaP.libraryScope, "users/0");
    assert.equal(metaP.attachmentKey, "VY3LJWJM");
    assert.equal(metaP.annotationKey, "3IVTMHJD");
    assert.equal(metaP.pageLabel, "10");
    assert.ok(metaP.zoteroUri.startsWith("zotero://open-pdf/library/items/VY3LJWJM?"), metaP.zoteroUri);
    assert.ok(metaP.zoteroUri.includes("page=10") && metaP.zoteroUri.includes("annotation=3IVTMHJD"));

    const group = encodeURIComponent(JSON.stringify({
      attachmentURI: "http://zotero.org/groups/6804060/items/ATTGRP01",
      annotationKey: "ANNGRP01",
      color: "#5fb236",
      pageLabel: "42",
    }));
    const metaG = core.extractDataAnnotationMeta(group);
    assert.equal(metaG.libraryScope, "groups/6804060");
    assert.ok(metaG.zoteroUri.startsWith("zotero://open-pdf/groups/6804060/items/ATTGRP01?"), metaG.zoteroUri);
  });

  it("converts Zotero highlights, nested spans, colored underlines, and data-annotation across all 3 modes", () => {
    const annAttr = encodeURIComponent(JSON.stringify({
      attachmentURI: "http://zotero.org/users/0/items/ATT01",
      annotationKey: "ANN01",
      color: "#FFD400",
      pageLabel: "7",
    }));
    const html =
      '<h2>Notes</h2>' +
      '<p><span class="highlight" data-annotation="' + annAttr + '">Key quote</span></p>' +
      '<p><span style="background-color: rgba(46, 168, 229, 0.5);">Alpha </span><strong><span style="background-color: rgba(46, 168, 229, 0.5);">beta</span></strong><span style="background-color: rgba(46, 168, 229, 0.5);"> gamma</span></p>' +
      '<p><u data-tzs-ul-color="#E56EEE" style="border-bottom: 2px solid #E56EEE">gap phrase</u> and <span style="color: #5FB236">green text</span></p>' +
      '<blockquote><p><mark class="hl-red">Quoted alert</mark></p></blockquote>' +
      '<ul><li>Item <mark class="hl-green">one</mark></li><li>Item two</li></ul>' +
      '<table><thead><tr><th>Col</th><th>Val</th></tr></thead><tbody><tr><td>A</td><td><mark class="hl-yellow">Yes</mark></td></tr></tbody></table>';

    // 1. Taxonomy Note-Taker Native
    const nt = core.convertNoteHtmlToMarkdown(html, { highlightMode: "notetaker" });
    assert.ok(nt.includes('<mark class="hl-yellow">Key quote</mark> ([p. 7](zotero://open-pdf/library/items/ATT01?'), nt);
    assert.ok(nt.includes('<mark class="hl-blue">Alpha **beta** gamma</mark>'), nt);
    assert.ok(nt.includes('<u data-tzs-ul-color="#E56EEE" style="border-bottom: 2px solid #E56EEE">gap phrase</u>'), nt);
    assert.ok(nt.includes('<span style="color: #5FB236">green text</span>'), nt);
    assert.ok(nt.includes('> <mark class="hl-red">Quoted alert</mark>'), nt);
    assert.ok(nt.includes('- Item <mark class="hl-green">one</mark>'), nt);
    assert.ok(nt.includes('| A | <mark class="hl-yellow">Yes</mark> |'), nt);

    // 2. Exact Zotero HTML
    const zh = core.convertNoteHtmlToMarkdown(html, { highlightMode: "zotero-html" });
    assert.ok(zh.includes('background-color: #ffd40080'), zh);
    assert.ok(zh.includes('background-color: #2ea8e580'), zh);
    assert.ok(!zh.includes('<mark '), zh);

    // 3. Plain Obsidian Markdown (zero inline HTML tags)
    const md = core.convertNoteHtmlToMarkdown(html, { highlightMode: "markdown" });
    assert.ok(md.includes('==Key quote== ([p. 7](zotero://open-pdf/library/items/ATT01?'), md);
    assert.ok(md.includes('==Alpha **beta** gamma=='), md);
    assert.ok(md.includes('> ==Quoted alert=='), md);
    assert.ok(md.includes('- Item ==one=='), md);
    assert.ok(md.includes('| A | ==Yes== |'), md);
    assert.ok(!/<(?:mark|span|u)\b/i.test(md), "markdown mode must emit zero inline HTML: " + md);
  });

  it("formats single annotations via formatAnnotationWithHighlight in all 3 modes", () => {
    const ann = {
      text: "Authenticating adjuvant matters.",
      comment: "Cite in Ch 2",
      color: "#2EA8E5",
      pageLabel: "14",
      displayLabel: "Sato (2024)",
      zoteroUri: "zotero://open-pdf/library/items/ATT1?page=14&annotation=ANN1",
    };
    const m1 = core.formatAnnotationWithHighlight(ann, core.DEFAULT_SLOTS, { highlightMode: "notetaker" });
    const m2 = core.formatAnnotationWithHighlight(ann, core.DEFAULT_SLOTS, { highlightMode: "zotero-html" });
    const m3 = core.formatAnnotationWithHighlight(ann, core.DEFAULT_SLOTS, { highlightMode: "markdown" });
    assert.ok(m1.includes('<mark class="hl-blue">“Authenticating adjuvant matters.”</mark>'));
    assert.ok(m2.includes('<span style="background-color: #2ea8e580">“Authenticating adjuvant matters.”</span>'));
    assert.ok(m3.includes('==“Authenticating adjuvant matters.”==') && !/<mark|<span/i.test(m3));
    assert.ok(m1.includes("[Sato (2024), p. 14](") && m1.includes("— *Cite in Ch 2*"));
  });

  it("skips duplicate page anchor when data-annotation is followed immediately by citation span", () => {
    const annAttr = encodeURIComponent(JSON.stringify({
      attachmentURI: "http://zotero.org/users/0/items/ATT01",
      annotationKey: "ANN02",
      color: "#FFD400",
      pageLabel: "9",
    }));
    const html = '<p><span class="highlight" data-annotation="' + annAttr + '">Quoted line</span> <span class="citation">(Sato, 2024, p. 9)</span></p>';
    const md = core.convertNoteHtmlToMarkdown(html, { highlightMode: "notetaker" });
    assert.ok(!md.includes("[p. 9]("), "should not duplicate citation link when citation span follows: " + md);
  });

  it("unwraps empty/whitespace-only highlight spans across all 3 modes", () => {
    const html = '<p>Header<span style="background-color: #191b1c80">\n</span>Body</p>';
    for (const mode of ["notetaker", "zotero-html", "markdown"]) {
      const md = core.convertNoteHtmlToMarkdown(html, { highlightMode: mode });
      assert.ok(!/<mark\b/i.test(md), mode + " must not emit empty <mark>: " + md);
      assert.ok(!/<span\b/i.test(md), mode + " must not emit empty <span>: " + md);
      assert.ok(!md.includes("=="), mode + " must not emit empty ==: " + md);
    }
  });
});

describe("Zotero Desk 1.15.0 — Visual Import Template Engine", () => {
  it("normalizes all 4 built-in presets and enforces locked zotero-key", () => {
    assert.equal(tplCore.BUILTIN_IMPORT_PRESETS.length, 4);
    const cfg = tplCore.normalizeImportTemplatesConfig({});
    const all = tplCore.getAllTemplates(cfg);
    assert.equal(all.length, 4);
    const stripped = tplCore.normalizeImportTemplate({
      id: "t1",
      name: "No Key Test",
      frontmatter: { fields: ["title"], customFields: [{ key: "tier", value: "full" }] },
    });
    assert.ok(stripped.frontmatter.fields.includes("zotero-key"));
    assert.equal(stripped.frontmatter.customFields[0].key, "tier");
  });

  it("matches templates by Zotero itemType with custom priority and fallback", () => {
    const cfg = tplCore.normalizeImportTemplatesConfig({
      activeTemplateId: "preset_asstrole_suite",
      customTemplates: [
        { id: "book_tpl", name: "Books Only", matchItemTypes: ["book"], filenamePattern: "{{citekey}}" },
      ],
    });
    assert.equal(tplCore.resolveTemplateForItem({ itemType: "book" }, cfg).id, "book_tpl");
    assert.equal(tplCore.resolveTemplateForItem({ itemType: "journalArticle" }, cfg).id, "preset_asstrole_suite");
  });

  it("formats APA 7, Chicago, MLA 9, IEEE, and compact citations", () => {
    const sample = tplCore.createSyntheticPreviewSample().item;
    assert.ok(tplCore.formatCitation(sample, "apa7").includes("Sato, K., & Okonkwo, D. (2024)."));
    assert.ok(tplCore.formatCitation(sample, "chicago").includes("Sato, Kenji, and David Okonkwo. 2024."));
    assert.ok(tplCore.formatCitation(sample, "mla9").includes("Sato, Kenji, and David Okonkwo."));
    assert.ok(tplCore.formatCitation(sample, "ieee").includes("K. Sato, D. Okonkwo,"));
    assert.ok(tplCore.formatCitation(sample, "compact").includes("Sato & Okonkwo (2024)"));
  });

  it("expands filename tokens and applies flat / mirror-collections / custom folder rules", () => {
    const sample = tplCore.createSyntheticPreviewSample();
    const p1 = tplCore.resolveImportTargetPath(sample.item, { filenamePattern: "{{citekey}}" , folderRule: "flat" }, { baseFolder: "_Literature_Notes", collectionNames: sample.collectionNames });
    assert.equal(p1.fullPath, "_Literature_Notes/satoVerisimilitudeProvenance2024.md");

    const p2 = tplCore.resolveImportTargetPath(sample.item, { filenamePattern: "{{year}} - {{firstAuthor}}", folderRule: "mirror-collections" }, { baseFolder: "_Literature_Notes", collectionNames: ["Authenticity"] });
    assert.equal(p2.fullPath, "_Literature_Notes/Authenticity/2024 - Sato.md");

    const p3 = tplCore.resolveImportTargetPath(sample.item, { filenamePattern: "{{itemKey}}", folderRule: "custom", customFolder: "Reading/Books" }, { baseFolder: "_Literature_Notes" });
    assert.equal(p3.fullPath, "Reading/Books/SYNTH001.md");
  });

  it("renders groupBy (page/slot) & formats (bullet/callout/blockquote/table) plus inline/linked/excluded child notes", () => {
    const s = tplCore.createSyntheticPreviewSample();
    const ctx = { library: s.library, attachmentKey: s.attachmentKey, collectionNames: s.collectionNames };

    const tplCallout = tplCore.normalizeImportTemplate({
      highlightMode: "notetaker",
      blocks: [
        { id: "header", type: "header", label: "Header", enabled: true, style: "callout", citationStyle: "apa7", showLinks: true, showTags: true },
        { id: "abstract", type: "abstract", label: "Abstract", enabled: true, style: "open" },
        { id: "annotations", type: "annotations", label: "Annotations", enabled: true, heading: "Anns", groupBy: "slot", format: "callout", showSemanticLabels: true, showHighlightColor: true, preserveBlockIds: true },
        { id: "zotero_notes", type: "zotero_notes", label: "Notes", enabled: true, heading: "Notes", mode: "inline" },
        { id: "freeform", type: "freeform", label: "My Notes", enabled: true, heading: "Synthesis" },
        { id: "ai_summary", type: "ai_summary", label: "AI", enabled: true, heading: "AI Summary" },
      ],
    });
    const out = tplCore.renderLiteratureNoteWithTemplate("", s.item, s.annotations, s.childNotes, ctx, core.DEFAULT_SLOTS, { template: tplCallout });
    assert.ok(out.includes("> [!abstract] Abstract"));
    assert.ok(out.includes("> [!quote]"));
    assert.ok(out.includes("^ann-ann1001"));
    assert.ok(out.includes(core.NOTES_START) && out.includes('<mark class="hl-blue">Authenticity depends on **community witness**'));
    assert.ok(out.includes(core.AI_SUMMARY_START));

    const tplTable = tplCore.normalizeImportTemplate({
      highlightMode: "markdown",
      blocks: [
        { id: "annotations", type: "annotations", label: "Annotations", enabled: true, heading: "Matrix", groupBy: "page", format: "table", showSemanticLabels: true, showHighlightColor: true, preserveBlockIds: false },
        { id: "zotero_notes", type: "zotero_notes", label: "Notes", enabled: true, heading: "Notes", mode: "linked" },
      ],
    });
    const outTbl = tplCore.renderLiteratureNoteWithTemplate("", s.item, s.annotations, s.childNotes, ctx, core.DEFAULT_SLOTS, { template: tplTable });
    assert.ok(outTbl.includes("### Page 115") && outTbl.includes("| Page | Category | Excerpt | Note |"));
    assert.ok(outTbl.includes("- 📝 [Key Passages") && outTbl.includes("zotero://select/"));
    assert.ok(!outTbl.includes("^ann-ann1001"));

    // Surgical anti-overwrite re-sync preserves user prose & custom ^block-id
    const edited = out.replace("## Synthesis\n", "## Synthesis\n\nMy custom analytical paragraph.\n").replace("^ann-ann1001", "^my-pinned-id");
    const resynced = tplCore.renderLiteratureNoteWithTemplate(edited, s.item, s.annotations, s.childNotes, ctx, core.DEFAULT_SLOTS, { template: tplCallout });
    assert.ok(resynced.includes("My custom analytical paragraph."));
    assert.ok(resynced.includes("^my-pinned-id"));
  });

  it("validates custom Markdown templates and round-trips export/import JSON bundles", () => {
    const badCheck = tplCore.validateCustomTemplateText("# {{title}}\n\n{{annotations}}");
    assert.equal(badCheck.hasSyncFences, false);
    assert.ok(badCheck.warnings.length >= 1);

    const goodCheck = tplCore.validateCustomTemplateText("# {{title}}\n" + core.SYNC_START + "\n{{annotations}}\n" + core.SYNC_END);
    assert.equal(goodCheck.hasSyncFences, true);

    const s = tplCore.createSyntheticPreviewSample();
    const customRendered = tplCore.renderCustomMarkdownTemplate(
      "",
      "# {{title}}\n{{apaCitation}}\n\n## My Notes\nCustom section\n\n{{annotations}}\n{{zoteroNotes}}",
      s.item,
      s.annotations,
      s.childNotes,
      { library: s.library, attachmentKey: s.attachmentKey },
      core.DEFAULT_SLOTS,
      { highlightMode: "notetaker" }
    );
    assert.ok(customRendered.includes(core.SYNC_START) && customRendered.includes(core.NOTES_START));
    assert.ok(customRendered.includes("Custom section"));

    const resyncCustom = tplCore.renderCustomMarkdownTemplate(
      customRendered.replace("Custom section", "Preserved prose"),
      "# {{title}}\n{{annotations}}",
      s.item,
      s.annotations,
      s.childNotes,
      { library: s.library, attachmentKey: s.attachmentKey },
      core.DEFAULT_SLOTS,
      { highlightMode: "notetaker" }
    );
    assert.ok(resyncCustom.includes("Preserved prose"));

    const bundle = tplCore.exportTemplatesBundle({
      activeTemplateId: "preset_structured_reading",
      globalHighlightMode: "markdown",
      customTemplates: [{ id: "my_tpl", name: "My Custom", filenamePattern: "{{citekey}}" }],
    });
    const parsed = tplCore.importTemplatesBundle(bundle);
    assert.equal(parsed.activeTemplateId, "preset_structured_reading");
    assert.equal(parsed.globalHighlightMode, "markdown");
    assert.equal(parsed.customTemplates[0].name, "My Custom");
  });

  it("W2-FA-13, W2-FA-76, W2-FA-80: blocks path traversal / IRB / .obsidian segments, works with null core, and uses 1.18.0 fallback", () => {
    const fs = require("node:fs");
    const path = require("node:path");
    const vm = require("node:vm");
    const sample = tplCore.createSyntheticPreviewSample();

    // W2-FA-13: traversal / NUL / drive prefix / .obsidian / _IRB_Key_Local_Only rejected back to baseFolder
    const pTrapCol = tplCore.resolveImportTargetPath(
      sample.item,
      { folderRule: "mirror-collections", filenamePattern: "{{citekey}}" },
      { baseFolder: "_Literature_Notes", collectionNames: ["../../_IRB_Key_Local_Only"] }
    );
    assert.equal(pTrapCol.folder, "_Literature_Notes");
    assert.equal(pTrapCol.fullPath.includes(".."), false);
    assert.equal(pTrapCol.fullPath.includes("_IRB_Key_Local_Only"), false);

    for (const badFolder of [
      "../../outside/vault",
      ".obsidian/plugins/evil",
      "_IRB_Key_Local_Only/keys",
      "C:\\Windows\\System32",
      "bad\u0000folder",
    ]) {
      const res = tplCore.resolveImportTargetPath(
        sample.item,
        { folderRule: "custom", customFolder: badFolder, filenamePattern: "{{citekey}}" },
        { baseFolder: "_Literature_Notes" }
      );
      assert.equal(res.folder, "_Literature_Notes", `Must reject unsafe customFolder: ${badFolder}`);
    }

    // W2-FA-76 & W2-FA-80: standalone execution with core === null (as in zotero-taxonomy-notetaker)
    const src = fs.readFileSync(path.join(__dirname, "../src/core/template-core.js"), "utf8");
    const sandbox = { module: { exports: {} }, exports: {}, globalThis: {} };
    vm.runInNewContext(src, sandbox);
    const standalone = sandbox.module.exports;
    assert.ok(standalone && typeof standalone.resolveImportTargetPath === "function");

    const soloPath = standalone.resolveImportTargetPath(
      sample.item,
      { folderRule: "flat", filenamePattern: "{{authorYear}} - {{title}}" },
      { baseFolder: "_Literature_Notes" }
    );
    assert.ok(soloPath.fullPath.startsWith("_Literature_Notes/Sato & Okonkwo (2024)"));
    assert.ok(standalone.formatCitation(sample.item, "apa7").includes("Sato, K., & Okonkwo, D. (2024)."));

    const soloFm = standalone.buildTemplateFrontmatter(sample.item, standalone.BUILTIN_IMPORT_PRESETS[0], {
      library: "users/0",
    });
    assert.equal(soloFm.tzs_version, "1.18.3");
    assert.equal(standalone.validateCustomTemplateText("<!-- TNT_SYNC_START -->\n{{annotations}}\n<!-- TNT_SYNC_END -->").hasSyncFences, true);

    const soloNote = standalone.renderLiteratureNoteWithTemplate(
      "",
      sample.item,
      sample.annotations,
      sample.childNotes,
      { library: "users/0", attachmentKey: sample.attachmentKey }
    );
    assert.ok(soloNote.includes('tzs_version: "1.18.3"'));
    assert.ok(soloNote.includes("<!-- TNT_SYNC_START -->"));
  });
});
