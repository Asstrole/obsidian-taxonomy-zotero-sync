"use strict";

const obsidian = require("obsidian");
const core = require("../core/zotero-sync-core.js");
const sentinel = require("../core/sentinel-core.js");
const bento = require("./bento-svg.js");
const guideUi = require("./pipeline-guide-ui.js");

const { ItemView, Menu, Notice, loadPdfJs, setIcon } = obsidian;

const PDF_VIEW_TYPE = "taxonomy-zotero-sync-pdf";
const PDF_ANNOTATIONS_VIEW_TYPE = "taxonomy-zotero-sync-pdf-annotations";
const MAX_RENDERED_PAGES = 14;
const ANN_PAGE_SIZE = 150;

function ensurePopoutPdfJsAssetsSynced(targetDoc) {
  if (!targetDoc || typeof window === "undefined" || !window.document || targetDoc === window.document) return;
  try {
    if (!targetDoc.__tzsPdfJsStylesSynced && targetDoc.head && window.document.head) {
      targetDoc.__tzsPdfJsStylesSynced = true;
      const styles = window.document.head.querySelectorAll("style");
      for (let i = 0; i < styles.length; i++) {
        const txt = styles[i].textContent || "";
        if (txt.indexOf(".textLayer") !== -1 || txt.indexOf(".annotationLayer") !== -1) {
          const clone = targetDoc.createElement("style");
          clone.setAttribute("data-tzs-pdfjs-sync", "1");
          clone.textContent = txt;
          targetDoc.head.appendChild(clone);
        }
      }
    }
    if (targetDoc.fonts && window.document.fonts && typeof targetDoc.fonts.add === "function") {
      window.document.fonts.forEach((ff) => {
        try {
          if (!targetDoc.fonts.has(ff)) targetDoc.fonts.add(ff);
        } catch (_fErr) {}
      });
    }
  } catch (_syncErr) {}
}

function getDoc(el) {
  if (el && el.ownerDocument) return el.ownerDocument;
  if (typeof activeDocument !== "undefined") return activeDocument;
  if (typeof document !== "undefined") return document;
  return null;
}

function setTip(el, text) {
  if (!el || !text) return;
  el.setAttribute("aria-label", String(text));
  el.setAttribute("data-tooltip-position", "bottom");
}

function applyIcon(el, iconName, fallbackText) {
  if (!el) return;
  if (typeof setIcon === "function") setIcon(el, iconName);
  else el.textContent = fallbackText;
}

function makeDot(parent, hex) {
  const norm = core.normalizeHex(hex, "#FFD400");
  const cls = core.isNearWhiteHex(norm) ? "tzs-dot is-white-dot" : "tzs-dot";
  const span = parent.createSpan({ cls, text: "●" });
  span.style.color = norm;
  return span;
}

async function copyText(text, doc) {
  const s = String(text || "");
  try {
    const w = (doc && doc.defaultView) || (typeof window !== "undefined" ? window : null);
    if (w && w.navigator && w.navigator.clipboard && typeof w.navigator.clipboard.writeText === "function") {
      await w.navigator.clipboard.writeText(s);
      return true;
    }
  } catch (_err) {}
  try {
    const d = doc || getDoc();
    if (!d) return false;
    const ta = d.createElement("textarea");
    ta.value = s;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    d.body.appendChild(ta);
    ta.select();
    const ok = typeof d.execCommand === "function" ? d.execCommand("copy") : false;
    ta.remove();
    return ok;
  } catch (_err) {
    return false;
  }
}

class ZoteroPdfReaderView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.state = {
      libraryScope: "users/0",
      attachmentKey: "",
      parentKey: "",
      vaultPath: "",
      filename: "",
      title: "",
      contentType: "",
      mediaKind: "",
      page: 1,
      annotationKey: "",
      targetPosition: null,
      zoom: 1.0,
      fitWidth: true,
      chaserSplitMode: false,
    };
    this._mediaBlobUrl = null;
    this._mediaDarkBg = true;
    this._mediaZoom = 0; // 0 = fit
    this._flashTargetPos = null;
    this._pdfDoc = null;
    this._pdfjs = null;
    this._loadedIdentity = "";
    this._numPages = 0;
    this._baseWidth = 612;
    this._baseHeight = 792;
    this._scale = 1.15;
    this._currentPage = 1;
    this._pageShells = [];
    this._renderedPages = new Map(); // pageNum -> { page, viewport, renderTask, textLayer, canvas, annotLayer, textLayerEl, cropLayerEl }
    this._renderOrder = []; // LRU array of rendered pageNums
    this._renderingPromises = new Map(); // pageNum -> Promise (prevents jumpToTarget race & zoom lock erasure)
    this._renderEpoch = 0;
    this._io = null;
    this._ro = null;
    this._annotations = [];
    this._annsByPageCache = new Map(); // pageIndex -> parsed annotation entries
    this._sidebarTab = "annotations"; // "thumbnails" | "annotations" | "outline"
    this._annSearchOpen = false;
    this._annSearchQuery = "";
    this._thumbIo = null;
    this._thumbCache = new Map();
    this._inlineNavBarEl = null;
    this._focusAnnSearchOnNextRender = false;
    this._slotFilter = "all";
    this._annDisplayLimit = ANN_PAGE_SIZE;
    this._selectedAnnKey = "";
    this._editingAnnKey = "";
    this._addingTagAnnKey = "";
    this._focusEditorOnNextRender = false;
    this._commentDrafts = new Map();
    this._flashAnnKey = "";
    this._outline = null;
    this._outlineLoaded = false;
    this._cropMode = false;
    this._activeTool = "pointer"; // "pointer" | "highlight" | "underline" | "note" | "image"
    this._toolColor = "";
    this._navHistory = [];
    this._readingMode = false;
    this._readingLoadedMaxPage = 0;
    this._ttsOpen = false;
    this._ttsPlaying = false;
    this._ttsPaused = false;
    this._ttsRate = 1.0;
    this._ttsPage = 1;
    this._popoverEl = null;
    this._chaseBarEl = null;
    this._chaserSplitFooterEl = null;
    this._chaserSplitHintEl = null;
    this._wasChaserSplit = false;
    this._annPopoverEl = null;
    this._popoverType = "highlight"; // "highlight" | "underline"
    this._pendingSelection = null;
    this._rightClickSelCache = null;
    this._dragStartedInScroll = false;
    this._cachedCitationLabelKey = "";
    this._cachedCitationLabel = "";
    this._findOpen = false;
    this._findQuery = "";
    this._findMatches = [];
    this._findIdx = -1;
    this._pagesTextCache = null;
    this._loadSeq = 0;
    this._scrollTimer = null;
    this._resizeTimer = null;
    this._flashTimer = null;
    this._zoomWheelTimer = null;
    this._pendingZoomScale = null;
    this._docClickHandler = null;
    this._docKeyHandler = null;
    this._docMouseUpHandler = null;
    this._boundDoc = null;
    this._pageInputEl = null;
    this._pageTotalEl = null;
    this._zoomBtnEl = null;
    this._aaZoomValEl = null;
    this._darkBtnEl = null;
    this._cropBtnEl = null;
    this._fitBtnEl = null;
    this._toolBtns = {};
    this._colorSwatchEl = null;
    this._navBackBtnEl = null;
    this._readingModeBtnEl = null;
    this._ttsBtnEl = null;
    this._ttsBarEl = null;
    this._ttsStatusEl = null;
    this._ttsPlayBtnEl = null;
    this._aaBtnEl = null;
    this._aaPopoverEl = null;
    this._readingStageEl = null;
    this._sidebarEl = null;
    this._sidebarBodyEl = null;
    this._sidebarToggleEl = null;
    this._dockLeftBtnEl = null;
    this._findBarEl = null;
    this._findInputEl = null;
    this._findCountEl = null;
    this._scrollEl = null;
    this._stageEl = null;
    this._rootEl = null;
    this._slimPathChipEl = null;
    this._slimHeaderDestroyPop = null;
    this._uvModeEnabled = false;
    this._uvToolbarClusterEl = null;
    this._uvTickRailEl = null;
    this._uvLensUnsub = null;
    this._uvDocMatches = [];
    this._uvPageChannelMap = new Map();
    this._uvActiveHitIdx = -1;
    this._uvScanSeq = 0;
    this._readingPagesCache = new Map();
    this._scannedPdfBannerEl = null;
    this._scannedPdfDismissedKey = "";
    this._ocrInFlight = false;
  }

  getViewType() {
    return PDF_VIEW_TYPE;
  }

  getIcon() {
    return "file-text";
  }

  getDisplayText() {
    return this.state.title || this.state.filename || "Zotero PDF Reader";
  }

  getState() {
    return Object.assign({}, this.state, { page: this._currentPage || this.state.page || 1 });
  }

  getScopeKey() {
    if (this.state.vaultPath) return "vault:" + this.state.vaultPath;
    return (this.state.libraryScope || "users/0") + ":" + String(this.state.attachmentKey || "").toUpperCase();
  }

  getIdentityKey(st) {
    const s = st || this.state;
    if (s.vaultPath) return "vault:" + s.vaultPath;
    return (s.libraryScope || "users/0") + ":" + String(s.attachmentKey || "").toUpperCase();
  }

  async setState(state, result) {
    const next = Object.assign({
      libraryScope: "users/0",
      attachmentKey: "",
      parentKey: "",
      vaultPath: "",
      filename: "",
      title: "",
      contentType: "",
      mediaKind: "",
      page: 1,
      annotationKey: "",
      targetPosition: null,
      zoom: 1.0,
      fitWidth: true,
      chaserSplitMode: false,
    }, state || {});
    const prevId = this._loadedIdentity;
    this.state = next;
    if (next.chaserSplitMode) this._wasChaserSplit = true;
    this._cachedCitationLabelKey = "";
    this._cachedCitationLabel = "";
    this.ensureGlobalHandlers();
    if (this.titleEl) this.titleEl.textContent = this.getDisplayText();
    if (this.leaf && typeof this.leaf.updateHeader === "function") {
      try { this.leaf.updateHeader(); } catch (_err) {}
    }
    this.syncSlimHeaderMeta();
    this.syncChaserSplitFooter();
    const nextId = this.getIdentityKey(next);
    if (prevId && prevId === nextId && this._pdfDoc) {
      await this.jumpToTarget(next.page || 1, next.annotationKey || "", next.targetPosition || null);
      await super.setState(this.getState(), result);
      return;
    }
    if (this.contentEl && this.contentEl.isConnected) {
      await this.loadAndRenderDocument();
    }
    await super.setState(this.getState(), result);
  }

  async onOpen() {
    this.contentEl.empty();
    this.contentEl.addClass("tzs-pdf-view-host");
    this.contentEl.tabIndex = -1;
    this.buildShell();
    this.bindGlobalHandlers();
    this.contentEl.addEventListener("mousedown", () => this.ensureGlobalHandlers(), true);
    this.contentEl.addEventListener("focusin", () => this.ensureGlobalHandlers(), true);
    if (this.app && this.app.workspace && typeof this.app.workspace.on === "function") {
      this.registerEvent(this.app.workspace.on("window-open", () => this.ensureGlobalHandlers()));
      this.registerEvent(this.app.workspace.on("active-leaf-change", () => this.ensureGlobalHandlers()));
    }
    if (this.state.attachmentKey || this.state.vaultPath) {
      await this.loadAndRenderDocument();
    }
  }

  cleanupActiveDrags() {
    if (!this._activeDragCleanups) return;
    for (const fn of [...this._activeDragCleanups]) {
      try { fn(); } catch (_err) {}
    }
    this._activeDragCleanups.clear();
  }

  async onClose() {
    this._loadSeq++;
    this._uvScanSeq++;
    if (this._uvLensUnsub && typeof this._uvLensUnsub === "function") {
      try { this._uvLensUnsub(); } catch (_err) {}
    }
    this._uvLensUnsub = null;
    if (this._uvToolbarClusterEl && typeof this._uvToolbarClusterEl.closeUvPopover === "function") {
      try { this._uvToolbarClusterEl.closeUvPopover(); } catch (_err) {}
    }
    this._uvToolbarClusterEl = null;
    this._uvTickRailEl = null;
    this._uvDocMatches = [];
    this._uvPageChannelMap.clear();
    this._readingPagesCache.clear();
    if (this._slimHeaderDestroyPop && typeof this._slimHeaderDestroyPop === "function") {
      try { this._slimHeaderDestroyPop(); } catch (_err) {}
    }
    this._slimHeaderDestroyPop = null;
    this._slimPathChipEl = null;
    this.cleanupActiveDrags();
    clearTimeout(this._scrollTimer);
    clearTimeout(this._resizeTimer);
    clearTimeout(this._flashTimer);
    clearTimeout(this._zoomWheelTimer);
    this._pendingZoomScale = null;
    this.stopTts();
    this.dismissAaPopover();
    this.dismissPopover();
    this.dismissAnnPopover();
    this.unbindGlobalHandlers();
    this.disconnectObservers();
    this.destroyRenderedPages();
    this._thumbCache.clear();
    if (this._mediaBlobUrl) {
      try { URL.revokeObjectURL(this._mediaBlobUrl); } catch (_err) {}
      this._mediaBlobUrl = null;
    }
    this._pdfDoc = null;
    this._pagesTextCache = null;
    const notifyChaserSplitClosed = Boolean(this._wasChaserSplit || (this.state && this.state.chaserSplitMode) || (this.leaf && this.leaf._tzsChaserSplit));
    this._wasChaserSplit = false;
    if (this.leaf) this.leaf._tzsChaserSplit = false;
    if (this.plugin && this.plugin.lastActivePdfLeaf === this.leaf) {
      this.plugin.lastActivePdfLeaf = null;
    }
    if (this.plugin && typeof this.plugin.refreshPdfAnnotationsSidebarViews === "function") {
      setTimeout(() => this.plugin.refreshPdfAnnotationsSidebarViews(), 0);
    }
    if (notifyChaserSplitClosed && this.plugin && typeof this.plugin.refreshSyncViews === "function") {
      setTimeout(() => {
        if (this.plugin && !this.plugin._unloaded) this.plugin.refreshSyncViews();
      }, 0);
    }
    this.contentEl.empty();
  }

  disconnectObservers() {
    if (this._io) {
      try { this._io.disconnect(); } catch (_err) {}
      this._io = null;
    }
    if (this._ro) {
      try { this._ro.disconnect(); } catch (_err) {}
      this._ro = null;
    }
    if (this._thumbIo) {
      try { this._thumbIo.disconnect(); } catch (_err) {}
      this._thumbIo = null;
    }
  }

  destroyRenderedPages() {
    this.cleanupActiveDrags();
    this._renderedPages.forEach((entry) => {
      if (entry.renderTask && typeof entry.renderTask.cancel === "function") {
        try { entry.renderTask.cancel(); } catch (_err) {}
      }
      if (entry.textLayer && typeof entry.textLayer.cancel === "function") {
        try { entry.textLayer.cancel(); } catch (_err) {}
      }
      if (entry.page && typeof entry.page.cleanup === "function") {
        try { entry.page.cleanup(); } catch (_err) {}
      }
    });
    this._renderedPages.clear();
    this._renderOrder = [];
    this._renderingPromises.clear();
  }

  ensureGlobalHandlers() {
    const doc = getDoc(this.contentEl);
    if (!doc) return;
    if (this._boundDoc && this._boundDoc !== doc) {
      this.dismissPopover();
      this.dismissAnnPopover();
      this.dismissAaPopover();
      this.unbindGlobalHandlers();
      this.bindGlobalHandlers();
    } else if (!this._boundDoc) {
      this.bindGlobalHandlers();
    }
  }

  getActiveToolSlot() {
    const palette = this.plugin.getActivePalette();
    if (!palette.length) return { hex: "#FFD400", name: "Yellow" };
    const wantHex = this._toolColor ? core.normalizeHex(this._toolColor, "") : "";
    if (wantHex) {
      const exact = palette.find((s) => core.normalizeHex(s.hex, "") === wantHex);
      if (exact) return exact;
    }
    return palette[0];
  }

  getActiveToolColor() {
    const sl = this.getActiveToolSlot();
    return (sl && sl.hex) || "#FFD400";
  }

  getPageHeightPdf(pageNum) {
    const entry = this._renderedPages.get(Number(pageNum) || 1);
    if (entry && entry.viewport && Array.isArray(entry.viewport.viewBox) && entry.viewport.viewBox.length >= 4) {
      const h = Math.abs(Number(entry.viewport.viewBox[3]) - Number(entry.viewport.viewBox[1]));
      if (Number.isFinite(h) && h > 50) return h;
    }
    return this._baseHeight || 792;
  }

  getSourceCitationLabel() {
    const keyUp = String(this.state.parentKey || "").toUpperCase();
    if (keyUp && this._cachedCitationLabelKey === keyUp && this._cachedCitationLabel) {
      return this._cachedCitationLabel;
    }
    if (keyUp && this.plugin && typeof this.plugin.getSyncMatrixRows === "function") {
      try {
        const rows = this.plugin.getSyncMatrixRows();
        const row = rows.find((r) => String(r.key || "").toUpperCase() === keyUp);
        if (row) {
          const ay = row.authorYear || row.citekey || "";
          if (ay && String(ay).trim()) {
            this._cachedCitationLabelKey = keyUp;
            this._cachedCitationLabel = String(ay).trim();
            return this._cachedCitationLabel;
          }
        }
      } catch (_err) {}
    }
    return this.state.title || this.state.filename || "Source";
  }

  buildQuoteHit(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const pageLbl = String(o.pageLabel || o.pageNum || this._currentPage || 1);
    const annKey = o.annKey ? String(o.annKey).toUpperCase() : "";
    const firstRect = Array.isArray(o.rects) && o.rects.length && Array.isArray(o.rects[0]) ? o.rects[0] : (Array.isArray(o.rect) ? o.rect : null);
    let uri = "";
    if (this.state.attachmentKey) {
      const uriOpts = { page: pageLbl };
      if (annKey) uriOpts.annotation = annKey;
      else if (firstRect) uriOpts.rect = firstRect;
      uri = core.buildZoteroUri(
        "open-pdf",
        this.state.libraryScope || "users/0",
        this.state.attachmentKey,
        uriOpts
      );
    } else if (this.state.vaultPath && typeof core.buildObsidianPdfUri === "function") {
      uri = core.buildObsidianPdfUri({
        vaultPath: this.state.vaultPath,
        page: pageLbl,
        annotation: annKey || undefined,
        rect: !annKey && firstRect ? firstRect : undefined,
      });
    }
    return {
      authorYear: this.getSourceCitationLabel(),
      pageLabel: pageLbl,
      color: o.color || this.getActiveToolColor(),
      text: o.text || "",
      comment: o.comment || "",
      includeComment: Boolean(o.includeComment),
      zoteroUri: uri,
      parentKey: this.state.parentKey || "",
    };
  }

  attachQuoteDragHandlers(el, getHitFn, dragHostEl) {
    if (!el || typeof getHitFn !== "function") return;
    el.draggable = true;
    el.addEventListener("mousedown", (ev) => {
      ev.stopPropagation();
    });
    el.addEventListener("click", (ev) => {
      ev.stopPropagation();
    });
    el.addEventListener("dragstart", (ev) => {
      ev.stopPropagation();
      const hit = getHitFn();
      if (!hit) {
        ev.preventDefault();
        return;
      }
      const md = core.formatAnnotationQuoteMarkdown(hit);
      if (ev.dataTransfer) {
        try {
          ev.dataTransfer.effectAllowed = "copy";
          ev.dataTransfer.setData("text/plain", md);
          ev.dataTransfer.setData("text/markdown", md);
        } catch (_err) {}
      }
      const host = dragHostEl || el;
      host.addClass("is-dragging");
    });
    el.addEventListener("dragend", () => {
      const host = dragHostEl || el;
      host.removeClass("is-dragging");
    });
  }

  bindGlobalHandlers() {
    const doc = getDoc(this.contentEl);
    if (!doc) return;
    this._boundDoc = doc;
    this._docClickHandler = (ev) => {
      if (ev.button === 0) {
        this._dragStartedInScroll = Boolean(this._scrollEl && this._scrollEl.contains(ev.target));
      }
      // Preserve active text selection across Chromium right-click mousedown (which may collapse Selection before contextmenu fires)
      if (ev.button === 2 && this._scrollEl && this._scrollEl.contains(ev.target)) {
        const curSel = this.captureCurrentSelection() || this._pendingSelection;
        if (curSel) {
          this._rightClickSelCache = { sel: curSel, ts: Date.now() };
        }
        return;
      }
      if (this._popoverEl && !this._popoverEl.contains(ev.target) && (!this._chaseBarEl || !this._chaseBarEl.contains(ev.target))) {
        const sel = doc.getSelection ? doc.getSelection() : null;
        if (!sel || sel.isCollapsed) this.dismissPopover();
      }
      if (this._annPopoverEl && !this._annPopoverEl.contains(ev.target)) {
        this.dismissAnnPopover();
      }
      if (this._aaPopoverEl && !this._aaPopoverEl.contains(ev.target) && (!this._aaBtnEl || !this._aaBtnEl.contains(ev.target))) {
        this.dismissAaPopover();
      }
    };
    this._docKeyHandler = (ev) => {
      const isActiveView = this.app && this.app.workspace && this.app.workspace.getActiveViewOfType(ZoteroPdfReaderView) === this;
      const inView = Boolean(this.contentEl.contains(doc.activeElement) || isActiveView);
      if (ev.key === "Escape") {
        if (
          doc.querySelector(
            ".modal-container, .aa-cart-drawer-backdrop, .aa-cart-lightbox-backdrop, .ao-doc-lightbox-backdrop, .ao-floating-popover, body > .menu"
          )
        ) {
          return;
        }
        if (this._aaPopoverEl) {
          ev.preventDefault();
          ev.stopPropagation();
          this.dismissAaPopover();
          return;
        }
        if (this._popoverEl) {
          ev.preventDefault();
          ev.stopPropagation();
          this.dismissPopover();
          return;
        }
        if (this._annPopoverEl) {
          ev.preventDefault();
          ev.stopPropagation();
          this.dismissAnnPopover();
          return;
        }
        if (this._activeTool !== "pointer" || this._cropMode) {
          this.setActiveTool("pointer");
          return;
        }
        if (this._findOpen && inView) {
          this.toggleFindBar(false);
        }
      } else if (ev.altKey && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey) {
        const ae = doc.activeElement;
        const tag = ae && ae.tagName ? ae.tagName.toUpperCase() : "";
        if (tag === "INPUT" || tag === "TEXTAREA" || (ae && ae.isContentEditable)) return;
        const digit = parseInt(ev.key, 10);
        if (digit >= 1 && digit <= 9) {
          const palette = this.plugin.getActivePalette();
          const slot = palette[digit - 1];
          // Check live selection inside THIS PDF scroll container FIRST so Alt+1..9 works even if a split note held active leaf focus
          const liveSel = this.captureCurrentSelection();
          if (liveSel && slot) {
            ev.preventDefault();
            ev.stopPropagation();
            if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
            this._toolColor = slot.hex;
            if (this._colorSwatchEl) this._colorSwatchEl.style.backgroundColor = slot.hex;
            this._pendingSelection = {
              pageNum: liveSel.pageNum,
              pageIndex: liveSel.pageIndex,
              rects: liveSel.rects,
              text: liveSel.text,
            };
            if (this._activeTool === "underline") this._popoverType = "underline";
            else if (this._activeTool === "highlight") this._popoverType = "highlight";
            this.commitSelectionHighlight(slot.hex, false).catch(() => {});
            return;
          }
          if (!inView) return;
          if (ev.key === "1") { ev.preventDefault(); this.setActiveTool(this._activeTool === "highlight" ? "pointer" : "highlight"); }
          else if (ev.key === "2") { ev.preventDefault(); this.setActiveTool(this._activeTool === "underline" ? "pointer" : "underline"); }
          else if (ev.key === "3") { ev.preventDefault(); this.setActiveTool(this._activeTool === "note" ? "pointer" : "note"); }
          else if (ev.key === "4") { ev.preventDefault(); this.setActiveTool(this._activeTool === "image" ? "pointer" : "image"); }
          else if (slot) {
            ev.preventDefault();
            this._toolColor = slot.hex;
            if (this._colorSwatchEl) this._colorSwatchEl.style.backgroundColor = slot.hex;
            new Notice("Active highlight color: " + slot.name);
          }
        }
      } else if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && ev.key.toLowerCase() === "c") {
        const ae = doc.activeElement;
        const tag = ae && ae.tagName ? ae.tagName.toUpperCase() : "";
        if (tag === "INPUT" || tag === "TEXTAREA" || (ae && ae.isContentEditable)) return;
        if (!inView || !this._selectedAnnKey) return;
        const sel = doc.getSelection ? doc.getSelection() : null;
        if (sel && !sel.isCollapsed) return;
        const raw = this._annotations.find((it) => String(((it && it.data) || it || {}).key || "").toUpperCase() === this._selectedAnnKey);
        if (!raw) return;
        const d = (raw && raw.data) || raw || {};
        const txt = core.cleanAnnotationText(d.annotationText || d.annotationComment || "");
        if (txt) {
          ev.preventDefault();
          copyText(txt, doc).then(() => new Notice("Copied selected annotation quote.")).catch(() => {});
        }
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "f") {
        if (inView) {
          ev.preventDefault();
          ev.stopPropagation();
          this.toggleFindBar(true);
        }
      } else if ((ev.ctrlKey || ev.metaKey) && this._pdfDoc) {
        const ae = doc.activeElement;
        const tag = ae && ae.tagName ? ae.tagName.toUpperCase() : "";
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        if (!inView) return;
        if (ev.key === "=" || ev.key === "+") {
          ev.preventDefault();
          ev.stopPropagation();
          this.setZoom(Math.min(2.8, Number((this._scale * 1.15).toFixed(2))), false);
        } else if (ev.key === "-") {
          ev.preventDefault();
          ev.stopPropagation();
          this.setZoom(Math.max(0.5, Number((this._scale / 1.15).toFixed(2))), false);
        } else if (ev.key === "0") {
          ev.preventDefault();
          ev.stopPropagation();
          this.setZoom(1.0, false);
        }
      }
    };
    this._docMouseUpHandler = (ev) => {
      const startedInScroll = this._dragStartedInScroll;
      this._dragStartedInScroll = false;
      if (ev.button !== 0) return;
      if (this._cropMode) return;
      if (this._popoverEl && this._popoverEl.contains(ev.target)) return;
      if (this._chaseBarEl && this._chaseBarEl.contains(ev.target)) return;
      if (this._annPopoverEl && this._annPopoverEl.contains(ev.target)) return;
      const inScroll = Boolean(this._scrollEl && this._scrollEl.contains(ev.target));
      if (!inScroll && !startedInScroll) return;
      const clickDetail = Number(ev.detail) || 1;
      const clientX = ev.clientX;
      const clientY = ev.clientY;
      setTimeout(() => {
        if (!this._scrollEl || !this._scrollEl.isConnected) return;
        const sel = doc.getSelection ? doc.getSelection() : null;
        if (sel && !sel.isCollapsed) {
          this.dismissAnnPopover();
          this.handleSelectionPopover();
          return;
        }
        if (inScroll && clickDetail < 2 && this._activeTool !== "highlight" && this._activeTool !== "underline") {
          this.handleOverlayHitClick({ clientX, clientY });
        }
      }, 15);
    };
    doc.addEventListener("mousedown", this._docClickHandler, true);
    doc.addEventListener("keydown", this._docKeyHandler, true);
    doc.addEventListener("mouseup", this._docMouseUpHandler);
  }

  unbindGlobalHandlers() {
    if (!this._boundDoc) return;
    if (typeof this._boundDoc.removeEventListener === "function") {
      try {
        if (this._docClickHandler) this._boundDoc.removeEventListener("mousedown", this._docClickHandler, true);
        if (this._docKeyHandler) this._boundDoc.removeEventListener("keydown", this._docKeyHandler, true);
        if (this._docMouseUpHandler) this._boundDoc.removeEventListener("mouseup", this._docMouseUpHandler);
      } catch (_err) {}
    }
    this._boundDoc = null;
    this._docClickHandler = null;
    this._docKeyHandler = null;
    this._docMouseUpHandler = null;
  }

  buildSlimReaderPathSpec() {
    const s = this.state || {};
    if (s.vaultPath) {
      return {
        path: s.vaultPath,
        label: s.vaultPath,
        icon: "file-text",
      };
    }
    const allRows = this.plugin && typeof this.plugin.getSyncMatrixRows === "function"
      ? this.plugin.getSyncMatrixRows()
      : [];
    const scope = s.libraryScope || "users/0";
    const parentUp = String(s.parentKey || "").toUpperCase();
    const parentRow = parentUp
      ? allRows.find((r) => r && r.libraryScope === scope && String(r.key || "").toUpperCase() === parentUp)
      : null;
    const prefix = parentRow
      ? (parentRow.citekey ? "@" + parentRow.citekey : (parentRow.creators ? parentRow.creators + (parentRow.year ? " (" + parentRow.year + ")" : "") : ""))
      : "";
    const fileLabel = s.filename || s.title || (s.attachmentKey ? "Zotero PDF (" + s.attachmentKey + ")" : "Zotero PDF Reader");
    const fullLabel = prefix && fileLabel.indexOf(prefix) === -1 ? (prefix + " · " + fileLabel) : fileLabel;
    const openUri = s.attachmentKey
      ? core.buildZoteroUri("open-pdf", scope, s.attachmentKey, { page: this._currentPage || s.page || 1 })
      : "";
    return {
      path: fullLabel,
      label: fullLabel,
      icon: "file-text",
      copyText: openUri || fullLabel,
      tip: fullLabel + " · Click to select item in Zotero Desk · Right-click or Alt+click to copy Zotero URI",
      onClick: () => {
        if (!this.plugin) return;
        if (parentRow && this.plugin.browserState) {
          this.plugin.browserState.selectedItemId = parentRow.id;
          this.plugin.browserState.selectedSubItemKey = null;
        }
        if (typeof this.plugin.openCommandCenter === "function") {
          this.plugin.openCommandCenter("sync", undefined, this._slimPathChipEl || this._rootEl);
        }
        if (typeof this.plugin.refreshWorkspaceViews === "function") {
          this.plugin.refreshWorkspaceViews();
        }
      },
    };
  }

  syncSlimHeaderMeta() {
    if (this._slimPathChipEl && typeof this._slimPathChipEl.__aaUpdatePathChip === "function") {
      this._slimPathChipEl.__aaUpdatePathChip(this.buildSlimReaderPathSpec());
    }
  }

  buildShell() {
    if (this._slimHeaderDestroyPop && typeof this._slimHeaderDestroyPop === "function") {
      try { this._slimHeaderDestroyPop(); } catch (_err) {}
      this._slimHeaderDestroyPop = null;
    }
    this.contentEl.empty();
    const doc = getDoc(this.contentEl);
    const root = this.contentEl.createDiv({ cls: "tzs-pdf-root" });
    this._rootEl = root;
    const effTheme = this.plugin.getEffectiveTheme(doc);
    if (this.plugin.settings.themeMode === "oled-dark") root.dataset.tzsTheme = "oled";
    else if (this.plugin.settings.themeMode === "light") root.dataset.tzsTheme = "light";
    else if (effTheme === "light") root.dataset.tzsTheme = "light";
    this.applyReaderThemeClass();

    const palette = this.plugin.getActivePalette();
    if (!this._toolColor) {
      this._toolColor = (palette[0] && palette[0].hex) || "#FFD400";
    }

    // Slim 1-Line Unified Reader Chrome Bar ([<-][->] [Apps ▾] [Stage-Colored PDF/Paper Chip] ··· [BETA] [🛒] [🩺] [?] [Orb] [⋮])
    if (guideUi && typeof guideUi.renderUnifiedHeader === "function") {
      const slimUhead = guideUi.renderUnifiedHeader(root, this.app, {
        variant: "slim",
        extraClass: "tzs-pdf-slim-uhead",
        tone: "zotero",
        stageId: "l0",
        selfTarget: "zotero-pdf-reader",
        theme: effTheme === "light" ? "light" : "dark",
        navView: this,
        pathChip: this.buildSlimReaderPathSpec(),
        onOpenCompanion: (target, sb) => {
          if (target === "zotero-desk" && this.plugin && typeof this.plugin.openCommandCenter === "function") {
            this.plugin.openCommandCenter("sync", undefined, sb);
            return;
          }
          if (this.plugin && typeof this.plugin.openSuiteCompanion === "function") {
            const sel = typeof this.plugin.getActiveInspectorItem === "function" ? this.plugin.getActiveInspectorItem() : null;
            this.plugin.openSuiteCompanion(target, sel, sb);
          }
        },
      });
      this._slimPathChipEl = (slimUhead && slimUhead.pathChipEl) || null;
      this._slimHeaderDestroyPop = (slimUhead && slimUhead.destroyPop) || null;
      const slimRight = slimUhead && slimUhead.rightEl;
      if (slimRight) {
        if (typeof guideUi.appendBetaBadge === "function") {
          guideUi.appendBetaBadge(slimRight, this.app, {
            sourcePluginId: "taxonomy-zotero-sync",
            sourcePluginName: "Zotero PDF Reader",
          });
        }
        if (typeof guideUi.appendSuiteDoctorButton === "function") {
          guideUi.appendSuiteDoctorButton(slimRight, this.app, {
            compact: true,
            sourcePluginId: "taxonomy-zotero-sync",
            sourcePluginName: "Zotero PDF Reader",
            getContext: () => ({
              activeTab: "pdf-reader",
              page: this._currentPage || 1,
              numPages: this._numPages || 0,
            }),
          });
        }
        const pdfGuideBtn = slimRight.createEl("button", { type: "button", cls: "aa-guide-icon-btn is-compact" });
        pdfGuideBtn.setAttribute("aria-label", "Open Zotero Desk & PDF Reader Visual Guide");
        if (typeof guideUi.mountGuideQuestionIcon === "function") {
          guideUi.mountGuideQuestionIcon(pdfGuideBtn, 13);
        } else {
          pdfGuideBtn.textContent = "?";
        }
        setTip(pdfGuideBtn, "Open Zotero Desk & PDF Reader Visual Guide");
        pdfGuideBtn.addEventListener("click", () => {
          if (this.plugin && typeof this.plugin.openQuickGuideModal === "function") {
            this.plugin.openQuickGuideModal(pdfGuideBtn, "overview");
          } else if (typeof guideUi.openStudioGuideModal === "function") {
            guideUi.openStudioGuideModal(this.app, "zotero-desk", { sourceEl: pdfGuideBtn });
          }
        });
        const pdfOrb = slimRight.createEl("button", { type: "button", cls: "tzs-aa-mark is-icon-only" });
        setTip(pdfOrb, "Aporia Atelier · Pipeline Guide (L0 PDF Reader)");
        bento.mountSvg(pdfOrb, bento.renderAporiaAtelierEmblemSVG(effTheme, 16));
        pdfOrb.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (typeof guideUi.openPipelineGuideModal === "function") {
            guideUi.openPipelineGuideModal(this.app, { stageId: "l0", sourceEl: pdfOrb });
          }
        });
        const pdfMoreBtn = slimRight.createEl("button", {
          type: "button",
          cls: "aa-ws-nav-btn",
          attr: { "aria-label": "More options (PDF & pane actions)" },
        });
        applyIcon(pdfMoreBtn, "more-vertical", "⋮");
        setTip(pdfMoreBtn, "More options (PDF & pane actions)");
        pdfMoreBtn.addEventListener("click", (ev) => {
          const extraPdfItems = [];
          if (this.state.vaultPath && typeof guideUi.revealVaultPathInExplorer === "function") {
            extraPdfItems.push({
              title: "Reveal Vault PDF in File Explorer",
              icon: "folder-search",
              onClick: () => {
                void guideUi.revealVaultPathInExplorer(this.app, this.state.vaultPath, pdfMoreBtn);
              },
            });
          }
          if (this.state.parentKey) {
            extraPdfItems.push(
              {
                title: "Open or Create Split Literature Note",
                icon: "columns-2",
                onClick: () => {
                  void this.plugin.openOrCreateNoteForItem(this.state.libraryScope, this.state.parentKey, "split-right");
                },
              },
              {
                title: "Sync Annotations into Literature Note",
                icon: "refresh-cw",
                onClick: () => {
                  void this.plugin.syncItem(this.state.libraryScope, this.state.parentKey);
                },
              }
            );
          }
          if (this.state.attachmentKey) {
            extraPdfItems.push({
              title: "Open Current Page in Zotero Reader",
              icon: "external-link",
              onClick: () => {
                const uri = core.buildZoteroUri("open-pdf", this.state.libraryScope || "users/0", this.state.attachmentKey, { page: this._currentPage || 1 });
                this.plugin.openZoteroTarget(uri);
              },
            });
          }
          if (typeof guideUi.openWorkspaceMoreMenu === "function") {
            guideUi.openWorkspaceMoreMenu(this.app, this, ev, {
              Menu: typeof Menu === "function" ? Menu : undefined,
              anchorEl: pdfMoreBtn,
              sourcePluginId: "taxonomy-zotero-sync",
              sourcePluginName: "Zotero PDF Reader",
              items: extraPdfItems,
            });
          }
        });
      }
    }

    // Zotero 10-Grade Single-Row Toolbar
    const tb = root.createDiv({ cls: "tzs-pdf-toolbar" });

    // Start group: Sidebar toggle, Zoom, Reading Mode, Read Aloud, Nav Back, Page nav
    const leftGrp = tb.createDiv({ cls: "tzs-pdf-tb-grp tzs-pdf-tb-start" });
    this._sidebarToggleEl = leftGrp.createEl("button", { type: "button", cls: "tzs-pdf-tb-icon" });
    applyIcon(this._sidebarToggleEl, "panel-left", "S");
    setTip(this._sidebarToggleEl, "Toggle Annotations & Outline sidebar");
    if (this.plugin.settings.pdfReaderSidebarOpen !== false) this._sidebarToggleEl.addClass("is-active-toggle");
    this._sidebarToggleEl.addEventListener("click", async () => {
      if (this.plugin.isPdfAnnotationsDockedInSidebar()) {
        this.plugin.selectPdfAnnotationsSidebarTab();
      } else {
        this.plugin.settings.pdfReaderSidebarOpen = this.plugin.settings.pdfReaderSidebarOpen === false;
        await this.plugin.saveSettings();
        this.syncSidebarVisibility();
      }
    });

    leftGrp.createSpan({ cls: "tzs-pdf-tb-sep" });

    const zmOut = leftGrp.createEl("button", { type: "button", cls: "tzs-pdf-tb-icon" });
    applyIcon(zmOut, "zoom-out", "−");
    setTip(zmOut, "Zoom out (Ctrl+−)");
    zmOut.addEventListener("click", () => this.setZoom(Math.max(0.5, Number((this._scale / 1.15).toFixed(2))), false));

    const zmIn = leftGrp.createEl("button", { type: "button", cls: "tzs-pdf-tb-icon" });
    applyIcon(zmIn, "zoom-in", "+");
    setTip(zmIn, "Zoom in (Ctrl++)");
    zmIn.addEventListener("click", () => this.setZoom(Math.min(2.8, Number((this._scale * 1.15).toFixed(2))), false));

    this._fitBtnEl = leftGrp.createEl("button", { type: "button", cls: "tzs-pdf-tb-icon" });
    applyIcon(this._fitBtnEl, "move-horizontal", "↔");
    setTip(this._fitBtnEl, "Fit page width to pane");
    if (this.state.fitWidth !== false && !this.state.fitPage) this._fitBtnEl.addClass("is-active-toggle");
    this._fitBtnEl.addEventListener("click", () => {
      this.state.fitPage = false;
      this.state.fitWidth = !this.state.fitWidth;
      this.syncZoomButtons();
      this.applyScaleAndRebuild();
    });

    this._fitPageBtnEl = leftGrp.createEl("button", { type: "button", cls: "tzs-pdf-tb-icon" });
    applyIcon(this._fitPageBtnEl, "maximize", "⤢");
    setTip(this._fitPageBtnEl, "Fit full page to pane");
    if (this.state.fitPage) this._fitPageBtnEl.addClass("is-active-toggle");
    this._fitPageBtnEl.addEventListener("click", () => {
      this.state.fitPage = !this.state.fitPage;
      if (this.state.fitPage) this.state.fitWidth = false;
      if (this._fitPageBtnEl) this._fitPageBtnEl.toggleClass("is-active-toggle", Boolean(this.state.fitPage));
      this.syncZoomButtons();
      this.applyScaleAndRebuild();
    });

    this._rotateBtnEl = leftGrp.createEl("button", { type: "button", cls: "tzs-pdf-tb-icon" });
    applyIcon(this._rotateBtnEl, "rotate-cw", "↻");
    setTip(this._rotateBtnEl, "Rotate PDF pages 90° clockwise");
    this._rotateBtnEl.addEventListener("click", () => {
      this.state.rotation = ((Number(this.state.rotation) || 0) + 90) % 360;
      this._renderEpoch = (this._renderEpoch || 0) + 1;
      this._thumbCache.clear();
      this.disconnectObservers();
      this.destroyRenderedPages();
      this._scale = this.computeTargetScale();
      this.buildPageShells();
      this.setupObservers();
      this.renderPage(this._currentPage || 1);
      if (this._sidebarMode === "thumbnails") this.renderSidebar();
    });

    this._readingModeBtnEl = leftGrp.createEl("button", { type: "button", cls: "tzs-pdf-tb-icon" });
    applyIcon(this._readingModeBtnEl, "book-open-text", "R");
    setTip(this._readingModeBtnEl, "Reading Mode (reflowed PDF text)");
    this._readingModeBtnEl.addEventListener("click", () => this.toggleReadingMode(!this._readingMode));

    this._ttsBtnEl = leftGrp.createEl("button", { type: "button", cls: "tzs-pdf-tb-icon" });
    applyIcon(this._ttsBtnEl, "headphones", "♪");
    setTip(this._ttsBtnEl, "Read Aloud (text-to-speech)");
    this._ttsBtnEl.addEventListener("click", () => this.toggleTtsBar(!this._ttsOpen));

    leftGrp.createSpan({ cls: "tzs-pdf-tb-sep" });

    this._navBackBtnEl = leftGrp.createEl("button", { type: "button", cls: "tzs-pdf-tb-icon" });
    applyIcon(this._navBackBtnEl, "undo-2", "↶");
    this._navBackBtnEl.disabled = true;
    setTip(this._navBackBtnEl, "Navigate Back");
    this._navBackBtnEl.addEventListener("click", () => this.navigateBack());

    const prevBtn = leftGrp.createEl("button", { type: "button", cls: "tzs-pdf-tb-icon" });
    applyIcon(prevBtn, "chevron-up", "▲");
    setTip(prevBtn, "Previous page");
    prevBtn.addEventListener("click", () => this.scrollToPage(Math.max(1, this._currentPage - 1), false, { recordHistory: false }));

    const nextBtn = leftGrp.createEl("button", { type: "button", cls: "tzs-pdf-tb-icon" });
    applyIcon(nextBtn, "chevron-down", "▼");
    setTip(nextBtn, "Next page");
    nextBtn.addEventListener("click", () => this.scrollToPage(Math.min(this._numPages || 1, this._currentPage + 1), false, { recordHistory: false }));

    this._pageInputEl = leftGrp.createEl("input", { type: "number", cls: "tzs-page-input tzs-pdf-page-input" });
    this._pageInputEl.min = "1";
    this._pageInputEl.value = String(this.state.page || 1);
    setTip(this._pageInputEl, "Jump to page");
    this._pageInputEl.addEventListener("change", () => {
      const p = Math.max(1, Math.min(this._numPages || 1, parseInt(this._pageInputEl.value, 10) || 1));
      this.scrollToPage(p);
    });
    this._pageTotalEl = leftGrp.createSpan({ cls: "tzs-muted tzs-pdf-page-total", text: "/ —" });

    // Center group: Annotation Tools + 9-Slot Color Swatch Picker
    const midGrp = tb.createDiv({ cls: "tzs-pdf-tb-grp tzs-pdf-tb-center" });
    const makeToolBtn = (toolId, iconName, fallback, tipText) => {
      const btn = midGrp.createEl("button", { type: "button", cls: "tzs-pdf-tb-icon" });
      applyIcon(btn, iconName, fallback);
      setTip(btn, tipText);
      btn.addEventListener("click", () => this.setActiveTool(this._activeTool === toolId ? "pointer" : toolId));
      this._toolBtns[toolId] = btn;
      return btn;
    };
    makeToolBtn("highlight", "highlighter", "H", "Highlight Text (Alt+1)");
    makeToolBtn("underline", "underline", "U", "Underline Text (Alt+2)");
    makeToolBtn("note", "sticky-note", "N", "Add Sticky Note (Alt+3)");
    this._cropBtnEl = makeToolBtn("image", "scan", "▢", "Select Area Crop (Alt+4)");

    const colorBtn = midGrp.createEl("button", { type: "button", cls: "tzs-pdf-tb-icon tzs-pdf-color-btn" });
    this._colorSwatchEl = colorBtn.createSpan({ cls: "tzs-pdf-color-swatch" });
    this._colorSwatchEl.style.backgroundColor = this._toolColor;
    const chev = colorBtn.createSpan({ cls: "tzs-pdf-color-chev" });
    applyIcon(chev, "chevron-down", "▾");
    setTip(colorBtn, "Choose active annotation color (9-slot Taxonomy Palette)");
    colorBtn.addEventListener("click", (ev) => this.openToolColorMenu(ev));

    // End group: UV Skim Lens, Harvest Refs, Split/Sync/Zotero icons, Aa Appearance Popover, Find
    const rightGrp = tb.createDiv({ cls: "tzs-pdf-tb-grp tzs-pdf-tb-right" });

    if (guideUi && typeof guideUi.ensureObsidianUvSkimStylesInDoc === "function") {
      guideUi.ensureObsidianUvSkimStylesInDoc(doc);
    }
    this.ensureReaderUvLensStore();
    if (this._uvLensUnsub && typeof this._uvLensUnsub === "function") {
      try { this._uvLensUnsub(); } catch (_err) {}
      this._uvLensUnsub = null;
    }
    if (guideUi && typeof guideUi.createObsidianUvToolbarControl === "function") {
      this._uvToolbarClusterEl = guideUi.createObsidianUvToolbarControl(rightGrp, this.app, {
        extraClass: "tzs-pdf-uv-cluster",
        mode: "article",
        popoverTitle: "PDF UV SKIM LENS & COLOR STUDIO",
        getEnabled: () => Boolean(this._uvModeEnabled),
        setEnabled: (next) => this.setUvModeEnabled(next),
        onLensChanged: () => this.refreshUvSkimOverlays(),
        getHitCount: () => this.getTotalUvHitCount(),
        getSampleText: () => this.getUvSampleTextForPopover(),
        getContext: () => this.getUvExtractionContext(),
        onNavigateHit: (delta) => {
          void this.navigateUvHit(delta);
        },
        getNavStatus: () => this.getUvNavStatus(),
      });
    }
    if (guideUi && typeof guideUi.subscribeObsidianUvLens === "function") {
      this._uvLensUnsub = guideUi.subscribeObsidianUvLens(this.app, () => {
        this.syncUvCssVariables();
        if (this._uvModeEnabled) {
          this.refreshUvSkimOverlays();
        } else if (this._uvToolbarClusterEl && typeof this._uvToolbarClusterEl.syncUvCluster === "function") {
          this._uvToolbarClusterEl.syncUvCluster();
        }
      });
    }
    this.syncUvCssVariables();

    const harvestRefsTip =
      "Harvest all references and citations from this PDF into Library Sentinel → Citation & Bibliography Chaser, flagging items already in your Zotero library";
    const harvestRefsBtn = rightGrp.createEl("button", {
      type: "button",
      cls: "tzs-pdf-tb-btn tzs-pdf-harvest-btn",
      text: "📚 Harvest Refs",
    });
    harvestRefsBtn.title = harvestRefsTip;
    setTip(harvestRefsBtn, harvestRefsTip);
    harvestRefsBtn.addEventListener("click", () => {
      const isSplit = Boolean((this.state && this.state.chaserSplitMode) || (this.leaf && this.leaf._tzsChaserSplit));
      void this.runHarvestAllReferencesFromPdf({
        sourceEl: harvestRefsBtn,
        closeSplitLeaf: isSplit,
      });
    });

    const splitBtn = rightGrp.createEl("button", { type: "button", cls: "tzs-pdf-tb-icon is-split-icon" });
    applyIcon(splitBtn, "columns-2", "‖");
    setTip(splitBtn, "Open or create Literature Note side-by-side (Split Right)");
    splitBtn.addEventListener("click", async () => {
      if (!this.state.parentKey) {
        new Notice("Standalone PDF has no linked Zotero parent item.");
        return;
      }
      await this.plugin.openOrCreateNoteForItem(this.state.libraryScope, this.state.parentKey, "split-right");
    });

    const syncBtn = rightGrp.createEl("button", { type: "button", cls: "tzs-pdf-tb-icon" });
    applyIcon(syncBtn, "refresh-cw", "↻");
    setTip(syncBtn, "Surgically sync annotations into Literature Note");
    syncBtn.addEventListener("click", async () => {
      if (!this.state.parentKey) {
        new Notice("Standalone PDF has no linked Zotero parent item.");
        return;
      }
      await this.plugin.syncItem(this.state.libraryScope, this.state.parentKey);
    });

    const zotBtn = rightGrp.createEl("button", { type: "button", cls: "tzs-pdf-tb-icon" });
    applyIcon(zotBtn, "external-link", "↗");
    setTip(zotBtn, "Open current page externally in Zotero Reader");
    zotBtn.addEventListener("click", () => {
      if (!this.state.attachmentKey) {
        new Notice("No Zotero attachment key linked to this PDF.");
        return;
      }
      const uri = core.buildZoteroUri("open-pdf", this.state.libraryScope || "users/0", this.state.attachmentKey, { page: this._currentPage || 1 });
      this.plugin.openZoteroTarget(uri);
    });

    rightGrp.createSpan({ cls: "tzs-pdf-tb-sep" });

    this._darkBtnEl = rightGrp.createEl("button", { type: "button", cls: "tzs-pdf-tb-icon tzs-pdf-dark-btn" });
    this._darkBtnEl.addEventListener("click", () => {
      const invert = this.plugin.shouldInvertPdf(getDoc(this._rootEl));
      this.setReaderTheme(invert ? "original" : "dark");
    });
    this.syncDarkButton();

    this._aaBtnEl = rightGrp.createEl("button", { type: "button", cls: "tzs-pdf-tb-icon tzs-pdf-aa-btn", text: "Aa" });
    setTip(this._aaBtnEl, "Appearance, Reader Theme, Font Size & Sidebar Layout");
    this._aaBtnEl.addEventListener("click", () => this.toggleAaPopover());

    const findBtn = rightGrp.createEl("button", { type: "button", cls: "tzs-pdf-tb-icon" });
    applyIcon(findBtn, "search", "?");
    setTip(findBtn, "Search text inside PDF (Ctrl+F)");
    findBtn.addEventListener("click", () => this.toggleFindBar(!this._findOpen));

    // Read Aloud TTS Bar (hidden by default)
    this._ttsBarEl = root.createDiv({ cls: "tzs-pdf-tts-bar is-hidden" });
    this.buildTtsBarContents(this._ttsBarEl);

    // Inline Find Bar (hidden by default)
    this._findBarEl = root.createDiv({ cls: "tzs-pdf-find-bar is-hidden" });
    this._demoBannerEl = root.createDiv({ cls: "tzs-pdf-demo-banner is-hidden" });
    this._findInputEl = this._findBarEl.createEl("input", { type: "text", cls: "tzs-cc-search-input tzs-pdf-find-input" });
    this._findInputEl.placeholder = "Find text in PDF… (Enter for next, Shift+Enter for previous)";
    this._findCountEl = this._findBarEl.createSpan({ cls: "tzs-muted tzs-pdf-find-count", text: "0 / 0" });
    const fPrev = this._findBarEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "▲ Prev" });
    const fNext = this._findBarEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "▼ Next" });
    const fClose = this._findBarEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "×" });
    this._findInputEl.addEventListener("input", () => this.runPdfFind(this._findInputEl.value));
    this._findInputEl.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        this.stepFindMatch(ev.shiftKey ? -1 : 1);
      } else if (ev.key === "Escape") {
        this.toggleFindBar(false);
      }
    });
    fPrev.addEventListener("click", () => this.stepFindMatch(-1));
    fNext.addEventListener("click", () => this.stepFindMatch(1));
    fClose.addEventListener("click", () => this.toggleFindBar(false));

    // [B-4] Non-intrusive Avionics Scanned / Image-Only PDF Pre-Flight Banner
    this._scannedPdfBannerEl = root.createDiv({
      cls: "tzs-pdf-scanned-banner is-hidden",
      attr: { role: "status", "aria-live": "polite" },
    });

    // Workspace Row: Sidebar + Scrollable PDF Stage
    const ws = root.createDiv({ cls: "tzs-pdf-workspace" });
    this._sidebarEl = ws.createDiv({ cls: "tzs-pdf-sidebar" });
    this._inlineNavBarEl = this._sidebarEl.createDiv({ cls: "tzs-pdf-sidebar-nav" });
    const refreshInlineNav = () => {
      this.renderSidebarNavBar(this._inlineNavBarEl, refreshInlineNav, true);
      this.renderSidebar();
    };
    this.renderSidebarNavBar(this._inlineNavBarEl, refreshInlineNav, true);
    this._sidebarBodyEl = this._sidebarEl.createDiv({ cls: "tzs-pdf-sidebar-body" });
    this.syncSidebarVisibility();

    this._scrollEl = ws.createDiv({ cls: "tzs-pdf-scroll" });
    this._stageEl = this._scrollEl.createDiv({ cls: "tzs-pdf-stage" });
    this._stageEl.createDiv({ cls: "tzs-empty", text: "Loading PDF…" });
    this._readingStageEl = this._scrollEl.createDiv({ cls: "tzs-pdf-reading-stage is-hidden" });
    const fs = Math.max(80, Math.min(160, Number(this.plugin.settings.pdfReaderFontSize) || 100));
    this._readingStageEl.style.fontSize = fs + "%";
    this._uvTickRailEl = ws.createDiv({
      cls: "tzs-pdf-uv-tick-rail" + (this._uvModeEnabled ? "" : " is-hidden"),
      attr: { role: "navigation", "aria-label": "UV Skim page radar ticks" },
    });

    this._scrollEl.addEventListener("scroll", () => {
      this.dismissPopover();
      this.dismissAnnPopover();
      clearTimeout(this._scrollTimer);
      this._scrollTimer = setTimeout(() => this.updateCurrentPageFromScroll(), 80);
    }, { passive: true });
    this._scrollEl.addEventListener("wheel", (ev) => this.handleZoomWheel(ev), { passive: false });
    this._scrollEl.addEventListener("contextmenu", (ev) => this.handleStageContextMenu(ev));

    // Full-Width Bottom Citation Chaser Action Banner (visible when launched via Split-Right PDF from Citation Chaser)
    this._chaserSplitFooterEl = root.createDiv({ cls: "tzs-pdf-chaser-split-footer is-hidden" });
    this.buildChaserSplitFooterContents(this._chaserSplitFooterEl);
    this.syncChaserSplitFooter();
  }

  resolveReaderCitingItemSpec() {
    const matchedRow = this.state && this.state.parentKey && this.plugin && typeof this.plugin.getSyncMatrixRows === "function"
      ? this.plugin.getSyncMatrixRows().find(
          (r) => r && r.libraryScope === (this.state.libraryScope || "users/0") && String(r.key || "").toUpperCase() === String(this.state.parentKey || "").toUpperCase()
        )
      : null;
    if (matchedRow) return matchedRow;
    if (this.state && this.state.parentKey) {
      return {
        libraryScope: this.state.libraryScope || "users/0",
        key: String(this.state.parentKey).toUpperCase(),
        title: this.state.title || this.state.filename || "Active PDF",
      };
    }
    return null;
  }

  buildReaderHarvestSourceDescriptor() {
    const citingItem = this.resolveReaderCitingItemSpec();
    if (this.state && this.state.vaultPath) {
      const baseTitle =
        (citingItem && citingItem.title) ||
        this.state.title ||
        this.state.filename ||
        String(this.state.vaultPath).split("/").pop() ||
        "Active PDF";
      return {
        id: "vaultpaper:" + this.state.vaultPath,
        kind: "vault",
        vaultPath: this.state.vaultPath,
        libraryScope: (citingItem && citingItem.libraryScope) || this.state.libraryScope || "users/0",
        itemKey: (citingItem && citingItem.key) || "",
        citekey: (citingItem && citingItem.citekey) || "",
        title: baseTitle,
        authorYear: citingItem && citingItem.citekey ? "@" + citingItem.citekey : "",
        paperRow: citingItem || null,
        pdfSpec: {
          vaultPath: this.state.vaultPath,
          title: baseTitle,
        },
      };
    }
    if (this.state && this.state.attachmentKey) {
      const attKey = String(this.state.attachmentKey).toUpperCase();
      const scope = (citingItem && citingItem.libraryScope) || this.state.libraryScope || "users/0";
      const parentKey =
        (citingItem && citingItem.key) ||
        (this.state.parentKey ? String(this.state.parentKey).toUpperCase() : "");
      const baseTitle =
        (citingItem && citingItem.title) || this.state.title || this.state.filename || attKey;
      const aYr = citingItem
        ? [
            citingItem.creators ? String(citingItem.creators).split(/[;,]/)[0].trim() : "",
            citingItem.year ? "(" + citingItem.year + ")" : "",
          ]
            .filter(Boolean)
            .join(" ")
        : "";
      return {
        id: "zot:" + scope + ":" + attKey,
        kind: "zotero",
        libraryScope: scope,
        itemKey: parentKey,
        citekey: (citingItem && citingItem.citekey) || "",
        attachmentKey: attKey,
        filename: this.state.filename || "",
        title: baseTitle,
        authorYear: aYr,
        paperRow: citingItem || null,
        pdfSpec: {
          libraryScope: scope,
          attachmentKey: attKey,
          parentKey,
          filename: this.state.filename || "",
          title: baseTitle,
        },
      };
    }
    return null;
  }

  async runHarvestAllReferencesFromPdf(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const descriptor = this.buildReaderHarvestSourceDescriptor();
    if (!descriptor) {
      if (this.plugin && typeof this.plugin.showNotice === "function") {
        this.plugin.showNotice("No active PDF file is loaded to harvest.", 2600, o.sourceEl || this._rootEl);
      } else {
        new Notice("No active PDF file is loaded to harvest.");
      }
      return false;
    }
    const citingItem = this.resolveReaderCitingItemSpec();
    this.dismissPopover();
    this.dismissAnnPopover();
    if (this.plugin && typeof this.plugin.openCitationChaserAndHarvestSource === "function") {
      await this.plugin.openCitationChaserAndHarvestSource(descriptor, {
        citingItem,
        sourceEl: o.sourceEl || this._rootEl,
      });
    } else if (this.plugin && typeof this.plugin.openSentinelWorkspace === "function") {
      const hs = typeof this.plugin.ensureSentinelState === "function" ? this.plugin.ensureSentinelState() : null;
      if (hs) {
        hs.discoveryMode = "chaser";
        hs.chaserPendingHarvestSource = descriptor;
        if (citingItem && citingItem.key) {
          hs.chaserCitingItem = citingItem;
          hs.chaserLinkDcRelation = true;
        }
      }
      await this.plugin.openSentinelWorkspace("chaser", undefined, o.sourceEl || this._rootEl);
    }
    if (o.closeSplitLeaf && this.leaf && this.leaf.view === this && typeof this.leaf.detach === "function") {
      this._wasChaserSplit = false;
      this.leaf._tzsChaserSplit = false;
      try { this.leaf.detach(); } catch (_err) {}
      if (this.plugin && typeof this.plugin.refreshSyncViews === "function") {
        this.plugin.refreshSyncViews();
      }
    }
    return true;
  }

  async runChaseOnSelectedPdfText(explicitText, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const doc = getDoc(this._rootEl);
    const liveSel = this.captureCurrentSelection();
    const domText = doc && doc.getSelection ? String(doc.getSelection().toString() || "") : "";
    const text = String(
      explicitText ||
      (liveSel && liveSel.text) ||
      (this._pendingSelection && this._pendingSelection.text) ||
      domText ||
      ""
    ).trim();
    if (text.length < 10) {
      if (this.plugin && typeof this.plugin.showNotice === "function") {
        this.plugin.showNotice("Highlight one or more bibliography reference lines in the PDF first, then click Chase Selection.", 3200, o.sourceEl || this._rootEl);
      } else {
        new Notice("Highlight one or more bibliography reference lines in the PDF first, then click Chase Selection.");
      }
      return false;
    }
    const citingItem = this.resolveReaderCitingItemSpec();
    this.dismissPopover();
    this.dismissAnnPopover();
    if (doc && doc.getSelection) {
      try { doc.getSelection().removeAllRanges(); } catch (_err) {}
    }
    if (this.plugin && typeof this.plugin.openCitationChaserWithText === "function") {
      await this.plugin.openCitationChaserWithText(text, {
        citingItem,
        sourceKind: "pasted",
        sourceEl: o.sourceEl || this._rootEl,
      });
    }
    if (o.closeSplitLeaf && this.leaf && this.leaf.view === this && typeof this.leaf.detach === "function") {
      this._wasChaserSplit = false;
      this.leaf._tzsChaserSplit = false;
      try { this.leaf.detach(); } catch (_err) {}
      if (this.plugin && typeof this.plugin.refreshSyncViews === "function") {
        this.plugin.refreshSyncViews();
      }
    }
    return true;
  }

  async runFrontierOnSelectedPdfText(explicitText, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const doc = getDoc(this._rootEl);
    const liveSel = this.captureCurrentSelection();
    const domText = doc && doc.getSelection ? String(doc.getSelection().toString() || "") : "";
    const text = String(
      explicitText ||
      (liveSel && liveSel.text) ||
      (this._pendingSelection && this._pendingSelection.text) ||
      domText ||
      ""
    ).trim();
    if (text.length < 3) {
      if (this.plugin && typeof this.plugin.showNotice === "function") {
        this.plugin.showNotice("Highlight a topic, construct, or author in the PDF first, then click Discover.", 3000, o.sourceEl || this._rootEl);
      } else {
        new Notice("Highlight a topic, construct, or author in the PDF first, then click Discover.");
      }
      return false;
    }
    this.dismissPopover();
    this.dismissAnnPopover();
    if (doc && doc.getSelection) {
      try { doc.getSelection().removeAllRanges(); } catch (_err) {}
    }
    if (this.plugin && typeof this.plugin.openFrontierWithQuery === "function") {
      await this.plugin.openFrontierWithQuery(text, {
        sourceEl: o.sourceEl || this._rootEl,
      });
    }
    if (o.closeSplitLeaf && this.leaf && this.leaf.view === this && typeof this.leaf.detach === "function") {
      this._wasChaserSplit = false;
      this.leaf._tzsChaserSplit = false;
      try { this.leaf.detach(); } catch (_err) {}
      if (this.plugin && typeof this.plugin.refreshSyncViews === "function") {
        this.plugin.refreshSyncViews();
      }
    }
    return true;
  }

  buildChaserSplitFooterContents(footerEl) {
    if (!footerEl) return;
    footerEl.empty();
    const left = footerEl.createDiv({ cls: "tzs-pdf-chaser-split-left" });
    left.createSpan({ cls: "tzs-pdf-chaser-split-kicker", text: "🔎 CHASER SPLIT-VIEW" });
    this._chaserSplitHintEl = left.createSpan({
      cls: "tzs-pdf-chaser-split-hint",
      text: "Highlight reference line(s) or a construct in this PDF, then click Chase Selection or Discover",
    });

    const right = footerEl.createDiv({ cls: "tzs-pdf-chaser-split-acts" });
    const frontierBtn = right.createEl("button", {
      type: "button",
      cls: "tzs-btn tzs-pdf-chaser-split-frontier",
      text: "🧭 Discover",
    });
    setTip(
      frontierBtn,
      "🧭 Discover in Library Sentinel (OpenAlex & Snowballing · $0.00): Sends your highlighted concept, phrase, title, or DOI to Library Sentinel (OpenAlex & Snowballing), runs a live OpenAlex literature search (peer-reviewed & open-access works, abstracts, snowballing, 1-click Zotero + PDF import), and closes Split-View"
    );
    frontierBtn.addEventListener("mousedown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    frontierBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      void this.runFrontierOnSelectedPdfText("", { closeSplitLeaf: true, sourceEl: frontierBtn });
    });

    const chaseBtn = right.createEl("button", {
      type: "button",
      cls: "tzs-btn is-primary tzs-pdf-chaser-split-btn",
      text: "🔎 Chase Selection",
    });
    setTip(
      chaseBtn,
      "🔎 Library Sentinel (Citation & Bibliography Chaser · $0.00 Offline Match + Crossref/OpenAlex Verify): Sends your highlighted PDF reference(s) to Library Sentinel (Citation & Bibliography Chaser) — matching papers you already own in Zotero offline ($0.00), verifying unowned citations, attaching OA PDFs, linking this citing paper (dc:relation), and closing Split-View"
    );
    chaseBtn.addEventListener("mousedown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    chaseBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      void this.runChaseOnSelectedPdfText("", { closeSplitLeaf: true, sourceEl: chaseBtn });
    });

    const harvestBtn = right.createEl("button", {
      type: "button",
      cls: "tzs-btn tzs-pdf-chaser-split-harvest",
      text: "📚 Harvest Refs",
    });
    setTip(
      harvestBtn,
      "📚 Harvest All References from This PDF ($0.00 Offline): Extracts the entire bibliography, @citekeys, DOIs & arXiv IDs into Library Sentinel (Citation & Bibliography Chaser), links this citing paper (dc:relation), and closes Split-View"
    );
    harvestBtn.addEventListener("mousedown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });
    harvestBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      void this.runHarvestAllReferencesFromPdf({ closeSplitLeaf: true, sourceEl: harvestBtn });
    });

    const closeBtn = right.createEl("button", {
      type: "button",
      cls: "tzs-btn tzs-pdf-chaser-split-close",
      text: "✕ Close Split",
    });
    setTip(closeBtn, "Close this Split-Right PDF Reader pane and return to full-width Library Sentinel (Citation & Bibliography Chaser)");
    closeBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this._wasChaserSplit = false;
      if (this.leaf && this.leaf.view === this) {
        this.leaf._tzsChaserSplit = false;
        if (typeof this.leaf.detach === "function") {
          try { this.leaf.detach(); } catch (_err) {}
        }
      }
      if (this.plugin && typeof this.plugin.refreshSyncViews === "function") {
        this.plugin.refreshSyncViews();
      }
    });
  }

  syncChaserSplitFooter() {
    const active = Boolean((this.state && this.state.chaserSplitMode) || (this.leaf && this.leaf._tzsChaserSplit));
    if (active) this._wasChaserSplit = true;
    if (this._chaserSplitFooterEl) {
      this._chaserSplitFooterEl.toggleClass("is-hidden", !active);
    }
  }

  handleZoomWheel(ev) {
    if (!(ev.ctrlKey || ev.metaKey) || !this._pdfDoc) return;
    if (Math.abs(ev.deltaY) < 0.01) return;
    ev.preventDefault();
    ev.stopPropagation();
    const factor = Math.abs(ev.deltaY) < 40
      ? Math.max(0.85, Math.min(1.18, Math.pow(1.005, -ev.deltaY)))
      : (ev.deltaY < 0 ? 1.1 : 1 / 1.1);
    const base = this._pendingZoomScale || this._scale;
    const nextScale = Math.max(0.5, Math.min(2.8, Number((base * factor).toFixed(3))));
    this._pendingZoomScale = nextScale;
    this.state.fitWidth = false;
    this.state.zoom = nextScale;
    this.syncZoomButtons();
    if (this._fitBtnEl) this._fitBtnEl.removeClass("is-active-toggle");
    this.dismissPopover();
    clearTimeout(this._zoomWheelTimer);
    this._zoomWheelTimer = setTimeout(() => {
      const target = this._pendingZoomScale;
      this._pendingZoomScale = null;
      if (target != null) this.applyScaleAndRebuild(target);
    }, 100);
  }

  openAnnotationEditor(annKey) {
    if (!annKey) return;
    this._selectedAnnKey = annKey;
    this._editingAnnKey = annKey;
    this._focusEditorOnNextRender = true;
    this._sidebarTab = "annotations";
    if (this.plugin.isPdfAnnotationsDockedInSidebar()) {
      this.plugin.selectPdfAnnotationsSidebarTab();
    } else if (this.plugin.settings.pdfReaderSidebarOpen === false) {
      this.plugin.settings.pdfReaderSidebarOpen = true;
      this.syncSidebarVisibility();
    }
    this._renderedPages.forEach((_e, pn) => this.paintPageAnnotations(pn));
    this.renderSidebar();
  }

  findAnnotationAtPoint(clientX, clientY) {
    if (!this._scrollEl) return null;
    const shells = this._pageShells;
    for (let i = 0; i < shells.length; i++) {
      const sh = shells[i];
      if (!sh) continue;
      const r = sh.getBoundingClientRect();
      if (clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) continue;
      const pageNum = i + 1;
      const entry = this._renderedPages.get(pageNum);
      if (!entry || !entry.annotLayer) return null;
      const boxes = entry.annotLayer.querySelectorAll("[data-ann-key]");
      let bestHit = null;
      let bestScore = Infinity;
      for (let b = 0; b < boxes.length; b++) {
        const boxEl = boxes[b];
        const br = boxEl.getBoundingClientRect();
        if (clientX >= br.left && clientX <= br.right && clientY >= br.top && clientY <= br.bottom) {
          const annKey = String(boxEl.dataset.annKey || "").toUpperCase();
          if (annKey) {
            const area = Math.max(1, br.width * br.height);
            // Prefer smallest overlapping rect (so inner nested highlights beat outer enclosing highlights) and sticky notes
            const isPin = boxEl.classList.contains("tzs-pdf-note-pin");
            const score = isPin ? area * 0.1 : area;
            if (score <= bestScore) {
              bestScore = score;
              const raw = this._annotations.find((it) => {
                const d = (it && it.data) || it || {};
                return String(d.key || "").toUpperCase() === annKey;
              }) || null;
              bestHit = { annKey, pageNum, raw, boxRect: br };
            }
          }
        }
      }
      return bestHit;
    }
    return null;
  }

  handleOverlayHitClick(ev) {
    const hit = this.findAnnotationAtPoint(ev.clientX, ev.clientY);
    if (!hit || !hit.annKey || !hit.raw) return;
    this.selectAndShowAnnotationPopover(hit);
  }

  selectAndShowAnnotationPopover(hit) {
    if (!hit || !hit.annKey || !hit.raw) return;
    const doc = getDoc(this._rootEl);
    this._selectedAnnKey = hit.annKey;
    this._renderedPages.forEach((_e, pn) => this.paintPageAnnotations(pn));
    this.renderSidebar();
    // Gently scroll selected card into view in sidebar without stealing keyboard focus
    const scrollCardIn = (host) => {
      if (!host) return;
      const card = host.querySelector('.tzs-pdf-ann-card[data-ann-key="' + hit.annKey + '"]');
      if (card && typeof card.scrollIntoView === "function") {
        try { card.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (_err) {}
      }
    };
    if (!this.plugin.isPdfAnnotationsDockedInSidebar()) {
      scrollCardIn(this._sidebarBodyEl);
    } else {
      const annLeaves = this.app.workspace.getLeavesOfType(PDF_ANNOTATIONS_VIEW_TYPE);
      for (let i = 0; i < annLeaves.length; i++) {
        scrollCardIn(annLeaves[i].view && annLeaves[i].view.containerEl);
      }
    }
    if (doc && hit.boxRect) {
      this.showAnnotationPopover(doc, hit.raw, hit.pageNum, hit.boxRect);
    }
  }

  addPaletteColorMenuItems(targetMenu, activeHex, onPick) {
    const palette = this.plugin.getActivePalette();
    const activeNorm = activeHex ? core.normalizeHex(activeHex, "") : "";
    for (let i = 0; i < palette.length; i++) {
      const sl = palette[i];
      targetMenu.addItem((item) => {
        item.setTitle(sl.name);
        if (activeNorm && core.normalizeHex(sl.hex) === activeNorm && typeof item.setChecked === "function") {
          item.setChecked(true);
        }
        const iconHost = item.iconEl || (item.dom && item.dom.querySelector(".menu-item-icon"));
        if (iconHost) {
          iconHost.empty();
          makeDot(iconHost, sl.hex);
        }
        item.onClick(() => onPick(sl));
      });
    }
  }

  handleStageContextMenu(ev) {
    ev.preventDefault();
    ev.stopPropagation();
    const cachedRc = this._rightClickSelCache && (Date.now() - this._rightClickSelCache.ts) < 900
      ? this._rightClickSelCache.sel
      : null;
    this._rightClickSelCache = null;
    const selPending = this.captureCurrentSelection() || this._pendingSelection || cachedRc;
    this.dismissPopover();
    this.dismissAnnPopover();
    if (selPending) {
      this.openSelectionContextMenu(ev, selPending);
      return;
    }
    const hit = this.findAnnotationAtPoint(ev.clientX, ev.clientY);
    if (hit && hit.raw) {
      this._selectedAnnKey = hit.annKey;
      this._renderedPages.forEach((_e, pn) => this.paintPageAnnotations(pn));
      this.renderSidebar();
      this.openAnnotationContextMenu(ev, hit.raw, hit.pageNum);
      return;
    }
    this.openPageContextMenu(ev);
  }

  openAnnotationContextMenu(ev, rawAnn, pgNum) {
    const d = (rawAnn && rawAnn.data) || rawAnn || {};
    const annKey = String(d.key || "").toUpperCase();
    const annType = String(d.annotationType || "highlight").toLowerCase();
    const color = core.normalizeHex(d.annotationColor || d.color, "#FFD400");
    const cleanText = core.cleanAnnotationText(d.annotationText || "");
    const cleanComment = core.cleanAnnotationText(d.annotationComment || "");
    const pageLbl = String(d.annotationPageLabel || pgNum || 1);
    const scopeKey = this.getScopeKey();
    const menu = new Menu();

    if (annType === "highlight") {
      menu.addItem((item) => {
        item.setTitle("Convert to Underline").setIcon("underline").onClick(async () => {
          await this.plugin.updateReaderAnnotation(scopeKey, annKey, { annotationType: "underline" }, this.state);
          this.refreshAnnotations();
        });
      });
    } else if (annType === "underline") {
      menu.addItem((item) => {
        item.setTitle("Convert to Highlight").setIcon("highlighter").onClick(async () => {
          await this.plugin.updateReaderAnnotation(scopeKey, annKey, { annotationType: "highlight" }, this.state);
          this.refreshAnnotations();
        });
      });
    }

    const onPickColor = async (sl) => {
      await this.plugin.updateReaderAnnotation(scopeKey, annKey, { annotationColor: sl.hex }, this.state);
      this.refreshAnnotations();
    };
    let usedSubmenu = false;
    menu.addItem((item) => {
      item.setTitle("Change Color").setIcon("palette");
      if (typeof item.setSubmenu === "function") {
        const sub = item.setSubmenu();
        this.addPaletteColorMenuItems(sub, color, onPickColor);
        usedSubmenu = true;
      }
    });
    if (!usedSubmenu) {
      this.addPaletteColorMenuItems(menu, color, onPickColor);
    }

    menu.addSeparator();

    menu.addItem((item) => {
      item.setTitle("Add / Edit Comment").setIcon("message-square").onClick(() => {
        this.openAnnotationEditor(annKey);
      });
    });

    menu.addItem((item) => {
      item.setTitle("Copy Quote Text").setIcon("copy").onClick(async () => {
        await copyText(cleanText || cleanComment, getDoc(this._rootEl));
        new Notice("Copied annotation text.");
      });
    });

    menu.addItem((item) => {
      item.setTitle("Insert Quote into Literature Note").setIcon("file-plus").onClick(() => {
        this.plugin.insertAnnotationQuote(
          this.buildQuoteHit({
            annKey,
            pageLabel: pageLbl,
            color,
            text: cleanText || cleanComment,
            comment: cleanText ? cleanComment : "",
          }),
          { parentKey: this.state.parentKey, sourceEl: this._rootEl }
        );
      });
    });

    if (this.state.attachmentKey) {
      menu.addItem((item) => {
        item.setTitle("Copy Zotero Deep Link").setIcon("link").onClick(async () => {
          const uri = core.buildZoteroUri("open-pdf", this.state.libraryScope || "users/0", this.state.attachmentKey, { page: pageLbl, annotation: annKey });
          await copyText(uri, getDoc(this._rootEl));
          if (this.plugin && typeof this.plugin.showNotice === "function") this.plugin.showNotice("Copied Z-Link.", 2200, this._rootEl);
          else new Notice("Copied Z-Link.");
        });
      });
      menu.addItem((item) => {
        item.setTitle("Open in Zotero Reader").setIcon("external-link").onClick(() => {
          const uri = core.buildZoteroUri("open-pdf", this.state.libraryScope || "users/0", this.state.attachmentKey, { page: pageLbl, annotation: annKey });
          this.plugin.openZoteroTarget(uri);
        });
      });
    }

    if (this.state.vaultPath || this.state.attachmentKey) {
      menu.addSeparator();
      menu.addItem((item) => {
        item
          .setTitle("📚 Harvest All References from This PDF (Library Sentinel)")
          .setIcon("book-open")
          .onClick(() => {
            void this.runHarvestAllReferencesFromPdf({ sourceEl: this._rootEl });
          });
      });
    }

    const tptAnn = (this.app && this.app.plugins && this.app.plugins.plugins && this.app.plugins.plugins["taxonomy-pdf-triage"]) || null;
    if (tptAnn && (this.state.parentKey || this.state.vaultPath)) {
      menu.addSeparator();
      menu.addItem((item) => {
        item.setTitle("Taxonomy Triage: Analyze PDF…").setIcon("sparkles").onClick(() => {
          if (this.state.vaultPath) {
            const vf = this.app.vault.getAbstractFileByPath(this.state.vaultPath);
            if (vf && typeof tptAnn.openBatchTriageModal === "function") {
              void tptAnn.openBatchTriageModal([vf], `Triage PDF: ${vf.basename}`);
              return;
            }
          }
          if (typeof this.plugin.launchTriageForRows === "function") {
            const row = this.plugin.getSyncMatrixRows().find((r) => r.libraryScope === (this.state.libraryScope || "users/0") && r.key === this.state.parentKey);
            if (row) {
              void this.plugin.launchTriageForRows([row], { title: `Triage PDF: ${row.title || row.key}`, sourceEl: this._rootEl });
              return;
            }
          }
          if (typeof tptAnn.analyzeZoteroPdf === "function") {
            void tptAnn.analyzeZoteroPdf({
              key: this.state.parentKey || this.state.attachmentKey,
              title: this.state.title || "PDF",
              libraryScope: this.state.libraryScope || "users/0",
            });
          }
        });
      });
    }

    menu.addSeparator();

    if (d._localOverride) {
      menu.addItem((item) => {
        item.setTitle("Revert Local Edit").setIcon("undo-2").onClick(async () => {
          await this.plugin.revertReaderAnnotationOverride(scopeKey, annKey, this.state);
          this.refreshAnnotations();
        });
      });
    }

    const canRemoteDelete = Boolean(
      d._localOnly ||
      (this.plugin &&
        this.plugin.isLibraryScopeEditable &&
        this.plugin.isLibraryScopeEditable(this.state.libraryScope || "users/0") &&
        this.plugin.hasWritableTransport &&
        this.plugin.hasWritableTransport(this.state.libraryScope || "users/0"))
    );
    if (canRemoteDelete) {
      menu.addItem((item) => {
        item.setTitle("Delete Annotation").setIcon("trash-2");
        if (typeof item.setWarning === "function") item.setWarning(true);
        item.onClick(async () => {
          await this.plugin.deleteReaderAnnotation(scopeKey, annKey, this.state);
          if (this._editingAnnKey === annKey) this._editingAnnKey = "";
          if (this._selectedAnnKey === annKey) this._selectedAnnKey = "";
          this.refreshAnnotations();
        });
      });
    } else {
      menu.addItem((item) => {
        item.setTitle("Hide Annotation Locally").setIcon("eye-off").onClick(async () => {
          await this.plugin.deleteReaderAnnotation(scopeKey, annKey, this.state);
          if (this._editingAnnKey === annKey) this._editingAnnKey = "";
          if (this._selectedAnnKey === annKey) this._selectedAnnKey = "";
          this.refreshAnnotations();
        });
      });
    }

    if (typeof this.plugin.showMenu === "function") this.plugin.showMenu(menu, ev, null);
    else menu.showAtMouseEvent(ev);
  }

  openSelectionContextMenu(ev, pending) {
    const doc = getDoc(this._rootEl);
    const defSlot = this.getActiveToolSlot();
    const menu = new Menu();

    const commitSel = async (type, hex, openEditor) => {
      if (doc && doc.getSelection) {
        try { doc.getSelection().removeAllRanges(); } catch (_err) {}
      }
      const rec = await this.plugin.createReaderAnnotation({
        libraryScope: this.state.libraryScope,
        attachmentKey: this.state.attachmentKey,
        parentKey: this.state.parentKey,
        vaultPath: this.state.vaultPath,
        annotationType: type,
        color: hex,
        pageIndex: pending.pageIndex,
        pageLabel: String(pending.pageNum),
        pageHeightPdf: this.getPageHeightPdf(pending.pageNum),
        rects: pending.rects,
        text: pending.text,
        comment: "",
      });
      if (rec && openEditor) {
        this.openAnnotationEditor(rec.key);
      } else if (rec && this._editingAnnKey && !this._commentDrafts.has(this._editingAnnKey)) {
        this._editingAnnKey = "";
        this.renderSidebar();
      }
    };

    menu.addItem((item) => {
      item.setTitle("Highlight (" + defSlot.name + ")").setIcon("highlighter").onClick(() => commitSel("highlight", defSlot.hex, false));
    });
    let hlSubOk = false;
    menu.addItem((item) => {
      item.setTitle("Highlight in Color").setIcon("palette");
      if (typeof item.setSubmenu === "function") {
        this.addPaletteColorMenuItems(item.setSubmenu(), null, (sl) => commitSel("highlight", sl.hex, false));
        hlSubOk = true;
      }
    });
    if (!hlSubOk) this.addPaletteColorMenuItems(menu, null, (sl) => commitSel("highlight", sl.hex, false));

    menu.addItem((item) => {
      item.setTitle("Underline (" + defSlot.name + ")").setIcon("underline").onClick(() => commitSel("underline", defSlot.hex, false));
    });
    let ulSubOk = false;
    menu.addItem((item) => {
      item.setTitle("Underline in Color").setIcon("palette");
      if (typeof item.setSubmenu === "function") {
        this.addPaletteColorMenuItems(item.setSubmenu(), null, (sl) => commitSel("underline", sl.hex, false));
        ulSubOk = true;
      }
    });
    if (!ulSubOk) this.addPaletteColorMenuItems(menu, null, (sl) => commitSel("underline", sl.hex, false));

    menu.addItem((item) => {
      item.setTitle("Highlight + Add Comment").setIcon("message-square-plus").onClick(() => commitSel("highlight", defSlot.hex, true));
    });

    menu.addSeparator();

    menu.addItem((item) => {
      item.setTitle("Copy Selected Text").setIcon("copy").onClick(async () => {
        await copyText(pending.text, doc);
        new Notice("Copied selected PDF text.");
      });
    });

    menu.addItem((item) => {
      item.setTitle("Insert Quote into Literature Note").setIcon("file-plus").onClick(() => {
        this.plugin.insertAnnotationQuote(
          this.buildQuoteHit({
            pageLabel: String(pending.pageNum),
            color: defSlot.hex,
            text: pending.text,
          }),
          { parentKey: this.state.parentKey, sourceEl: this._rootEl }
        );
      });
    });

    menu.addItem((item) => {
      item.setTitle("Find Selected Text in PDF").setIcon("search").onClick(() => {
        const snippet = pending.text.slice(0, 80);
        this.toggleFindBar(true);
        if (this._findInputEl) this._findInputEl.value = snippet;
        this.runPdfFind(snippet);
      });
    });

    const matchedSelRow = this.state.parentKey && typeof this.plugin.getSyncMatrixRows === "function"
      ? this.plugin.getSyncMatrixRows().find((r) => r.libraryScope === (this.state.libraryScope || "users/0") && r.key === this.state.parentKey)
      : null;

    const rawTrimmedSel = String(pending.text || "").trim();
    const canHarvestThisPdf = Boolean(this.state.vaultPath || this.state.attachmentKey);
    if (
      canHarvestThisPdf ||
      (rawTrimmedSel.length >= 3 &&
        (typeof this.plugin.openFrontierWithQuery === "function" || typeof this.plugin.openCitationChaserWithText === "function"))
    ) {
      menu.addSeparator();
      if (rawTrimmedSel.length >= 3 && typeof this.plugin.openFrontierWithQuery === "function") {
        menu.addItem((item) => {
          item
            .setTitle("🧭 Discover Related Works (Library Sentinel)")
            .setIcon("compass")
            .onClick(() => {
              void this.plugin.openFrontierWithQuery(rawTrimmedSel, { sourceEl: this._rootEl });
            });
        });
      }
      if (rawTrimmedSel.length >= 4 && typeof this.plugin.openCitationChaserWithText === "function") {
        menu.addItem((item) => {
          item
            .setTitle("🔎 Chase Selected Citation(s) (Library Sentinel)")
            .setIcon("search")
            .onClick(() => {
              void this.plugin.openCitationChaserWithText(pending.text, {
                citingItem: matchedSelRow || (this.state.parentKey
                  ? {
                      libraryScope: this.state.libraryScope || "users/0",
                      key: this.state.parentKey,
                      title: this.state.title || "Active PDF",
                    }
                  : null),
                sourceEl: this._rootEl,
              });
            });
        });
      }
      if (canHarvestThisPdf) {
        menu.addItem((item) => {
          item
            .setTitle("📚 Harvest All References from This PDF (Library Sentinel)")
            .setIcon("book-open")
            .onClick(() => {
              void this.runHarvestAllReferencesFromPdf({ sourceEl: this._rootEl });
            });
        });
      }
    }

    const installedSel = (this.app && this.app.plugins && this.app.plugins.plugins) || {};
    if (installedSel["citation-provenance"] || installedSel["evidence-loom"]) {
      menu.addSeparator();
      if (installedSel["citation-provenance"]) {
        menu.addItem((item) => {
          item.setTitle("Verify Selection in Citation Provenance").setIcon("shield-check").onClick(async () => {
            await copyText(pending.text, doc);
            this.plugin.openSuiteCompanion("citation-provenance", matchedSelRow || { key: this.state.parentKey, title: this.state.title }, this._rootEl);
          });
        });
      }
      if (installedSel["evidence-loom"]) {
        menu.addItem((item) => {
          item.setTitle("Open Evidence Loom").setIcon("layers").onClick(() => {
            this.plugin.openSuiteCompanion("evidence-loom", matchedSelRow || { key: this.state.parentKey, title: this.state.title }, this._rootEl);
          });
        });
      }
    }

    if (typeof this.plugin.showMenu === "function") this.plugin.showMenu(menu, ev, null);
    else menu.showAtMouseEvent(ev);
  }

  openPageContextMenu(ev) {
    const doc = getDoc(this._rootEl);
    const docked = this.plugin.isPdfAnnotationsDockedInSidebar();
    const menu = new Menu();

    menu.addItem((item) => {
      item.setTitle("Area Crop (Drag Rectangle)").setIcon("crop");
      if (typeof item.setChecked === "function") item.setChecked(Boolean(this._cropMode));
      item.onClick(() => this.setCropMode(!this._cropMode));
    });
    menu.addItem((item) => {
      item.setTitle("Find in PDF (Ctrl+F)").setIcon("search").onClick(() => this.toggleFindBar(true));
    });

    menu.addSeparator();

    menu.addItem((item) => {
      item.setTitle("Fit Page Width").setIcon("maximize-2");
      if (typeof item.setChecked === "function") item.setChecked(Boolean(this.state.fitWidth));
      item.onClick(() => {
        this.state.fitWidth = !this.state.fitWidth;
        this.syncZoomButtons();
        this.applyScaleAndRebuild();
      });
    });
    menu.addItem((item) => {
      item.setTitle("Zoom In").setIcon("zoom-in").onClick(() => this.setZoom(Math.min(2.8, Number((this._scale * 1.15).toFixed(2))), false));
    });
    menu.addItem((item) => {
      item.setTitle("Zoom Out").setIcon("zoom-out").onClick(() => this.setZoom(Math.max(0.5, Number((this._scale / 1.15).toFixed(2))), false));
    });
    menu.addItem((item) => {
      item.setTitle("Reset Zoom (100%)").setIcon("rotate-ccw").onClick(() => this.setZoom(1.0, false));
    });
    menu.addItem((item) => {
      item.setTitle("Dark PDF Mode").setIcon("moon");
      if (typeof item.setChecked === "function") item.setChecked(this.plugin.shouldInvertPdf(doc));
      item.onClick(() => {
        this.setReaderTheme(this.plugin.shouldInvertPdf(doc) ? "original" : "dark");
      });
    });

    menu.addSeparator();

    if (this.state.parentKey) {
      menu.addItem((item) => {
        item.setTitle("Split Literature Note Right").setIcon("columns-2").onClick(async () => {
          await this.plugin.openOrCreateNoteForItem(this.state.libraryScope, this.state.parentKey, "split-right");
        });
      });
      menu.addItem((item) => {
        item.setTitle("Sync Annotations to Literature Note").setIcon("refresh-cw").onClick(async () => {
          await this.plugin.syncItem(this.state.libraryScope, this.state.parentKey);
        });
      });
    }
    const annVisible = docked && typeof this.plugin.isPdfAnnotationsVisibleInSidebar === "function"
      ? this.plugin.isPdfAnnotationsVisibleInSidebar()
      : docked;
    menu.addItem((item) => {
      item
        .setTitle(!docked ? "Dock Annotations to Left Sidebar" : annVisible ? "Move Annotations Inline" : "Reveal Annotations in Left Sidebar")
        .setIcon("panel-left")
        .onClick(() => {
          if (docked && annVisible) this.plugin.undockPdfAnnotationsToInline();
          else this.plugin.dockPdfAnnotationsToLeftSidebar();
        });
    });
    if (this.state.attachmentKey) {
      menu.addItem((item) => {
        item.setTitle("Open Page in Zotero Reader").setIcon("external-link").onClick(() => {
          const uri = core.buildZoteroUri("open-pdf", this.state.libraryScope || "users/0", this.state.attachmentKey, { page: this._currentPage || 1 });
          this.plugin.openZoteroTarget(uri);
        });
      });
    }

    if (this.state.vaultPath || this.state.attachmentKey) {
      menu.addSeparator();
      menu.addItem((item) => {
        item
          .setTitle("📚 Harvest All References from This PDF (Library Sentinel)")
          .setIcon("book-open")
          .onClick(() => {
            void this.runHarvestAllReferencesFromPdf({ sourceEl: this._rootEl });
          });
      });
    }

    const installedPage = (this.app && this.app.plugins && this.app.plugins.plugins) || {};
    const tptPage = installedPage["taxonomy-pdf-triage"] || null;
    const matchedRow = this.state.parentKey && typeof this.plugin.getSyncMatrixRows === "function"
      ? this.plugin.getSyncMatrixRows().find((r) => r.libraryScope === (this.state.libraryScope || "users/0") && r.key === this.state.parentKey)
      : null;
    if (matchedRow && typeof this.plugin.appendSuiteItemContextActions === "function") {
      menu.addSeparator();
      this.plugin.appendSuiteItemContextActions(menu, matchedRow, [matchedRow], () => this.refreshAnnotations(), this._rootEl, {
        isSuiteButton: false,
      });
    } else if (tptPage && (this.state.parentKey || this.state.vaultPath)) {
      menu.addSeparator();
      menu.addItem((item) => {
        item.setTitle("Taxonomy Triage: Analyze PDF…").setIcon("sparkles").onClick(() => {
          if (this.state.vaultPath) {
            const vf = this.app.vault.getAbstractFileByPath(this.state.vaultPath);
            if (vf && typeof tptPage.openBatchTriageModal === "function") {
              void tptPage.openBatchTriageModal([vf], "Taxonomy Triage");
              return;
            }
          }
          if (typeof tptPage.analyzeZoteroPdf === "function") {
            void tptPage.analyzeZoteroPdf({
              key: this.state.parentKey || this.state.attachmentKey,
              title: this.state.title || "PDF",
              libraryScope: this.state.libraryScope || "users/0",
            });
          }
        });
      });
      menu.addItem((item) => {
        item.setTitle("Inspect in Research Radar").setIcon("radar").onClick(() => {
          this.plugin.openSuiteCompanion("research-radar", { key: this.state.parentKey, title: this.state.title }, this._rootEl);
        });
      });
      if (this.state.parentKey && typeof tptPage.buildOfflineVisualBookForZoteroPdf === "function") {
        menu.addItem((item) => {
          item.setTitle("Build Offline Visual Book ($0.00 — From Annotations)").setIcon("layout-dashboard").onClick(() => {
            void tptPage.buildOfflineVisualBookForZoteroPdf({
              key: this.state.parentKey,
              attachmentKey: this.state.attachmentKey || "",
              title: this.state.title || "PDF",
              libraryScope: this.state.libraryScope || "users/0",
              notePath: "",
            });
          });
        });
      }
    }

    if (typeof this.plugin.showMenu === "function") this.plugin.showMenu(menu, ev, null);
    else menu.showAtMouseEvent(ev);
  }

  syncSidebarVisibility() {
    this.dismissPopover();
    this.dismissAnnPopover();
    const docked = this.plugin.isPdfAnnotationsDockedInSidebar();
    const open = !docked && this.plugin.settings.pdfReaderSidebarOpen !== false;
    if (this._sidebarEl) this._sidebarEl.toggleClass("is-hidden", !open);
    if (this._sidebarToggleEl) {
      this._sidebarToggleEl.toggleClass("is-active-toggle", docked || open);
    }
    if (this._dockLeftBtnEl) {
      this._dockLeftBtnEl.toggleClass("is-active", docked);
      setTip(this._dockLeftBtnEl, docked ? "Move PDF Annotations back inline" : "Dock PDF Annotations & Outline to Left Sidebar");
    }
    if (this.state.fitWidth && this._pdfDoc) {
      clearTimeout(this._resizeTimer);
      this._resizeTimer = setTimeout(() => this.applyScaleAndRebuild(), 120);
    }
  }

  applyReaderThemeClass() {
    if (!this._rootEl) return;
    const mode = this.plugin.settings.pdfReaderTheme || "auto";
    ["is-theme-snow", "is-theme-sepia", "is-theme-dark", "is-theme-black"].forEach((c) => this._rootEl.removeClass(c));
    if (mode === "snow") this._rootEl.addClass("is-theme-snow");
    else if (mode === "sepia") this._rootEl.addClass("is-theme-sepia");
    else if (mode === "dark") this._rootEl.addClass("is-theme-dark");
    else if (mode === "black") this._rootEl.addClass("is-theme-black");
  }

  setReaderTheme(mode) {
    this.plugin.settings.pdfReaderTheme = mode;
    this.plugin.settings.darkPdfMode = (mode === "dark" || mode === "black" || mode === "auto");
    this.plugin.saveSettings().catch(() => {});
    if (typeof this.plugin.syncAllPdfReaderThemes === "function") {
      this.plugin.syncAllPdfReaderThemes();
    } else {
      this.applyReaderThemeClass();
      this.syncDarkModeOnPages();
    }
    if (this._aaPopoverEl) {
      this._aaPopoverEl.querySelectorAll(".tzs-pdf-theme-swatch").forEach((sw) => {
        sw.toggleClass("is-active", sw.dataset.themeId === mode);
      });
    }
  }

  setActiveTool(toolId) {
    const allowed = ["pointer", "highlight", "underline", "note", "image"];
    const next = allowed.includes(toolId) ? toolId : "pointer";
    this._activeTool = next;
    Object.keys(this._toolBtns).forEach((k) => {
      if (this._toolBtns[k]) this._toolBtns[k].toggleClass("is-active-toggle", k === next);
    });
    if (next === "image") {
      this.setCropMode(true);
    } else {
      if (this._cropMode) this.setCropMode(false);
      if (this._scrollEl) this._scrollEl.toggleClass("is-note-cursor", next === "note");
    }
    this._renderedPages.forEach((entry) => {
      if (entry.cropLayerEl) entry.cropLayerEl.toggleClass("is-note-active", next === "note");
    });
    if (next === "highlight" || next === "underline") {
      this._popoverType = next;
    }
  }

  openToolColorMenu(ev) {
    const menu = new Menu();
    const palette = this.plugin.getActivePalette();
    for (let i = 0; i < palette.length; i++) {
      const sl = palette[i];
      menu.addItem((item) => {
        item.setTitle("● " + sl.name + (sl.label ? " — " + sl.label : ""));
        if (typeof item.setChecked === "function") {
          item.setChecked(core.normalizeHex(this._toolColor, "") === core.normalizeHex(sl.hex, "#"));
        }
        item.onClick(() => {
          this._toolColor = sl.hex;
          if (this._colorSwatchEl) this._colorSwatchEl.style.backgroundColor = sl.hex;
        });
      });
    }
    const anchorBtn = ev && ev.currentTarget ? ev.currentTarget : null;
    if (typeof this.plugin.shouldSuppressMenuReopen === "function" && this.plugin.shouldSuppressMenuReopen(anchorBtn)) return;
    if (typeof this.plugin.showMenu === "function") {
      this.plugin.showMenu(menu, ev, anchorBtn);
    } else if (ev && typeof menu.showAtMouseEvent === "function") {
      menu.showAtMouseEvent(ev);
    } else if (anchorBtn) {
      const r = anchorBtn.getBoundingClientRect();
      menu.showAtPosition({ x: r.left, y: r.bottom + 4 });
    }
  }

  runSuiteCommand(cmdIds, fallbackLabel) {
    const cmds = (this.app && this.app.commands && this.app.commands.commands) || {};
    for (let i = 0; i < cmdIds.length; i++) {
      if (cmds[cmdIds[i]] && typeof this.app.commands.executeCommandById === "function") {
        this.app.commands.executeCommandById(cmdIds[i]);
        return true;
      }
    }
    new Notice(fallbackLabel + " command is unavailable.");
    return false;
  }

  toggleAaPopover() {
    if (this._aaPopoverEl) {
      this.dismissAaPopover();
      return;
    }
    const doc = getDoc(this._rootEl);
    if (!doc || !this._aaBtnEl) return;
    const pop = doc.createElement("div");
    pop.className = "tzs-pdf-aa-popover";
    const effTheme = this.plugin.getEffectiveTheme(doc);
    if (this.plugin.settings.themeMode === "oled-dark") pop.dataset.tzsTheme = "oled";
    else if (this.plugin.settings.themeMode === "light" || effTheme === "light") pop.dataset.tzsTheme = "light";

    pop.createDiv({ cls: "tzs-pdf-aa-label", text: "Reader Theme" });
    const themeRow = pop.createDiv({ cls: "tzs-pdf-aa-themes" });
    const themes = [
      { id: "auto", label: "Auto (Follow Obsidian)", bg: "linear-gradient(135deg, #ffffff 50%, #1e242c 50%)", fg: "#94a3b8" },
      { id: "original", label: "Original", bg: "#ffffff", fg: "#1e293b" },
      { id: "snow", label: "Snow", bg: "#ECEFF4", fg: "#3B4252" },
      { id: "sepia", label: "Sepia", bg: "#F4ECD8", fg: "#5B4636" },
      { id: "dark", label: "Dark", bg: "#2E3440", fg: "#D8DEE9" },
      { id: "black", label: "Black", bg: "#000000", fg: "#FFFFFF" },
    ];
    const curMode = this.plugin.settings.pdfReaderTheme || "auto";
    for (let i = 0; i < themes.length; i++) {
      const th = themes[i];
      const sw = themeRow.createEl("button", { type: "button", cls: "tzs-pdf-theme-swatch" });
      sw.dataset.themeId = th.id;
      sw.style.background = th.bg;
      sw.style.color = th.fg;
      sw.textContent = "Aa";
      if (curMode === th.id) {
        sw.addClass("is-active");
      }
      setTip(sw, th.label);
      sw.addEventListener("click", () => this.setReaderTheme(th.id));
    }

    pop.createDiv({ cls: "tzs-pdf-aa-label", text: "Zoom Level" });
    const zRow = pop.createDiv({ cls: "tzs-pdf-aa-row" });
    this._aaZoomValEl = zRow.createSpan({ cls: "tzs-muted tzs-pdf-aa-fsval", text: Math.round((this._scale || 1) * 100) + "%" });
    const zReset = zRow.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Reset 100%" });
    zReset.addEventListener("click", () => {
      this.setZoom(1.0, false);
      if (this._aaZoomValEl) this._aaZoomValEl.textContent = "100%";
    });

    const modeRow = pop.createDiv({ cls: "tzs-pdf-aa-row" });
    const rmBtn = modeRow.createEl("button", {
      type: "button",
      cls: "tzs-btn tzs-cc-mini-btn" + (this._readingMode ? " is-active-toggle" : ""),
      text: this._readingMode ? "Exit Reading Mode" : "Reading Mode",
    });
    rmBtn.addEventListener("click", () => {
      this.toggleReadingMode(!this._readingMode);
      rmBtn.textContent = this._readingMode ? "Exit Reading Mode" : "Reading Mode";
      rmBtn.toggleClass("is-active-toggle", this._readingMode);
    });

    pop.createDiv({ cls: "tzs-pdf-aa-label", text: "Reading Font Size" });
    const fsRow = pop.createDiv({ cls: "tzs-pdf-aa-row" });
    const fsVal = fsRow.createSpan({ cls: "tzs-muted tzs-pdf-aa-fsval", text: (Number(this.plugin.settings.pdfReaderFontSize) || 100) + "%" });
    const bumpFs = async (delta) => {
      const next = Math.max(80, Math.min(160, (Number(this.plugin.settings.pdfReaderFontSize) || 100) + delta));
      this.plugin.settings.pdfReaderFontSize = next;
      fsVal.textContent = next + "%";
      if (this._readingStageEl) this._readingStageEl.style.fontSize = next + "%";
      await this.plugin.saveSettings();
    };
    const fsDown = fsRow.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "A−" });
    const fsUp = fsRow.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "A+" });
    fsRow.insertBefore(fsDown, fsVal);
    fsDown.addEventListener("click", () => bumpFs(-10));
    fsUp.addEventListener("click", () => bumpFs(10));

    const sideRow = pop.createDiv({ cls: "tzs-pdf-aa-row" });
    const pdfDocked = this.plugin.isPdfAnnotationsDockedInSidebar();
    const pdfVisible = pdfDocked && typeof this.plugin.isPdfAnnotationsVisibleInSidebar === "function"
      ? this.plugin.isPdfAnnotationsVisibleInSidebar()
      : pdfDocked;
    const dockBtn = sideRow.createEl("button", {
      type: "button",
      cls: "tzs-btn tzs-cc-mini-btn",
      text: !pdfDocked ? "Dock Sidebar Left" : pdfVisible ? "Move Sidebar Inline" : "Reveal Left Sidebar",
    });
    dockBtn.addEventListener("click", () => {
      if (pdfDocked && pdfVisible) this.plugin.undockPdfAnnotationsToInline();
      else this.plugin.dockPdfAnnotationsToLeftSidebar();
      this.dismissAaPopover();
    });

    doc.body.appendChild(pop);
    const btnRect = this._aaBtnEl.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    const winW = (doc.defaultView && doc.defaultView.innerWidth) || 1200;
    const winH = (doc.defaultView && doc.defaultView.innerHeight) || 800;
    const left = Math.max(10, Math.min(winW - popRect.width - 10, btnRect.right - popRect.width));
    const top = Math.max(10, Math.min(winH - popRect.height - 10, btnRect.bottom + 6));
    pop.style.left = Math.round(left) + "px";
    pop.style.top = Math.round(top) + "px";
    this._aaPopoverEl = pop;
  }

  dismissAaPopover() {
    this._aaZoomValEl = null;
    if (this._aaPopoverEl) {
      this._aaPopoverEl.remove();
      this._aaPopoverEl = null;
    }
  }

  async toggleReadingMode(on) {
    this._readingMode = Boolean(on);
    if (this._readingModeBtnEl) this._readingModeBtnEl.toggleClass("is-active-toggle", this._readingMode);
    if (this._stageEl) this._stageEl.toggleClass("is-hidden", this._readingMode);
    if (this._readingStageEl) {
      this._readingStageEl.toggleClass("is-hidden", !this._readingMode);
      this._readingStageEl.toggleClass("is-uv-on", Boolean(this._uvModeEnabled));
    }
    if (this._readingMode) {
      this.dismissPopover();
      await this.renderReadingModePages(Math.max(this._currentPage, 1), true);
    }
  }

  renderReadingModeParagraphContent(pEl, paraText, pageNum, uvBundle) {
    const doc = getDoc(pEl);
    while (pEl.firstChild) pEl.removeChild(pEl.firstChild);
    pEl.textContent = "";
    if (!this._uvModeEnabled || !uvBundle || !guideUi || !guideUi.pipeCore || !doc) {
      pEl.textContent = paraText;
      return;
    }
    const segRes = guideUi.pipeCore.segmentTextForUvSkim(paraText, {
      uvEnabled: true,
      channels: uvBundle.channels,
      terms: uvBundle.terms,
      mode: "article",
    });
    const segs = Array.isArray(segRes.segments) ? segRes.segments : [];
    if (!segs.length) {
      pEl.textContent = paraText;
      return;
    }
    for (let si = 0; si < segs.length; si++) {
      const seg = segs[si];
      if (!seg || !seg.text) continue;
      const sp = doc.createElement("span");
      if (seg.kind === "plain") {
        sp.className = "aa-uv-plain";
      } else {
        sp.className = "aa-uv-tok is-uv-" + seg.kind;
        sp.setAttribute("data-uv-page", String(pageNum));
        if (seg.termId) sp.setAttribute("data-uv-term-id", seg.termId);
      }
      sp.textContent = seg.text;
      pEl.appendChild(sp);
    }
  }

  repaintLoadedReadingModePages() {
    if (!this._readingStageEl) return;
    this._readingStageEl.toggleClass("is-uv-on", Boolean(this._uvModeEnabled));
    const pageSecs =
      typeof this._readingStageEl.querySelectorAll === "function"
        ? this._readingStageEl.querySelectorAll(".tzs-pdf-reading-page")
        : (this._readingStageEl.children || []).filter((c) => c.hasClass && c.hasClass("tzs-pdf-reading-page"));
    const uvBundle = this._uvModeEnabled ? this.resolveActiveUvTermsAndState() : null;
    for (let i = 0; i < pageSecs.length; i++) {
      const sec = pageSecs[i];
      const pNum = parseInt((sec.dataset && sec.dataset.pageNum) || "0", 10) || i + 1;
      const paras = this._readingPagesCache.get(pNum);
      const pNodes =
        typeof sec.querySelectorAll === "function"
          ? sec.querySelectorAll("p")
          : (sec.children || []).filter((c) => String(c.tagName || "").toUpperCase() === "P");
      if (!Array.isArray(paras) || !pNodes.length) continue;
      for (let pi = 0; pi < pNodes.length && pi < paras.length; pi++) {
        this.renderReadingModeParagraphContent(pNodes[pi], paras[pi], pNum, uvBundle);
      }
    }
  }

  async renderReadingModePages(startPage, reset) {
    if (!this._readingStageEl || !this._pdfDoc) return;
    const doc = getDoc(this._readingStageEl);
    this._readingStageEl.toggleClass("is-uv-on", Boolean(this._uvModeEnabled));
    if (reset) {
      this._readingStageEl.empty();
      this._readingLoadedMaxPage = Math.max(0, startPage - 1);
    }
    const oldMore = typeof this._readingStageEl.querySelector === "function"
      ? this._readingStageEl.querySelector(".tzs-pdf-reading-more")
      : null;
    if (oldMore && typeof oldMore.remove === "function") oldMore.remove();

    const from = Math.max(1, reset ? startPage : this._readingLoadedMaxPage + 1);
    const to = Math.min(this._numPages || 1, from + 7);
    const wrap = this._readingStageEl;
    const uvBundle = this._uvModeEnabled ? this.resolveActiveUvTermsAndState() : null;
    for (let p = from; p <= to; p++) {
      try {
        let paras = this._readingPagesCache.get(p);
        if (!paras) {
          const page = await this._pdfDoc.getPage(p);
          const tc = await page.getTextContent();
          paras = core.extractReflowParagraphsFromTextItems(tc && tc.items);
          this._readingPagesCache.set(p, paras);
        }
        const sec = wrap.createDiv({ cls: "tzs-pdf-reading-page" });
        if (sec.dataset) sec.dataset.pageNum = String(p);
        sec.setAttribute("data-page-num", String(p));
        sec.createDiv({ cls: "tzs-pdf-reading-page-head", text: "Page " + p });
        if (!paras.length) {
          sec.createDiv({ cls: "tzs-muted", text: "(No selectable text found on this page.)" });
        } else {
          for (let i = 0; i < paras.length; i++) {
            const pEl = doc.createElement("p");
            this.renderReadingModeParagraphContent(pEl, paras[i], p, uvBundle);
            sec.appendChild(pEl);
          }
        }
        this._readingLoadedMaxPage = p;
      } catch (_err) {}
    }
    if (this._readingLoadedMaxPage < (this._numPages || 0)) {
      const moreBtn = wrap.createEl("button", {
        type: "button",
        cls: "tzs-btn tzs-pdf-reading-more",
        text: "Load next pages (" + (this._readingLoadedMaxPage + 1) + "–" + Math.min(this._numPages, this._readingLoadedMaxPage + 8) + " of " + this._numPages + ")",
      });
      moreBtn.addEventListener("click", () => this.renderReadingModePages(this._readingLoadedMaxPage + 1, false));
    }
  }

  buildTtsBarContents(bar) {
    bar.empty();
    const prevP = bar.createEl("button", { type: "button", cls: "tzs-pdf-tb-icon" });
    applyIcon(prevP, "skip-back", "⏮");
    setTip(prevP, "Read previous page");
    prevP.addEventListener("click", () => this.speakPage(Math.max(1, this._ttsPage - 1)));

    this._ttsPlayBtnEl = bar.createEl("button", { type: "button", cls: "tzs-btn is-primary tzs-cc-mini-btn", text: "Play" });
    this._ttsPlayBtnEl.addEventListener("click", () => this.toggleTtsPlayPause());

    const stopBtn = bar.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Stop" });
    stopBtn.addEventListener("click", () => this.stopTts());

    const nextP = bar.createEl("button", { type: "button", cls: "tzs-pdf-tb-icon" });
    applyIcon(nextP, "skip-forward", "⏭");
    setTip(nextP, "Read next page");
    nextP.addEventListener("click", () => this.speakPage(Math.min(this._numPages || 1, this._ttsPage + 1)));

    const rates = [0.75, 1.0, 1.25, 1.5, 2.0];
    const rateBtn = bar.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: this._ttsRate + "×" });
    setTip(rateBtn, "Cycle reading speed");
    rateBtn.addEventListener("click", () => {
      const idx = rates.indexOf(this._ttsRate);
      this._ttsRate = rates[(idx + 1) % rates.length];
      rateBtn.textContent = this._ttsRate + "×";
      if (this._ttsPlaying) this.speakPage(this._ttsPage);
    });

    this._ttsStatusEl = bar.createSpan({ cls: "tzs-muted tzs-pdf-tts-status", text: "Ready" });
    const closeBtn = bar.createEl("button", { type: "button", cls: "tzs-pdf-tb-icon", text: "×" });
    setTip(closeBtn, "Close Read Aloud bar");
    closeBtn.addEventListener("click", () => this.toggleTtsBar(false));
  }

  toggleTtsBar(open) {
    this._ttsOpen = Boolean(open);
    if (this._ttsBtnEl) this._ttsBtnEl.toggleClass("is-active-toggle", this._ttsOpen);
    if (this._ttsBarEl) this._ttsBarEl.toggleClass("is-hidden", !this._ttsOpen);
    if (this._ttsOpen) {
      this._ttsPage = this._currentPage || 1;
      if (this._ttsStatusEl) this._ttsStatusEl.textContent = "Page " + this._ttsPage + " of " + (this._numPages || 1);
    } else {
      this.stopTts();
    }
  }

  getSpeechSynth() {
    const doc = getDoc(this._rootEl);
    const win = (doc && doc.defaultView) || (typeof window !== "undefined" ? window : null);
    return (win && win.speechSynthesis) || null;
  }

  stopTts() {
    const synth = this.getSpeechSynth();
    if (synth && typeof synth.cancel === "function") {
      try { synth.cancel(); } catch (_err) {}
    }
    this._ttsPlaying = false;
    this._ttsPaused = false;
    if (this._ttsPlayBtnEl) this._ttsPlayBtnEl.textContent = "Play";
    if (this._ttsStatusEl) this._ttsStatusEl.textContent = "Stopped";
  }

  toggleTtsPlayPause() {
    const synth = this.getSpeechSynth();
    if (!synth) {
      new Notice("Text-to-speech (speechSynthesis) is unavailable in this environment.");
      return;
    }
    if (this._ttsPlaying && !this._ttsPaused && typeof synth.pause === "function") {
      synth.pause();
      this._ttsPaused = true;
      if (this._ttsPlayBtnEl) this._ttsPlayBtnEl.textContent = "Resume";
      if (this._ttsStatusEl) this._ttsStatusEl.textContent = "Paused · Page " + this._ttsPage;
      return;
    }
    if (this._ttsPlaying && this._ttsPaused && typeof synth.resume === "function") {
      synth.resume();
      this._ttsPaused = false;
      if (this._ttsPlayBtnEl) this._ttsPlayBtnEl.textContent = "Pause";
      if (this._ttsStatusEl) this._ttsStatusEl.textContent = "Reading page " + this._ttsPage + " of " + (this._numPages || 1);
      return;
    }
    this.speakPage(this._ttsPage || this._currentPage || 1);
  }

  async speakPage(pageNum) {
    const synth = this.getSpeechSynth();
    if (!synth || !this._pdfDoc) {
      new Notice("Text-to-speech is unavailable.");
      return;
    }
    const clamped = Math.max(1, Math.min(this._numPages || 1, Number(pageNum) || 1));
    this._ttsPage = clamped;
    this.stopTts();
    try {
      const page = await this._pdfDoc.getPage(clamped);
      const tc = await page.getTextContent();
      const paras = core.extractReflowParagraphsFromTextItems(tc && tc.items);
      const text = paras.join(" ").trim();
      if (!text) {
        if (this._ttsStatusEl) this._ttsStatusEl.textContent = "No text on page " + clamped;
        return;
      }
      const doc = getDoc(this._rootEl);
      const win = (doc && doc.defaultView) || (typeof window !== "undefined" ? window : null);
      const Utter = (win && win.SpeechSynthesisUtterance) || (typeof SpeechSynthesisUtterance !== "undefined" ? SpeechSynthesisUtterance : null);
      if (!Utter) {
        new Notice("SpeechSynthesisUtterance is unavailable.");
        return;
      }
      const utt = new Utter(text);
      utt.rate = this._ttsRate || 1.0;
      utt.onend = () => {
        if (!this._ttsPlaying) return;
        if (this._ttsPage < (this._numPages || 1)) {
          this.speakPage(this._ttsPage + 1);
        } else {
          this.stopTts();
        }
      };
      this._ttsPlaying = true;
      this._ttsPaused = false;
      if (this._ttsPlayBtnEl) this._ttsPlayBtnEl.textContent = "Pause";
      if (this._ttsStatusEl) this._ttsStatusEl.textContent = "Reading page " + clamped + " of " + (this._numPages || 1);
      synth.speak(utt);
    } catch (_err) {
      this.stopTts();
    }
  }

  navigateBack() {
    if (!this._navHistory.length) return;
    const prevPage = this._navHistory.pop();
    if (this._navBackBtnEl) this._navBackBtnEl.disabled = this._navHistory.length === 0;
    this.scrollToPage(prevPage, true, { recordHistory: false });
  }

  syncDarkButton() {
    if (!this._darkBtnEl) return;
    const doc = getDoc(this._darkBtnEl);
    const invert = this.plugin.shouldInvertPdf(doc);
    applyIcon(this._darkBtnEl, invert ? "moon" : "sun", invert ? "☾" : "☀");
    setTip(
      this._darkBtnEl,
      invert
        ? "Dark PDF Mode ON — click for Light/Original paper (remembered for future PDFs)"
        : "Light/Original PDF paper — click for Dark PDF Mode (remembered for future PDFs)"
    );
    this._darkBtnEl.toggleClass("is-active-toggle", invert);
  }

  syncDarkModeOnPages() {
    this.syncDarkButton();
    this.syncUvCssVariables();
    const doc = getDoc(this._rootEl);
    const invert = this.plugin.shouldInvertPdf(doc);
    this._renderedPages.forEach((entry) => {
      if (entry.canvas) entry.canvas.toggleClass("is-dark-pdf", invert);
      if (entry.annotLayer) entry.annotLayer.toggleClass("is-dark-blend", invert);
    });
    const docs = new Set([doc]);
    const annLeaves = this.app.workspace.getLeavesOfType(PDF_ANNOTATIONS_VIEW_TYPE);
    for (let i = 0; i < annLeaves.length; i++) {
      const ad = getDoc(annLeaves[i].view && annLeaves[i].view.contentEl);
      if (ad) docs.add(ad);
    }
    docs.forEach((d) => {
      if (!d) return;
      d.querySelectorAll(".tzs-pdf-thumb-img").forEach((img) => img.classList.toggle("is-dark-pdf", invert));
      d.querySelectorAll(".tzs-pdf-thumb-overlay").forEach((ov) => ov.classList.toggle("is-dark-blend", invert));
    });
  }

  syncZoomButtons() {
    const pct = Math.round((this._scale || 1) * 100) + "%";
    if (this._zoomBtnEl) this._zoomBtnEl.textContent = pct;
    if (this._aaZoomValEl && this._aaZoomValEl.isConnected) this._aaZoomValEl.textContent = pct;
    if (this._fitBtnEl) {
      this._fitBtnEl.toggleClass("is-active-toggle", Boolean(this.state.fitWidth));
      setTip(this._fitBtnEl, "Fit page width to pane (" + pct + ")");
    }
  }

  setCropMode(on) {
    this._cropMode = Boolean(on);
    if (!this._cropMode && this._activeTool === "image") {
      this._activeTool = "pointer";
    }
    if (this._cropBtnEl) this._cropBtnEl.toggleClass("is-active-toggle", this._cropMode);
    if (this._scrollEl) this._scrollEl.toggleClass("is-crop-cursor", this._cropMode);
    this._renderedPages.forEach((entry) => {
      if (entry.cropLayerEl) entry.cropLayerEl.toggleClass("is-active", this._cropMode);
    });
    if (this._cropMode) {
      this.dismissPopover();
      new Notice("Area Crop active: drag a rectangle on any PDF page (Esc to cancel).");
    }
  }

  syncDemoBanner() {
    if (!this._demoBannerEl) return;
    const isDemo = this.state && this.state.vaultPath === "_ZotDesk_Demo/Demo_Scholarly_Article.pdf";
    this._demoBannerEl.toggleClass("is-hidden", !isDemo);
    this._demoBannerEl.empty();
    if (!isDemo) return;
    this._demoBannerEl.createSpan({
      cls: "tzs-pdf-demo-txt",
      text: "🧪 Interactive PDF Sandbox — Select text (Alt+1..9), click highlights to recolor/drag, or try Area Crop (Alt+4).",
    });
    const clearBtn = this._demoBannerEl.createEl("button", {
      type: "button",
      cls: "tzs-btn tzs-cc-mini-btn",
      text: "Clear Demo",
    });
    clearBtn.addEventListener("click", () => {
      if (this.plugin && typeof this.plugin.clearSandboxPdfDemo === "function") {
        this.plugin.clearSandboxPdfDemo().catch(() => {});
      }
    });
  }

  async loadAndRenderDocument() {
    this.syncDemoBanner();
    const seq = ++this._loadSeq;
    this.disconnectObservers();
    this.destroyRenderedPages();
    this.dismissPopover();
    this._outline = null;
    this._outlineLoaded = false;
    this._pagesTextCache = null;
    this._readingPagesCache.clear();
    this._uvDocMatches = [];
    this._uvPageChannelMap.clear();
    this._uvActiveHitIdx = -1;
    this.renderUvTickRail();
    this._thumbCache.clear();
    this._findMatches = [];
    this._findIdx = -1;
    if (this._mediaBlobUrl) {
      try { URL.revokeObjectURL(this._mediaBlobUrl); } catch (_err) {}
      this._mediaBlobUrl = null;
    }
    this._flashTargetPos = null;
    this._pdfDoc = null;
    if (this._scannedPdfBannerEl) {
      this._scannedPdfBannerEl.empty();
      this._scannedPdfBannerEl.addClass("is-hidden");
    }
    if (this._stageEl) {
      this._stageEl.empty();
      this._stageEl.createDiv({ cls: "tzs-empty", text: "Loading attachment binary…" });
    }

    const nameCheck = String(this.state.filename || this.state.vaultPath || this.state.title || "").toLowerCase();
    const ctCheck = String(this.state.contentType || "").toLowerCase();
    const isLikelyImage = this.state.mediaKind === "image"
      || ctCheck.startsWith("image/")
      || /\.(svg|png|jpe?g|webp|gif)$/i.test(nameCheck);

    const cacheKey = this.getScopeKey();
    if (isLikelyImage) {
      const buf = await this.plugin.resolveAttachmentBinary({
        vaultPath: this.state.vaultPath,
        libraryScope: this.state.libraryScope,
        attachmentKey: this.state.attachmentKey,
        filename: this.state.filename,
        contentType: this.state.contentType || "image/svg+xml",
      });
      if (seq !== this._loadSeq) return;
      if (!buf) {
        if (this._stageEl) {
          this._stageEl.empty();
          this._stageEl.createDiv({ cls: "tzs-empty", text: "Image/SVG unavailable locally. Ensure Zotero Desktop is running or check storage path." });
        }
        return;
      }
      this.renderImageTab(buf, nameCheck, ctCheck);
      return;
    }

    let pdfDoc = this.plugin.pdfDocCache.has(cacheKey)
      ? await this.plugin.getOrLoadPdfDoc(cacheKey, null)
      : null;
    if (seq !== this._loadSeq) return;
    if (!pdfDoc) {
      const buf = await this.plugin.resolveAttachmentBinary({
        vaultPath: this.state.vaultPath,
        libraryScope: this.state.libraryScope,
        attachmentKey: this.state.attachmentKey,
        filename: this.state.filename,
        contentType: "application/pdf",
      });
      if (seq !== this._loadSeq) return;
      if (!buf) {
        if (this._stageEl) {
          this._stageEl.empty();
          this._stageEl.createDiv({ cls: "tzs-empty", text: "PDF unavailable locally. Ensure Zotero Desktop is running or check Zotero storage path in settings." });
        }
        return;
      }
      // Sniff magic bytes in case an SVG/image attachment was passed without mediaKind
      const headBytes = new Uint8Array(buf.slice(0, Math.min(256, buf.byteLength)));
      let headAscii = "";
      for (let hi = 0; hi < headBytes.length; hi++) headAscii += String.fromCharCode(headBytes[hi]);
      const isSvgBytes = /^\s*(?:<\?xml[^>]*>\s*)?<svg[\s>]/i.test(headAscii);
      const isPngBytes = headBytes.length >= 4 && headBytes[0] === 0x89 && headBytes[1] === 0x50 && headBytes[2] === 0x4e && headBytes[3] === 0x47;
      const isJpgBytes = headBytes.length >= 2 && headBytes[0] === 0xff && headBytes[1] === 0xd8;
      if (isSvgBytes || isPngBytes || isJpgBytes) {
        const mime = isSvgBytes ? "image/svg+xml" : (isPngBytes ? "image/png" : "image/jpeg");
        this.renderImageTab(buf, nameCheck, mime);
        return;
      }
      pdfDoc = await this.plugin.getOrLoadPdfDoc(cacheKey, buf);
    }
    if (seq !== this._loadSeq || !pdfDoc) return;

    this._pdfjs = await loadPdfJs();
    if (seq !== this._loadSeq) return;
    this._pdfDoc = pdfDoc;
    if (this._rootEl) this._rootEl.removeClass("is-image-tab");
    this._loadedIdentity = this.getIdentityKey(this.state);
    this._numPages = pdfDoc.numPages || 1;
    if (this._pageTotalEl) this._pageTotalEl.textContent = "/ " + this._numPages;
    if (this._pageInputEl) this._pageInputEl.max = String(this._numPages);

    const p1 = await pdfDoc.getPage(1);
    if (seq !== this._loadSeq) return;
    const baseVp = p1.getViewport({ scale: 1.0 });
    this._baseWidth = Math.max(200, baseVp.width || 612);
    this._baseHeight = Math.max(200, baseVp.height || 792);
    if (typeof p1.cleanup === "function") {
      try { p1.cleanup(); } catch (_err) {}
    }

    this._scale = this.computeTargetScale();
    this._annDisplayLimit = ANN_PAGE_SIZE;
    this.syncZoomButtons();
    this.refreshAnnotationsData();
    this.buildPageShells();
    this.setupObservers();
    this.renderSidebar();

    const startPage = Math.max(1, Math.min(this._numPages, parseInt(this.state.page, 10) || 1));
    await this.jumpToTarget(startPage, this.state.annotationKey || "", this.state.targetPosition || null);
    void this.probeScannedPdfTextLayer(seq);
    if (this._uvModeEnabled) {
      void this.scanDocumentUvMatches();
    }
  }

  async probeScannedPdfTextLayer(expectedSeq) {
    if (!this._pdfDoc) return false;
    if (expectedSeq !== undefined && expectedSeq !== this._loadSeq) return false;
    const totalPages = Math.max(1, Number(this._numPages || this._pdfDoc.numPages) || 1);
    const samplePages = Math.min(totalPages, 4);
    let extractedCharCount = 0;
    try {
      for (let p = 1; p <= samplePages; p++) {
        if (expectedSeq !== undefined && expectedSeq !== this._loadSeq) return false;
        const page = await this._pdfDoc.getPage(p);
        const tc = page && typeof page.getTextContent === "function" ? await page.getTextContent() : null;
        const items = (tc && Array.isArray(tc.items) && tc.items) || [];
        for (let i = 0; i < items.length; i++) {
          const str = String((items[i] && items[i].str) || "").replace(/\s+/g, "");
          extractedCharCount += str.length;
        }
      }
    } catch (_probeErr) {
      return false;
    }
    if (expectedSeq !== undefined && expectedSeq !== this._loadSeq) return false;
    const isScanned = sentinel.isLikelyScannedImageOnlyPdf({
      pageCount: totalPages,
      extractedCharCount,
    });
    if (this.plugin && typeof this.plugin.recordProbedScannedPdfState === "function") {
      this.plugin.recordProbedScannedPdfState(this.state, {
        isScanned,
        pageCount: totalPages,
        extractedCharCount,
      });
    }
    this.syncScannedPdfBanner(isScanned, {
      pageCount: totalPages,
      extractedCharCount,
    });
    return isScanned;
  }

  syncScannedPdfBanner(isScanned) {
    if (!this._scannedPdfBannerEl) return;
    this._scannedPdfBannerEl.empty();
    const idKey = this.getIdentityKey();
    if (!isScanned || (idKey && this._scannedPdfDismissedKey === idKey)) {
      this._scannedPdfBannerEl.addClass("is-hidden");
      return;
    }
    this._scannedPdfBannerEl.removeClass("is-hidden");

    const leftCopy = this._scannedPdfBannerEl.createDiv({ cls: "tzs-pdf-scanned-banner-copy" });
    leftCopy.createSpan({ cls: "tzs-pdf-scanned-led", attr: { "aria-hidden": "true" } });
    leftCopy.createSpan({
      cls: "tzs-pdf-scanned-msg",
      text: "⚠ Scanned / Image-Only PDF Detected (No Selectable Text Layer)",
    });

    const rightActs = this._scannedPdfBannerEl.createDiv({ cls: "tzs-btn-row tzs-pdf-scanned-banner-acts" });
    const ocrBtn = rightActs.createEl("button", {
      type: "button",
      cls: "tzs-btn tzs-cc-mini-btn tzs-pdf-ocr-inplace-btn",
      text: this._ocrInFlight ? "Running OCR…" : "🔍 OCR In-Place (ocrmypdf)",
    });
    ocrBtn.disabled = Boolean(this._ocrInFlight);
    setTip(
      ocrBtn,
      this.state.vaultPath
        ? "Run local ocrmypdf --skip-text in-place with .bak backup (keeps file path & links 100% intact)"
        : "Run in-place ocrmypdf via Zotero Bridge (keeps Zotero attachmentKey & links 100% intact)"
    );
    ocrBtn.addEventListener("click", async () => {
      if (this._ocrInFlight || !this.plugin) return;
      this._ocrInFlight = true;
      ocrBtn.disabled = true;
      ocrBtn.textContent = "Running OCR…";
      try {
        const res = this.state.vaultPath
          ? await this.plugin.ocrVaultPdfInPlaceDesktop(this.state.vaultPath, { sourceEl: ocrBtn })
          : await this.plugin.ocrAttachmentInPlaceViaBridge(this.state, { sourceEl: ocrBtn });
        if (res && res.ok) {
          this._scannedPdfDismissedKey = "";
          await this.loadAndRenderDocument();
          return;
        }
      } finally {
        this._ocrInFlight = false;
        if (ocrBtn.isConnected) {
          ocrBtn.disabled = false;
          ocrBtn.textContent = "🔍 OCR In-Place (ocrmypdf)";
        }
      }
    });

    const visionBtn = rightActs.createEl("button", {
      type: "button",
      cls: "tzs-btn tzs-cc-mini-btn tzs-pdf-vision-triage-btn",
      text: "🧠 Vision Triage (L2)",
    });
    setTip(visionBtn, "Forward scanned PDF to Layer 2 Taxonomy Triage Vision mode");
    visionBtn.addEventListener("click", () => {
      if (this.plugin && typeof this.plugin.launchVisionTriageForPdfSpec === "function") {
        void this.plugin.launchVisionTriageForPdfSpec(this.state, visionBtn);
      }
    });

    const dismissBtn = rightActs.createEl("button", {
      type: "button",
      cls: "tzs-btn tzs-cc-mini-btn tzs-pdf-scanned-dismiss-btn",
      text: "×",
      attr: { "aria-label": "Dismiss scanned PDF banner" },
    });
    dismissBtn.addEventListener("click", () => {
      this._scannedPdfDismissedKey = idKey || "__dismissed__";
      this._scannedPdfBannerEl.empty();
      this._scannedPdfBannerEl.addClass("is-hidden");
    });
  }

  renderImageTab(buf, nameCheck, ctCheck) {
    if (this._rootEl) this._rootEl.addClass("is-image-tab");
    let mime = ctCheck && ctCheck.startsWith("image/") ? ctCheck : "image/svg+xml";
    if (!ctCheck || !ctCheck.startsWith("image/")) {
      if (/\.png$/i.test(nameCheck)) mime = "image/png";
      else if (/\.jpe?g$/i.test(nameCheck)) mime = "image/jpeg";
      else if (/\.webp$/i.test(nameCheck)) mime = "image/webp";
      else if (/\.gif$/i.test(nameCheck)) mime = "image/gif";
    }
    this._mediaBlobUrl = URL.createObjectURL(new Blob([buf], { type: mime }));
    this._loadedIdentity = this.getIdentityKey(this.state);
    this._numPages = 1;
    if (this._pageTotalEl) this._pageTotalEl.textContent = "/ 1";
    if (this._pageInputEl) this._pageInputEl.value = "1";
    if (this._sidebarBodyEl) {
      this._sidebarBodyEl.empty();
      this._sidebarBodyEl.createDiv({ cls: "tzs-empty", text: "Visual Board / Image Tab — Use controls above the image to zoom or switch backdrop." });
    }
    const draw = () => {
      if (!this._stageEl) return;
      this._stageEl.empty();
      const wrap = this._stageEl.createDiv({ cls: "tzs-svg-tab-stage" + (this._mediaDarkBg ? "" : " is-light-backdrop") });
      const bar = wrap.createDiv({ cls: "tzs-svg-tab-bar" });
      const bOut = bar.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "−" });
      bOut.addEventListener("click", () => { this._mediaZoom = Math.max(0.25, Number(((this._mediaZoom || 1) - 0.25).toFixed(2))); draw(); });
      const bFit = bar.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Fit" });
      bFit.addEventListener("click", () => { this._mediaZoom = 0; draw(); });
      const b100 = bar.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "100%" });
      b100.addEventListener("click", () => { this._mediaZoom = 1.0; draw(); });
      const bIn = bar.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "+" });
      bIn.addEventListener("click", () => { this._mediaZoom = Math.min(4.0, Number(((this._mediaZoom || 1) + 0.25).toFixed(2))); draw(); });
      const bBg = bar.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: this._mediaDarkBg ? "Light BG" : "Dark BG" });
      bBg.addEventListener("click", () => { this._mediaDarkBg = !this._mediaDarkBg; draw(); });
      if (this.state.attachmentKey) {
        const bZot = bar.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Open in Zotero" });
        bZot.addEventListener("click", () => {
          const uri = core.buildZoteroUri("select", this.state.libraryScope || "users/0", this.state.attachmentKey);
          this.plugin.openZoteroTarget(uri);
        });
      }
      const canvasWrap = wrap.createDiv({ cls: "tzs-svg-tab-canvas" });
      const img = canvasWrap.createEl("img", { cls: "tzs-svg-tab-img" });
      img.src = this._mediaBlobUrl;
      img.alt = this.getDisplayText();
      if (!this._mediaZoom) {
        img.style.maxWidth = "100%";
        img.style.width = "auto";
        img.style.height = "auto";
      } else {
        const baseW = img.naturalWidth || 1200;
        img.style.width = Math.round(baseW * this._mediaZoom) + "px";
        img.style.maxWidth = "none";
        img.style.height = "auto";
      }
      if (this._mediaZoom === 1.0 && !img.naturalWidth) {
        img.addEventListener("load", () => {
          img.style.width = Math.round((img.naturalWidth || 1200) * this._mediaZoom) + "px";
        }, { once: true });
      }
    };
    draw();
  }

  computeTargetScale() {
    const rot = ((Number(this.state.rotation) || 0) % 360 + 360) % 360;
    const swapped = rot === 90 || rot === 270;
    const effBaseW = swapped ? (this._baseHeight || 792) : (this._baseWidth || 612);
    const effBaseH = swapped ? (this._baseWidth || 612) : (this._baseHeight || 792);
    if (this.state.fitPage) {
      const availW = this._scrollEl ? Math.max(320, this._scrollEl.clientWidth - 40) : 760;
      const availH = this._scrollEl ? Math.max(320, this._scrollEl.clientHeight - 36) : 820;
      const fitS = Math.min(availW / effBaseW, availH / effBaseH);
      return Math.max(0.4, Math.min(2.4, Number(fitS.toFixed(3))));
    }
    if (!this.state.fitWidth) return Math.max(0.5, Math.min(2.8, Number(this.state.zoom) || 1.0));
    const availW = this._scrollEl ? Math.max(320, this._scrollEl.clientWidth - 40) : 760;
    return Math.max(0.5, Math.min(2.4, Number((availW / effBaseW).toFixed(3))));
  }

  setZoom(nextScale, fitWidth) {
    this.state.fitWidth = Boolean(fitWidth);
    if (!fitWidth) this.state.fitPage = false;
    if (this._fitPageBtnEl) this._fitPageBtnEl.toggleClass("is-active-toggle", Boolean(this.state.fitPage));
    this.state.zoom = Math.max(0.5, Math.min(2.8, Number(nextScale) || 1.0));
    const targetScale = (this.state.fitWidth || this.state.fitPage) ? this.computeTargetScale() : this.state.zoom;
    this.applyScaleAndRebuild(targetScale);
    this.syncZoomButtons();
  }

  applyScaleAndRebuild(explicitScale) {
    if (!this._pdfDoc || !this._stageEl) return;
    this.dismissPopover();
    this.dismissAnnPopover();
    const anchorPage = this._currentPage || 1;
    const oldShell = this._pageShells[anchorPage - 1];
    const fracY = this._scrollEl && oldShell && oldShell.offsetHeight > 0
      ? Math.max(0, Math.min(1, (this._scrollEl.scrollTop - oldShell.offsetTop) / oldShell.offsetHeight))
      : 0;
    const fracX = this._scrollEl && this._scrollEl.scrollWidth > this._scrollEl.clientWidth
      ? (this._scrollEl.scrollLeft + this._scrollEl.clientWidth * 0.5) / this._scrollEl.scrollWidth
      : 0.5;
    const nextScale = explicitScale != null
      ? Math.max(0.5, Math.min(2.8, Number(explicitScale) || 1.0))
      : this.computeTargetScale();
    const minDelta = explicitScale != null ? 0.005 : 0.015;
    if (Math.abs(nextScale - this._scale) < minDelta && this._pageShells.length === this._numPages) return;
    this._scale = nextScale;
    this._renderEpoch = (this._renderEpoch || 0) + 1;
    this.syncZoomButtons();
    this.disconnectObservers();
    this.destroyRenderedPages();
    this.buildPageShells();
    this.setupObservers();
    const newShell = this._pageShells[anchorPage - 1];
    if (this._scrollEl && newShell) {
      this._scrollEl.scrollTop = Math.max(0, Math.round(newShell.offsetTop + fracY * newShell.offsetHeight));
      const newScrollW = this._scrollEl.scrollWidth;
      if (newScrollW > this._scrollEl.clientWidth) {
        this._scrollEl.scrollLeft = Math.max(0, Math.round(fracX * newScrollW - this._scrollEl.clientWidth * 0.5));
      }
      this._currentPage = anchorPage;
      this.state.page = anchorPage;
      if (this._pageInputEl) this._pageInputEl.value = String(anchorPage);
      this.renderPage(anchorPage);
      if (anchorPage - 1 >= 1) this.renderPage(anchorPage - 1);
      if (anchorPage + 1 <= this._numPages) this.renderPage(anchorPage + 1);
    } else {
      this.scrollToPage(anchorPage, true);
    }
  }

  buildPageShells() {
    if (!this._stageEl) return;
    this._stageEl.empty();
    this._pageShells = [];
    const rot = ((Number(this.state.rotation) || 0) % 360 + 360) % 360;
    const swapped = rot === 90 || rot === 270;
    const effBaseW = swapped ? (this._baseHeight || 792) : (this._baseWidth || 612);
    const effBaseH = swapped ? (this._baseWidth || 612) : (this._baseHeight || 792);
    const w = Math.round(effBaseW * this._scale);
    const h = Math.round(effBaseH * this._scale);
    for (let p = 1; p <= this._numPages; p++) {
      const shell = this._stageEl.createDiv({ cls: "tzs-pdf-page-shell" });
      shell.dataset.pageNum = String(p);
      shell.style.width = w + "px";
      shell.style.height = h + "px";
      shell.style.setProperty("--scale-factor", String(this._scale));
      shell.style.setProperty("--total-scale-factor", String(this._scale));
      shell.style.setProperty("--scale-round-x", "1px");
      shell.style.setProperty("--scale-round-y", "1px");
      shell.style.setProperty("--user-unit", "1");
      shell.createSpan({ cls: "tzs-pdf-page-badge", text: String(p) });
      this._pageShells.push(shell);
    }
  }

  setupObservers() {
    if (!this._scrollEl || !this._pageShells.length) return;
    const win = this._scrollEl.ownerDocument && this._scrollEl.ownerDocument.defaultView;
    const IO = (win && win.IntersectionObserver) || (typeof IntersectionObserver !== "undefined" ? IntersectionObserver : null);
    if (IO) {
      this._io = new IO((entries) => {
        for (let i = 0; i < entries.length; i++) {
          const e = entries[i];
          if (e.isIntersecting) {
            const p = parseInt(e.target.dataset.pageNum, 10);
            if (p >= 1) this.renderPage(p);
          }
        }
      }, { root: this._scrollEl, rootMargin: "600px 0px", threshold: 0.01 });
      for (let i = 0; i < this._pageShells.length; i++) this._io.observe(this._pageShells[i]);
    }
    const RO = (win && win.ResizeObserver) || (typeof ResizeObserver !== "undefined" ? ResizeObserver : null);
    if (RO) {
      this._ro = new RO(() => {
        if (!this.state.fitWidth || !this._pdfDoc) return;
        clearTimeout(this._resizeTimer);
        this._resizeTimer = setTimeout(() => this.applyScaleAndRebuild(), 180);
      });
      this._ro.observe(this._scrollEl);
    }
  }

  touchLru(pageNum) {
    const idx = this._renderOrder.indexOf(pageNum);
    if (idx !== -1) this._renderOrder.splice(idx, 1);
    this._renderOrder.push(pageNum);
    while (this._renderOrder.length > MAX_RENDERED_PAGES) {
      const oldest = this._renderOrder[0];
      if (oldest === this._currentPage) {
        this._renderOrder.shift();
        this._renderOrder.push(oldest);
        if (this._renderOrder[0] === oldest) break;
        continue;
      }
      this._renderOrder.shift();
      this.evictPage(oldest);
    }
  }

  evictPage(pageNum) {
    const entry = this._renderedPages.get(pageNum);
    if (!entry) return;
    if (entry.renderTask && typeof entry.renderTask.cancel === "function") {
      try { entry.renderTask.cancel(); } catch (_err) {}
    }
    if (entry.textLayer && typeof entry.textLayer.cancel === "function") {
      try { entry.textLayer.cancel(); } catch (_err) {}
    }
    if (entry.page && typeof entry.page.cleanup === "function") {
      try { entry.page.cleanup(); } catch (_err) {}
    }
    const shell = this._pageShells[pageNum - 1];
    if (shell) {
      shell.empty();
      shell.createSpan({ cls: "tzs-pdf-page-badge", text: String(pageNum) });
    }
    this._renderedPages.delete(pageNum);
  }

  async renderPage(pageNum) {
    if (!this._pdfDoc || pageNum < 1 || pageNum > this._numPages) return;
    if (this._renderedPages.has(pageNum)) {
      this.touchLru(pageNum);
      return;
    }
    const existingPromise = this._renderingPromises.get(pageNum);
    if (existingPromise) return existingPromise;
    const shell = this._pageShells[pageNum - 1];
    if (!shell || !shell.isConnected) return;

    const seq = this._loadSeq;
    const epoch = this._renderEpoch;
    const doc = getDoc(shell);
    const win = doc && doc.defaultView;
    const dpr = Math.min((win && win.devicePixelRatio) || 1, 2);

    const run = (async () => {
      try {
        const page = await this._pdfDoc.getPage(pageNum);
        if (seq !== this._loadSeq || epoch !== this._renderEpoch || !shell.isConnected) {
          if (typeof page.cleanup === "function") try { page.cleanup(); } catch (_err) {}
          return;
        }
        const rot = ((Number(this.state.rotation) || 0) % 360 + 360) % 360;
        const viewport = page.getViewport(rot ? { scale: this._scale, rotation: (Number(page.rotate || 0) + rot) % 360 } : { scale: this._scale });
        const cssW = Math.round(viewport.width);
        const cssH = Math.round(viewport.height);
        shell.style.width = cssW + "px";
        shell.style.height = cssH + "px";
        shell.style.setProperty("--scale-factor", String(this._scale));
        shell.style.setProperty("--total-scale-factor", String(this._scale));
        shell.style.setProperty("--scale-round-x", "1px");
        shell.style.setProperty("--scale-round-y", "1px");
        shell.style.setProperty("--user-unit", "1");

        shell.empty();
        const canvas = doc.createElement("canvas");
        canvas.className = "tzs-pdf-canvas";
        if (this.plugin.shouldInvertPdf(doc)) canvas.addClass("is-dark-pdf");
        canvas.width = Math.round(viewport.width * dpr);
        canvas.height = Math.round(viewport.height * dpr);
        canvas.style.width = cssW + "px";
        canvas.style.height = cssH + "px";
        shell.appendChild(canvas);

        const annotLayer = shell.createDiv({ cls: "tzs-pdf-annot-layer" });
        if (this.plugin.shouldInvertPdf(doc)) annotLayer.addClass("is-dark-blend");

        const uvLayerEl = shell.createDiv({ cls: "tzs-pdf-uv-layer" });
        const textLayerEl = shell.createDiv({ cls: "textLayer tzs-pdf-text-layer" });
        const cropLayerEl = shell.createDiv({ cls: "tzs-pdf-crop-layer" });
        if (this._cropMode) cropLayerEl.addClass("is-active");
        if (this._activeTool === "note") cropLayerEl.addClass("is-note-active");
        this.bindCropLayer(cropLayerEl, pageNum, viewport);

        shell.createSpan({ cls: "tzs-pdf-page-badge", text: String(pageNum) });

        ensurePopoutPdfJsAssetsSynced(doc);
        const isPopoutDoc = Boolean(
          doc && typeof window !== "undefined" && window.document && doc !== window.document
        );
        const rasterCanvas = isPopoutDoc ? window.document.createElement("canvas") : canvas;
        if (isPopoutDoc) {
          rasterCanvas.width = canvas.width;
          rasterCanvas.height = canvas.height;
        }
        const ctx = rasterCanvas.getContext("2d");
        const renderParams = { canvasContext: ctx, viewport };
        if (dpr !== 1) renderParams.transform = [dpr, 0, 0, dpr, 0, 0];
        const renderTask = page.render(renderParams);

        const entry = { page, viewport, renderTask, textLayer: null, canvas, annotLayer, uvLayerEl, textLayerEl, cropLayerEl };
        this._renderedPages.set(pageNum, entry);
        this.touchLru(pageNum);

        await renderTask.promise;
        if (isPopoutDoc) {
          try {
            ensurePopoutPdfJsAssetsSynced(doc);
            const destCtx = canvas.getContext("2d");
            if (destCtx) destCtx.drawImage(rasterCanvas, 0, 0);
          } finally {
            rasterCanvas.width = 0;
            rasterCanvas.height = 0;
          }
        }
        if (seq !== this._loadSeq || epoch !== this._renderEpoch || !shell.isConnected) return;

        // Paint Zotero + local annotation overlays immediately after canvas paints.
        this.paintPageAnnotations(pageNum);

        // Mount real PDF.js 5.3 TextLayer for native text selection & Ctrl+F highlights.
        if (this._pdfjs && typeof this._pdfjs.TextLayer === "function") {
          try {
            const textSource = typeof page.streamTextContent === "function"
              ? page.streamTextContent()
              : await page.getTextContent();
            if (seq !== this._loadSeq || epoch !== this._renderEpoch || !textLayerEl.isConnected) return;
            const tl = new this._pdfjs.TextLayer({
              textContentSource: textSource,
              container: textLayerEl,
              viewport,
            });
            entry.textLayer = tl;
            await tl.render();
            if (this._findOpen && this._findQuery) {
              this.highlightFindQueryOnPage(pageNum, this._findQuery);
            }
            if (this._uvModeEnabled) {
              this.paintPageUvSkimOverlays(pageNum);
            }
          } catch (_err) {
            // Non-fatal on scanned/image-only PDFs without embedded text streams.
          }
        } else if (this._uvModeEnabled) {
          this.paintPageUvSkimOverlays(pageNum);
        }
      } catch (_err) {
        // Render cancellation or unreadable page.
      } finally {
        if (this._renderingPromises.get(pageNum) === run) {
          this._renderingPromises.delete(pageNum);
        }
      }
    })();

    this._renderingPromises.set(pageNum, run);
    return run;
  }

  async placeStickyNoteAtEvent(ev, cropLayerEl, pageNum, viewport) {
    const rect = cropLayerEl.getBoundingClientRect();
    const px = Math.max(0, Math.min(rect.width, ev.clientX - rect.left));
    const py = Math.max(0, Math.min(rect.height, ev.clientY - rect.top));
    const pt = viewport.convertToPdfPoint(px, py);
    const pdfRect = [
      Math.round(pt[0] * 100) / 100,
      Math.round((pt[1] - 18) * 100) / 100,
      Math.round((pt[0] + 18) * 100) / 100,
      Math.round(pt[1] * 100) / 100,
    ];
    const color = this._toolColor || "#FFD400";
    this.setActiveTool("pointer");
    const rec = await this.plugin.createReaderAnnotation({
      libraryScope: this.state.libraryScope,
      attachmentKey: this.state.attachmentKey,
      parentKey: this.state.parentKey,
      vaultPath: this.state.vaultPath,
      annotationType: "note",
      color,
      pageIndex: pageNum - 1,
      pageLabel: String(pageNum),
      pageHeightPdf: this.getPageHeightPdf(pageNum),
      rects: [pdfRect],
      text: "",
      comment: "",
    });
    if (rec) {
      this.openAnnotationEditor(rec.key);
      new Notice("Placed sticky note on page " + pageNum + ".");
    }
  }

  bindCropLayer(cropLayerEl, pageNum, viewport) {
    cropLayerEl.addEventListener("pointerdown", (ev) => {
      if (this._activeTool === "note") {
        ev.preventDefault();
        ev.stopPropagation();
        this.placeStickyNoteAtEvent(ev, cropLayerEl, pageNum, viewport);
        return;
      }
      if (!this._cropMode) return;
      ev.preventDefault();
      ev.stopPropagation();
      const doc = getDoc(cropLayerEl);
      if (!doc) return;
      const win = doc.defaultView;
      const rect = cropLayerEl.getBoundingClientRect();
      const startX = Math.max(0, Math.min(rect.width, ev.clientX - rect.left));
      const startY = Math.max(0, Math.min(rect.height, ev.clientY - rect.top));
      const marquee = cropLayerEl.createDiv({ cls: "tzs-pdf-crop-marquee" });
      marquee.style.left = startX + "px";
      marquee.style.top = startY + "px";
      marquee.style.width = "0px";
      marquee.style.height = "0px";
      let endX = startX;
      let endY = startY;

      const onMove = (mv) => {
        endX = Math.max(0, Math.min(rect.width, mv.clientX - rect.left));
        endY = Math.max(0, Math.min(rect.height, mv.clientY - rect.top));
        marquee.style.left = Math.min(startX, endX) + "px";
        marquee.style.top = Math.min(startY, endY) + "px";
        marquee.style.width = Math.abs(endX - startX) + "px";
        marquee.style.height = Math.abs(endY - startY) + "px";
      };

      const cancelDrag = () => {
        doc.removeEventListener("pointermove", onMove);
        doc.removeEventListener("pointerup", onUp);
        doc.removeEventListener("pointercancel", cancelDrag);
        if (win) win.removeEventListener("blur", cancelDrag);
        if (this._activeDragCleanups) this._activeDragCleanups.delete(cancelDrag);
        marquee.remove();
        this.setCropMode(false);
      };

      const onUp = async () => {
        doc.removeEventListener("pointermove", onMove);
        doc.removeEventListener("pointerup", onUp);
        doc.removeEventListener("pointercancel", cancelDrag);
        if (win) win.removeEventListener("blur", cancelDrag);
        if (this._activeDragCleanups) this._activeDragCleanups.delete(cancelDrag);
        marquee.remove();
        const w = Math.abs(endX - startX);
        const h = Math.abs(endY - startY);
        this.setCropMode(false);
        if (w < 12 || h < 12) return;
        const p1 = viewport.convertToPdfPoint(Math.min(startX, endX), Math.min(startY, endY));
        const p2 = viewport.convertToPdfPoint(Math.max(startX, endX), Math.max(startY, endY));
        const pdfRect = [
          Math.round(Math.min(p1[0], p2[0]) * 100) / 100,
          Math.round(Math.min(p1[1], p2[1]) * 100) / 100,
          Math.round(Math.max(p1[0], p2[0]) * 100) / 100,
          Math.round(Math.max(p1[1], p2[1]) * 100) / 100,
        ];
        const cropColor = this.getActiveToolColor();
        const rec = await this.plugin.createReaderAnnotation({
          libraryScope: this.state.libraryScope,
          attachmentKey: this.state.attachmentKey,
          parentKey: this.state.parentKey,
          vaultPath: this.state.vaultPath,
          annotationType: "image",
          color: cropColor,
          pageIndex: pageNum - 1,
          pageLabel: String(pageNum),
          pageHeightPdf: this.getPageHeightPdf(pageNum),
          rects: [pdfRect],
          text: "",
          comment: "",
        });
        if (rec) {
          this.openAnnotationEditor(rec.key);
          new Notice("Saved area-crop annotation on page " + pageNum + ".");
        }
      };

      if (!this._activeDragCleanups) this._activeDragCleanups = new Set();
      this._activeDragCleanups.add(cancelDrag);
      doc.addEventListener("pointermove", onMove);
      doc.addEventListener("pointerup", onUp);
      doc.addEventListener("pointercancel", cancelDrag);
      if (win) win.addEventListener("blur", cancelDrag);
    });
  }

  rebuildAnnotationsPageCache() {
    const byPage = new Map();
    const list = Array.isArray(this._annotations) ? this._annotations : [];
    for (let i = 0; i < list.length; i++) {
      const raw = list[i];
      const d = (raw && raw.data) || raw || {};
      const annKey = String(d.key || "").toUpperCase();
      let posObj = d.annotationPosition;
      if (typeof posObj === "string") {
        try { posObj = JSON.parse(posObj); } catch (_err) { posObj = null; }
      }
      const pIdx = posObj && Number.isInteger(posObj.pageIndex)
        ? posObj.pageIndex
        : (Math.max(1, parseInt(d.annotationPageLabel || d.pageLabel, 10) || 1) - 1);
      const rects = posObj && Array.isArray(posObj.rects) ? posObj.rects : [];
      if (!rects.length) continue;
      if (!byPage.has(pIdx)) byPage.set(pIdx, []);
      byPage.get(pIdx).push({
        raw,
        d,
        annKey,
        rects,
        color: core.normalizeHex(d.annotationColor || d.color, "#FFD400"),
        annType: String(d.annotationType || "highlight").toLowerCase(),
      });
    }
    this._annsByPageCache = byPage;
  }

  refreshAnnotationsData() {
    this._annotations = this.plugin.getAnnotationsForAttachment(
      this.state.libraryScope,
      this.state.attachmentKey,
      this.state.vaultPath
    );
    this.rebuildAnnotationsPageCache();
  }

  refreshAnnotations() {
    this.refreshAnnotationsData();
    this._renderedPages.forEach((_entry, pNum) => this.paintPageAnnotations(pNum));
    this.renderSidebar();
  }

  paintPageAnnotations(pageNum) {
    const entry = this._renderedPages.get(pageNum);
    if (!entry || !entry.annotLayer) return;
    entry.annotLayer.empty();
    const { viewport, annotLayer } = entry;
    const pageIdxTarget = pageNum - 1;
    if (!this._annsByPageCache || (this._annsByPageCache.size === 0 && this._annotations.length > 0)) {
      this.rebuildAnnotationsPageCache();
    }
    const pageAnns = this._annsByPageCache.get(pageIdxTarget) || [];

    for (let i = 0; i < pageAnns.length; i++) {
      const item = pageAnns[i];
      const { raw, d, annKey, rects, color, annType } = item;
      const isSelected = this._selectedAnnKey && this._selectedAnnKey === annKey;
      const isFlash = this._flashAnnKey && this._flashAnnKey === annKey;

      for (let ri = 0; ri < rects.length; ri++) {
        const r = rects[ri];
        if (!Array.isArray(r) || r.length < 4) continue;
        const pt1 = viewport.convertToViewportPoint(r[0], r[1]);
        const pt2 = viewport.convertToViewportPoint(r[2], r[3]);
        const left = Math.min(pt1[0], pt2[0]);
        const top = Math.min(pt1[1], pt2[1]);
        const width = Math.max(4, Math.abs(pt2[0] - pt1[0]));
        const height = Math.max(4, Math.abs(pt2[1] - pt1[1]));

        const el = annotLayer.createDiv({
          cls: annType === "underline"
            ? "tzs-pdf-ul-rect"
            : annType === "note"
              ? "tzs-pdf-note-pin"
              : annType === "image" || annType === "ink"
                ? "tzs-pdf-crop-rect"
                : "tzs-pdf-hl-rect",
        });
        if (isSelected) el.addClass("is-selected-ann");
        if (isFlash) el.addClass("is-flash");
        el.dataset.annKey = annKey;
        el.style.left = Math.round(left) + "px";
        el.style.top = Math.round(top) + "px";
        if (annType === "note") {
          el.style.backgroundColor = color;
          applyIcon(el, "sticky-note", "N");
        } else {
          el.style.width = Math.round(width) + "px";
          el.style.height = Math.round(height) + "px";
          if (annType === "underline") {
            el.style.borderBottomColor = color;
          } else if (annType === "image" || annType === "ink") {
            el.style.borderColor = color;
          } else {
            el.style.backgroundColor = color;
          }
        }
        const tipText = [d.annotationText, d.annotationComment].filter(Boolean).join(" — ");
        if (tipText) setTip(el, tipText.slice(0, 180));
        el.addEventListener("click", (ev) => {
          ev.stopPropagation();
          if (annType === "note" && !core.cleanAnnotationText(d.annotationComment || "")) {
            this.openAnnotationEditor(annKey);
          } else {
            this.selectAndShowAnnotationPopover({ annKey, pageNum, raw, boxRect: el.getBoundingClientRect() });
          }
        });
      }
    }

    // Transient pulse beacon when jumping via Loupe position without a matching synced key
    if (this._flashTargetPos && Number.isInteger(this._flashTargetPos.pageIndex) && this._flashTargetPos.pageIndex === pageIdxTarget) {
      const fRects = Array.isArray(this._flashTargetPos.rects) ? this._flashTargetPos.rects : [];
      for (let ri = 0; ri < Math.min(8, fRects.length); ri++) {
        const r = fRects[ri];
        if (!Array.isArray(r) || r.length < 4) continue;
        const pt1 = viewport.convertToViewportPoint(r[0], r[1]);
        const pt2 = viewport.convertToViewportPoint(r[2], r[3]);
        const bEl = annotLayer.createDiv({ cls: "tzs-pdf-hl-rect is-flash is-selected-ann" });
        bEl.style.left = Math.round(Math.min(pt1[0], pt2[0])) + "px";
        bEl.style.top = Math.round(Math.min(pt1[1], pt2[1])) + "px";
        bEl.style.width = Math.max(8, Math.round(Math.abs(pt2[0] - pt1[0]))) + "px";
        bEl.style.height = Math.max(8, Math.round(Math.abs(pt2[1] - pt1[1]))) + "px";
        bEl.style.backgroundColor = "#fbbf24";
      }
    }
  }

  // ── Floating 9-Slot Selection Popover ──────────────────────────────────

  captureCurrentSelection() {
    const doc = getDoc(this._scrollEl);
    if (!doc || !this._scrollEl) return null;
    const sel = doc.getSelection ? doc.getSelection() : null;
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;

    const range = sel.getRangeAt(0);
    const selectedText = core.cleanAnnotationText(String(sel.toString() || ""), { collapseNewlines: true });
    if (!selectedText) return null;

    const domRects = Array.from(range.getClientRects ? range.getClientRects() : []);
    if (!domRects.length) return null;

    const closestShellFromNode = (node) => {
      const el = node && node.nodeType === 1 ? node : node && node.parentElement;
      if (!el || typeof el.closest !== "function") return null;
      const sh = el.closest(".tzs-pdf-page-shell");
      return sh && this._scrollEl.contains(sh) ? sh : null;
    };

    let shell = closestShellFromNode(range.commonAncestorContainer)
      || closestShellFromNode(range.startContainer)
      || closestShellFromNode(range.endContainer);

    if (!shell && this._pageShells && this._pageShells.length) {
      let bestArea = 0;
      for (let si = 0; si < this._pageShells.length; si++) {
        const cand = this._pageShells[si];
        if (!cand || !cand.isConnected) continue;
        const cb = cand.getBoundingClientRect();
        let area = 0;
        for (let ri = 0; ri < domRects.length; ri++) {
          const r = domRects[ri];
          const ox = Math.max(0, Math.min(r.right, cb.right) - Math.max(r.left, cb.left));
          const oy = Math.max(0, Math.min(r.bottom, cb.bottom) - Math.max(r.top, cb.top));
          area += ox * oy;
        }
        if (area > bestArea) {
          bestArea = area;
          shell = cand;
        }
      }
    }
    if (!shell || !this._scrollEl.contains(shell)) return null;

    const pageNum = parseInt(shell.dataset.pageNum, 10) || 1;
    const entry = this._renderedPages.get(pageNum);
    if (!entry || !entry.viewport) return null;

    const pageBox = shell.getBoundingClientRect();
    const pageDomRects = domRects.filter((r) =>
      r.width >= 1 && r.height >= 1
      && r.right > pageBox.left + 0.5 && r.left < pageBox.right - 0.5
      && r.bottom > pageBox.top + 0.5 && r.top < pageBox.bottom - 0.5
    );
    const pdfRects = core.mergeClientRectsToPdfRects(
      pageDomRects.length ? pageDomRects : domRects,
      pageBox,
      (x, y) => entry.viewport.convertToPdfPoint(x, y)
    );
    if (!pdfRects.length) return null;

    let anchorRect = range.getBoundingClientRect();
    if (pageDomRects.length) {
      let minL = Infinity, minT = Infinity, maxR = -Infinity, maxB = -Infinity;
      for (let i = 0; i < pageDomRects.length; i++) {
        const r = pageDomRects[i];
        minL = Math.min(minL, Math.max(pageBox.left, r.left));
        minT = Math.min(minT, Math.max(pageBox.top, r.top));
        maxR = Math.max(maxR, Math.min(pageBox.right, r.right));
        maxB = Math.max(maxB, Math.min(pageBox.bottom, r.bottom));
      }
      if (Number.isFinite(minL) && maxR > minL && maxB > minT) {
        anchorRect = { left: minL, top: minT, right: maxR, bottom: maxB, width: maxR - minL, height: maxB - minT };
      }
    }

    return {
      pageNum,
      pageIndex: pageNum - 1,
      rects: pdfRects,
      text: selectedText,
      rangeRect: anchorRect,
    };
  }

  handleSelectionPopover() {
    const doc = getDoc(this._scrollEl);
    if (!doc) return;
    const captured = this.captureCurrentSelection();
    if (!captured) return;
    this._pendingSelection = {
      pageNum: captured.pageNum,
      pageIndex: captured.pageIndex,
      rects: captured.rects,
      text: captured.text,
    };
    if (this._activeTool === "highlight" || this._activeTool === "underline") {
      this._popoverType = this._activeTool;
      const color = this.getActiveToolColor();
      this.commitSelectionHighlight(color, false).catch(() => {});
      return;
    }
    this.showPopover(doc, captured.rangeRect);
  }

  positionFloatingPopover(doc, pop, anchorRect) {
    const win = doc.defaultView;
    const popRect = pop.getBoundingClientRect();
    const maxW = (win && win.innerWidth) || 1200;
    const maxH = (win && win.innerHeight) || 800;
    const left = Math.max(10, Math.min(maxW - popRect.width - 10, anchorRect.left + (anchorRect.width - popRect.width) * 0.5));
    const aboveTop = anchorRect.top - popRect.height - 8;
    const belowTop = anchorRect.bottom + 8;
    let top = aboveTop >= 10 ? aboveTop : belowTop;
    top = Math.max(10, Math.min(maxH - popRect.height - 10, top));
    pop.style.left = Math.round(left) + "px";
    pop.style.top = Math.round(top) + "px";
  }

  showPopover(doc, anchorRect) {
    this.dismissAnnPopover();
    if (this._popoverEl) {
      this._popoverEl.remove();
      this._popoverEl = null;
    }
    const pop = doc.createElement("div");
    pop.className = "tzs-pdf-popover";
    const effTheme = this.plugin.getEffectiveTheme(doc);
    if (this.plugin.settings.themeMode === "oled-dark") pop.dataset.tzsTheme = "oled";
    else if (this.plugin.settings.themeMode === "light" || effTheme === "light") pop.dataset.tzsTheme = "light";

    const palette = this.plugin.getActivePalette();
    for (let i = 0; i < palette.length; i++) {
      const sl = palette[i];
      const dotBtn = pop.createEl("button", { type: "button", cls: "tzs-pdf-pop-dot" });
      makeDot(dotBtn, sl.hex);
      setTip(dotBtn, (this._popoverType === "underline" ? "Underline: " : "Highlight: ") + sl.name + " (Alt+" + (i + 1) + ")");
      dotBtn.addEventListener("mousedown", (ev) => { ev.preventDefault(); ev.stopPropagation(); });
      dotBtn.addEventListener("click", async (ev) => {
        ev.stopPropagation();
        this._toolColor = sl.hex;
        if (this._colorSwatchEl) this._colorSwatchEl.style.backgroundColor = sl.hex;
        await this.commitSelectionHighlight(sl.hex, false);
      });
    }

    pop.createSpan({ cls: "tzs-pdf-pop-sep" });

    const typeBtn = pop.createEl("button", {
      type: "button",
      cls: "tzs-btn tzs-cc-mini-btn" + (this._popoverType === "underline" ? " is-active-toggle" : ""),
      text: this._popoverType === "underline" ? "UL" : "HL",
    });
    setTip(typeBtn, "Toggle Highlight (HL) / Underline (UL)");
    typeBtn.addEventListener("mousedown", (ev) => { ev.preventDefault(); ev.stopPropagation(); });
    typeBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this._popoverType = this._popoverType === "underline" ? "highlight" : "underline";
      this.showPopover(doc, anchorRect);
    });

    const noteBtn = pop.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "+ Note" });
    setTip(noteBtn, "Highlight in active color & open inline comment editor");
    noteBtn.addEventListener("mousedown", (ev) => { ev.preventDefault(); ev.stopPropagation(); });
    noteBtn.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      await this.commitSelectionHighlight(this.getActiveToolColor(), true);
    });

    const dragChip = pop.createSpan({ cls: "tzs-pdf-drag-chip", text: "⋮⋮ Drag" });
    setTip(dragChip, "Drag formatted quote with exact PDF page & location link directly into any Markdown note");
    this.attachQuoteDragHandlers(dragChip, () => {
      if (!this._pendingSelection) return null;
      return this.buildQuoteHit({
        pageLabel: String(this._pendingSelection.pageNum),
        color: this.getActiveToolColor(),
        text: this._pendingSelection.text,
        rects: this._pendingSelection.rects,
      });
    });

    const insBtn = pop.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Insert" });
    setTip(insBtn, "Insert formatted quote with exact PDF page & location link into active or split Literature Note");
    insBtn.addEventListener("mousedown", (ev) => { ev.preventDefault(); ev.stopPropagation(); });
    insBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (!this._pendingSelection) return;
      this.plugin.insertAnnotationQuote(
        this.buildQuoteHit({
          pageLabel: String(this._pendingSelection.pageNum),
          color: this.getActiveToolColor(),
          text: this._pendingSelection.text,
          rects: this._pendingSelection.rects,
        }),
        { parentKey: this.state.parentKey, sourceEl: this._rootEl }
      );
      this.dismissPopover();
    });

    const copyBtn = pop.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Copy" });
    copyBtn.addEventListener("mousedown", (ev) => { ev.preventDefault(); ev.stopPropagation(); });
    copyBtn.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      if (this._pendingSelection) {
        await copyText(this._pendingSelection.text, doc);
        new Notice("Copied selected PDF text.");
      }
      this.dismissPopover();
    });

      doc.body.appendChild(pop);
    this.positionFloatingPopover(doc, pop, anchorRect);
    this._popoverEl = pop;

    // Bottom-Floating Citation Chaser Action Strip (mirrors Note-Taker's below-selection Zing bar in Tab, Split-Right & Standalone Window)
    if (this._chaseBarEl) {
      this._chaseBarEl.remove();
      this._chaseBarEl = null;
    }
    const selText = String((this._pendingSelection && this._pendingSelection.text) || "").trim();
    if (this._chaserSplitHintEl) {
      this._chaserSplitHintEl.textContent = selText.length >= 10
        ? ("Selection ready (" + selText.length + " chars) — click Chase Selection to parse & return")
        : "Highlight reference line(s) in this PDF, then click Chase Selection";
    }
    const canFrontier = selText.length >= 4 && this.plugin && typeof this.plugin.openFrontierWithQuery === "function";
    const canChase = selText.length >= 10 && this.plugin && typeof this.plugin.openCitationChaserWithText === "function";
    if (canFrontier || canChase) {
      const isChaserSplit = Boolean((this.state && this.state.chaserSplitMode) || (this.leaf && this.leaf._tzsChaserSplit));
      const chaseBar = doc.createElement("div");
      chaseBar.className = "tzs-pdf-chase-bar";
      if (this.plugin.settings.themeMode === "oled-dark") chaseBar.dataset.tzsTheme = "oled";
      else if (this.plugin.settings.themeMode === "light" || effTheme === "light") chaseBar.dataset.tzsTheme = "light";

      if (canFrontier) {
        const frontierActionBtn = chaseBar.createEl("button", {
          type: "button",
          cls: "tzs-pdf-chase-btn is-frontier",
          text: "🧭 Discover",
        });
        setTip(
          frontierActionBtn,
          "🧭 Discover in Library Sentinel (OpenAlex & Snowballing · $0.00): Sends your highlighted concept, phrase, title, or DOI to Library Sentinel (OpenAlex & Snowballing) and runs a live OpenAlex literature search — surfacing peer-reviewed & open-access works, abstracts, forward/backward snowballing, and 1-click Zotero + PDF import"
        );
        frontierActionBtn.addEventListener("mousedown", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
        });
        frontierActionBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          void this.runFrontierOnSelectedPdfText(selText, {
            closeSplitLeaf: isChaserSplit,
            sourceEl: frontierActionBtn,
          });
        });
      }

      if (canChase) {
        const chaseActionBtn = chaseBar.createEl("button", {
          type: "button",
          cls: "tzs-pdf-chase-btn is-chase",
          text: isChaserSplit ? "🔎 Chase & Close" : "🔎 Chase",
        });
        setTip(
          chaseActionBtn,
          isChaserSplit
            ? "🔎 Library Sentinel (Citation & Bibliography Chaser · $0.00 Offline Match + Crossref/OpenAlex Verify): Parses highlighted reference(s) in Library Sentinel (Citation & Bibliography Chaser), matches owned Zotero papers offline ($0.00), verifies unowned works, links this citing parent (dc:relation), and closes Split-View"
            : "🔎 Library Sentinel (Citation & Bibliography Chaser · $0.00 Offline Match + Crossref/OpenAlex Verify): Sends highlighted reference(s) to Library Sentinel (Citation & Bibliography Chaser) — matching owned Zotero papers offline ($0.00), verifying unowned works via Crossref & OpenAlex, attaching OA PDFs, and linking this citing parent (dc:relation)"
        );
        chaseActionBtn.addEventListener("mousedown", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
        });
        chaseActionBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          void this.runChaseOnSelectedPdfText(selText, {
            closeSplitLeaf: isChaserSplit,
            sourceEl: chaseActionBtn,
          });
        });
      }

      doc.body.appendChild(chaseBar);
      this.positionBelowSelectionBar(doc, chaseBar, anchorRect, pop);
      this._chaseBarEl = chaseBar;
    }
  }

  positionBelowSelectionBar(doc, bar, anchorRect, topPopEl) {
    const win = doc.defaultView;
    const barRect = bar.getBoundingClientRect();
    const maxW = (win && win.innerWidth) || 1200;
    const maxH = (win && win.innerHeight) || 800;
    const footerReserve = this._chaserSplitFooterEl && !this._chaserSplitFooterEl.classList.contains("is-hidden")
      ? (this._chaserSplitFooterEl.offsetHeight || 42) + 8
      : 10;
    const left = Math.max(10, Math.min(maxW - barRect.width - 10, anchorRect.left + (anchorRect.width - barRect.width) * 0.5));
    let top = anchorRect.bottom + 8;
    if (top + barRect.height > maxH - footerReserve) {
      top = Math.max(10, maxH - footerReserve - barRect.height);
    }
    if (topPopEl && topPopEl.isConnected) {
      const topRect = topPopEl.getBoundingClientRect();
      if (top < topRect.bottom + 6 && top + barRect.height > topRect.top - 6) {
        if (topRect.bottom + 8 + barRect.height <= maxH - footerReserve) {
          top = topRect.bottom + 8;
        } else {
          top = Math.max(10, topRect.top - barRect.height - 8);
        }
      }
    }
    bar.style.left = Math.round(left) + "px";
    bar.style.top = Math.round(top) + "px";
  }

  showAnnotationPopover(doc, rawAnn, pageNum, anchorRect) {
    this.dismissPopover();
    this.dismissAnnPopover();
    if (!doc || !rawAnn) return;
    const d = (rawAnn && rawAnn.data) || rawAnn || {};
    const annKey = String(d.key || "").toUpperCase();
    if (!annKey) return;
    const annType = String(d.annotationType || "highlight").toLowerCase();
    const color = core.normalizeHex(d.annotationColor || d.color, "#FFD400");
    const cleanText = core.cleanAnnotationText(d.annotationText || "");
    const cleanComment = core.cleanAnnotationText(d.annotationComment || "");
    const pageLbl = String(d.annotationPageLabel || pageNum || 1);
    const scopeKey = this.getScopeKey();

    const pop = doc.createElement("div");
    pop.className = "tzs-pdf-popover tzs-pdf-ann-popover";
    pop.dataset.annKey = annKey;
    const effTheme = this.plugin.getEffectiveTheme(doc);
    if (this.plugin.settings.themeMode === "oled-dark") pop.dataset.tzsTheme = "oled";
    else if (this.plugin.settings.themeMode === "light" || effTheme === "light") pop.dataset.tzsTheme = "light";

    const palette = this.plugin.getActivePalette();
    for (let i = 0; i < palette.length; i++) {
      const sl = palette[i];
      const dotBtn = pop.createEl("button", { type: "button", cls: "tzs-pdf-pop-dot" });
      if (core.normalizeHex(sl.hex) === color) dotBtn.addClass("is-active");
      makeDot(dotBtn, sl.hex);
      setTip(dotBtn, "Recolor to " + sl.name);
      dotBtn.addEventListener("mousedown", (ev) => { ev.preventDefault(); ev.stopPropagation(); });
      dotBtn.addEventListener("click", async (ev) => {
        ev.stopPropagation();
        await this.plugin.updateReaderAnnotation(scopeKey, annKey, { annotationColor: sl.hex }, this.state);
        this.dismissAnnPopover();
      });
    }

    pop.createSpan({ cls: "tzs-pdf-pop-sep" });

    if (annType === "highlight" || annType === "underline") {
      const toggleTypeBtn = pop.createEl("button", {
        type: "button",
        cls: "tzs-btn tzs-cc-mini-btn",
        text: annType === "highlight" ? "→ UL" : "→ HL",
      });
      setTip(toggleTypeBtn, annType === "highlight" ? "Convert to Underline" : "Convert to Highlight");
      toggleTypeBtn.addEventListener("mousedown", (ev) => { ev.preventDefault(); ev.stopPropagation(); });
      toggleTypeBtn.addEventListener("click", async (ev) => {
        ev.stopPropagation();
        const nextType = annType === "highlight" ? "underline" : "highlight";
        await this.plugin.updateReaderAnnotation(scopeKey, annKey, { annotationType: nextType }, this.state);
        this.dismissAnnPopover();
      });
    }

    const commentBtn = pop.createEl("button", {
      type: "button",
      cls: "tzs-btn tzs-cc-mini-btn",
      text: cleanComment ? "Edit Note" : "+ Comment",
    });
    setTip(commentBtn, "Open inline comment & tag editor");
    commentBtn.addEventListener("mousedown", (ev) => { ev.preventDefault(); ev.stopPropagation(); });
    commentBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this.dismissAnnPopover();
      this.openAnnotationEditor(annKey);
    });

    const dragChip = pop.createSpan({ cls: "tzs-pdf-drag-chip", text: "⋮⋮ Drag" });
    setTip(dragChip, "Drag formatted quote directly into any Markdown note");
    this.attachQuoteDragHandlers(dragChip, () => this.buildQuoteHit({
      annKey,
      pageLabel: pageLbl,
      color,
      text: cleanText || cleanComment,
      comment: cleanText ? cleanComment : "",
    }));

    const insBtn = pop.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Insert" });
    setTip(insBtn, "Insert formatted quote into active or split Literature Note");
    insBtn.addEventListener("mousedown", (ev) => { ev.preventDefault(); ev.stopPropagation(); });
    insBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this.plugin.insertAnnotationQuote(
        this.buildQuoteHit({
          annKey,
          pageLabel: pageLbl,
          color,
          text: cleanText || cleanComment,
          comment: cleanText ? cleanComment : "",
        }),
        { parentKey: this.state.parentKey, sourceEl: this._rootEl }
      );
      this.dismissAnnPopover();
    });

    const copyBtn = pop.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Copy" });
    copyBtn.addEventListener("mousedown", (ev) => { ev.preventDefault(); ev.stopPropagation(); });
    copyBtn.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      await copyText(cleanText || cleanComment, doc);
      new Notice("Copied annotation text.");
      this.dismissAnnPopover();
    });

    const delBtn = pop.createEl("button", {
      type: "button",
      cls: "tzs-btn tzs-cc-mini-btn",
      text: d._localOnly ? "Delete" : "Hide",
    });
    setTip(delBtn, d._localOnly ? "Delete local annotation (Undo available)" : "Hide synced annotation locally");
    delBtn.addEventListener("mousedown", (ev) => { ev.preventDefault(); ev.stopPropagation(); });
    delBtn.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      this.dismissAnnPopover();
      await this.plugin.deleteReaderAnnotation(scopeKey, annKey, this.state);
      if (this._editingAnnKey === annKey) this._editingAnnKey = "";
      if (this._selectedAnnKey === annKey) this._selectedAnnKey = "";
    });

    doc.body.appendChild(pop);
    this.positionFloatingPopover(doc, pop, anchorRect);
    this._annPopoverEl = pop;
  }

  dismissPopover() {
    if (this._popoverEl) {
      this._popoverEl.remove();
      this._popoverEl = null;
    }
    if (this._chaseBarEl) {
      this._chaseBarEl.remove();
      this._chaseBarEl = null;
    }
    this._pendingSelection = null;
    if (this._chaserSplitHintEl) {
      this._chaserSplitHintEl.textContent = "Highlight reference line(s) in this PDF, then click Chase Selection";
    }
  }

  dismissAnnPopover() {
    if (this._annPopoverEl) {
      this._annPopoverEl.remove();
      this._annPopoverEl = null;
    }
  }

  async commitSelectionHighlight(hex, openNoteEditor) {
    const pending = this._pendingSelection;
    if (!pending) return;
    const doc = getDoc(this._rootEl);
    this.dismissPopover();
    this.dismissAnnPopover();
    if (doc && doc.getSelection) {
      try { doc.getSelection().removeAllRanges(); } catch (_err) {}
    }
    const rec = await this.plugin.createReaderAnnotation({
      libraryScope: this.state.libraryScope,
      attachmentKey: this.state.attachmentKey,
      parentKey: this.state.parentKey,
      vaultPath: this.state.vaultPath,
      annotationType: this._popoverType,
      color: hex,
      pageIndex: pending.pageIndex,
      pageLabel: String(pending.pageNum),
      pageHeightPdf: this.getPageHeightPdf(pending.pageNum),
      rects: pending.rects,
      text: pending.text,
      comment: "",
    });
    if (rec && openNoteEditor) {
      this.openAnnotationEditor(rec.key);
    } else if (rec && this._editingAnnKey && !this._commentDrafts.has(this._editingAnnKey)) {
      this._editingAnnKey = "";
      this.renderSidebar();
    }
  }

  // ── Navigation & Current Page Tracking ─────────────────────────────────

  scrollToPage(pageNum, instant, opts) {
    const clamped = Math.max(1, Math.min(this._numPages || 1, Number(pageNum) || 1));
    const recordHistory = !(opts && opts.recordHistory === false);
    if (recordHistory && this._currentPage && Math.abs(clamped - this._currentPage) >= 1) {
      this._navHistory.push(this._currentPage);
      if (this._navHistory.length > 30) this._navHistory.shift();
      if (this._navBackBtnEl) this._navBackBtnEl.disabled = false;
    }
    this._currentPage = clamped;
    this.state.page = clamped;
    if (this._pageInputEl) this._pageInputEl.value = String(clamped);
    const shell = this._pageShells[clamped - 1];
    if (shell && this._scrollEl) {
      const targetTop = Math.max(0, shell.offsetTop - 8);
      if (typeof this._scrollEl.scrollTo === "function") {
        this._scrollEl.scrollTo({ top: targetTop, behavior: instant ? "auto" : "smooth" });
      } else {
        this._scrollEl.scrollTop = targetTop;
      }
    }
    this.renderPage(clamped);
    if (clamped + 1 <= this._numPages) this.renderPage(clamped + 1);
    this.syncActiveThumbHighlight(clamped);
  }

  async jumpToTarget(pageNum, annotationKey, targetPosition) {
    let posObj = targetPosition || null;
    if (typeof posObj === "string" && posObj.trim()) {
      try { posObj = JSON.parse(posObj); } catch (_err) { posObj = null; }
    }
    const wantKey = annotationKey ? String(annotationKey).toUpperCase() : "";
    if (!posObj && wantKey) {
      for (let i = 0; i < this._annotations.length; i++) {
        const d = (this._annotations[i] && this._annotations[i].data) || this._annotations[i] || {};
        if (String(d.key || "").toUpperCase() === wantKey) {
          let p = d.annotationPosition;
          if (typeof p === "string") {
            try { p = JSON.parse(p); } catch (_err) { p = null; }
          }
          if (p && typeof p === "object") posObj = p;
          break;
        }
      }
    }
    const authoritativePage = (posObj && Number.isInteger(posObj.pageIndex) && posObj.pageIndex >= 0)
      ? posObj.pageIndex + 1
      : (Number(pageNum) || 1);
    const clamped = Math.max(1, Math.min(this._numPages || 1, authoritativePage));
    this._flashAnnKey = wantKey;
    this._selectedAnnKey = wantKey || this._selectedAnnKey;
    this._flashTargetPos = (!wantKey || !this._annotations.some((a) => String(((a && a.data) || a || {}).key || "").toUpperCase() === wantKey))
      ? posObj
      : null;

    this.scrollToPage(clamped, true);
    await this.renderPage(clamped);

    const shell = this._pageShells[clamped - 1];
    const entry = this._renderedPages.get(clamped);
    const applyExactScroll = () => {
      if (!this._scrollEl || !shell) return;
      let targetScrollTop = Math.max(0, shell.offsetTop - 8);
      if (posObj && Array.isArray(posObj.rects) && posObj.rects.length > 0 && entry && entry.viewport) {
        const r0 = posObj.rects[0];
        if (Array.isArray(r0) && r0.length >= 4) {
          const p1 = entry.viewport.convertToViewportPoint(r0[0], r0[1]);
          const p2 = entry.viewport.convertToViewportPoint(r0[2], r0[3]);
          const topY = Math.min(p1[1], p2[1]);
          targetScrollTop = Math.max(0, Math.round(shell.offsetTop + topY - this._scrollEl.clientHeight * 0.3));
        }
      }
      this._scrollEl.scrollTop = targetScrollTop;
    };
    applyExactScroll();
    const doc = getDoc(this._scrollEl);
    const win = doc && doc.defaultView ? doc.defaultView : null;
    if (win && typeof win.requestAnimationFrame === "function") {
      win.requestAnimationFrame(applyExactScroll);
    }

    if (this._flashAnnKey || this._flashTargetPos) {
      this.paintPageAnnotations(clamped);
      clearTimeout(this._flashTimer);
      this._flashTimer = setTimeout(() => {
        this._flashAnnKey = "";
        this._flashTargetPos = null;
        this.paintPageAnnotations(clamped);
      }, 2200);
    }
    this.renderSidebar();
  }

  updateCurrentPageFromScroll() {
    if (!this._scrollEl || !this._pageShells.length) return;
    const mid = this._scrollEl.scrollTop + this._scrollEl.clientHeight * 0.35;
    let best = 1;
    for (let i = 0; i < this._pageShells.length; i++) {
      const sh = this._pageShells[i];
      if (sh.offsetTop <= mid) best = i + 1;
      else break;
    }
    if (best !== this._currentPage) {
      this._currentPage = best;
      this.state.page = best;
      if (this._pageInputEl) this._pageInputEl.value = String(best);
      this.syncActiveThumbHighlight(best);
    }
  }

  // ── In-PDF Ctrl+F Search ───────────────────────────────────────────────

  toggleFindBar(open) {
    this._findOpen = Boolean(open);
    if (!this._findBarEl) return;
    this._findBarEl.toggleClass("is-hidden", !this._findOpen);
    if (this._findOpen && this._findInputEl) {
      this._findInputEl.focus();
      this._findInputEl.select();
    } else if (!this._findOpen) {
      this.clearSearchHighlights();
    }
  }

  async ensurePagesTextCache() {
    if (this._pagesTextCache || !this._pdfDoc) return this._pagesTextCache || [];
    const out = [];
    for (let p = 1; p <= this._numPages; p++) {
      try {
        const page = await this._pdfDoc.getPage(p);
        const tc = await page.getTextContent();
        const text = (tc && Array.isArray(tc.items)) ? tc.items.map((it) => it.str || "").join(" ") : "";
        out.push({ pageNum: p, text });
        if (!this._renderedPages.has(p) && typeof page.cleanup === "function") {
          try { page.cleanup(); } catch (_err) {}
        }
      } catch (_err) {
        out.push({ pageNum: p, text: "" });
      }
    }
    this._pagesTextCache = out;
    return out;
  }

  async runPdfFind(query) {
    this._findQuery = String(query || "");
    this.clearSearchHighlights();
    if (!this._findQuery.trim()) {
      this._findMatches = [];
      this._findIdx = -1;
      if (this._findCountEl) this._findCountEl.textContent = "0 / 0";
      return;
    }
    const pagesText = await this.ensurePagesTextCache();
    this._findMatches = core.findPdfTextMatches(pagesText, this._findQuery);
    this._findIdx = this._findMatches.length ? 0 : -1;
    if (this._findCountEl) {
      this._findCountEl.textContent = this._findMatches.length
        ? (this._findIdx + 1) + " / " + this._findMatches.length
        : "0 / 0";
    }
    if (this._findIdx >= 0) this.focusFindMatch(this._findMatches[this._findIdx]);
  }

  stepFindMatch(delta) {
    if (!this._findMatches.length) return;
    this._findIdx = (this._findIdx + delta + this._findMatches.length) % this._findMatches.length;
    if (this._findCountEl) this._findCountEl.textContent = (this._findIdx + 1) + " / " + this._findMatches.length;
    this.focusFindMatch(this._findMatches[this._findIdx]);
  }

  async focusFindMatch(match) {
    if (!match) return;
    const samePage = this._currentPage === match.pageNum && this._renderedPages.has(match.pageNum);
    if (!samePage) {
      this.scrollToPage(match.pageNum, true);
      await this.renderPage(match.pageNum);
    }
    this.clearSearchHighlights();
    // Compute which occurrence on this page corresponds to this._findIdx
    let onPageIdx = 0;
    for (let i = 0; i < this._findIdx; i++) {
      if (this._findMatches[i] && this._findMatches[i].pageNum === match.pageNum) onPageIdx++;
    }
    this.highlightFindQueryOnPage(match.pageNum, this._findQuery, onPageIdx);
  }

  clearSearchHighlights() {
    this._renderedPages.forEach((entry) => {
      if (!entry.textLayerEl) return;
      const hits = entry.textLayerEl.querySelectorAll(".tzs-pdf-search-hit");
      for (let i = 0; i < hits.length; i++) {
        hits[i].removeClass("tzs-pdf-search-hit");
        hits[i].removeClass("is-current-search-hit");
      }
    });
  }

  highlightFindQueryOnPage(pageNum, query, activeOnPageIdx) {
    const entry = this._renderedPages.get(pageNum);
    const q = String(query || "").trim().toLowerCase();
    if (!entry || !entry.textLayerEl || !q) return;
    const spans = entry.textLayerEl.querySelectorAll("span");
    const matchedSpans = [];
    for (let i = 0; i < spans.length; i++) {
      const txt = String(spans[i].textContent || "").toLowerCase();
      if (txt && txt.indexOf(q) !== -1) {
        spans[i].addClass("tzs-pdf-search-hit");
        matchedSpans.push(spans[i]);
      }
    }
    if (matchedSpans.length && typeof activeOnPageIdx === "number") {
      const targetSpan = matchedSpans[Math.max(0, Math.min(matchedSpans.length - 1, activeOnPageIdx))];
      if (targetSpan) {
        targetSpan.addClass("is-current-search-hit");
        if (this._scrollEl) {
          const scrollRect = this._scrollEl.getBoundingClientRect();
          const spanRect = targetSpan.getBoundingClientRect();
          const delta = spanRect.top - scrollRect.top - scrollRect.height * 0.35;
          if (Math.abs(delta) > 28) {
            this._scrollEl.scrollTop = Math.max(0, Math.round(this._scrollEl.scrollTop + delta));
          }
        }
      }
    }
  }

  // ── UV Skim Optical Illumination: Toolbar, Canvas Filaments, Reflow & Radar Ticks ─

  ensureReaderUvLensStore() {
    const effApp = this.app || (typeof globalThis !== "undefined" && globalThis.app) || null;
    const holder = effApp || (typeof globalThis !== "undefined" ? globalThis : {});
    if (!holder.__aaUvLensStore || !holder.__aaUvLensStore.state) {
      const pCore = guideUi && guideUi.pipeCore;
      const initState =
        pCore && typeof pCore.normalizeUvLensState === "function"
          ? pCore.normalizeUvLensState({})
          : {
              schema: "aporia-uv-lens-v1",
              uvEnabled: true,
              channels: { query: true, study: true, methods: true, imrad: true },
              channelColors: { query: "teal", study: "violet", methods: "amber", imrad: "sky" },
              dimStrength: "balanced",
              customTerms: [],
              mutedTermIds: [],
              dismissedAutoIds: [],
              termEdits: {},
            };
      holder.__aaUvLensStore = {
        state: initState,
        listeners: new Set(),
        hydrated: true,
        hydratePromise: null,
        persistTimer: null,
        lastWrittenJson: "",
      };
    }
    return guideUi && typeof guideUi.getObsidianUvLensStore === "function"
      ? guideUi.getObsidianUvLensStore(effApp)
      : holder.__aaUvLensStore;
  }

  isReaderLightPaperSurface() {
    const doc = getDoc(this._rootEl);
    if (this._readingMode) {
      if (this.plugin && typeof this.plugin.getEffectiveTheme === "function") {
        return this.plugin.getEffectiveTheme(doc) === "light";
      }
      return Boolean(doc && doc.body && doc.body.classList && doc.body.classList.contains("theme-light"));
    }
    if (this.plugin && typeof this.plugin.shouldInvertPdf === "function") {
      return !this.plugin.shouldInvertPdf(doc);
    }
    return false;
  }

  syncUvCssVariables() {
    if (!this._rootEl || !guideUi || typeof guideUi.applyObsidianUvLensCssVars !== "function") return;
    this.ensureReaderUvLensStore();
    const isLight = this.isReaderLightPaperSurface();
    guideUi.applyObsidianUvLensCssVars(this._rootEl, this.app, isLight);
    this._rootEl.toggleClass("is-uv-mode-on", Boolean(this._uvModeEnabled));
    if (this._readingStageEl) {
      this._readingStageEl.toggleClass("is-uv-on", Boolean(this._uvModeEnabled));
    }
  }

  getUvExtractionContext() {
    const parentRow = this.resolveReaderCitingItemSpec();
    const hs = this.plugin && this.plugin._sentinelState ? this.plugin._sentinelState : null;
    const activeFind = this._findOpen && this._findQuery ? String(this._findQuery).trim() : "";
    const sentinelQuery = hs && hs.frontierQuery ? String(hs.frontierQuery).trim() : "";
    return {
      queryText: activeFind || sentinelQuery,
      seedLabel: hs && hs.frontierStudyTag ? String(hs.frontierStudyTag).trim() : "",
      localFilter: hs && hs.frontierLocalFilter ? String(hs.frontierLocalFilter).trim() : "",
      documentTitle: String((parentRow && parentRow.title) || this.state.title || this.state.filename || ""),
    };
  }

  resolveActiveUvTermsAndState() {
    const store = this.ensureReaderUvLensStore();
    const st = (store && store.state) || {
      uvEnabled: true,
      channels: { query: true, study: true, methods: true, imrad: true },
      customTerms: [],
      mutedTermIds: [],
      dismissedAutoIds: [],
      termEdits: {},
    };
    const studyCtx =
      guideUi && typeof guideUi.resolveObsidianActiveStudyUvContext === "function"
        ? guideUi.resolveObsidianActiveStudyUvContext(this.app)
        : { studyObjectives: [], codebookCodes: [] };
    const uctx = this.getUvExtractionContext();
    const extracted =
      guideUi && guideUi.pipeCore && typeof guideUi.pipeCore.extractSuiteUvSkimTerms === "function"
        ? guideUi.pipeCore.extractSuiteUvSkimTerms({
            queryText: uctx.queryText,
            seedLabel: uctx.seedLabel,
            localFilter: uctx.localFilter,
            documentTitle: uctx.documentTitle,
            customTerms: st.customTerms,
            studyObjectives: studyCtx.studyObjectives,
            codebookCodes: studyCtx.codebookCodes,
            dismissedAutoIds: st.dismissedAutoIds,
            mutedTermIds: st.mutedTermIds,
            termEdits: st.termEdits,
          })
        : { terms: [], hasDismissedAutoTerms: false };
    return {
      state: st,
      channels: st.channels || { query: true, study: true, methods: true, imrad: true },
      terms: extracted.terms || [],
      extracted,
    };
  }

  getUvSampleTextForPopover() {
    if (Array.isArray(this._pagesTextCache) && this._pagesTextCache.length > 0) {
      return this._pagesTextCache.map((p) => p.text || "").join("\n");
    }
    const chunks = [];
    this._renderedPages.forEach((entry) => {
      if (entry && entry.textLayerEl) {
        const spans =
          typeof entry.textLayerEl.querySelectorAll === "function"
            ? entry.textLayerEl.querySelectorAll("span")
            : entry.textLayerEl.children || [];
        const line = [];
        for (let i = 0; i < spans.length; i++) {
          if (spans[i] && spans[i].textContent) line.push(spans[i].textContent);
        }
        if (line.length) chunks.push(line.join(" "));
      }
    });
    if (chunks.length) return chunks.join("\n");
    const readingTexts = [];
    this._readingPagesCache.forEach((paras) => {
      if (Array.isArray(paras) && paras.length) readingTexts.push(paras.join(" "));
    });
    return readingTexts.join("\n");
  }

  getTotalUvHitCount() {
    if (!this._uvModeEnabled) return 0;
    if (this._uvDocMatches.length > 0) return this._uvDocMatches.length;
    if (this._readingMode && this._readingStageEl) {
      const toks =
        typeof this._readingStageEl.querySelectorAll === "function"
          ? this._readingStageEl.querySelectorAll(".aa-uv-tok")
          : (this._readingStageEl.findAll ? this._readingStageEl.findAll((n) => n.hasClass && n.hasClass("aa-uv-tok")) : []);
      return toks.length;
    }
    let renderedCount = 0;
    this._renderedPages.forEach((entry) => {
      if (entry && entry.uvLayerEl) {
        const fils =
          typeof entry.uvLayerEl.querySelectorAll === "function"
            ? entry.uvLayerEl.querySelectorAll(".tzs-pdf-uv-filament")
            : entry.uvLayerEl.children || [];
        renderedCount += fils.length;
      }
    });
    return renderedCount;
  }

  getUvNavStatus() {
    const total = this.getTotalUvHitCount();
    if (!total) return { current: 0, total: 0 };
    const cur = this._uvActiveHitIdx >= 0 && this._uvActiveHitIdx < total ? this._uvActiveHitIdx + 1 : 1;
    return { current: cur, total };
  }

  setUvModeEnabled(on) {
    this._uvModeEnabled = Boolean(on);
    this._uvActiveHitIdx = -1;
    this.syncUvCssVariables();
    if (this._uvModeEnabled) {
      this.refreshUvSkimOverlays();
    } else {
      this._uvScanSeq++;
      this._uvDocMatches = [];
      this._uvPageChannelMap.clear();
      this._renderedPages.forEach((entry) => {
        if (entry && entry.uvLayerEl) entry.uvLayerEl.empty();
      });
      if (this._readingMode) {
        this.repaintLoadedReadingModePages();
      }
      this.renderUvTickRail();
      if (this._uvToolbarClusterEl && typeof this._uvToolbarClusterEl.syncUvCluster === "function") {
        this._uvToolbarClusterEl.syncUvCluster();
      }
    }
  }

  refreshUvSkimOverlays() {
    this.syncUvCssVariables();
    if (!this._uvModeEnabled) return;
    this._renderedPages.forEach((_entry, pageNum) => {
      this.paintPageUvSkimOverlays(pageNum, true);
    });
    if (this._readingMode) {
      this.repaintLoadedReadingModePages();
    }
    this.renderUvTickRail();
    if (this._uvToolbarClusterEl && typeof this._uvToolbarClusterEl.syncUvCluster === "function") {
      this._uvToolbarClusterEl.syncUvCluster();
    }
    void this.scanDocumentUvMatches();
  }

  paintPageUvSkimOverlays(pageNum, skipRailRefresh) {
    const entry = this._renderedPages.get(pageNum);
    const shell = this._pageShells[pageNum - 1];
    if (!entry || !shell) return [];
    if (!entry.uvLayerEl) {
      entry.uvLayerEl = shell.createDiv({ cls: "tzs-pdf-uv-layer" });
    }
    entry.uvLayerEl.empty();
    if (!this._uvModeEnabled || !entry.textLayerEl || !guideUi || !guideUi.pipeCore) return [];

    const uvBundle = this.resolveActiveUvTermsAndState();
    const doc = getDoc(shell);
    const pageRect =
      typeof shell.getBoundingClientRect === "function"
        ? shell.getBoundingClientRect()
        : { left: 0, top: 0, width: 612, height: 792 };
    const spans =
      typeof entry.textLayerEl.querySelectorAll === "function"
        ? entry.textLayerEl.querySelectorAll("span")
        : entry.textLayerEl.children || [];

    const painted = [];
    const chanSet = new Set();
    for (let si = 0; si < spans.length; si++) {
      const sp = spans[si];
      if (!sp) continue;
      const rawTxt = String(sp.textContent || "");
      if (rawTxt.trim().length < 2) continue;
      const segRes = guideUi.pipeCore.segmentTextForUvSkim(rawTxt, {
        uvEnabled: true,
        channels: uvBundle.channels,
        terms: uvBundle.terms,
        mode: "article",
      });
      const matches = Array.isArray(segRes.matches) ? segRes.matches : [];
      if (!matches.length) continue;

      const textNode = sp.firstChild && sp.firstChild.nodeType === 3 ? sp.firstChild : null;
      for (let mi = 0; mi < matches.length; mi++) {
        const m = matches[mi];
        let rects = [];
        if (textNode && doc && typeof doc.createRange === "function") {
          try {
            const rng = doc.createRange();
            rng.setStart(textNode, m.start);
            rng.setEnd(textNode, m.end);
            if (typeof rng.getClientRects === "function") {
              rects = Array.from(rng.getClientRects());
            }
          } catch (_rngErr) {
            rects = [];
          }
        }
        if (!rects.length && typeof sp.getBoundingClientRect === "function") {
          const sr = sp.getBoundingClientRect();
          if (sr && sr.width > 0 && sr.height > 0 && rawTxt.length > 0) {
            const f0 = Math.max(0, Math.min(1, m.start / rawTxt.length));
            const f1 = Math.max(f0, Math.min(1, m.end / rawTxt.length));
            rects = [
              {
                left: sr.left + sr.width * f0,
                right: sr.left + sr.width * f1,
                top: sr.top,
                bottom: sr.bottom,
                width: Math.max(2, sr.width * (f1 - f0)),
                height: sr.height,
              },
            ];
          }
        }
        for (let ri = 0; ri < rects.length; ri++) {
          const r = rects[ri];
          if (!r || r.width < 1 || r.height < 1) continue;
          const fil = entry.uvLayerEl.createDiv({
            cls: "tzs-pdf-uv-filament is-uv-" + m.kind,
          });
          const leftPx = Math.round((r.left - pageRect.left) * 10) / 10;
          const topPx = Math.round((r.bottom - pageRect.top - 1) * 10) / 10;
          const widthPx = Math.max(2, Math.round(r.width * 10) / 10);
          fil.style.left = leftPx + "px";
          fil.style.top = topPx + "px";
          fil.style.width = widthPx + "px";
          fil.setAttribute("data-uv-page", String(pageNum));
          if (m.termId) fil.setAttribute("data-uv-term-id", m.termId);
          chanSet.add(m.kind);
          painted.push({ pageNum, kind: m.kind, topPx, el: fil });
        }
      }
    }

    if (painted.length > 0 && !this._uvPageChannelMap.has(pageNum)) {
      this._uvPageChannelMap.set(pageNum, {
        channels: ["query", "study", "methods", "imrad"].filter((c) => chanSet.has(c)),
        count: painted.length,
      });
      if (!skipRailRefresh) this.renderUvTickRail();
    }
    return painted;
  }

  async scanDocumentUvMatches() {
    if (!this._uvModeEnabled || !this._pdfDoc || !guideUi || !guideUi.pipeCore) return [];
    const scanSeq = ++this._uvScanSeq;
    const loadSeq = this._loadSeq;
    const pagesText = await this.ensurePagesTextCache();
    if (!this._uvModeEnabled || scanSeq !== this._uvScanSeq || loadSeq !== this._loadSeq) return [];

    const uvBundle = this.resolveActiveUvTermsAndState();
    const docMatches = [];
    const pageMap = new Map();
    for (let i = 0; i < pagesText.length; i++) {
      const pRec = pagesText[i];
      if (!pRec || !pRec.text) continue;
      const segRes = guideUi.pipeCore.segmentTextForUvSkim(pRec.text, {
        uvEnabled: true,
        channels: uvBundle.channels,
        terms: uvBundle.terms,
        mode: "article",
      });
      const matches = Array.isArray(segRes.matches) ? segRes.matches : [];
      if (!matches.length) continue;
      const chanSet = new Set();
      for (let mi = 0; mi < matches.length; mi++) {
        const m = matches[mi];
        chanSet.add(m.kind);
        docMatches.push({
          pageNum: pRec.pageNum,
          matchIndexOnPage: mi,
          kind: m.kind,
          termId: m.termId || "",
        });
      }
      pageMap.set(pRec.pageNum, {
        channels: ["query", "study", "methods", "imrad"].filter((c) => chanSet.has(c)),
        count: matches.length,
      });
    }

    this._uvDocMatches = docMatches;
    this._uvPageChannelMap = pageMap;
    if (this._uvActiveHitIdx >= docMatches.length) {
      this._uvActiveHitIdx = docMatches.length > 0 ? 0 : -1;
    }
    this.renderUvTickRail();
    if (this._uvToolbarClusterEl && typeof this._uvToolbarClusterEl.syncUvCluster === "function") {
      this._uvToolbarClusterEl.syncUvCluster();
    }
    return docMatches;
  }

  renderUvTickRail() {
    if (!this._uvTickRailEl) return;
    this._uvTickRailEl.empty();
    const totalPages = Math.max(1, Number(this._numPages) || 1);
    const show = Boolean(this._uvModeEnabled && this._numPages > 0 && this._uvPageChannelMap.size > 0);
    this._uvTickRailEl.toggleClass("is-hidden", !show);
    if (!show) return;

    const sortedPages = Array.from(this._uvPageChannelMap.keys()).sort((a, b) => a - b);
    for (let i = 0; i < sortedPages.length; i++) {
      const pageNum = sortedPages[i];
      const info = this._uvPageChannelMap.get(pageNum);
      if (!info || !Array.isArray(info.channels) || !info.channels.length) continue;
      for (let ci = 0; ci < info.channels.length; ci++) {
        const ch = info.channels[ci];
        const pct = Math.min(98.5, Math.max(0.8, ((pageNum - 0.5) / totalPages) * 100 + ci * 0.35));
        const tick = this._uvTickRailEl.createEl("button", {
          type: "button",
          cls: "tzs-pdf-uv-tick is-uv-" + ch,
        });
        tick.style.top = pct.toFixed(2) + "%";
        if (tick.dataset) tick.dataset.pageNum = String(pageNum);
        tick.setAttribute("data-page-num", String(pageNum));
        setTip(tick, "Page " + pageNum + " · " + info.count + " UV match" + (info.count === 1 ? "" : "es"));
        tick.addEventListener("click", (ev) => {
          ev.stopPropagation();
          if (this._readingMode) {
            void this.scrollToReadingModePage(pageNum);
          } else {
            this.scrollToPage(pageNum);
          }
        });
      }
    }
  }

  async scrollToReadingModePage(pageNum) {
    if (!this._readingStageEl) return;
    const clamped = Math.max(1, Math.min(this._numPages || 1, Number(pageNum) || 1));
    while (this._readingLoadedMaxPage < clamped && this._pdfDoc) {
      const prevMax = this._readingLoadedMaxPage;
      await this.renderReadingModePages(this._readingLoadedMaxPage + 1, false);
      if (this._readingLoadedMaxPage <= prevMax) break;
    }
    const secs =
      typeof this._readingStageEl.querySelectorAll === "function"
        ? this._readingStageEl.querySelectorAll(".tzs-pdf-reading-page")
        : (this._readingStageEl.children || []).filter((c) => c.hasClass && c.hasClass("tzs-pdf-reading-page"));
    for (let i = 0; i < secs.length; i++) {
      const pAttr = parseInt(secs[i].getAttribute("data-page-num") || (secs[i].dataset && secs[i].dataset.pageNum) || "0", 10);
      if (pAttr === clamped) {
        this._currentPage = clamped;
        this.state.page = clamped;
        if (this._pageInputEl) this._pageInputEl.value = String(clamped);
        if (typeof secs[i].scrollIntoView === "function") {
          secs[i].scrollIntoView({ block: "start", behavior: "smooth" });
        } else if (this._scrollEl && typeof secs[i].offsetTop === "number") {
          this._scrollEl.scrollTop = Math.max(0, secs[i].offsetTop - 12);
        }
        break;
      }
    }
  }

  async navigateUvHit(delta) {
    const step = Number(delta) < 0 ? -1 : 1;
    if (!this._uvModeEnabled) {
      this.setUvModeEnabled(true);
    }

    if (this._readingMode && this._readingStageEl) {
      let toks =
        typeof this._readingStageEl.querySelectorAll === "function"
          ? Array.from(this._readingStageEl.querySelectorAll(".aa-uv-tok"))
          : this._readingStageEl.findAll
          ? this._readingStageEl.findAll((n) => n.hasClass && n.hasClass("aa-uv-tok"))
          : [];
      if (!toks.length && this._readingLoadedMaxPage < (this._numPages || 0)) {
        await this.renderReadingModePages(this._readingLoadedMaxPage + 1, false);
        toks =
          typeof this._readingStageEl.querySelectorAll === "function"
            ? Array.from(this._readingStageEl.querySelectorAll(".aa-uv-tok"))
            : this._readingStageEl.findAll
            ? this._readingStageEl.findAll((n) => n.hasClass && n.hasClass("aa-uv-tok"))
            : [];
      }
      if (!toks.length) return null;
      for (let i = 0; i < toks.length; i++) {
        if (toks[i].classList) toks[i].classList.remove("is-uv-active-hit");
      }
      if (this._uvActiveHitIdx < 0) {
        this._uvActiveHitIdx = step > 0 ? 0 : toks.length - 1;
      } else {
        this._uvActiveHitIdx = (this._uvActiveHitIdx + step + toks.length) % toks.length;
      }
      const targetTok = toks[this._uvActiveHitIdx];
      if (targetTok) {
        if (targetTok.classList) targetTok.classList.add("is-uv-active-hit");
        if (typeof targetTok.scrollIntoView === "function") {
          targetTok.scrollIntoView({ block: "center", behavior: "smooth" });
        } else if (this._scrollEl && typeof targetTok.getBoundingClientRect === "function") {
          const sr = this._scrollEl.getBoundingClientRect();
          const tr = targetTok.getBoundingClientRect();
          this._scrollEl.scrollTop = Math.max(0, Math.round(this._scrollEl.scrollTop + (tr.top - sr.top - sr.height * 0.35)));
        }
      }
      return targetTok;
    }

    if (!this._uvDocMatches.length && this._pdfDoc) {
      await this.scanDocumentUvMatches();
    }
    if (!this._uvDocMatches.length) return null;

    if (this._uvActiveHitIdx < 0) {
      this._uvActiveHitIdx = step > 0 ? 0 : this._uvDocMatches.length - 1;
    } else {
      this._uvActiveHitIdx = (this._uvActiveHitIdx + step + this._uvDocMatches.length) % this._uvDocMatches.length;
    }
    const hit = this._uvDocMatches[this._uvActiveHitIdx];
    if (!hit) return null;

    this._renderedPages.forEach((e) => {
      if (!e || !e.uvLayerEl) return;
      const olds =
        typeof e.uvLayerEl.querySelectorAll === "function"
          ? e.uvLayerEl.querySelectorAll(".is-uv-active-hit")
          : e.uvLayerEl.children || [];
      for (let i = 0; i < olds.length; i++) {
        if (olds[i].classList) olds[i].classList.remove("is-uv-active-hit");
      }
    });

    if (this._currentPage !== hit.pageNum || !this._renderedPages.has(hit.pageNum)) {
      this.scrollToPage(hit.pageNum, true);
      await this.renderPage(hit.pageNum);
    }
    const entry = this._renderedPages.get(hit.pageNum);
    const shell = this._pageShells[hit.pageNum - 1];
    if (entry && entry.uvLayerEl) {
      const fils =
        typeof entry.uvLayerEl.querySelectorAll === "function"
          ? Array.from(entry.uvLayerEl.querySelectorAll(".tzs-pdf-uv-filament"))
          : entry.uvLayerEl.children || [];
      if (fils.length) {
        const targetFil = fils[Math.min(fils.length - 1, Math.max(0, hit.matchIndexOnPage || 0))];
        if (targetFil) {
          if (targetFil.classList) targetFil.classList.add("is-uv-active-hit");
          const filTop = parseFloat((targetFil.style && targetFil.style.top) || "0") || 0;
          if (this._scrollEl && shell) {
            const clientH = this._scrollEl.clientHeight || 600;
            this._scrollEl.scrollTop = Math.max(0, Math.round(shell.offsetTop + filTop - clientH * 0.35));
          }
          return targetFil;
        }
      }
    }
    return hit;
  }

  // ── Sidebar: Thumbnails + Annotations + Outline (Shared Inline & Docked Left) ─

  syncActiveThumbHighlight(pageNum) {
    const target = String(pageNum || this._currentPage || 1);
    const roots = [];
    if (this._sidebarBodyEl) roots.push(this._sidebarBodyEl);
    const annLeaves = this.app.workspace.getLeavesOfType(PDF_ANNOTATIONS_VIEW_TYPE);
    for (let i = 0; i < annLeaves.length; i++) {
      const c = annLeaves[i].view && annLeaves[i].view.containerEl;
      if (c) roots.push(c);
    }
    for (let r = 0; r < roots.length; r++) {
      roots[r].querySelectorAll(".tzs-pdf-thumb-card").forEach((card) => {
        card.classList.toggle("is-active", card.dataset.pageNum === target);
      });
    }
  }

  renderSidebarNavBar(barEl, onSwitch, showDockBtn) {
    if (!barEl) return;
    barEl.empty();
    const cb = typeof onSwitch === "function" ? onSwitch : () => this.renderSidebar();
    const makeBtn = (iconName, fallback, tipText, isActive, onClick, extraCls) => {
      const b = barEl.createEl("button", {
        type: "button",
        cls: "tzs-pdf-snav-btn" + (isActive ? " is-active" : "") + (extraCls ? " " + extraCls : ""),
      });
      applyIcon(b, iconName, fallback);
      setTip(b, tipText);
      b.addEventListener("click", onClick);
      return b;
    };

    makeBtn("layout-grid", "▦", "Show Thumbnails (PDF Pages)", this._sidebarTab === "thumbnails", () => {
      this._sidebarTab = "thumbnails";
      cb();
    });
    makeBtn("sticky-note", "▤", "Show Annotations (" + this._annotations.length + ")", this._sidebarTab === "annotations", () => {
      this._sidebarTab = "annotations";
      cb();
    });
    makeBtn("list", "☰", "Show Outline", this._sidebarTab === "outline", () => {
      this._sidebarTab = "outline";
      cb();
    });

    barEl.createSpan({ cls: "tzs-pdf-snav-spacer" });

    makeBtn("search", "?", "Search Annotations", this._annSearchOpen && this._sidebarTab === "annotations", () => {
      if (this._sidebarTab !== "annotations") {
        this._sidebarTab = "annotations";
        this._annSearchOpen = true;
        this._focusAnnSearchOnNextRender = true;
      } else {
        this._annSearchOpen = !this._annSearchOpen;
        if (this._annSearchOpen) this._focusAnnSearchOnNextRender = true;
        else this._annSearchQuery = "";
      }
      cb();
    });

    if (showDockBtn) {
      makeBtn("panel-left", "L", "Dock Sidebar to Obsidian Left Panel", false, () => {
        this.plugin.dockPdfAnnotationsToLeftSidebar();
      });
    }
  }

  renderSidebar() {
    if (!this.plugin.isPdfAnnotationsDockedInSidebar()) {
      if (this._inlineNavBarEl) {
        this.renderSidebarNavBar(this._inlineNavBarEl, () => this.renderSidebar(), true);
      }
      if (this._sidebarBodyEl) {
        this.renderSidebarInto(this._sidebarBodyEl);
      }
    }
    this.plugin.refreshPdfAnnotationsSidebarViews();
  }

  async renderThumbnailsInto(hostEl) {
    if (this._thumbIo) {
      try { this._thumbIo.disconnect(); } catch (_err) {}
      this._thumbIo = null;
    }
    if (!this._pdfDoc || !this._numPages) {
      hostEl.createDiv({ cls: "tzs-empty", text: "Loading PDF pages…" });
      return;
    }
    const doc = getDoc(hostEl);
    const win = (doc && doc.defaultView) || (typeof window !== "undefined" ? window : null);
    const invert = this.plugin.shouldInvertPdf(doc);
    const aspect = (this._baseWidth && this._baseHeight) ? (this._baseWidth / this._baseHeight) : (612 / 792);
    const grid = hostEl.createDiv({ cls: "tzs-pdf-thumb-grid" });

    const annsByPage = new Map();
    for (let i = 0; i < this._annotations.length; i++) {
      const d = (this._annotations[i] && this._annotations[i].data) || this._annotations[i] || {};
      let posObj = d.annotationPosition;
      if (typeof posObj === "string") {
        try { posObj = JSON.parse(posObj); } catch (_err) { posObj = null; }
      }
      const pNum = posObj && Number.isInteger(posObj.pageIndex)
        ? posObj.pageIndex + 1
        : Math.max(1, parseInt(d.annotationPageLabel || d.pageLabel, 10) || 1);
      if (!annsByPage.has(pNum)) annsByPage.set(pNum, []);
      annsByPage.get(pNum).push({ data: d, posObj });
    }

    const paintThumbPage = async (cardEl, pNum) => {
      if (!cardEl || !cardEl.isConnected || cardEl.dataset.thumbLoaded === "1") return;
      cardEl.dataset.thumbLoaded = "1";
      const frame = cardEl.querySelector(".tzs-pdf-thumb-frame");
      if (!frame || !this._pdfDoc) return;
      const pdfDocRef = this._pdfDoc;
      const seqRef = this._loadSeq;
      try {
        let dataUrl = this._thumbCache.get(pNum) || "";
        const page = await pdfDocRef.getPage(pNum);
        if (seqRef !== this._loadSeq || !frame.isConnected) return;
        const baseVp = page.getViewport({ scale: 1.0 });
        const thumbScale = Math.max(0.18, Math.min(0.4, 160 / Math.max(1, baseVp.width)));
        const vp = page.getViewport({ scale: thumbScale });
        if (!dataUrl) {
          const canvas = doc.createElement("canvas");
          canvas.width = Math.max(1, Math.round(vp.width));
          canvas.height = Math.max(1, Math.round(vp.height));
          const ctx = canvas.getContext("2d");
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          if (seqRef !== this._loadSeq || !frame.isConnected) return;
          dataUrl = canvas.toDataURL("image/png");
          this._thumbCache.set(pNum, dataUrl);
        }
        frame.empty();
        const img = doc.createElement("img");
        img.className = "tzs-pdf-thumb-img" + (this.plugin.shouldInvertPdf(doc) ? " is-dark-pdf" : "");
        img.src = dataUrl;
        img.alt = "Page " + pNum;
        frame.appendChild(img);

        const pageAnns = annsByPage.get(pNum) || [];
        if (pageAnns.length) {
          const overlay = frame.createDiv({ cls: "tzs-pdf-thumb-overlay" + (this.plugin.shouldInvertPdf(doc) ? " is-dark-blend" : "") });
          for (let ai = 0; ai < pageAnns.length; ai++) {
            const { data: d, posObj } = pageAnns[ai];
            const rects = posObj && Array.isArray(posObj.rects) ? posObj.rects : [];
            const color = core.normalizeHex(d.annotationColor || d.color, "#FFD400");
            const annType = String(d.annotationType || "highlight").toLowerCase();
            for (let ri = 0; ri < rects.length; ri++) {
              const r = rects[ri];
              if (!Array.isArray(r) || r.length < 4) continue;
              const p1 = vp.convertToViewportPoint(r[0], r[1]);
              const p2 = vp.convertToViewportPoint(r[2], r[3]);
              const leftPct = (Math.min(p1[0], p2[0]) / vp.width) * 100;
              const topPct = (Math.min(p1[1], p2[1]) / vp.height) * 100;
              const wPct = Math.max(1.5, (Math.abs(p2[0] - p1[0]) / vp.width) * 100);
              const hPct = Math.max(0.8, (Math.abs(p2[1] - p1[1]) / vp.height) * 100);
              const hl = overlay.createDiv({ cls: "tzs-pdf-thumb-hl" });
              hl.style.left = leftPct.toFixed(2) + "%";
              hl.style.top = topPct.toFixed(2) + "%";
              hl.style.width = wPct.toFixed(2) + "%";
              hl.style.height = hPct.toFixed(2) + "%";
              hl.style.backgroundColor = annType === "image" ? "transparent" : color;
              if (annType === "image") hl.style.border = "1px solid " + color;
            }
          }
        }
      } catch (_err) {
        cardEl.dataset.thumbLoaded = "0";
      }
    };

    const cards = [];
    for (let p = 1; p <= this._numPages; p++) {
      const card = grid.createDiv({
        cls: "tzs-pdf-thumb-card" + (p === this._currentPage ? " is-active" : ""),
      });
      card.dataset.pageNum = String(p);
      const frame = card.createDiv({ cls: "tzs-pdf-thumb-frame" });
      frame.style.aspectRatio = String(Math.max(0.28, Math.min(2.0, aspect)).toFixed(3));
      const cached = this._thumbCache.get(p);
      if (cached) {
        const img = doc.createElement("img");
        img.className = "tzs-pdf-thumb-img" + (invert ? " is-dark-pdf" : "");
        img.src = cached;
        img.alt = "Page " + p;
        frame.appendChild(img);
      }
      card.createDiv({ cls: "tzs-pdf-thumb-label", text: String(p) });
      card.addEventListener("click", () => {
        if (this._readingMode) this.toggleReadingMode(false);
        this.scrollToPage(p, true);
        this.syncActiveThumbHighlight(p);
      });
      cards.push({ card, p });
    }

    const IO = (win && win.IntersectionObserver) || (typeof IntersectionObserver !== "undefined" ? IntersectionObserver : null);
    if (IO) {
      this._thumbIo = new IO((entries) => {
        for (let i = 0; i < entries.length; i++) {
          if (!entries[i].isIntersecting) continue;
          const cardEl = entries[i].target;
          const pNum = parseInt(cardEl.dataset.pageNum, 10) || 1;
          paintThumbPage(cardEl, pNum).catch(() => {});
          if (this._thumbIo) this._thumbIo.unobserve(cardEl);
        }
      }, { rootMargin: "200px 0px" });
      for (let i = 0; i < cards.length; i++) this._thumbIo.observe(cards[i].card);
    } else {
      for (let i = 0; i < Math.min(cards.length, 16); i++) {
        paintThumbPage(cards[i].card, cards[i].p).catch(() => {});
      }
    }
  }

  async renderSidebarInto(hostEl) {
    if (!hostEl) return;
    hostEl.empty();
    if (this._sidebarTab === "thumbnails") {
      await this.renderThumbnailsInto(hostEl);
      return;
    }
    if (this._sidebarTab === "outline") {
      await this.renderOutlineInto(hostEl);
      return;
    }

    if (this._annSearchOpen) {
      const sWrap = hostEl.createDiv({ cls: "tzs-pdf-ann-search-wrap" });
      const sInput = sWrap.createEl("input", {
        type: "text",
        cls: "tzs-pdf-ann-search-input",
      });
      sInput.placeholder = "Search annotations…";
      sInput.value = this._annSearchQuery || "";
      const clr = sWrap.createEl("button", { type: "button", cls: "tzs-notes-search-clear", text: "×" });
      clr.toggleClass("is-hidden", !this._annSearchQuery);
      setTip(clr, "Clear annotation search");
      sInput.addEventListener("input", () => {
        this._annSearchQuery = sInput.value;
        clr.toggleClass("is-hidden", !this._annSearchQuery);
        renderList();
      });
      sInput.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape") {
          this._annSearchOpen = false;
          this._annSearchQuery = "";
          this.renderSidebar();
        }
      });
      clr.addEventListener("click", () => {
        this._annSearchQuery = "";
        sInput.value = "";
        clr.addClass("is-hidden");
        renderList();
        sInput.focus();
      });
      if (this._focusAnnSearchOnNextRender) {
        this._focusAnnSearchOnNextRender = false;
        setTimeout(() => { if (sInput.isConnected) sInput.focus(); }, 15);
      }
    }

    const palette = this.plugin.getActivePalette();
    const filterRow = hostEl.createDiv({ cls: "tzs-cc-pill-group tzs-pdf-slot-row" });
    const isAllSlots = this._slotFilter === "all";
    const allBtn = filterRow.createEl("button", {
      type: "button",
      cls: "tzs-cc-pill" + (isAllSlots ? " is-active" : ""),
      attr: { "aria-pressed": isAllSlots ? "true" : "false" },
    });
    allBtn.createSpan({ text: "All" });
    allBtn.createSpan({ cls: "tzs-cc-pill-count", text: String(this._annotations.length) });
    allBtn.addEventListener("click", () => {
      this._slotFilter = "all";
      this._annDisplayLimit = ANN_PAGE_SIZE;
      this.renderSidebar();
    });

    const seenSlots = new Set();
    for (let i = 0; i < this._annotations.length; i++) {
      const d = (this._annotations[i] && this._annotations[i].data) || this._annotations[i] || {};
      const snap = core.snapColorToSlot(d.annotationColor || d.color || "#FFD400", palette);
      if (seenSlots.has(snap.slot.id)) continue;
      seenSlots.add(snap.slot.id);
      const isSlotOn = this._slotFilter === snap.slot.id;
      const sb = filterRow.createEl("button", {
        type: "button",
        cls: "tzs-cc-pill" + (isSlotOn ? " is-active" : ""),
        attr: { "aria-pressed": isSlotOn ? "true" : "false" },
      });
      makeDot(sb, snap.hex);
      setTip(sb, snap.slot.name);
      sb.addEventListener("click", () => {
        this._slotFilter = snap.slot.id;
        this._annDisplayLimit = ANN_PAGE_SIZE;
        this.renderSidebar();
      });
    }

    const pendingLocal = this._annotations.filter((a) => {
      const d = (a && a.data) || a || {};
      return (d._localOnly && d._pendingSync !== false) || (d._localOverride && d._pendingOverrideSync !== false);
    });
    if (pendingLocal.length > 0 && this.state.attachmentKey) {
      const pushBtn = hostEl.createEl("button", {
        type: "button",
        cls: "tzs-btn is-primary tzs-cc-mini-btn tzs-pdf-push-btn",
        text: "Push Local (" + pendingLocal.length + ") → Zotero",
      });
      pushBtn.addEventListener("click", async () => {
        pushBtn.disabled = true;
        try {
          await this.plugin.pushLocalAnnotationsForAttachment(this.state.libraryScope, this.state.attachmentKey);
        } finally {
          this.refreshAnnotations();
        }
      });
    }

    const listHost = hostEl.createDiv({ cls: "tzs-pdf-ann-list-host" });
    const renderList = () => {
      listHost.empty();
      const q = String(this._annSearchQuery || "").trim().toLowerCase();
      const filtered = this._annotations.filter((a) => {
        const d = (a && a.data) || a || {};
        if (this._slotFilter !== "all" && core.snapColorToSlot(d.annotationColor || d.color || "#FFD400", palette).slot.id !== this._slotFilter) {
          return false;
        }
        if (q) {
          const tagsStr = (Array.isArray(d.tags) ? d.tags : [])
            .map((t) => (typeof t === "string" ? t : (t && t.tag) || ""))
            .join(" ");
          const hay = [d.annotationText || "", d.annotationComment || "", tagsStr, String(d.annotationPageLabel || d.pageLabel || "")].join("\n").toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });

      if (!filtered.length) {
        listHost.createDiv({
          cls: "tzs-empty",
          text: this._annotations.length
            ? "No annotations match the current filter."
            : "Select text on any page to highlight with your 9-slot palette.",
        });
        return;
      }

      const limit = Math.max(ANN_PAGE_SIZE, this._annDisplayLimit || ANN_PAGE_SIZE);
      const activeTargetKey = this._editingAnnKey || this._selectedAnnKey || "";
      const targetIdx = activeTargetKey
        ? filtered.findIndex((raw) => String(((raw && raw.data) || raw || {}).key || "").toUpperCase() === activeTargetKey)
        : -1;
      const shownCount = Math.min(filtered.length, Math.max(limit, targetIdx >= 0 ? targetIdx + 1 : 0));
      renderCardsInto(listHost, filtered, shownCount);
    };

    const renderCardsInto = (cardsHost, filtered, shownCount) => {
      hostEl = cardsHost;

    for (let i = 0; i < shownCount; i++) {
      const raw = filtered[i];
      const d = (raw && raw.data) || raw || {};
      const annKey = String(d.key || "").toUpperCase();
      const color = core.normalizeHex(d.annotationColor || d.color, "#FFD400");
      const snap = core.snapColorToSlot(color, palette);
      let posObj = d.annotationPosition;
      if (typeof posObj === "string") {
        try { posObj = JSON.parse(posObj); } catch (_err) { posObj = null; }
      }
      const pgNum = posObj && Number.isInteger(posObj.pageIndex)
        ? posObj.pageIndex + 1
        : Math.max(1, parseInt(d.annotationPageLabel || d.pageLabel, 10) || 1);
      const isEditing = this._editingAnnKey === annKey;

      const card = hostEl.createDiv({ cls: "tzs-ann-card tzs-pdf-ann-card" });
      card.dataset.annKey = annKey;
      if (this._selectedAnnKey === annKey) card.addClass("is-selected-ann");
      card.style.borderLeftColor = color;

      const annType = String(d.annotationType || "highlight").toLowerCase();
      const cleanText = core.cleanAnnotationText(d.annotationText || "");
      const cleanComment = core.cleanAnnotationText(d.annotationComment || "");
      const top = card.createDiv({ cls: "tzs-hit-top" });
      makeDot(top, color);
      top.createSpan({ cls: "tzs-hit-source", text: snap.slot.name + " · p. " + (d.annotationPageLabel || pgNum) });
      if (annType === "underline") top.createSpan({ cls: "tzs-cc-cell-pill tzs-pdf-type-pill", text: "UL" });
      else if (annType === "image") top.createSpan({ cls: "tzs-cc-cell-pill tzs-pdf-type-pill", text: "Crop" });
      if (d._localOnly) top.createSpan({ cls: "tzs-cc-cell-pill is-outdated", text: "Local" });
      else if (d._localOverride) top.createSpan({ cls: "tzs-cc-cell-pill is-outdated", text: "Edited" });

      const dragHandle = top.createSpan({ cls: "tzs-pdf-ann-drag-handle", text: "⋮⋮" });
      setTip(dragHandle, "Drag formatted quote into any Markdown note");
      this.attachQuoteDragHandlers(
        dragHandle,
        () => this.buildQuoteHit({
          annKey,
          pageLabel: String(d.annotationPageLabel || pgNum),
          color,
          text: cleanText || cleanComment,
          comment: cleanText ? cleanComment : "",
        }),
        card
      );

      if (cleanText) card.createDiv({ cls: "tzs-hit-quote", text: "“" + cleanText + "”" });
      else if (annType === "image") card.createDiv({ cls: "tzs-muted", text: "[Area Crop]" });
      if (!isEditing && cleanComment) card.createDiv({ cls: "tzs-hit-comment", text: cleanComment });

      if (isEditing) {
        const editor = card.createDiv({ cls: "tzs-pdf-ann-editor" });
        editor.addEventListener("click", (ev) => ev.stopPropagation());
        editor.addEventListener("mousedown", (ev) => ev.stopPropagation());
        if (annType === "highlight" || annType === "underline") {
          const typeRow = editor.createDiv({ cls: "tzs-pdf-edit-type-row" });
          const hlBtn = typeRow.createEl("button", {
            type: "button",
            cls: "tzs-btn tzs-cc-mini-btn" + (annType === "highlight" ? " is-active-toggle" : ""),
            text: "Highlight",
          });
          hlBtn.addEventListener("click", async (ev) => {
            ev.stopPropagation();
            if (annType === "highlight") return;
            await this.plugin.updateReaderAnnotation(this.getScopeKey(), annKey, { annotationType: "highlight" }, this.state);
            this.refreshAnnotations();
          });
          const ulBtn = typeRow.createEl("button", {
            type: "button",
            cls: "tzs-btn tzs-cc-mini-btn" + (annType === "underline" ? " is-active-toggle" : ""),
            text: "Underline",
          });
          ulBtn.addEventListener("click", async (ev) => {
            ev.stopPropagation();
            if (annType === "underline") return;
            await this.plugin.updateReaderAnnotation(this.getScopeKey(), annKey, { annotationType: "underline" }, this.state);
            this.refreshAnnotations();
          });
        }
        const cRow = editor.createDiv({ cls: "tzs-pdf-edit-colors" });
        for (let pi = 0; pi < palette.length; pi++) {
          const sl = palette[pi];
          const cb = cRow.createEl("button", { type: "button", cls: "tzs-pdf-pop-dot" });
          if (core.normalizeHex(sl.hex) === color) cb.addClass("is-active");
          makeDot(cb, sl.hex);
          setTip(cb, "Recolor to " + sl.name);
          cb.addEventListener("click", async (ev) => {
            ev.stopPropagation();
            await this.plugin.updateReaderAnnotation(this.getScopeKey(), annKey, { annotationColor: sl.hex }, this.state);
            this.refreshAnnotations();
          });
        }
        const ta = editor.createEl("textarea", { cls: "tzs-textarea tzs-pdf-comment-ta" });
        ta.placeholder = "Add note / analytical comment…";
        ta.value = this._commentDrafts.has(annKey) ? this._commentDrafts.get(annKey) : cleanComment;
        ta.addEventListener("input", () => {
          this._commentDrafts.set(annKey, ta.value);
        });
        const doSaveComment = async () => {
          await this.plugin.updateReaderAnnotation(this.getScopeKey(), annKey, { annotationComment: ta.value }, this.state);
          this._commentDrafts.delete(annKey);
          this._editingAnnKey = "";
          this.refreshAnnotations();
        };
        ta.addEventListener("keydown", (ev) => {
          ev.stopPropagation();
          if ((ev.ctrlKey || ev.metaKey) && ev.key === "Enter") {
            ev.preventDefault();
            doSaveComment();
          } else if (ev.key === "Escape") {
            ev.preventDefault();
            this._commentDrafts.delete(annKey);
            this._editingAnnKey = "";
            this.renderSidebar();
            if (this.contentEl && typeof this.contentEl.focus === "function") this.contentEl.focus();
          }
        });
        const eBtns = editor.createDiv({ cls: "tzs-btn-row tzs-mt-sm" });
        const saveB = eBtns.createEl("button", { type: "button", cls: "tzs-btn is-primary tzs-cc-mini-btn", text: "Save" });
        saveB.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          await doSaveComment();
        });
        const cancelB = eBtns.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Cancel" });
        cancelB.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this._commentDrafts.delete(annKey);
          this._editingAnnKey = "";
          this.renderSidebar();
        });
        if (d._localOverride) {
          const revB = eBtns.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Revert" });
          revB.addEventListener("click", async (ev) => {
            ev.stopPropagation();
            this._commentDrafts.delete(annKey);
            await this.plugin.revertReaderAnnotationOverride(this.getScopeKey(), annKey, this.state);
            this.refreshAnnotations();
          });
        }
        const delB = eBtns.createEl("button", {
          type: "button",
          cls: "tzs-btn tzs-cc-mini-btn",
          text: d._localOnly ? "Delete" : "Hide",
        });
        delB.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          this._commentDrafts.delete(annKey);
          await this.plugin.deleteReaderAnnotation(this.getScopeKey(), annKey, this.state);
          this._editingAnnKey = "";
          this._selectedAnnKey = "";
          this.refreshAnnotations();
        });
        if (this._focusEditorOnNextRender) {
          this._focusEditorOnNextRender = false;
          setTimeout(() => { if (ta.isConnected) ta.focus(); }, 20);
        }
      } else {
        const acts = card.createDiv({ cls: "tzs-btn-row tzs-ann-actions" });
        const insB = acts.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Insert Quote" });
        insB.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this.plugin.insertAnnotationQuote(
            this.buildQuoteHit({
              annKey,
              pageLabel: String(d.annotationPageLabel || pgNum),
              color,
              text: cleanText || cleanComment,
              comment: cleanText ? cleanComment : "",
            }),
            { parentKey: this.state.parentKey, sourceEl: this._rootEl }
          );
        });
        const edB = acts.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Edit" });
        edB.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this.openAnnotationEditor(annKey);
        });
        const cpB = acts.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Copy Z-Link" });
        cpB.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          const uri = this.state.attachmentKey
            ? core.buildZoteroUri("open-pdf", this.state.libraryScope || "users/0", this.state.attachmentKey, { page: d.annotationPageLabel || pgNum, annotation: annKey })
            : "";
          await copyText(uri || cleanText, getDoc(cpB));
          const msg = uri ? "Copied Z-Link." : "Copied quote text.";
          if (this.plugin && typeof this.plugin.showNotice === "function") this.plugin.showNotice(msg, 2200, cpB);
          else new Notice(msg);
        });
      }

      if (!isEditing && !cleanComment) {
        const addCommentBtn = card.createEl("button", {
          type: "button",
          cls: "tzs-pdf-add-comment-link",
          text: "Add comment",
        });
        addCommentBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this.openAnnotationEditor(annKey);
        });
      }

      const tagsRow = card.createDiv({ cls: "tzs-pdf-ann-tags-row" });
      const rawTags = Array.isArray(d.tags) ? d.tags : [];
      const curTags = rawTags
        .map((t) => (typeof t === "string" ? t.trim() : (t && typeof t.tag === "string" ? t.tag.trim() : "")))
        .filter(Boolean);
      for (let ti = 0; ti < curTags.length; ti++) {
        const tagText = curTags[ti];
        const chip = tagsRow.createSpan({ cls: "tzs-pdf-ann-tag-chip" });
        chip.createSpan({ text: "#" + tagText });
        const rmTag = chip.createEl("button", { type: "button", cls: "tzs-pdf-ann-tag-rm", text: "×" });
        setTip(rmTag, "Remove tag");
        rmTag.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          const remaining = curTags.filter((x) => x !== tagText);
          await this.plugin.updateReaderAnnotation(this.getScopeKey(), annKey, { tags: remaining }, this.state);
          this.refreshAnnotations();
        });
      }
      if (this._addingTagAnnKey === annKey) {
        const tInput = tagsRow.createEl("input", {
          type: "text",
          cls: "tzs-pdf-ann-tag-input",
        });
        tInput.placeholder = "Add tag… (Enter)";
        tInput.addEventListener("click", (ev) => ev.stopPropagation());
        tInput.addEventListener("mousedown", (ev) => ev.stopPropagation());
        let committed = false;
        const commitTag = async () => {
          if (committed) return;
          committed = true;
          const val = tInput.value.replace(/,+$/g, "").trim();
          this._addingTagAnnKey = "";
          if (val && !curTags.includes(val)) {
            await this.plugin.updateReaderAnnotation(this.getScopeKey(), annKey, { tags: curTags.concat([val]) }, this.state);
            this.refreshAnnotations();
          } else {
            this.renderSidebar();
          }
        };
        tInput.addEventListener("keydown", (ev) => {
          ev.stopPropagation();
          if (ev.key === "Enter" || ev.key === ",") {
            ev.preventDefault();
            commitTag().catch(() => {});
          } else if (ev.key === "Escape") {
            ev.preventDefault();
            committed = true;
            this._addingTagAnnKey = "";
            this.renderSidebar();
          }
        });
        tInput.addEventListener("blur", () => {
          commitTag().catch(() => {});
        });
        setTimeout(() => { if (tInput.isConnected) tInput.focus(); }, 15);
      } else {
        const addTagsBtn = tagsRow.createEl("button", {
          type: "button",
          cls: "tzs-pdf-add-tags-btn",
          text: "Add tags…",
        });
        addTagsBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this._addingTagAnnKey = annKey;
          this.renderSidebar();
        });
      }

      card.addEventListener("click", () => {
        if (this._editingAnnKey === annKey) return;
        const dDoc = getDoc(card);
        const sel = dDoc && dDoc.getSelection ? dDoc.getSelection() : null;
        if (sel && !sel.isCollapsed && sel.anchorNode && card.contains(sel.anchorNode)) return;
        this._selectedAnnKey = annKey;
        this.jumpToTarget(pgNum, annKey);
      });
      card.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        this._selectedAnnKey = annKey;
        this._renderedPages.forEach((_e, pn) => this.paintPageAnnotations(pn));
        this.openAnnotationContextMenu(ev, raw, pgNum);
      });
    }

    if (filtered.length > shownCount) {
      const pager = hostEl.createDiv({ cls: "tzs-pdf-ann-pager" });
      pager.createSpan({ cls: "tzs-muted", text: "Showing " + shownCount + " of " + filtered.length });
      const moreBtn = pager.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Load +200" });
      moreBtn.addEventListener("click", () => {
        this._annDisplayLimit = shownCount + 200;
        this.renderSidebar();
      });
      const allRowBtn = pager.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Show all" });
      allRowBtn.addEventListener("click", () => {
        this._annDisplayLimit = filtered.length;
        this.renderSidebar();
      });
    }
    };
    renderList();
  }

  async renderOutlineInto(hostEl) {
    if (!this._pdfDoc || !hostEl) return;
    if (!this._outlineLoaded) {
      this._outlineLoaded = true;
      try {
        this._outline = await this._pdfDoc.getOutline();
      } catch (_err) {
        this._outline = [];
      }
    }
    const items = Array.isArray(this._outline) ? this._outline : [];
    if (!items.length) {
      hostEl.createDiv({ cls: "tzs-empty", text: "No embedded table of contents in this PDF." });
      return;
    }
    const walk = (list, depth) => {
      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        const row = hostEl.createEl("button", {
          type: "button",
          cls: "tzs-pdf-outline-item",
          text: String(it.title || "Section"),
        });
        row.style.paddingLeft = (8 + Math.min(4, depth) * 14) + "px";
        row.addEventListener("click", async () => {
          try {
            let dest = it.dest;
            if (typeof dest === "string") dest = await this._pdfDoc.getDestination(dest);
            if (Array.isArray(dest) && dest[0]) {
              const pIdx = await this._pdfDoc.getPageIndex(dest[0]);
              this.scrollToPage(pIdx + 1);
            }
          } catch (_err) {}
        });
        if (Array.isArray(it.items) && it.items.length) walk(it.items, depth + 1);
      }
    };
    walk(items, 0);
  }
}

class ZoteroPdfAnnotationsView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this._renderedIdentity = "";
  }

  getViewType() {
    return PDF_ANNOTATIONS_VIEW_TYPE;
  }

  getDisplayText() {
    return "Zotero PDF Annotations";
  }

  getIcon() {
    return "highlighter";
  }

  async onOpen() {
    if (this.titleEl) this.titleEl.textContent = this.getDisplayText();
    if (this.leaf && typeof this.leaf.updateHeader === "function") {
      try { this.leaf.updateHeader(); } catch (_err) {}
    }
    this.render();
    this.plugin.refreshPdfReaderLayout();
  }

  async onClose() {
    if (this._uheadDestroyPop && typeof this._uheadDestroyPop === "function") {
      try { this._uheadDestroyPop(); } catch (_err) {}
      this._uheadDestroyPop = null;
    }
    setTimeout(() => this.plugin.refreshPdfReaderLayout(), 0);
  }

  render() {
    if (this._uheadDestroyPop && typeof this._uheadDestroyPop === "function") {
      try { this._uheadDestroyPop(); } catch (_err) {}
      this._uheadDestroyPop = null;
    }
    if (this.titleEl) this.titleEl.textContent = this.getDisplayText();
    if (this.leaf && typeof this.leaf.updateHeader === "function") {
      try { this.leaf.updateHeader(); } catch (_err) {}
    }
    const container = this.containerEl.children[1];
    if (!container) return;
    container.empty();

    const doc = getDoc(container);
    const effTheme = this.plugin && typeof this.plugin.getEffectiveTheme === "function"
      ? this.plugin.getEffectiveTheme(doc)
      : "dark";
    const pdfView = this.plugin.getActivePdfReaderView();
    this._renderedIdentity = pdfView ? pdfView.getIdentityKey() : "";
    const activePdfLabel = pdfView
      ? (pdfView.state.title || pdfView.state.filename || "Active PDF")
      : "Annotations & Outline";
    const pane = container.createDiv({
      cls: "tzs-sidebar-pane" + (this.plugin.settings && this.plugin.settings.typeBadgeStyle !== "tinted" ? " is-muted-type-badges" : ""),
    });
    const headerWrap = pane.createDiv({ cls: "tzs-insp-head-wrap" });
    const headerCard = headerWrap.createDiv({ cls: "tzs-sent-head-card tzs-insp-head-card tzs-col-head-card" });
    if (guideUi && typeof guideUi.renderUnifiedHeader === "function") {
      const uhead = guideUi.renderUnifiedHeader(headerCard, this.app, {
        variant: "sidebar",
        logoClass: "tzs-sent-logo-box",
        titleClass: "tzs-sent-title",
        subtitleClass: "tzs-sent-sub",
        rightClass: "tzs-sent-head-acts",
        dockClass: "tzs-sent-dock",
        tone: "zotero",
        stageId: "l0",
        microLabel: "READER",
        selfTarget: "pdf-annotations",
        bentoSvg: bento.renderSyncLogoBentoSVG(effTheme),
        title: "PDF Annotations",
        subtitle: activePdfLabel,
        navView: this,
        onOpenCompanion: (target, sb) => {
          if (target === "zotero-desk" && this.plugin && typeof this.plugin.openCommandCenter === "function") {
            this.plugin.openCommandCenter("sync", undefined, sb);
            return;
          }
          if (this.plugin && typeof this.plugin.openSuiteCompanion === "function") {
            const sel = typeof this.plugin.getActiveInspectorItem === "function" ? this.plugin.getActiveInspectorItem() : null;
            this.plugin.openSuiteCompanion(target, sel, sb);
          }
        },
      });
      this._uheadDestroyPop = (uhead && uhead.destroyPop) || null;
      const acts = uhead.rightEl;
      const inlineBtn = acts.createEl("button", {
        type: "button",
        cls: "aa-subrow-tool-btn",
      });
      applyIcon(inlineBtn, "panel-left-close", "◧");
      setTip(inlineBtn, "Move PDF Annotations back inside the PDF Reader tab");
      inlineBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.plugin.undockPdfAnnotationsToInline();
      });
      if (typeof guideUi.appendSuiteDoctorButton === "function") {
        guideUi.appendSuiteDoctorButton(acts, this.app, {
          compact: true,
          sourcePluginId: "taxonomy-zotero-sync",
          sourcePluginName: "Zotero PDF Annotations",
        });
      }
      const annGuideBtn = acts.createEl("button", { type: "button", cls: "aa-guide-icon-btn is-compact" });
      annGuideBtn.setAttribute("aria-label", "Open Zotero Desk & PDF Annotations Visual Guide");
      if (typeof guideUi.mountGuideQuestionIcon === "function") {
        guideUi.mountGuideQuestionIcon(annGuideBtn, 13);
      } else {
        annGuideBtn.textContent = "?";
      }
      setTip(annGuideBtn, "Open Zotero Desk & PDF Annotations Visual Guide");
      annGuideBtn.addEventListener("click", () => {
        if (this.plugin && typeof this.plugin.openQuickGuideModal === "function") {
          this.plugin.openQuickGuideModal(annGuideBtn, "overview");
        }
      });
      const annOrb = acts.createEl("button", { type: "button", cls: "tzs-aa-mark is-icon-only" });
      setTip(annOrb, "Aporia Atelier · Zotero PDF Annotations");
      bento.mountSvg(annOrb, bento.renderAporiaAtelierEmblemSVG(effTheme, 16));
      annOrb.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (typeof guideUi.openPipelineGuideModal === "function") {
          guideUi.openPipelineGuideModal(this.app, { stageId: "l0", sourceEl: annOrb });
        }
      });
    }

    if (!pdfView) {
      const body = pane.createDiv({ cls: "tzs-sidebar-body" });
      body.createDiv({ cls: "tzs-empty", text: "Open any PDF from Zotero Desk to view and filter its annotations & outline in the Left Sidebar." });
      return;
    }

    const tabs = pane.createDiv({ cls: "tzs-pdf-sidebar-nav" });
    pdfView.renderSidebarNavBar(tabs, () => this.render(), false);

    const body = pane.createDiv({ cls: "tzs-sidebar-body" });
    pdfView.renderSidebarInto(body);
  }
}

module.exports = {
  PDF_VIEW_TYPE,
  PDF_ANNOTATIONS_VIEW_TYPE,
  ZoteroPdfReaderView,
  ZoteroPdfAnnotationsView,
};
