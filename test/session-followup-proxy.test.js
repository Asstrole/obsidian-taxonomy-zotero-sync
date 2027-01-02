"use strict";
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");

const ROOT_DIR = path.resolve(__dirname, "..");
const MAIN_SRC = fs.readFileSync(path.join(ROOT_DIR, "src/main.js"), "utf8");
const PDF_READER_SRC = fs.readFileSync(path.join(ROOT_DIR, "src/ui/pdf-reader-view.js"), "utf8");
const STYLES_CSS = fs.readFileSync(path.join(ROOT_DIR, "styles.css"), "utf8");
const sentinel = require(path.join(ROOT_DIR, "src/core/sentinel-core.js"));

function createStubDomDoc() {
  const docListeners = {};
  const doc = {
    body: null,
    activeElement: null,
    defaultView: {
      innerWidth: 1360,
      innerHeight: 900,
      openedUrls: [],
      open(u) {
        this.openedUrls.push(u);
      },
      focus() {},
      requestAnimationFrame(cb) {
        cb();
      },
      DOMParser: class StubDOMParser {
        parseFromString(xmlStr) {
          const svgEl = makeEl(
            "svg",
            {
              attr: {
                viewBox: "0 0 880 620",
                role: "img",
                "aria-label": "PRISMA 2020 Flow Diagram",
              },
              text: String(xmlStr || ""),
            },
            doc
          );
          return { documentElement: svgEl };
        }
      },
    },
    importNode(node) {
      return node;
    },
    createElement(tag) {
      return makeEl(tag, {}, doc);
    },
    createElementNS(_ns, tag) {
      return makeEl(tag, {}, doc);
    },
    addEventListener(evt, fn) {
      if (!docListeners[evt]) docListeners[evt] = [];
      docListeners[evt].push(fn);
    },
    removeEventListener(evt, fn) {
      if (!docListeners[evt]) return;
      docListeners[evt] = docListeners[evt].filter((f) => f !== fn);
    },
    triggerKeydown(key) {
      const fns = (docListeners.keydown || []).slice();
      for (const fn of fns) {
        fn({
          key,
          preventDefault() {},
          stopPropagation() {},
          stopImmediatePropagation() {},
        });
      }
    },
  };

  function makeEl(tag, opts, ownerDoc) {
    const o = opts && typeof opts === "object" ? opts : {};
    const classSet = new Set();
    const syncClassStr = (str) => {
      classSet.clear();
      for (const c of String(str || "").split(/\s+/).filter(Boolean)) classSet.add(c);
    };
    if (o.cls) syncClassStr(o.cls);
    const attrs = Object.assign({}, o.attr || {});
    if (o.type) attrs.type = o.type;
    if (o.placeholder) attrs.placeholder = o.placeholder;

    const el = {
      tagName: String(tag || "div").toUpperCase(),
      ownerDocument: ownerDoc,
      isConnected: true,
      children: [],
      parentNode: null,
      parentElement: null,
      textContent: o.text != null ? String(o.text) : "",
      value: o.value != null ? String(o.value) : "",
      placeholder: o.placeholder || attrs.placeholder || "",
      type: o.type || attrs.type || "",
      checked: false,
      disabled: false,
      scrollTop: 0,
      dataset: {},
      attrs,
      listeners: {},
      style: {
        _props: {},
        width: "",
        left: "",
        top: "",
        display: "",
        setProperty(k, v) {
          this._props[k] = String(v);
        },
        getPropertyValue(k) {
          return this._props[k] || "";
        },
      },
      get className() {
        return Array.from(classSet).join(" ");
      },
      set className(v) {
        syncClassStr(v);
      },
      get firstChild() {
        return this.children[0] || null;
      },
      classList: {
        contains: (c) => classSet.has(c),
        add: (...cs) => cs.forEach((c) => syncAdd(c)),
        remove: (...cs) => cs.forEach((c) => classSet.delete(c)),
        toggle: (c, force) => {
          const on = force !== undefined ? Boolean(force) : !classSet.has(c);
          if (on) syncAdd(c);
          else classSet.delete(c);
          return on;
        },
      },
      addClass(...cs) {
        for (const c of cs) syncAdd(c);
      },
      removeClass(...cs) {
        for (const c of cs) {
          for (const p of String(c || "").split(/\s+/).filter(Boolean)) classSet.delete(p);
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
        for (const ch of this.children) {
          ch.parentNode = null;
          ch.parentElement = null;
        }
        this.children = [];
        this.textContent = "";
      },
      setAttribute(k, v) {
        this.attrs[k] = String(v);
        if (k === "class") syncClassStr(v);
      },
      getAttribute(k) {
        if (k === "class") return this.className;
        return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null;
      },
      hasAttribute(k) {
        return Object.prototype.hasOwnProperty.call(this.attrs, k);
      },
      removeAttribute(k) {
        delete this.attrs[k];
      },
      appendChild(ch) {
        if (ch) {
          if (ch.parentNode && typeof ch.parentNode.removeChild === "function") {
            ch.parentNode.removeChild(ch);
          }
          ch.parentNode = this;
          ch.parentElement = this;
          this.children.push(ch);
        }
        return ch;
      },
      insertBefore(newNode, refNode) {
        if (!newNode) return newNode;
        if (newNode.parentNode && typeof newNode.parentNode.removeChild === "function") {
          newNode.parentNode.removeChild(newNode);
        }
        newNode.parentNode = this;
        newNode.parentElement = this;
        const idx = refNode ? this.children.indexOf(refNode) : -1;
        if (idx >= 0) this.children.splice(idx, 0, newNode);
        else this.children.push(newNode);
        return newNode;
      },
      removeChild(ch) {
        const idx = this.children.indexOf(ch);
        if (idx >= 0) {
          this.children.splice(idx, 1);
          ch.parentNode = null;
          ch.parentElement = null;
        }
        return ch;
      },
      querySelectorAll(sel) {
        const s = String(sel || "").trim();
        if (!s) return [];
        if (s.startsWith(".")) {
          const cls = s.slice(1);
          return this.findAll((n) => n !== this && n.hasClass(cls));
        }
        if (s === "[data-sentinel-card-id]") {
          return this.findAll((n) => n !== this && n.hasAttribute("data-sentinel-card-id"));
        }
        return this.findAll((n) => n !== this && n.tagName === s.toUpperCase());
      },
      querySelector(sel) {
        return this.querySelectorAll(sel)[0] || null;
      },
      contains(target) {
        if (target === this) return true;
        for (const ch of this.children) {
          if (typeof ch.contains === "function" && ch.contains(target)) return true;
        }
        return false;
      },
      getBoundingClientRect() {
        return { left: 48, top: 72, bottom: 100, right: 208, width: 160, height: 28 };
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
        const fns = (this.listeners[evt] || []).slice();
        const ev = Object.assign(
          {
            target: this,
            currentTarget: this,
            button: 0,
            shiftKey: false,
            preventDefault() {},
            stopPropagation() {},
            stopImmediatePropagation() {},
          },
          payload || {}
        );
        return fns.map((fn) => fn(ev));
      },
      focus() {
        ownerDoc.activeElement = this;
      },
      findAll(pred) {
        const acc = [];
        const walk = (n) => {
          if (pred(n)) acc.push(n);
          for (const ch of n.children || []) walk(ch);
        };
        walk(this);
        return acc;
      },
      findOne(pred) {
        return this.findAll(pred)[0] || null;
      },
      fullText() {
        let s = this.textContent || "";
        for (const ch of this.children || []) s += " " + ch.fullText();
        return s.replace(/\s+/g, " ").trim();
      },
    };

    function syncAdd(raw) {
      for (const p of String(raw || "").split(/\s+/).filter(Boolean)) classSet.add(p);
    }

    return el;
  }

  doc.body = makeEl("body", { cls: "theme-dark" }, doc);
  return { doc, makeEl };
}

function loadPluginModule(customRequestUrl) {
  const { doc, makeEl } = createStubDomDoc();

  class TFile {
    constructor(filePath) {
      this.path = filePath;
      this.name = filePath.split("/").pop();
      const dot = this.name.lastIndexOf(".");
      this.extension = dot >= 0 ? this.name.slice(dot + 1) : "md";
      this.basename = dot >= 0 ? this.name.slice(0, dot) : this.name;
    }
  }

  class Modal {
    constructor(app) {
      this.app = app;
      this.modalEl = makeEl("div", { cls: "modal" }, doc);
      this.titleEl = this.modalEl.createDiv({ cls: "modal-title" });
      this.contentEl = this.modalEl.createDiv({ cls: "modal-content" });
      this._isOpen = false;
    }
    open() {
      this._isOpen = true;
      doc.body.appendChild(this.modalEl);
      if (typeof this.onOpen === "function") this.onOpen();
    }
    close() {
      this._isOpen = false;
      if (typeof this.onClose === "function") this.onClose();
      if (this.modalEl.parentNode) this.modalEl.parentNode.removeChild(this.modalEl);
    }
  }

  class Plugin {
    constructor(app, manifest) {
      this.app = app;
      this.manifest = manifest || { id: "taxonomy-zotero-sync" };
    }
  }

  class ItemView {
    constructor(leaf) {
      this.leaf = leaf;
      this.app = leaf && leaf.app;
      this.containerEl = makeEl("div", { cls: "view-container" }, doc);
      this.containerEl.createDiv({ cls: "view-header" });
      this.contentEl = this.containerEl.createDiv({ cls: "view-content" });
    }
    registerEvent() {}
  }

  const notices = [];
  class Notice {
    constructor(msg) {
      notices.push(String(msg || ""));
    }
  }

  const stubObsidian = {
    Plugin,
    ItemView,
    Modal,
    TFile,
    PluginSettingTab: class {},
    Setting: class {},
    Menu: class {},
    Notice,
    MarkdownView: class {},
    WorkspaceLeaf: class {},
    Platform: { isMobile: false },
    normalizePath: (p) => String(p || "").replace(/\\/g, "/").replace(/^\/+|\/+$/g, ""),
    requestUrl: customRequestUrl || (async () => ({ status: 200, text: "{}", json: {} })),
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
    const PluginCls = require(mainPath);
    return { PluginCls, TFile, doc, makeEl, notices };
  } finally {
    Module._load = origLoad;
  }
}

function createMockHarness(customRequestUrl) {
  const env = loadPluginModule(customRequestUrl);
  const { PluginCls, TFile, doc } = env;
  const vaultFiles = new Map();
  const createdFolders = [];
  const trashedFiles = [];
  const openedPanes = [];
  const browserUrls = [];
  const popoutLeaves = [];
  const sentinelLeaves = [];
  const syncDeskCalls = [];

  const mockApp = {
    vault: {
      configDir: ".obsidian",
      adapter: {
        _disk: new Map(),
        async exists(p) {
          return this._disk.has(p);
        },
        async read(p) {
          return this._disk.get(p) || "";
        },
        async write(p, txt) {
          this._disk.set(p, String(txt));
        },
        async remove(p) {
          this._disk.delete(p);
        },
      },
      getAbstractFileByPath(p) {
        return vaultFiles.get(p) || null;
      },
      async createFolder(p) {
        createdFolders.push(p);
        vaultFiles.set(p, { path: p, children: [] });
      },
      async create(p, content) {
        const tf = new TFile(p);
        tf._content = content;
        vaultFiles.set(p, tf);
        return tf;
      },
      async modify(fileObj, content) {
        fileObj._content = content;
        vaultFiles.set(fileObj.path, fileObj);
      },
      getMarkdownFiles() {
        return Array.from(vaultFiles.values()).filter((v) => v instanceof TFile && v.extension === "md");
      },
    },
    fileManager: {
      async trashFile(af) {
        trashedFiles.push(af.path);
        vaultFiles.delete(af.path);
      },
    },
    workspace: {
      getLeavesOfType(type) {
        if (type === "taxonomy-library-sentinel-workspace") return sentinelLeaves;
        return [];
      },
      getLeaf() {
        const lf = {
          containerEl: doc.body,
          view: null,
          async setViewState(st) {
            lf._viewState = st;
          },
        };
        return lf;
      },
      openPopoutLeaf() {
        const popLeaf = {
          containerEl: doc.body,
          view: null,
          _isPopout: true,
          async setViewState(st) {
            popLeaf._viewState = st;
          },
        };
        popoutLeaves.push(popLeaf);
        return popLeaf;
      },
      revealLeaf() {},
      getActiveFile() {
        return null;
      },
      on() {
        return {};
      },
    },
    plugins: { plugins: {} },
    commands: { commands: {} },
  };

  const plugin = new PluginCls(mockApp, { id: "taxonomy-zotero-sync" });
  plugin.settings = Object.assign(
    {
      literatureFolder: "_Literature_Notes",
      institutionalProxyPrefix: "",
      enableWriteBackRequests: true,
      localPort: 23119,
      compactMode: true,
      bannerCollapsed: true,
    },
    plugin.settings || {}
  );
  plugin._hydratingSentinelSession = false;
  plugin.zoteroWriteBridgeOnline = true;
  plugin.saveSettings = async () => {};
  plugin.getEffectiveTheme = () => "dark";
  plugin.searchIndex = [];
  plugin._matrixRows = [];
  plugin.getSyncMatrixRows = () => plugin._matrixRows;
  plugin.getIndexedLibraries = () => [{ apiPath: "users/0", name: "My Library", editable: true }];
  plugin.getAllIndexedCollections = () => [{ key: "INBOX001", name: "_Frontier_Inbox", libraryScope: "users/0" }];
  plugin.isLibraryScopeEditable = () => true;
  plugin.buildDestinationCatalog = () =>
    sentinel.buildImportDestinationsCatalog({
      libraries: [{ apiPath: "users/0", name: "My Library", editable: true }],
      collections: [{ key: "INBOX001", name: "_Frontier_Inbox", libraryScope: "users/0" }],
      includeInbox: true,
      inboxName: "_Frontier_Inbox",
    });
  plugin.openFileInObsidianPane = async (f, mode) => {
    openedPanes.push({ path: f.path, mode, content: f._content });
  };
  plugin.openUrlInObsidianBrowser = async (url, title, opts) => {
    browserUrls.push({ url, title, opts });
  };
  plugin.openCommandCenter = async (tabId, sub) => {
    syncDeskCalls.push({ tabId, sub });
  };
  plugin.syncNow = async () => {};
  plugin.invalidateMatrixCache = () => {};
  plugin.refreshWorkspaceViews = () => {};
  plugin.refreshSyncViews = () => {};
  plugin.showNotice = (msg) => {
    env.notices.push(String(msg || ""));
  };
  plugin.openModalInWindow = (modal) => {
    modal.open();
    return modal;
  };

  return Object.assign(env, {
    mockApp,
    plugin,
    vaultFiles,
    createdFolders,
    trashedFiles,
    openedPanes,
    browserUrls,
    popoutLeaves,
    sentinelLeaves,
    syncDeskCalls,
  });
}

describe("Library Sentinel Research Session Ledger, Follow-Up Queue, Institutional Proxy, Skip Memory & SS1/SS2", () => {
  it("initializes & hydrates session ledger, followUpQueue, skippedWorks, autoQueueMissingPdfImports & institutionalProxyPrefix", async () => {
    const { plugin } = createMockHarness();
    plugin.settings.institutionalProxyPrefix = "https://ezproxy.example.edu/login?url=";

    const hs = plugin.ensureSentinelState();
    assert.ok(hs.activeSessionLedger && hs.activeSessionLedger.sessionId);
    assert.deepEqual(hs.archivedSessionLedgers, []);
    assert.deepEqual(hs.followUpQueue, []);
    assert.deepEqual(hs.skippedWorks, []);
    assert.equal(hs.hideSkippedWorks, true);
    assert.equal(hs.autoQueueMissingPdfImports, true);
    assert.equal(hs.institutionalProxyPrefix, "https://ezproxy.example.edu/login?url=");

    // Hydrate saved state; non-empty plugin.settings.institutionalProxyPrefix wins over empty/older hydrated value
    const serialized = sentinel.serializeSentinelWorkingSession({
      frontierResults: [{ uid: "oa:1", title: "Cognitive Load Theory", doi: "10.1000/clt" }],
      activeSessionLedger: sentinel.createSentinelSessionLedger({ name: "Cognitive Load Sweep" }),
      archivedSessionLedgers: [sentinel.createSentinelSessionLedger({ name: "Prior Sweep" })],
      followUpQueue: [{ queueId: "doi:10.1000/clt", title: "Cognitive Load Theory", reason: "needs-pdf", resolved: false }],
      skippedWorks: [{ skipId: "doi:10.1000/skip", title: "Out of Scope Paper", reason: "out-of-scope" }],
      hideSkippedWorks: false,
      autoQueueMissingPdfImports: false,
      institutionalProxyPrefix: "https://old-proxy.example.edu/login?url=",
    });

    const hydrated = sentinel.hydrateSentinelWorkingSession(serialized);
    const applied = plugin.applyHydratedSentinelSession(hydrated);
    assert.equal(applied.activeSessionLedger.name, "Cognitive Load Sweep");
    assert.equal(applied.archivedSessionLedgers.length, 1);
    assert.equal(applied.followUpQueue.length, 1);
    assert.equal(applied.skippedWorks.length, 1);
    assert.equal(applied.hideSkippedWorks, false);
    assert.equal(applied.autoQueueMissingPdfImports, false);
    assert.equal(
      applied.institutionalProxyPrefix,
      "https://ezproxy.example.edu/login?url=",
      "Should prefer non-empty plugin.settings.institutionalProxyPrefix"
    );
  });

  it("renders SESSION & FOLLOW-UP cockpit bar, renames, rotates (+ Start New Session keeping followUpQueue intact), and switches archived sessions", () => {
    const { PluginCls, plugin, mockApp, doc } = createMockHarness();
    const { LibrarySentinelWorkspaceView } = PluginCls;
    const view = new LibrarySentinelWorkspaceView({ app: mockApp }, plugin);
    const hs = plugin.ensureSentinelState();

    // Seed an active session with 1 trail event, 1 import, and 1 follow-up item
    hs.activeSessionLedger = sentinel.recordSessionTrailEvent(hs.activeSessionLedger, {
      kind: "openalex-search",
      label: '"working memory"',
      query: "working memory",
      resultCount: 2,
      items: [{ uid: "w1", title: "Working Memory Model", doi: "10.1000/wm1" }],
    });
    hs.followUpQueue = sentinel.upsertFollowUpQueueItem(
      hs.followUpQueue,
      { title: "Paywalled Monograph", doi: "10.1000/mono1", itemType: "book" },
      { sessionId: hs.activeSessionLedger.sessionId, sessionName: hs.activeSessionLedger.name }
    ).queue;

    view.render();

    const cockpit = view.containerEl.findOne((n) => n.hasClass("tzs-session-cockpit-bar"));
    assert.ok(cockpit, "Expected .tzs-session-cockpit-bar in Tab 1");
    assert.ok(cockpit.findOne((n) => n.hasClass("tzs-session-led")), "Expected 6x6px glowing .tzs-session-led");

    const fuPill = cockpit.findOne((n) => n.hasClass("tzs-session-followup-pill"));
    assert.ok(fuPill && fuPill.hasClass("is-amber-active"), "Follow-Up pill must light up Warm Amber when pending > 0");
    assert.equal(fuPill.textContent, "📌 1 Follow-Up");

    // Open session switcher popover & rename session
    const sessBtn = cockpit.findOne((n) => n.hasClass("tzs-session-switcher-pill"));
    sessBtn.trigger("click");
    const pop1 = doc.body.findOne((n) => n.hasClass("tzs-session-switcher-popover"));
    assert.ok(pop1, "Expected .tzs-session-switcher-popover");

    const renameInp = pop1.findOne((n) => n.hasClass("tzs-session-rename-input"));
    renameInp.value = "Chapter 2 Systems Review";
    const saveNameBtn = pop1.findOne((n) => n.hasClass("tzs-session-rename-save-btn"));
    saveNameBtn.trigger("click");

    assert.equal(hs.activeSessionLedger.name, "Chapter 2 Systems Review");
    assert.equal(hs.followUpQueue[0].sessionName, "Chapter 2 Systems Review");

    // Reopen popover & click + Start New Session -> archives Chapter 2 Systems Review, keeps followUpQueue intact
    const sessBtn2 = view.containerEl.findOne((n) => n.hasClass("tzs-session-switcher-pill"));
    sessBtn2.trigger("click");
    const pop2 = doc.body.findOne((n) => n.hasClass("tzs-session-switcher-popover"));
    const newSessBtn = pop2.findOne((n) => n.hasClass("tzs-session-new-btn"));
    newSessBtn.trigger("click");

    assert.notEqual(hs.activeSessionLedger.name, "Chapter 2 Systems Review");
    assert.equal(hs.archivedSessionLedgers.length, 1);
    assert.equal(hs.archivedSessionLedgers[0].name, "Chapter 2 Systems Review");
    assert.equal(hs.followUpQueue.length, 1, "Follow-Up Queue must stay intact across + Start New Session");

    // Switch back to archived "Chapter 2 Systems Review"
    const sessBtn3 = view.containerEl.findOne((n) => n.hasClass("tzs-session-switcher-pill"));
    sessBtn3.trigger("click");
    const pop3 = doc.body.findOne((n) => n.hasClass("tzs-session-switcher-popover"));
    const switchOpt = pop3.findOne((n) => n.hasClass("tzs-session-switch-opt"));
    assert.ok(switchOpt && switchOpt.fullText().includes("Chapter 2 Systems Review"));
    switchOpt.trigger("click");
    assert.equal(hs.activeSessionLedger.name, "Chapter 2 Systems Review");
  });

  it("tracks OpenAlex & Chaser trails, auto-queues imports missing PDFs, and reconciles Undo cleanly", async () => {
    const oaResponse = {
      meta: { count: 2, page: 1, per_page: 25 },
      results: [
        {
          id: "https://openalex.org/W101",
          display_name: "Institutional Governance in Distributed Systems",
          publication_year: 2024,
          doi: "https://doi.org/10.1000/gov2024",
          type: "article",
          primary_location: { source: { display_name: "Journal of Systems Research", type: "journal" } },
          open_access: { is_oa: false, oa_url: null },
          authorships: [{ author: { display_name: "Elena Navarro" } }],
        },
        {
          id: "https://openalex.org/W102",
          display_name: "Open Access Pedagogical Frameworks",
          publication_year: 2025,
          doi: "https://doi.org/10.1000/oap2025",
          type: "article",
          primary_location: {
            source: { display_name: "Educational Psychology Review", type: "journal" },
            pdf_url: "https://example.org/oap2025.pdf",
          },
          open_access: { is_oa: true, oa_url: "https://example.org/oap2025.pdf" },
          authorships: [{ author: { display_name: "David Chen" } }],
        },
      ],
    };

    const { PluginCls, plugin, mockApp } = createMockHarness(async () => ({
      status: 200,
      json: oaResponse,
      text: JSON.stringify(oaResponse),
    }));
    let zotKeyCounter = 1;
    const trashedZoteroKeys = [];
    plugin.importFrontierCandidateToZotero = async (cand) => ({
      key: "ZKEY00" + zotKeyCounter++,
      libraryScope: "users/0",
      collectionName: "_Frontier_Inbox",
      title: cand.title,
      attachedPdf: Boolean(cand.oaPdfUrl),
      appliedTags: [],
    });
    plugin.trashZoteroItems = async (items) => {
      for (const it of items) trashedZoteroKeys.push(it.key);
      return true;
    };

    const { LibrarySentinelWorkspaceView } = PluginCls;
    const view = new LibrarySentinelWorkspaceView({ app: mockApp }, plugin);
    const hs = plugin.ensureSentinelState();
    hs.frontierQuery = "distributed governance";
    hs.frontierActiveDrawer = "search";
    view.render();

    // Run OpenAlex search -> records trail event
    const runSearchBtn = view.containerEl.findOne((n) => n.hasClass("tzs-frontier-fetch-cta"));
    assert.ok(runSearchBtn);
    runSearchBtn.trigger("click");
    await new Promise((r) => setTimeout(r, 30));

    assert.equal(hs.activeSessionLedger.trail.length, 1);
    assert.equal(hs.activeSessionLedger.trail[0].kind, "openalex-search");
    assert.equal(hs.activeSessionLedger.screenedCount, 2);

    // Import first card (NO OA PDF) -> records import AND auto-queues into followUpQueue
    const cards = view.containerEl.findAll((n) => n.hasClass("tzs-frontier-card"));
    assert.equal(cards.length, 2);
    const impBtn1 = cards[0].findOne((n) => n.tagName === "BUTTON" && n.textContent.includes("+ Import to Zotero"));
    impBtn1.trigger("click");
    await new Promise((r) => setTimeout(r, 30));

    assert.equal(hs.activeSessionLedger.imports.length, 1);
    assert.equal(hs.activeSessionLedger.imports[0].itemKey, "ZKEY001");
    assert.equal(hs.activeSessionLedger.imports[0].hasFullTextPdf, false);
    assert.equal(hs.followUpQueue.length, 1, "Missing-PDF import must auto-queue into followUpQueue");
    assert.equal(hs.followUpQueue[0].autoQueuedFromImport, true);

    // Import second card (WITH OA PDF) -> records import with PDF, does NOT auto-queue
    const cardsAfter1 = view.containerEl.findAll((n) => n.hasClass("tzs-frontier-card"));
    const impBtn2 = cardsAfter1[1].findOne((n) => n.tagName === "BUTTON" && n.textContent.includes("+ Import to Zotero"));
    impBtn2.trigger("click");
    await new Promise((r) => setTimeout(r, 30));

    assert.equal(hs.activeSessionLedger.imports.length, 2);
    const impReadout = view.containerEl.findOne((n) => n.hasClass("tzs-session-imported-pill"));
    assert.equal(impReadout.textContent, "📥 2 Imported");
    assert.ok(impReadout.getAttribute("aria-label").includes("1 PDF · 1 Meta"));
    assert.equal(hs.followUpQueue.length, 1, "OA-PDF import must not add duplicate/extra follow-up");

    // Click Undo on first card -> removes from activeSessionLedger.imports AND removes unedited auto-queued entry
    const cardsAfter2 = view.containerEl.findAll((n) => n.hasClass("tzs-frontier-card"));
    const undoBtn1 = cardsAfter2[0].findOne((n) => n.hasClass("tzs-imported-undo-btn"));
    assert.ok(undoBtn1);
    undoBtn1.trigger("click");
    await new Promise((r) => setTimeout(r, 30));

    assert.deepEqual(trashedZoteroKeys, ["ZKEY001"]);
    assert.equal(hs.activeSessionLedger.imports.length, 1);
    assert.equal(hs.followUpQueue.length, 0, "Undo must remove unedited autoQueuedFromImport follow-up entry");

    // Switch to Tab 2 (Chaser) and click Load Sample (4) -> records paste-chaser trail event
    view.setTab("chaser");
    hs.chaserActiveDrawer = "paste";
    view.render();
    const sampleBtn = view.containerEl.findOne((n) => n.tagName === "BUTTON" && n.textContent.includes("Load Sample (4)"));
    assert.ok(sampleBtn);
    sampleBtn.trigger("click");
    assert.ok(hs.activeSessionLedger.trail.some((t) => t.kind === "paste-chaser" && t.resultCount === 4));
  });

  it("handles ▶ Triage Session (N) (Taxonomy Triage active + Zotero Desk fallback) and 📄 Session Report ▾ (.md saves & Share Kit)", async () => {
    const { PluginCls, plugin, mockApp, doc, vaultFiles, createdFolders, openedPanes, syncDeskCalls, notices } =
      createMockHarness();
    const { LibrarySentinelWorkspaceView } = PluginCls;
    const hs = plugin.ensureSentinelState();
    hs.activeSessionLedger.name = "Methodology Screening";
    hs.activeSessionLedger = sentinel.recordSessionImportEvent(
      hs.activeSessionLedger,
      { title: "Case Study Research Design", authorsLabel: "Robert Yin", year: "2018", doi: "10.1000/yin2018" },
      { itemKey: "YIN2018K", libraryScope: "users/0", citekey: "yin2018", hasFullTextPdf: true, destLabel: "_Frontier_Inbox" }
    ).ledger;

    plugin._matrixRows = [
      {
        id: "users/0:YIN2018K",
        key: "YIN2018K",
        libraryScope: "users/0",
        citekey: "yin2018",
        doi: "10.1000/yin2018",
        title: "Case Study Research Design",
        hasPdf: true,
      },
      {
        id: "users/0:OTHER999",
        key: "OTHER999",
        libraryScope: "users/0",
        citekey: "other2020",
        title: "Unrelated Paper",
        hasPdf: true,
      },
    ];

    const view = new LibrarySentinelWorkspaceView({ app: mockApp }, plugin);
    view.render();

    // 1. Without Taxonomy Triage installed -> falls back to Zotero Desk filtered to session-cohort
    const triageBtn = view.containerEl.findOne((n) => n.hasClass("tzs-session-triage-cta"));
    assert.equal(triageBtn.disabled, false);
    assert.equal(triageBtn.textContent, "▶ Triage Session (1)");
    triageBtn.trigger("click");
    await new Promise((r) => setTimeout(r, 25));

    assert.equal(syncDeskCalls.length, 1);
    assert.equal(plugin.browserState.activeVirtualScope, "session-cohort");
    assert.equal(plugin.browserState.sessionCohortIds.has("users/0:YIN2018K"), true);
    assert.equal(plugin.browserState.sessionCohortIds.has("users/0:OTHER999"), false);
    assert.ok(notices.some((m) => m.includes("Taxonomy Triage is not installed")));

    // 2. With Taxonomy Triage active -> launches openZoteroDeskTriageWorkspace with matched rows
    const triageCalls = [];
    mockApp.plugins.plugins["taxonomy-pdf-triage"] = {
      async openZoteroDeskTriageWorkspace(rows, opts) {
        triageCalls.push({ rows, opts });
      },
    };
    triageBtn.trigger("click");
    await new Promise((r) => setTimeout(r, 25));

    assert.equal(triageCalls.length, 1);
    assert.equal(triageCalls[0].rows.length, 1);
    assert.equal(triageCalls[0].rows[0].key, "YIN2018K");
    assert.equal(triageCalls[0].opts.title, "🧠 Triage Session Cohort (Methodology Screening)");

    // 3. Session Report Popover -> Save Session Report (.md), Save Standalone Follow-Up Queue (.md), + Share Kit
    const repBtn = view.containerEl.findOne((n) => n.hasClass("tzs-session-report-btn"));
    repBtn.trigger("click");
    const repPop = doc.body.findOne((n) => n.hasClass("tzs-session-report-popover"));
    assert.ok(repPop, "Expected .tzs-session-report-popover");

    const saveSessionBtn = repPop.findOne((n) => n.hasClass("tzs-session-report-save-btn"));
    saveSessionBtn.trigger("click");
    await new Promise((r) => setTimeout(r, 25));

    assert.ok(createdFolders.includes("_Literature_Notes/_Discovery_Sessions"));
    assert.equal(openedPanes.length, 1);
    assert.ok(openedPanes[0].path.startsWith("_Literature_Notes/_Discovery_Sessions/"));
    assert.ok(openedPanes[0].path.endsWith("_Methodology_Screening.md"));
    assert.ok(openedPanes[0].content.includes("PRISMA / Methods Screening Tally"));

    // Pop-out Session Report (.md) into a floating window & verify #literature-discovery Share Kit tag
    repBtn.trigger("click");
    const repPopWin = doc.body.findOne((n) => n.hasClass("tzs-session-report-popover"));
    const popoutSessionBtn = repPopWin.findOne((n) => n.hasClass("tzs-session-report-popout-btn"));
    assert.ok(popoutSessionBtn, "Expected .tzs-session-report-popout-btn in report popover");
    popoutSessionBtn.trigger("click");
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(openedPanes[openedPanes.length - 1].mode, "window");

    repBtn.trigger("click");
    const repPopSk = doc.body.findOne((n) => n.hasClass("tzs-session-report-popover"));
    const skStageBtn = repPopSk.findOne((n) => n.hasClass("tzs-session-report-sharekit-btn"));
    const stagedAssets = [];
    view.toggleShareKitVirtualAsset = (asset) => stagedAssets.push(asset);
    skStageBtn.trigger("click");
    assert.equal(stagedAssets.length, 1);
    assert.deepEqual(stagedAssets[0].tags, ["#literature-session", "#literature-discovery"]);

    // Save standalone Follow-Up Queue (.md)
    repBtn.trigger("click");
    const repPop2 = doc.body.findOne((n) => n.hasClass("tzs-session-report-popover"));
    const saveFuBtn = repPop2.findOne((n) => n.hasClass("tzs-followup-report-save-btn"));
    saveFuBtn.trigger("click");
    await new Promise((r) => setTimeout(r, 25));

    assert.ok(vaultFiles.has("_Literature_Notes/_Discovery_Sessions/FollowUp_Retrieval_Queue.md"));

    // [P2-W2-04] 0-PDF metadata-only session cohort shows Follow-Up Queue toast instead of "No Zotero items selected"
    plugin._matrixRows = [
      {
        id: "users/0:YIN2018K",
        key: "YIN2018K",
        libraryScope: "users/0",
        citekey: "yin2018",
        doi: "10.1000/yin2018",
        title: "Case Study Research Design",
        hasPdf: false,
        notePath: "",
      },
    ];
    const noPdfRes = await plugin.launchSentinelSessionCohortTriage(null);
    assert.equal(noPdfRes.launched, false);
    assert.equal(noPdfRes.mode, "needs-followup-pdf");
    assert.ok(notices.some((m) => m.includes("open 📌 Follow-Up Queue")));
  });

  it("reconciles PDF arrivals in SentinelFollowUpQueueModal and supports filters, live Proxy Prefix, ⧉ Browser popout, ILL copy & resolve", () => {
    const { plugin, browserUrls } = createMockHarness();
    const hs = plugin.ensureSentinelState();

    hs.followUpQueue = sentinel.upsertFollowUpQueueItem(
      [],
      {
        title: "Paywalled Empirical Study",
        authorsLabel: "Clara Mendez",
        year: "2023",
        venue: "Journal of Cognitive Systems",
        doi: "10.1000/mendez2023",
      },
      { reason: "needs-pdf" }
    ).queue;
    hs.followUpQueue = sentinel.upsertFollowUpQueueItem(
      hs.followUpQueue,
      {
        title: "Foundations of Qualitative Inquiry",
        authorsLabel: "Howard Becker",
        year: "1998",
        venue: "University of Chicago Press",
        isbn: "9780226040998",
        itemType: "book",
      },
      { reason: "book-ill" }
    ).queue;

    // Simulate PDF arriving in Zotero for Mendez (2023)
    plugin._matrixRows = [
      {
        id: "users/0:MEND23",
        key: "MEND23",
        libraryScope: "users/0",
        citekey: "mendez2023",
        doi: "10.1000/mendez2023",
        title: "Paywalled Empirical Study",
        hasPdf: true,
      },
    ];

    const modal = plugin.openSentinelFollowUpQueueModal(null);
    assert.ok(modal.modalEl.hasClass("tzs-followup-modal-shell"));
    assert.equal(modal.modalEl.style.getPropertyValue("--aa-stage-color"), "#14b8a6");

    // Verify Avionics Control Console Deck, proxy status badge, engraved section divider & category-railed cards
    const consoleKicker = modal.contentEl.findOne((n) => n.hasClass("tzs-fu-console-kicker"));
    assert.ok(consoleKicker && consoleKicker.textContent.includes("RETRIEVAL FILTER & INSTITUTIONAL PROXY CONSOLE"));
    const proxyStatus = modal.contentEl.findOne((n) => n.hasClass("tzs-fu-proxy-status-badge"));
    assert.ok(proxyStatus && proxyStatus.textContent === "○ PROXY OPTIONAL");
    const secDivLbl = modal.contentEl.findOne((n) => n.hasClass("tzs-fu-section-divider-lbl"));
    assert.ok(secDivLbl && secDivLbl.textContent === "QUEUED LITERATURE · 2 SHOWN");
    assert.ok(modal.contentEl.findOne((n) => n.hasClass("tzs-fu-filter-led")));

    // Verify reconciliation badge + 1-click Resolve All With PDF button
    const arrivedBadge = modal.contentEl.findOne((n) => n.hasClass("tzs-fu-pdf-arrived-badge"));
    assert.ok(arrivedBadge, "Expected .tzs-fu-pdf-arrived-badge");
    assert.equal(arrivedBadge.textContent, "✓ PDF Now in Library (@mendez2023)");

    const resolveAllBtn = modal.contentEl.findOne((n) => n.hasClass("tzs-fu-resolve-all-pdf-btn"));
    assert.ok(resolveAllBtn && resolveAllBtn.textContent.includes("✓ Resolve All With PDF"));

    // Type live University Proxy Prefix -> updates settings, arms status badge & mounts [🏛️ Library Proxy | ⧉]
    const proxyInp = modal.contentEl.findOne((n) => n.hasClass("tzs-fu-proxy-input"));
    proxyInp.value = "https://ezproxy.university.edu/login?url=";
    proxyInp.trigger("input");

    assert.equal(proxyStatus.textContent, "● PROXY ARMED");
    assert.ok(proxyStatus.hasClass("is-armed"));

    assert.equal(hs.institutionalProxyPrefix, "https://ezproxy.university.edu/login?url=");
    assert.equal(plugin.settings.institutionalProxyPrefix, "https://ezproxy.university.edu/login?url=");

    const proxyBtn = modal.contentEl.findOne((n) => n.hasClass("tzs-fu-proxy-btn"));
    assert.ok(proxyBtn, "Expected [🏛️ Library Proxy | ⧉] button after entering proxy prefix");

    // Click paired ⧉ pop-out sibling next to 🏛️ Library Proxy -> opens inside Obsidian Browser
    const proxyCluster = proxyBtn.parentElement;
    const popoutSibling = proxyCluster.findAll((n) => n.tagName === "BUTTON").find((b) => b !== proxyBtn);
    assert.ok(popoutSibling, "Expected paired ⧉ dual-open button");
    popoutSibling.trigger("click");
    assert.equal(browserUrls.length, 1);
    assert.equal(
      browserUrls[0].url,
      "https://ezproxy.university.edu/login?url=" + encodeURIComponent("https://doi.org/10.1000/mendez2023")
    );

    // Filter to 📕 Book / ILL -> shows only book item with data-fu-reason="book-ill"
    const bookFilterBtn = modal.contentEl.findOne((n) => n.getAttribute("data-fu-filter") === "book-ill");
    bookFilterBtn.trigger("click");
    const visibleCards = modal.contentEl.findAll((n) => n.hasClass("tzs-fu-card"));
    assert.equal(visibleCards.length, 1);
    assert.equal(visibleCards[0].getAttribute("data-fu-reason"), "book-ill");
    assert.ok(visibleCards[0].findOne((n) => n.hasClass("tzs-fu-cat-corner-pill")));
    assert.ok(visibleCards[0].fullText().includes("Foundations of Qualitative Inquiry"));

    // Edit memo on book item
    const memoInp = visibleCards[0].findOne((n) => n.hasClass("tzs-fu-memo-input"));
    memoInp.value = "Request Ch. 3 via campus ILL";
    memoInp.trigger("input");
    const updatedBook = sentinel.findFollowUpQueueEntry(hs.followUpQueue, {
      title: "Foundations of Qualitative Inquiry",
      year: "1998",
    });
    assert.equal(updatedBook.memo, "Request Ch. 3 via campus ILL");

    // Click ✓ Resolve All With PDF -> resolves Mendez (2023)
    const allPendingBtn = modal.contentEl.findOne((n) => n.getAttribute("data-fu-filter") === "all-pending");
    allPendingBtn.trigger("click");
    const resolveAllBtn2 = modal.contentEl.findOne((n) => n.hasClass("tzs-fu-resolve-all-pdf-btn"));
    resolveAllBtn2.trigger("click");
    assert.equal(hs.followUpQueue.filter((q) => !q.resolved).length, 1);
    assert.equal(hs.followUpQueue.filter((q) => q.resolved).length, 1);
    modal.close();
  });

  it("supports per-card 📌 + Follow-Up micro-popover, [🏛️ Proxy | ⧉], ✕ Skip filtering/unskip & Intake Rules controls", () => {
    const { PluginCls, plugin, mockApp, doc, browserUrls } = createMockHarness();
    const { LibrarySentinelWorkspaceView } = PluginCls;
    const view = new LibrarySentinelWorkspaceView({ app: mockApp }, plugin);
    const hs = plugin.ensureSentinelState();
    hs.institutionalProxyPrefix = "https://proxy.campus.edu/login?url=";
    hs.frontierResults = [
      {
        uid: "oa:card1",
        openAlexId: "W901",
        title: "Paywalled Journal Study",
        authorsLabel: "A. Researcher",
        year: "2024",
        doi: "10.1000/paywalled901",
        oaPdfUrl: "",
        isJournalArticle: true,
      },
      {
        uid: "oa:card2",
        openAlexId: "W902",
        title: "Irrelevant Benchmark Paper",
        authorsLabel: "B. Benchmark",
        year: "2023",
        doi: "10.1000/skip902",
        oaPdfUrl: "https://example.org/skip902.pdf",
        isJournalArticle: true,
      },
    ];

    // Check Intake Rules drawer in Tab 1 renders Auto-Queue rocker + Proxy Prefix input
    hs.frontierActiveDrawer = "rules";
    view.render();
    assert.ok(view.containerEl.findOne((n) => n.hasClass("tzs-auto-queue-missing-pdf-rocker")));
    assert.ok(view.containerEl.findOne((n) => n.hasClass("tzs-intake-proxy-input")));

    // Card 1 (no OA PDF + DOI + proxy configured) renders [🏛️ Proxy | ⧉], Card 2 (has OA PDF) does NOT render proxy button
    const cards = view.containerEl.findAll((n) => n.hasClass("tzs-frontier-card"));
    assert.equal(cards.length, 2);
    const card1Proxy = cards[0].findOne((n) => n.hasClass("tzs-card-proxy-btn"));
    const card2Proxy = cards[1].findOne((n) => n.hasClass("tzs-card-proxy-btn"));
    assert.ok(card1Proxy, "Card missing OA PDF must show 🏛️ Proxy when proxy prefix is configured");
    assert.equal(card2Proxy, null, "Card with direct OA PDF must not show redundant 🏛️ Proxy button");

    // Click paired ⧉ button on Card 1 proxy -> opens proxied URL in Obsidian Browser
    const proxyDualBtns = card1Proxy.parentElement.findAll((n) => n.tagName === "BUTTON");
    const popBtn = proxyDualBtns.find((b) => b !== card1Proxy);
    popBtn.trigger("click");
    assert.equal(browserUrls.length, 1);
    assert.ok(browserUrls[0].url.startsWith("https://proxy.campus.edu/login?url="));

    // Click 📌 + Follow-Up on Card 1 -> queues immediately, latches Warm Amber, and opens .tzs-followup-micro-popover
    const fuCardBtn = cards[0].findOne((n) => n.hasClass("tzs-card-followup-btn"));
    assert.equal(fuCardBtn.textContent, "📌 + Follow-Up");
    fuCardBtn.trigger("click");

    assert.equal(hs.followUpQueue.length, 1);
    const microPop = doc.body.findOne((n) => n.hasClass("tzs-followup-micro-popover"));
    assert.ok(microPop, "Expected .tzs-followup-micro-popover on click");
    const verifyReasonBtn = microPop.findOne((n) => n.getAttribute("data-fu-reason") === "verify-source");
    verifyReasonBtn.trigger("click");
    assert.equal(hs.followUpQueue[0].reason, "verify-source");

    const updatedCard1FuBtn = view.containerEl
      .findAll((n) => n.hasClass("tzs-frontier-card"))[0]
      .findOne((n) => n.hasClass("tzs-card-followup-btn"));
    assert.ok(updatedCard1FuBtn.hasClass("is-queued-amber"));
    assert.equal(updatedCard1FuBtn.textContent, "● ✓ Queued (Verify) ▾");

    // Click ✕ Skip on Card 2 -> opens 4-option .tzs-skip-micro-popover -> hides Card 2 when hideSkippedWorks is true
    const card2Now = view.containerEl.findAll((n) => n.hasClass("tzs-frontier-card"))[1];
    const skipBtn = card2Now.findOne((n) => n.hasClass("tzs-card-skip-btn"));
    skipBtn.trigger("click");
    const skipPop = doc.body.findOne((n) => n.hasClass("tzs-skip-micro-popover"));
    assert.ok(skipPop, "Expected .tzs-skip-micro-popover");
    const skipOpts = skipPop.findAll((n) => n.hasClass("tzs-skip-reason-opt"));
    assert.equal(skipOpts.length, 4);
    skipOpts[0].trigger("click"); // Out of Scope

    assert.equal(hs.skippedWorks.length, 1);
    assert.equal(view.containerEl.findAll((n) => n.hasClass("tzs-frontier-card")).length, 1, "Skipped card hidden");

    // Toggle [● Hide Skipped (1) | ON] rocker -> reveals dimmed skipped card with SKIPPED · Out of Scope & ↺ Unskip
    const hideRocker = view.containerEl.findOne((n) => n.hasClass("tzs-hide-skipped-rocker"));
    assert.ok(hideRocker);
    hideRocker.trigger("click");
    assert.equal(hs.hideSkippedWorks, false);

    const cardsWithSkipped = view.containerEl.findAll((n) => n.hasClass("tzs-frontier-card"));
    assert.equal(cardsWithSkipped.length, 2);
    assert.ok(cardsWithSkipped[1].hasClass("is-skipped-work"));
    assert.ok(cardsWithSkipped[1].findOne((n) => n.hasClass("tzs-card-skipped-badge")).textContent.includes("SKIPPED · Out of Scope"));

    const unskipBtn = cardsWithSkipped[1].findOne((n) => n.hasClass("tzs-card-unskip-btn"));
    unskipBtn.trigger("click");
    assert.equal(hs.skippedWorks.length, 0);
  });

  it("renders SS1 Emerald Shield Launcher (.tzs-sent-shield-launch-btn), SS2 Sidebar/Inspector controls & public plugin referral helpers", async () => {
    const { PluginCls, plugin, mockApp, popoutLeaves, browserUrls } = createMockHarness();
    const { LibrarySentinelSidebarView, renderItemInspectorBody } = PluginCls;

    plugin.settings.institutionalProxyPrefix = "https://ezproxy.campus.edu/login?url=";
    const hs = plugin.ensureSentinelState();
    hs.institutionalProxyPrefix = "https://ezproxy.campus.edu/login?url=";

    // Verify public referral helper methods on plugin & getPublicApi()
    const pubApi = plugin.getPublicApi();
    assert.equal(typeof plugin.getSentinelSessionSummary, "function");
    assert.equal(typeof plugin.openSentinelFollowUpModal, "function");
    assert.equal(typeof plugin.queueExternalFollowUpItem, "function");
    assert.equal(typeof plugin.triageActiveSentinelSession, "function");
    assert.equal(typeof pubApi.getSentinelSessionSummary, "function");
    assert.equal(typeof pubApi.queueExternalFollowUpItem, "function");

    const qRes = plugin.queueExternalFollowUpItem(
      {
        title: "Referred Citation Without PDF",
        authorsLabel: "M. Sterling",
        year: "2022",
        doi: "10.1000/sterling2022",
      },
      { citekey: "sterling2022" }
    );
    assert.equal(qRes.added, true);

    const summary = plugin.getSentinelSessionSummary();
    assert.equal(summary.followUpCount, 1);
    assert.equal(summary.unresolvedFollowUpCount, 1);
    assert.equal(summary.sessionName, hs.activeSessionLedger.name);

    // Selected item in Zotero Desk missing a PDF
    const missingPdfRow = {
      id: "users/0:MISS01",
      key: "MISS01",
      libraryScope: "users/0",
      citekey: "kovacs2024",
      title: "Paywalled Fieldwork Monograph",
      creators: "Kovacs, L.",
      year: "2024",
      itemType: "journalArticle",
      doi: "10.1000/kovacs2024",
      hasPdf: false,
      attachments: [],
      tags: [],
    };
    plugin._matrixRows = [missingPdfRow];
    plugin.getActiveInspectorItem = () => missingPdfRow;

    // Render LibrarySentinelSidebarView
    const sbView = new LibrarySentinelSidebarView({ app: mockApp }, plugin);
    sbView.render();

    // SS1: Verify .tzs-sent-foot-dock and 36x36 .tzs-sent-shield-launch-btn with crisp vector SVG
    const footDock = sbView.contentEl.findOne((n) => n.hasClass("tzs-sent-foot-dock"));
    assert.ok(footDock, "Expected .tzs-sent-foot-dock");
    const shieldBtn = footDock.findOne((n) => n.hasClass("tzs-sent-shield-launch-btn"));
    assert.ok(shieldBtn, "Expected .tzs-sent-shield-launch-btn in bottom-right corner");
    assert.equal(
      shieldBtn.getAttribute("aria-label"),
      "Open Full Library Sentinel App (Shift+Click: Pop-Out Window)"
    );
    const shieldSvg = shieldBtn.findOne((n) => n.tagName === "SVG" && n.hasClass("tzs-sent-shield-svg"));
    assert.ok(shieldSvg, "Expected vector <svg class='tzs-sent-shield-svg'> inside shield launcher");

    // Shift+Click opens Library Sentinel in a new pop-out window
    shieldBtn.trigger("click", { shiftKey: true });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(popoutLeaves.length, 1, "Shift+Click on shield launcher must call workspace.openPopoutLeaf()");

    // SS2 Sidebar: Session resume card shows ● <Session Name>, +0 imported, 📌 1 Follow-Up, 📄 Report
    const sessCard = sbView.contentEl.findOne((n) => n.hasClass("is-session-resume-card"));
    assert.ok(sessCard, "Expected DISCOVERY SESSION & SNAPSHOTS card when followUpQueue.length > 0");
    assert.ok(sessCard.findOne((n) => n.hasClass("tzs-sent-session-name")).textContent.startsWith("● "));
    assert.equal(sessCard.findOne((n) => n.hasClass("tzs-sidebar-followup-pill")).textContent, "📌 1 Follow-Up");
    const sbRepBtn = sessCard.findOne((n) => n.hasClass("tzs-sidebar-report-pill"));
    assert.ok(sbRepBtn);
    assert.ok(
      sbRepBtn.parentElement && sbRepBtn.parentElement.findAll((n) => n.tagName === "BUTTON").length === 2,
      "Sidebar 📄 Report must be paired with Dual-Open ⧉ pop-out button"
    );

    // SS2 Selected item in sidebar: 📌 + Follow-Up toggle & 🏛️ Proxy ⧉
    const sbItemFuBtn = sbView.contentEl.findOne((n) => n.hasClass("tzs-sidebar-item-followup-btn"));
    const sbItemProxyBtn = sbView.contentEl.findOne((n) => n.hasClass("tzs-sidebar-item-proxy-btn"));
    assert.ok(sbItemFuBtn && sbItemFuBtn.textContent === "📌 + Follow-Up");
    assert.ok(sbItemProxyBtn && sbItemProxyBtn.textContent === "🏛️ Proxy ⧉");
    sbItemProxyBtn.trigger("click");
    assert.equal(browserUrls.length, 1);
    assert.ok(browserUrls[0].url.includes(encodeURIComponent("https://doi.org/10.1000/kovacs2024")));

    // SS2 ZoteroInspectorView INFO card: 📌 + Follow-Up toggle & 🏛️ Proxy ⧉
    const inspHost = sbView.contentEl.ownerDocument.createElement("div");
    let inspRefreshes = 0;
    renderItemInspectorBody(plugin, inspHost, missingPdfRow, { collapsedSections: new Set() }, () => {
      inspRefreshes++;
    });
    const inspFuBtn = inspHost.findOne((n) => n.hasClass("tzs-insp-followup-btn"));
    const inspProxyBtn = inspHost.findOne((n) => n.hasClass("tzs-insp-read-online-btn"));
    assert.ok(inspFuBtn && inspFuBtn.fullText().includes("📌 + Follow-Up"));
    assert.ok(inspProxyBtn && inspProxyBtn.fullText().includes("🏛️ Proxy ⧉"));
    inspFuBtn.trigger("click");
    assert.equal(plugin.getSentinelSessionSummary().unresolvedFollowUpCount, 2);
    assert.equal(inspRefreshes, 1);
  });

  it("verifies Wave 02 repairs: TaxonomyArticleBrowserView 📌 + Follow-Up & scheme rejection, Split PDF live switch & bottom 📚 Harvest Refs", async () => {
    const { PluginCls, plugin, mockApp, notices } = createMockHarness();
    const { TaxonomyArticleBrowserView, LibrarySentinelWorkspaceView } = PluginCls;
    const { ZoteroPdfReaderView } = require(path.join(ROOT_DIR, "src/ui/pdf-reader-view.js"));

    // 1. TaxonomyArticleBrowserView toolbar 📌 + Follow-Up, scheme rejection, webpreferences & onClose() DOM cleanup
    const abView = new TaxonomyArticleBrowserView({ app: mockApp }, plugin);
    await abView.setState(
      {
        url: "https://doi.org/10.1000/paywall2025",
        title: "Paywalled Organizational Study",
        work: {
          title: "Paywalled Organizational Study",
          authorsLabel: "S. Patel",
          year: "2025",
          doi: "10.1000/paywall2025",
          citekey: "patel2025",
        },
      },
      {}
    );
    const barFuBtn = abView.containerEl.findOne((n) => n.hasClass("tzs-article-browser-followup-btn"));
    assert.ok(barFuBtn, "Expected .tzs-article-browser-followup-btn in Article Browser toolbar");
    assert.equal(barFuBtn.textContent, "📌 + Follow-Up");

    barFuBtn.trigger("click");
    assert.ok(barFuBtn.hasClass("is-queued-amber"));
    assert.ok(barFuBtn.textContent.includes("● ✓ Queued"));
    assert.equal(plugin.getSentinelSessionSummary().unresolvedFollowUpCount, 1);

    barFuBtn.trigger("click");
    assert.equal(barFuBtn.hasClass("is-queued-amber"), false);
    assert.equal(plugin.getSentinelSessionSummary().unresolvedFollowUpCount, 0);

    // Explicit non-HTTP scheme typed into URL input must be rejected without prepending https://
    const urlInp = abView.containerEl.findOne((n) => n.hasClass("tzs-article-browser-url"));
    urlInp.value = "javascript:alert(1)";
    urlInp.trigger("keydown", { key: "Enter" });
    assert.equal(abView.browserState.url, "https://doi.org/10.1000/paywall2025");
    assert.ok(notices.some((m) => m.includes("Only http:// and https://")));

    await abView.onClose();
    assert.equal(abView.containerEl.children[1].children.length, 0, "onClose() must empty browser container DOM");

    // 2. [P2-W2-01] Split PDF live source switch & 📖 Switch Split-Right PDF CTA
    const splitCalls = [];
    let openSplitState = { attachmentKey: "PDFA", libraryScope: "users/0" };
    plugin.findChaserSplitPdfLeaf = () => ({ view: { state: openSplitState } });
    plugin.openPdfInReaderTab = async (spec, mode, _el, extra) => {
      splitCalls.push({ spec, mode, extra });
      openSplitState = { attachmentKey: spec.attachmentKey || "", vaultPath: spec.vaultPath || "", libraryScope: spec.libraryScope || "users/0" };
      return true;
    };
    let lastPickerOnPick = null;
    plugin.openBibliographyHarvestPickerModal = (cfg) => {
      lastPickerOnPick = cfg.onPick;
    };

    const sentView = new LibrarySentinelWorkspaceView({ app: mockApp }, plugin);
    const hs = plugin.ensureSentinelState();
    sentView.activeTab = "chaser";
    hs.discoveryMode = "chaser";
    hs.chaserActiveDrawer = "split-pdf";
    hs.chaserSelectedSource = {
      id: "zot:PDFA",
      kind: "zotero",
      title: "Paper A",
      pdfSpec: { attachmentKey: "PDFA", libraryScope: "users/0", title: "Paper A" },
    };
    sentView.render();

    // Open 3-Mode picker in split-pdf mode and pick Paper B -> immediately navigates open split leaf
    const pickerBtn = sentView.containerEl.findOne((n) => n.hasClass("tzs-frontier-paper-picker"));
    pickerBtn.trigger("click");
    assert.equal(typeof lastPickerOnPick, "function");
    lastPickerOnPick({
      id: "zot:PDFB",
      kind: "zotero",
      title: "Paper B",
      pdfSpec: { attachmentKey: "PDFB", libraryScope: "users/0", title: "Paper B" },
    });
    assert.equal(splitCalls.length, 1);
    assert.equal(splitCalls[0].spec.attachmentKey, "PDFB");

    // If openSplitState differs from activePdfSpec, 📖 Switch Split-Right PDF renders alongside ✕ Close Split-Right PDF
    openSplitState = { attachmentKey: "PDFA", libraryScope: "users/0" };
    sentView.render();
    const switchBtn = sentView.containerEl.findOne((n) => n.hasClass("tzs-switch-split-pdf-btn"));
    assert.ok(switchBtn && switchBtn.textContent === "📖 Switch Split-Right PDF");

    // 3. [P2-W2-02] Bottom Chaser Split Bar mounts 📚 Harvest Refs button
    const pdfView = new ZoteroPdfReaderView({ app: mockApp }, plugin);
    let harvestedCloseSplit = false;
    pdfView.runHarvestAllReferencesFromPdf = async (o) => {
      harvestedCloseSplit = Boolean(o && o.closeSplitLeaf);
      return true;
    };
    const footerHost = abView.containerEl.ownerDocument.createElement("div");
    pdfView.buildChaserSplitFooterContents(footerHost);
    const harvestFooterBtn = footerHost.findOne((n) => n.hasClass("tzs-pdf-chaser-split-harvest"));
    assert.ok(harvestFooterBtn && harvestFooterBtn.textContent === "📚 Harvest Refs");
    harvestFooterBtn.trigger("click");
    assert.equal(harvestedCloseSplit, true);
  });

  it("[I-1 & B-1] enriches getChronicleLevelReport() with PRISMA 2020 metrics and mounts SentinelPrismaFlowModal (.svg, .md, theme & archived session toggles)", async () => {
    const { PluginCls, plugin, mockApp, doc, vaultFiles } = createMockHarness();
    const { LibrarySentinelWorkspaceView } = PluginCls;
    const hs = plugin.ensureSentinelState();

    hs.activeSessionLedger = sentinel.createSentinelSessionLedger({
      name: "Active Sweep",
      studyName: "Distributed Cognition Study",
    });
    hs.activeSessionLedger = sentinel.recordSessionTrailEvent(hs.activeSessionLedger, {
      kind: "openalex-search",
      label: '"distributed cognition"',
      query: "distributed cognition",
      resultCount: 12,
      items: [
        { uid: "w1", title: "Cognition in the Wild", doi: "10.1000/hutchins1995" },
        { uid: "w2", title: "External Representations", doi: "10.1000/zhang1997" },
      ],
    });
    hs.activeSessionLedger = sentinel.recordSessionImportEvent(
      hs.activeSessionLedger,
      { title: "Cognition in the Wild", doi: "10.1000/hutchins1995" },
      { itemKey: "HUTCH95", libraryScope: "users/0", hasFullTextPdf: true }
    ).ledger;

    let archLedger = sentinel.createSentinelSessionLedger({
      name: "Prior Sweep",
      studyName: "Distributed Cognition Study",
    });
    archLedger = sentinel.recordSessionTrailEvent(archLedger, {
      kind: "cited-by",
      label: "Hutchins (1995)",
      resultCount: 5,
      items: [{ uid: "w3", title: "Team Situation Awareness", doi: "10.1000/tsa2001" }],
    });
    hs.archivedSessionLedgers = [archLedger];
    hs.skippedWorks = sentinel.upsertSkippedWork(
      [],
      {
        title: "Off-Topic Paper",
        doi: "10.1000/offtopic1",
      },
      "out-of-scope"
    ).skippedWorks;
    hs.followUpQueue = sentinel.upsertFollowUpQueueItem(
      [],
      { title: "Pending Monograph", doi: "10.1000/pendmono", itemType: "book" },
      { reason: "book-ill" }
    ).queue;

    // [I-1] Verify getChronicleLevelReport() merges PRISMA metrics & exposes openPrisma2020FlowModal
    const report = plugin.getChronicleLevelReport({ studyName: "Distributed Cognition Study" });
    assert.equal(report.levelCode, "L0");
    assert.equal(report.metrics.queriesAndHarvests, 2);
    assert.equal(report.metrics.uniqueWorksScreened, 3);
    assert.equal(report.metrics.importedTotal, 1);
    assert.equal(report.metrics.importedWithPdf, 1);
    assert.equal(report.metrics.importedMetadataOnly, 0);
    assert.equal(report.metrics.excludedSkippedCount, 1);
    assert.equal(report.metrics.followUpPendingCount, 1);
    assert.ok(String(report.metrics.prismaHeadline).includes("screened"));
    assert.ok(String(report.headline).includes("PRISMA:"));
    assert.equal(typeof plugin.getPublicApi().openPrisma2020FlowModal, "function");

    // [B-1] Verify 📊 PRISMA on .tzs-session-cockpit-bar and 📊 PRISMA 2020 Flow Diagram in .tzs-session-report-popover
    const view = new LibrarySentinelWorkspaceView({ app: mockApp }, plugin);
    view.render();
    const cockpitPrismaBtn = view.containerEl.findOne((n) => n.hasClass("tzs-session-prisma-btn"));
    assert.ok(cockpitPrismaBtn && cockpitPrismaBtn.textContent === "📊 PRISMA");

    const repBtn = view.containerEl.findOne((n) => n.hasClass("tzs-session-report-btn"));
    repBtn.trigger("click");
    const repPop = doc.body.findOne((n) => n.hasClass("tzs-session-report-popover"));
    const popPrismaBtn = repPop.findOne((n) => n.hasClass("tzs-session-prisma-diagram-btn"));
    assert.ok(popPrismaBtn && popPrismaBtn.fullText().includes("PRISMA 2020 Flow Diagram"));
    popPrismaBtn.trigger("click");

    const prismaModalEl = doc.body.findOne((n) => n.hasClass("tzs-prisma-modal-shell"));
    assert.ok(prismaModalEl, "Clicking PRISMA menu item must open SentinelPrismaFlowModal");
    const svgNode = prismaModalEl.findOne((n) => n.tagName === "SVG");
    assert.ok(svgNode, "Expected safely parsed <svg> mounted inside .tzs-prisma-svg-stage");

    // Switch theme to Paper (Journal Print)
    const paperBtn = prismaModalEl.findOne((n) => n.getAttribute("data-prisma-theme") === "paper");
    assert.ok(paperBtn);
    paperBtn.trigger("click");
    const stageAfterTheme = prismaModalEl.findOne((n) => n.hasClass("tzs-prisma-svg-stage"));
    assert.equal(stageAfterTheme.getAttribute("data-prisma-theme"), "paper");

    // Toggle [Include Past Study Sessions] rocker OFF (2 Screened) and back ON (3 Screened across 2 sessions)
    const archRocker = prismaModalEl.findOne((n) => n.hasClass("tzs-prisma-archived-rocker"));
    assert.ok(archRocker);
    assert.ok(prismaModalEl.fullText().includes("3 Screened"));
    archRocker.trigger("click");
    assert.ok(prismaModalEl.fullText().includes("2 Screened"));
    const archRocker2 = prismaModalEl.findOne((n) => n.hasClass("tzs-prisma-archived-rocker"));
    archRocker2.trigger("click");
    assert.ok(prismaModalEl.fullText().includes("3 Screened"));

    // Copy PRISMA Numbers (.md) & Stage SVG into Share Kit
    const copyMdBtn = prismaModalEl.findOne((n) => n.hasClass("tzs-prisma-copy-md-btn"));
    assert.ok(copyMdBtn);
    copyMdBtn.trigger("click");
    await new Promise((r) => setTimeout(r, 15));

    const skBtn = prismaModalEl.findOne((n) => n.hasClass("tzs-prisma-sharekit-btn"));
    assert.ok(skBtn && skBtn.textContent === "🎁 + Share Kit");
    skBtn.trigger("click");
    await new Promise((r) => setTimeout(r, 20));
    const skBtnAfter = prismaModalEl.findOne((n) => n.hasClass("tzs-prisma-sharekit-btn"));
    assert.equal(skBtnAfter.textContent, "✓ Share Kit");

    // Save .svg to Vault
    const saveSvgBtn = prismaModalEl.findOne((n) => n.hasClass("tzs-prisma-save-svg-btn"));
    saveSvgBtn.trigger("click");
    await new Promise((r) => setTimeout(r, 20));
    const savedSvgPaths = Array.from(vaultFiles.keys()).filter((p) => p.endsWith("_PRISMA_2020_Flow.svg"));
    assert.equal(savedSvgPaths.length, 1);
    assert.ok(vaultFiles.get(savedSvgPaths[0])._content.includes("<svg"));
  });

  it("[B-2] ranks unowned co-cited gaps in 🕳️ Missing From Collection with OpenAlex batch + $0.00 offline harvest fallback", async () => {
    const oaCallUrls = [];
    const customReq = async ({ url }) => {
      oaCallUrls.push(url);
      if (url.includes("filter=doi:")) {
        return {
          status: 200,
          json: {
            results: [
              {
                id: "https://openalex.org/W10",
                doi: "https://doi.org/10.1000/owned1",
                referenced_works: ["https://openalex.org/W999"],
              },
            ],
          },
        };
      }
      if (url.includes("filter=openalex:W999")) {
        return {
          status: 200,
          json: {
            results: [
              {
                id: "https://openalex.org/W999",
                display_name: "Foundational Distributed Systems Architecture",
                publication_year: 1991,
                doi: "https://doi.org/10.1000/foundational91",
                cited_by_count: 1420,
                type: "article",
                primary_location: { source: { display_name: "Communications Quarterly", type: "journal" } },
                open_access: { is_oa: true, oa_url: "https://example.org/foundational91.pdf" },
                authorships: [{ author: { display_name: "Leslie Lamport" } }],
              },
            ],
          },
        };
      }
      return { status: 200, json: { results: [] } };
    };

    const { PluginCls, plugin, mockApp } = createMockHarness(customReq);
    const { LibrarySentinelWorkspaceView } = PluginCls;
    plugin._matrixRows = [
      {
        id: "users/0:OWN1",
        key: "OWN1",
        libraryScope: "users/0",
        citekey: "navarro2023",
        doi: "10.1000/owned1",
        title: "Owned Cohort Paper One",
        collectionKeys: ["COL01"],
        hasPdf: true,
      },
      {
        id: "users/0:OWN2",
        key: "OWN2",
        libraryScope: "users/0",
        citekey: "chen2024",
        doi: "",
        title: "Owned Cohort Paper Two (No DOI, Offline PDF)",
        collectionKeys: ["COL01"],
        hasPdf: true,
        primaryPdf: { key: "PDFOWN2", filename: "chen2024.pdf" },
      },
    ];
    plugin.getAllIndexedCollections = () => [{ key: "COL01", name: "Systems Foundations", libraryScope: "users/0" }];
    // $0.00 offline fallback for OWN2 (no DOI) cites the same 10.1000/foundational91 work!
    plugin.harvestBibliographyFromSource = async () => ({
      ok: true,
      entries: [
        {
          raw: "Lamport, L. (1991). Foundational Distributed Systems Architecture. https://doi.org/10.1000/foundational91",
          cleaned: "Lamport, L. (1991). Foundational Distributed Systems Architecture.",
          titleQuery: "Foundational Distributed Systems Architecture",
          firstAuthor: "Lamport",
          year: "1991",
          doi: "10.1000/foundational91",
        },
      ],
    });

    const view = new LibrarySentinelWorkspaceView({ app: mockApp }, plugin);
    const hs = plugin.ensureSentinelState();
    hs.frontierActiveDrawer = "search";
    view.render();

    assert.ok(view.containerEl.findOne((n) => n.hasClass("tzs-cocitation-gap-btn")));
    assert.ok(view.containerEl.findOne((n) => n.hasClass("tzs-cocitation-quick-pill")));

    await view.runMissingFromCollectionScan({
      kind: "collection",
      scopeId: "users/0",
      collectionKey: "COL01",
      collectionName: "Systems Foundations",
    });

    assert.equal(oaCallUrls.length, 2, "Should resolve cohort & hydrate references in 2 polite OpenAlex batch requests");
    assert.equal(hs.frontierResults.length, 1);
    assert.equal(hs.frontierResults[0].coCitedCount, 2);
    assert.ok(
      hs.activeSessionLedger.trail.some((t) => t.kind === "co-citation-gap" && t.resultCount === 1),
      "Expected co-citation-gap session trail event"
    );

    const showingLamp = view.containerEl.findOne((n) => n.hasClass("tzs-frontier-showing-lamp"));
    assert.ok(showingLamp.fullText().includes("MISSING FROM COLLECTION · Systems Foundations"));

    const coPill = view.containerEl.findOne((n) => n.hasClass("tzs-cocited-cohort-pill"));
    assert.ok(coPill, "Expected .tzs-cocited-cohort-pill on co-cited card");
    assert.equal(coPill.textContent, "🕳️ Cited by 2/2 in cohort");
    assert.ok(coPill.getAttribute("aria-label").includes("@navarro2023"));
    assert.ok(coPill.getAttribute("aria-label").includes("@chen2024"));
  });

  it("[B-5] screens .ris / .bib / .nbib exports in Tab 2 at $0.00 with embedded abstracts, UV Skim, Skip & selective import", async () => {
    let networkCalls = 0;
    const { PluginCls, plugin, mockApp, doc } = createMockHarness(async () => {
      networkCalls++;
      return { status: 200, json: {} };
    });
    const importedTitles = [];
    plugin.importFrontierCandidateToZotero = async (cand) => {
      importedTitles.push(cand.title);
      return {
        key: "ZIMP" + importedTitles.length,
        libraryScope: "users/0",
        collectionName: "_Frontier_Inbox",
        title: cand.title,
        attachedPdf: false,
      };
    };

    const { LibrarySentinelWorkspaceView } = PluginCls;
    const view = new LibrarySentinelWorkspaceView({ app: mockApp }, plugin);
    const hs = plugin.ensureSentinelState();
    view.setTab("chaser");
    hs.chaserActiveDrawer = "harvest";
    view.render();

    const loadBibBtn = view.containerEl.findOne((n) => n.hasClass("tzs-chaser-load-bib-btn"));
    assert.ok(loadBibBtn && loadBibBtn.textContent.includes("Load .ris / .bib / .nbib Export"));

    // Switch to Paste Lines drawer and paste a 2-record RIS export with embedded abstracts
    hs.chaserActiveDrawer = "paste";
    view.render();
    const risSample = [
      "TY  - JOUR",
      "TI  - Cognitive Ergonomics in Flight Decks",
      "AU  - Billings, Charles",
      "PY  - 1997",
      "JO  - Aviation Systems Journal",
      "DO  - 10.1000/billings1997",
      "AB  - Examines human-centered automation and mode awareness in cockpit displays.",
      "ER  -",
      "",
      "TY  - JOUR",
      "TI  - Unrelated Chemical Synthesis Note",
      "AU  - Vogel, Arthur",
      "PY  - 1989",
      "JO  - Organic Notes",
      "DO  - 10.1000/vogel1989",
      "AB  - Routine bench synthesis protocol.",
      "ER  -",
    ].join("\n");

    const ta = view.containerEl.findOne((n) => n.hasClass("tzs-chaser-hero-textarea"));
    ta.value = risSample;
    ta.trigger("input");
    const parseBtn = view.containerEl.findOne((n) => n.tagName === "BUTTON" && n.textContent.includes("Parse Lines ($0.00)"));
    parseBtn.trigger("click");

    assert.equal(networkCalls, 0, "RIS pre-import screening must execute at $0.00 with zero network calls");
    assert.equal(hs.chaserSourceKind, "ris-bib-import");
    assert.equal(hs.chaserQueue.length, 2);
    assert.equal(hs.chaserQueue[0].verifiedCandidate.abstractText.includes("human-centered automation"), true);
    assert.ok(hs.activeSessionLedger.trail.some((t) => t.kind === "ris-bib-import" && t.resultCount === 2));

    const showingBar = view.containerEl.findOne((n) => n.hasClass("tzs-frontier-showing-lamp"));
    assert.ok(showingBar.fullText().includes("RIS / BIBTEX SCREENING"));

    // Expand abstract on first card ($0.00 UV Skim)
    const cards = view.containerEl.findAll((n) => n.hasClass("tzs-frontier-card"));
    assert.equal(cards.length, 2);
    const absBtn = cards[0].findOne((n) => n.tagName === "BUTTON" && n.textContent === "▾ Abstract");
    assert.ok(absBtn, "Embedded RIS abstract must mount ▾ Abstract button without network lookup");
    absBtn.trigger("click");

    // Exclude second card via ✕ Skip
    const cardsAfterAbs = view.containerEl.findAll((n) => n.hasClass("tzs-frontier-card"));
    const skipBtn2 = cardsAfterAbs[1].findOne((n) => n.hasClass("tzs-card-skip-btn"));
    skipBtn2.trigger("click");
    const skipPop = doc.body.findOne((n) => n.hasClass("tzs-skip-micro-popover"));
    skipPop.findAll((n) => n.hasClass("tzs-skip-reason-opt"))[0].trigger("click");

    const visibleAfterSkip = view.containerEl.findAll((n) => n.hasClass("tzs-frontier-card"));
    assert.equal(visibleAfterSkip.length, 1, "Skipped RIS record must be filtered from view");

    // Import surviving record
    const impBtn = visibleAfterSkip[0].findOne((n) => n.tagName === "BUTTON" && n.textContent.includes("+ Import to Zotero"));
    impBtn.trigger("click");
    await new Promise((r) => setTimeout(r, 25));
    assert.deepEqual(importedTitles, ["Cognitive Ergonomics in Flight Decks"]);
  });

  it("[B-3, B-4 & B-6] wires Broken Linked Files Relinker, Scanned PDF OCR/Vision Banner & Fuzzy/Auto-Tag Hygiene", async () => {
    const bridgePayloads = [];
    const { PluginCls, plugin, mockApp } = createMockHarness(async ({ url, body }) => {
      if (url.includes("/aporia-atelier/")) {
        const parsed = body ? JSON.parse(body) : {};
        bridgePayloads.push({ url, parsed });
        return { status: 200, json: { ok: true, write_bridge: true }, text: '{"ok":true}' };
      }
      return { status: 200, json: {}, text: "{}" };
    });
    plugin.settings.useLocalApi = true;
    const { LibrarySentinelWorkspaceView } = PluginCls;
    const { ZoteroPdfReaderView } = require(path.join(ROOT_DIR, "src/ui/pdf-reader-view.js"));

    plugin._matrixRows = [
      {
        id: "users/0:ITEM_BRK",
        key: "ITEM_BRK",
        libraryScope: "users/0",
        citekey: "miller2020",
        title: "Archival Fieldwork Report",
        itemType: "journalArticle",
        hasPdf: true,
        tags: ["#cognitive-models", "Algorithms & Indexing"],
        rawTags: [
          { tag: "#cognitive-models", type: 0 },
          { tag: "Algorithms & Indexing", type: 1 },
        ],
        attachments: [
          {
            key: "ATT_BRK1",
            linkMode: 2,
            linkedPath: "/mnt/legacy_vol/Corpus/miller2020.pdf",
            fileExists: false,
            pageCount: 6,
            extractedCharCount: 4,
            hasTextLayer: false,
          },
        ],
      },
      {
        id: "users/0:ITEM_FUZ",
        key: "ITEM_FUZ",
        libraryScope: "users/0",
        citekey: "davis2021",
        title: "Cognitive Model Simulations",
        itemType: "journalArticle",
        hasPdf: true,
        tags: ["#cognitive_model"],
        rawTags: [{ tag: "#cognitive_model", type: 0 }],
        attachments: [],
      },
    ];

    const view = new LibrarySentinelWorkspaceView({ app: mockApp }, plugin);
    const hs = plugin.ensureSentinelState();
    view.setTab("hygiene");
    hs.category = "missing-pdf";
    view.render();

    // [B-3] Broken Linked Files dry-run prefix suggestion + preview + Relink Verified Paths
    const prefixChip = view.containerEl.findOne((n) => n.hasClass("tzs-relink-prefix-chip"));
    assert.ok(prefixChip && prefixChip.textContent.includes("/mnt/legacy_vol/Corpus/"));
    const repInp = view.containerEl.findOne((n) => n.hasClass("tzs-relink-replace-input"));
    repInp.value = "/mnt/active_vol/Corpus/";
    repInp.trigger("input");

    const prevRow = view.containerEl.findOne((n) => n.hasClass("tzs-relink-preview-row"));
    assert.ok(prevRow && prevRow.fullText().includes("/mnt/active_vol/Corpus/miller2020.pdf"));

    const applyRelinkBtn = view.containerEl.findOne((n) => n.hasClass("tzs-relink-apply-btn"));
    assert.equal(applyRelinkBtn.disabled, false);
    applyRelinkBtn.trigger("click");
    await new Promise((r) => setTimeout(r, 25));
    assert.ok(
      bridgePayloads.some(
        (p) =>
          p.parsed.action === "relink-attachments" &&
          p.parsed.mappings[0].newPath === "/mnt/active_vol/Corpus/miller2020.pdf"
      )
    );

    // [B-4] Library Hygiene surfaces scannedPdfItems AND ZoteroPdfReaderView mounts scanned PDF pre-flight banner
    assert.ok(view.containerEl.findOne((n) => n.hasClass("tzs-hyg-scanned-card")));

    const pdfView = new ZoteroPdfReaderView({ app: mockApp }, plugin);
    pdfView.buildShell();
    pdfView.state.libraryScope = "users/0";
    pdfView.state.attachmentKey = "ATT_SCAN9";
    pdfView.state.parentKey = "ITEM_BRK";
    pdfView.state.title = "Scanned Archival Monograph";
    pdfView._numPages = 3;
    pdfView._pdfDoc = {
      numPages: 3,
      async getPage() {
        return {
          async getTextContent() {
            return { items: [{ str: "  " }] };
          },
        };
      },
    };
    pdfView.loadAndRenderDocument = async () => {};

    const isScanned = await pdfView.probeScannedPdfTextLayer();
    assert.equal(isScanned, true);
    const banner = pdfView._scannedPdfBannerEl;
    assert.ok(banner && !banner.hasClass("is-hidden"));
    assert.ok(banner.fullText().includes("Scanned / Image-Only PDF Detected"));

    const ocrBannerBtn = banner.findOne((n) => n.hasClass("tzs-pdf-ocr-inplace-btn"));
    ocrBannerBtn.trigger("click");
    await new Promise((r) => setTimeout(r, 25));
    assert.ok(
      bridgePayloads.some(
        (p) => p.parsed.action === "ocr-attachment-inplace" && p.parsed.attachmentKey === "ATT_SCAN9"
      )
    );

    const triageForwards = [];
    mockApp.plugins.plugins["taxonomy-pdf-triage"] = {
      async openZoteroDeskTriageWorkspace(rows, opts) {
        triageForwards.push({ rows, opts });
      },
    };
    const visionBtn = banner.findOne((n) => n.hasClass("tzs-pdf-vision-triage-btn"));
    visionBtn.trigger("click");
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(triageForwards.length, 1);
    assert.equal(triageForwards[0].opts.visionMode, true);

    // [B-6] Fuzzy Tag Clusters & Publisher Auto-Tags in Library Hygiene -> Tag Collisions
    hs.category = "tag-collisions";
    view.render();
    const fuzzySec = view.containerEl.findOne((n) => n.hasClass("tzs-hyg-fuzzy-tags-section"));
    assert.ok(fuzzySec && fuzzySec.fullText().includes("FUZZY TAG VARIANTS (1)"));
    const fuzzyMergeBtn = fuzzySec.findOne((n) => n.hasClass("tzs-hyg-fuzzy-merge-btn"));
    fuzzyMergeBtn.trigger("click");
    await new Promise((r) => setTimeout(r, 25));
    assert.ok(bridgePayloads.some((p) => p.parsed.action === "rename-tag" && p.parsed.newTag === "#cognitive-model"));

    const autoSec = view.containerEl.findOne((n) => n.hasClass("tzs-hyg-autotags-section"));
    assert.ok(autoSec && autoSec.fullText().includes("PUBLISHER AUTO-TAGS (1)"));
    const prevPurgeBtn = autoSec.findOne((n) => n.hasClass("tzs-hyg-autotag-preview-btn"));
    prevPurgeBtn.trigger("click");
    const purgeBtn = view.containerEl.findOne((n) => n.hasClass("tzs-hyg-autotag-purge-btn"));
    assert.ok(purgeBtn);
    purgeBtn.trigger("click");
    await new Promise((r) => setTimeout(r, 25));
    assert.ok(
      bridgePayloads.some(
        (p) => p.parsed.action === "purge-auto-tags" && p.parsed.tags.includes("Algorithms & Indexing")
      )
    );
  });

  it("[I-9] syncs Sentinel Follow-Up Queue, Skip Memory, Proxy Prefix & UV Lens across localhost:23119 and ignores offline quietly", async () => {
    // 1. Offline mode: 0 errors and 0 notices when quiet: true
    const offlineHarness = createMockHarness(async () => {
      throw new Error("ECONNREFUSED");
    });
    offlineHarness.plugin.settings.useLocalApi = true;
    const offRes = await offlineHarness.plugin.syncSentinelSessionWithZoteroBridge({ quiet: true });
    assert.equal(offRes.ok, false);
    assert.equal(offRes.offline, true);
    assert.equal(offlineHarness.notices.length, 0, "Quiet offline sync must emit 0 notices/errors");

    // 2. Online 2-way merge via SentinelFollowUpQueueModal ⇄ Sync Zotero Queue button
    let postedSyncPayload = null;
    const onlineHarness = createMockHarness(async ({ url, body }) => {
      if (url.includes("/aporia-atelier/sentinel-sync")) {
        postedSyncPayload = JSON.parse(body);
        return {
          status: 200,
          json: {
            ok: true,
            payload: {
              followUpQueue: [
                {
                  title: "Remote Queued Zotero Paper",
                  doi: "10.1000/remotezot25",
                  reason: "needs-pdf",
                  updatedAtISO: "2026-12-20T12:00:00.000Z",
                },
              ],
              skippedWorks: [
                {
                  title: "Remote Skipped Paper",
                  doi: "10.1000/remoteskip25",
                  reason: "duplicate",
                  updatedAtISO: "2026-12-20T12:00:00.000Z",
                },
              ],
              institutionalProxyPrefix: "https://proxy.remote-uni.edu/login?url=",
              proxyUpdatedAtISO: "2099-01-01T00:00:00.000Z",
              uvChannelColors: { query: "emerald", study: "violet" },
              uvDimStrength: "deep",
              uvCustomTerms: ["epistemic agency"],
              uvUpdatedAtISO: "2099-01-01T00:00:00.000Z",
            },
          },
        };
      }
      return { status: 200, json: {} };
    });
    const { plugin, mockApp } = onlineHarness;
    plugin.settings.useLocalApi = true;
    const hs = plugin.ensureSentinelState();
    hs.followUpQueue = sentinel.upsertFollowUpQueueItem(
      [],
      { title: "Local Queued Obsidian Paper", doi: "10.1000/localobs25" },
      { reason: "verify-source" }
    ).queue;

    const modal = plugin.openSentinelFollowUpQueueModal(null);
    const syncBtn = modal.contentEl.findOne((n) => n.hasClass("tzs-fu-sync-zotero-btn"));
    assert.ok(syncBtn && syncBtn.textContent === "⇄ Sync Zotero Queue");
    syncBtn.trigger("click");
    await new Promise((r) => setTimeout(r, 40));

    assert.ok(postedSyncPayload && postedSyncPayload.action === "sentinel-session-sync");
    assert.equal(hs.followUpQueue.length, 2, "Must union-merge local Obsidian & remote Zotero follow-up items");
    assert.equal(hs.skippedWorks.length, 1);
    assert.equal(hs.institutionalProxyPrefix, "https://proxy.remote-uni.edu/login?url=");
    assert.ok(hs.uvSkimCustomTerms.includes("epistemic agency"));
    assert.equal(await mockApp.vault.adapter.exists(".obsidian/aporia-sentinel-session.json"), true);
    assert.equal(await mockApp.vault.adapter.exists(".obsidian/aporia-uv-lens.json"), true);
    modal.close();
  });

  it("enforces zero !important, zero :has(, zero innerHTML/outerHTML, zero native <select>, zero flower emoji & zero domain leaks", () => {
    assert.equal(/!important/i.test(STYLES_CSS), false, "styles.css must contain ZERO !important");
    assert.equal(/:has\s*\(/.test(STYLES_CSS), false, "styles.css must contain ZERO :has(");
    assert.equal(
      /text-shadow:\s*0\s+1px\s+2px\s+rgba\(2,\s*6,\s*23,\s*0\.56\)/.test(STYLES_CSS),
      true,
      "Avionics Cyan CTA must include crisp dark text-shadow: 0 1px 2px rgba(2, 6, 23, 0.56)"
    );
    assert.equal(/\.(?:innerHTML|outerHTML|insertAdjacentHTML)\b/.test(MAIN_SRC), false);
    assert.equal(/\.(?:innerHTML|outerHTML|insertAdjacentHTML)\b/.test(PDF_READER_SRC), false);
    assert.equal(/createEl\(\s*["']select["']/i.test(MAIN_SRC), false);
    assert.equal(/createElement\(\s*["']select["']/i.test(MAIN_SRC), false);
    assert.equal(/createEl\(\s*["']select["']/i.test(PDF_READER_SRC), false);
    assert.equal(/createElement\(\s*["']select["']/i.test(PDF_READER_SRC), false);
    assert.equal(/\u{1F338}/u.test(MAIN_SRC) || /\u{1F338}/u.test(PDF_READER_SRC) || /\u{1F338}/u.test(STYLES_CSS), false);

    // Check forbidden domain tokens constructed dynamically so this file stays 100% clean
    const bannedTokens = [
      ["A", "r", "t"].join(""),
      ["A", "u", "t", "h", "e", "n", "t", "i", "c", "i", "t", "y"].join(""),
      ["A", "e", "s", "t", "h", "e", "t", "i", "c", "s"].join(""),
      ["N", "F", "T"].join(""),
      ["B", "r", "i", "d", "g", "e", "r"].join(""),
    ];
    const selfSrc = fs.readFileSync(__filename, "utf8");
    for (const tok of bannedTokens) {
      const re = new RegExp("\\b" + tok + "\\b", "i");
      assert.equal(re.test(MAIN_SRC), false, "src/main.js must not contain standalone token: " + tok);
      assert.equal(re.test(PDF_READER_SRC), false, "src/ui/pdf-reader-view.js must not contain standalone token: " + tok);
      assert.equal(re.test(STYLES_CSS), false, "styles.css must not contain standalone token: " + tok);
      assert.equal(re.test(selfSrc), false, "test file must not contain standalone token: " + tok);
    }
  });
});
