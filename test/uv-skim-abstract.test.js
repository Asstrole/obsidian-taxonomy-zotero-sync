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
        setProperty(k, v) {
          this._props[k] = String(v);
        },
        getPropertyValue(k) {
          return this._props[k] || "";
        },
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
      appendChild(ch) {
        if (ch) {
          ch.parentElement = this;
          this.children.push(ch);
        }
        return ch;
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

function loadPluginCls() {
  const stubObsidian = {
    Modal: class {},
    TFile: class {},
    Plugin: class {},
    ItemView: class {},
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

describe("UV Skim Fluorescent Letter-Only Abstract Inspection & Interactive Bottom Tray", () => {
  it("renders pure letter-only spans (zero <mark>), [● UV | ON/OFF] rocker, 3 channel toggles, chip mute/edit/dismiss/restore, and + Term persistence", () => {
    const { doc, makeEl } = createMiniDomDoc();
    const PluginCls = loadPluginCls();
    const { ensurePluginSentinelState, renderSentinelUvSkimAbstractBox } = PluginCls;

    const mockPlugin = { settings: {} };
    const hs = ensurePluginSentinelState(mockPlugin, "");
    assert.equal(hs.uvSkimEnabled, true);
    assert.deepEqual(hs.uvSkimChannels, { query: true, study: true, methods: true });
    assert.ok(Array.isArray(hs.uvSkimCustomTerms));
    assert.ok(hs.uvSkimMutedIds instanceof Set);
    assert.ok(hs.uvSkimDismissedIds instanceof Set);
    assert.ok(hs.uvSkimTermEdits instanceof Map);

    hs.frontierQuery = '"cognitive load" "problem solving"';

    let activeStudyObjs = [
      {
        id: "obj-1",
        armed: true,
        shortLabel: "Institutional Governance",
        keywords: ["collective action"],
      },
    ];
    const mockApp = {
      plugins: {
        plugins: {
          "taxonomy-pdf-triage": {
            getCommandCenterWorkspaceState: () => ({ objectives: activeStudyObjs }),
          },
        },
      },
    };
    mockPlugin.app = mockApp;

    const sampleAbstract =
      "Background: Prior work examined cognitive load during complex tasks and collective action in shared labs. " +
      "Methods: A randomized controlled trial with N = 128 participants measured cognitive load and schema acquisition. " +
      "Results: Regression revealed significant gains (p < .001) across working memory conditions.";

    const cardHost = makeEl("div", { cls: "tzs-frontier-card" }, doc);
    const mockView = {
      app: mockApp,
      plugin: mockPlugin,
      activeTab: "openalex",
      _pendingScrollAnchorId: "",
      ensureFrontierState: () => hs,
      render() {
        cardHost.empty();
        renderSentinelUvSkimAbstractBox(this, cardHost, sampleAbstract, "oa-card-1");
      },
    };

    mockView.render();

    // 1. Letter-only spans, zero <mark>, IMRaD landmarks + Query + Study + Methods tokens
    assert.equal(cardHost.findAll((n) => n.tagName === "MARK").length, 0, "Must render ZERO <mark> boxes");
    const well = cardHost.findAll((n) => n.hasClass("tzs-uv-abstract-well"))[0];
    assert.ok(well && well.hasClass("is-uv-on"), "Expected .tzs-uv-abstract-well.is-uv-on");
    assert.ok(cardHost.findAll((n) => n.hasClass("tzs-uv-tok") && n.hasClass("is-uv-query")).length >= 2);
    assert.ok(cardHost.findAll((n) => n.hasClass("tzs-uv-tok") && n.hasClass("is-uv-study")).length >= 1);
    assert.ok(cardHost.findAll((n) => n.hasClass("tzs-uv-tok") && n.hasClass("is-uv-methods")).length >= 2);
    assert.ok(cardHost.findAll((n) => n.hasClass("tzs-uv-tok") && n.hasClass("is-uv-imrad")).length >= 3);
    assert.ok(cardHost.findAll((n) => n.hasClass("tzs-uv-imrad-sep")).length >= 2);

    // Zero-hit chip ("problem solving") is flagged .is-zero while hit chip ("cognitive load") is .is-hit
    const chips = cardHost.findAll((n) => n.hasClass("tzs-uv-chip"));
    const cogChip = chips.find((c) => c.fullText().includes("cognitive load"));
    const probChip = chips.find((c) => c.fullText().includes("problem solving"));
    assert.ok(cogChip && cogChip.hasClass("is-hit") && cogChip.fullText().includes("· 2"));
    assert.ok(probChip && probChip.hasClass("is-zero") && probChip.fullText().includes("· 0"));

    // 2. [● UV | ON] -> [○ UV | OFF] rocker toggle + scroll anchor lock
    const rocker = cardHost.findAll((n) => n.tagName === "BUTTON" && n.hasClass("tzs-uv-rocker"))[0];
    assert.equal(rocker.getAttribute("aria-pressed"), "true");
    assert.ok(rocker.fullText().includes("UV | ON"));
    rocker.trigger("click");
    assert.equal(hs.uvSkimEnabled, false);
    assert.equal(mockView._pendingScrollAnchorId, "oa-card-1");
    assert.equal(cardHost.findAll((n) => n.hasClass("tzs-uv-tok")).length, 0, "UV OFF must render plain prose only");
    const rockerOff = cardHost.findAll((n) => n.tagName === "BUTTON" && n.hasClass("tzs-uv-rocker"))[0];
    assert.equal(rockerOff.getAttribute("aria-pressed"), "false");
    assert.ok(rockerOff.fullText().includes("UV | OFF"));
    rockerOff.trigger("click");
    assert.equal(hs.uvSkimEnabled, true);

    // 3. Channel toggles (Query, Study, Methods & N=)
    const methodsBtn = cardHost.findAll(
      (n) => n.tagName === "BUTTON" && n.getAttribute("data-uv-channel") === "methods"
    )[0];
    assert.equal(methodsBtn.getAttribute("aria-pressed"), "true");
    methodsBtn.trigger("click");
    assert.equal(hs.uvSkimChannels.methods, false);
    assert.equal(cardHost.findAll((n) => n.hasClass("is-uv-methods")).length, 0);
    assert.equal(cardHost.findAll((n) => n.hasClass("is-uv-imrad")).length, 0);
    // Re-enable methods
    cardHost
      .findAll((n) => n.tagName === "BUTTON" && n.getAttribute("data-uv-channel") === "methods")[0]
      .trigger("click");
    assert.equal(hs.uvSkimChannels.methods, true);

    // 4. Click chip main body -> mutes & unmutes individual concept term
    const cogMainBtn = cardHost
      .findAll((n) => n.hasClass("tzs-uv-chip"))
      .find((c) => c.fullText().includes("cognitive load"))
      .findAll((n) => n.tagName === "BUTTON" && n.hasClass("tzs-uv-chip-main"))[0];
    cogMainBtn.trigger("click");
    assert.equal(cardHost.findAll((n) => n.hasClass("is-uv-query")).length, 0, "Muted query term must stop illuminating");
    const mutedCogChip = cardHost
      .findAll((n) => n.hasClass("tzs-uv-chip"))
      .find((c) => c.fullText().includes("cognitive load"));
    assert.ok(mutedCogChip.hasClass("is-muted"));

    // 5. Edit auto-term ("problem solving" -> "schema acquisition") via ✎ button + Enter
    const probEditBtn = cardHost
      .findAll((n) => n.hasClass("tzs-uv-chip"))
      .find((c) => c.fullText().includes("problem solving"))
      .findAll((n) => n.tagName === "BUTTON" && n.hasClass("is-edit"))[0];
    probEditBtn.trigger("click");
    const editInp = cardHost.findAll((n) => n.tagName === "INPUT" && n.hasClass("tzs-uv-mini-input"))[0];
    assert.ok(editInp && editInp.value === "problem solving");
    editInp.value = "schema acquisition";
    editInp.trigger("input");
    editInp.trigger("keydown", { key: "Enter" });
    const schemaChip = cardHost
      .findAll((n) => n.hasClass("tzs-uv-chip"))
      .find((c) => c.fullText().includes("schema acquisition"));
    assert.ok(schemaChip && schemaChip.hasClass("is-hit") && schemaChip.fullText().includes("· 1"));

    // 6. Dismiss auto-term via × and restore all via ↺
    const dismissBtn = schemaChip.findAll((n) => n.tagName === "BUTTON" && n.hasClass("is-remove"))[0];
    dismissBtn.trigger("click");
    assert.equal(
      cardHost.findAll((n) => n.hasClass("tzs-uv-chip")).some((c) => c.fullText().includes("schema acquisition")),
      false
    );
    const restoreBtn = cardHost.findAll((n) => n.tagName === "BUTTON" && n.hasClass("tzs-uv-restore-btn"))[0];
    assert.ok(restoreBtn, "Expected ↺ restore button after muting/editing/dismissing auto-terms");
    restoreBtn.trigger("click");
    assert.equal(hs.uvSkimDismissedIds.size, 0);
    assert.equal(hs.uvSkimMutedIds.size, 0);
    assert.equal(hs.uvSkimTermEdits.size, 0);

    // 7. + Term adds custom session-wide term ("working memory") & persists on Tab 2 Chaser abstracts
    const plusBtn = cardHost.findAll((n) => n.tagName === "BUTTON" && n.hasClass("tzs-uv-add-term-btn"))[0];
    plusBtn.trigger("click");
    const addInp = cardHost.findAll((n) => n.tagName === "INPUT" && n.hasClass("tzs-uv-mini-input"))[0];
    addInp.value = "working memory";
    addInp.trigger("keydown", { key: "Enter" });
    assert.deepEqual(hs.uvSkimCustomTerms, ["working memory"]);
    const wmChip = cardHost
      .findAll((n) => n.hasClass("tzs-uv-chip"))
      .find((c) => c.fullText().includes("working memory"));
    assert.ok(wmChip && wmChip.hasClass("is-custom") && wmChip.hasClass("is-hit"));

    // Empty study objectives -> shows compact muted Study pill with self-teaching tooltip
    activeStudyObjs = [];
    mockView.activeTab = "chaser";
    mockView.render();
    const emptyStudyBtn = cardHost.findAll(
      (n) => n.tagName === "BUTTON" && n.getAttribute("data-uv-channel") === "study"
    )[0];
    assert.ok(emptyStudyBtn.hasClass("is-empty-study"));
    assert.equal(
      emptyStudyBtn.getAttribute("aria-label"),
      "Syncs constructs from your active Command Center Research Study"
    );
  });

  it("does not recurse infinitely when view.plugin is a real TaxonomyZoteroSyncPlugin instance", () => {
    const { doc, makeEl } = createMiniDomDoc();
    const PluginCls = loadPluginCls();
    const mockApp = {
      plugins: {
        plugins: {
          "taxonomy-pdf-triage": {
            getCommandCenterWorkspaceState: () => ({
              objectives: [{ id: "o1", armed: true, shortLabel: "Cognitive Mechanism", keywords: ["network analysis"] }],
            }),
          },
        },
      },
    };
    const realPlugin = new PluginCls(mockApp, { id: "taxonomy-zotero-sync" });
    realPlugin.app = mockApp;
    realPlugin.settings = {};
    const objs = realPlugin.getActiveStudyObjectivesForUvSkim();
    assert.equal(Array.isArray(objs), true);
    assert.equal(objs.length, 1);

    const cardHost = makeEl("div", { cls: "tzs-frontier-card" }, doc);
    const hs = PluginCls.ensurePluginSentinelState(realPlugin, "");
    hs.frontierStudyTag = "Cognitive Mechanism & Internal Validity";
    const viewWithRealPlugin = {
      app: mockApp,
      plugin: realPlugin,
      activeTab: "openalex",
      ensureFrontierState: () => hs,
      render() {},
    };
    const well = PluginCls.renderSentinelUvSkimAbstractBox(
      viewWithRealPlugin,
      cardHost,
      "Background: Perceived digital cognitive manipulation and network analysis in resilience.",
      "W7160389731"
    );
    assert.ok(well && well.hasClass("tzs-uv-abstract-well"));
    assert.ok(cardHost.findAll((n) => n.hasClass("tzs-uv-tok")).length >= 2);
  });

  it("wires UV Skim across Tab 1 & Tab 2 card abstracts with stationary scroll anchoring and strict transparent letter-only CSS", () => {
    assert.ok(
      MAIN_SRC.includes('renderSentinelUvSkimAbstractBox(this, card, r.abstractText, String(r.uid || ("f-" + i)))') &&
        MAIN_SRC.includes('renderSentinelUvSkimAbstractBox(this, card, cand.abstractText, String(entry.id || ("c-" + fi)))'),
      "Both Tab 1 OpenAlex and Tab 2 Citation Chaser cards must route expanded abstracts through renderSentinelUvSkimAbstractBox"
    );
    assert.ok(
      STYLES_CSS.includes(".tzs-uv-tok") &&
        STYLES_CSS.includes("background: transparent") &&
        STYLES_CSS.includes(".tzs-uv-tok.is-uv-query") &&
        STYLES_CSS.includes(".tzs-uv-tok.is-uv-study") &&
        STYLES_CSS.includes(".tzs-uv-tok.is-uv-methods") &&
        STYLES_CSS.includes(".tzs-uv-tok.is-uv-imrad"),
      "styles.css must define pure transparent letter-only UV Skim token rules across all 4 channels"
    );
    assert.equal(/!important/i.test(STYLES_CSS), false);
    assert.equal(/:has\s*\(/.test(STYLES_CSS), false);
  });
});
