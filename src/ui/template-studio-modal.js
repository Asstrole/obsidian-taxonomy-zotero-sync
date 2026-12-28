"use strict";
const obsidian = require("obsidian");
const core = require("../core/zotero-sync-core.js");
const templateCore = require("../core/template-core.js");
const bento = require("./bento-svg.js");
const guideUi = require("./pipeline-guide-ui.js");

const { Modal, Notice, MarkdownRenderer, Component, TFile, normalizePath, setIcon } = obsidian;

function setTip(el, text) {
  if (!el || !text) return;
  el.setAttribute("aria-label", String(text));
  el.setAttribute("data-tooltip-position", "top");
}

function applyBtnIcon(el, iconName, fallback) {
  if (!el) return;
  if (typeof setIcon === "function") setIcon(el, iconName);
  else el.textContent = fallback || "";
}

function cloneObj(val) {
  return JSON.parse(JSON.stringify(val));
}

function getSafeDoc(el) {
  if (el && el.ownerDocument) return el.ownerDocument;
  if (typeof activeDocument !== "undefined" && activeDocument) return activeDocument;
  return typeof document !== "undefined" ? document : null;
}

class TemplateStudioModal extends Modal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
    this.config = templateCore.normalizeImportTemplatesConfig(plugin.getImportTemplatesConfig());
    this.editingId = this.config.activeTemplateId;
    this.draft = cloneObj(templateCore.getTemplateById(this.config, this.editingId));
    this.previewMode = "source"; // "source" | "rendered"
    this.samples = this.collectPreviewSamples();
    this.selectedSampleIdx = 0;
    this.customTemplateText = "";
    this._dragBlockIdx = -1;
    this._renderComp = null;
    this._jsonMode = null; // null | "export" | "import"
    this._jsonBuffer = "";
    this._escapeOpen = Boolean(this.draft.customTemplateMode);
    this._confirmDeleteId = null;
    this._confirmDeleteTimer = null;
    this._scrollLeft = 0;
    this._scrollRight = 0;
  }

  collectPreviewSamples() {
    const out = [];
    const activeDeskRow = this.plugin && typeof this.plugin.getActiveInspectorItem === "function"
      ? this.plugin.getActiveInspectorItem()
      : null;
    const activeKeyUp = activeDeskRow && activeDeskRow.key ? String(activeDeskRow.key).toUpperCase() : "";
    const activeScopeStr = activeDeskRow && activeDeskRow.libraryScope ? String(activeDeskRow.libraryScope) : "";
    const libs = this.plugin && typeof this.plugin.getIndexedLibraries === "function"
      ? this.plugin.getIndexedLibraries()
      : [];
    const candidates = [];
    let selectedSampleEntry = null;
    for (let li = 0; li < libs.length; li++) {
      const lib = libs[li];
      const items = Array.isArray(lib.items) ? lib.items : [];
      const colPaths = core.buildCollectionPaths(lib.collections || []);
      const attsByParent = new Map();
      const notesByParent = new Map();
      const annsByAtt = new Map();
      for (let i = 0; i < items.length; i++) {
        const d = (items[i] && items[i].data) || items[i] || {};
        const pk = String(d.parentItem || "").toUpperCase();
        if (d.itemType === "attachment" && pk) {
          if (!attsByParent.has(pk)) attsByParent.set(pk, []);
          attsByParent.get(pk).push(d);
        } else if (d.itemType === "note" && pk) {
          if (!notesByParent.has(pk)) notesByParent.set(pk, []);
          notesByParent.get(pk).push(d);
        } else if (d.itemType === "annotation" && pk) {
          if (!annsByAtt.has(pk)) annsByAtt.set(pk, []);
          annsByAtt.get(pk).push(d);
        }
      }
      for (let i = 0; i < items.length; i++) {
        const d = (items[i] && items[i].data) || items[i] || {};
        if (!d.key || ["attachment", "note", "annotation"].includes(d.itemType)) continue;
        const keyUp = String(d.key).toUpperCase();
        const atts = attsByParent.get(keyUp) || [];
        const notes = notesByParent.get(keyUp) || [];
        let anns = [];
        for (let a = 0; a < atts.length; a++) {
          const ak = String(atts[a].key || "").toUpperCase();
          if (annsByAtt.has(ak)) anns = anns.concat(annsByAtt.get(ak));
        }
        const isActiveSel = Boolean(activeKeyUp && keyUp === activeKeyUp && (!activeScopeStr || (lib.apiPath || "users/0") === activeScopeStr));
        if (!isActiveSel && !anns.length && !notes.length) continue;
        const hasHlNote = notes.some((n) => /background-color|data-annotation|<mark|border-bottom/i.test(String(n.note || "")));
        const score = (anns.length > 0 ? 10 : 0) + (notes.length > 0 ? 10 : 0) + (hasHlNote ? 20 : 0) + Math.min(anns.length, 8);
        const colNames = (Array.isArray(d.collections) ? d.collections : []).map((ck) => colPaths.get(String(ck).toUpperCase()) || String(ck));
        const primaryPdf = core.pickPrimaryPdfAttachment(atts) || atts[0] || null;
        const entry = {
          score,
          label: (isActiveSel ? "★ Selected in Zotero Desk — " : "") + core.formatAuthorYear(d) + " — " + String(d.title || keyUp).slice(0, 48) + " (" + anns.length + " ann · " + notes.length + " note)",
          item: d,
          annotations: anns.slice(0, 8),
          childNotes: notes.slice(0, 3).map((n) => ({
            key: n.key,
            rawHtml: n.note || "",
            fullText: core.stripNoteHtmlToText(n.note || ""),
            selectUri: core.buildZoteroUri("select", lib.apiPath || "users/0", n.key),
          })),
          collectionNames: colNames,
          library: lib.apiPath || "users/0",
          attachmentKey: primaryPdf ? primaryPdf.key : "",
        };
        if (isActiveSel) selectedSampleEntry = entry;
        else candidates.push(entry);
      }
    }
    if (selectedSampleEntry) out.push(selectedSampleEntry);
    candidates.sort((a, b) => b.score - a.score);
    for (let i = 0; i < Math.min(candidates.length, 25); i++) {
      out.push(candidates[i]);
    }
    const synth = templateCore.createSyntheticPreviewSample();
    out.push({
      score: 0,
      label: "Synthetic Sample — Sato & Okonkwo (2024) [2 ann · 1 highlighted note]",
      item: synth.item,
      annotations: synth.annotations,
      childNotes: synth.childNotes,
      collectionNames: synth.collectionNames,
      library: synth.library,
      attachmentKey: synth.attachmentKey,
    });
    return out;
  }

  async loadCustomTemplateFileIfSet() {
    const fp = String(this.draft.customTemplateFile || "").trim();
    if (!fp) {
      this.customTemplateText = "";
      return;
    }
    const norm = normalizePath(fp);
    const f = this.app.vault.getAbstractFileByPath(norm);
    if (f instanceof TFile) {
      this.customTemplateText = await this.app.vault.read(f);
    } else {
      this.customTemplateText = "";
    }
  }

  ensureAccessibleClose() {
    if (!this.modalEl) return;
    if (this.modalEl.querySelector(".modal-close-button, .modal-header-button")) return;
    const doc = getSafeDoc(this.modalEl);
    if (!doc) return;
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "modal-close-button";
    btn.setAttribute("aria-label", "Close");
    btn.textContent = "×";
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this.close();
    });
    this.modalEl.insertBefore(btn, this.modalEl.firstChild);
  }

  onOpen() {
    if (this.modalEl) {
      this.modalEl.addClass("tzs-tpl-studio-modal");
    }
    this.ensureAccessibleClose();
    if (this.draft.customTemplateFile) {
      this.loadCustomTemplateFileIfSet().then(() => this.rerender()).catch(() => this.rerender());
    } else {
      this.rerender();
    }
  }

  onClose() {
    if (this._confirmDeleteTimer) {
      clearTimeout(this._confirmDeleteTimer);
      this._confirmDeleteTimer = null;
    }
    this._confirmDeleteId = null;
    if (this._renderComp && typeof this._renderComp.unload === "function") {
      try { this._renderComp.unload(); } catch (_err) {}
    }
    this._renderComp = null;
    this.contentEl.empty();
  }

  selectTemplate(tplId) {
    if (this._confirmDeleteTimer) {
      clearTimeout(this._confirmDeleteTimer);
      this._confirmDeleteTimer = null;
    }
    this._confirmDeleteId = null;
    this.editingId = tplId;
    this.draft = cloneObj(templateCore.getTemplateById(this.config, tplId));
    this._escapeOpen = Boolean(this.draft.customTemplateMode);
    this._jsonMode = null;
    if (this.draft.customTemplateFile) {
      this.loadCustomTemplateFileIfSet().then(() => this.rerender()).catch(() => this.rerender());
    } else {
      this.customTemplateText = "";
      this.rerender();
    }
  }

  createNewCustomTemplate() {
    const newId = "custom_" + Date.now().toString(36);
    const base = cloneObj(templateCore.BUILTIN_IMPORT_PRESETS[0]);
    base.id = newId;
    base.name = "Custom Template " + (this.config.customTemplates.length + 1);
    base.description = "User-created import template";
    base.isBuiltin = false;
    this.config.customTemplates.push(base);
    this.editingId = newId;
    this.draft = cloneObj(base);
    this._escapeOpen = false;
    this._jsonMode = null;
    this.rerender();
  }

  duplicateCurrentTemplate() {
    const newId = "custom_" + Date.now().toString(36);
    const copy = cloneObj(this.draft);
    copy.id = newId;
    copy.name = this.draft.name + " (Copy)";
    copy.isBuiltin = false;
    this.config.customTemplates.push(copy);
    this.editingId = newId;
    this.draft = cloneObj(copy);
    this._jsonMode = null;
    this.rerender();
    new Notice("Duplicated template as \"" + copy.name + "\".");
  }

  deleteCurrentTemplate() {
    if (this.draft.isBuiltin) return;
    this.config.customTemplates = this.config.customTemplates.filter((t) => t.id !== this.draft.id);
    if (this.config.activeTemplateId === this.draft.id) {
      this.config.activeTemplateId = templateCore.BUILTIN_IMPORT_PRESETS[0].id;
    }
    this.editingId = this.config.activeTemplateId;
    this.draft = cloneObj(templateCore.getTemplateById(this.config, this.editingId));
    this._jsonMode = null;
    this.plugin.saveImportTemplatesConfig(this.config).catch(() => {});
    this.rerender();
    new Notice("Deleted custom template.");
  }

  async resetCurrentPreset() {
    if (!this.draft.isBuiltin) return;
    const orig = templateCore.BUILTIN_IMPORT_PRESETS.find((p) => p.id === this.draft.id);
    if (!orig) return;
    delete this.config.presetOverrides[this.draft.id];
    this.draft = cloneObj(orig);
    await this.plugin.saveImportTemplatesConfig(this.config);
    this.rerender();
    new Notice("Reset preset \"" + orig.name + "\" to defaults.");
  }

  async commitDraft({ setActive = false } = {}) {
    const norm = templateCore.normalizeImportTemplate(this.draft, templateCore.BUILTIN_IMPORT_PRESETS[0]);
    if (norm.isBuiltin) {
      this.config.presetOverrides[norm.id] = norm;
    } else {
      const idx = this.config.customTemplates.findIndex((t) => t.id === norm.id);
      if (idx === -1) this.config.customTemplates.push(norm);
      else this.config.customTemplates[idx] = norm;
    }
    if (setActive) {
      this.config.activeTemplateId = norm.id;
      this.config.globalHighlightMode = norm.highlightMode;
    }
    this.draft = cloneObj(norm);
    await this.plugin.saveImportTemplatesConfig(this.config);
    new Notice(setActive
      ? "Saved & activated template \"" + norm.name + "\"."
      : "Saved template \"" + norm.name + "\".");
    this.rerender();
  }

  buildPreviewMarkdown() {
    const sample = this.samples[this.selectedSampleIdx] || this.samples[0];
    const palette = this.plugin.getActivePalette();
    const ctx = {
      library: sample.library || "users/0",
      attachmentKey: sample.attachmentKey || "",
      baseFolder: this.plugin.settings.literatureFolder || "_Literature_Notes",
      mirrorCollectionTree: Boolean(this.plugin.settings.mirrorCollectionTree),
      collectionNames: sample.collectionNames || [],
    };
    const pathInfo = templateCore.resolveImportTargetPath(sample.item, this.draft, ctx);
    let md = "";
    if (this.draft.customTemplateMode && this.customTemplateText.trim()) {
      md = templateCore.renderCustomMarkdownTemplate("", this.customTemplateText, sample.item, sample.annotations, sample.childNotes, ctx, palette, {
        template: this.draft,
        highlightMode: this.draft.highlightMode,
        collectionNames: sample.collectionNames || [],
        syncedAtIso: new Date().toISOString().slice(0, 19) + "Z",
      });
    } else {
      md = templateCore.renderLiteratureNoteWithTemplate("", sample.item, sample.annotations, sample.childNotes, ctx, palette, {
        template: this.draft,
        highlightMode: this.draft.highlightMode,
        collectionNames: sample.collectionNames || [],
        syncedAtIso: new Date().toISOString().slice(0, 19) + "Z",
      });
    }
    return { md, pathInfo, sample };
  }

  updateLivePreviewOnly() {
    if (!this._previewHost || !this._previewHost.isConnected) return;
    const { md, pathInfo, sample } = this.buildPreviewMarkdown();
    if (this._resolvedPathEl && this._resolvedPathEl.isConnected) {
      this._resolvedPathEl.textContent = "Target: " + pathInfo.fullPath;
    }
    if (this._metaStripEl && this._metaStripEl.isConnected) {
      const fmCount = (this.draft.frontmatter.fields || []).length + (this.draft.frontmatter.customFields || []).length;
      const modeLbl = this.draft.highlightMode === "zotero-html"
        ? "Zotero HTML"
        : (this.draft.highlightMode === "markdown" ? "Plain ==MD==" : "Note-Taker");
      this._metaStripEl.textContent = pathInfo.filename + " · " + fmCount + " YAML · " + sample.annotations.length + " ann · " + sample.childNotes.length + " note · " + modeLbl;
    }
    this._latestPreviewMd = md;
    this._previewHost.empty();
    if (this.previewMode === "source") {
      const pre = this._previewHost.createEl("pre", { cls: "tzs-tpl-preview-code" });
      pre.createEl("code", { text: md });
    } else {
      const box = this._previewHost.createDiv({ cls: "tzs-tpl-preview-rendered markdown-rendered" });
      if (this._renderComp && typeof this._renderComp.unload === "function") {
        try { this._renderComp.unload(); } catch (_err) {}
      }
      this._renderComp = typeof Component === "function" ? new Component() : null;
      if (this._renderComp && typeof this._renderComp.load === "function") this._renderComp.load();
      if (MarkdownRenderer && typeof MarkdownRenderer.render === "function") {
        MarkdownRenderer.render(this.app, md, box, pathInfo.fullPath, this._renderComp || this.plugin).catch(() => {
          box.createEl("pre", { cls: "tzs-tpl-preview-code", text: md });
        });
      } else {
        box.createEl("pre", { cls: "tzs-tpl-preview-code", text: md });
      }
    }
  }

  rerender() {
    const { contentEl } = this;
    const prevLeft = contentEl.querySelector(".tzs-tpl-left");
    const prevRight = contentEl.querySelector(".tzs-tpl-preview-host");
    if (prevLeft) this._scrollLeft = prevLeft.scrollTop;
    if (prevRight) this._scrollRight = prevRight.scrollTop;

    contentEl.empty();
    contentEl.addClass("tzs-tpl-studio-root");

    // ── Header Bar ──────────────────────────────────────────────────────────
    const pipeUiTplHead = require("./pipeline-guide-ui.js");
    const logoTheme = this.plugin && typeof this.plugin.getEffectiveTheme === "function"
      ? this.plugin.getEffectiveTheme(getSafeDoc(contentEl))
      : "dark";
    const uhead = pipeUiTplHead.renderUnifiedHeader(contentEl, this.app, {
      variant: "modal",
      inModal: true,
      extraClass: "tzs-tpl-head",
      tone: "desk",
      stageId: "l0",
      bentoSvg: bento.renderSyncLogoBentoSVG(logoTheme),
      title: "Visual Import Template Studio",
      subtitle: "Design, preview, and export Fleet-Syncable Markdown literature note layouts",
      rightClass: "tzs-tpl-head-controls",
    });
    if (this.config.activeTemplateId === this.draft.id) {
      uhead.titleRowEl.createSpan({ cls: "tzs-tpl-active-badge", text: "Active" });
    }
    const headControls = uhead.rightEl;
    const sel = headControls.createEl("select", { cls: "tzs-tpl-select", attr: { "aria-label": "Select import template" } });
    const allTpls = templateCore.getAllTemplates(this.config);
    for (let i = 0; i < allTpls.length; i++) {
      const t = allTpls[i];
      const opt = sel.createEl("option", {
        value: t.id,
        text: (t.isBuiltin ? "[Preset] " : "[Custom] ") + t.name + (t.id === this.config.activeTemplateId ? " ★" : ""),
      });
      if (t.id === this.draft.id) opt.selected = true;
    }
    sel.addEventListener("change", () => this.selectTemplate(sel.value));

    const newBtn = headControls.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "+ New" });
    setTip(newBtn, "Create a new custom import template");
    newBtn.addEventListener("click", () => this.createNewCustomTemplate());

    const dupBtn = headControls.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Duplicate" });
    setTip(dupBtn, "Clone the current template into a new custom template");
    dupBtn.addEventListener("click", () => this.duplicateCurrentTemplate());

    if (!this.draft.isBuiltin) {
      const isArmed = this._confirmDeleteId === this.draft.id;
      const delBtn = headControls.createEl("button", {
        type: "button",
        cls: "tzs-btn tzs-cc-mini-btn tzs-btn-danger",
        text: isArmed ? "Confirm Delete?" : "Delete",
      });
      setTip(
        delBtn,
        isArmed
          ? "Click again to permanently delete this custom template"
          : "Delete this custom template (click twice to confirm)"
      );
      delBtn.addEventListener("click", () => {
        if (this._confirmDeleteId !== this.draft.id) {
          this._confirmDeleteId = this.draft.id;
          if (this._confirmDeleteTimer) clearTimeout(this._confirmDeleteTimer);
          this._confirmDeleteTimer = setTimeout(() => {
            this._confirmDeleteTimer = null;
            if (this._confirmDeleteId === this.draft.id) {
              this._confirmDeleteId = null;
              this.rerender();
            }
          }, 4000);
          this.rerender();
          return;
        }
        if (this._confirmDeleteTimer) {
          clearTimeout(this._confirmDeleteTimer);
          this._confirmDeleteTimer = null;
        }
        this._confirmDeleteId = null;
        this.deleteCurrentTemplate();
      });
    }

    const expBtn = headControls.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Export JSON" });
    setTip(expBtn, "Export all templates & preset overrides as Fleet-Syncable JSON");
    expBtn.addEventListener("click", () => {
      this._jsonMode = this._jsonMode === "export" ? null : "export";
      this._jsonBuffer = templateCore.exportTemplatesBundle(this.config);
      this.rerender();
    });

    const impBtn = headControls.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Import JSON" });
    setTip(impBtn, "Paste a template bundle JSON to import");
    impBtn.addEventListener("click", () => {
      this._jsonMode = this._jsonMode === "import" ? null : "import";
      this._jsonBuffer = "";
      this.rerender();
    });

    const pipeUiTpl = require("./pipeline-guide-ui.js");
    if (pipeUiTpl && typeof pipeUiTpl.appendBetaBadge === "function") {
      pipeUiTpl.appendBetaBadge(headControls, this.app, {
        sourcePluginId: "taxonomy-zotero-sync",
        sourcePluginName: "Visual Import Template Studio",
      });
    }
    if (pipeUiTpl && typeof pipeUiTpl.appendSuiteDoctorButton === "function") {
      pipeUiTpl.appendSuiteDoctorButton(headControls, this.app, {
        compact: true,
        sourcePluginId: "taxonomy-zotero-sync",
        sourcePluginName: "Visual Import Template Studio",
      });
    }
    const helpBtn = headControls.createEl("button", {
      type: "button",
      cls: "aa-guide-icon-btn is-compact" + (this._showHelp ? " is-active" : ""),
    });
    helpBtn.setAttribute("aria-label", this._showHelp ? "Hide Template Studio Guide" : "Show Template Studio Guide");
    require("./pipeline-guide-ui.js").mountGuideQuestionIcon(helpBtn, 13);
    setTip(helpBtn, "Open Visual Import Template Studio — 4-Tab Visual Guide (Presets, {{tokens}} & surgical anti-overwrite zones)");
    helpBtn.addEventListener("click", () => {
      if (pipeUiTpl && typeof pipeUiTpl.openStudioGuideModal === "function") {
        pipeUiTpl.openStudioGuideModal(this.app, "template-studio", { sourceEl: helpBtn });
        return;
      }
      this._showHelp = !this._showHelp;
      this.rerender();
    });
    const aaTheme = this.plugin && typeof this.plugin.getEffectiveTheme === "function"
      ? this.plugin.getEffectiveTheme(getSafeDoc(headControls))
      : "dark";
    const aaSeal = headControls.createEl("button", { type: "button", cls: "tzs-aa-corner-seal is-in-modal" });
    setTip(aaSeal, "Aporia Atelier · Visual Import Template Studio");
    bento.mountSvg(aaSeal, bento.renderAporiaAtelierEmblemSVG(aaTheme, 24));
    const tsCmds = this.app && this.app.commands && this.app.commands.commands;
    if (tsCmds && tsCmds["taxonomy-pdf-triage:open-command-center"]) {
      setTip(aaSeal, "Aporia Atelier · Visual Import Template Studio · Click to open Command Center");
      const go = (ev) => {
        if (ev) { ev.preventDefault(); ev.stopPropagation(); }
        try { this.app.commands.executeCommandById("taxonomy-pdf-triage:open-command-center"); } catch (_err) {}
      };
      aaSeal.addEventListener("click", go);
      aaSeal.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") go(ev);
      });
    }

    if (this._showHelp) {
      const hBox = contentEl.createDiv({ cls: "tzs-tpl-help-drawer" });
      const cards = [
        ["1. Pick or Clone a Preset", "Start from Academic Literature Note, ZotLit Classic, Minimal Citekey, or Synthesis Matrix, then click Duplicate to customize freely."],
        ["2. Visual Controls + Live Preview", "Toggle YAML frontmatter fields, citation style (APA 7, Chicago, MLA 9, IEEE), highlight grouping (Page vs Color Slot), and preview live Markdown on the right."],
        ["3. Surgical Anti-Overwrite Zones", "Every synced note wraps Zotero annotations inside TNT_SYNC_START/END markers — your own prose, headings, and ^block-ids outside those markers are never overwritten."],
      ];
      for (let hi = 0; hi < cards.length; hi++) {
        const c = hBox.createDiv({ cls: "tzs-tpl-help-card" });
        c.createEl("strong", { text: cards[hi][0] });
        c.createSpan({ cls: "tzs-muted", text: cards[hi][1] });
      }
    }

    // Starter Presets Quick Switcher
    const presetRow = contentEl.createDiv({ cls: "tzs-tpl-preset-row" });
    presetRow.createSpan({ cls: "tzs-tpl-kicker", text: "Starter Presets:" });
    for (let i = 0; i < templateCore.BUILTIN_IMPORT_PRESETS.length; i++) {
      const p = templateCore.BUILTIN_IMPORT_PRESETS[i];
      const pb = presetRow.createEl("button", {
        type: "button",
        cls: "tzs-tpl-preset-chip" + (this.draft.id === p.id ? " is-active" : ""),
        text: p.name,
      });
      setTip(pb, p.description);
      pb.addEventListener("click", () => this.selectTemplate(p.id));
    }

    // Inline JSON Export / Import drawer
    if (this._jsonMode) {
      const jBox = contentEl.createDiv({ cls: "tzs-tpl-json-drawer" });
      jBox.createDiv({
        cls: "tzs-tpl-section-title",
        text: this._jsonMode === "export" ? "Export Templates Bundle (tzs-import-templates-v1)" : "Import Templates Bundle JSON",
      });
      const ta = jBox.createEl("textarea", { cls: "tzs-tpl-json-ta" });
      ta.value = this._jsonBuffer;
      ta.addEventListener("input", () => { this._jsonBuffer = ta.value; });
      const jActs = jBox.createDiv({ cls: "tzs-btn-row" });
      if (this._jsonMode === "export") {
        const cpBtn = jActs.createEl("button", { type: "button", cls: "tzs-btn is-primary tzs-cc-mini-btn", text: "Copy JSON" });
        cpBtn.addEventListener("click", async () => {
          let ok = false;
          if (guideUi && typeof guideUi.copyTextInHostWindow === "function") {
            ok = await guideUi.copyTextInHostWindow(cpBtn, ta.value);
          } else {
            const doc = getSafeDoc(cpBtn);
            const win = doc && doc.defaultView ? doc.defaultView : (typeof window !== "undefined" ? window : null);
            try {
              if (win && win.navigator && win.navigator.clipboard) {
                await win.navigator.clipboard.writeText(ta.value);
                ok = true;
              }
            } catch (_err) {}
          }
          const noticeMsg = ok ? "Copied template bundle JSON." : "Clipboard unavailable — select and copy JSON manually.";
          if (guideUi && typeof guideUi.showWindowAwareNotice === "function") {
            guideUi.showWindowAwareNotice(getSafeDoc(cpBtn), noticeMsg);
          } else {
            new Notice(noticeMsg);
          }
        });
      } else {
        const apBtn = jActs.createEl("button", { type: "button", cls: "tzs-btn is-primary tzs-cc-mini-btn", text: "Apply Imported JSON" });
        apBtn.addEventListener("click", async () => {
          try {
            const parsedCfg = templateCore.importTemplatesBundle(ta.value);
            this.config = parsedCfg;
            this.editingId = parsedCfg.activeTemplateId;
            this.draft = cloneObj(templateCore.getTemplateById(this.config, this.editingId));
            this._jsonMode = null;
            await this.plugin.saveImportTemplatesConfig(this.config);
            new Notice("Imported template bundle successfully.");
            this.rerender();
          } catch (err) {
            new Notice(err.message || "Failed to parse template bundle JSON.");
          }
        });
      }
      const clsBtn = jActs.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Close" });
      clsBtn.addEventListener("click", () => { this._jsonMode = null; this.rerender(); });
    }

    // ── 2-Pane Split ────────────────────────────────────────────────────────
    const split = contentEl.createDiv({ cls: "tzs-tpl-studio-split" });
    const left = split.createDiv({ cls: "tzs-tpl-left" });
    const right = split.createDiv({ cls: "tzs-tpl-right" });

    this.renderLeftBuilder(left);
    this.renderRightPreview(right);

    if (this._scrollLeft > 0) left.scrollTop = this._scrollLeft;
    if (this._previewHost && this._scrollRight > 0) this._previewHost.scrollTop = this._scrollRight;

    // ── Footer ──────────────────────────────────────────────────────────────
    const footer = contentEl.createDiv({ cls: "tzs-tpl-footer" });
    const footLeft = footer.createDiv({ cls: "tzs-btn-row" });
    if (this.draft.isBuiltin && this.config.presetOverrides[this.draft.id]) {
      const rstBtn = footLeft.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Reset Preset" });
      rstBtn.addEventListener("click", () => this.resetCurrentPreset());
    }
    const copyPrevBtn = footLeft.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Copy Preview" });
    copyPrevBtn.addEventListener("click", async () => {
      const txt = this._latestPreviewMd || this.buildPreviewMarkdown().md;
      let ok = false;
      if (guideUi && typeof guideUi.copyTextInHostWindow === "function") {
        ok = await guideUi.copyTextInHostWindow(copyPrevBtn, txt);
      } else {
        const doc = getSafeDoc(copyPrevBtn);
        const win = doc && doc.defaultView ? doc.defaultView : (typeof window !== "undefined" ? window : null);
        try {
          if (win && win.navigator && win.navigator.clipboard) {
            await win.navigator.clipboard.writeText(txt);
            ok = true;
          }
        } catch (_err) {}
      }
      const noticeMsg = ok ? "Copied rendered Markdown preview." : "Clipboard unavailable — copy preview manually.";
      if (guideUi && typeof guideUi.showWindowAwareNotice === "function") {
        guideUi.showWindowAwareNotice(getSafeDoc(copyPrevBtn), noticeMsg);
      } else {
        new Notice(noticeMsg);
      }
    });

    const footRight = footer.createDiv({ cls: "tzs-btn-row" });
    const activeDeskItem = this.plugin && typeof this.plugin.getActiveInspectorItem === "function"
      ? this.plugin.getActiveInspectorItem()
      : null;
    if (activeDeskItem && activeDeskItem.key) {
      const shortDeskTitle = String(activeDeskItem.title || activeDeskItem.displayLabel || activeDeskItem.key).slice(0, 44);
      const applyLitBtn = footRight.createEl("button", {
        type: "button",
        cls: "tzs-btn tzs-cc-mini-btn",
        text: activeDeskItem.notePath ? "Re-sync Lit Note" : "Create Lit Note",
      });
      setTip(applyLitBtn, "Save template & " + (activeDeskItem.notePath ? "re-sync" : "create") + " Obsidian Literature Note under \"" + shortDeskTitle + "\"");
      applyLitBtn.addEventListener("click", async () => {
        await this.commitDraft({ setActive: false });
        await this.plugin.syncItem(activeDeskItem.libraryScope, activeDeskItem.key, {
          templateId: this.draft.id,
          revealInDesk: true,
        });
        this.close();
      });
      if (this.plugin.isLibraryScopeEditable && this.plugin.isLibraryScopeEditable(activeDeskItem.libraryScope)) {
        const applyChildBtn = footRight.createEl("button", {
          type: "button",
          cls: "tzs-btn tzs-cc-mini-btn",
          text: "+ Item Note",
        });
        setTip(applyChildBtn, "Save template & create a subordinate Zotero Item Note under \"" + shortDeskTitle + "\" using this layout");
        applyChildBtn.addEventListener("click", async () => {
          await this.commitDraft({ setActive: false });
          await this.plugin.createChildNoteForItem(activeDeskItem.libraryScope, activeDeskItem.key, {
            template: this.draft,
            sourceEl: applyChildBtn,
          });
          this.close();
        });
      }
    }
    const cancelBtn = footRight.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Close" });
    cancelBtn.addEventListener("click", () => this.close());
    const saveBtn = footRight.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Save Template" });
    saveBtn.addEventListener("click", () => this.commitDraft({ setActive: false }));
    const saveActBtn = footRight.createEl("button", { type: "button", cls: "tzs-btn is-primary tzs-cc-mini-btn", text: "Save & Set Active" });
    saveActBtn.addEventListener("click", () => this.commitDraft({ setActive: true }));
  }

  renderLeftBuilder(left) {
    // 1. Identity, Item-Type Match & Highlight Mode
    const idCard = left.createDiv({ cls: "tzs-tpl-card" });
    idCard.createDiv({ cls: "tzs-tpl-section-title", text: "1. Identity, Item-Type Match & Highlight Mode" });
    const nameRow = idCard.createDiv({ cls: "tzs-tpl-field-row" });
    nameRow.createEl("label", { cls: "tzs-tpl-field-lbl", text: "Name" });
    const nameIn = nameRow.createEl("input", { type: "text", cls: "tzs-input tzs-tpl-input" });
    nameIn.value = this.draft.name;
    nameIn.addEventListener("input", () => {
      this.draft.name = nameIn.value;
    });

    const hlLabel = idCard.createDiv({ cls: "tzs-tpl-sub-lbl", text: "Highlight Output Format (also used by Copy with Highlights)" });
    setTip(hlLabel, "Choose how Zotero PDF & note highlights convert to Obsidian Markdown");
    const seg = idCard.createDiv({ cls: "tzs-tpl-seg" });
    const modes = [
      { id: "notetaker", label: "Note-Taker Native" },
      { id: "zotero-html", label: "Zotero HTML" },
      { id: "markdown", label: "Plain ==MD==" },
    ];
    for (let i = 0; i < modes.length; i++) {
      const m = modes[i];
      const b = seg.createEl("button", {
        type: "button",
        cls: "tzs-tpl-seg-btn" + (this.draft.highlightMode === m.id ? " is-active" : ""),
        text: m.label,
      });
      b.addEventListener("click", () => {
        this.draft.highlightMode = m.id;
        this.rerender();
      });
    }

    idCard.createDiv({ cls: "tzs-tpl-sub-lbl", text: "Auto-Match Zotero Item Types (empty = Any)" });
    const typeChips = idCard.createDiv({ cls: "tzs-tpl-chip-row" });
    const anyActive = !this.draft.matchItemTypes || !this.draft.matchItemTypes.length;
    const anyChip = typeChips.createEl("button", {
      type: "button",
      cls: "tzs-tpl-chip tzs-tpl-toggle-chip" + (anyActive ? " is-active" : " is-off"),
      attr: {
        "aria-pressed": anyActive ? "true" : "false",
        "aria-label": anyActive
          ? "Any Item Type: ON (matches all Zotero items)"
          : "Any Item Type: OFF — click to clear filters and match all item types",
        "data-tooltip-position": "top",
      },
    });
    anyChip.createSpan({ cls: "tzs-tpl-chip-led", text: anyActive ? "●" : "○", attr: { "aria-hidden": "true" } });
    anyChip.createSpan({ text: "Any" });
    anyChip.addEventListener("click", () => {
      this.draft.matchItemTypes = [];
      this.rerender();
    });
    for (let i = 0; i < templateCore.ITEM_TYPE_CHIPS.length; i++) {
      const tc = templateCore.ITEM_TYPE_CHIPS[i];
      const isOn = (this.draft.matchItemTypes || []).includes(tc.id);
      const chip = typeChips.createEl("button", {
        type: "button",
        cls: "tzs-tpl-chip tzs-tpl-toggle-chip" + (isOn ? " is-active" : " is-off"),
        attr: {
          "aria-pressed": isOn ? "true" : "false",
          "aria-label": isOn
            ? `${tc.label}: ON (matched by this template) — click to exclude`
            : `${tc.label}: OFF (not matched) — click to include`,
          "data-tooltip-position": "top",
        },
      });
      chip.createSpan({ cls: "tzs-tpl-chip-led", text: isOn ? "●" : "○", attr: { "aria-hidden": "true" } });
      chip.createSpan({ text: tc.label });
      chip.addEventListener("click", () => {
        const list = Array.isArray(this.draft.matchItemTypes) ? this.draft.matchItemTypes.slice() : [];
        const idx = list.indexOf(tc.id);
        if (idx === -1) list.push(tc.id);
        else list.splice(idx, 1);
        this.draft.matchItemTypes = list;
        this.rerender();
      });
    }

    // 2. Filename & Folder
    const pathCard = left.createDiv({ cls: "tzs-tpl-card" });
    pathCard.createDiv({ cls: "tzs-tpl-section-title", text: "2. Filename & Folder" });
    const fnIn = pathCard.createEl("input", { type: "text", cls: "tzs-input tzs-tpl-input" });
    fnIn.value = this.draft.filenamePattern;
    fnIn.setAttribute("aria-label", "Filename pattern");
    fnIn.addEventListener("input", () => {
      this.draft.filenamePattern = fnIn.value;
      this.updateLivePreviewOnly();
    });
    const tokRow = pathCard.createDiv({ cls: "tzs-tpl-chip-row" });
    for (let i = 0; i < templateCore.FILENAME_TOKENS.length; i++) {
      const tok = templateCore.FILENAME_TOKENS[i];
      const cb = tokRow.createEl("button", { type: "button", cls: "tzs-tpl-tok-chip", text: "+ " + tok });
      cb.addEventListener("click", () => {
        this.draft.filenamePattern = (this.draft.filenamePattern ? this.draft.filenamePattern + " " : "") + tok;
        fnIn.value = this.draft.filenamePattern;
        this.updateLivePreviewOnly();
      });
    }
    const folderRow = pathCard.createDiv({ cls: "tzs-tpl-field-row" });
    folderRow.createEl("label", { cls: "tzs-tpl-field-lbl", text: "Folder" });
    const fSel = folderRow.createEl("select", { cls: "tzs-tpl-select" });
    const fRules = [
      { id: "inherit", label: "Inherit Settings" },
      { id: "flat", label: "Flat (base folder)" },
      { id: "mirror-collections", label: "Mirror Collections" },
      { id: "custom", label: "Custom Folder" },
    ];
    for (let i = 0; i < fRules.length; i++) {
      const opt = fSel.createEl("option", { value: fRules[i].id, text: fRules[i].label });
      if (this.draft.folderRule === fRules[i].id) opt.selected = true;
    }
    fSel.addEventListener("change", () => {
      this.draft.folderRule = fSel.value;
      this.rerender();
    });
    if (this.draft.folderRule === "custom") {
      const cfIn = pathCard.createEl("input", { type: "text", cls: "tzs-input tzs-tpl-input", placeholder: "_Literature_Notes/Custom" });
      cfIn.value = this.draft.customFolder || "";
      cfIn.addEventListener("input", () => {
        this.draft.customFolder = cfIn.value;
        this.updateLivePreviewOnly();
      });
    }
    this._resolvedPathEl = pathCard.createDiv({ cls: "tzs-tpl-resolved-path tzs-muted" });

    // 3. Frontmatter Properties
    const fmCard = left.createDiv({ cls: "tzs-tpl-card" });
    fmCard.createDiv({ cls: "tzs-tpl-section-title", text: "3. Frontmatter Properties" });
    const fmGrid = fmCard.createDiv({ cls: "tzs-tpl-fm-grid" });
    const selectedSet = new Set(this.draft.frontmatter.fields || []);
    for (let i = 0; i < templateCore.ALL_FRONTMATTER_FIELDS.length; i++) {
      const f = templateCore.ALL_FRONTMATTER_FIELDS[i];
      const initOn = selectedSet.has(f.id) || Boolean(f.locked);
      const lbl = fmGrid.createEl("label", {
        cls: "tzs-tpl-fm-item" + (initOn ? " is-on" : " is-off") + (f.locked ? " is-locked" : ""),
        attr: {
          "aria-label": f.locked
            ? `${f.label}: Locked ON (required for 2-way Zotero note identity)`
            : initOn
            ? `${f.label}: ON (included in frontmatter) — click to exclude`
            : `${f.label}: OFF (excluded from frontmatter) — click to include`,
          "data-tooltip-position": "top",
        },
      });
      const chk = lbl.createEl("input", { type: "checkbox" });
      chk.checked = initOn;
      if (f.locked) chk.disabled = true;
      lbl.createSpan({ text: f.label });
      chk.addEventListener("change", () => {
        const list = (this.draft.frontmatter.fields || []).filter((x) => x !== f.id);
        if (chk.checked) list.push(f.id);
        this.draft.frontmatter.fields = list;
        lbl.toggleClass("is-on", chk.checked);
        lbl.toggleClass("is-off", !chk.checked);
        lbl.setAttribute(
          "aria-label",
          chk.checked
            ? `${f.label}: ON (included in frontmatter) — click to exclude`
            : `${f.label}: OFF (excluded from frontmatter) — click to include`
        );
        this.updateLivePreviewOnly();
      });
    }
    const cfWrap = fmCard.createDiv({ cls: "tzs-tpl-custom-fm" });
    const cfHead = cfWrap.createDiv({ cls: "tzs-tpl-sub-row" });
    cfHead.createSpan({ cls: "tzs-tpl-sub-lbl", text: "Custom YAML Keys" });
    const addCfBtn = cfHead.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "+ Add Custom Key" });
    addCfBtn.addEventListener("click", () => {
      if (!Array.isArray(this.draft.frontmatter.customFields)) this.draft.frontmatter.customFields = [];
      this.draft.frontmatter.customFields.push({ key: "status", value: "unread" });
      this.rerender();
    });
    const cfs = this.draft.frontmatter.customFields || [];
    for (let i = 0; i < cfs.length; i++) {
      const row = cfWrap.createDiv({ cls: "tzs-tpl-cf-row" });
      const kIn = row.createEl("input", { type: "text", cls: "tzs-input tzs-tpl-cf-key", placeholder: "key" });
      kIn.value = cfs[i].key;
      const vIn = row.createEl("input", { type: "text", cls: "tzs-input tzs-tpl-cf-val", placeholder: "value" });
      vIn.value = cfs[i].value;
      const rmBtn = row.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "×" });
      kIn.addEventListener("input", () => { cfs[i].key = kIn.value; this.updateLivePreviewOnly(); });
      vIn.addEventListener("input", () => { cfs[i].value = vIn.value; this.updateLivePreviewOnly(); });
      rmBtn.addEventListener("click", () => {
        cfs.splice(i, 1);
        this.rerender();
      });
    }

    // 4. Draggable Section Blocks
    const blkCard = left.createDiv({ cls: "tzs-tpl-card" });
    blkCard.createDiv({ cls: "tzs-tpl-section-title", text: "4. Section Blocks (Drag or ↑/↓ to Reorder)" });
    const blocks = this.draft.blocks;
    for (let idx = 0; idx < blocks.length; idx++) {
      const b = blocks[idx];
      const card = blkCard.createDiv({ cls: "tzs-tpl-block-card" + (b.enabled ? "" : " is-disabled") });
      card.setAttribute("draggable", "true");
      card.setAttribute("data-block-idx", String(idx));

      card.addEventListener("dragstart", (ev) => {
        this._dragBlockIdx = idx;
        card.addClass("is-dragging");
        if (ev.dataTransfer) {
          ev.dataTransfer.effectAllowed = "move";
          ev.dataTransfer.setData("text/plain", String(idx));
        }
      });
      card.addEventListener("dragend", () => {
        this._dragBlockIdx = -1;
        card.removeClass("is-dragging");
      });
      card.addEventListener("dragover", (ev) => {
        ev.preventDefault();
        card.addClass("is-drop-target");
      });
      card.addEventListener("dragleave", () => {
        card.removeClass("is-drop-target");
      });
      card.addEventListener("drop", (ev) => {
        ev.preventDefault();
        card.removeClass("is-drop-target");
        const from = this._dragBlockIdx >= 0 ? this._dragBlockIdx : Number(ev.dataTransfer ? ev.dataTransfer.getData("text/plain") : -1);
        if (from >= 0 && from !== idx && from < blocks.length) {
          const moved = blocks.splice(from, 1)[0];
          blocks.splice(idx, 0, moved);
          this.rerender();
        }
      });

      const bHead = card.createDiv({ cls: "tzs-tpl-block-head" });
      bHead.createSpan({ cls: "tzs-tpl-drag-handle", text: "⋮⋮" });
      const bChk = bHead.createEl("input", { type: "checkbox" });
      bChk.checked = Boolean(b.enabled);
      bChk.addEventListener("change", () => {
        b.enabled = bChk.checked;
        this.rerender();
      });
      const statePill = bHead.createEl("button", {
        type: "button",
        cls: "tzs-tpl-state-pill" + (b.enabled ? " is-on" : " is-off"),
        text: b.enabled ? "● ON" : "○ OFF",
        attr: {
          "aria-pressed": b.enabled ? "true" : "false",
          "aria-label": b.enabled
            ? `${b.label}: ON (included in Literature Note) — click to exclude`
            : `${b.label}: OFF (excluded from Literature Note) — click to include`,
          "data-tooltip-position": "top",
        },
      });
      statePill.addEventListener("click", () => {
        b.enabled = !b.enabled;
        this.rerender();
      });
      bHead.createSpan({ cls: "tzs-tpl-block-name", text: b.label });

      const moveBtns = bHead.createDiv({ cls: "tzs-tpl-move-btns" });
      const upBtn = moveBtns.createEl("button", { type: "button", cls: "tzs-btn tzs-tpl-arrow-btn", text: "↑" });
      upBtn.disabled = idx === 0;
      upBtn.setAttribute("aria-label", "Move " + b.label + " up");
      upBtn.addEventListener("click", () => {
        const tmp = blocks[idx - 1];
        blocks[idx - 1] = blocks[idx];
        blocks[idx] = tmp;
        this.rerender();
      });
      const dnBtn = moveBtns.createEl("button", { type: "button", cls: "tzs-btn tzs-tpl-arrow-btn", text: "↓" });
      dnBtn.disabled = idx === blocks.length - 1;
      dnBtn.setAttribute("aria-label", "Move " + b.label + " down");
      dnBtn.addEventListener("click", () => {
        const tmp = blocks[idx + 1];
        blocks[idx + 1] = blocks[idx];
        blocks[idx] = tmp;
        this.rerender();
      });

      if (b.enabled) {
        const opts = card.createDiv({ cls: "tzs-tpl-block-opts" });
        if (b.type === "header") {
          this.addMiniSelect(opts, "Style", b.style, [
            ["callout", "Callout"],
            ["heading", "Heading"],
            ["minimal", "Minimal"],
          ], (v) => { b.style = v; this.updateLivePreviewOnly(); });
          this.addMiniSelect(opts, "Citation", b.citationStyle, [
            ["apa7", "APA 7"],
            ["chicago", "Chicago"],
            ["mla9", "MLA 9"],
            ["ieee", "IEEE"],
            ["compact", "Compact"],
          ], (v) => { b.citationStyle = v; this.updateLivePreviewOnly(); });
          this.addMiniCheck(opts, "Links", b.showLinks, (v) => { b.showLinks = v; this.updateLivePreviewOnly(); });
          this.addMiniCheck(opts, "Tags", b.showTags, (v) => { b.showTags = v; this.updateLivePreviewOnly(); });
        } else if (b.type === "abstract") {
          this.addMiniSelect(opts, "Style", b.style, [
            ["collapsible", "Collapsible"],
            ["open", "Open Callout"],
            ["plain", "Plain Heading"],
          ], (v) => { b.style = v; this.updateLivePreviewOnly(); });
        } else if (b.type === "annotations") {
          this.addMiniSelect(opts, "Group", b.groupBy, [
            ["none", "None"],
            ["page", "Page"],
            ["slot", "9-Slot Category"],
            ["tag", "Tag"],
            ["pdf", "PDF"],
          ], (v) => { b.groupBy = v; this.updateLivePreviewOnly(); });
          this.addMiniSelect(opts, "Format", b.format, [
            ["bullet", "Bullet"],
            ["callout", "Callout"],
            ["blockquote", "Blockquote"],
            ["table", "Table"],
          ], (v) => { b.format = v; this.updateLivePreviewOnly(); });
          this.addMiniCheck(opts, "Slot Labels", b.showSemanticLabels, (v) => { b.showSemanticLabels = v; this.updateLivePreviewOnly(); });
          this.addMiniCheck(opts, "Highlight Color", b.showHighlightColor, (v) => { b.showHighlightColor = v; this.updateLivePreviewOnly(); });
          this.addMiniCheck(opts, "^block-id", b.preserveBlockIds, (v) => { b.preserveBlockIds = v; this.rerender(); });
          card.createDiv({
            cls: "tzs-tpl-safety-badge " + (b.preserveBlockIds ? "is-safe" : "is-warn"),
            text: b.preserveBlockIds
              ? "🛡️ ^block-id Provenance Safe — links from drafts stay pinned on re-sync"
              : "⚠ ^block-id disabled — Citation Provenance & Evidence Loom links will break across re-syncs",
          });
        } else if (b.type === "zotero_notes") {
          this.addMiniSelect(opts, "Mode", b.mode, [
            ["inline", "Inline (Highlights Preserved)"],
            ["linked", "Linked List Only"],
            ["excluded", "Excluded"],
          ], (v) => { b.mode = v; this.updateLivePreviewOnly(); });
        } else {
          const hIn = opts.createEl("input", { type: "text", cls: "tzs-input tzs-tpl-mini-input", placeholder: "Section heading" });
          hIn.value = b.heading || "";
          hIn.addEventListener("input", () => { b.heading = hIn.value; this.updateLivePreviewOnly(); });
        }
      }
    }

    // 5. Power-User Escape Hatch (Custom Vault .md Template)
    const escDetails = left.createEl("details", { cls: "tzs-tpl-card tzs-tpl-escape" });
    escDetails.open = this._escapeOpen;
    escDetails.addEventListener("toggle", () => { this._escapeOpen = escDetails.open; });
    escDetails.createEl("summary", { cls: "tzs-tpl-section-title", text: "5. Power-User Custom .md Template (Escape Hatch)" });
    const escBody = escDetails.createDiv({ cls: "tzs-tpl-escape-body" });
    const useChkLbl = escBody.createEl("label", {
      cls: "tzs-tpl-fm-item" + (this.draft.customTemplateMode ? " is-on" : " is-off"),
    });
    const useChk = useChkLbl.createEl("input", { type: "checkbox" });
    useChk.checked = Boolean(this.draft.customTemplateMode);
    useChkLbl.createSpan({ text: "Use custom Vault .md template file instead of visual blocks" });
    useChk.addEventListener("change", () => {
      this.draft.customTemplateMode = useChk.checked;
      useChkLbl.toggleClass("is-on", useChk.checked);
      useChkLbl.toggleClass("is-off", !useChk.checked);
      this.updateLivePreviewOnly();
    });

    const fileRow = escBody.createDiv({ cls: "tzs-tpl-field-row" });
    const fpIn = fileRow.createEl("input", { type: "text", cls: "tzs-input tzs-tpl-input", placeholder: "_Templates/Zotero_Note.md" });
    fpIn.value = this.draft.customTemplateFile || "";
    fpIn.addEventListener("input", () => {
      this.draft.customTemplateFile = fpIn.value;
    });
    const loadBtn = fileRow.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Load" });
    loadBtn.addEventListener("click", async () => {
      await this.loadCustomTemplateFileIfSet();
      this.rerender();
    });
    const starterBtn = fileRow.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Insert Starter" });
    starterBtn.addEventListener("click", () => {
      this.customTemplateText = [
        "# {{title}}",
        "",
        "{{apaCitation}}",
        "",
        "## Synthesis",
        "",
        "## Annotations",
        core.SYNC_START,
        "{{annotations}}",
        core.SYNC_END,
        "",
        "## Zotero Notes",
        core.NOTES_START,
        "{{zoteroNotes}}",
        core.NOTES_END,
      ].join("\n");
      this.draft.customTemplateMode = true;
      this.rerender();
    });

    const customTa = escBody.createEl("textarea", { cls: "tzs-tpl-custom-ta", placeholder: "Paste or load a custom Markdown template using {{tokens}}…" });
    customTa.value = this.customTemplateText;
    const valBadge = escBody.createDiv({ cls: "tzs-tpl-safety-badge" });
    const refreshVal = () => {
      const check = templateCore.validateCustomTemplateText(customTa.value);
      valBadge.removeClass("is-safe", "is-warn");
      if (check.hasSyncFences) {
        valBadge.addClass("is-safe");
        valBadge.textContent = "✓ Protection fences detected (TNT_SYNC_START/END) — safe for anti-overwrite re-syncs.";
      } else {
        valBadge.addClass("is-warn");
        valBadge.textContent = "⚠ " + (check.warnings[0] || "Missing TNT_SYNC protection fences.");
      }
    };
    refreshVal();
    customTa.addEventListener("input", () => {
      this.customTemplateText = customTa.value;
      refreshVal();
      if (this.draft.customTemplateMode) this.updateLivePreviewOnly();
    });

    const tokList = escBody.createDiv({ cls: "tzs-tpl-chip-row" });
    for (let i = 0; i < templateCore.CUSTOM_TEMPLATE_TOKENS.length; i++) {
      const tk = templateCore.CUSTOM_TEMPLATE_TOKENS[i];
      const tb = tokList.createEl("button", { type: "button", cls: "tzs-tpl-tok-chip", text: tk });
      tb.addEventListener("click", () => {
        customTa.value += (customTa.value && !customTa.value.endsWith("\n") ? " " : "") + tk;
        this.customTemplateText = customTa.value;
        refreshVal();
        if (this.draft.customTemplateMode) this.updateLivePreviewOnly();
      });
    }
  }

  addMiniSelect(parent, label, current, options, onChange) {
    const wrap = parent.createDiv({ cls: "tzs-tpl-mini-field" });
    wrap.createSpan({ cls: "tzs-tpl-mini-lbl", text: label });
    const s = wrap.createEl("select", { cls: "tzs-tpl-mini-select" });
    for (let i = 0; i < options.length; i++) {
      const o = s.createEl("option", { value: options[i][0], text: options[i][1] });
      if (options[i][0] === current) o.selected = true;
    }
    s.addEventListener("change", () => onChange(s.value));
  }

  addMiniCheck(parent, label, checked, onChange) {
    const initOn = Boolean(checked);
    const lbl = parent.createEl("label", {
      cls: "tzs-tpl-mini-check" + (initOn ? " is-on" : " is-off"),
      attr: {
        "aria-label": initOn
          ? `${label}: ON (included) — click to turn OFF`
          : `${label}: OFF (excluded) — click to turn ON`,
        "data-tooltip-position": "top",
      },
    });
    const c = lbl.createEl("input", { type: "checkbox" });
    c.checked = initOn;
    lbl.createSpan({ text: label });
    c.addEventListener("change", () => {
      lbl.toggleClass("is-on", c.checked);
      lbl.toggleClass("is-off", !c.checked);
      lbl.setAttribute(
        "aria-label",
        c.checked
          ? `${label}: ON (included) — click to turn OFF`
          : `${label}: OFF (excluded) — click to turn ON`
      );
      onChange(c.checked);
    });
  }

  renderRightPreview(right) {
    const pHead = right.createDiv({ cls: "tzs-tpl-preview-head" });
    pHead.createSpan({ cls: "tzs-tpl-section-title", text: "Real-Paper Live Preview" });
    const modeBtns = pHead.createDiv({ cls: "tzs-tpl-seg is-compact" });
    const srcBtn = modeBtns.createEl("button", {
      type: "button",
      cls: "tzs-tpl-seg-btn" + (this.previewMode === "source" ? " is-active" : ""),
      text: "Markdown Source",
    });
    const renBtn = modeBtns.createEl("button", {
      type: "button",
      cls: "tzs-tpl-seg-btn" + (this.previewMode === "rendered" ? " is-active" : ""),
      text: "Rendered Preview",
    });
    srcBtn.addEventListener("click", () => {
      this.previewMode = "source";
      srcBtn.addClass("is-active");
      renBtn.removeClass("is-active");
      this.updateLivePreviewOnly();
    });
    renBtn.addEventListener("click", () => {
      this.previewMode = "rendered";
      renBtn.addClass("is-active");
      srcBtn.removeClass("is-active");
      this.updateLivePreviewOnly();
    });

    const sampleRow = right.createDiv({ cls: "tzs-tpl-sample-row" });
    const sSel = sampleRow.createEl("select", { cls: "tzs-tpl-select tzs-tpl-sample-select", attr: { "aria-label": "Preview sample paper" } });
    for (let i = 0; i < this.samples.length; i++) {
      const opt = sSel.createEl("option", { value: String(i), text: this.samples[i].label });
      if (i === this.selectedSampleIdx) opt.selected = true;
    }
    sSel.addEventListener("change", () => {
      this.selectedSampleIdx = Number(sSel.value) || 0;
      this.updateLivePreviewOnly();
    });

    this._metaStripEl = right.createDiv({ cls: "tzs-tpl-meta-strip tzs-muted" });
    this._previewHost = right.createDiv({ cls: "tzs-tpl-preview-host" });
    this.updateLivePreviewOnly();
  }
}

module.exports = { TemplateStudioModal };
