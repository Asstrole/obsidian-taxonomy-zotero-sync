"use strict";
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");

const ROOT_DIR = path.resolve(__dirname, "..");
const MAIN_SRC = fs.readFileSync(path.join(ROOT_DIR, "src/main.js"), "utf8");
const PDF_VIEW_SRC = fs.readFileSync(path.join(ROOT_DIR, "src/ui/pdf-reader-view.js"), "utf8");
const STYLES_CSS = fs.readFileSync(path.join(ROOT_DIR, "styles.css"), "utf8");

function createRichStubDom() {
  const docListeners = {};
  const doc = {
    nodeType: 9,
    head: null,
    body: null,
    documentElement: null,
    defaultView: {
      innerWidth: 1280,
      innerHeight: 860,
      devicePixelRatio: 1,
      requestAnimationFrame(cb) {
        cb();
        return 1;
      },
      cancelAnimationFrame() {},
      setTimeout,
      clearTimeout,
    },
    getElementById(id) {
      if (!doc.head) return null;
      return doc.head.findAll((n) => n.id === id)[0] || null;
    },
    createElement(tag) {
      return makeEl(tag, {}, doc);
    },
    createTextNode(txt) {
      return {
        nodeType: 3,
        nodeValue: String(txt || ""),
        textContent: String(txt || ""),
        parentElement: null,
      };
    },
    createRange() {
      let startNode = null;
      let startOff = 0;
      let endOff = 0;
      return {
        setStart(node, off) {
          startNode = node;
          startOff = Number(off) || 0;
        },
        setEnd(_node, off) {
          endOff = Number(off) || 0;
        },
        getClientRects() {
          const host = startNode && startNode.parentElement;
          const fullLen = startNode && startNode.nodeValue ? startNode.nodeValue.length : 0;
          if (!host || !fullLen || typeof host.getBoundingClientRect !== "function") return [];
          const hr = host.getBoundingClientRect();
          const f0 = Math.max(0, Math.min(1, startOff / fullLen));
          const f1 = Math.max(f0, Math.min(1, endOff / fullLen));
          return [
            {
              left: hr.left + hr.width * f0,
              right: hr.left + hr.width * f1,
              top: hr.top,
              bottom: hr.bottom,
              width: Math.max(2, hr.width * (f1 - f0)),
              height: hr.height,
            },
          ];
        },
      };
    },
    addEventListener(evt, fn) {
      if (!docListeners[evt]) docListeners[evt] = [];
      docListeners[evt].push(fn);
    },
    removeEventListener(evt, fn) {
      if (!docListeners[evt]) return;
      docListeners[evt] = docListeners[evt].filter((f) => f !== fn);
    },
    querySelector(sel) {
      return doc.body ? doc.body.querySelector(sel) : null;
    },
    querySelectorAll(sel) {
      return doc.body ? doc.body.querySelectorAll(sel) : [];
    },
  };

  function matchesSimpleSelector(el, sel) {
    if (!el || !sel || el.nodeType === 3) return false;
    const parts = String(sel).trim().split(/\s*,\s*/);
    for (const part of parts) {
      if (!part) continue;
      if (part.startsWith(".")) {
        const classes = part.slice(1).split(".").filter(Boolean);
        if (classes.every((c) => el.hasClass(c))) return true;
      } else if (/^[a-z0-9-]+$/i.test(part)) {
        if (el.tagName === part.toUpperCase()) return true;
      } else if (/^[a-z0-9-]+(\.[a-z0-9_-]+)+$/i.test(part)) {
        const segs = part.split(".");
        const tag = segs[0].toUpperCase();
        const cls = segs.slice(1);
        if (el.tagName === tag && cls.every((c) => el.hasClass(c))) return true;
      }
    }
    return false;
  }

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

    let _textVal = o.text != null ? String(o.text) : "";
    let _textNode = _textVal ? { nodeType: 3, nodeValue: _textVal, textContent: _textVal, parentElement: null } : null;
    let _customRect = null;

    const el = {
      nodeType: 1,
      id: "",
      tagName: String(tag || "div").toUpperCase(),
      ownerDocument: ownerDoc,
      isConnected: true,
      children: [],
      parentNode: null,
      parentElement: null,
      value: o.value != null ? String(o.value) : "",
      placeholder: o.placeholder || "",
      type: o.type || "",
      checked: false,
      disabled: false,
      tabIndex: 0,
      scrollTop: 0,
      scrollLeft: 0,
      clientWidth: 820,
      clientHeight: 680,
      scrollWidth: 820,
      offsetTop: 0,
      offsetHeight: 792,
      dataset: {},
      attrs,
      listeners: {},
      style: {
        _props: {},
        width: "",
        height: "",
        left: "",
        top: "",
        color: "",
        backgroundColor: "",
        background: "",
        fontSize: "",
        setProperty(k, v) {
          this._props[k] = String(v);
        },
        getPropertyValue(k) {
          return this._props[k] || "";
        },
      },
      get textContent() {
        if (this.children.length > 0) {
          return this.children.map((c) => c.textContent || "").join("");
        }
        return _textVal;
      },
      set textContent(v) {
        _textVal = v == null ? "" : String(v);
        for (const ch of this.children) {
          ch.parentNode = null;
          ch.parentElement = null;
        }
        this.children = [];
        _textNode = _textVal
          ? { nodeType: 3, nodeValue: _textVal, textContent: _textVal, parentElement: this }
          : null;
      },
      get firstChild() {
        if (this.children.length > 0) return this.children[0];
        return _textNode;
      },
      get className() {
        return Array.from(classSet).join(" ");
      },
      set className(v) {
        syncClassStr(v);
      },
      classList: {
        contains: (c) => classSet.has(c),
        add: (...cs) => cs.forEach((c) => c && classSet.add(c)),
        remove: (...cs) => cs.forEach((c) => classSet.delete(c)),
        toggle(c, force) {
          const next = force !== undefined ? Boolean(force) : !classSet.has(c);
          if (next) classSet.add(c);
          else classSet.delete(c);
          return next;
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
        const next = on !== undefined ? Boolean(on) : !classSet.has(c);
        if (next) this.addClass(c);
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
        _textVal = "";
        _textNode = null;
      },
      remove() {
        if (this.parentNode && typeof this.parentNode.removeChild === "function") {
          this.parentNode.removeChild(this);
        }
      },
      setAttribute(k, v) {
        const sv = String(v);
        this.attrs[k] = sv;
        if (k.startsWith("data-")) {
          const camel = k
            .slice(5)
            .replace(/-([a-z])/g, (_m, l) => l.toUpperCase());
          this.dataset[camel] = sv;
        }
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
      insertBefore(newNode, refNode) {
        if (!newNode) return newNode;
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
      contains(target) {
        if (target === this) return true;
        for (const ch of this.children) {
          if (typeof ch.contains === "function" && ch.contains(target)) return true;
        }
        return false;
      },
      closest(sel) {
        let cur = this;
        while (cur) {
          if (matchesSimpleSelector(cur, sel)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      setMockRect(r) {
        _customRect = r;
      },
      getBoundingClientRect() {
        if (_customRect) return _customRect;
        return { left: 20, top: 40, right: 620, bottom: 820, width: 600, height: 780 };
      },
      getContext() {
        return {
          clearRect() {},
          fillRect() {},
          drawImage() {},
          save() {},
          restore() {},
          scale() {},
        };
      },
      scrollTo(arg) {
        if (arg && typeof arg.top === "number") this.scrollTop = arg.top;
      },
      scrollIntoView() {},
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
      removeEventListener(evt, fn) {
        if (!this.listeners[evt]) return;
        this.listeners[evt] = this.listeners[evt].filter((f) => f !== fn);
      },
      trigger(evt, payload) {
        const fns = (this.listeners[evt] || []).slice();
        const ev = Object.assign(
          {
            target: this,
            currentTarget: this,
            button: 0,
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
      select() {},
      findAll(pred) {
        const acc = [];
        const walk = (n) => {
          if (pred(n)) acc.push(n);
          for (const ch of n.children || []) walk(ch);
        };
        walk(this);
        return acc;
      },
      querySelectorAll(sel) {
        return this.findAll((n) => n !== this && matchesSimpleSelector(n, sel));
      },
      querySelector(sel) {
        return this.querySelectorAll(sel)[0] || null;
      },
      fullText() {
        let s = this.children.length === 0 ? _textVal : "";
        for (const ch of this.children || []) s += " " + ch.fullText();
        return s.replace(/\s+/g, " ").trim();
      },
    };
    if (_textNode) _textNode.parentElement = el;
    return el;
  }

  doc.documentElement = makeEl("html", {}, doc);
  doc.head = makeEl("head", {}, doc);
  doc.body = makeEl("body", { cls: "theme-dark" }, doc);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);
  return { doc, makeEl };
}

function loadModulesWithObsidianStub(requestUrlImpl, pdfJsImpl) {
  const notices = [];
  class Plugin {
    constructor(app, manifest) {
      this.app = app;
      this.manifest = manifest || { id: "taxonomy-zotero-sync" };
    }
    registerEvent() {}
  }
  class ItemView {
    constructor(leaf) {
      this.leaf = leaf || {};
      this.app = (leaf && leaf.app) || null;
      this.contentEl = null;
      this.containerEl = null;
    }
    registerEvent() {}
    async setState() {}
  }
  const stubObsidian = {
    Plugin,
    ItemView,
    Modal: class {},
    TFile: class {},
    PluginSettingTab: class {},
    Setting: class {},
    Menu: class {
      addItem() { return this; }
      addSeparator() { return this; }
      showAtMouseEvent() {}
      showAtPosition() {}
    },
    Notice: function (msg) {
      notices.push(String(msg || ""));
    },
    MarkdownView: class {},
    WorkspaceLeaf: class {},
    Platform: { isMobile: false },
    normalizePath: (p) => String(p || ""),
    requestUrl: async (req) => {
      if (typeof requestUrlImpl === "function") return requestUrlImpl(req);
      return { status: 200, text: "{}" };
    },
    loadPdfJs: async () => (typeof pdfJsImpl === "function" ? pdfJsImpl() : {}),
    setIcon(el, name) {
      if (el && typeof el.setAttribute === "function") el.setAttribute("data-icon", String(name || ""));
    },
    setTooltip(el, tip) {
      if (el && typeof el.setAttribute === "function") el.setAttribute("data-tip", String(tip || ""));
    },
  };

  const targetsToClear = [
    path.join(ROOT_DIR, "src/main.js"),
    path.join(ROOT_DIR, "src/ui/pdf-reader-view.js"),
    path.join(ROOT_DIR, "src/ui/pipeline-guide-ui.js"),
  ];
  for (const p of targetsToClear) delete require.cache[p];

  const origLoad = Module._load;
  Module._load = function (req, parent, isMain) {
    if (req === "obsidian") return stubObsidian;
    return origLoad.call(this, req, parent, isMain);
  };
  try {
    const guideUi = require(path.join(ROOT_DIR, "src/ui/pipeline-guide-ui.js"));
    const pdfMod = require(path.join(ROOT_DIR, "src/ui/pdf-reader-view.js"));
    const PluginCls = require(path.join(ROOT_DIR, "src/main.js"));
    return { PluginCls, guideUi, pdfMod, notices };
  } finally {
    Module._load = origLoad;
  }
}

describe("Suite-Wide Portable UV Lens, Chaser OpenAlex Parity, Inspector UV & PDF Reader UV Mode", () => {
  it("(a) syncs portable aporia-uv-lens.json + 8-swatch / custom #hex Color Studio across Library Sentinel and Zotero Inspector", async () => {
    const { doc, makeEl } = createRichStubDom();
    const { PluginCls, guideUi } = loadModulesWithObsidianStub();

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
        getMarkdownFiles: () => [],
      },
      workspace: {
        getLeavesOfType: () => [],
      },
      plugins: {
        plugins: {
          "taxonomy-pdf-triage": {
            getCommandCenterWorkspaceState: () => ({
              objectives: [
                {
                  id: "obj-gov",
                  armed: true,
                  shortLabel: "Collective Governance",
                  keywords: ["polycentric systems"],
                },
              ],
            }),
          },
        },
      },
    };

    const plugin = new PluginCls(mockApp, { id: "taxonomy-zotero-sync" });
    plugin.settings = {};
    plugin.browserState = { queryText: "" };
    plugin.getEffectiveTheme = () => "dark";
    plugin.isLibraryScopeEditable = () => true;
    plugin.getAnnotationsForItem = () => [];
    plugin.getAllZoteroNotes = () => [];
    plugin.getSyncMatrixRows = () => [];
    plugin.pickInspectorVisualPreviewTarget = () => null;

    const hs = PluginCls.ensurePluginSentinelState(plugin, "");
    hs.frontierQuery = '"working memory"';

    const abstractSample =
      "Background: Polycentric systems support collective governance in watershed institutions. " +
      "Methods: A longitudinal cohort of N = 240 participants completed working memory tasks. " +
      "Results: Regression confirmed schema transfer (p < .001).";

    const sentinelCard = makeEl("div", { cls: "tzs-frontier-card" }, doc);
    const sentinelView = {
      app: mockApp,
      plugin,
      activeTab: "openalex",
      _pendingScrollAnchorId: "",
      ensureFrontierState: () => hs,
      render() {
        sentinelCard.empty();
        PluginCls.renderSentinelUvSkimAbstractBox(this, sentinelCard, abstractSample, "card-oa-1");
      },
    };
    sentinelView.render();

    // Verify 4 channel pills including Landmarks (imrad) and 🎨 Colors button
    const imradPill = sentinelCard.findAll(
      (n) => n.tagName === "BUTTON" && n.getAttribute("data-uv-channel") === "imrad"
    )[0];
    assert.ok(imradPill && imradPill.fullText().includes("Landmarks"), "Expected 4th Landmarks (imrad) channel pill");

    // Toggle Landmarks independently -> methods tokens stay lit while imrad tokens turn off
    imradPill.trigger("click");
    assert.equal(sentinelCard.findAll((n) => n.hasClass("is-uv-imrad")).length, 0);
    assert.ok(sentinelCard.findAll((n) => n.hasClass("is-uv-methods")).length >= 2);
    // Re-enable Landmarks
    sentinelCard
      .findAll((n) => n.tagName === "BUTTON" && n.getAttribute("data-uv-channel") === "imrad")[0]
      .trigger("click");
    assert.ok(sentinelCard.findAll((n) => n.hasClass("is-uv-imrad")).length >= 3);

    // Expand 🎨 Colors Studio inside Sentinel UV tray -> 8 dual-theme swatches per channel + custom #hex + contrast presets
    const colorsBtn = sentinelCard.findAll((n) => n.tagName === "BUTTON" && n.hasClass("tzs-uv-colors-btn"))[0];
    assert.ok(colorsBtn && colorsBtn.textContent.includes("Colors"));
    colorsBtn.trigger("click");

    const colorStudio = sentinelCard.findAll((n) => n.hasClass("aa-uv-color-studio"))[0];
    assert.ok(colorStudio, "Expected .aa-uv-color-studio mounted inside Sentinel abstract well");
    const swatchDots = colorStudio.findAll((n) => n.tagName === "BUTTON" && n.hasClass("aa-uv-swatch-dot"));
    assert.equal(swatchDots.length, 32, "Expected 8 swatches × 4 channels = 32 swatch dots");

    // Enter custom #hex (#e11d48) for Query channel and select Deep UV contrast
    const queryHexInput = colorStudio.findAll((n) => n.tagName === "INPUT" && n.hasClass("aa-uv-hex-input"))[0];
    queryHexInput.value = "#e11d48";
    queryHexInput.trigger("keydown", { key: "Enter" });

    const deepDimBtn = colorStudio
      .findAll((n) => n.tagName === "BUTTON" && n.hasClass("aa-uv-dim-btn"))
      .find((b) => b.textContent.includes("Deep UV"));
    assert.ok(deepDimBtn, "Expected Deep UV contrast preset button");
    deepDimBtn.trigger("click");

    // Add custom + Term ("schema transfer") in Sentinel
    const addTermBtn = sentinelCard.findAll((n) => n.tagName === "BUTTON" && n.hasClass("tzs-uv-add-term-btn"))[0];
    addTermBtn.trigger("click");
    const addInp = sentinelCard.findAll((n) => n.tagName === "INPUT" && n.hasClass("tzs-uv-mini-input"))[0];
    addInp.value = "schema transfer";
    addInp.trigger("keydown", { key: "Enter" });

    // Flush portable aporia-uv-lens.json to disk and verify contents + stamped CSS variables
    await guideUi.flushPersistObsidianUvLens(mockApp);
    assert.ok(disk.has(".obsidian/aporia-uv-lens.json"), "Expected .obsidian/aporia-uv-lens.json persisted");
    const savedLens = JSON.parse(disk.get(".obsidian/aporia-uv-lens.json"));
    assert.equal(savedLens.schema, "aporia-uv-lens-v1");
    assert.equal(savedLens.channelColors.query, "#e11d48");
    assert.equal(savedLens.dimStrength, "deep");
    assert.ok(savedLens.customTerms.includes("schema transfer"));

    const sentinelWell = sentinelCard.findAll((n) => n.hasClass("tzs-uv-abstract-well"))[0];
    assert.ok(sentinelWell.style.getPropertyValue("--aa-uv-query"), "Expected --aa-uv-query CSS var stamped on well");
    assert.equal(sentinelWell.style.getPropertyValue("--aa-uv-dim-opacity"), "0.54");

    // Render Zotero Inspector on an owned item with an abstract -> must inherit custom term & custom color automatically
    const inspectorHost = makeEl("div", {}, doc);
    doc.body.appendChild(inspectorHost);
    const inspState = { mode: "details", collapsedSections: {} };
    const selectedItem = {
      id: "users/0:ITEM001",
      key: "ITEM001",
      libraryScope: "users/0",
      itemType: "journalArticle",
      title: "Longitudinal schema transfer in collaborative problem solving",
      creators: "Sato, M.",
      year: "2025",
      citekey: "satoSchemaTransfer2025",
      abstractNote:
        "Methods: N = 96 participants practiced schema transfer across polycentric systems. Results: Recall improved.",
      children: [],
      collectionNames: [],
      tags: [],
    };
    PluginCls.renderItemInspectorBody(plugin, inspectorHost, selectedItem, inspState, () => {}, null, {
      hideRail: true,
    });

    const inspUvCluster = inspectorHost.findAll((n) => n.hasClass("tzs-insp-uv-cluster"))[0];
    assert.ok(inspUvCluster, "Expected [● UV] [▾] toolbar control in Zotero Inspector Abstract header");
    const inspProseWell = inspectorHost.findAll((n) => n.hasClass("tzs-zsec-abstract-uv"))[0];
    assert.ok(inspProseWell && inspProseWell.hasClass("is-uv-on"));
    assert.equal(inspProseWell.style.getPropertyValue("--aa-uv-dim-opacity"), "0.54");
    const inspQueryToks = inspProseWell.findAll((n) => n.hasClass("aa-uv-tok") && n.hasClass("is-uv-query"));
    assert.ok(
      inspQueryToks.some((t) => t.textContent.toLowerCase().includes("schema transfer")),
      "Custom term added in Sentinel must immediately illuminate inside Zotero Inspector abstracts"
    );

    // Mutate portable store from Inspector/Suite side -> Sentinel hs.uvSkimCustomTerms updates live
    guideUi.updateObsidianUvLens(mockApp, (d) => {
      d.customTerms.push("watershed institutions");
    });
    assert.ok(
      hs.uvSkimCustomTerms.includes("watershed institutions"),
      "Portable UV store update must mirror back into Sentinel hs.uvSkimCustomTerms"
    );
  });

  it("(b) chains Crossref DOI -> OpenAlex-by-DOI + EuropePMC/S2 enrichment on 1-click ▾ Fetch Abstract and supports $0.00 offline ▾ Abstract on owned Chaser cards", async () => {
    const { doc, makeEl } = createRichStubDom();
    const requestedUrls = [];

    const { PluginCls } = loadModulesWithObsidianStub(async (req) => {
      const u = String((req && req.url) || "");
      requestedUrls.push(u);

      // 1. Crossref bibliographic search resolves exact DOI 10.1000/j.cog.2025.01 (no abstract in Crossref)
      if (u.includes("api.crossref.org/works")) {
        return {
          status: 200,
          json: {
            message: {
              items: [
                {
                  DOI: "10.1000/j.cog.2025.01",
                  title: ["Cognitive Load And Schema Acquisition In Collaborative Simulation Labs"],
                  "container-title": ["Journal of Experimental Instruction"],
                  author: [{ family: "Sato", given: "Mayumi" }, { family: "Lin", given: "Hao" }],
                  issued: { "date-parts": [[2025]] },
                  type: "journal-article",
                  "is-referenced-by-count": 14,
                },
              ],
            },
          },
        };
      }
      // 2. Initial noisy OpenAlex ?search= returns empty / misses abstract
      if (u.includes("api.openalex.org/works?search=")) {
        return { status: 200, json: { results: [] } };
      }
      // 3. Chained exact-DOI OpenAlex lookup resolves OpenAlex ID + citation count (still no inverted abstract)
      if (u.includes("api.openalex.org/works/https://doi.org/10.1000")) {
        return {
          status: 200,
          json: {
            id: "https://openalex.org/W4399001122",
            doi: "https://doi.org/10.1000/j.cog.2025.01",
            display_name: "Cognitive Load and Schema Acquisition in Collaborative Simulation Labs",
            publication_year: 2025,
            type: "article",
            cited_by_count: 19,
            open_access: { is_oa: false },
            primary_location: {
              source: { display_name: "Journal of Experimental Instruction" },
            },
            authorships: [{ author: { display_name: "Mayumi Sato" } }, { author: { display_name: "Hao Lin" } }],
          },
        };
      }
      // 4. EuropePMC enrichment supplies abstractText and OA PDF URL!
      if (u.includes("ebi.ac.uk/europepmc")) {
        return {
          status: 200,
          json: {
            resultList: {
              result: [
                {
                  isOpenAccess: "Y",
                  abstractText:
                    "Background: Collaborative simulation labs shape cognitive load. Methods: Randomized trial with N = 112 students. Results: Schema acquisition improved (p < .001).",
                  fullTextUrlList: {
                    fullTextUrl: [
                      {
                        documentStyle: "pdf",
                        availabilityCode: "OA",
                        url: "https://europepmc.org/articles/PMC999111?pdf=render",
                      },
                    ],
                  },
                },
              ],
            },
          },
        };
      }
      return { status: 404, text: "{}" };
    });

    const ownedLibraryRow = {
      id: "users/0:OWNED99",
      key: "OWNED99",
      libraryScope: "users/0",
      citekey: "ostromGoverningCommons1990",
      itemType: "book",
      title: "Governing the commons: The evolution of institutions for collective action",
      creators: "Ostrom, E.",
      year: "1990",
      doi: "10.1017/cbo9780511807763",
      hasPdf: true,
      abstractNote:
        "Background: Institutional rules govern shared resources. Methods: Comparative case studies across N = 14 basins.",
    };

    const mockApp = {
      vault: { configDir: ".obsidian", getMarkdownFiles: () => [] },
      workspace: { getLeavesOfType: () => [] },
      plugins: { plugins: {} },
    };

    const plugin = new PluginCls(mockApp, { id: "taxonomy-zotero-sync" });
    plugin.settings = { enableWriteBackRequests: true };
    plugin.zoteroWriteBridgeOnline = true;
    plugin.getEffectiveTheme = () => "dark";
    plugin.isLibraryScopeEditable = () => true;
    plugin.getSyncMatrixRows = () => [ownedLibraryRow];
    plugin.buildDestinationCatalog = () => ({
      allDestinations: [
        {
          destId: "users/0::inbox",
          kind: "inbox",
          scopeId: "users/0",
          libraryName: "My Library",
          inboxName: "_Frontier_Inbox",
          editable: true,
          filesEditable: true,
          targetLabel: "_Frontier_Inbox",
          shortTargetLabel: "_Frontier_Inbox",
        },
      ],
      byDestId: new Map(),
      libraries: [],
      personalLibraries: [],
      groupLibraries: [],
    });
    plugin.showNotice = () => {};

    const { LibrarySentinelWorkspaceView } = PluginCls;
    const view = new LibrarySentinelWorkspaceView({ app: mockApp }, plugin);
    view.activeTab = "chaser";
    view.isShareKitAssetStaged = () => false;

    const hs = plugin.ensureSentinelState();
    hs.discoveryMode = "chaser";
    hs.frontierQuery = "schema acquisition";
    hs.chaserInput = [
      "1. Ostrom, E. (1990). Governing the commons: The evolution of institutions for collective action. Cambridge University Press.",
      "2. Sato, M., & Lin, H. (2025). Cognitive load and schema acquisition in collaborative simulation labs. Journal of Experimental Instruction, 18(2), 44-61.",
    ].join("\n");
    hs.chaserQueue = [];

    const bodyHost = makeEl("div", { cls: "tzs-cc-root" }, doc);
    doc.body.appendChild(bodyHost);
    view.render = () => {
      bodyHost.empty();
      view.renderFrontierTab(bodyHost);
    };
    view.render();

    const cardsBefore = bodyHost.findAll((n) => n.hasClass("tzs-frontier-card"));
    assert.equal(cardsBefore.length, 2, "Expected 2 Chaser bibliography cards (1 owned, 1 unverified)");

    // Card 1 (Owned in Zotero with local abstractNote): renders ABSTRACT badge + $0.00 offline ▾ Abstract with ZERO network calls
    const ownedCard = cardsBefore[0];
    assert.ok(ownedCard.fullText().includes("✓ IN LIBRARY"));
    assert.ok(ownedCard.fullText().includes("ABSTRACT"), "Owned card with local abstractNote must show ABSTRACT badge");
    const ownedAbsBtn = ownedCard
      .findAll((n) => n.tagName === "BUTTON")
      .find((b) => b.textContent === "▾ Abstract");
    assert.ok(ownedAbsBtn, "Owned card with local abstractNote must render offline ▾ Abstract button");

    const netCountBeforeOfflineExpand = requestedUrls.length;
    ownedAbsBtn.trigger("click");
    assert.equal(requestedUrls.length, netCountBeforeOfflineExpand, "Offline ▾ Abstract must make ZERO network calls");
    const ownedCardExpanded = bodyHost.findAll((n) => n.hasClass("tzs-frontier-card"))[0];
    assert.ok(
      ownedCardExpanded.findAll((n) => n.hasClass("tzs-uv-abstract-well")).length === 1,
      "Clicking offline ▾ Abstract must expand UV Skim abstract box on owned card"
    );

    // Card 2 (Unverified without DOI in raw text): renders 1-click ▾ Fetch Abstract button
    const unverifiedCard = bodyHost.findAll((n) => n.hasClass("tzs-frontier-card"))[1];
    const fetchAbsBtn = unverifiedCard
      .findAll((n) => n.tagName === "BUTTON")
      .find((b) => b.textContent === "▾ Fetch Abstract");
    assert.ok(fetchAbsBtn, "Unverified Chaser card must render 1-click ▾ Fetch Abstract button");
    assert.ok(
      (fetchAbsBtn.getAttribute("aria-label") || "").includes(
        "Verify reference via Crossref/OpenAlex/EuropePMC, check for full-text Open-Access PDF, and expand abstract with UV Skim"
      )
    );

    // Click ▾ Fetch Abstract -> runs Crossref -> chained OpenAlex DOI -> EuropePMC enrichment and auto-expands UV Skim abstract
    await Promise.all(fetchAbsBtn.trigger("click"));

    assert.ok(
      requestedUrls.some((u) => u.includes("api.openalex.org/works/https://doi.org/10.1000")),
      "Must chain exact-DOI OpenAlex lookup after Crossref resolves DOI"
    );
    assert.ok(
      requestedUrls.some((u) => u.includes("ebi.ac.uk/europepmc")),
      "Must enrich missing abstract / OA PDF via EuropePMC"
    );

    const verifiedCard = bodyHost.findAll((n) => n.hasClass("tzs-frontier-card"))[1];
    const cardText = verifiedCard.fullText();
    assert.ok(cardText.includes("OA PDF READY"), "Expected OA PDF READY telemetry badge");
    assert.ok(cardText.includes("ABSTRACT"), "Expected ABSTRACT telemetry badge");
    assert.ok(cardText.includes("★ 19 CITES"), "Expected OpenAlex ★ 19 CITES count");
    assert.ok(cardText.includes("🔗 Cited By (19)"), "Expected 🔗 Cited By (19) snowball action");
    assert.ok(cardText.includes("📚 References"), "Expected 📚 References snowball action");
    assert.ok(cardText.includes("Copy DOI"), "Expected Copy DOI action");
    assert.ok(cardText.includes("🎁 + Share Kit"), "Expected 🎁 + Share Kit action");
    assert.ok(cardText.includes("↗ OA PDF"), "Expected ↗ OA PDF external link button");
    assert.ok(
      verifiedCard.findAll((n) => n.hasClass("tzs-uv-abstract-well")).length === 1,
      "1-click ▾ Fetch Abstract must auto-expand UV Skim abstract well in place"
    );
  });

  it("(c) renders ZoteroPdfReaderView UV toolbar control, Reading Mode UV segmentation, canvas 1.5px baseline filaments, right-edge UV radar ticks, and ‹/› hit navigation", async () => {
    const { doc, makeEl } = createRichStubDom();
    const { guideUi, pdfMod } = loadModulesWithObsidianStub();
    const { ZoteroPdfReaderView } = pdfMod;

    const mockApp = {
      vault: { configDir: ".obsidian" },
      workspace: {
        getLeavesOfType: () => [],
        on: () => ({}),
      },
      plugins: {
        plugins: {
          "taxonomy-pdf-triage": {
            getCommandCenterWorkspaceState: () => ({
              objectives: [
                {
                  id: "obj-1",
                  armed: true,
                  shortLabel: "Collective Governance",
                  keywords: ["institutional rules"],
                },
              ],
            }),
          },
        },
      },
    };

    const pageTexts = {
      1: "Background: Working memory capacity and institutional rules shape problem solving in N = 120 learners.",
      2: "Results: Longitudinal regression showed significant transfer (p < .001) across working memory trials.",
    };

    const mockPdfDoc = {
      numPages: 2,
      async getPage(p) {
        return {
          rotate: 0,
          getViewport({ scale }) {
            return {
              width: 600 * (scale || 1),
              height: 800 * (scale || 1),
              viewBox: [0, 0, 600, 800],
            };
          },
          async getTextContent() {
            return {
              items: [{ str: pageTexts[p] || "", transform: [1, 0, 0, 1, 40, 700], width: 480, height: 12 }],
            };
          },
          render() {
            return { promise: Promise.resolve(), cancel() {} };
          },
          cleanup() {},
        };
      },
    };

    const mockPlugin = {
      app: mockApp,
      settings: { pdfReaderSidebarOpen: false, pdfReaderFontSize: 100 },
      _sentinelState: { frontierQuery: "problem solving", frontierStudyTag: "" },
      pdfDocCache: new Map(),
      getEffectiveTheme: () => "dark",
      shouldInvertPdf: () => true,
      getActivePalette: () => [{ num: 1, name: "Yellow", hex: "#FFD400" }],
      isPdfAnnotationsDockedInSidebar: () => false,
      getSyncMatrixRows: () => [],
    };

    const reader = new ZoteroPdfReaderView({ app: mockApp }, mockPlugin);
    reader.contentEl = makeEl("div", {}, doc);
    doc.body.appendChild(reader.contentEl);
    reader.buildShell();

    guideUi.updateObsidianUvLens(mockApp, (d) => {
      d.customTerms = ["working memory"];
      d.channelColors.query = "emerald";
      d.dimStrength = "balanced";
    });

    // Default state on open: _uvModeEnabled === false, normal appearance, tick rail hidden
    assert.equal(reader._uvModeEnabled, false, "PDF Reader must open with _uvModeEnabled = false by default");
    assert.equal(reader._rootEl.hasClass("is-uv-mode-on"), false);
    assert.ok(reader._uvToolbarClusterEl && reader._uvToolbarClusterEl.hasClass("tzs-pdf-uv-cluster"));
    assert.ok(reader._uvTickRailEl && reader._uvTickRailEl.hasClass("is-hidden"));

    // Attach mock PDF document and a rendered page shell with .textLayer span
    reader._pdfDoc = mockPdfDoc;
    reader._numPages = 2;
    reader.buildPageShells();
    const shell1 = reader._pageShells[0];
    shell1.setMockRect({ left: 20, top: 40, right: 620, bottom: 840, width: 600, height: 800 });
    const canvas1 = shell1.createEl("canvas", { cls: "tzs-pdf-canvas" });
    const uvLayer1 = shell1.createDiv({ cls: "tzs-pdf-uv-layer" });
    const textLayer1 = shell1.createDiv({ cls: "textLayer tzs-pdf-text-layer" });
    const span1 = textLayer1.createSpan({ text: pageTexts[1] });
    span1.setMockRect({ left: 60, top: 120, right: 540, bottom: 134, width: 480, height: 14 });
    reader._renderedPages.set(1, {
      page: await mockPdfDoc.getPage(1),
      viewport: { width: 600, height: 800 },
      canvas: canvas1,
      uvLayerEl: uvLayer1,
      textLayerEl: textLayer1,
    });

    // Click [● UV] rocker in PDF toolbar -> enables UV mode, paints 1.5px baseline filaments, scans pages & shows tick rail
    const uvRockerBtn = reader._uvToolbarClusterEl.findAll(
      (n) => n.tagName === "BUTTON" && n.hasClass("aa-uv-rocker-btn")
    )[0];
    assert.ok(uvRockerBtn);
    uvRockerBtn.trigger("click");
    await reader.scanDocumentUvMatches();

    assert.equal(reader._uvModeEnabled, true);
    assert.equal(reader._rootEl.hasClass("is-uv-mode-on"), true);
    assert.equal(reader._rootEl.style.getPropertyValue("--aa-uv-canvas-opacity"), "0.76");
    assert.equal(reader.contentEl.findAll((n) => n.tagName === "MARK").length, 0, "Must render ZERO <mark> boxes");

    const filaments = uvLayer1.findAll((n) => n.hasClass("tzs-pdf-uv-filament"));
    assert.ok(filaments.length >= 4, "Expected baseline filaments across imrad, query, study, and methods channels");
    assert.ok(filaments.some((f) => f.hasClass("is-uv-query")));
    assert.ok(filaments.some((f) => f.hasClass("is-uv-study")));
    assert.ok(filaments.some((f) => f.hasClass("is-uv-methods")));
    assert.ok(filaments.some((f) => f.hasClass("is-uv-imrad")));
    // Verify baseline positioning: rect.bottom (134) - pageRect.top (40) - 1 = 93px
    assert.equal(filaments[0].style.top, "93px");

    // Verify 6px Right-Edge UV Radar Tick Rail & click-to-jump scrollToPage(pageNum)
    assert.equal(reader._uvTickRailEl.hasClass("is-hidden"), false);
    const ticks = reader._uvTickRailEl.findAll((n) => n.tagName === "BUTTON" && n.hasClass("tzs-pdf-uv-tick"));
    assert.ok(ticks.length >= 2, "Expected proportional page ticks on right-edge UV radar rail");
    let jumpedToPage = 0;
    reader.scrollToPage = (pNum) => {
      jumpedToPage = pNum;
      reader._currentPage = pNum;
    };
    const page2Tick = ticks.find((t) => t.getAttribute("data-page-num") === "2");
    assert.ok(page2Tick, "Expected radar tick for page 2");
    page2Tick.trigger("click");
    assert.equal(jumpedToPage, 2, "Clicking a right-edge UV radar tick must jump directly to scrollToPage(pageNum)");

    // Switch to Reading Mode (Reflowed PDF text) -> segments paragraphs into .aa-uv-plain and .aa-uv-tok & steps ‹ / › hits
    await reader.toggleReadingMode(true);
    const reflowToks = reader._readingStageEl.findAll((n) => n.hasClass("aa-uv-tok"));
    assert.ok(reflowToks.length >= 4, "Reading Mode with UV ON must segment reflowed text into .aa-uv-tok spans");
    const firstNavHit = await reader.navigateUvHit(1);
    assert.ok(firstNavHit && firstNavHit.classList.contains("is-uv-active-hit"));
    const navStatus = reader.getUvNavStatus();
    assert.equal(navStatus.current, 1);
    assert.ok(navStatus.total >= 4);

    // Turn UV Mode OFF -> clears filaments, hides tick rail, and restores plain reflow paragraphs
    uvRockerBtn.trigger("click");
    assert.equal(reader._uvModeEnabled, false);
    assert.equal(uvLayer1.findAll((n) => n.hasClass("tzs-pdf-uv-filament")).length, 0);
    assert.equal(reader._uvTickRailEl.hasClass("is-hidden"), true);
    assert.equal(reader._readingStageEl.findAll((n) => n.hasClass("aa-uv-tok")).length, 0);

    await reader.onClose();
  });

  it("(d) enforces strict code & UIX guardrails across src/main.js, src/ui/pdf-reader-view.js, and styles.css", () => {
    assert.equal(/!important/i.test(STYLES_CSS), false, "styles.css must contain ZERO !important");
    assert.equal(/:has\s*\(/.test(STYLES_CSS), false, "styles.css must contain ZERO :has(");
    assert.equal(/<select\b/i.test(MAIN_SRC), false, "src/main.js must contain ZERO native <select>");
    assert.equal(/<select\b/i.test(PDF_VIEW_SRC), false, "src/ui/pdf-reader-view.js must contain ZERO native <select>");
    assert.equal(/\.(?:innerHTML|outerHTML|insertAdjacentHTML)\b/.test(MAIN_SRC), false);
    assert.equal(/\.(?:innerHTML|outerHTML|insertAdjacentHTML)\b/.test(PDF_VIEW_SRC), false);
  });

  it("(e) derives Peer-Reviewed, Preprint, Retracted, and FWCI card signals and wires Avionics 3-Mode glowing tabs", () => {
    const sentinel = require("../src/core/sentinel-core.js");
    assert.equal(typeof sentinel.deriveWorkPeerReviewSignals, "function");

    const prJournal = sentinel.deriveWorkPeerReviewSignals({
      venue: "International Journal of Human-Computer Interaction",
      doi: "10.1080/10447318.2023.2151234",
      sourceType: "journal",
      rawWorkType: "article",
      locVersion: "publishedVersion",
      isPublished: true,
      fwci: 4.218,
      title: "Six human-centered grand challenges",
    });
    assert.equal(prJournal.isPeerReviewed, true);
    assert.equal(prJournal.isPreprintOrRepo, false);
    assert.equal(prJournal.isRetracted, false);
    assert.equal(prJournal.peerReviewStatus, "peer-reviewed");
    assert.equal(prJournal.fwci, 4.22);

    const preprintSig = sentinel.deriveWorkPeerReviewSignals({
      venue: "arXiv (Cornell University)",
      doi: "10.48550/arxiv.2403.09999",
      sourceType: "repository",
      rawWorkType: "preprint",
      title: "Large-scale schema transfer",
    });
    assert.equal(preprintSig.isPeerReviewed, false);
    assert.equal(preprintSig.isPreprintOrRepo, true);
    assert.equal(preprintSig.peerReviewStatus, "preprint");

    const retractedSig = sentinel.deriveWorkPeerReviewSignals({
      venue: "Journal of Clinical Studies",
      doi: "10.1000/retracted.2023",
      sourceType: "journal",
      rawWorkType: "article",
      isRetracted: true,
      title: "Retracted clinical observation",
    });
    assert.equal(retractedSig.isRetracted, true);
    assert.equal(retractedSig.isPeerReviewed, false);
    assert.equal(retractedSig.peerReviewStatus, "retracted");

    const normRows = sentinel.normalizeFrontierResults([
      {
        id: "https://openalex.org/W9001",
        display_name: "Mentalizing during social interaction",
        publication_year: 2022,
        publication_date: "2022-02-17",
        type: "article",
        fwci: 2.65,
        is_retracted: false,
        doi: "https://doi.org/10.3389/fpsyg.2022.791835",
        primary_location: {
          is_published: true,
          version: "publishedVersion",
          source: { display_name: "Frontiers in Psychology", type: "journal" },
        },
        open_access: { is_oa: true, oa_url: "https://example.org/paper.pdf" },
      },
    ]);
    assert.equal(normRows.length, 1);
    assert.equal(normRows[0].isPeerReviewed, true);
    assert.equal(normRows[0].peerReviewStatus, "peer-reviewed");
    assert.equal(normRows[0].fwci, 2.65);

    assert.ok(MAIN_SRC.includes("tzs-card-tel-right") && MAIN_SRC.includes("tzs-card-pr-flag"));
    assert.ok(MAIN_SRC.includes("aa-avio-3mode-tabs") && MAIN_SRC.includes("tzs-dest-mode-led"));
    assert.ok(STYLES_CSS.includes(".tzs-card-pr-flag.is-peer-reviewed"));
    assert.ok(STYLES_CSS.includes(".tzs-dest-mode-btns.aa-avio-3mode-tabs"));
  });
});
