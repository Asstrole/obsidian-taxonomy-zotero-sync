"use strict";
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");

const ROOT_DIR = path.resolve(__dirname, "..");
const MAIN_SRC = fs.readFileSync(path.join(ROOT_DIR, "src/main.js"), "utf8");
const STYLES_CSS = fs.readFileSync(path.join(ROOT_DIR, "styles.css"), "utf8");

function createMiniDomDoc() {
  const doc = {
    body: null,
    defaultView: {
      requestAnimationFrame(cb) {
        cb();
      },
    },
    createElement(tag) {
      return makeEl(tag, {}, doc);
    },
  };
  function makeEl(tag, opts, ownerDoc) {
    const o = opts && typeof opts === "object" ? opts : {};
    const classSet = new Set();
    if (o.cls) {
      for (const c of String(o.cls).split(/\s+/).filter(Boolean)) classSet.add(c);
    }
    const attrs = Object.assign({}, o.attr || {});
    if (o.type) attrs.type = o.type;
    if (o.placeholder) attrs.placeholder = o.placeholder;
    const el = {
      tagName: String(tag || "div").toUpperCase(),
      ownerDocument: ownerDoc,
      isConnected: true,
      children: [],
      parentElement: null,
      textContent: o.text != null ? String(o.text) : "",
      value: o.value != null ? String(o.value) : "",
      disabled: false,
      dataset: {},
      attrs,
      listeners: {},
      style: {
        _props: {},
        display: "",
        paddingLeft: "",
        setProperty(k, v) {
          this._props[k] = String(v);
        },
        getPropertyValue(k) {
          return this._props[k] || "";
        },
      },
      classList: {
        contains(c) {
          return classSet.has(c);
        },
        add(...cs) {
          for (const c of cs) classSet.add(c);
        },
        remove(...cs) {
          for (const c of cs) classSet.delete(c);
        },
        toArray() {
          return Array.from(classSet);
        },
      },
      addClass(...cs) {
        for (const c of cs) {
          for (const part of String(c || "").split(/\s+/).filter(Boolean)) classSet.add(part);
        }
      },
      removeClass(...cs) {
        for (const c of cs) {
          for (const part of String(c || "").split(/\s+/).filter(Boolean)) classSet.delete(part);
        }
      },
      toggleClass(c, on) {
        if (on) this.addClass(c);
        else this.removeClass(c);
      },
      hasClass(c) {
        return classSet.has(c);
      },
      empty() {
        this.children = [];
        this.textContent = "";
      },
      setAttribute(k, v) {
        this.attrs[k] = String(v);
      },
      getAttribute(k) {
        return this.attrs[k] || null;
      },
      hasAttribute(k) {
        return Object.prototype.hasOwnProperty.call(this.attrs, k);
      },
      removeAttribute(k) {
        delete this.attrs[k];
      },
      appendChild(child) {
        if (child) {
          child.parentElement = this;
          this.children.push(child);
        }
        return child;
      },
      createEl(childTag, childOpts) {
        const ch = makeEl(childTag, childOpts, ownerDoc);
        this.appendChild(ch);
        return ch;
      },
      createDiv(childOpts) {
        return this.createEl("div", childOpts);
      },
      createSpan(childOpts) {
        return this.createEl("span", childOpts);
      },
      addEventListener(evt, fn) {
        if (!this.listeners[evt]) this.listeners[evt] = [];
        this.listeners[evt].push(fn);
      },
      trigger(evt, payload) {
        const fns = this.listeners[evt] || [];
        const ev = Object.assign(
          {
            preventDefault() {},
            stopPropagation() {},
          },
          payload || {}
        );
        const results = [];
        for (const fn of fns) results.push(fn(ev));
        return results;
      },
      focus() {
        ownerDoc.activeElement = this;
      },
      findAll(pred) {
        const acc = [];
        const walk = (node) => {
          if (pred(node)) acc.push(node);
          for (const ch of node.children || []) walk(ch);
        };
        walk(this);
        return acc;
      },
      fullText() {
        let s = this.textContent || "";
        for (const ch of this.children || []) s += " " + ch.fullText();
        return s.replace(/\s+/g, " ").trim();
      },
    };
    return el;
  }
  doc.body = makeEl("body", { cls: "theme-dark" }, doc);
  return { doc, makeEl };
}

function loadPluginWithStubObsidian(doc, makeEl) {
  class TFile {
    constructor(filePath) {
      this.path = filePath || "";
      const slash = this.path.lastIndexOf("/");
      this.name = slash >= 0 ? this.path.slice(slash + 1) : this.path;
      const dot = this.name.lastIndexOf(".");
      this.extension = dot >= 0 ? this.name.slice(dot + 1) : "";
      this.basename = dot >= 0 ? this.name.slice(0, dot) : this.name;
      this.parent = { path: slash >= 0 ? this.path.slice(0, slash) : "/" };
    }
  }
  class Modal {
    constructor(app) {
      this.app = app;
      this.modalEl = makeEl("div", { cls: "modal" }, doc);
      this.titleEl = this.modalEl.createDiv({ cls: "modal-title" });
      this.contentEl = this.modalEl.createDiv({ cls: "modal-content" });
      this.closed = false;
    }
    open() {
      if (typeof this.onOpen === "function") this.onOpen();
    }
    close() {
      this.closed = true;
      if (typeof this.onClose === "function") this.onClose();
    }
  }
  const stubObsidian = {
    Modal,
    TFile,
    Plugin: class {},
    ItemView: class {},
    PluginSettingTab: class {},
    Setting: class {},
    Menu: class {},
    Notice: class {},
    MarkdownView: class {},
    WorkspaceLeaf: class {},
    Platform: { isMobile: false },
    normalizePath: (p) => String(p || "").replace(/\\/g, "/").replace(/^\/+|\/+$/g, ""),
    requestUrl: async () => ({ status: 200, text: "{}" }),
    setIcon(el, name) {
      el.setAttribute("data-icon", String(name || ""));
    },
    setTooltip(el, tip) {
      el.setAttribute("data-tip", String(tip || ""));
    },
  };

  const mainPath = path.join(ROOT_DIR, "src/main.js");
  delete require.cache[mainPath];
  const origLoad = Module._load;
  Module._load = function (req, parent, isMain) {
    if (req === "obsidian") return stubObsidian;
    return origLoad.call(this, req, parent, isMain);
  };
  try {
    return { PluginCls: require(mainPath), TFile };
  } finally {
    Module._load = origLoad;
  }
}

describe("Unified Avionics 3-Mode Browser Chassis (ZoteroDestinationPickerModal · PdfPickerModal · VaultFolderPickerModal)", () => {
  it("unifies PdfPickerModal onto the Avionics 3-Mode chassis with ACTIVE SOURCE readout, ✕ Clear, rich 2-line rows, quick picks, ↑/↓/Enter, and 5-swatch Vault Color sync", async () => {
    const { doc, makeEl } = createMiniDomDoc();
    const { PluginCls, TFile } = loadPluginWithStubObsidian(doc, makeEl);
    const { PdfPickerModal } = PluginCls;

    const writtenFiles = new Map();
    const triageSettings = { vaultDestAccentColor: "gold" };
    let triageSaved = 0;
    let syncSaved = 0;

    const mockPlugin = {
      settings: {
        vaultDestAccentColor: "gold",
        literatureFolder: "_Literature_Notes",
      },
      async saveSettings() {
        syncSaved++;
      },
      refreshWorkspaceViews() {},
      getEffectiveTheme: () => "dark",
      getIndexedLibraries: () => [
        {
          apiPath: "users/0",
          type: "user",
          name: "My Library",
          collections: [
            { key: "COLROOT", data: { key: "COLROOT", name: "Cognitive Architecture", parentCollection: false } },
            { key: "COLSUB", data: { key: "COLSUB", name: "Working Memory", parentCollection: "COLROOT" } },
          ],
        },
        {
          apiPath: "groups/42",
          type: "group",
          name: "Institutional Lab",
          collections: [],
        },
      ],
      getSyncMatrixRows: () => [
        { id: "users/0:SW88", key: "SW88", libraryScope: "users/0", lastReadAt: 1700000000000, hasPdf: true },
        { id: "groups/42:OS90", key: "OS90", libraryScope: "groups/42", lastReadAt: 0, hasPdf: true },
      ],
      getOpenWorkspaceHarvestQuickSources: () => [
        {
          id: "zot:users/0:ATTSW88",
          kind: "zotero",
          libraryScope: "users/0",
          itemKey: "SW88",
          attachmentKey: "ATTSW88",
          title: "Cognitive load during problem solving",
          quickBadge: "ACTIVE PDF",
        },
      ],
    };

    const mockApp = {
      vault: {
        configDir: ".obsidian",
        adapter: {
          exists: async (p) => writtenFiles.has(p),
          read: async (p) => writtenFiles.get(p) || "{}",
          write: async (p, txt) => {
            writtenFiles.set(p, txt);
          },
        },
        getFiles: () => [
          new TFile("_Literature_Notes/@sweller1988.md"),
          new TFile("_Literature_Notes/Subtopic/Vaswani_2017.pdf"),
        ],
      },
      plugins: {
        plugins: {
          "taxonomy-zotero-sync": mockPlugin,
          "taxonomy-pdf-triage": {
            settings: triageSettings,
            async saveSettings() {
              triageSaved++;
            },
          },
        },
      },
    };
    mockPlugin.app = mockApp;

    const sources = [
      {
        id: "zot:users/0:ATTSW88",
        kind: "zotero",
        libraryScope: "users/0",
        itemKey: "SW88",
        attachmentKey: "ATTSW88",
        collectionKeys: ["COLSUB"],
        title: "Cognitive load during problem solving",
        authorYear: "Sweller (1988)",
        citekey: "sweller1988",
        label: "Sweller (1988) — Cognitive load during problem solving",
      },
      {
        id: "zot:groups/42:ATTOS90",
        kind: "zotero",
        libraryScope: "groups/42",
        itemKey: "OS90",
        attachmentKey: "ATTOS90",
        collectionKeys: [],
        title: "Governing the Commons",
        authorYear: "Ostrom (1990)",
        citekey: "ostrom1990",
        label: "Ostrom (1990) — Governing the Commons",
      },
      {
        id: "vaultpaper:_Literature_Notes/@sweller1988.md",
        kind: "vault",
        vaultPath: "_Literature_Notes/@sweller1988.md",
        folderPath: "_Literature_Notes",
        title: "Cognitive load synthesis note",
        authorYear: "Sweller (1988)",
        citekey: "sweller1988",
        label: "[Vault .md] Cognitive load synthesis note",
      },
      {
        id: "vault:_Literature_Notes/Subtopic/Vaswani_2017.pdf",
        kind: "vault",
        vaultPath: "_Literature_Notes/Subtopic/Vaswani_2017.pdf",
        folderPath: "_Literature_Notes/Subtopic",
        title: "Attention Is All You Need",
        authorYear: "Vaswani (2017)",
        citekey: "vaswani2017",
        label: "[Vault] Vaswani_2017",
      },
    ];

    let pickedResult = "unset";
    const modal = new PdfPickerModal(
      mockApp,
      mockPlugin,
      "Select PDF or Markdown File to Harvest",
      sources,
      "zot:users/0:ATTSW88",
      (picked) => {
        pickedResult = picked;
      },
      {
        nounPlural: "PDFs & Notes",
        allZoteroLabel: "All Zotero PDFs",
        allVaultLabel: "All Vault PDFs & Notes",
      }
    );
    modal.open();

    // Wide Avionics shell + ACTIVE SOURCE readout in Zotero Blue + ✕ Clear button
    assert.ok(modal.modalEl.hasClass("tzs-picker-modal-wide"));
    assert.ok(modal.modalEl.hasClass("tzs-dest-modal-shell"));
    const headerTxt = modal.contentEl.fullText();
    assert.ok(headerTxt.includes("ACTIVE SOURCE"), "Expected ACTIVE SOURCE readout kicker");
    assert.ok(headerTxt.includes("Search All (4)"), "Expected live count on Search All (4)");
    assert.ok(headerTxt.includes("Zotero Collections (2)"), "Expected live count on Zotero Collections (2)");
    assert.ok(headerTxt.includes("Vault Folders (2)"), "Expected live count on Vault Folders (2)");

    // Rich structured rows + telemetry stamps + OPEN IN WORKSPACE quick strip
    assert.ok(headerTxt.includes("OPEN IN WORKSPACE"), "Expected OPEN IN WORKSPACE quick-pick bar");
    assert.ok(headerTxt.includes("OPEN IN READER"), "Expected OPEN IN READER stamp on active reader PDF");
    assert.ok(headerTxt.includes("ZOTERO PDF"), "Expected ZOTERO PDF stamp");
    assert.ok(headerTxt.includes("SHARED"), "Expected SHARED stamp on group item");
    assert.ok(headerTxt.includes("VAULT .MD"), "Expected VAULT .MD stamp");
    assert.ok(headerTxt.includes("VAULT PDF"), "Expected VAULT PDF stamp");
    assert.ok(headerTxt.includes("✓ CURRENT"), "Expected ✓ CURRENT stamp on active source");
    assert.ok(headerTxt.includes("@sweller1988"), "Expected @citekey metadata subtitle");

    // Keyboard navigation: ArrowDown -> ArrowDown -> Enter selects 3rd item (Vault .md)
    const searchInput = modal.contentEl.findAll((n) => n.tagName === "INPUT" && n.hasClass("tzs-picker-search"))[0];
    assert.ok(searchInput, "Expected search input");
    searchInput.trigger("keydown", { key: "ArrowDown" });
    searchInput.trigger("keydown", { key: "ArrowDown" });
    assert.equal(modal.focusedIdx, 2);
    searchInput.trigger("keydown", { key: "Enter" });
    assert.equal(pickedResult && pickedResult.id, "vaultpaper:_Literature_Notes/@sweller1988.md");

    // Switch to Mode 2 (Zotero Collections): verify Zotero Blue tree + Expand/Collapse + Recently Read
    const modal2 = new PdfPickerModal(
      mockApp,
      mockPlugin,
      "Select PDF or Markdown File to Harvest",
      sources,
      "vaultpaper:_Literature_Notes/@sweller1988.md",
      (p) => {
        pickedResult = p;
      },
      { defaultMode: "zotero", nounPlural: "PDFs & Notes" }
    );
    modal2.open();
    const zotTxt = modal2.contentEl.fullText();
    assert.ok(zotTxt.includes("ZOTERO LIBRARIES") && zotTxt.includes("▸ Expand") && zotTxt.includes("Recently Read"));
    const zotColIcons = modal2.contentEl.findAll((n) => n.hasClass("tzs-tree-icon") && n.hasClass("is-folder"));
    assert.ok(zotColIcons.length >= 1 && zotColIcons.every((ic) => ic.hasClass("is-zotero-dest-blue")));

    // Switch to Mode 3 (Vault Folders): verify 5-dot Vault Color swatch selector & cross-plugin sync
    const vaultModeBtn = modal2.contentEl.findAll(
      (n) => n.tagName === "BUTTON" && n.hasClass("tzs-dest-mode-btn") && n.fullText().includes("Vault Folders")
    )[0];
    vaultModeBtn.trigger("click");
    assert.equal(modal2.mode, "vault");
    const swatchDots = modal2.contentEl.findAll((n) => n.tagName === "BUTTON" && n.hasClass("tzs-vault-color-dot"));
    assert.equal(swatchDots.length, 5, "Expected 5 Vault Color swatch dots in Mode 3");
    const violetDot = swatchDots.find((d) => d.getAttribute("data-vault-color") === "violet");
    await Promise.all(violetDot.trigger("click"));
    assert.equal(mockPlugin.settings.vaultDestAccentColor, "violet");
    assert.equal(triageSettings.vaultDestAccentColor, "violet");
    assert.ok(syncSaved >= 1 && triageSaved >= 1);
    const savedPrefs = JSON.parse(writtenFiles.get(".obsidian/aporia-ui-prefs.json") || "{}");
    assert.equal(savedPrefs.vaultDestAccentColor, "violet");
    assert.equal(modal2.contentEl.style.getPropertyValue("--tzs-vault-dest-accent"), "#a78bfa");

    // Inline ✕ Clear button clears selection
    const clearBtn = modal2.contentEl.findAll(
      (n) => n.tagName === "BUTTON" && n.hasClass("tzs-dest-header-clear-btn")
    )[0];
    assert.ok(clearBtn, "Expected inline ✕ Clear button when currentId is set");
    clearBtn.trigger("click");
    assert.equal(pickedResult, null);

    // Vault-only E-Ink mode keeps 3 helpful modes (Search All · Vault Folders · Recent & Root)
    const einkModal = new PdfPickerModal(
      mockApp,
      mockPlugin,
      "Select Annotated Tablet / E-Ink PDF",
      sources.filter((s) => s.kind === "vault"),
      "",
      () => {},
      { vaultOnly: true, nounPlural: "PDFs" }
    );
    einkModal.open();
    const einkTxt = einkModal.contentEl.fullText();
    assert.ok(
      einkTxt.includes("Search All (2)") &&
        einkTxt.includes("Vault Folders (") &&
        einkTxt.includes("Recent & Root") &&
        einkTxt.includes("None selected") &&
        einkTxt.includes("Vault Color:"),
      "Vault-only E-Ink picker must render all 3 helpful modes + None selected readout + 5-swatch Vault Color"
    );
  });

  it("unifies VaultFolderPickerModal & ZoteroDestinationPickerModal onto shared Avionics header readout, 5-swatch Vault Color, and + New Vault Folder", async () => {
    const { doc, makeEl } = createMiniDomDoc();
    const { PluginCls, TFile } = loadPluginWithStubObsidian(doc, makeEl);
    const { VaultFolderPickerModal, ZoteroDestinationPickerModal } = PluginCls;

    const createdFolders = [];
    const mockPlugin = {
      settings: { vaultDestAccentColor: "emerald", literatureFolder: "_Literature_Notes" },
      async saveSettings() {},
      getEffectiveTheme: () => "dark",
      buildDestinationCatalog: null,
    };
    const mockApp = {
      vault: {
        configDir: ".obsidian",
        getFiles: () => [new TFile("_Literature_Notes/Topic_A/Note1.md")],
        getAllLoadedFiles: () => [],
        getAbstractFileByPath: (p) => (createdFolders.includes(p) ? { path: p } : null),
        createFolder: async (p) => {
          createdFolders.push(p);
        },
      },
      plugins: { plugins: { "taxonomy-zotero-sync": mockPlugin } },
    };
    mockPlugin.app = mockApp;

    let pickedFolder = null;
    const vfModal = new VaultFolderPickerModal(
      mockApp,
      mockPlugin,
      { heading: "Save Audit Report to Vault Folder", currentFolder: "_Literature_Notes/_Frontier_Inbox" },
      (folderStr) => {
        pickedFolder = folderStr;
      }
    );
    vfModal.open();
    const vfTxt = vfModal.contentEl.fullText();
    assert.ok(vfModal.modalEl.hasClass("tzs-dest-modal-shell"));
    assert.ok(vfTxt.includes("ACTIVE FOLDER") && vfTxt.includes("_Literature_Notes/_Frontier_Inbox"));
    assert.ok(
      vfTxt.includes("Search Folders (") &&
        vfTxt.includes("Vault Folder Tree (") &&
        vfTxt.includes("Staging & Quick") &&
        vfTxt.includes("Vault Color:") &&
        vfTxt.includes("+ New Vault Folder")
    );
    assert.equal(vfModal.contentEl.style.getPropertyValue("--tzs-vault-dest-accent"), "#34d399");

    // Create & Select a new nested Vault folder
    const newFolderBtn = vfModal.contentEl.findAll(
      (n) => n.tagName === "BUTTON" && n.fullText().includes("+ New Vault Folder")
    )[0];
    newFolderBtn.trigger("click");
    const newInp = vfModal.contentEl.findAll(
      (n) => n.tagName === "INPUT" && (n.getAttribute("placeholder") || "").includes("New vault folder path")
    )[0];
    newInp.value = "_Literature_Notes/Reviews_2027";
    newInp.trigger("input");
    const createBtn = vfModal.contentEl.findAll(
      (n) => n.tagName === "BUTTON" && n.fullText().includes("Create & Select")
    )[0];
    await Promise.all(createBtn.trigger("click"));
    assert.deepEqual(createdFolders, ["_Literature_Notes", "_Literature_Notes/Reviews_2027"]);
    assert.equal(pickedFolder, "_Literature_Notes/Reviews_2027");

    // ZoteroDestinationPickerModal ACTIVE TARGET readout uses Zotero Blue vs Vault Color
    const destModal = new ZoteroDestinationPickerModal(
      mockApp,
      mockPlugin,
      { allowVaultFolders: true, currentDestId: "vault::_Literature_Notes" },
      () => {}
    );
    destModal.open();
    const miniScopes = destModal.contentEl.findAll((n) => n.hasClass("tzs-dest-mini-scope"));
    assert.ok(miniScopes.some((s) => s.hasClass("is-vault-dest-colored")), "Vault target readout must use is-vault-dest-colored");
  });

  it("harmonizes trigger picker cards across Harvest File, Split PDF, Snowball Paper, Intake Rules, Dual-PDF & E-Ink with zero UIX guardrail violations", () => {
    assert.ok(
      MAIN_SRC.includes("prepareUnified3ModeModalShell") &&
        MAIN_SRC.includes("renderUnified3ModeHeaderBar") &&
        MAIN_SRC.includes("renderUnifiedVaultColorPicker") &&
        MAIN_SRC.includes("persistSharedVaultDestAccentColor"),
      "All 3 browser modals must share the unified Avionics 3-Mode Browser chassis & shared Vault Color persistence"
    );
    assert.ok(
      MAIN_SRC.includes("tzs-source-paper-pick-btn is-zotero-dest-blue") &&
        MAIN_SRC.includes('isSnowVault ? " is-vault-dest-colored" : " is-zotero-dest-blue"') &&
        MAIN_SRC.includes('isSplitVault ? " is-vault-dest-colored" : " is-zotero-dest-blue"') &&
        STYLES_CSS.includes("button.tzs-frontier-paper-picker.has-paper.is-zotero-dest-blue") &&
        STYLES_CSS.includes("button.tzs-frontier-paper-picker.has-paper.is-vault-dest-colored"),
      "Snowball Paper, Harvest File, Split PDF, Intake Rules, Dual-PDF & E-Ink trigger pickers must harmonize Zotero Blue vs Vault Color"
    );
    assert.equal(/!important/i.test(STYLES_CSS), false, "styles.css must contain 0 !important");
    assert.equal(/:has\s*\(/.test(STYLES_CSS), false, "styles.css must contain 0 :has()");
  });
});
