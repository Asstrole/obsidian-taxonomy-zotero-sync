"use strict";
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");

const ROOT_DIR = path.resolve(__dirname, "..");
const MAIN_SRC = fs.readFileSync(path.join(ROOT_DIR, "src/main.js"), "utf8");
const STYLES_CSS = fs.readFileSync(path.join(ROOT_DIR, "styles.css"), "utf8");

function createStubDomDoc() {
  const docListeners = {};
  const doc = {
    body: null,
    defaultView: {
      innerWidth: 1280,
      innerHeight: 860,
      requestAnimationFrame(cb) {
        cb();
      },
    },
    createElement(tag) {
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
      placeholder: o.placeholder || "",
      type: o.type || "",
      disabled: false,
      dataset: {},
      attrs,
      listeners: {},
      style: {
        _props: {},
        width: "",
        left: "",
        top: "",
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
        add: (...cs) => cs.forEach((c) => classSet.add(c)),
        remove: (...cs) => cs.forEach((c) => classSet.delete(c)),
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
        for (const ch of this.children) {
          ch.parentNode = null;
          ch.parentElement = null;
        }
        this.children = [];
        this.textContent = "";
      },
      setAttribute(k, v) {
        this.attrs[k] = String(v);
      },
      getAttribute(k) {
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
          ch.parentNode = this;
          ch.parentElement = this;
          this.children.push(ch);
        }
        return ch;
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
      contains(target) {
        if (target === this) return true;
        for (const ch of this.children) {
          if (typeof ch.contains === "function" && ch.contains(target)) return true;
        }
        return false;
      },
      getBoundingClientRect() {
        return { left: 40, top: 64, bottom: 92, right: 160, width: 120, height: 28 };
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
            target: this,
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

function loadPluginClass() {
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
    }
  }
  const stubObsidian = {
    Plugin,
    ItemView,
    Modal: class {},
    TFile: class {},
    PluginSettingTab: class {},
    Setting: class {},
    Menu: class {},
    Notice: class {},
    MarkdownView: class {},
    WorkspaceLeaf: class {},
    Platform: { isMobile: false },
    normalizePath: (p) => String(p || ""),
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
    return require(mainPath);
  } finally {
    Module._load = origLoad;
  }
}

describe("Library Sentinel Deep-Session Persistence (Ctrl+R Survival) & Snapshots Popover", () => {
  it("persists working session via mobile-safe adapter (.tmp + .bak fallback) and restores results, ← Back stack, Chaser queue, activeTab & UV Skim across simulated Ctrl+R reload", async () => {
    const PluginCls = loadPluginClass();
    const disk = new Map();
    const writeOrder = [];

    const mockAdapter = {
      async exists(p) {
        return disk.has(p);
      },
      async read(p) {
        if (!disk.has(p)) throw new Error("ENOENT: " + p);
        return disk.get(p);
      },
      async write(p, txt) {
        writeOrder.push(p);
        disk.set(p, String(txt));
      },
      async remove(p) {
        disk.delete(p);
      },
    };

    const openSentinelViews = [];
    const mockApp = {
      vault: {
        configDir: ".obsidian",
        adapter: mockAdapter,
      },
      workspace: {
        getLeavesOfType(type) {
          return type === "taxonomy-library-sentinel-workspace" ? openSentinelViews.map((v) => ({ view: v })) : [];
        },
      },
      plugins: { plugins: {} },
    };

    // Session 1 before Ctrl+R
    const plugin1 = new PluginCls(mockApp, { id: "taxonomy-zotero-sync" });
    plugin1.settings = { lastFrontierDestinationId: "users/0::inbox" };
    plugin1._hydratingSentinelSession = false;

    const hs1 = plugin1.ensureSentinelState();
    hs1.frontierQuery = '"cognitive load"';
    hs1.frontierResults = [
      { uid: "oa:W1", openAlexId: "W1", title: "Cognitive load during problem solving", year: "1988" },
      { uid: "oa:W2", openAlexId: "W2", title: "Governing the Commons", year: "1990" },
    ];
    hs1.frontierHistoryStack = [
      { frontierSourceLabel: "Hop 1 · Seed Query", frontierQuery: "working memory", frontierResults: [{ uid: "oa:H1" }] },
      { frontierSourceLabel: "Hop 2 · Cited By W1", frontierCitesWorkId: "W1", frontierResults: [{ uid: "oa:H2" }] },
    ];
    hs1.frontierSelectedUids = new Set(["oa:W2"]);
    hs1.frontierExpandedAbstracts = new Set(["oa:W1"]);
    hs1.frontierItemDestOverrides = new Map([["oa:W2", "vault::_Literature_Notes/Reviews"]]);
    hs1.frontierItemTagOverrides = new Map([["oa:W2", ["priority-read"]]]);
    hs1.chaserQueue = [
      { id: "ch-1", rawText: "Sweller, J. (1988). Cognitive load.", verifyStatus: "verified" },
      { id: "ch-2", rawText: "Ostrom, E. (1990). Governing the commons.", verifyStatus: "verifying" },
    ];
    hs1.chaserSelectedIds = new Set(["ch-1"]);
    hs1.globalImportTags = ["batch-2027"];
    hs1.uvSkimEnabled = true;
    hs1.uvSkimChannels = { query: true, study: false, methods: true };
    hs1.uvSkimCustomTerms = ["schema acquisition"];
    hs1.uvSkimMutedIds = new Set(["query:problem"]);
    hs1.uvSkimTermEdits = new Map([["query:cognitive load", "intrinsic cognitive load"]]);

    await plugin1.flushSaveSentinelSession("chaser");

    // Verify atomic .tmp write preceded target .json write
    assert.ok(writeOrder.includes(".obsidian/aporia-sentinel-session.json.tmp"));
    assert.ok(disk.has(".obsidian/aporia-sentinel-session.json"));
    const savedJson = JSON.parse(disk.get(".obsidian/aporia-sentinel-session.json"));
    assert.equal(savedJson.schema, "aporia-sentinel-session-v1");
    assert.equal(savedJson.working.activeTab, "chaser");
    assert.equal(
      savedJson.working.chaserQueue[1].verifyStatus,
      "",
      "In-flight 'verifying' status must sanitize to '' on save"
    );

    // Simulate second save so .bak holds valid prior session, then corrupt main file to 0 bytes
    hs1.frontierLocalFilter = "schema";
    await plugin1.flushSaveSentinelSession("chaser");
    assert.ok(disk.has(".obsidian/aporia-sentinel-session.json.bak"), "Expected .bak backup of prior valid JSON");

    // Simulate Ctrl+R reload with an already-open Sentinel leaf in workspace
    const plugin2 = new PluginCls(mockApp, { id: "taxonomy-zotero-sync" });
    plugin2.settings = { lastFrontierDestinationId: "users/0::inbox" };
    plugin2._hydratingSentinelSession = true;

    let view2Renders = 0;
    const preOpenView = {
      activeTab: "openalex",
      _explicitTabSet: false,
      render() {
        view2Renders++;
        // Simulates view.render() calling scheduleSaveSentinelSession during boot
        plugin2.scheduleSaveSentinelSession(this.activeTab);
      },
    };
    openSentinelViews.push(preOpenView);

    // Pre-hydration render during registerView must NOT overwrite disk with empty state
    preOpenView.render();
    assert.equal(JSON.parse(disk.get(".obsidian/aporia-sentinel-session.json")).working.frontierResults.length, 2);

    // Corrupt main file right before boot hydration to verify automatic .bak recovery
    disk.set(".obsidian/aporia-sentinel-session.json", "");

    await plugin2.loadPersistedSentinelSession();
    const hs2 = plugin2.ensureSentinelState();

    assert.equal(preOpenView.activeTab, "chaser", "Open Sentinel view must restore last active tab");
    assert.ok(view2Renders >= 2, "refreshSentinelViews must re-render open Sentinel view after hydration");
    assert.equal(hs2.frontierResults.length, 2);
    assert.equal(hs2.frontierHistoryStack.length, 2, "Multi-hop ← Back stack must survive Ctrl+R");
    assert.equal(hs2.frontierHistoryStack[1].frontierCitesWorkId, "W1");
    assert.equal(hs2.frontierSelectedUids.has("oa:W2"), true);
    assert.equal(hs2.frontierItemDestOverrides.get("oa:W2"), "vault::_Literature_Notes/Reviews");
    assert.deepEqual(hs2.frontierItemTagOverrides.get("oa:W2"), ["priority-read"]);
    assert.equal(hs2.chaserQueue.length, 2);
    assert.equal(hs2.chaserSelectedIds.has("ch-1"), true);
    assert.deepEqual(hs2.globalImportTags, ["batch-2027"]);
    assert.deepEqual(hs2.uvSkimChannels, { query: true, study: false, methods: true });
    assert.deepEqual(hs2.uvSkimCustomTerms, ["schema acquisition"]);
    assert.equal(hs2.uvSkimMutedIds.has("query:problem"), true);
    assert.equal(hs2.uvSkimTermEdits.get("query:cognitive load"), "intrinsic cognitive load");
  });

  it("renders 📸 Snapshots ▾ popover and supports + Save, 📌 Pin (15-cap prune protection), cross-tab Restore, × Delete, and Escape close", async () => {
    const { doc, makeEl } = createStubDomDoc();
    const PluginCls = loadPluginClass();
    const { LibrarySentinelWorkspaceView } = PluginCls;

    const disk = new Map();
    const mockApp = {
      vault: {
        configDir: ".obsidian",
        adapter: {
          exists: async (p) => disk.has(p),
          read: async (p) => disk.get(p) || "",
          write: async (p, txt) => {
            disk.set(p, String(txt));
          },
          remove: async (p) => {
            disk.delete(p);
          },
        },
      },
      workspace: { getLeavesOfType: () => [] },
      plugins: { plugins: {} },
    };

    const plugin = new PluginCls(mockApp, { id: "taxonomy-zotero-sync" });
    plugin.settings = {};
    plugin._hydratingSentinelSession = false;
    plugin.getEffectiveTheme = () => "dark";

    const view = new LibrarySentinelWorkspaceView({ app: mockApp }, plugin);
    let renderCalls = 0;
    view.render = () => {
      renderCalls++;
    };

    const hs = plugin.ensureSentinelState();
    const hostBar = makeEl("div", { cls: "tzs-frontier-showing-right" }, doc);

    // Standby with 0 snapshots -> button hidden
    assert.equal(view.renderSentinelSnapshotsButton(hostBar, hs), null);

    // Populate meaningful Discovery session -> button renders "📸 Snapshots ▾"
    hs.frontierQuery = "collective governance";
    hs.frontierResults = [{ uid: "oa:1", title: "Governing the Commons" }];
    hs.frontierHistoryStack = [{ frontierSourceLabel: "Hop 1" }];
    hs.uvSkimCustomTerms = ["institutional rules"];

    const snapBtn = view.renderSentinelSnapshotsButton(hostBar, hs);
    assert.ok(snapBtn && snapBtn.textContent === "📸 Snapshots ▾");

    // Click button -> opens .tzs-sentinel-snapshots-popover with empty hint & prefilled title
    snapBtn.trigger("click");
    const pop = doc.body.findAll((n) => n.hasClass("tzs-sentinel-snapshots-popover"))[0];
    assert.ok(pop, "Expected .tzs-sentinel-snapshots-popover mounted in document.body");
    assert.ok(
      pop.fullText().includes("No saved snapshots yet — run a search, snowball hop, or harvest and click + Save.")
    );
    const titleInp = pop.findAll((n) => n.tagName === "INPUT" && n.hasClass("tzs-snap-title-input"))[0];
    assert.ok(titleInp.value.includes("collective governance") && titleInp.value.includes("1 work"));

    // Click + Save -> creates snapshot, updates button label to "📸 Snapshots (1) ▾"
    titleInp.value = "Governance Multi-Hop Checkpoint";
    const saveBtn = pop.findAll((n) => n.tagName === "BUTTON" && n.hasClass("tzs-snap-save-btn"))[0];
    saveBtn.trigger("click");
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(plugin.getSentinelSnapshots().length, 1);
    assert.equal(snapBtn.textContent, "📸 Snapshots (1) ▾");
    assert.ok(pop.fullText().includes("Governance Multi-Hop Checkpoint"));
    assert.ok(pop.fullText().includes("[Discovery]") && pop.fullText().includes("1 hop"));

    // Click 📌 Pin -> marks snapshot pinned & protects it when 16 unpinned rolling snapshots are added
    const pinBtn = pop.findAll((n) => n.tagName === "BUTTON" && n.hasClass("tzs-snap-pin-btn"))[0];
    pinBtn.trigger("click");
    await new Promise((r) => setTimeout(r, 20));
    const pinnedId = plugin.getSentinelSnapshots()[0].id;
    assert.equal(plugin.getSentinelSnapshots()[0].pinned, true);

    for (let i = 0; i < 16; i++) {
      await plugin.createSentinelSnapshot("Rolling #" + i, { activeTab: "chaser" });
    }
    assert.equal(plugin.getSentinelSnapshots().length, 16, "1 pinned + 15 rolling snapshots expected");
    assert.ok(plugin.getSentinelSnapshots().some((s) => s.id === pinnedId && s.pinned));

    // Wipe working state to Standby on Tab 2 ("chaser"), then click pinned snapshot row to restore
    hs.frontierQuery = "";
    hs.frontierResults = [];
    hs.frontierHistoryStack = [];
    hs.uvSkimCustomTerms = [];
    view.activeTab = "chaser";

    // Refresh popover list & click the pinned snapshot's main button
    view.closeSnapshotsPopover();
    snapBtn.trigger("click");
    const pop2 = doc.body.findAll((n) => n.hasClass("tzs-sentinel-snapshots-popover"))[0];
    const pinnedMainBtn = pop2
      .findAll((n) => n.hasClass("tzs-snap-row"))
      .find((r) => r.fullText().includes("Governance Multi-Hop Checkpoint"))
      .findAll((n) => n.tagName === "BUTTON" && n.hasClass("tzs-snap-main-btn"))[0];
    pinnedMainBtn.trigger("click");
    await new Promise((r) => setTimeout(r, 20));

    assert.equal(view.activeTab, "openalex", "Restoring Discovery snapshot must switch activeTab back to openalex");
    assert.equal(hs.frontierQuery, "collective governance");
    assert.equal(hs.frontierResults.length, 1);
    assert.equal(hs.frontierHistoryStack.length, 1);
    assert.deepEqual(hs.uvSkimCustomTerms, ["institutional rules"]);
    assert.ok(renderCalls >= 1);
    assert.equal(doc.body.findAll((n) => n.hasClass("tzs-sentinel-snapshots-popover")).length, 0, "Popover closes on restore");

    // Re-open popover, delete pinned snapshot via ×, and close with Escape
    snapBtn.trigger("click");
    const pop3 = doc.body.findAll((n) => n.hasClass("tzs-sentinel-snapshots-popover"))[0];
    const delBtn = pop3
      .findAll((n) => n.hasClass("tzs-snap-row"))
      .find((r) => r.fullText().includes("Governance Multi-Hop Checkpoint"))
      .findAll((n) => n.tagName === "BUTTON" && n.hasClass("tzs-snap-del-btn"))[0];
    delBtn.trigger("click");
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(plugin.getSentinelSnapshots().some((s) => s.id === pinnedId), false);

    doc.triggerKeydown("Escape");
    assert.equal(doc.body.findAll((n) => n.hasClass("tzs-sentinel-snapshots-popover")).length, 0, "Escape must close popover");
  });

  it("enforces zero static Node fs require and all Avionics UIX guardrails", () => {
    assert.equal(/require\(\s*["'](?:node:)?fs["']\s*\)/.test(MAIN_SRC), false, "src/main.js must contain 0 static fs require");
    assert.equal(/!important/i.test(STYLES_CSS), false);
    assert.equal(/:has\s*\(/.test(STYLES_CSS), false);
    assert.equal(/\.(?:innerHTML|outerHTML|insertAdjacentHTML)\b/.test(MAIN_SRC), false);
  });
});
