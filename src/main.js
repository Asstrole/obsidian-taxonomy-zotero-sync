"use strict";
const obsidian = require("obsidian");
const core = require("./core/zotero-sync-core.js");
const templateCore = require("./core/template-core.js");
const sentinel = require("./core/sentinel-core.js");
const bento = require("./ui/bento-svg.js");
const { PDF_VIEW_TYPE, PDF_ANNOTATIONS_VIEW_TYPE, ZoteroPdfReaderView, ZoteroPdfAnnotationsView } = require("./ui/pdf-reader-view.js");
const { mountSanitizedNoteHtml, RichNoteEditorAdapter } = require("./ui/note-editor-adapter.js");
const { TemplateStudioModal } = require("./ui/template-studio-modal.js");
const {
  appendPipelineStagePill,
  appendSuiteDoctorButton,
  appendBetaBadge,
  mountGuideQuestionIcon,
  renderDoctorPulseSvg,
  getObsidianChronicleRuntime,
  openModalInHostDoc,
  openStudioGuideModal,
  openSuiteDoctorOrFallback,
  showWindowAwareNotice,
  bindWorkspaceNavButtons,
  openWorkspaceMoreMenu,
  dismissActiveWorkspaceMenu,
  teardownFloatingSuiteDocks,
  teardownSuiteWorkspaceHistoryIfEmpty,
  installSuiteMultiWindowMenuGuard,
  teardownSuiteMultiWindowMenuGuard,
  syncActiveWindowForTarget,
  renderUnifiedHeader,
  renderSuiteCompanionDock,
  pipeCore,
} = require("./ui/pipeline-guide-ui.js");

const {
  ItemView,
  Menu,
  Modal,
  Notice,
  Setting,
  Plugin,
  PluginSettingTab,
  MarkdownView,
  TFile,
  Platform,
  normalizePath,
  requestUrl,
  loadPdfJs,
  setIcon,
} = obsidian;

const VIEW_TYPE = "taxonomy-zotero-sync-cc";
const COLLECTIONS_VIEW_TYPE = "taxonomy-zotero-sync-collections";
const INSPECTOR_VIEW_TYPE = "taxonomy-zotero-sync-inspector";
const SENTINEL_SIDEBAR_VIEW_TYPE = "taxonomy-zotero-sync-sentinel";
const NOTE_VIEW_TYPE = "taxonomy-zotero-sync-note";
const SECRET_API_KEY_ID = "taxonomy-zotero-sync-api-key";
const INDEX_CACHE_FILE = "sync-index.json";
const LOCAL_ANNOTATIONS_FILE = "local-annotations.json";
const PDF_CACHE_MAX = 12;

const DEFAULT_VISIBLE_COLUMNS = {
  creators: true,
  year: true,
  files: true,
  annotationCount: true,
  status: true,
  suite: true,
  itemType: false,
  dateAdded: false,
  dateModified: false,
  publisher: false,
  publicationTitle: false,
  attachmentCount: false,
  noteCount: false,
  extra: false,
  citekey: false,
  doi: false,
  lastRead: false,
};

const LIBRARY_COLUMNS = [
  { id: "title", label: "Title", tip: "Item title — double-click row to open or create its Literature Note (click header to sort)", sortable: true, required: true, defaultPx: null, minPx: 150, maxPx: 600 },
  { id: "creators", label: "Creator(s)", tip: "Authors or editors (click to sort)", sortable: true, defaultPx: 116, minPx: 70, maxPx: 320 },
  { id: "year", label: "Year", tip: "Publication year (click to sort)", sortable: true, defaultPx: 54, minPx: 44, maxPx: 110 },
  { id: "files", label: "Type", menuLabel: "Type (PDF / EXCAL / MD)", tip: "Primary attachment or note type (click badge to open)", sortable: false, defaultPx: 62, minPx: 44, maxPx: 150 },
  { id: "annotationCount", label: "Anns", menuLabel: "Annotations (Anns)", tip: "Annotations — Total Zotero PDF highlights, underlines, sticky notes, and crops (click to sort)", sortable: true, defaultPx: 64, minPx: 52, maxPx: 110 },
  { id: "status", label: "Status", tip: "Literature Note sync status — Synced, Delta (pending changes), or + Import (click pill to sync)", sortable: true, defaultPx: 118, minPx: 96, maxPx: 170 },
  { id: "suite", label: "Suite", menuLabel: "Aporia Atelier Suite (Triage · VB · Audit)", tip: "Aporia Atelier Suite — Taxonomy Triage tier, Visual Book, and Citation Provenance status (click badge or ⋯ to run actions)", sortable: true, defaultPx: 122, minPx: 88, maxPx: 220 },
  { id: "itemType", label: "Kind", menuLabel: "Item Type (Article, Book…)", tip: "Bibliographic item type (Article, Book, Thesis, Preprint…)", sortable: true, defaultPx: 86, minPx: 64, maxPx: 160 },
  { id: "dateAdded", label: "Added", menuLabel: "Date Added", tip: "Date item was added to Zotero (click to sort)", sortable: true, defaultPx: 92, minPx: 76, maxPx: 150 },
  { id: "dateModified", label: "Modified", menuLabel: "Date Modified", tip: "Date item was last modified in Zotero (click to sort)", sortable: true, defaultPx: 92, minPx: 76, maxPx: 150 },
  { id: "publisher", label: "Publisher", tip: "Publisher or issuing organization (click to sort)", sortable: true, defaultPx: 120, minPx: 76, maxPx: 280 },
  { id: "publicationTitle", label: "Publication", tip: "Journal, book, or proceedings title (click to sort)", sortable: true, defaultPx: 140, minPx: 80, maxPx: 320 },
  { id: "attachmentCount", label: "Atts", menuLabel: "Attachments (count)", tip: "Attachments — Total linked files and snapshots on this item", sortable: true, defaultPx: 52, minPx: 42, maxPx: 100 },
  { id: "noteCount", label: "Notes", menuLabel: "Notes (count)", tip: "Notes — Total Zotero child notes linked to this item", sortable: true, defaultPx: 54, minPx: 44, maxPx: 100 },
  { id: "extra", label: "Extra", tip: "Zotero Extra field (citation keys, archive notes, metadata)", sortable: true, defaultPx: 130, minPx: 76, maxPx: 320 },
  { id: "citekey", label: "Citekey", tip: "Better BibTeX / native Zotero citation key (click to sort)", sortable: true, defaultPx: 130, minPx: 80, maxPx: 260 },
  { id: "doi", label: "DOI", tip: "Digital Object Identifier (click to sort)", sortable: true, defaultPx: 140, minPx: 80, maxPx: 300 },
  { id: "lastRead", label: "Last Read", menuLabel: "Last Read", tip: "Last Read — Most recent time you opened this PDF or note in Zotero Desk", sortable: true, defaultPx: 126, minPx: 96, maxPx: 190 },
];

const DEFAULT_SETTINGS = {
  useLocalApi: true,
  localPort: 23119,
  useWebApiFallback: false,
  webUserId: "",
  literatureFolder: "_Literature_Notes",
  attachmentFolder: "_Attachments",
  mirrorCollectionTree: false,
  showSemanticLabels: true,
  zoteroStoragePath: "",
  enableHoverLoupe: true,
  inspectorVisualPreview: true,
  badgeHoverPreview: false,
  enableWriteBackBar: true,
  enableWriteBackRequests: true,
  syncGroups: true,
  autoSyncOnLoad: true,
  enableBackgroundAutoSync: true,
  autoSyncIntervalSec: 45,
  syncLiteratureNotesBackToZotero: true,
  syncLiteratureNoteMode: "link-and-note", // "link-and-note" | "link-only" | "off"
  syncSuiteAssetsBackToZotero: true,
  syncDefaultsV2Migrated: false,
  lastSyncIso: null,
  themeMode: "auto", // "auto" | "oled-dark" | "light"
  libraryCursors: {}, // { "users/0": 123, "groups/412": 88 }
  leftPanePx: 220,
  rightPanePx: 320,
  leftPaneCollapsed: false,
  rightPaneCollapsed: false,
  sortBy: "dateModified",
  sortDir: "desc",
  visibleColumns: Object.assign({}, DEFAULT_VISIBLE_COLUMNS),
  columnOrder: [],
  columnWidths: {},
  bannerCollapsed: false,
  compactMode: false,
  tableDensity: "comfortable", // "comfortable" | "dense"
  libraryLayoutMode: "table", // "table" | "cards"
  typeBadgeStyle: "muted", // "muted" | "tinted"
  folderIconStyle: "zotero-blue", // "zotero-blue" | "classic-gold"
  collectionsAutoCollapse: "manual", // "manual" | "accordion" | "auto-close"
  tagDrawerPx: 170,
  tagDrawerScope: "collection", // "collection" | "all"
  tagDrawerOpen: true,
  quickViewsOpen: false,
  groupLibsOpen: true,
  defaultPdfOpenMode: "tab", // "tab" | "lightbox" | "zotero"
  pdfReaderSidebarOpen: true,
  autoSyncReaderHighlights: true,
  autoSyncNoteEdits: true,
  pdfReaderDefaultMigrated: false,
  pdfDarkAutoV2Migrated: false,
  darkPdfMode: true,
  visualPreviewTheme: "auto", // "auto" (follows Dark/Light theme) | "dark" | "original"
  pdfReaderTheme: "auto", // "auto" | "original" | "snow" | "sepia" | "dark" | "black"
  pdfReaderFontSize: 100, // 80 - 160
  noteEditorFont: "",
  noteFullPaneMode: true,
  embeddedProvenanceDrawer: "top", // "top" | "bottom" | "off"
  embeddedProvenanceExpanded: false,
  highlightImportMode: "notetaker", // "notetaker" | "zotero-html" | "markdown"
  importTemplatesConfig: null,
};

function setObsTip(el, text) {
  if (!el || !text) return;
  el.setAttribute("aria-label", String(text));
  el.setAttribute("data-tooltip-position", "top");
}

function bindTzsAporiaClick(el, appRef, tipBase) {
  const cmds = appRef && appRef.commands && appRef.commands.commands;
  if (!el || !cmds) return;
  const targetCmd = cmds["taxonomy-pdf-triage:open-command-center"]
    ? "taxonomy-pdf-triage:open-command-center"
    : cmds["taxonomy-zotero-sync:open-quick-guide"]
      ? "taxonomy-zotero-sync:open-quick-guide"
      : "";
  if (!targetCmd) return;
  el.classList.add("is-clickable");
  el.setAttribute("role", "button");
  el.setAttribute("tabindex", "0");
  const destLabel = targetCmd.indexOf("open-command-center") >= 0 ? "Command Center" : "Zotero Desk Guide";
  setObsTip(el, tipBase + " · Click to open " + destLabel);
  const go = (ev) => {
    if (ev) { ev.preventDefault(); ev.stopPropagation(); }
    try { appRef.commands.executeCommandById(targetCmd); } catch (_err) {}
  };
  el.addEventListener("click", go);
  el.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" || ev.key === " ") go(ev);
  });
}

function applyIcon(el, iconName, fallbackText) {
  if (!el) return;
  if (typeof setIcon === "function") {
    setIcon(el, iconName);
  } else {
    el.textContent = fallbackText;
  }
}

function getItemKindBadge(itemType) {
  const key = String(itemType || "").trim();
  const meta = core.getItemTypeMeta(key);
  const map = {
    journalArticle: { label: "ARTICLE", cls: "is-type-html" },
    magazineArticle: { label: "ARTICLE", cls: "is-type-html" },
    newspaperArticle: { label: "ARTICLE", cls: "is-type-html" },
    book: { label: "BOOK", cls: "is-type-csv" },
    bookSection: { label: "CHAPTER", cls: "is-type-csv" },
    thesis: { label: "THESIS", cls: "is-type-md" },
    report: { label: "REPORT", cls: "is-type-md" },
    preprint: { label: "PREPRINT", cls: "is-type-svg" },
    conferencePaper: { label: "CONF", cls: "is-type-archive" },
    webpage: { label: "WEB", cls: "is-type-html" },
    blogPost: { label: "WEB", cls: "is-type-html" },
  };
  const spec = map[key] || { label: String(meta.label || "Item").toUpperCase().slice(0, 7), cls: "is-type-other" };
  return { label: spec.label, cls: spec.cls, fullLabel: meta.label || "Item" };
}

function renderItemTypePills(plugin, parentEl, item, opts) {
  if (!parentEl || !item) return 0;
  const showAll = Boolean(opts && opts.showAll);
  const collapsedOnly = Boolean(opts && opts.collapsedOnly);
  let count = 0;
  const addPill = (label, cls, tip, onClick, previewSpec) => {
    const btn = parentEl.createEl("button", { type: "button", cls: "tzs-type-pill " + cls, text: label });
    setObsTip(btn, tip);
    if (previewSpec && plugin.settings && plugin.settings.badgeHoverPreview === true) {
      btn.addEventListener("mouseenter", () => plugin.scheduleBadgeHoverPreview(btn, previewSpec));
      btn.addEventListener("mouseleave", () => plugin.hideBadgeHoverPreview());
      btn.addEventListener("mousedown", () => plugin.hideBadgeHoverPreview());
    }
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      plugin.hideBadgeHoverPreview();
      onClick(btn);
    });
    count++;
  };
  if (item.hasPdf) {
    const pdfPrevSpec = {
      kind: "pdf",
      libraryScope: item.libraryScope,
      attachmentKey: item.primaryPdf ? item.primaryPdf.key : "",
      filename: item.primaryPdf ? item.primaryPdf.filename : "",
      title: item.title,
      isVisualBook: Boolean(item.primaryPdf && core.isVisualBookAttachment(item.primaryPdf)),
    };
    addPill("PDF", "is-type-pdf", "Open primary PDF (In-Tab Reader / Lightbox / Zotero per settings)", (btn) => {
      plugin.openAttachmentOrNoteTarget({
        attachmentKey: item.primaryPdf ? item.primaryPdf.key : "",
        parentKey: item.key,
        libraryScope: item.libraryScope,
        filename: item.primaryPdf ? item.primaryPdf.filename : "",
        label: item.title,
        badge: { kind: "pdf", canLightbox: "pdf" },
        openUrl: item.pdfUri,
        selectUri: item.selectUri,
      }, { sourceEl: btn });
    }, pdfPrevSpec);
    if (collapsedOnly) return count;
  }
  if (item.excalPath || item.zoteroExcalUrl) {
    addPill("EXCAL", "is-type-excal", item.excalPath ? "Open Excalidraw Visual Book in Obsidian" : "Open linked Excalidraw Visual Book", async (btn) => {
      if (item.excalPath) {
        const f = plugin.app.vault.getAbstractFileByPath(item.excalPath);
        if (f instanceof TFile) {
          await plugin.openFileInObsidianPane(f, "tab", btn);
          return;
        }
      }
      if (item.zoteroExcalUrl) await plugin.openAttachmentOrNoteTarget({ openUrl: item.zoteroExcalUrl }, { sourceEl: btn });
    });
    if (collapsedOnly) return count;
  }
  if (item.svgPath || item.zoteroSvgUri) {
    const svgChild = (item.children || []).find((c) => c.badge && c.badge.kind === "svg");
    const svgPrevSpec = svgChild
      ? { kind: "svg", libraryScope: svgChild.libraryScope || item.libraryScope, attachmentKey: svgChild.attachmentKey || "", vaultPath: svgChild.vaultPath || "", filename: svgChild.filename || "", title: item.title, isVisualBook: true }
      : (item.svgPath ? { kind: "svg", vaultPath: item.svgPath, title: item.title, isVisualBook: true } : null);
    addPill("SVG", "is-type-svg", item.svgPath ? "Preview SVG board in Lightbox" : "Preview SVG attachment in Lightbox", (btn) => {
      if (svgChild) plugin.openAttachmentOrNoteTarget(svgChild, { sourceEl: btn });
      else if (item.svgPath) plugin.openAttachmentOrNoteTarget({ vaultPath: item.svgPath, label: item.title, badge: { kind: "svg", canLightbox: "image" } }, { sourceEl: btn });
      else if (item.zoteroSvgUri) plugin.openZoteroTarget(item.zoteroSvgUri);
    }, svgPrevSpec);
    if (collapsedOnly) return count;
  }
  if (item.notePath) {
    addPill("MD", "is-type-md", "Open synced Literature Note in Obsidian", async (btn) => {
      const f = plugin.app.vault.getAbstractFileByPath(item.notePath);
      if (f instanceof TFile) await plugin.openFileInObsidianPane(f, "tab", btn);
    });
    if (collapsedOnly) return count;
  }
  if (item.htmlUri && (!item.hasPdf || showAll)) {
    addPill("HTML", "is-type-html", "Open HTML snapshot in Zotero", () => {
      plugin.openZoteroTarget(item.htmlUri);
    }, { kind: "html", title: item.title, label: "HTML Snapshot" });
    if (collapsedOnly) return count;
  }
  if (item.childNoteCount > 0 && (showAll || collapsedOnly || count < 4)) {
    const nLbl = item.childNoteCount === 1 ? "1 Zotero child note" : item.childNoteCount + " Zotero child notes";
    addPill("NOTE", "is-type-csv", "Expand & preview " + nLbl, () => {
      const bs = plugin.browserState;
      bs.selectedItemId = item.id;
      bs.expandedItemIds.add(item.id);
      const firstNote = (item.children || []).find((c) => c.subType === "note");
      if (firstNote) bs.selectedSubItemKey = firstNote.id;
      plugin.refreshWorkspaceViews();
    });
  }
  return count;
}

function getSafeDoc(el) {
  if (el && el.ownerDocument) return el.ownerDocument;
  if (typeof activeDocument !== "undefined") return activeDocument;
  if (typeof document !== "undefined") return document;
  return null;
}

function makeDotSpan(parent, hex) {
  const norm = core.normalizeHex(hex, "#7E8386");
  const cls = core.isNearWhiteHex(norm) ? "tzs-dot is-white-dot" : "tzs-dot";
  const span = parent.createSpan({ cls, text: "●" });
  span.style.color = norm;
  return span;
}

const SVG_NS_URI = "http://www.w3.org/2000/svg";

function svgCreateEl(doc, tag, attrs, parent) {
  const el = doc.createElementNS(SVG_NS_URI, tag);
  if (attrs) {
    const keys = Object.keys(attrs);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (attrs[k] !== undefined && attrs[k] !== null) {
        el.setAttribute(k, String(attrs[k]));
      }
    }
  }
  if (parent) parent.appendChild(el);
  return el;
}

function renderZoteroRowVectorIcon(parentEl, target, opts) {
  if (!parentEl) return null;
  const doc = getSafeDoc(parentEl);
  if (!doc) return null;
  const o = opts && typeof opts === "object" ? opts : {};
  const spec = core.resolveZoteroRowIconSpec(target);
  const isAnn = spec.category === "annotation";
  const sz = o.size || (isAnn ? 15 : 16);
  const wrap = parentEl.createSpan({
    cls: "tzs-vtype-icon is-cat-" + spec.category + " is-glyph-" + spec.glyph + (o.extraCls ? " " + o.extraCls : ""),
  });
  if (!o.noTooltip && spec.label) {
    setObsTip(wrap, spec.label);
  }
  const svg = svgCreateEl(doc, "svg", {
    viewBox: "0 0 16 16",
    width: sz,
    height: sz,
    "aria-hidden": "true",
    focusable: "false",
  }, wrap);

  const pageFill = "var(--tzs-vico-page, #f1f5f9)";
  const pageStroke = "var(--tzs-vico-page-stroke, #64748b)";
  const ruleStroke = "var(--tzs-vico-rule, #64748b)";
  const g = spec.glyph;

  if (isAnn) {
    const hex = spec.color || "#FFD400";
    const borderCol = spec.isNearWhite ? "#64748b" : hex;
    const glyphCol = spec.isNearWhite ? "var(--tzs-text, #cbd5e1)" : hex;
    if (g === "ann-note") {
      svgCreateEl(doc, "rect", {
        x: "2", y: "1.8", width: "12", height: "12.4", rx: "2.1",
        fill: hex, "fill-opacity": spec.isNearWhite ? "0.85" : "0.24",
        stroke: borderCol, "stroke-width": "1.25",
      }, svg);
      svgCreateEl(doc, "rect", {
        x: "2", y: "1.8", width: "12", height: "3.1", rx: "1.2",
        fill: borderCol, "fill-opacity": "0.9",
      }, svg);
      svgCreateEl(doc, "line", { x1: "4.5", y1: "7.5", x2: "11.5", y2: "7.5", stroke: glyphCol, "stroke-width": "1.25", "stroke-linecap": "round" }, svg);
      svgCreateEl(doc, "line", { x1: "4.5", y1: "10.3", x2: "9.8", y2: "10.3", stroke: glyphCol, "stroke-width": "1.25", "stroke-linecap": "round" }, svg);
    } else if (g === "ann-area") {
      svgCreateEl(doc, "rect", {
        x: "2", y: "2", width: "12", height: "12", rx: "2.2",
        fill: hex, "fill-opacity": spec.isNearWhite ? "0.7" : "0.2",
        stroke: borderCol, "stroke-width": "1.3", "stroke-dasharray": "2.2 1.5",
      }, svg);
      svgCreateEl(doc, "path", {
        d: "M4.5 10.8 L6.8 7.8 L8.7 9.7 L10.3 8.1 L11.8 10.8 Z",
        fill: glyphCol, "fill-opacity": "0.85",
      }, svg);
      svgCreateEl(doc, "circle", { cx: "10.6", cy: "5.4", r: "1.2", fill: glyphCol }, svg);
    } else {
      svgCreateEl(doc, "rect", {
        x: "1.5", y: "1.5", width: "13", height: "13", rx: "3",
        fill: hex, "fill-opacity": spec.isNearWhite ? "0.86" : "0.22",
        stroke: borderCol, "stroke-width": "1.3",
      }, svg);
      svgCreateEl(doc, "path", {
        d: "M5.3 10.2 L8 3.9 L10.7 10.2 M6.1 8.3 H9.9",
        fill: "none", stroke: spec.isNearWhite ? "#334155" : glyphCol,
        "stroke-width": "1.55", "stroke-linecap": "round", "stroke-linejoin": "round",
      }, svg);
      svgCreateEl(doc, "rect", {
        x: "3.8", y: "11.5", width: "8.4", height: g === "ann-underline" ? "1.1" : "1.7", rx: "0.6",
        fill: borderCol,
      }, svg);
    }
    return wrap;
  }

  if (g === "zotero-note") {
    svgCreateEl(doc, "rect", {
      x: "2.4", y: "1.4", width: "11.2", height: "13.2", rx: "1.7",
      fill: "var(--tzs-vico-note-bg, #fef9c3)", stroke: "#ca8a04", "stroke-width": "1.15",
    }, svg);
    svgCreateEl(doc, "path", {
      d: "M2.4 3.1 C2.4 2.15 3.15 1.4 4.1 1.4 H11.9 C12.85 1.4 13.6 2.15 13.6 3.1 V4.7 H2.4 Z",
      fill: "#eab308",
    }, svg);
    svgCreateEl(doc, "line", { x1: "4.6", y1: "7.3", x2: "11.4", y2: "7.3", stroke: "#a16207", "stroke-width": "1.2", "stroke-linecap": "round" }, svg);
    svgCreateEl(doc, "line", { x1: "4.6", y1: "9.7", x2: "11.4", y2: "9.7", stroke: "#a16207", "stroke-width": "1.2", "stroke-linecap": "round" }, svg);
    svgCreateEl(doc, "line", { x1: "4.6", y1: "12.1", x2: "9.2", y2: "12.1", stroke: "#a16207", "stroke-width": "1.2", "stroke-linecap": "round" }, svg);
    return wrap;
  }

  if (g === "pdf") {
    svgCreateEl(doc, "path", {
      d: "M3 1.4 H10.4 L13.4 4.4 V13.4 C13.4 14.06 12.86 14.6 12.2 14.6 H3 C2.34 14.6 1.8 14.06 1.8 13.4 V2.6 C1.8 1.94 2.34 1.4 3 1.4 Z",
      fill: pageFill, stroke: pageStroke, "stroke-width": "1.1",
    }, svg);
    svgCreateEl(doc, "path", { d: "M10.3 1.5 V4.5 H13.3", fill: "none", stroke: pageStroke, "stroke-width": "1.05", "stroke-linejoin": "round" }, svg);
    svgCreateEl(doc, "rect", { x: "0.9", y: "3.1", width: "8.6", height: "4.1", rx: "1.1", fill: "#dc2626" }, svg);
    svgCreateEl(doc, "path", {
      d: "M2.3 6.1 V4.1 H3.3 C3.7 4.1 3.9 4.35 3.9 4.65 C3.9 4.95 3.7 5.2 3.3 5.2 H2.3 M4.9 6.1 V4.1 H5.7 C6.25 4.1 6.55 4.45 6.55 5.1 C6.55 5.75 6.25 6.1 5.7 6.1 Z M7.5 6.1 V4.1 H8.7 M7.5 5.1 H8.4",
      fill: "none", stroke: "#ffffff", "stroke-width": "0.78", "stroke-linecap": "round", "stroke-linejoin": "round",
    }, svg);
    svgCreateEl(doc, "path", {
      d: "M5.4 12.6 C6.9 9.0 9.6 8.9 11.1 12.0 C8.9 11.1 6.8 11.5 5.4 12.6 Z",
      fill: "none", stroke: "#dc2626", "stroke-width": "1.1", "stroke-linejoin": "round",
    }, svg);
    if (spec.isVisualBook) {
      svgCreateEl(doc, "circle", { cx: "12.4", cy: "12.5", r: "2.1", fill: "#10b981", stroke: "#0f172a", "stroke-width": "0.7" }, svg);
    }
    return wrap;
  }

  if (g === "web-link") {
    svgCreateEl(doc, "rect", {
      x: "1.6", y: "1.8", width: "11.4", height: "10.6", rx: "1.7",
      fill: pageFill, stroke: "#3b82f6", "stroke-width": "1.1",
    }, svg);
    svgCreateEl(doc, "path", {
      d: "M1.6 3.4 C1.6 2.5 2.3 1.8 3.2 1.8 H11.4 C12.3 1.8 13 2.5 13 3.4 V4.7 H1.6 Z",
      fill: "#2563eb",
    }, svg);
    svgCreateEl(doc, "circle", { cx: "3.3", cy: "3.25", r: "0.65", fill: "#dbeafe" }, svg);
    svgCreateEl(doc, "circle", { cx: "5.1", cy: "3.25", r: "0.65", fill: "#93c5fd" }, svg);
    svgCreateEl(doc, "line", { x1: "3.5", y1: "7.1", x2: "9.8", y2: "7.1", stroke: ruleStroke, "stroke-width": "1.15", "stroke-linecap": "round" }, svg);
    svgCreateEl(doc, "line", { x1: "3.5", y1: "9.4", x2: "7.8", y2: "9.4", stroke: ruleStroke, "stroke-width": "1.15", "stroke-linecap": "round" }, svg);
    svgCreateEl(doc, "circle", { cx: "11.7", cy: "11.7", r: "3.3", fill: "var(--tzs-card, #0f172a)", stroke: "#2563eb", "stroke-width": "1.05" }, svg);
    svgCreateEl(doc, "path", {
      d: "M10.4 12.4 L11.3 11.5 M11.9 10.9 L12.8 10.0 M10.1 11.6 L10.9 10.8 C11.3 10.4 11.9 10.4 12.3 10.8 M13.1 11.6 L12.3 12.4 C11.9 12.8 11.3 12.8 10.9 12.4",
      fill: "none", stroke: "#60a5fa", "stroke-width": "1.1", "stroke-linecap": "round",
    }, svg);
    return wrap;
  }

  if (g === "vault-md") {
    svgCreateEl(doc, "rect", {
      x: "2.3", y: "1.4", width: "11.4", height: "13.2", rx: "1.7",
      fill: pageFill, stroke: "#8b5cf6", "stroke-width": "1.15",
    }, svg);
    svgCreateEl(doc, "rect", { x: "2.3", y: "1.4", width: "2.4", height: "13.2", rx: "1.0", fill: "#7c3aed" }, svg);
    svgCreateEl(doc, "path", {
      d: "M6.3 8.6 V5.2 L8.0 7.1 L9.7 5.2 V8.6",
      fill: "none", stroke: "#7c3aed", "stroke-width": "1.25", "stroke-linecap": "round", "stroke-linejoin": "round",
    }, svg);
    svgCreateEl(doc, "line", { x1: "6.3", y1: "11.2", x2: "11.5", y2: "11.2", stroke: ruleStroke, "stroke-width": "1.15", "stroke-linecap": "round" }, svg);
    return wrap;
  }

  if (g === "visual-board") {
    svgCreateEl(doc, "rect", {
      x: "1.6", y: "2.0", width: "12.8", height: "12.0", rx: "2.0",
      fill: pageFill, stroke: "#10b981", "stroke-width": "1.2",
    }, svg);
    svgCreateEl(doc, "rect", { x: "3.3", y: "4.0", width: "4.0", height: "3.2", rx: "0.9", fill: "#10b981" }, svg);
    svgCreateEl(doc, "rect", { x: "8.7", y: "8.6", width: "4.0", height: "3.2", rx: "0.9", fill: "#0ea5e9" }, svg);
    svgCreateEl(doc, "path", { d: "M7.3 5.6 C8.8 5.6 8.2 10.2 8.7 10.2", fill: "none", stroke: "#059669", "stroke-width": "1.2", "stroke-linecap": "round" }, svg);
    return wrap;
  }

  if (g === "book") {
    svgCreateEl(doc, "rect", {
      x: "2.4", y: "1.5", width: "11.2", height: "13.0", rx: "1.8",
      fill: "#2563eb", stroke: "#1d4ed8", "stroke-width": "1.05",
    }, svg);
    svgCreateEl(doc, "rect", { x: "2.4", y: "1.5", width: "2.5", height: "13.0", rx: "1.0", fill: "#1e3a8a" }, svg);
    svgCreateEl(doc, "rect", { x: "4.5", y: "11.5", width: "8.1", height: "1.9", rx: "0.8", fill: "#f8fafc" }, svg);
    svgCreateEl(doc, "line", { x1: "6.4", y1: "4.8", x2: "11.4", y2: "4.8", stroke: "#dbeafe", "stroke-width": "1.25", "stroke-linecap": "round" }, svg);
    svgCreateEl(doc, "line", { x1: "6.4", y1: "7.2", x2: "10.2", y2: "7.2", stroke: "#93c5fd", "stroke-width": "1.15", "stroke-linecap": "round" }, svg);
    return wrap;
  }

  if (g === "book-section") {
    svgCreateEl(doc, "path", {
      d: "M1.6 3.0 C3.8 2.3 6.2 2.5 8 3.4 C9.8 2.5 12.2 2.3 14.4 3.0 V12.8 C12.2 12.1 9.8 12.3 8 13.2 C6.2 12.3 3.8 12.1 1.6 12.8 Z",
      fill: pageFill, stroke: "#2563eb", "stroke-width": "1.15", "stroke-linejoin": "round",
    }, svg);
    svgCreateEl(doc, "path", {
      d: "M8 3.4 C9.8 2.5 12.2 2.3 14.4 3.0 V12.8 C12.2 12.1 9.8 12.3 8 13.2 Z",
      fill: "#3b82f6", "fill-opacity": "0.26",
    }, svg);
    svgCreateEl(doc, "line", { x1: "8", y1: "3.4", x2: "8", y2: "13.2", stroke: "#2563eb", "stroke-width": "1.15" }, svg);
    svgCreateEl(doc, "line", { x1: "9.8", y1: "5.8", x2: "12.8", y2: "5.6", stroke: "#2563eb", "stroke-width": "1.1", "stroke-linecap": "round" }, svg);
    svgCreateEl(doc, "line", { x1: "9.8", y1: "8.2", x2: "12.8", y2: "8.0", stroke: "#2563eb", "stroke-width": "1.1", "stroke-linecap": "round" }, svg);
    return wrap;
  }

  if (g === "thesis") {
    svgCreateEl(doc, "polygon", { points: "8,2.0 14.6,5.2 8,8.4 1.4,5.2", fill: "#7c3aed", stroke: "#6d28d9", "stroke-width": "0.9" }, svg);
    svgCreateEl(doc, "path", { d: "M4.2 6.9 V10.6 C4.2 11.9 6.0 12.9 8 12.9 C10.0 12.9 11.8 11.9 11.8 10.6 V6.9", fill: "#8b5cf6", "fill-opacity": "0.28", stroke: "#7c3aed", "stroke-width": "1.2" }, svg);
    svgCreateEl(doc, "path", { d: "M13.6 5.7 V10.8", fill: "none", stroke: "#f59e0b", "stroke-width": "1.25", "stroke-linecap": "round" }, svg);
    svgCreateEl(doc, "circle", { cx: "13.6", cy: "11.3", r: "1.1", fill: "#f59e0b" }, svg);
    return wrap;
  }

  if (g === "webpage") {
    svgCreateEl(doc, "circle", { cx: "8", cy: "8", r: "6.1", fill: "#0ea5e9", "fill-opacity": "0.18", stroke: "#0284c7", "stroke-width": "1.2" }, svg);
    svgCreateEl(doc, "ellipse", { cx: "8", cy: "8", rx: "2.9", ry: "6.0", fill: "none", stroke: "#0284c7", "stroke-width": "1.05" }, svg);
    svgCreateEl(doc, "line", { x1: "2.1", y1: "8", x2: "13.9", y2: "8", stroke: "#0284c7", "stroke-width": "1.05" }, svg);
    return wrap;
  }

  if (g === "press") {
    svgCreateEl(doc, "rect", { x: "1.8", y: "2.2", width: "12.4", height: "11.6", rx: "1.6", fill: pageFill, stroke: pageStroke, "stroke-width": "1.15" }, svg);
    svgCreateEl(doc, "rect", { x: "3.4", y: "4.0", width: "9.2", height: "1.8", rx: "0.5", fill: "#475569" }, svg);
    svgCreateEl(doc, "rect", { x: "3.4", y: "7.2", width: "3.8", height: "4.6", rx: "0.6", fill: "#94a3b8" }, svg);
    svgCreateEl(doc, "line", { x1: "8.6", y1: "7.8", x2: "12.4", y2: "7.8", stroke: ruleStroke, "stroke-width": "1.1", "stroke-linecap": "round" }, svg);
    svgCreateEl(doc, "line", { x1: "8.6", y1: "10.0", x2: "12.4", y2: "10.0", stroke: ruleStroke, "stroke-width": "1.1", "stroke-linecap": "round" }, svg);
    svgCreateEl(doc, "line", { x1: "8.6", y1: "11.8", x2: "11.4", y2: "11.8", stroke: ruleStroke, "stroke-width": "1.1", "stroke-linecap": "round" }, svg);
    return wrap;
  }

  if (g === "video" || g === "media") {
    svgCreateEl(doc, "rect", { x: "1.6", y: "2.6", width: "12.8", height: "10.8", rx: "2.0", fill: "#f43f5e", "fill-opacity": "0.18", stroke: "#e11d48", "stroke-width": "1.2" }, svg);
    svgCreateEl(doc, "polygon", { points: "6.4,5.3 11.1,8.0 6.4,10.7", fill: "#e11d48" }, svg);
    return wrap;
  }

  if (g === "audio") {
    svgCreateEl(doc, "rect", { x: "1.8", y: "2.0", width: "12.4", height: "12.0", rx: "2.4", fill: "#14b8a6", "fill-opacity": "0.18", stroke: "#0d9488", "stroke-width": "1.2" }, svg);
    svgCreateEl(doc, "line", { x1: "4.8", y1: "6.5", x2: "4.8", y2: "9.5", stroke: "#0d9488", "stroke-width": "1.4", "stroke-linecap": "round" }, svg);
    svgCreateEl(doc, "line", { x1: "7.0", y1: "4.6", x2: "7.0", y2: "11.4", stroke: "#0d9488", "stroke-width": "1.4", "stroke-linecap": "round" }, svg);
    svgCreateEl(doc, "line", { x1: "9.2", y1: "5.8", x2: "9.2", y2: "10.2", stroke: "#0d9488", "stroke-width": "1.4", "stroke-linecap": "round" }, svg);
    svgCreateEl(doc, "line", { x1: "11.3", y1: "7.0", x2: "11.3", y2: "9.0", stroke: "#0d9488", "stroke-width": "1.4", "stroke-linecap": "round" }, svg);
    return wrap;
  }

  if (g === "dataset" || g === "table-doc") {
    const col = spec.accent || "#06b6d4";
    svgCreateEl(doc, "ellipse", { cx: "8", cy: "3.8", rx: "5.2", ry: "2.0", fill: col, "fill-opacity": "0.28", stroke: col, "stroke-width": "1.15" }, svg);
    svgCreateEl(doc, "path", { d: "M2.8 3.8 V12.0 C2.8 13.1 5.1 14.0 8 14.0 C10.9 14.0 13.2 13.1 13.2 12.0 V3.8", fill: col, "fill-opacity": "0.14", stroke: col, "stroke-width": "1.15" }, svg);
    svgCreateEl(doc, "path", { d: "M2.8 7.9 C2.8 9.0 5.1 9.9 8 9.9 C10.9 9.9 13.2 9.0 13.2 7.9", fill: "none", stroke: col, "stroke-width": "1.1" }, svg);
    return wrap;
  }

  if (g === "image" || g === "artwork") {
    const col = spec.accent || "#0ea5e9";
    svgCreateEl(doc, "rect", { x: "1.8", y: "2.2", width: "12.4", height: "11.6", rx: "1.8", fill: pageFill, stroke: col, "stroke-width": "1.2" }, svg);
    svgCreateEl(doc, "circle", { cx: "5.4", cy: "5.6", r: "1.3", fill: "#f59e0b" }, svg);
    svgCreateEl(doc, "path", { d: "M3.0 12.2 L6.6 8.2 L9.2 10.6 L11.0 8.8 L13.0 12.2 Z", fill: col, "fill-opacity": "0.75" }, svg);
    return wrap;
  }

  if (g === "legal") {
    svgCreateEl(doc, "line", { x1: "8", y1: "2.4", x2: "8", y2: "13.2", stroke: "#d97706", "stroke-width": "1.3", "stroke-linecap": "round" }, svg);
    svgCreateEl(doc, "line", { x1: "3.4", y1: "4.6", x2: "12.6", y2: "4.6", stroke: "#d97706", "stroke-width": "1.25", "stroke-linecap": "round" }, svg);
    svgCreateEl(doc, "path", { d: "M3.4 4.8 L1.9 8.8 H4.9 Z M12.6 4.8 L11.1 8.8 H14.1 Z", fill: "#f59e0b", "fill-opacity": "0.45", stroke: "#d97706", "stroke-width": "1.0", "stroke-linejoin": "round" }, svg);
    svgCreateEl(doc, "line", { x1: "5.2", y1: "13.4", x2: "10.8", y2: "13.4", stroke: "#d97706", "stroke-width": "1.4", "stroke-linecap": "round" }, svg);
    return wrap;
  }

  // Default scholarly lined document (`article`, `conference`, `preprint`, `report`, `file`)
  const acc = spec.accent || "#3b82f6";
  svgCreateEl(doc, "path", {
    d: "M3.1 1.4 H10.5 L13.6 4.5 V13.4 C13.6 14.06 13.06 14.6 12.4 14.6 H3.1 C2.44 14.6 1.9 14.06 1.9 13.4 V2.6 C1.9 1.94 2.44 1.4 3.1 1.4 Z",
    fill: pageFill, stroke: pageStroke, "stroke-width": "1.15",
  }, svg);
  svgCreateEl(doc, "path", {
    d: "M10.4 1.5 V4.6 H13.5",
    fill: "none", stroke: pageStroke, "stroke-width": "1.05", "stroke-linejoin": "round",
  }, svg);
  svgCreateEl(doc, "rect", { x: "4.1", y: "4.4", width: "4.8", height: "1.6", rx: "0.75", fill: acc }, svg);
  svgCreateEl(doc, "line", { x1: "4.2", y1: "7.7", x2: "11.5", y2: "7.7", stroke: ruleStroke, "stroke-width": "1.15", "stroke-linecap": "round" }, svg);
  svgCreateEl(doc, "line", { x1: "4.2", y1: "9.9", x2: "11.5", y2: "9.9", stroke: ruleStroke, "stroke-width": "1.15", "stroke-linecap": "round" }, svg);
  svgCreateEl(doc, "line", { x1: "4.2", y1: "12.1", x2: "9.2", y2: "12.1", stroke: ruleStroke, "stroke-width": "1.15", "stroke-linecap": "round" }, svg);
  if (g === "conference") {
    svgCreateEl(doc, "circle", { cx: "11.6", cy: "11.9", r: "1.8", fill: "#0ea5e9" }, svg);
  } else if (g === "preprint") {
    svgCreateEl(doc, "circle", { cx: "11.6", cy: "11.9", r: "1.8", fill: "#a855f7" }, svg);
  } else if (g === "report") {
    svgCreateEl(doc, "rect", { x: "5.4", y: "0.9", width: "4.8", height: "1.6", rx: "0.7", fill: "#10b981" }, svg);
  }
  return wrap;
}

/**
 * Guarded runtime loader for desktop-only Node helpers (profiles.ini / prefs.js auto-discovery
 * and direct Zotero storage PDF reads). Zero static Node imports so esbuild browser bundling
 * and mobile builds stay 100% clean.
 */
function tryGetDesktopNode() {
  if (!Platform || !Platform.isDesktopApp) return null;
  try {
    const g = typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : null;
    const req = g && typeof g["req" + "uire"] === "function" ? g["req" + "uire"] : null;
    if (!req) return null;
    return {
      fs: req("no" + "de:fs"),
      path: req("no" + "de:path"),
      os: req("no" + "de:os"),
    };
  } catch (_err) {
    return null;
  }
}

function discoverZoteroStoragePath() {
  const node = tryGetDesktopNode();
  if (!node) return "";
  const { fs, path, os } = node;
  const home = os.homedir();
  const candidates = [];

  // Parse profiles.ini for custom dataDir in prefs.js
  const profileRoots = [
    path.join(home, ".zotero", "zotero"),
    path.join(home, ".var", "app", "org.zotero.Zotero", ".zotero", "zotero"),
    path.join(home, "Library", "Application Support", "Zotero"),
    path.join(home, "AppData", "Roaming", "Zotero", "Zotero"),
  ];
  for (let i = 0; i < profileRoots.length; i++) {
    const root = profileRoots[i];
    const iniPath = path.join(root, "profiles.ini");
    if (!fs.existsSync(iniPath)) continue;
    try {
      const ini = fs.readFileSync(iniPath, "utf8");
      const lines = ini.split(/\r?\n/);
      let isRel = true;
      for (let li = 0; li < lines.length; li++) {
        const line = lines[li].trim();
        if (/^IsRelative=/i.test(line)) isRel = line.split("=")[1] !== "0";
        if (/^Path=/i.test(line)) {
          const pRaw = line.slice(5).trim();
          const profDir = isRel ? path.join(root, pRaw) : pRaw;
          const prefsPath = path.join(profDir, "prefs.js");
          if (fs.existsSync(prefsPath)) {
            const prefs = fs.readFileSync(prefsPath, "utf8");
            const dm = /user_pref\("extensions\.zotero\.dataDir",\s*"([^"]+)"\)/.exec(prefs);
            if (dm && dm[1]) candidates.push(path.join(dm[1], "storage"));
          }
        }
      }
    } catch (_err) {
      // Ignore unreadable profile directories.
    }
  }

  candidates.push(path.join(home, "Zotero", "storage"));
  candidates.push(path.join(home, ".var", "app", "org.zotero.Zotero", "Zotero", "storage"));
  for (let i = 0; i < candidates.length; i++) {
    try {
      if (fs.existsSync(candidates[i])) return candidates[i];
    } catch (_err) {
      // Continue.
    }
  }
  return "";
}

async function copyTextSafe(text, doc) {
  const s = String(text || "");
  try {
    const w = (doc && doc.defaultView) || (typeof window !== "undefined" ? window : null);
    if (w && w.navigator && w.navigator.clipboard && typeof w.navigator.clipboard.writeText === "function") {
      await w.navigator.clipboard.writeText(s);
      return true;
    }
  } catch (_err) {
    // Fallback below.
  }
  try {
    const d = doc || getSafeDoc();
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

// ── Lightweight HTTP Wrapper (Obsidian requestUrl only) ──────────────────

async function httpRequest({ url, method, headers, body, contentType }) {
  const opts = {
    url,
    method: method || "GET",
    headers: headers || {},
    throw: false,
  };
  if (body !== undefined) opts.body = body;
  if (contentType) opts.contentType = contentType;
  const res = await requestUrl(opts);
  return {
    status: res.status,
    headers: res.headers || {},
    get json() {
      try {
        return res.json;
      } catch (_err) {
        return null;
      }
    },
    get arrayBuffer() {
      return res.arrayBuffer;
    },
    get text() {
      return res.text || "";
    },
  };
}

// ── Small Input Modals for Opt-In Write-Back Actions ─────────────────────

function getTzsModalTheme(el) {
  const doc = (el && el.ownerDocument) || (typeof document !== "undefined" ? document : null);
  return doc && doc.body && doc.body.classList && doc.body.classList.contains("theme-light") ? "light" : "dark";
}

function appendTzsCornerSeal(parent, theme, app, tipBase, inModal = false) {
  const seal = parent.createEl("button", {
    type: "button",
    cls: `tzs-aa-corner-seal${inModal ? " is-in-modal" : ""}`,
  });
  setObsTip(seal, tipBase);
  bento.mountSvg(seal, bento.renderAporiaAtelierEmblemSVG(theme, 24));
  bindTzsAporiaClick(seal, app, tipBase);
  return seal;
}

function renderTzsModalHeader(modal, titleText, emblemLabel) {
  const { contentEl } = modal;
  if (modal.titleEl && modal.titleEl.parentElement) {
    modal.titleEl.empty();
    modal.titleEl.style.display = "none";
  }
  const theme = getTzsModalTheme(contentEl);
  const uhead = renderUnifiedHeader(contentEl, modal.app, {
    variant: "modal",
    inModal: true,
    extraClass: "tzs-aa-modal-head",
    tone: "zotero",
    stageId: "l0",
    stageInitialPage: "l0",
    bentoSvg: bento.renderSyncLogoBentoSVG(theme),
    title: titleText,
    titleTag: "h3",
  });
  const right = uhead.rightEl;
  if (typeof appendBetaBadge === "function") {
    appendBetaBadge(right, modal.app, {
      sourcePluginId: "taxonomy-zotero-sync",
      sourcePluginName: titleText,
    });
  }
  if (typeof appendSuiteDoctorButton === "function") {
    appendSuiteDoctorButton(right, modal.app, {
      compact: true,
      sourcePluginId: "taxonomy-zotero-sync",
      sourcePluginName: titleText,
    });
  }
  const tip = "Aporia Atelier · Scholarly Research Suite — " + (emblemLabel || titleText);
  appendTzsCornerSeal(right, theme, modal.app, tip, true);
  return uhead.rootEl;
}

class ZoteroDeskQuickGuideModal extends Modal {
  constructor(app, plugin, sourceEl, initialTab) {
    super(app);
    this.plugin = plugin;
    this.sourceEl = sourceEl || null;
    this.activeTab = initialTab || "overview";
  }

  open() {
    if (typeof openStudioGuideModal === "function") {
      const actions = [
        {
          label: "🧪 Try Sandbox PDF",
          accent: true,
          closeOnClick: true,
          tooltip: "Open an offline 2-page demo PDF with 3 pre-seeded highlights",
          onClick: () => {
            if (this.plugin && typeof this.plugin.launchSandboxPdfDemo === "function") {
              void this.plugin.launchSandboxPdfDemo();
            }
          },
        },
      ];
      const reg = typeof window !== "undefined" ? window.__researcherSuiteRegistry : null;
      if (reg && typeof reg.createLivingMicroStudy === "function") {
        actions.push({
          label: "Create Living Micro-Study",
          closeOnClick: true,
          onClick: () => { void reg.createLivingMicroStudy(); },
        });
      }
      actions.push(
        {
          label: "Annotation Search",
          closeOnClick: true,
          onClick: () => {
            if (this.plugin && typeof this.plugin.openSearchModal === "function") {
              this.plugin.openSearchModal("", this.sourceEl);
            } else if (this.plugin) {
              openModalInHostDoc(new AnnotationSearchModal(this.app, this.plugin, ""), this.sourceEl || null);
            }
          },
        },
        {
          label: "Template Studio",
          closeOnClick: true,
          onClick: () => {
            if (this.plugin && typeof this.plugin.openTemplateStudioModal === "function") {
              this.plugin.openTemplateStudioModal(this.sourceEl);
            } else if (this.plugin) {
              openModalInHostDoc(new TemplateStudioModal(this.app, this.plugin), this.sourceEl || null);
            }
          },
        }
      );
      return openStudioGuideModal(this.app, "zotero-desk", {
        initialTab: this.activeTab,
        sourceEl: this.sourceEl,
        actions,
      });
    }
    return super.open();
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("tzs-modal-compact");
    if (this.modalEl) this.modalEl.addClass("tzs-picker-modal-wide");
    renderTzsModalHeader(this, "Zotero Desk — 60-Second Interactive Guide", "Zotero Desk Guide");
    const isLight = contentEl.ownerDocument && contentEl.ownerDocument.body.classList.contains("theme-light");

    const tabs = [
      { id: "anatomy", label: "Visual Anatomy" },
      { id: "recipes", label: "Run-Now Recipes" },
      { id: "syntax", label: "Setup & Shortcuts" },
    ];
    const tabBar = contentEl.createDiv({ cls: "tzs-btn-row tzs-mb-sm" });
    const stage = contentEl.createDiv();

    const drawSvg = (host) => {
      const svg = host.createSvg("svg", { attr: { viewBox: "0 0 640 128", width: "100%", height: "128", role: "img", "aria-label": "Zotero Desk 3-Pane Workflow" } });
      svg.createSvg("rect", { attr: { x: "2", y: "2", width: "636", height: "124", rx: "10", fill: isLight ? "#f8fafc" : "#0b101b", stroke: isLight ? "#cbd5e1" : "#24324a" } });
      const boxes = [
        { x: 16, c: "#ef4444", k: "1 · LOCAL API L0", t: "3-Pane Library & Sync", s: "Personal, Groups, Saved & Trash" },
        { x: 224, c: "#38bdf8", k: "2 · CODE & COMPARE", t: "PDF Reader + Dual-PDF", s: "Alt+1..9 · WYSIWYG · E-Ink Snap" },
        { x: 432, c: "#10b981", k: "3 · TEMPLATES & HYGIENE", t: "Studio + 9 Sentinel Tabs", s: "Sync Zones · Tag/PDF · Chaser" },
      ];
      for (const bx of boxes) {
        svg.createSvg("rect", { attr: { x: String(bx.x), y: "18", width: "192", height: "92", rx: "8", fill: isLight ? "#ffffff" : "#111827", stroke: bx.c } });
        const kEl = svg.createSvg("text", { attr: { x: String(bx.x + 12), y: "41", fill: bx.c, "font-size": "10", "font-weight": "700", "font-family": "ui-monospace, monospace" } });
        kEl.textContent = bx.k;
        const tEl = svg.createSvg("text", { attr: { x: String(bx.x + 12), y: "66", fill: isLight ? "#0f172a" : "#f8fafc", "font-size": "13", "font-weight": "700", "font-family": "Inter, system-ui, sans-serif" } });
        tEl.textContent = bx.t;
        const sEl = svg.createSvg("text", { attr: { x: String(bx.x + 12), y: "90", fill: isLight ? "#475569" : "#94a3b8", "font-size": "10.5", "font-family": "Inter, system-ui, sans-serif" } });
        sEl.textContent = bx.s;
      }
    };

    const renderBody = () => {
      stage.empty();
      if (this.activeTab === "anatomy") {
        drawSvg(stage);
        stage.createDiv({
          cls: "tzs-muted tzs-prompt-desc",
          text: "Zotero Desk (Layer 0) runs continuous 2-way auto-sync between Obsidian and Zotero 7–10 via the Local HTTP API (http://localhost:23119/api) and the local Aporia Atelier Write Bridge (/aporia-atelier/sync-write) — zero Zotero Cloud or API key required, with optional Web API v3 fallback for remote/mobile use.",
        });
      } else if (this.activeTab === "recipes") {
        const grid = stage.createDiv({ cls: "tzs-guide-grid" });
        const steps = [
          ["1 · 3-Pane Library, Suite Column & Live Sync Lights", "Personal, Groups, Saved Searches & Trash · Always-On 2-Way Sync", "Browse nested collections, saved searches, and sub-items (PDFs, Visual Books, child notes, linked Vault files). Watch the live Tray + header API & Synced / Sync (N) lights — PDF annotations, note edits, tags, Literature Notes, and Suite Assets sync back to Zotero automatically (click Sync anytime or right-click for Force Full Resync)."],
          ["2 · Native In-Tab PDF Reader & Deep-Link Jump Back", "Alt+1..9 Coding · Drag Quotes · Click Back to Exact Location", "Click any PDF badge to highlight, underline, area-crop, or add sticky notes in 5 paper themes (including Dark/OLED inversion). Drag or insert excerpts into Markdown notes — clicking any zotero://open-pdf/... or Vault PDF link jumps straight back to the exact vertical location on the page (hold Shift+Click to open in Zotero Desktop)."],
          ["3 · Visual Import Template Studio & $0.00 Sandbox", "4 Starter Presets · Live Real-Paper Preview · JSON Share", "Open Template Studio to bind item-type templates, toggle YAML keys (locked zotero-key), choose Note-Taker Native / Zotero HTML / Plain ==MD== highlights, and preview Markdown Source or Rendered output before syncing. Or launch 🧪 Try Sandbox PDF for an offline CC-BY 4.0 practice paper."],
          ["4 · Search, Dual-PDF & Right-Sidebar Library Sentinel", "<50ms Search · 9-Tab Hygiene Parity · Study Chronicle Stale Watch (auto / on / off)", "Run instant multi-facet annotation search, compare two PDFs side-by-side in Dual-PDF Split, dock the right-sidebar Library Sentinel shield, and audit APA 7, Preprints, Tag Collisions, PDF Filenames, Living Frontier, and Citation Chaser (with a $0.00 Sample Hygiene Demo). Library Sentinel also drives Study Chronicle cohort staleness watch (auto = active study only, on = all stored studies, off = disabled) to turn affected stage lights orange when cohort papers are retracted, preprints, missing PDFs/DOIs, or modified since a stage run."],
        ];
        for (let i = 0; i < steps.length; i++) {
          const card = grid.createDiv({ cls: "tzs-guide-card" });
          card.createDiv({ cls: "tzs-guide-step", text: steps[i][0] });
          card.createEl("strong", { text: steps[i][1] });
          card.createDiv({ cls: "setting-item-description", text: steps[i][2] });
        }
      } else {
        const grid = stage.createDiv({ cls: "tzs-guide-grid" });
        const items = [
          ["Step 0 · Enable Zotero Local API + Local Write Bridge", "In Zotero 7–10: Edit -> Settings -> Advanced -> check 'Allow other applications on this computer to communicate with Zotero' (port 23119). With Zotero Taxonomy Triage installed, 2-way write-back runs locally with zero Web API key."],
          ["2-Way Auto-Sync & Literature Note Opt-Out", "ON by default: startup delta sync, 45s background heartbeat, window-focus check, PDF annotation/note write-back, Suite Asset links, and Literature Note sync-back. Prefer keeping citekey or individual Literature Notes only in Obsidian? Toggle 'Sync Literature Notes back to Zotero' off or switch Literature Note Sync Mode to 'Link Only' or 'Off' in Settings."],
          ["In-Tab PDF Reader Shortcuts & Deep Links", "Alt+1..9 highlight/code · Aa paper themes (Auto/Snow/Sepia/Dark/Black) · Click zotero://open-pdf/... or Vault PDF links in notes to jump straight back to exact rect coordinates (Shift+Click opens Zotero Desktop)."],
          ["Surgical Anti-Overwrite Zones & Annotation Search", "Write freely outside <!-- TNT_SYNC_START --> ... <!-- TNT_SYNC_END -->; re-syncing never overwrites your prose or ^block-ids. In Annotation Search: Enter jumps to PDF page · Shift+Enter opens Literature Note · Ctrl+Enter inserts verbatim quote."],
        ];
        for (const [k, v] of items) {
          const card = grid.createDiv({ cls: "tzs-guide-card" });
          card.createEl("strong", { text: k });
          card.createDiv({ cls: "setting-item-description", text: v });
        }
      }
    };

    const drawTabs = () => {
      tabBar.empty();
      for (const t of tabs) {
        const b = tabBar.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn" + (this.activeTab === t.id ? " is-primary" : ""), text: t.label });
        b.addEventListener("click", () => {
          this.activeTab = t.id;
          drawTabs();
          renderBody();
        });
      }
    };
    drawTabs();
    renderBody();

    const bar = contentEl.createDiv({ cls: "tzs-prompt-footer" });
    const sandboxBtn = bar.createEl("button", { type: "button", cls: "tzs-btn", text: "🧪 Try Sandbox PDF" });
    setObsTip(sandboxBtn, "Open an offline 2-page demo PDF with 3 pre-seeded highlights to test Alt+1..9 coding, Drag & Drop, Area Crop & Dark Mode");
    sandboxBtn.addEventListener("click", async () => {
      this.close();
      if (this.plugin && typeof this.plugin.launchSandboxPdfDemo === "function") {
        await this.plugin.launchSandboxPdfDemo();
      }
    });
    const reg = typeof window !== "undefined" ? window.__researcherSuiteRegistry : null;
    if (reg && typeof reg.createLivingMicroStudy === "function") {
      const demoBtn = bar.createEl("button", { type: "button", cls: "tzs-btn", text: "Create Living Micro-Study" });
      demoBtn.addEventListener("click", async () => {
        this.close();
        await reg.createLivingMicroStudy();
      });
    }
    const searchBtn = bar.createEl("button", { type: "button", cls: "tzs-btn", text: "Open Annotation Search" });
    searchBtn.addEventListener("click", () => {
      const targetEl = this.sourceEl || searchBtn;
      this.close();
      if (this.plugin && typeof this.plugin.openSearchModal === "function") {
        this.plugin.openSearchModal("", targetEl);
      } else if (this.plugin) {
        openModalInHostDoc(new AnnotationSearchModal(this.app, this.plugin, ""), targetEl);
      }
    });
    const studioBtn = bar.createEl("button", { type: "button", cls: "tzs-btn", text: "Open Template Studio" });
    studioBtn.addEventListener("click", () => {
      const targetEl = this.sourceEl || studioBtn;
      this.close();
      if (this.plugin && typeof this.plugin.openTemplateStudioModal === "function") {
        this.plugin.openTemplateStudioModal(targetEl);
      } else if (this.plugin) {
        openModalInHostDoc(new TemplateStudioModal(this.app, this.plugin), targetEl);
      }
    });
    const okBtn = bar.createEl("button", { type: "button", cls: "tzs-btn is-primary", text: "Got it" });
    okBtn.addEventListener("click", () => this.close());
  }
}

class ZoteroSyncSettingsModal extends Modal {
  constructor(app, plugin, sourceEl) {
    super(app);
    this.plugin = plugin;
    this.sourceEl = sourceEl || null;
  }

  onOpen() {
    this._closed = false;
    this.render();
  }

  onClose() {
    this._closed = true;
    this.contentEl.empty();
  }

  render() {
    const { contentEl } = this;
    if (this._closed || !contentEl) return;
    contentEl.empty();
    contentEl.addClass("tzs-modal-compact", "tzs-sync-settings-modal");
    if (this.modalEl) this.modalEl.addClass("tzs-picker-modal-wide");
    const head = renderTzsModalHeader(this, "Zotero 2-Way Sync & Auto-Sync Control", "Sync Settings");
    const theme = getTzsModalTheme(contentEl);
    const s = this.plugin.settings;

    const bentoHost = contentEl.createDiv({ cls: "tzs-sync-bento-banner" });
    const redrawBento = () => {
      if (this._closed || !contentEl.isConnected || !bentoHost.isConnected) return;
      const counts = this.plugin.getPendingQueueCounts();
      bentoHost.empty();
      bento.mountSvg(
        bentoHost,
        bento.renderSyncSettingsBentoSVG(theme, {
          localOnline: Boolean(this.plugin.zoteroLocalOnline),
          writeBridgeOnline: Boolean(this.plugin.zoteroWriteBridgeOnline),
          autoSyncOn: s.enableBackgroundAutoSync !== false,
          litNoteSyncOn: core.shouldSyncLiteratureNoteToZotero(s),
          pendingCount: counts.total,
          queuedCount: counts.queued,
          errorCount: counts.errors,
        })
      );
    };
    redrawBento();

    const saveAndRefresh = async (restartLoop = false) => {
      await this.plugin.saveSettings();
      if (restartLoop) this.plugin.restartBackgroundAutoSyncLoop();
      this.plugin.updateStatusBar();
      redrawBento();
      if (typeof renderQueuePanel === "function") renderQueuePanel();
    };

    const grid = contentEl.createDiv({ cls: "tzs-sync-settings-grid" });

    // Card 1: Auto-Sync Heartbeat & Connection Transport
    const leftCard = grid.createDiv({ cls: "tzs-sync-settings-card" });
    leftCard.createDiv({ cls: "tzs-sync-card-kicker", text: "HEARTBEAT & TRANSPORT" });

    const addToggleRow = (host, label, desc, checked, onChange) => {
      const row = host.createDiv({ cls: "tzs-sync-opt-row" });
      const txt = row.createDiv({ cls: "tzs-sync-opt-txt" });
      txt.createDiv({ cls: "tzs-sync-opt-label", text: label });
      if (desc) txt.createDiv({ cls: "tzs-sync-opt-desc", text: desc });
      const cb = row.createEl("input", { type: "checkbox", cls: "tzs-sync-opt-cb" });
      cb.checked = Boolean(checked);
      cb.setAttribute("aria-label", label);
      cb.addEventListener("change", () => onChange(cb.checked));
      return cb;
    };

    addToggleRow(
      leftCard,
      "Auto-sync on startup",
      "Run incremental delta sync & flush pending edits when Obsidian loads.",
      s.autoSyncOnLoad !== false,
      async (v) => { s.autoSyncOnLoad = v; await saveAndRefresh(false); }
    );
    addToggleRow(
      leftCard,
      "Background auto-sync & live Tray/Header lights",
      "Keep Zotero Desk, Tray, and Zotero DB continuously synced.",
      s.enableBackgroundAutoSync !== false,
      async (v) => { s.enableBackgroundAutoSync = v; await saveAndRefresh(true); }
    );

    const intRow = leftCard.createDiv({ cls: "tzs-sync-opt-row" });
    const intTxt = intRow.createDiv({ cls: "tzs-sync-opt-txt" });
    intTxt.createDiv({ cls: "tzs-sync-opt-label", text: "Heartbeat interval" });
    intTxt.createDiv({ cls: "tzs-sync-opt-desc", text: "Background probe & flush cadence (seconds)." });
    const intSel = intRow.createEl("select", { cls: "dropdown tzs-sync-opt-select" });
    intSel.setAttribute("aria-label", "Background auto-sync interval");
    for (const sec of [15, 30, 45, 60, 120, 300]) {
      const opt = intSel.createEl("option", { value: String(sec), text: sec === 45 ? "45s (Default)" : (sec + "s") });
      if (Number(s.autoSyncIntervalSec || 45) === sec) opt.selected = true;
    }
    intSel.addEventListener("change", async () => {
      s.autoSyncIntervalSec = Math.max(15, Math.min(300, parseInt(intSel.value, 10) || 45));
      await saveAndRefresh(true);
    });

    addToggleRow(
      leftCard,
      "Include Group Libraries",
      "Index and sync shared Zotero Group Libraries alongside My Library.",
      s.syncGroups !== false,
      async (v) => { s.syncGroups = v; await saveAndRefresh(false); }
    );

    const portRow = leftCard.createDiv({ cls: "tzs-sync-opt-row" });
    const portTxt = portRow.createDiv({ cls: "tzs-sync-opt-txt" });
    portTxt.createDiv({ cls: "tzs-sync-opt-label", text: "Zotero Local HTTP port" });
    portTxt.createDiv({ cls: "tzs-sync-opt-desc", text: "Localhost only (default 23119)." });
    const portInput = portRow.createEl("input", { type: "text", cls: "tzs-sync-opt-input", value: String(s.localPort || 23119) });
    portInput.setAttribute("aria-label", "Zotero Local HTTP API port");
    portInput.addEventListener("change", async () => {
      s.localPort = core.sanitizeLocalPort(portInput.value);
      portInput.value = String(s.localPort);
      await saveAndRefresh(false);
    });

    addToggleRow(
      leftCard,
      "Web API v3 remote/mobile fallback",
      "Optional fallback to api.zotero.org when Zotero Desktop is closed.",
      Boolean(s.useWebApiFallback),
      async (v) => { s.useWebApiFallback = v; await saveAndRefresh(false); }
    );

    // Card 2: 2-Way Write-Back & Literature Note Opt-Out
    const rightCard = grid.createDiv({ cls: "tzs-sync-settings-card" });
    rightCard.createDiv({ cls: "tzs-sync-card-kicker", text: "2-WAY WRITE-BACK & OPT-OUT CONTROLS" });

    addToggleRow(
      rightCard,
      "Enable 2-way write-back to Zotero",
      "Push edits via Local Write Bridge (:23119) or Web API v3.",
      s.enableWriteBackRequests !== false,
      async (v) => { s.enableWriteBackRequests = v; await saveAndRefresh(false); }
    );
    addToggleRow(
      rightCard,
      "Auto-push PDF Reader highlights & annotations",
      "Sync new highlights, underlines, crops, recolors, and deletes.",
      s.autoSyncReaderHighlights !== false,
      async (v) => { s.autoSyncReaderHighlights = v; await saveAndRefresh(false); }
    );
    addToggleRow(
      rightCard,
      "Auto-push WYSIWYG Zotero note edits",
      "Sync Zotero child & standalone note edits back to Zotero.",
      s.autoSyncNoteEdits !== false,
      async (v) => { s.autoSyncNoteEdits = v; await saveAndRefresh(false); }
    );
    addToggleRow(
      rightCard,
      "Sync Suite Assets back to Zotero",
      "Link Visual Books, AI Summaries & Constellation exports to items.",
      s.syncSuiteAssetsBackToZotero !== false,
      async (v) => { s.syncSuiteAssetsBackToZotero = v; await saveAndRefresh(false); }
    );
    const litCb = addToggleRow(
      rightCard,
      "Sync Literature Notes back to Zotero",
      "Uncheck to keep citekey & individual Literature Notes strictly in Obsidian.",
      s.syncLiteratureNotesBackToZotero !== false,
      async (v) => {
        s.syncLiteratureNotesBackToZotero = v;
        if (!v && s.syncLiteratureNoteMode !== "off") s.syncLiteratureNoteMode = "off";
        else if (v && s.syncLiteratureNoteMode === "off") s.syncLiteratureNoteMode = "link-and-note";
        await saveAndRefresh(false);
        drawModeButtons();
      }
    );

    const modeBox = rightCard.createDiv({ cls: "tzs-sync-mode-box" });
    modeBox.createDiv({ cls: "tzs-sync-opt-label", text: "Literature Note Sync-Back Mode" });
    const modeRow = modeBox.createDiv({ cls: "tzs-sync-mode-pills" });
    const modeDesc = modeBox.createDiv({ cls: "tzs-sync-opt-desc" });
    const modes = [
      { id: "link-and-note", label: "Link + Note (Default)", desc: "Creates a clickable obsidian:// attachment AND an XSS-safe Zotero child note." },
      { id: "link-only", label: "Link Only", desc: "Creates only a lightweight obsidian:// shortcut on the Zotero item (no HTML copy)." },
      { id: "off", label: "Off (Obsidian Only)", desc: "Opt-out: sends zero Literature Note writes to Zotero; PDF & metadata sync stay active." },
    ];
    const drawModeButtons = () => {
      modeRow.empty();
      const activeMode = s.syncLiteratureNotesBackToZotero === false ? "off" : String(s.syncLiteratureNoteMode || "link-and-note");
      for (const m of modes) {
        const b = modeRow.createEl("button", {
          type: "button",
          cls: "tzs-btn tzs-cc-mini-btn" + (activeMode === m.id ? " is-primary" : ""),
          text: m.label,
        });
        b.addEventListener("click", async () => {
          s.syncLiteratureNoteMode = m.id;
          s.syncLiteratureNotesBackToZotero = m.id !== "off";
          litCb.checked = s.syncLiteratureNotesBackToZotero;
          await saveAndRefresh(false);
          drawModeButtons();
        });
        if (activeMode === m.id) modeDesc.textContent = m.desc;
      }
    };
    drawModeButtons();

    const queueHost = contentEl.createDiv({ cls: "tzs-sync-queue-host" });
    const statusLine = contentEl.createDiv({ cls: "tzs-sync-status-strip" });
    const updateStatusText = () => {
      if (this._closed || !contentEl.isConnected || !statusLine.isConnected) return;
      const counts = this.plugin.getPendingQueueCounts();
      const wbVer = this.plugin._zoteroWriteBridgeVersion ? (" v" + this.plugin._zoteroWriteBridgeVersion) : "";
      const wbText = this.plugin.zoteroWriteBridgeOnline
        ? ("Local Write Bridge ACTIVE (/aporia-atelier/sync-write" + wbVer + ")")
        : (this.plugin.zoteroLocalOnline
          ? "Local API Online (restart Zotero with Taxonomy Triage XPI for local write bridge, or enable Web API v3)"
          : "Zotero Desktop Offline (edits safely queued locally until reconnect)");
      const qSummary = counts.errors > 0
        ? (counts.errors + " sync error(s)" + (counts.queued > 0 ? (", " + counts.queued + " queued") : ""))
        : (counts.queued > 0 ? (counts.queued + " queued") : "0 pending (all synced)");
      statusLine.textContent = wbText + " · Queue: " + qSummary;
    };

    const renderQueuePanel = () => {
      if (this._closed || !contentEl.isConnected || !queueHost.isConnected) return;
      queueHost.empty();
      const entries = this.plugin.getPendingQueueEntries();
      if (!entries.length) return;
      const counts = this.plugin.getPendingQueueCounts();
      const panel = queueHost.createDiv({ cls: "tzs-sync-queue-panel" + (counts.errors > 0 ? " has-errors" : "") });
      const qHead = panel.createDiv({ cls: "tzs-sync-queue-head" });
      const titleParts = [];
      if (counts.errors > 0) titleParts.push(counts.errors + " Sync Error" + (counts.errors === 1 ? "" : "s") + " (Needs Attention)");
      if (counts.queued > 0) titleParts.push(counts.queued + " Queued");
      qHead.createDiv({ cls: "tzs-sync-queue-title", text: titleParts.join(" · ") });

      const headActs = qHead.createDiv({ cls: "tzs-sync-queue-head-acts" });
      const retryAllBtn = headActs.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "↻ Retry All" });
      retryAllBtn.addEventListener("click", async () => {
        retryAllBtn.disabled = true;
        try {
          await this.plugin.retryAllFailedQueueEntries({ interactive: true });
        } finally {
          retryAllBtn.disabled = false;
          redrawBento();
          updateStatusText();
          renderQueuePanel();
        }
      });

      if (counts.unmatched > 0) {
        const clear404Btn = headActs.createEl("button", {
          type: "button",
          cls: "tzs-btn tzs-cc-mini-btn",
          text: "Clear Unmatched 404 (" + counts.unmatched + ")",
        });
        setObsTip(clear404Btn, "Remove mirror/sync-back entries whose Zotero key no longer exists (your Obsidian notes are untouched)");
        clear404Btn.addEventListener("click", async () => {
          const removed = await this.plugin.clearUnmatchedQueueEntries();
          new Notice("Cleared " + removed + " unmatched (404) queue entr" + (removed === 1 ? "y" : "ies") + ".");
          redrawBento();
          updateStatusText();
          renderQueuePanel();
        });
      }

      if (counts.errors > 0) {
        const isBug = counts.bugErrors > 0;
        const docBtn = headActs.createEl("button", {
          type: "button",
          cls: "tzs-btn tzs-cc-mini-btn tzs-doctor-cta-btn",
        });
        const iconSpan = docBtn.createSpan({ cls: "tzs-doctor-cta-icon" });
        if (typeof renderDoctorPulseSvg === "function") {
          bento.mountSvg(iconSpan, renderDoctorPulseSvg(13));
        }
        docBtn.createSpan({
          text: isBug ? "Report Bug via Suite Doctor" : "Troubleshoot in Suite Doctor",
        });
        setObsTip(
          docBtn,
          isBug
            ? "Open Organon Suite Doctor Issue Reporter pre-filled with scrubbed sync error diagnostics (zero vault paths or titles)"
            : "Open Organon Suite Doctor to diagnose sync queue issues"
        );
        docBtn.addEventListener("click", () => {
          this.plugin.openSyncBugReportInDoctor(docBtn, {
            initialTab: isBug ? "issue" : "doctor",
            issueType: "bug",
          });
        });
      }

      const list = panel.createDiv({ cls: "tzs-sync-queue-list" });
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const row = list.createDiv({ cls: "tzs-sync-queue-row" + (entry.isError ? " is-error" : "") });
        const main = row.createDiv({ cls: "tzs-sync-queue-row-main" });
        const top = main.createDiv({ cls: "tzs-sync-queue-row-top" });
        const badgeText = !entry.isError
          ? "QUEUED"
          : (entry.likelyPluginBug ? ("BUG · " + (entry.error.status || "ERR")) : (entry.category === "not_found" ? "404" : (entry.category === "read_only" ? "403" : "ERR")));
        top.createSpan({
          cls: "tzs-sync-queue-badge " + (entry.isError && (entry.likelyPluginBug || entry.category === "read_only" || entry.category === "not_found") ? "is-bug" : "is-warn"),
          text: badgeText,
        });
        top.createSpan({ cls: "tzs-sync-queue-label", text: entry.label });
        const reasonTxt = entry.isError
          ? ((entry.error.message || "Sync write failed") + (entry.category === "not_found" ? " — item key not found in Zotero." : ""))
          : "Waiting to push to Zotero (will flush on next sync).";
        main.createDiv({ cls: "tzs-sync-queue-reason", text: reasonTxt });

        const rowActs = row.createDiv({ cls: "tzs-sync-queue-row-acts" });
        if (entry.bucket === "pendingLitNotes" && entry.suggestedKey) {
          const relinkBtn = rowActs.createEl("button", {
            type: "button",
            cls: "tzs-btn tzs-cc-mini-btn is-primary",
            text: "Re-link → " + entry.suggestedKey,
          });
          setObsTip(relinkBtn, "Update target Zotero key for this sync entry to matching item " + entry.suggestedKey + " and retry");
          relinkBtn.addEventListener("click", async () => {
            relinkBtn.disabled = true;
            try {
              await this.plugin.relinkPendingLitNote(entry, entry.suggestedKey, entry.suggestedScope || entry.libraryScope);
            } finally {
              redrawBento();
              updateStatusText();
              renderQueuePanel();
            }
          });
        }
        const oneRetryBtn = rowActs.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Retry" });
        oneRetryBtn.addEventListener("click", async () => {
          oneRetryBtn.disabled = true;
          try {
            await this.plugin.retrySingleQueueEntry(entry);
          } finally {
            redrawBento();
            updateStatusText();
            renderQueuePanel();
          }
        });
        const dismissBtn = rowActs.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Dismiss" });
        setObsTip(dismissBtn, "Remove this item from the pending sync queue (does not delete your Obsidian note)");
        dismissBtn.addEventListener("click", async () => {
          await this.plugin.dismissPendingQueueEntry(entry);
          redrawBento();
          updateStatusText();
          renderQueuePanel();
        });
      }
    };
    renderQueuePanel();
    updateStatusText();

    // Re-probe live API & Write Bridge whenever Sync Settings opens so lights are always fresh
    this.plugin.probeLocalApi().then(() => {
      if (!contentEl.isConnected) return;
      redrawBento();
      updateStatusText();
      renderQueuePanel();
    }).catch(() => {});

    const footer = contentEl.createDiv({ cls: "tzs-prompt-footer" });
    const syncNowBtn = footer.createEl("button", { type: "button", cls: "tzs-btn is-primary", text: "▶ Sync Now (Delta + Flush)" });
    syncNowBtn.addEventListener("click", async () => {
      syncNowBtn.disabled = true;
      syncNowBtn.textContent = "Syncing…";
      try {
        await this.plugin.probeLocalApi();
        await this.plugin.syncNow({ interactive: true, skipProbe: true });
        if (this.plugin.getPendingLocalEditCount() > 0) {
          await this.plugin.flushPendingLocalEdits({ interactive: true, retryFailed: true });
        }
        this.plugin.refreshWorkspaceViews();
      } finally {
        syncNowBtn.disabled = false;
        syncNowBtn.textContent = "▶ Sync Now (Delta + Flush)";
        redrawBento();
        updateStatusText();
        renderQueuePanel();
      }
    });

    const fullResyncBtn = footer.createEl("button", { type: "button", cls: "tzs-btn", text: "↻ Force Full Resync" });
    fullResyncBtn.addEventListener("click", async () => {
      fullResyncBtn.disabled = true;
      try {
        await this.plugin.syncNow({ interactive: true, fullResync: true });
        if (this.plugin.getPendingLocalEditCount() > 0) {
          await this.plugin.flushPendingLocalEdits({ interactive: true, retryFailed: true });
        }
        this.plugin.refreshWorkspaceViews();
      } finally {
        fullResyncBtn.disabled = false;
        redrawBento();
        updateStatusText();
        renderQueuePanel();
      }
    });

    const allSettingsBtn = footer.createEl("button", { type: "button", cls: "tzs-btn", text: "⚙ All Plugin Settings" });
    allSettingsBtn.addEventListener("click", () => {
      this.close();
      try {
        this.app.setting?.open?.();
        this.app.setting?.openTabById?.(this.plugin.manifest?.id || "taxonomy-zotero-sync");
      } catch (_err) {}
    });

    const doneBtn = footer.createEl("button", { type: "button", cls: "tzs-btn", text: "Done" });
    doneBtn.addEventListener("click", () => this.close());
  }
}

class TextPromptModal extends Modal {
  constructor(app, { heading, desc, placeholder, defaultValue, confirmLabel, icon, accent, suggestions, onSubmit }) {
    super(app);
    this.heading = heading;
    this.desc = desc;
    this.placeholder = placeholder || "";
    this.defaultValue = defaultValue || "";
    this.confirmLabel = confirmLabel || "Apply";
    this.icon = icon || "";
    this.accent = accent || "";
    this.suggestions = Array.isArray(suggestions) ? suggestions.filter(Boolean) : [];
    this.onSubmit = onSubmit;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("tzs-modal-compact");
    if (this.modalEl) this.modalEl.addClass("tzs-prompt-modal-shell");
    renderTzsModalHeader(this, this.heading, this.heading);
    if (this.desc) contentEl.createDiv({ cls: "tzs-muted tzs-prompt-desc", text: this.desc });
    const input = contentEl.createEl("input", {
      cls: "tzs-text-input tzs-prompt-input" + (this.accent === "blue" ? " is-blue-focus" : ""),
      type: "text",
    });
    input.placeholder = this.placeholder;
    input.value = this.defaultValue;

    const submitValue = async (raw) => {
      const val = String(raw == null ? "" : raw).trim();
      if (!val) return;
      this.close();
      await this.onSubmit(val);
    };

    let suggHost = null;
    const renderSuggestions = (q) => {
      if (!suggHost) return;
      suggHost.empty();
      const needle = String(q || "").trim().toLowerCase().replace(/^#+/, "");
      const filtered = this.suggestions
        .filter((s) => !needle || String(s).toLowerCase().indexOf(needle) !== -1)
        .slice(0, 12);
      if (!filtered.length) return;
      for (let i = 0; i < filtered.length; i++) {
        const sVal = filtered[i];
        const chip = suggHost.createEl("button", { type: "button", cls: "tzs-prompt-chip", text: sVal });
        setObsTip(chip, "Use \"" + sVal + "\"");
        chip.addEventListener("click", () => {
          input.value = sVal;
          submitValue(sVal);
        });
      }
    };
    if (this.suggestions.length) {
      suggHost = contentEl.createDiv({ cls: "tzs-prompt-suggestions" });
      renderSuggestions(input.value);
      input.addEventListener("input", () => renderSuggestions(input.value));
    }

    contentEl.createDiv({ cls: "tzs-prompt-hint", text: "Enter to confirm · Esc to cancel" });
    const bar = contentEl.createDiv({ cls: "tzs-prompt-footer" });
    const cancelBtn = bar.createEl("button", { type: "button", cls: "tzs-btn", text: "Cancel" });
    const okBtn = bar.createEl("button", { type: "button", cls: "tzs-btn is-primary", text: this.confirmLabel });
    okBtn.addEventListener("click", () => submitValue(input.value));
    cancelBtn.addEventListener("click", () => this.close());
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        submitValue(input.value);
      }
    });
    input.focus();
  }
}

function buildMigrationPreviewSnippet(beforeMd, afterMd) {
  const beforeLines = String(beforeMd || "").replace(/\r\n?/g, "\n").split("\n");
  const afterLines = String(afterMd || "").replace(/\r\n?/g, "\n").split("\n");
  let diffIdx = 0;
  const maxCheck = Math.min(beforeLines.length, afterLines.length);
  while (diffIdx < maxCheck && beforeLines[diffIdx] === afterLines[diffIdx]) diffIdx++;
  const start = Math.max(0, diffIdx - 2);
  const clip = (lines) => {
    const slice = lines.slice(start, start + 14);
    const joined = slice.join("\n").trim();
    const out = joined.length > 720 ? joined.slice(0, 717) + "…" : joined;
    return out || "(empty)";
  };
  return {
    lineStart: start + 1,
    beforeSnippet: clip(beforeLines),
    afterSnippet: clip(afterLines),
  };
}

class LegacyMigrationConfirmModal extends Modal {
  constructor(app, { readyCount, alreadyCount, samplePath, lineStart, beforeSnippet, afterSnippet, onConfirm }) {
    super(app);
    this.readyCount = readyCount || 0;
    this.alreadyCount = alreadyCount || 0;
    this.samplePath = samplePath || "";
    this.lineStart = lineStart || 1;
    this.beforeSnippet = beforeSnippet || "";
    this.afterSnippet = afterSnippet || "";
    this.onConfirm = onConfirm;
    this._running = false;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("tzs-modal-compact");
    if (this.modalEl) this.modalEl.addClass("tzs-mig-confirm-shell");
    renderTzsModalHeader(this, "Confirm Non-Destructive Legacy Wrap", "Migration Preview");
    contentEl.createDiv({
      cls: "tzs-muted tzs-prompt-desc",
      text:
        "Ready to wrap " +
        this.readyCount +
        " legacy note(s) in <!-- TNT_SYNC_START/END --> safety fences" +
        (this.alreadyCount > 0 ? " (" + this.alreadyCount + " already wrapped will be skipped)" : "") +
        ". All user prose, AI summaries, and ^block-id anchors are preserved verbatim.",
    });
    if (this.samplePath) {
      contentEl.createDiv({
        cls: "tzs-mig-preview-sample",
        text: "Sample 1-note preview (line " + this.lineStart + "): " + this.samplePath,
      });
    }
    const grid = contentEl.createDiv({ cls: "tzs-mig-preview-grid" });
    const leftCol = grid.createDiv({ cls: "tzs-mig-preview-col" });
    leftCol.createDiv({ cls: "tzs-mig-preview-label", text: "Before (current file)" });
    leftCol.createEl("pre", { cls: "tzs-mig-preview-code" }).createEl("code", { text: this.beforeSnippet });

    const rightCol = grid.createDiv({ cls: "tzs-mig-preview-col" });
    rightCol.createDiv({ cls: "tzs-mig-preview-label", text: "After (non-destructive wrap)" });
    rightCol.createEl("pre", { cls: "tzs-mig-preview-code" }).createEl("code", { text: this.afterSnippet });

    const bar = contentEl.createDiv({ cls: "tzs-prompt-footer" });
    const cancelBtn = bar.createEl("button", { type: "button", cls: "tzs-btn", text: "Cancel" });
    const okBtn = bar.createEl("button", {
      type: "button",
      cls: "tzs-btn is-primary",
      text: "Wrap " + this.readyCount + " Note" + (this.readyCount === 1 ? "" : "s"),
    });
    cancelBtn.addEventListener("click", () => this.close());
    okBtn.addEventListener("click", async () => {
      if (this._running) return;
      this._running = true;
      okBtn.disabled = true;
      cancelBtn.disabled = true;
      this.close();
      if (typeof this.onConfirm === "function") await this.onConfirm();
    });
  }
}

class CollectionPickerModal extends Modal {
  constructor(app, collectionsOrOpts, onPick) {
    super(app);
    if (Array.isArray(collectionsOrOpts)) {
      this.collections = collectionsOrOpts;
      this.treeNodes = [];
      this.libraryName = (collectionsOrOpts[0] && collectionsOrOpts[0].libraryName) || "Library";
      this.libraryType = "user";
      this.itemTitle = "";
      this.existingKeys = new Set();
      this.plugin = null;
      this.folderIconStyle = "zotero-blue";
      this.localModeText = "";
      this.canEnableWriteBack = false;
    } else {
      const o = collectionsOrOpts || {};
      this.collections = Array.isArray(o.collections) ? o.collections : [];
      this.treeNodes = Array.isArray(o.treeNodes) ? o.treeNodes : [];
      this.libraryName = o.libraryName || "Library";
      this.libraryType = o.libraryType || "user";
      this.itemTitle = o.itemTitle || "";
      this.existingKeys = o.existingKeys instanceof Set ? new Set(o.existingKeys) : new Set(Array.isArray(o.existingKeys) ? o.existingKeys : []);
      this.folderIconStyle = o.folderIconStyle || "zotero-blue";
      this.plugin = o.plugin || null;
      this.localModeText = o.localModeText || "";
      this.canEnableWriteBack = Boolean(o.canEnableWriteBack);
    }
    this.onPick = onPick;
    this.filterText = "";
    this.expandedKeys = new Set();
    this.allExpanded = false;
    this.busyKeys = new Set();
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("tzs-modal-compact");
    if (this.modalEl) this.modalEl.addClass("tzs-collection-modal-shell");

    renderTzsModalHeader(this, "Manage Zotero Collections", "Manage Collections");

    if (this.itemTitle || this.libraryName) {
      const descTxt = this.itemTitle
        ? 'Check or uncheck collections for "' + (this.itemTitle.length > 68 ? this.itemTitle.slice(0, 67) + "…" : this.itemTitle) + '" in ' + this.libraryName
        : "Choose collections in " + this.libraryName;
      contentEl.createDiv({ cls: "tzs-muted tzs-prompt-desc", text: descTxt });
    }

    const modeStripHost = contentEl.createDiv({ cls: "tzs-picker-mode-host" });
    const renderModeStrip = () => {
      modeStripHost.empty();
      if (!this.localModeText) return;
      const strip = modeStripHost.createDiv({ cls: "tzs-picker-mode-note" });
      strip.createSpan({ cls: "tzs-picker-mode-text", text: this.localModeText });
      const stripActs = strip.createDiv({ cls: "tzs-picker-mode-acts" });
      if (this.canEnableWriteBack && this.plugin) {
        const enableBtn = stripActs.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn is-import-violet", text: "Enable Write-Back" });
        enableBtn.addEventListener("click", async () => {
          this.plugin.settings.enableWriteBackRequests = true;
          await this.plugin.saveSettings();
          this.localModeText = "";
          this.canEnableWriteBack = false;
          renderModeStrip();
          new Notice("Enabled Zotero write-back requests.");
        });
      }
      if (this.plugin && typeof this.plugin.openPluginSettings === "function") {
        const openSetBtn = stripActs.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Open Settings" });
        setObsTip(openSetBtn, "Open Zotero Desk Settings to add a Web API key and enable write-back");
        openSetBtn.addEventListener("click", () => {
          this.close();
          this.plugin.openPluginSettings("write-back");
        });
      }
    };
    renderModeStrip();

    const baseTree = this.treeNodes.length
      ? this.treeNodes
      : this.collections.map((c) => ({
          key: c.key,
          name: c.name || c.pathLabel || c.key,
          fullPath: c.pathLabel || c.name || c.key,
          libraryScope: c.libraryScope || "",
          totalCount: 0,
          children: [],
        }));

    if (!baseTree.length) {
      contentEl.createDiv({ cls: "tzs-muted", text: "No collections indexed yet. Run Sync Now first." });
      return;
    }

    const branchKeys = [];
    const collectBranches = (nodes) => {
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (n.children && n.children.length > 0) {
          branchKeys.push(n.key);
          collectBranches(n.children);
        }
      }
    };
    collectBranches(baseTree);

    const toolbar = contentEl.createDiv({ cls: "tzs-picker-toolbar" });
    const searchInput = toolbar.createEl("input", {
      cls: "tzs-text-input tzs-prompt-input is-blue-focus",
      type: "text",
      placeholder: "Filter collections…",
    });
    const expBtn = toolbar.createEl("button", {
      type: "button",
      cls: "tzs-btn tzs-cc-mini-btn tzs-picker-expand-btn",
      text: "▸ Expand",
    });
    if (!branchKeys.length) expBtn.disabled = true;

    const treeHost = contentEl.createDiv({ cls: "tzs-picker-tree" });

    const filterTree = (nodes, qLow) => {
      const out = [];
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const selfMatch = !qLow
          || String(n.name || "").toLowerCase().indexOf(qLow) !== -1
          || String(n.fullPath || "").toLowerCase().indexOf(qLow) !== -1;
        const kids = (n.children && n.children.length) ? filterTree(n.children, qLow) : [];
        if (selfMatch || kids.length > 0) {
          out.push({ node: n, children: selfMatch && !qLow ? (n.children || []).map((c) => ({ node: c, children: null, autoExpand: false })) : kids, autoExpand: Boolean(qLow && kids.length > 0) });
        }
      }
      return out;
    };

    const countAll = (nodes) => {
      let c = 0;
      for (let i = 0; i < nodes.length; i++) {
        c += 1 + (nodes[i].children ? countAll(nodes[i].children) : 0);
      }
      return c;
    };
    const totalCols = countAll(baseTree);

    const renderNodes = (entries, depth, qLow) => {
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const n = entry.node || entry;
        const origKids = Array.isArray(n.children) ? n.children : [];
        const hasKids = origKids.length > 0;
        const filteredKids = Array.isArray(entry.children) ? entry.children : origKids;
        const isExp = qLow ? (Boolean(entry.autoExpand) || this.expandedKeys.has(n.key)) : this.expandedKeys.has(n.key);
        const keyUp = String(n.key || "").toUpperCase();
        const alreadyIn = this.existingKeys.has(keyUp);
        const isBusy = this.busyKeys.has(keyUp);

        const row = treeHost.createDiv({ cls: "tzs-tree-row is-collection is-picker-node" });
        row.style.paddingLeft = (8 + depth * 14) + "px";
        if (alreadyIn) row.addClass("is-already-in");
        if (isBusy) row.addClass("is-busy");

        if (hasKids) {
          const tog = row.createSpan({ cls: "tzs-tree-toggle", text: isExp ? "▾" : "▸" });
          tog.addEventListener("click", (ev) => {
            ev.stopPropagation();
            if (this.expandedKeys.has(n.key)) this.expandedKeys.delete(n.key);
            else this.expandedKeys.add(n.key);
            renderTree();
          });
        } else {
          row.createSpan({ cls: "tzs-tree-toggle is-spacer", text: "·" });
        }

        const fIcon = row.createSpan({
          cls: "tzs-tree-icon is-folder" + (this.folderIconStyle === "classic-gold" ? " is-gold" : ""),
        });
        applyIcon(fIcon, hasKids && isExp ? "folder-open" : "folder", "");
        const lbl = row.createSpan({ cls: "tzs-tree-label", text: n.name });
        setObsTip(lbl, (n.fullPath || n.name) + " (" + (n.totalCount || 0) + ") · Click to " + (alreadyIn ? "remove" : "add"));
        if (alreadyIn) {
          row.createSpan({ cls: "tzs-picker-in-badge", text: "✓ In" });
        }
        row.createSpan({ cls: "tzs-tree-count", text: String(n.totalCount || 0) });

        row.addEventListener("click", async () => {
          if (this.busyKeys.has(keyUp)) return;
          const nextAction = this.existingKeys.has(keyUp) ? "remove" : "add";
          this.busyKeys.add(keyUp);
          const prevScroll = treeHost.scrollTop;
          renderTree();
          treeHost.scrollTop = prevScroll;
          try {
            const res = await this.onPick({
              key: keyUp,
              name: n.name,
              pathLabel: n.fullPath || n.name,
              libraryScope: n.libraryScope,
              libraryName: this.libraryName,
              action: nextAction,
            });
            const ok = res === true || (res && res.ok === true);
            if (ok) {
              if (nextAction === "add") this.existingKeys.add(keyUp);
              else this.existingKeys.delete(keyUp);
            }
          } finally {
            this.busyKeys.delete(keyUp);
            const curScroll = treeHost.scrollTop;
            renderTree();
            treeHost.scrollTop = curScroll;
          }
        });

        if (hasKids && isExp && filteredKids.length > 0) {
          renderNodes(filteredKids, depth + 1, qLow);
        }
      }
    };

    const renderTree = () => {
      treeHost.empty();
      expBtn.textContent = this.allExpanded ? "▾ Collapse" : "▸ Expand";
      const qLow = this.filterText.trim().toLowerCase();

      const libRoot = treeHost.createDiv({ cls: "tzs-tree-row is-lib-root is-picker-root" });
      const isGrp = this.libraryType === "group";
      const lIcon = libRoot.createSpan({ cls: "tzs-tree-icon is-lib" + (isGrp ? " is-group-lib" : " is-personal") });
      applyIcon(lIcon, isGrp ? "users" : "landmark", "");
      libRoot.createSpan({ cls: "tzs-tree-label", text: this.libraryName });
      libRoot.createSpan({ cls: "tzs-tree-count", text: String(this.existingKeys.size) + " in / " + String(totalCols) });

      if (!qLow) {
        renderNodes(baseTree.map((n) => ({ node: n, children: n.children, autoExpand: false })), 1, "");
        return;
      }
      const matches = filterTree(baseTree, qLow);
      if (!matches.length) {
        treeHost.createDiv({ cls: "tzs-empty", text: "No collections match your filter." });
        return;
      }
      renderNodes(matches, 1, qLow);
    };

    expBtn.addEventListener("click", () => {
      this.allExpanded = !this.allExpanded;
      if (this.allExpanded) branchKeys.forEach((k) => this.expandedKeys.add(k));
      else this.expandedKeys.clear();
      renderTree();
    });

    searchInput.addEventListener("input", () => {
      this.filterText = searchInput.value;
      renderTree();
    });

    contentEl.createDiv({ cls: "tzs-prompt-hint", text: "Click a collection to add or remove · ▸/▾ expands subcollections" });
    const footer = contentEl.createDiv({ cls: "tzs-prompt-footer" });
    const doneBtn = footer.createEl("button", { type: "button", cls: "tzs-btn is-primary", text: "Done" });
    doneBtn.addEventListener("click", () => this.close());

    renderTree();
    searchInput.focus();
  }
}

class RelatedItemPickerModal extends Modal {
  constructor(app, opts, onSelect) {
    super(app);
    const o = opts || {};
    this.plugin = o.plugin || null;
    this.sourceItem = o.sourceItem || null;
    this.allRows = Array.isArray(o.allRows) ? o.allRows : [];
    this.libs = Array.isArray(o.libs) ? o.libs : [];
    this.libTrees = o.libTrees instanceof Map ? o.libTrees : new Map();
    this.existingIds = o.existingIds instanceof Set ? new Set(o.existingIds) : new Set();
    this.folderIconStyle = o.folderIconStyle || "zotero-blue";
    this.localModeText = o.localModeText || "";
    this.onSelect = onSelect;
    this.selectedIds = new Set();
    this.scopeLib = "all";
    this.scopeCol = null;
    this.scopeRecent = false;
    this.expandedCols = new Set();
    this.groupLibsOpen = true;
    this.query = "";
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("tzs-modal-compact");
    if (this.modalEl) this.modalEl.addClass("tzs-related-modal-shell");

    renderTzsModalHeader(this, "Select Related Items", "Related Items");

    const srcTitle = this.sourceItem ? (this.sourceItem.title || this.sourceItem.displayLabel || "") : "";
    if (srcTitle) {
      contentEl.createDiv({
        cls: "tzs-muted tzs-prompt-desc",
        text: 'Link related items with "' + (srcTitle.length > 74 ? srcTitle.slice(0, 73) + "…" : srcTitle) + '"',
      });
    }

    const split = contentEl.createDiv({ cls: "tzs-related-split" });
    const colPane = split.createDiv({ cls: "tzs-related-col-pane" });
    const itemsPane = split.createDiv({ cls: "tzs-related-items-pane" });

    const searchWrap = itemsPane.createDiv({ cls: "tzs-related-search-wrap" });
    const searchInput = searchWrap.createEl("input", {
      type: "text",
      cls: "tzs-text-input tzs-prompt-input is-blue-focus tzs-related-search",
      placeholder: "Search title, creator, year, citekey, or tag…",
    });
    const clrBtn = searchWrap.createEl("button", { type: "button", cls: "tzs-search-clear-btn is-hidden", text: "×" });
    setObsTip(clrBtn, "Clear search");

    const tableWrap = itemsPane.createDiv({ cls: "tzs-related-table-wrap" });
    const footer = contentEl.createDiv({ cls: "tzs-prompt-footer tzs-related-footer" });
    const footInfoWrap = footer.createDiv({ cls: "tzs-related-foot-left" });
    const footInfo = footInfoWrap.createSpan({ cls: "tzs-muted tzs-related-foot-info" });
    if (this.localModeText && this.plugin && typeof this.plugin.openPluginSettings === "function") {
      const footSetBtn = footInfoWrap.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Open Settings" });
      setObsTip(footSetBtn, "Open Zotero Desk Settings to configure Web API write-back");
      footSetBtn.addEventListener("click", () => {
        this.close();
        this.plugin.openPluginSettings("write-back");
      });
    }
    const footBtns = footer.createDiv({ cls: "tzs-btn-row" });
    const cancelBtn = footBtns.createEl("button", { type: "button", cls: "tzs-btn", text: "Cancel" });
    const selectBtn = footBtns.createEl("button", { type: "button", cls: "tzs-btn is-primary", text: "Select" });
    selectBtn.disabled = true;

    const srcId = this.sourceItem ? this.sourceItem.id : "";
    const candidateRows = this.allRows.filter((r) => r && r.id !== srcId);
    const folderGold = this.folderIconStyle === "classic-gold";

    const updateFooter = () => {
      const selCount = this.selectedIds.size;
      selectBtn.disabled = selCount === 0;
      selectBtn.textContent = selCount > 1 ? "Select (" + selCount + ")" : "Select";
      if (selCount > 0) {
        footInfo.textContent = selCount + " item" + (selCount === 1 ? "" : "s") + " selected" + (this.localModeText ? " · Saved locally until write-back is enabled" : "");
      } else {
        footInfo.textContent = this.localModeText || "Click to select · Ctrl/Cmd+Click for multiple · Double-click to link";
      }
    };

    const renderLeftTree = () => {
      colPane.empty();
      const allRow = colPane.createDiv({ cls: "tzs-tree-row" + (this.scopeLib === "all" && !this.scopeCol && !this.scopeRecent ? " is-active" : "") });
      const ai = allRow.createSpan({ cls: "tzs-tree-icon is-lib" });
      applyIcon(ai, "library", "");
      allRow.createSpan({ cls: "tzs-tree-label", text: "All Libraries" });
      allRow.createSpan({ cls: "tzs-tree-count", text: String(candidateRows.length) });
      allRow.addEventListener("click", () => {
        this.scopeLib = "all"; this.scopeCol = null; this.scopeRecent = false;
        renderLeftTree(); renderTable();
      });

      const renderNodes = (nodes, libApiPath, depth) => {
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          const nk = libApiPath + ":" + n.key;
          const hasKids = n.children && n.children.length > 0;
          const isExp = this.expandedCols.has(nk);
          const row = colPane.createDiv({
            cls: "tzs-tree-row is-collection" + (this.scopeLib === libApiPath && this.scopeCol === n.key ? " is-active" : ""),
          });
          row.style.paddingLeft = (6 + depth * 11) + "px";
          if (hasKids) {
            const tog = row.createSpan({ cls: "tzs-tree-toggle", text: isExp ? "▾" : "▸" });
            tog.addEventListener("click", (ev) => {
              ev.stopPropagation();
              if (this.expandedCols.has(nk)) this.expandedCols.delete(nk);
              else this.expandedCols.add(nk);
              renderLeftTree();
            });
          } else {
            row.createSpan({ cls: "tzs-tree-toggle is-spacer", text: "·" });
          }
          const fi = row.createSpan({ cls: "tzs-tree-icon is-folder" + (folderGold ? " is-gold" : "") });
          applyIcon(fi, hasKids && isExp ? "folder-open" : "folder", "");
          row.createSpan({ cls: "tzs-tree-label", text: n.name });
          row.createSpan({ cls: "tzs-tree-count", text: String(n.totalCount || 0) });
          row.addEventListener("click", () => {
            this.scopeLib = libApiPath; this.scopeCol = n.key; this.scopeRecent = false;
            renderLeftTree(); renderTable();
          });
          if (hasKids && isExp) renderNodes(n.children, libApiPath, depth + 1);
        }
      };

      const personalLibs = this.libs.filter((l) => l.type !== "group");
      const groupLibs = this.libs.filter((l) => l.type === "group");
      const renderLibBlock = (lib, isGroup) => {
        const cnt = candidateRows.filter((r) => r.libraryScope === lib.apiPath).length;
        const lRow = colPane.createDiv({
          cls: "tzs-tree-row is-lib-root" + (this.scopeLib === lib.apiPath && !this.scopeCol && !this.scopeRecent ? " is-active" : ""),
        });
        const li = lRow.createSpan({ cls: "tzs-tree-icon is-lib" + (isGroup ? " is-group-lib" : " is-personal" + (folderGold ? " is-gold" : "")) });
        applyIcon(li, "landmark", "");
        lRow.createSpan({ cls: "tzs-tree-label", text: lib.name });
        lRow.createSpan({ cls: "tzs-tree-count", text: String(cnt) });
        lRow.addEventListener("click", () => {
          this.scopeLib = lib.apiPath; this.scopeCol = null; this.scopeRecent = false;
          renderLeftTree(); renderTable();
        });
        if (!isGroup) {
          const recCnt = candidateRows.filter((r) => r.lastReadAt).length;
          const rr = colPane.createDiv({ cls: "tzs-tree-row is-collection is-recently-read" + (this.scopeRecent ? " is-active" : "") });
          rr.style.paddingLeft = "16px";
          const ci = rr.createSpan({ cls: "tzs-tree-icon is-clock" });
          applyIcon(ci, "clock", "");
          rr.createSpan({ cls: "tzs-tree-label", text: "Recently Read" });
          rr.createSpan({ cls: "tzs-tree-count", text: String(recCnt) });
          rr.addEventListener("click", () => {
            this.scopeLib = "all"; this.scopeCol = null; this.scopeRecent = true;
            renderLeftTree(); renderTable();
          });
        }
        renderNodes(this.libTrees.get(lib.apiPath) || [], lib.apiPath, 0);
      };

      for (let i = 0; i < personalLibs.length; i++) renderLibBlock(personalLibs[i], false);
      if (groupLibs.length > 0) {
        const gHead = colPane.createDiv({ cls: "tzs-tree-row is-group-header" });
        gHead.createSpan({ cls: "tzs-tree-toggle", text: this.groupLibsOpen ? "▾" : "▸" });
        const gi = gHead.createSpan({ cls: "tzs-tree-icon is-group-lib" });
        applyIcon(gi, "users", "");
        gHead.createSpan({ cls: "tzs-tree-label", text: "Group Libraries" });
        gHead.createSpan({ cls: "tzs-tree-count", text: String(groupLibs.length) });
        gHead.addEventListener("click", () => {
          this.groupLibsOpen = !this.groupLibsOpen;
          renderLeftTree();
        });
        if (this.groupLibsOpen) {
          for (let i = 0; i < groupLibs.length; i++) renderLibBlock(groupLibs[i], true);
        }
      }
    };

    const submitSelection = async () => {
      const chosen = candidateRows.filter((r) => this.selectedIds.has(r.id));
      if (!chosen.length) return;
      this.close();
      await this.onSelect(chosen);
    };

    const renderTable = () => {
      tableWrap.empty();
      let colSet = null;
      if (this.scopeCol && this.scopeLib !== "all") {
        colSet = core.collectDescendantCollectionKeys(this.libTrees.get(this.scopeLib) || [], this.scopeCol);
      }
      const filtered = core.filterLibraryRows(candidateRows, {
        libraryScope: this.scopeLib,
        collectionKey: this.scopeCol,
        collectionKeySet: colSet,
        virtualScope: this.scopeRecent ? "recently-read" : null,
        query: this.query,
      });
      const sorted = core.sortLibraryRows(filtered, this.scopeRecent ? "lastRead" : "title", this.scopeRecent ? "desc" : "asc");
      if (!sorted.length) {
        tableWrap.createDiv({ cls: "tzs-empty", text: this.query ? 'No items match "' + this.query + '".' : "No items in this collection." });
        updateFooter();
        return;
      }
      const table = tableWrap.createEl("table", { cls: "tzs-cc-table tzs-related-table" });
      const hr = table.createEl("thead").createEl("tr");
      hr.createEl("th", { text: "Title" });
      hr.createEl("th", { text: "Creator", cls: "tzs-rel-col-creator" });
      hr.createEl("th", { text: "Year", cls: "tzs-rel-col-year" });
      hr.createEl("th", { text: "", cls: "tzs-rel-col-att" });
      const tb = table.createEl("tbody");
      const cap = Math.min(250, sorted.length);
      for (let i = 0; i < cap; i++) {
        const r = sorted[i];
        const isLinked = this.existingIds.has(r.id);
        const isSel = this.selectedIds.has(r.id);
        const tr = tb.createEl("tr", { cls: "tzs-related-row" + (isSel ? " is-checked-row" : "") + (isLinked ? " is-already-linked" : "") });
        const tdTitle = tr.createEl("td", { cls: "tzs-rel-td-title" });
        const tWrap = tdTitle.createDiv({ cls: "tzs-rel-title-wrap" });
        const meta = core.getItemTypeMeta(r.itemType);
        tWrap.createSpan({ cls: "tzs-type-icon", text: meta.icon });
        const titleTxt = tWrap.createSpan({ cls: "tzs-rel-title-text", text: r.title || r.displayLabel });
        setObsTip(titleTxt, (r.title || r.displayLabel) + (r.citekey ? " (@" + r.citekey + ")" : ""));
        if (isLinked) tWrap.createSpan({ cls: "tzs-picker-in-badge", text: "✓ Linked" });
        tr.createEl("td", { cls: "tzs-td-creator tzs-rel-col-creator", text: r.creators || "" });
        tr.createEl("td", { cls: "tzs-td-year tzs-rel-col-year", text: r.year || "" });
        const tdAtt = tr.createEl("td", { cls: "tzs-rel-col-att" });
        if (r.hasPdf) {
          const pi = tdAtt.createSpan({ cls: "tzs-type-pill is-type-pdf", text: "PDF" });
          setObsTip(pi, "Has PDF attachment");
        }
        tr.addEventListener("click", (ev) => {
          if (ev.ctrlKey || ev.metaKey) {
            if (this.selectedIds.has(r.id)) this.selectedIds.delete(r.id);
            else this.selectedIds.add(r.id);
          } else {
            if (this.selectedIds.size === 1 && this.selectedIds.has(r.id)) this.selectedIds.clear();
            else {
              this.selectedIds.clear();
              this.selectedIds.add(r.id);
            }
          }
          renderTable();
        });
        tr.addEventListener("dblclick", async () => {
          this.selectedIds.clear();
          this.selectedIds.add(r.id);
          await submitSelection();
        });
      }
      if (sorted.length > cap) {
        tableWrap.createDiv({ cls: "tzs-muted tzs-rel-cap-note", text: "Showing first " + cap + " of " + sorted.length + " items — narrow with search or a collection." });
      }
      updateFooter();
    };

    searchInput.addEventListener("input", () => {
      this.query = searchInput.value;
      clrBtn.toggleClass("is-hidden", !this.query);
      renderTable();
    });
    clrBtn.addEventListener("click", () => {
      this.query = "";
      searchInput.value = "";
      clrBtn.addClass("is-hidden");
      renderTable();
      searchInput.focus();
    });
    cancelBtn.addEventListener("click", () => this.close());
    selectBtn.addEventListener("click", submitSelection);

    renderLeftTree();
    renderTable();
    searchInput.focus();
  }
}

class PdfPickerModal extends Modal {
  constructor(app, headingOrPlugin, sourcesOrHeading, currentIdOrSources, onPickOrCurrentId, maybeOnPick) {
    super(app);
    if (typeof maybeOnPick === "function") {
      this.plugin = headingOrPlugin;
      this.heading = sourcesOrHeading || "Choose PDF Source";
      this.sources = Array.isArray(currentIdOrSources) ? currentIdOrSources : [];
      this.currentId = onPickOrCurrentId || "";
      this.onPick = maybeOnPick;
    } else {
      this.plugin = null;
      this.heading = headingOrPlugin || "Choose PDF Source";
      this.sources = Array.isArray(sourcesOrHeading) ? sourcesOrHeading : [];
      this.currentId = currentIdOrSources || "";
      this.onPick = onPickOrCurrentId;
    }
    this.filterText = "";
    this.mode = "search"; // "search" | "zotero" | "vault"
    this.scopeLib = "all";
    this.scopeCol = null;
    this.scopeRecent = false;
    this.vaultFolder = "";
    this.expandedCols = new Set();
  }

  onOpen() {
    this._closed = false;
    this.render();
  }

  onClose() {
    this._closed = true;
    this.contentEl.empty();
  }

  render() {
    const { contentEl } = this;
    if (this._closed || !contentEl) return;
    contentEl.empty();
    contentEl.addClass("tzs-modal-compact");
    if (this.modalEl) {
      this.modalEl.toggleClass("tzs-picker-modal-wide", this.mode !== "search");
    }
    renderTzsModalHeader(this, this.heading, "Choose PDF Source");
    const headerRow = contentEl.createDiv({ cls: "tzs-picker-header-row" });
    const modeBtns = headerRow.createDiv({ cls: "tzs-picker-mode-btns" });
    const modes = [
      { id: "search", icon: "search", fallback: "S", tip: "Search all Vault & Zotero PDFs" },
      { id: "zotero", icon: "library", fallback: "Z", tip: "Browse Zotero Library (blue collection tree)" },
      { id: "vault", icon: "folder-tree", fallback: "V", tip: "Browse Obsidian Vault folders" },
    ];
    for (let i = 0; i < modes.length; i++) {
      const m = modes[i];
      const mb = modeBtns.createEl("button", {
        type: "button",
        cls: "tzs-btn tzs-suite-icon-btn" + (this.mode === m.id ? " is-active-toggle" : ""),
      });
      applyIcon(mb, m.icon, m.fallback);
      setObsTip(mb, m.tip);
      mb.addEventListener("click", () => {
        if (this.mode === m.id) return;
        this.mode = m.id;
        this.render();
      });
    }

    const renderPdfListInto = (host, listSources, focusInput) => {
      host.empty();
      const searchInput = host.createEl("input", {
        cls: "tzs-text-input tzs-picker-search",
        type: "text",
        placeholder: this.mode === "zotero"
          ? "Filter Zotero PDFs in this collection…"
          : (this.mode === "vault" ? "Filter Vault PDFs in this folder…" : "Search Vault or Zotero PDFs…"),
      });
      searchInput.value = this.filterText || "";
      const list = host.createDiv({ cls: "tzs-picker-list" });
      const drawItems = () => {
        list.empty();
        const q = String(this.filterText || "").trim().toLowerCase();
        if (!q && this.currentId) {
          const clearBtn = list.createEl("button", {
            type: "button",
            cls: "tzs-picker-item",
            text: "Clear selection",
          });
          clearBtn.addEventListener("click", () => {
            this.close();
            this.onPick(null);
          });
        }
        const matches = q
          ? listSources.filter((s) => {
            const hay = ((s.label || "") + " " + (s.vaultPath || "") + " " + (s.authorYear || "") + " " + (s.title || "")).toLowerCase();
            return hay.includes(q);
          })
          : listSources;
        if (!matches.length) {
          list.createDiv({ cls: "tzs-empty", text: "No PDFs match your selection." });
          return;
        }
        for (let i = 0; i < matches.length; i++) {
          const src = matches[i];
          const rawLbl = String(src.label || "");
          let dispLbl = rawLbl;
          if (src.kind === "zotero" && rawLbl.length > 62) {
            const sepIdx = rawLbl.indexOf(" — ");
            if (sepIdx > 12 && sepIdx < rawLbl.length - 8) {
              const titlePart = rawLbl.slice(sepIdx + 3).trim();
              const prefixPart = rawLbl.slice(0, sepIdx).replace(/^\[Zotero\]\s*/, "").trim();
              dispLbl = titlePart + " — " + prefixPart;
            }
          }
          const btn = list.createEl("button", {
            type: "button",
            cls: "tzs-picker-item" + (this.currentId && src.id === this.currentId ? " is-active-row" : ""),
            text: dispLbl,
          });
          setObsTip(btn, src.vaultPath || rawLbl);
          btn.addEventListener("click", () => {
            this.close();
            this.onPick(src);
          });
        }
      };
      searchInput.addEventListener("input", () => {
        this.filterText = searchInput.value;
        drawItems();
      });
      drawItems();
      if (focusInput) searchInput.focus();
    };

    if (this.mode === "search") {
      const wrap = contentEl.createDiv({ cls: "tzs-picker-single-pane" });
      renderPdfListInto(wrap, this.sources, true);
      return;
    }

    const split = contentEl.createDiv({ cls: "tzs-picker-browse-split" });
    const leftPane = split.createDiv({ cls: "tzs-picker-browse-tree" });
    const rightPane = split.createDiv({ cls: "tzs-picker-browse-list" });
    const folderGold = Boolean(this.plugin && this.plugin.settings && this.plugin.settings.folderIconStyle === "classic-gold");

    if (this.mode === "zotero") {
      const zotSources = this.sources.filter((src) => src.kind === "zotero");
      const libs = this.plugin && typeof this.plugin.getIndexedLibraries === "function" ? this.plugin.getIndexedLibraries() : [];
      const allRows = this.plugin && typeof this.plugin.getSyncMatrixRows === "function" ? this.plugin.getSyncMatrixRows() : [];
      const { libTrees } = buildLibraryTrees(libs, allRows);
      const recentIds = new Set(allRows.filter((r) => r.lastReadAt).map((r) => r.id));

      const filteredZot = () => {
        if (this.scopeRecent) {
          return zotSources.filter((src) => recentIds.has((src.libraryScope || "users/0") + ":" + String(src.itemKey || "").toUpperCase()));
        }
        let colSet = null;
        if (this.scopeCol && this.scopeLib !== "all") {
          colSet = core.collectDescendantCollectionKeys(libTrees.get(this.scopeLib) || [], this.scopeCol);
        }
        return zotSources.filter((src) => {
          if (this.scopeLib !== "all" && src.libraryScope !== this.scopeLib) return false;
          if (colSet) {
            const cks = Array.isArray(src.collectionKeys) ? src.collectionKeys : [];
            return cks.some((ck) => colSet.has(String(ck || "").toUpperCase()));
          }
          return true;
        });
      };

      const drawTree = () => {
        leftPane.empty();
        const allRow = leftPane.createDiv({ cls: "tzs-tree-row" + (this.scopeLib === "all" && !this.scopeCol && !this.scopeRecent ? " is-active" : "") });
        const ai = allRow.createSpan({ cls: "tzs-tree-icon is-lib" });
        applyIcon(ai, "library", "");
        allRow.createSpan({ cls: "tzs-tree-label", text: "All Zotero PDFs" });
        allRow.createSpan({ cls: "tzs-tree-count", text: String(zotSources.length) });
        allRow.addEventListener("click", () => {
          this.scopeLib = "all";
          this.scopeCol = null;
          this.scopeRecent = false;
          drawTree();
          renderPdfListInto(rightPane, filteredZot(), false);
        });

        const rrRow = leftPane.createDiv({ cls: "tzs-tree-row" + (this.scopeRecent ? " is-active" : "") });
        const rri = rrRow.createSpan({ cls: "tzs-tree-icon is-clock" });
        applyIcon(rri, "clock", "");
        rrRow.createSpan({ cls: "tzs-tree-label", text: "Recently Read" });
        rrRow.addEventListener("click", () => {
          this.scopeLib = "all";
          this.scopeCol = null;
          this.scopeRecent = true;
          drawTree();
          renderPdfListInto(rightPane, filteredZot(), false);
        });

        const drawColNodes = (nodes, apiPath, depth) => {
          for (let i = 0; i < nodes.length; i++) {
            const n = nodes[i];
            const nk = apiPath + ":" + n.key;
            const hasKids = n.children && n.children.length > 0;
            const isExp = this.expandedCols.has(nk);
            const cRow = leftPane.createDiv({ cls: "tzs-tree-row is-collection" + (this.scopeLib === apiPath && this.scopeCol === n.key ? " is-active" : "") });
            cRow.style.paddingLeft = (8 + depth * 11) + "px";
            if (hasKids) {
              const tog = cRow.createSpan({ cls: "tzs-tree-toggle", text: isExp ? "▾" : "▸" });
              tog.addEventListener("click", (ev) => {
                ev.stopPropagation();
                if (this.expandedCols.has(nk)) this.expandedCols.delete(nk);
                else this.expandedCols.add(nk);
                drawTree();
              });
            } else {
              cRow.createSpan({ cls: "tzs-tree-toggle is-spacer", text: "·" });
            }
            const fi = cRow.createSpan({ cls: "tzs-tree-icon is-folder" + (folderGold ? " is-gold" : "") });
            applyIcon(fi, hasKids && isExp ? "folder-open" : "folder", "");
            cRow.createSpan({ cls: "tzs-tree-label", text: n.name });
            cRow.addEventListener("click", () => {
              this.scopeLib = apiPath;
              this.scopeCol = n.key;
              this.scopeRecent = false;
              drawTree();
              renderPdfListInto(rightPane, filteredZot(), false);
            });
            if (hasKids && isExp) drawColNodes(n.children, apiPath, depth + 1);
          }
        };

        for (let i = 0; i < libs.length; i++) {
          const lib = libs[i];
          const isGroup = lib.type === "group";
          const lCount = zotSources.filter((src) => src.libraryScope === lib.apiPath).length;
          const lRow = leftPane.createDiv({ cls: "tzs-tree-row is-lib-root" + (this.scopeLib === lib.apiPath && !this.scopeCol && !this.scopeRecent ? " is-active" : "") });
          const li = lRow.createSpan({ cls: "tzs-tree-icon is-lib" + (isGroup ? " is-group-lib" : " is-personal" + (folderGold ? " is-gold" : "")) });
          applyIcon(li, "landmark", "");
          lRow.createSpan({ cls: "tzs-tree-label", text: lib.name });
          lRow.createSpan({ cls: "tzs-tree-count", text: String(lCount) });
          lRow.addEventListener("click", () => {
            this.scopeLib = lib.apiPath;
            this.scopeCol = null;
            this.scopeRecent = false;
            drawTree();
            renderPdfListInto(rightPane, filteredZot(), false);
          });
          drawColNodes(libTrees.get(lib.apiPath) || [], lib.apiPath, 0);
        }
      };

      drawTree();
      renderPdfListInto(rightPane, filteredZot(), true);
      return;
    }

    // Browse Vault mode
    const vaultSources = this.sources.filter((src) => src.kind === "vault");
    const folderCounts = new Map();
    folderCounts.set("", vaultSources.length);
    for (let i = 0; i < vaultSources.length; i++) {
      const fp = String(vaultSources[i].folderPath || "");
      if (!fp) continue;
      const parts = fp.split("/");
      let acc = "";
      for (let p = 0; p < parts.length; p++) {
        acc = acc ? (acc + "/" + parts[p]) : parts[p];
        folderCounts.set(acc, (folderCounts.get(acc) || 0) + 1);
      }
    }
    const sortedFolders = Array.from(folderCounts.keys()).sort((a, b) => a.localeCompare(b));
    const filteredVault = () => {
      if (!this.vaultFolder) return vaultSources;
      const prefix = this.vaultFolder + "/";
      return vaultSources.filter((src) => src.folderPath === this.vaultFolder || String(src.folderPath || "").startsWith(prefix));
    };
    const drawVaultTree = () => {
      leftPane.empty();
      for (let i = 0; i < sortedFolders.length; i++) {
        const fPath = sortedFolders[i];
        const depth = fPath ? fPath.split("/").length : 0;
        const label = fPath ? fPath.split("/").pop() : "All Vault PDFs";
        const row = leftPane.createDiv({ cls: "tzs-tree-row" + (this.vaultFolder === fPath ? " is-active" : "") });
        row.style.paddingLeft = (6 + depth * 11) + "px";
        const fi = row.createSpan({ cls: "tzs-tree-icon is-folder" + (folderGold ? " is-gold" : "") });
        applyIcon(fi, fPath ? "folder" : "folder-tree", "");
        row.createSpan({ cls: "tzs-tree-label", text: label });
        row.createSpan({ cls: "tzs-tree-count", text: String(folderCounts.get(fPath) || 0) });
        if (fPath) setObsTip(row, fPath);
        row.addEventListener("click", () => {
          this.vaultFolder = fPath;
          drawVaultTree();
          renderPdfListInto(rightPane, filteredVault(), false);
        });
      }
    };
    drawVaultTree();
    renderPdfListInto(rightPane, filteredVault(), true);
  }
}

// ── Native Media & PDF Lightbox Modal (PDF, SVG, Images, Audio, Video) ───

class MediaLightboxModal extends Modal {
  constructor(app, plugin, spec) {
    super(app);
    this.plugin = plugin;
    this.spec = spec || {};
    this.pageNum = Math.max(1, parseInt(this.spec.pageLabel, 10) || 1);
    this.numPages = 1;
    this.zoom = 1.0;
    this.darkBackdrop = true;
    this._blobUrl = null;
    this._pdfDoc = null;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    this.modalEl.addClass("tzs-lightbox-shell");
    const kind = this.spec.mediaKind || "image";
    const head = contentEl.createDiv({ cls: "tzs-lightbox-head" });
    const lbTheme = getTzsModalTheme(contentEl);
    const lbLogo = head.createDiv({ cls: "tzs-modal-bento-logo" });
    bento.mountSvg(lbLogo, bento.renderSyncLogoBentoSVG(lbTheme));
    head.createSpan({ cls: "tzs-studio-title", text: this.spec.title || this.spec.filename || "Preview" });
    this.controlsEl = head.createDiv({ cls: "tzs-btn-row tzs-lightbox-controls" });
    if (typeof appendBetaBadge === "function") {
      appendBetaBadge(head, this.app, {
        sourcePluginId: "taxonomy-zotero-sync",
        sourcePluginName: "Media Lightbox",
      });
    }
    if (typeof appendSuiteDoctorButton === "function") {
      appendSuiteDoctorButton(head, this.app, {
        compact: true,
        sourcePluginId: "taxonomy-zotero-sync",
        sourcePluginName: "Media Lightbox",
      });
    }
    appendTzsCornerSeal(head, lbTheme, this.app, "Aporia Atelier · Media Lightbox", true);
    this.stageEl = contentEl.createDiv({ cls: "tzs-lightbox-stage" });
    this.stageEl.createDiv({ cls: "tzs-muted", text: "Loading attachment…" });

    if (kind === "pdf") this.initPdf();
    else if (kind === "image") this.initImage();
    else if (kind === "audio" || kind === "video") this.initMedia(kind);
  }

  onClose() {
    if (this._blobUrl) {
      try { URL.revokeObjectURL(this._blobUrl); } catch (_err) {}
      this._blobUrl = null;
    }
    this.contentEl.empty();
  }

  async initPdf() {
    this.renderPdfControls();
    const buf = await this.plugin.resolveAttachmentBinary(this.spec);
    if (!buf) {
      this.stageEl.empty();
      this.stageEl.createDiv({ cls: "tzs-empty", text: "PDF unavailable locally. Ensure Zotero Desktop is running or check Zotero storage path." });
      return;
    }
    const cacheKey = this.spec.vaultPath || ((this.spec.libraryScope || "users/0") + ":" + (this.spec.attachmentKey || ""));
    try {
      this._pdfDoc = await this.plugin.getOrLoadPdfDoc(cacheKey, buf);
      this.numPages = this._pdfDoc.numPages || 1;
      this.pageNum = Math.max(1, Math.min(this.numPages, this.pageNum));
      await this.renderCurrentPdfPage();
    } catch (_err) {
      this.stageEl.empty();
      this.stageEl.createDiv({ cls: "tzs-empty", text: "Could not decode PDF document." });
    }
  }

  renderPdfControls() {
    this.controlsEl.empty();
    const prevBtn = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "◀ Prev" });
    prevBtn.addEventListener("click", () => {
      if (this.pageNum > 1) { this.pageNum--; this.renderCurrentPdfPage(); }
    });
    const pgInp = this.controlsEl.createEl("input", { type: "number", cls: "tzs-page-input" });
    pgInp.min = "1";
    pgInp.max = String(this.numPages);
    pgInp.value = String(this.pageNum);
    pgInp.addEventListener("change", () => {
      this.pageNum = Math.max(1, Math.min(this.numPages, parseInt(pgInp.value, 10) || 1));
      this.renderCurrentPdfPage();
    });
    this.controlsEl.createSpan({ cls: "tzs-muted", text: "/ " + this.numPages });
    const nextBtn = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Next ▶" });
    nextBtn.addEventListener("click", () => {
      if (this.pageNum < this.numPages) { this.pageNum++; this.renderCurrentPdfPage(); }
    });
    const zmOut = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "−" });
    zmOut.addEventListener("click", () => { this.zoom = Math.max(0.5, Number((this.zoom - 0.2).toFixed(2))); this.renderCurrentPdfPage(); });
    const zmFit = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: Math.round(this.zoom * 100) + "%" });
    zmFit.addEventListener("click", () => { this.zoom = 1.0; this.renderCurrentPdfPage(); });
    const zmIn = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "+" });
    zmIn.addEventListener("click", () => { this.zoom = Math.min(2.6, Number((this.zoom + 0.2).toFixed(2))); this.renderCurrentPdfPage(); });

    const isDark = Boolean(this.plugin.settings.darkPdfMode);
    const dkBtn = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn" + (isDark ? " is-active-toggle" : ""), text: isDark ? "☾ Dark PDF" : "☀ Original" });
    dkBtn.addEventListener("click", async () => {
      this.plugin.settings.darkPdfMode = !this.plugin.settings.darkPdfMode;
      await this.plugin.saveSettings();
      await this.renderCurrentPdfPage();
    });

    if (this.spec.vaultPath || this.spec.attachmentKey) {
      const tabBtn = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Open in Reader Tab" });
      tabBtn.addEventListener("click", async () => {
        await this.plugin.openPdfInReaderTab({
          libraryScope: this.spec.libraryScope || "users/0",
          attachmentKey: this.spec.attachmentKey || "",
          parentKey: this.spec.parentKey || "",
          vaultPath: this.spec.vaultPath || "",
          filename: this.spec.filename || "",
          title: this.spec.title || this.spec.filename || "PDF",
          contentType: "application/pdf",
          mediaKind: "pdf",
          page: this.pageNum,
        }, "tab", tabBtn);
        this.close();
      });
    }
    if (this.spec.zoteroUri) {
      const zBtn = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn is-primary tzs-cc-mini-btn", text: "Open in Zotero Reader" });
      zBtn.addEventListener("click", () => this.plugin.openZoteroTarget(this.spec.zoteroUri));
    }
  }

  async renderCurrentPdfPage() {
    if (!this._pdfDoc) return;
    this.renderPdfControls();
    const doc = getSafeDoc(this.stageEl);
    if (!doc) return;
    const page = await this._pdfDoc.getPage(this.pageNum);
    const viewport = page.getViewport({ scale: 1.25 * this.zoom });
    const canvas = doc.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
    canvas.addClass("tzs-lightbox-canvas");
    if (this.plugin.shouldInvertPdf(doc)) canvas.addClass("is-dark-pdf");
    this.stageEl.empty();
    this.stageEl.appendChild(canvas);
  }

  async initImage() {
    const buf = await this.plugin.resolveAttachmentBinary(this.spec);
    if (!buf) {
      this.stageEl.empty();
      this.stageEl.createDiv({ cls: "tzs-empty", text: "Image unavailable locally." });
      return;
    }
    const mime = this.guessMime(this.spec, "image/png");
    this._blobUrl = URL.createObjectURL(new Blob([buf], { type: mime }));
    this.renderImageControls();
    this.renderImageStage();
  }

  renderImageControls() {
    this.controlsEl.empty();
    const zmOut = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "−" });
    zmOut.addEventListener("click", () => { this.zoom = Math.max(0.25, Number((this.zoom - 0.25).toFixed(2))); this.renderImageStage(); });
    const fitBtn = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Fit" });
    fitBtn.addEventListener("click", () => { this.zoom = 0; this.renderImageStage(); });
    const oneBtn = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "100%" });
    oneBtn.addEventListener("click", () => { this.zoom = 1.0; this.renderImageStage(); });
    const zmIn = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "+" });
    zmIn.addEventListener("click", () => { this.zoom = Math.min(4.0, Number((this.zoom + 0.25).toFixed(2))); this.renderImageStage(); });
    const bgBtn = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: this.darkBackdrop ? "Light BG" : "Dark BG" });
    bgBtn.addEventListener("click", () => { this.darkBackdrop = !this.darkBackdrop; this.renderImageControls(); this.renderImageStage(); });
    if (this.spec.vaultPath || this.spec.attachmentKey) {
      const tabBtn = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Open in Reader Tab" });
      tabBtn.addEventListener("click", async () => {
        if (this.spec.vaultPath) {
          const f = this.app.vault.getAbstractFileByPath(this.spec.vaultPath);
          if (f instanceof TFile) {
            await this.plugin.openFileInObsidianPane(f, "tab", tabBtn);
            this.close();
            return;
          }
        }
        await this.plugin.openPdfInReaderTab({
          libraryScope: this.spec.libraryScope || "users/0",
          attachmentKey: this.spec.attachmentKey || "",
          parentKey: this.spec.parentKey || "",
          vaultPath: this.spec.vaultPath || "",
          filename: this.spec.filename || "",
          title: this.spec.title || this.spec.filename || "Image Preview",
          contentType: this.guessMime(this.spec, "image/svg+xml"),
          mediaKind: "image",
          page: this.pageNum,
        }, "tab", tabBtn);
        this.close();
      });
    }
    if (this.spec.selectUri) {
      const zBtn = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Open in Zotero" });
      zBtn.addEventListener("click", () => this.plugin.openZoteroTarget(this.spec.selectUri));
    }
  }

  renderImageStage() {
    this.stageEl.empty();
    this.stageEl.toggleClass("is-light-backdrop", !this.darkBackdrop);
    const img = this.stageEl.createEl("img", { cls: "tzs-lightbox-img" });
    img.src = this._blobUrl;
    img.alt = this.spec.title || "Image";
    if (this.zoom === 0) {
      img.style.maxWidth = "100%";
      img.style.maxHeight = "70vh";
      img.style.width = "auto";
    } else {
      img.style.maxWidth = "none";
      img.style.maxHeight = "none";
      img.style.width = Math.round(this.zoom * 100) + "%";
    }
  }

  async initMedia(kind) {
    this.controlsEl.empty();
    if (this.spec.selectUri) {
      const zBtn = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Open in Zotero" });
      zBtn.addEventListener("click", () => this.plugin.openZoteroTarget(this.spec.selectUri));
    }
    const buf = await this.plugin.resolveAttachmentBinary(this.spec);
    if (!buf) {
      this.stageEl.empty();
      this.stageEl.createDiv({ cls: "tzs-empty", text: "Media file unavailable locally." });
      return;
    }
    const mime = this.guessMime(this.spec, kind === "audio" ? "audio/mpeg" : "video/mp4");
    this._blobUrl = URL.createObjectURL(new Blob([buf], { type: mime }));
    this.stageEl.empty();
    const el = this.stageEl.createEl(kind === "audio" ? "audio" : "video", { cls: "tzs-lightbox-media" });
    el.controls = true;
    el.src = this._blobUrl;
  }

  guessMime(spec, fallback) {
    if (spec.contentType) return spec.contentType;
    const f = String(spec.filename || spec.vaultPath || "").toLowerCase();
    if (f.endsWith(".svg")) return "image/svg+xml";
    if (f.endsWith(".png")) return "image/png";
    if (f.endsWith(".jpg") || f.endsWith(".jpeg")) return "image/jpeg";
    if (f.endsWith(".webp")) return "image/webp";
    if (f.endsWith(".gif")) return "image/gif";
    if (f.endsWith(".wav")) return "audio/wav";
    if (f.endsWith(".m4a")) return "audio/mp4";
    if (f.endsWith(".mp3")) return "audio/mpeg";
    if (f.endsWith(".mp4")) return "video/mp4";
    if (f.endsWith(".webm")) return "video/webm";
    return fallback;
  }
}

// ── <50ms Instant Library & Annotation Search Modal ──────────────────────

class AnnotationSearchModal extends Modal {
  constructor(app, plugin, initialQuery) {
    super(app);
    this.plugin = plugin;
    this.query = initialQuery || "";
    this.slotFilter = "all";
    this.libraryFilter = "all";
    this.collectionFilter = "all";
    this.originFilter = "all";
    this.typeFilter = "all";
    this.selectedIdx = 0;
    this.results = [];
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("tzs-search-modal");
    this.modalEl.addClass("tzs-search-modal-shell");

    const srchTheme = this.plugin.getEffectiveTheme(contentEl.ownerDocument);
    const uhead = renderUnifiedHeader(contentEl, this.app, {
      variant: "modal",
      inModal: true,
      extraClass: "tzs-search-head",
      tone: "desk",
      stageId: "l0",
      bentoSvg: bento.renderSyncLogoBentoSVG(srchTheme),
      title: "Library & Annotation Search",
      subtitle: "Double-click / Enter: open natively in Obsidian · Shift+Enter: copy Z-Link · Ctrl+Enter: open PDF in Zotero",
    });
    const head = uhead.rightEl;
    if (typeof appendBetaBadge === "function") {
      appendBetaBadge(head, this.app, {
        sourcePluginId: "taxonomy-zotero-sync",
        sourcePluginName: "Library & Annotation Search",
      });
    }
    if (typeof appendSuiteDoctorButton === "function") {
      appendSuiteDoctorButton(head, this.app, {
        compact: true,
        sourcePluginId: "taxonomy-zotero-sync",
        sourcePluginName: "Library & Annotation Search",
      });
    }
    appendTzsCornerSeal(head, srchTheme, this.app, "Aporia Atelier · Library & Annotation Search", true);

    this.inputEl = contentEl.createEl("input", { cls: "tzs-cc-search-input tzs-search-main-input", type: "text" });
    this.inputEl.placeholder = "Search Author (Year), title, quote, comment, tag, or citekey...";
    this.inputEl.value = this.query;

    this.filterRow = contentEl.createDiv({ cls: "tzs-search-filters" });
    this.statsEl = contentEl.createDiv({ cls: "tzs-muted tzs-search-stats" });
    this.listEl = contentEl.createDiv({ cls: "tzs-search-results" });

    this.renderFilters();
    this.runSearch();

    this.inputEl.addEventListener("input", () => {
      this.query = this.inputEl.value;
      this.selectedIdx = 0;
      this.runSearch();
    });

    this.inputEl.addEventListener("keydown", async (ev) => {
      if (ev.key === "ArrowDown") {
        ev.preventDefault();
        if (this.results.length) {
          this.selectedIdx = (this.selectedIdx + 1) % this.results.length;
          this.highlightSelection();
        }
      } else if (ev.key === "ArrowUp") {
        ev.preventDefault();
        if (this.results.length) {
          this.selectedIdx = (this.selectedIdx - 1 + this.results.length) % this.results.length;
          this.highlightSelection();
        }
      } else if (ev.key === "Enter" && this.results[this.selectedIdx]) {
        ev.preventDefault();
        const hit = this.results[this.selectedIdx];
        if (ev.ctrlKey || ev.metaKey) {
          await this.plugin.openZoteroTarget(hit.zoteroUri || hit.selectUri);
          this.close();
        } else if (ev.shiftKey) {
          await copyTextSafe(hit.zoteroUri || hit.selectUri, contentEl.ownerDocument);
          new Notice("Copied Z-Link to clipboard.");
          this.close();
        } else {
          const activeMd = this.app.workspace.getActiveViewOfType(MarkdownView);
          if (activeMd && activeMd.editor) this.plugin.insertAnnotationQuote(hit);
          else await this.plugin.openSearchResultInObsidian(hit, "tab");
          this.close();
        }
      }
    });

    this.inputEl.focus();
  }

  renderFilters() {
    this.filterRow.empty();
    const palette = this.plugin.getActivePalette();
    const allRecs = this.plugin.searchIndex;

    const slotGroup = this.filterRow.createDiv({ cls: "tzs-cc-pill-group" });
    const mkSlot = (id, label, hex) => {
      const count = id === "all" ? allRecs.length : allRecs.filter((r) => r.slotId === id).length;
      const btn = slotGroup.createEl("button", { cls: "tzs-cc-pill" });
      if (this.slotFilter === id) btn.addClass("is-active");
      if (count === 0 && id !== "all") btn.addClass("is-zero");
      if (hex) makeDotSpan(btn, hex);
      btn.createSpan({ text: " " + label + " (" + count + ")" });
      setObsTip(btn, hex ? "Filter by " + label : "Show all taxonomy colors");
      btn.addEventListener("click", () => {
        this.slotFilter = id;
        this.selectedIdx = 0;
        this.renderFilters();
        this.runSearch();
      });
    };
    mkSlot("all", "All", null);
    for (let i = 0; i < palette.length; i++) {
      mkSlot(palette[i].id, palette[i].name, palette[i].hex);
    }

    const row2 = this.filterRow.createDiv({ cls: "tzs-search-selects" });
    const mkSel = (label, options, curVal, onChange) => {
      const wrap = row2.createDiv({ cls: "tzs-select-wrap" });
      wrap.createSpan({ cls: "tzs-select-label", text: label });
      const sel = wrap.createEl("select", { cls: "tzs-select" });
      for (let i = 0; i < options.length; i++) {
        const opt = sel.createEl("option", { text: options[i].label });
        opt.value = options[i].value;
        if (options[i].value === curVal) opt.selected = true;
      }
      sel.addEventListener("change", () => {
        onChange(sel.value);
        this.selectedIdx = 0;
        this.runSearch();
      });
    };

    const libs = [{ value: "all", label: "All Libraries" }].concat(
      this.plugin.getIndexedLibraries().map((l) => ({ value: l.apiPath, label: l.name + " (" + l.apiPath + ")" }))
    );
    mkSel("Library", libs, this.libraryFilter, (v) => { this.libraryFilter = v; });

    const cols = [{ value: "all", label: "All Collections" }].concat(
      this.plugin.getAllIndexedCollections().map((c) => ({ value: c.key, label: c.pathLabel || c.name }))
    );
    mkSel("Collection", cols, this.collectionFilter, (v) => { this.collectionFilter = v; });

    mkSel("Origin", [
      { value: "all", label: "All Origins" },
      { value: "manual", label: "Manual" },
      { value: "ai-first-pass", label: "#ai-first-pass" },
      { value: "e-ink", label: "E-Ink Import" },
    ], this.originFilter, (v) => { this.originFilter = v; });

    mkSel("Type", [
      { value: "all", label: "All Types" },
      { value: "highlight", label: "Highlight" },
      { value: "underline", label: "Underline" },
      { value: "note", label: "Sticky Note" },
      { value: "image", label: "Area Crop" },
      { value: "ink", label: "Ink" },
    ], this.typeFilter, (v) => { this.typeFilter = v; });
  }

  runSearch() {
    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    this.results = core.searchIndexRecords(this.plugin.searchIndex, this.query, {
      slotId: this.slotFilter,
      libraryScope: this.libraryFilter,
      collectionKey: this.collectionFilter,
      origin: this.originFilter,
      annotationType: this.typeFilter,
      limit: 120,
    });
    const elapsed = ((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0).toFixed(1);
    this.statsEl.textContent = this.results.length + " match(es) across " + this.plugin.searchIndex.length + " indexed annotation(s) · " + elapsed + "ms";

    this.listEl.empty();
    if (!this.results.length) {
      this.listEl.createDiv({
        cls: "tzs-empty",
        text: this.plugin.searchIndex.length
          ? "No annotations match the active filters."
          : "Index is empty. Click Sync Now in Zotero Desk to pull your Zotero libraries.",
      });
      return;
    }

    for (let i = 0; i < this.results.length; i++) {
      const hit = this.results[i];
      const row = this.listEl.createDiv({ cls: "tzs-hit-row" });
      if (i === this.selectedIdx) row.addClass("is-selected");
      row.dataset.idx = String(i);

      const top = row.createDiv({ cls: "tzs-hit-top" });
      makeDotSpan(top, hit.color);
      top.createSpan({ cls: "tzs-hit-source", text: hit.displayLabel });
      top.createSpan({ cls: "tzs-cc-cell-pill is-disabled", text: "p. " + (hit.pageLabel || "?") });
      if (hit.origin === "ai-first-pass") top.createSpan({ cls: "tzs-cc-cell-pill is-outdated", text: "#ai-first-pass" });
      if (hit.origin === "e-ink") top.createSpan({ cls: "tzs-cc-cell-pill is-ok", text: "E-Ink" });

      if (hit.text) row.createDiv({ cls: "tzs-hit-quote", text: "“" + hit.text + "”" });
      if (hit.comment) row.createDiv({ cls: "tzs-hit-comment", text: hit.comment });

      row.addEventListener("click", () => {
        this.selectedIdx = i;
        this.highlightSelection();
      });
      row.addEventListener("dblclick", async () => {
        await this.plugin.openSearchResultInObsidian(hit, "tab");
        this.close();
      });
      row.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        this.plugin.openSearchHitContextMenu(ev, hit, () => this.close());
      });
    }
  }

  highlightSelection() {
    const rows = this.listEl.querySelectorAll(".tzs-hit-row");
    for (let i = 0; i < rows.length; i++) {
      if (i === this.selectedIdx) {
        rows[i].addClass("is-selected");
        rows[i].scrollIntoView({ block: "nearest" });
      } else {
        rows[i].removeClass("is-selected");
      }
    }
  }
}

// ── Shared 3-Pane Library Browser Helpers (Inline + Dockable Sidebars) ──

function buildLibraryTrees(libs, allRows) {
  const libTrees = new Map();
  const colLabelByKey = new Map();
  for (let i = 0; i < libs.length; i++) {
    const lib = libs[i];
    const tree = core.buildCollectionTree(lib.collections || [], allRows, lib.apiPath);
    libTrees.set(lib.apiPath, tree);
    const walk = (nodes) => {
      for (let j = 0; j < nodes.length; j++) {
        colLabelByKey.set(lib.apiPath + ":" + nodes[j].key, nodes[j].fullPath || nodes[j].name);
        walk(nodes[j].children || []);
      }
    };
    walk(tree);
  }
  return { libTrees, colLabelByKey };
}

function findTagKeyInSet(tagSet, rawTag) {
  if (!(tagSet instanceof Set) || !rawTag) return null;
  const low = String(rawTag).trim().toLowerCase();
  let found = null;
  tagSet.forEach((v) => {
    if (!found && String(v).trim().toLowerCase() === low) found = v;
  });
  return found;
}

function appendCollectionsHeaderControls(plugin, actsEl, libs, libTrees, onSelectChange) {
  const s = plugin.settings;
  const bs = plugin.browserState;
  const modeOrder = ["manual", "accordion", "auto-close"];
  const modeMeta = {
    manual: { icon: "list-tree", tip: "Folder behavior: Manual (click to switch to Accordion)" },
    accordion: { icon: "chevrons-down-up", tip: "Folder behavior: Accordion — one sibling open (click to switch to Auto-close)" },
    "auto-close": { icon: "fold-vertical", tip: "Folder behavior: Auto-close inactive branches (click to switch to Manual)" },
  };
  const curMode = modeOrder.includes(s.collectionsAutoCollapse) ? s.collectionsAutoCollapse : "manual";
  const mInfo = modeMeta[curMode];
  const modeBtn = actsEl.createEl("button", { type: "button", cls: "tzs-cc-drawer-expand-btn" });
  if (curMode !== "manual") modeBtn.addClass("is-active-toggle");
  applyIcon(modeBtn, mInfo.icon, "≡");
  setObsTip(modeBtn, mInfo.tip);
  modeBtn.addEventListener("click", async () => {
    const nextIdx = (modeOrder.indexOf(curMode) + 1) % modeOrder.length;
    s.collectionsAutoCollapse = modeOrder[nextIdx];
    await plugin.saveSettings();
    onSelectChange();
  });

  const allBranches = [];
  const collectBranches = (nodes, libApiPath) => {
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.children && n.children.length > 0) {
        allBranches.push(libApiPath + ":" + n.key);
        collectBranches(n.children, libApiPath);
      }
    }
  };
  for (let i = 0; i < libs.length; i++) {
    collectBranches(libTrees.get(libs[i].apiPath) || [], libs[i].apiPath);
  }
  if (allBranches.length > 0) {
    const anyExp = allBranches.some((k) => bs.expandedCollections.has(k));
    const toggleAllBtn = actsEl.createEl("button", { type: "button", cls: "tzs-cc-drawer-expand-btn" });
    applyIcon(toggleAllBtn, anyExp ? "chevrons-up" : "chevrons-down", anyExp ? "▴" : "▾");
    setObsTip(toggleAllBtn, anyExp ? "Collapse all collections" : "Expand all collections");
    toggleAllBtn.addEventListener("click", () => {
      if (anyExp) bs.expandedCollections.clear();
      else allBranches.forEach((k) => bs.expandedCollections.add(k));
      onSelectChange();
    });
  }
}

function renderCollectionsHeaderBar(plugin, headEl, libs, libTrees, onSelectChange, opts) {
  const o = opts || {};
  const bs = plugin.browserState;
  const s = plugin.settings;

  const leftActs = headEl.createDiv({ cls: "tzs-head-actions" });
  const newColBtn = leftActs.createEl("button", { type: "button", cls: "tzs-cc-drawer-expand-btn tzs-col-new-btn" });
  applyIcon(newColBtn, "folder-plus", "+");
  setObsTip(newColBtn, "New Collection…");
  newColBtn.addEventListener("click", () => plugin.promptCreateCollection(newColBtn));

  const rightActs = headEl.createDiv({ cls: "tzs-head-actions" });
  const searchActive = Boolean(bs.collectionSearchOpen || (bs.collectionQuery && bs.collectionQuery.trim()));
  const searchBtn = rightActs.createEl("button", { type: "button", cls: "tzs-cc-drawer-expand-btn tzs-col-search-btn" });
  if (searchActive) searchBtn.addClass("is-active-toggle");
  applyIcon(searchBtn, "search", "?");
  setObsTip(searchBtn, searchActive ? "Close collection filter" : "Filter Collections");
  searchBtn.addEventListener("click", () => {
    if (bs.collectionSearchOpen) {
      bs.collectionSearchOpen = false;
      bs.collectionQuery = "";
    } else {
      bs.collectionSearchOpen = true;
      const len = String(bs.collectionQuery || "").length;
      plugin._pendingTreeFocus = { role: "col-search", selStart: len, selEnd: len };
    }
    onSelectChange();
  });

  appendCollectionsHeaderControls(plugin, rightActs, libs, libTrees, onSelectChange);

  if (o.isDocked) {
    const inlineBtn = rightActs.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn" });
    applyIcon(inlineBtn.createSpan({ cls: "tzs-dock-icon" }), "panel-left", "L");
    inlineBtn.createSpan({ text: " Inline" });
    setObsTip(inlineBtn, "Move Collections tree back inside Zotero Desk tab");
    inlineBtn.addEventListener("click", () => plugin.undockCollectionsToInline());
  } else {
    const dockLBtn = rightActs.createEl("button", { type: "button", cls: "tzs-cc-drawer-expand-btn" });
    applyIcon(dockLBtn, "panel-left", "L");
    setObsTip(dockLBtn, "Dock Collections to Obsidian Left Sidebar");
    dockLBtn.addEventListener("click", () => plugin.dockCollectionsToLeftSidebar());
    const colLeftBtn = rightActs.createEl("button", { type: "button", cls: "tzs-cc-drawer-expand-btn", text: "‹" });
    setObsTip(colLeftBtn, "Collapse Collections tree to slim rail");
    colLeftBtn.addEventListener("click", async () => {
      s.leftPaneCollapsed = true;
      await plugin.saveSettings();
      if (typeof o.onCollapseInline === "function") o.onCollapseInline();
    });
  }
}

function renderCollectionsTreeBody(plugin, hostEl, allRows, libs, libTrees, onSelectChange) {
  const bs = plugin.browserState;
  const s = plugin.settings;
  if (!(bs.activeTags instanceof Set)) bs.activeTags = new Set();
  const folderGold = s.folderIconStyle === "classic-gold";
  const collapseMode = s.collectionsAutoCollapse || "manual";
  hostEl.addClass("is-split-host");

  const libScopedRows = bs.libraryFilter === "all"
    ? allRows
    : allRows.filter((r) => r.libraryScope === bs.libraryFilter);

  const splitRoot = hostEl.createDiv({ cls: "tzs-collections-split" });
  const colQ = String(bs.collectionQuery || "").trim();
  const showColSearch = Boolean(bs.collectionSearchOpen || colQ);
  let colSearchEl = null;
  if (showColSearch) {
    const csBar = splitRoot.createDiv({ cls: "tzs-col-search-bar" });
    const csWrap = csBar.createDiv({ cls: "tzs-tag-filter-wrap" });
    colSearchEl = csWrap.createEl("input", { cls: "tzs-text-input tzs-col-search-input", type: "text" });
    colSearchEl.placeholder = "Filter Collections…";
    colSearchEl.value = bs.collectionQuery || "";
    const csClr = csWrap.createEl("button", { type: "button", cls: "tzs-search-clear-btn", text: "×" });
    setObsTip(csClr, colQ ? "Clear collection filter" : "Close collection filter");
    csClr.addEventListener("click", () => {
      if (bs.collectionQuery) {
        bs.collectionQuery = "";
        colSearchEl.value = "";
        plugin._pendingTreeFocus = { role: "col-search", selStart: 0, selEnd: 0 };
      } else {
        bs.collectionSearchOpen = false;
      }
      onSelectChange();
    });
    colSearchEl.addEventListener("input", () => {
      bs.collectionQuery = colSearchEl.value;
      const pos = colSearchEl.selectionStart;
      clearTimeout(plugin._colSearchTimer);
      plugin._colSearchTimer = setTimeout(() => {
        plugin._colSearchTimer = null;
        if (plugin._unloaded) return;
        plugin._pendingTreeFocus = { role: "col-search", selStart: pos, selEnd: pos };
        onSelectChange();
      }, 120);
    });
    colSearchEl.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        bs.collectionQuery = "";
        bs.collectionSearchOpen = false;
        onSelectChange();
      }
    });
  }

  const prevTopScrollEl = hostEl.querySelector(".tzs-collections-top-scroll");
  if (prevTopScrollEl) plugin._colTreeScrollTop = prevTopScrollEl.scrollTop;
  const savedColScrollTop = Number(plugin._colTreeScrollTop) || 0;
  const topScroll = splitRoot.createDiv({ cls: "tzs-collections-top-scroll" });
  topScroll.addEventListener("scroll", () => {
    plugin._colTreeScrollTop = topScroll.scrollTop;
  }, { passive: true });

  // Build parent/child lookup for accordion and auto-close behaviors
  const parentByNodeKey = new Map();
  const siblingsByParent = new Map();
  const indexTree = (nodes, libApiPath, parentNodeKey) => {
    const sibs = [];
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const nk = libApiPath + ":" + n.key;
      parentByNodeKey.set(nk, parentNodeKey);
      sibs.push(nk);
      if (n.children && n.children.length > 0) {
        indexTree(n.children, libApiPath, nk);
      }
    }
    siblingsByParent.set(parentNodeKey, sibs);
  };
  for (let i = 0; i < libs.length; i++) {
    indexTree(libTrees.get(libs[i].apiPath) || [], libs[i].apiPath, libs[i].apiPath + "::root");
  }

  const getAncestorChain = (nodeKey) => {
    const keep = new Set();
    let cur = nodeKey;
    while (cur) {
      keep.add(cur);
      const p = parentByNodeKey.get(cur);
      if (!p || p.endsWith("::root")) break;
      cur = p;
    }
    return keep;
  };

  const applyCollapseOnExpand = (nodeKey) => {
    if (collapseMode === "accordion") {
      const pKey = parentByNodeKey.get(nodeKey);
      const sibs = siblingsByParent.get(pKey) || [];
      for (let i = 0; i < sibs.length; i++) {
        if (sibs[i] !== nodeKey) bs.expandedCollections.delete(sibs[i]);
      }
    } else if (collapseMode === "auto-close") {
      const keep = getAncestorChain(nodeKey);
      Array.from(bs.expandedCollections).forEach((k) => {
        if (!keep.has(k)) bs.expandedCollections.delete(k);
      });
    }
  };

  const applyCollapseOnNavigate = (nodeKey) => {
    if (collapseMode === "auto-close") {
      const keep = nodeKey ? getAncestorChain(nodeKey) : new Set();
      Array.from(bs.expandedCollections).forEach((k) => {
        if (!keep.has(k)) bs.expandedCollections.delete(k);
      });
    }
  };

  const instantHighlightRow = (rowEl) => {
    const prevAct = topScroll.querySelectorAll(".tzs-tree-row.is-active");
    for (let pi = 0; pi < prevAct.length; pi++) prevAct[pi].removeClass("is-active");
    if (rowEl) rowEl.addClass("is-active");
  };
  const triggerSelectRefresh = (rowEl) => {
    instantHighlightRow(rowEl);
    if (typeof plugin.scheduleWorkspaceRefresh === "function") plugin.scheduleWorkspaceRefresh();
    else onSelectChange();
  };

  // All Libraries
  const allBtn = topScroll.createDiv({ cls: "tzs-tree-row" });
  if (bs.libraryFilter === "all" && !bs.activeCollectionKey && !bs.activeVirtualScope) {
    allBtn.addClass("is-active");
  }
  const allIcon = allBtn.createSpan({ cls: "tzs-tree-icon is-lib" });
  applyIcon(allIcon, "library", "");
  allBtn.createSpan({ cls: "tzs-tree-label", text: "All Libraries" });
  allBtn.createSpan({ cls: "tzs-tree-count", text: String(allRows.length) });
  allBtn.addEventListener("click", () => {
    bs.libraryFilter = "all";
    bs.activeCollectionKey = null;
    bs.activeVirtualScope = null;
    bs.activeSavedSearchKey = null;
    bs.userSortedInRecent = false;
    bs.tableDisplayLimit = 200;
    applyCollapseOnNavigate(null);
    triggerSelectRefresh(allBtn);
  });

  // Library roots + nested collections (+ pinned Recently Read under personal library)
  const renderColNodes = (nodes, libApiPath, depth) => {
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const nodeKey = libApiPath + ":" + n.key;
      const hasKids = n.children && n.children.length > 0;
      const isExp = Boolean(n._autoExpand) || bs.expandedCollections.has(nodeKey);
      const row = topScroll.createDiv({ cls: "tzs-tree-row is-collection" });
      row.style.paddingLeft = (6 + depth * 11) + "px";
      if (bs.libraryFilter === libApiPath && bs.activeCollectionKey === n.key && !bs.activeVirtualScope) {
        row.addClass("is-active");
      }
      if (hasKids) {
        const tog = row.createSpan({ cls: "tzs-tree-toggle", text: isExp ? "▾" : "▸" });
        tog.addEventListener("click", (ev) => {
          ev.stopPropagation();
          if (bs.expandedCollections.has(nodeKey)) {
            bs.expandedCollections.delete(nodeKey);
          } else {
            applyCollapseOnExpand(nodeKey);
            bs.expandedCollections.add(nodeKey);
          }
          onSelectChange();
        });
      } else {
        row.createSpan({ cls: "tzs-tree-toggle is-spacer", text: "·" });
      }
      const fIcon = row.createSpan({ cls: "tzs-tree-icon is-folder" + (folderGold ? " is-gold" : "") });
      applyIcon(fIcon, hasKids && isExp ? "folder-open" : "folder", "");
      const lbl = row.createSpan({ cls: "tzs-tree-label", text: n.name });
      setObsTip(lbl, n.fullPath + " (" + n.totalCount + ")");
      row.createSpan({ cls: "tzs-tree-count", text: String(n.totalCount) });
      row.addEventListener("click", () => {
        bs.libraryFilter = libApiPath;
        bs.activeCollectionKey = n.key;
        bs.activeVirtualScope = null;
        bs.activeSavedSearchKey = null;
        bs.userSortedInRecent = false;
        bs.tableDisplayLimit = 200;
        applyCollapseOnNavigate(hasKids && isExp ? nodeKey : parentByNodeKey.get(nodeKey));
        triggerSelectRefresh(row);
      });
      row.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        plugin.openCollectionContextMenu(ev, n, libApiPath, onSelectChange);
      });
      if (hasKids && isExp) {
        renderColNodes(n.children, libApiPath, depth + 1);
      }
    }
  };

  const personalLibs = libs.filter((l) => l.type !== "group");
  const groupLibs = libs.filter((l) => l.type === "group");
  let pinnedRecent = false;
  let totalFilteredCols = 0;

  const renderLibSection = (lib, isGroup) => {
    const libRows = allRows.filter((r) => r.libraryScope === lib.apiPath);
    const lRow = topScroll.createDiv({ cls: "tzs-tree-row is-lib-root" + (isGroup ? " is-group-root" : "") });
    if (bs.libraryFilter === lib.apiPath && !bs.activeCollectionKey && !bs.activeVirtualScope) {
      lRow.addClass("is-active");
    }
    const lIcon = lRow.createSpan({
      cls: "tzs-tree-icon is-lib" + (isGroup ? " is-group-lib" : " is-personal" + (folderGold ? " is-gold" : "")),
    });
    applyIcon(lIcon, "landmark", "");
    const lLbl = lRow.createSpan({ cls: "tzs-tree-label", text: lib.name });
    setObsTip(lLbl, lib.name + " (" + lib.apiPath + ")");
    lRow.createSpan({ cls: "tzs-tree-count", text: String(libRows.length) });
    lRow.addEventListener("click", () => {
      bs.libraryFilter = lib.apiPath;
      bs.activeCollectionKey = null;
      bs.activeVirtualScope = null;
      bs.activeSavedSearchKey = null;
      bs.userSortedInRecent = false;
      bs.tableDisplayLimit = 200;
      applyCollapseOnNavigate(null);
      triggerSelectRefresh(lRow);
    });
    lRow.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      if (typeof plugin.openLibraryRootContextMenu === "function") {
        plugin.openLibraryRootContextMenu(ev, lib, libRows, onSelectChange);
      }
    });

    if (!pinnedRecent && !isGroup) {
      pinnedRecent = true;
      const recentCount = allRows.filter((r) => r.lastReadAt).length;
      const rrRow = topScroll.createDiv({ cls: "tzs-tree-row is-collection is-recently-read" });
      rrRow.style.paddingLeft = "16px";
      if (bs.activeVirtualScope === "recently-read") rrRow.addClass("is-active");
      const clkIcon = rrRow.createSpan({ cls: "tzs-tree-icon is-clock" });
      applyIcon(clkIcon, "clock", "");
      const rrLbl = rrRow.createSpan({ cls: "tzs-tree-label", text: "Recently Read" });
      setObsTip(rrRow, "Items opened in Zotero Desk PDF/Note Reader or active within the past 30 days");
      rrRow.createSpan({ cls: "tzs-tree-count", text: String(recentCount) });
      rrRow.addEventListener("click", () => {
        bs.libraryFilter = "all";
        bs.activeCollectionKey = null;
        bs.activeVirtualScope = "recently-read";
        bs.activeSavedSearchKey = null;
        bs.userSortedInRecent = false;
        bs.tableDisplayLimit = 200;
        applyCollapseOnNavigate(null);
        triggerSelectRefresh(rrRow);
      });
    }

    const rawTree = libTrees.get(lib.apiPath) || [];
    const tree = colQ ? core.filterCollectionTreeNodes(rawTree, colQ) : rawTree;
    totalFilteredCols += tree.length;
    renderColNodes(tree, lib.apiPath, 0);

    // Zotero-native Saved Searches, My Publications, Duplicate Items, Unfiled Items & Trash under personal library
    if (!isGroup && !colQ) {
      const savedSearches = Array.isArray(lib.savedSearches) ? lib.savedSearches : [];
      for (let si = 0; si < savedSearches.length; si++) {
        const ss = savedSearches[si];
        if (!ss || !ss.key) continue;
        const ssRow = topScroll.createDiv({ cls: "tzs-tree-row is-collection is-saved-search-row" });
        ssRow.style.paddingLeft = "16px";
        if (bs.activeVirtualScope === "saved-search" && bs.libraryFilter === lib.apiPath && bs.activeSavedSearchKey === ss.key) {
          ssRow.addClass("is-active");
        }
        const ssIc = ssRow.createSpan({ cls: "tzs-tree-icon is-saved-search" });
        applyIcon(ssIc, "folder-search", "");
        ssRow.createSpan({ cls: "tzs-tree-label", text: ss.name || ss.key });
        const ssCount = Array.isArray(ss.topKeys) ? ss.topKeys.length : 0;
        ssRow.createSpan({ cls: "tzs-tree-count", text: ssCount > 0 ? String(ssCount) : "—" });
        const condSummary = Array.isArray(ss.conditions)
          ? ss.conditions.map((c) => [c.condition, c.operator, c.value].filter(Boolean).join(" ")).join(" · ")
          : "";
        setObsTip(ssRow, "Saved Search: " + (ss.name || ss.key) + (condSummary ? " — " + condSummary : ""));
        ssRow.addEventListener("click", () => {
          bs.libraryFilter = lib.apiPath;
          bs.activeCollectionKey = null;
          bs.activeVirtualScope = "saved-search";
          bs.activeSavedSearchKey = ss.key;
          bs.userSortedInRecent = false;
          bs.tableDisplayLimit = 200;
          applyCollapseOnNavigate(null);
          triggerSelectRefresh(ssRow);
          if (!Array.isArray(ss.topKeys) && typeof plugin.ensureSavedSearchKeys === "function") {
            plugin.ensureSavedSearchKeys(lib.apiPath, ss.key).then(() => plugin.scheduleWorkspaceRefresh());
          }
        });
      }

      const pubKeys = Array.isArray(lib.publicationKeys) ? lib.publicationKeys : [];
      const pubRow = topScroll.createDiv({ cls: "tzs-tree-row is-collection is-special-row" });
      pubRow.style.paddingLeft = "16px";
      if (bs.activeVirtualScope === "publications" && bs.libraryFilter === lib.apiPath) pubRow.addClass("is-active");
      const pubIc = pubRow.createSpan({ cls: "tzs-tree-icon is-pubs" });
      applyIcon(pubIc, "file-text", "");
      pubRow.createSpan({ cls: "tzs-tree-label", text: "My Publications" });
      pubRow.createSpan({ cls: "tzs-tree-count", text: String(pubKeys.length) });
      setObsTip(pubRow, "Zotero My Publications items in " + lib.name);
      pubRow.addEventListener("click", () => {
        bs.libraryFilter = lib.apiPath;
        bs.activeCollectionKey = null;
        bs.activeVirtualScope = "publications";
        bs.activeSavedSearchKey = null;
        bs.userSortedInRecent = false;
        bs.tableDisplayLimit = 200;
        applyCollapseOnNavigate(null);
        triggerSelectRefresh(pubRow);
      });

      const dupIds = typeof plugin.getDuplicateItemIds === "function" ? plugin.getDuplicateItemIds(lib.apiPath) : new Set();
      const dupRow = topScroll.createDiv({ cls: "tzs-tree-row is-collection is-special-row" });
      dupRow.style.paddingLeft = "16px";
      if (bs.activeVirtualScope === "duplicates" && bs.libraryFilter === lib.apiPath) dupRow.addClass("is-active");
      const dupIc = dupRow.createSpan({ cls: "tzs-tree-icon is-dups" });
      applyIcon(dupIc, "copy", "");
      dupRow.createSpan({ cls: "tzs-tree-label", text: "Duplicate Items" });
      dupRow.createSpan({ cls: "tzs-tree-count", text: String(dupIds.size) });
      setObsTip(dupRow, "Duplicate DOI or Title+Year items detected offline (merge inside Zotero Desktop)");
      dupRow.addEventListener("click", () => {
        bs.libraryFilter = lib.apiPath;
        bs.activeCollectionKey = null;
        bs.activeVirtualScope = "duplicates";
        bs.activeSavedSearchKey = null;
        bs.userSortedInRecent = false;
        bs.tableDisplayLimit = 200;
        applyCollapseOnNavigate(null);
        triggerSelectRefresh(dupRow);
      });

      const unfiledCount = libRows.filter((r) => !Array.isArray(r.collectionKeys) || r.collectionKeys.length === 0).length;
      const unfRow = topScroll.createDiv({ cls: "tzs-tree-row is-collection is-special-row" });
      unfRow.style.paddingLeft = "16px";
      if (bs.activeVirtualScope === "unfiled" && bs.libraryFilter === lib.apiPath) unfRow.addClass("is-active");
      const unfIc = unfRow.createSpan({ cls: "tzs-tree-icon is-unfiled" });
      applyIcon(unfIc, "folder-open", "");
      unfRow.createSpan({ cls: "tzs-tree-label", text: "Unfiled Items" });
      unfRow.createSpan({ cls: "tzs-tree-count", text: String(unfiledCount) });
      setObsTip(unfRow, "Items in " + lib.name + " not filed into any collection");
      unfRow.addEventListener("click", () => {
        bs.libraryFilter = lib.apiPath;
        bs.activeCollectionKey = null;
        bs.activeVirtualScope = "unfiled";
        bs.activeSavedSearchKey = null;
        bs.userSortedInRecent = false;
        bs.tableDisplayLimit = 200;
        applyCollapseOnNavigate(null);
        triggerSelectRefresh(unfRow);
      });

      const trashItems = Array.isArray(lib.trashItems) ? lib.trashItems : [];
      const trRow = topScroll.createDiv({ cls: "tzs-tree-row is-collection is-special-row" });
      trRow.style.paddingLeft = "16px";
      if (bs.activeVirtualScope === "trash" && bs.libraryFilter === lib.apiPath) trRow.addClass("is-active");
      const trIc = trRow.createSpan({ cls: "tzs-tree-icon is-trash" });
      applyIcon(trIc, "trash-2", "");
      trRow.createSpan({ cls: "tzs-tree-label", text: "Trash" });
      trRow.createSpan({ cls: "tzs-tree-count", text: String(trashItems.length) });
      setObsTip(trRow, "Read-only snapshot of Zotero Trash (restore or empty inside Zotero Desktop)");
      trRow.addEventListener("click", () => {
        bs.libraryFilter = lib.apiPath;
        bs.activeCollectionKey = null;
        bs.activeVirtualScope = "trash";
        bs.activeSavedSearchKey = null;
        bs.userSortedInRecent = false;
        bs.tableDisplayLimit = 200;
        applyCollapseOnNavigate(null);
        triggerSelectRefresh(trRow);
      });
    }
  };

  for (let i = 0; i < personalLibs.length; i++) {
    renderLibSection(personalLibs[i], false);
  }
  if (groupLibs.length > 0) {
    const groupLibsOpen = s.groupLibsOpen !== false;
    const gHead = topScroll.createDiv({ cls: "tzs-tree-row is-group-header" });
    gHead.createSpan({ cls: "tzs-tree-toggle", text: groupLibsOpen ? "▾" : "▸" });
    const gIcon = gHead.createSpan({ cls: "tzs-tree-icon is-group-lib" });
    applyIcon(gIcon, "users", "");
    gHead.createSpan({ cls: "tzs-tree-label", text: "Group Libraries" });
    gHead.createSpan({ cls: "tzs-tree-count", text: String(groupLibs.length) });
    setObsTip(gHead, (groupLibsOpen ? "Collapse" : "Expand") + " shared Zotero Group Libraries");
    gHead.addEventListener("click", async () => {
      s.groupLibsOpen = !groupLibsOpen;
      await plugin.saveSettings();
      onSelectChange();
    });
    if (groupLibsOpen || colQ) {
      for (let i = 0; i < groupLibs.length; i++) {
        renderLibSection(groupLibs[i], true);
      }
    }
  }
  if (colQ && totalFilteredCols === 0) {
    topScroll.createDiv({ cls: "tzs-muted tzs-col-search-empty", text: 'No collections match "' + colQ + '".' });
  }

  // Quick Views (Collapsible Virtual Scopes — collapsed by default to save space)
  const qvSec = topScroll.createDiv({ cls: "tzs-tree-section" });
  const quickViewsOpen = s.quickViewsOpen === true;
  const quickViews = [
    { id: "unfiled", label: "Unfiled", count: libScopedRows.filter((r) => !r.collectionKeys.length).length, tip: "Filter to items not assigned to any Zotero collection" },
    { id: "with-pdf", label: "With PDFs", count: libScopedRows.filter((r) => r.hasPdf).length, tip: "Filter to items with a linked or stored PDF attachment" },
    { id: "synced", label: "Synced Notes", count: libScopedRows.filter((r) => r.status === "synced").length, tip: "Filter to items with an up-to-date Obsidian Literature Note" },
    { id: "pending", label: "Pending Delta", count: libScopedRows.filter((r) => r.status === "pending").length, tip: "Filter to Literature Notes whose Zotero item or annotations changed since last sync" },
    { id: "local-edits", label: "Local Edits", count: libScopedRows.filter((r) => r.hasLocalEdits).length, tip: "Filter to items with local note, collection, relation, or highlight edits pending Zotero sync" },
    { id: "unimported", label: "Unimported", count: libScopedRows.filter((r) => r.status === "missing").length, tip: "Filter to Zotero items without a local Obsidian Literature Note yet" },
  ];
  const hasActiveQuickView = quickViews.some((q) => q.id === bs.activeVirtualScope);
  const qvHead = qvSec.createDiv({ cls: "tzs-tree-row is-sec-head tzs-qv-toggle-head" });
  qvHead.createSpan({ cls: "tzs-section-label", text: (quickViewsOpen ? "▾ " : "▸ ") + "Quick Views" });
  if (!quickViewsOpen && hasActiveQuickView) {
    qvHead.createSpan({ cls: "tzs-tag-sel-badge", text: "1" });
  }
  setObsTip(qvHead, "Smart virtual filters (Unfiled, With PDFs, Synced Notes, Pending Delta, Local Edits, Unimported)");
  qvHead.addEventListener("click", async () => {
    s.quickViewsOpen = !quickViewsOpen;
    await plugin.saveSettings();
    onSelectChange();
  });
  if (quickViewsOpen) {
    for (let i = 0; i < quickViews.length; i++) {
      const qv = quickViews[i];
      const qRow = qvSec.createDiv({ cls: "tzs-tree-row" });
      if (bs.activeVirtualScope === qv.id) qRow.addClass("is-active");
      if (qv.count === 0) qRow.addClass("is-zero");
      qRow.createSpan({ cls: "tzs-tree-label", text: qv.label });
      setObsTip(qRow, qv.tip);
      qRow.createSpan({ cls: "tzs-tree-count", text: String(qv.count) });
      qRow.addEventListener("click", () => {
        bs.activeVirtualScope = bs.activeVirtualScope === qv.id ? null : qv.id;
        bs.activeCollectionKey = null;
        bs.activeSavedSearchKey = null;
        bs.userSortedInRecent = false;
        bs.tableDisplayLimit = 200;
        triggerSelectRefresh(bs.activeVirtualScope ? qRow : null);
      });
    }
  }

  // Restore scroll position so clicking a collection or Quick View never jumps back to top
  if (savedColScrollTop > 0) {
    topScroll.scrollTop = savedColScrollTop;
    const win = getSafeDoc(topScroll) && getSafeDoc(topScroll).defaultView;
    if (win && typeof win.requestAnimationFrame === "function") {
      win.requestAnimationFrame(() => { topScroll.scrollTop = savedColScrollTop; });
    }
  }

  // Pinned Resizable Bottom Tag Selector (Zotero-style)
  const drawerOpen = s.tagDrawerOpen !== false;
  const tagDrawerPx = Math.max(100, Math.min(380, Number(s.tagDrawerPx) || 170));
  const splitter = splitRoot.createDiv({ cls: "tzs-tag-splitter" });
  if (!drawerOpen) splitter.style.display = "none";
  setObsTip(splitter, "Drag to resize Tags selector · Double-click to reset");

  const tagDrawer = splitRoot.createDiv({ cls: "tzs-tag-drawer" + (drawerOpen ? "" : " is-collapsed") });
  if (drawerOpen) tagDrawer.style.height = tagDrawerPx + "px";

  const bindSplitter = () => {
    const doc = getSafeDoc(splitter);
    if (!doc) return;
    splitter.style.touchAction = "none";
    splitter.addEventListener("dblclick", async () => {
      s.tagDrawerPx = 170;
      tagDrawer.style.height = "170px";
      await plugin.saveSettings();
    });
    splitter.addEventListener("pointerdown", (ev) => {
      if (ev.button != null && ev.button !== 0 && ev.pointerType === "mouse") return;
      ev.preventDefault();
      const pid = ev.pointerId;
      try {
        if (pid != null && typeof splitter.setPointerCapture === "function") splitter.setPointerCapture(pid);
      } catch (_err) {}
      const win = doc.defaultView;
      const startY = ev.clientY;
      const startH = tagDrawer.getBoundingClientRect().height || tagDrawerPx;
      let latestH = startH;
      splitter.addClass("is-dragging");
      const onMove = (mv) => {
        if (pid != null && mv.pointerId != null && mv.pointerId !== pid) return;
        const delta = startY - mv.clientY;
        latestH = Math.max(100, Math.min(380, Math.round(startH + delta)));
        tagDrawer.style.height = latestH + "px";
      };
      const teardown = (commit) => {
        splitter.removeClass("is-dragging");
        try {
          if (pid != null && typeof splitter.releasePointerCapture === "function") splitter.releasePointerCapture(pid);
        } catch (_err) {}
        doc.removeEventListener("pointermove", onMove);
        doc.removeEventListener("pointerup", onUp);
        doc.removeEventListener("pointercancel", onCancel);
        if (win) win.removeEventListener("blur", onCancel);
        if (plugin._activeSplitterCleanups) plugin._activeSplitterCleanups.delete(onCancel);
        if (commit && !plugin._unloaded) {
          s.tagDrawerPx = latestH;
          plugin.saveSettings().catch(() => {});
        }
      };
      const onUp = () => teardown(true);
      const onCancel = () => teardown(false);
      if (!plugin._activeSplitterCleanups) plugin._activeSplitterCleanups = new Set();
      plugin._activeSplitterCleanups.add(onCancel);
      doc.addEventListener("pointermove", onMove);
      doc.addEventListener("pointerup", onUp);
      doc.addEventListener("pointercancel", onCancel);
      if (win) win.addEventListener("blur", onCancel);
    });
  };
  bindSplitter();

  // Tag scope rows: current collection vs all library tags
  const tagScopeMode = s.tagDrawerScope === "all" ? "all" : "collection";
  let tagSourceRows = allRows;
  if (tagScopeMode !== "all") {
    let colSet = null;
    if (bs.activeCollectionKey && bs.libraryFilter !== "all") {
      colSet = core.collectDescendantCollectionKeys(libTrees.get(bs.libraryFilter) || [], bs.activeCollectionKey);
    }
    tagSourceRows = core.filterLibraryRows(allRows, {
      libraryScope: bs.libraryFilter,
      collectionKey: bs.activeCollectionKey,
      collectionKeySet: colSet,
      virtualScope: bs.activeVirtualScope,
    });
  }
  const tagCounts = new Map();
  for (let i = 0; i < tagSourceRows.length; i++) {
    const ts = tagSourceRows[i].tags || [];
    for (let j = 0; j < ts.length; j++) {
      const tk = ts[j];
      tagCounts.set(tk, (tagCounts.get(tk) || 0) + 1);
    }
  }
  bs.activeTags.forEach((activeTag) => {
    if (!tagCounts.has(activeTag)) {
      const low = String(activeTag).toLowerCase();
      let matched = false;
      tagCounts.forEach((_cnt, k) => { if (k.toLowerCase() === low) matched = true; });
      if (!matched) tagCounts.set(activeTag, 0);
    }
  });

  const dHead = tagDrawer.createDiv({ cls: "tzs-tag-drawer-head" });
  const dLeft = dHead.createDiv({ cls: "tzs-tag-drawer-left" });
  dLeft.createSpan({ cls: "tzs-section-label", text: (drawerOpen ? "▾ " : "▸ ") + "Tags (" + tagCounts.size + ")" });
  if (bs.activeTags.size > 0) {
    dLeft.createSpan({ cls: "tzs-tag-sel-badge", text: String(bs.activeTags.size) });
  }
  dLeft.addEventListener("click", async () => {
    s.tagDrawerOpen = !drawerOpen;
    await plugin.saveSettings();
    onSelectChange();
  });
  if (bs.activeTags.size > 0) {
    const clrTagsBtn = dHead.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn tzs-tag-clr-btn", text: "Clear" });
    setObsTip(clrTagsBtn, "Deselect all active tag filters");
    clrTagsBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      bs.activeTags.clear();
      bs.tableDisplayLimit = 200;
      onSelectChange();
    });
  }

  let tagSearchEl = null;
  if (drawerOpen) {
    const listEl = tagDrawer.createDiv({ cls: "tzs-tag-drawer-list" });
    const tq = (bs.tagQuery || "").trim().toLowerCase();
    const sortedTags = Array.from(tagCounts.entries())
      .filter(([name]) => !tq || name.toLowerCase().indexOf(tq) !== -1 || Boolean(findTagKeyInSet(bs.activeTags, name)))
      .sort((a, b) => {
        const aSel = findTagKeyInSet(bs.activeTags, a[0]) ? 1 : 0;
        const bSel = findTagKeyInSet(bs.activeTags, b[0]) ? 1 : 0;
        if (aSel !== bSel) return bSel - aSel;
        return (b[1] - a[1]) || a[0].localeCompare(b[0]);
      })
      .slice(0, 120);

    if (!sortedTags.length) {
      listEl.createDiv({ cls: "tzs-muted tzs-tag-empty", text: tq ? "No matching tags." : "No tags in this view." });
    } else {
      for (let i = 0; i < sortedTags.length; i++) {
        const [tName, tCount] = sortedTags[i];
        const existingKey = findTagKeyInSet(bs.activeTags, tName);
        const chip = listEl.createEl("button", {
          type: "button",
          cls: "tzs-tag-chip tzs-drawer-tag-chip" + (existingKey ? " is-active" : ""),
          text: tName,
        });
        setObsTip(chip, tName + " (" + tCount + " item" + (tCount === 1 ? "" : "s") + ") · Click to toggle AND filter");
        chip.addEventListener("click", () => {
          if (existingKey) bs.activeTags.delete(existingKey);
          else bs.activeTags.add(tName);
          bs.tableDisplayLimit = 200;
          onSelectChange();
        });
      }
    }

    const dFoot = tagDrawer.createDiv({ cls: "tzs-tag-drawer-footer" });
    const fWrap = dFoot.createDiv({ cls: "tzs-tag-filter-wrap" });
    tagSearchEl = fWrap.createEl("input", { cls: "tzs-text-input tzs-tag-filter-input", type: "text" });
    tagSearchEl.placeholder = "Filter Tags";
    tagSearchEl.value = bs.tagQuery || "";
    const tagClrBtn = fWrap.createEl("button", { type: "button", cls: "tzs-search-clear-btn", text: "×" });
    tagClrBtn.toggleClass("is-hidden", !bs.tagQuery);
    setObsTip(tagClrBtn, "Clear tag filter");
    tagClrBtn.addEventListener("click", () => {
      bs.tagQuery = "";
      tagSearchEl.value = "";
      tagClrBtn.addClass("is-hidden");
      plugin._pendingTreeFocus = { role: "tag-search", selStart: 0, selEnd: 0 };
      onSelectChange();
    });
    tagSearchEl.addEventListener("input", () => {
      bs.tagQuery = tagSearchEl.value;
      tagClrBtn.toggleClass("is-hidden", !bs.tagQuery);
      const pos = tagSearchEl.selectionStart;
      clearTimeout(plugin._tagTimer);
      plugin._tagTimer = setTimeout(() => {
        plugin._pendingTreeFocus = { role: "tag-search", selStart: pos, selEnd: pos };
        onSelectChange();
      }, 140);
    });

    const menuBtn = dFoot.createEl("button", { type: "button", cls: "tzs-tag-filter-menu-btn" });
    applyIcon(menuBtn, "filter", "▽");
    setObsTip(menuBtn, "Tag selector scope & options");
    menuBtn.addEventListener("click", (ev) => {
      if (typeof Menu !== "function") return;
      if (typeof plugin.shouldSuppressMenuReopen === "function" && plugin.shouldSuppressMenuReopen(menuBtn)) return;
      const menu = new Menu();
      menu.addItem((mi) => mi.setTitle("Only Tags in Current Collection").setChecked(tagScopeMode !== "all").onClick(async () => {
        s.tagDrawerScope = "collection";
        await plugin.saveSettings();
        onSelectChange();
      }));
      menu.addItem((mi) => mi.setTitle("All Library Tags").setChecked(tagScopeMode === "all").onClick(async () => {
        s.tagDrawerScope = "all";
        await plugin.saveSettings();
        onSelectChange();
      }));
      menu.addSeparator();
      menu.addItem((mi) => mi.setTitle("Deselect All Tags").setIcon("x-circle").setDisabled(bs.activeTags.size === 0).onClick(() => {
        bs.activeTags.clear();
        bs.tableDisplayLimit = 200;
        onSelectChange();
      }));
      menu.addItem((mi) => mi.setTitle("Collapse Tags Pane").setIcon("chevron-down").onClick(async () => {
        s.tagDrawerOpen = false;
        await plugin.saveSettings();
        onSelectChange();
      }));
      plugin.showMenu(menu, ev, menuBtn, { preferAbove: true });
      ev.stopPropagation();
    });
  }

  if (plugin._pendingTreeFocus) {
    const pf = plugin._pendingTreeFocus;
    if (pf.role === "tag-search" && tagSearchEl) {
      plugin._pendingTreeFocus = null;
      tagSearchEl.focus();
      try { tagSearchEl.setSelectionRange(pf.selStart, pf.selEnd); } catch (_err) {}
    } else if (pf.role === "col-search" && colSearchEl) {
      plugin._pendingTreeFocus = null;
      colSearchEl.focus();
      try { colSearchEl.setSelectionRange(pf.selStart, pf.selEnd); } catch (_err) {}
    }
  }
}

function getInspectorStateDefaults() {
  return {
    mode: "details", // "details" | "notes"
    activeSection: "info",
    collapsedSections: {},
    slotFilter: "all",
    originFilter: "all",
    previewOpenAnnKeys: new Set(),
    annLimit: 150,
    notesQuery: "",
    itemNotesCollapsed: false,
    allNotesCollapsed: false,
    allNotesLimit: 25,
    readingNote: null,
    readingReturnMode: "details",
    pendingScrollToSection: null,
    lastMainScrollTop: 0,
    provDrawerOpen: null,
    provFilter: "all",
  };
}

function resolveCitationProvenanceApi(plugin) {
  const g = typeof window !== "undefined" ? window : globalThis;
  const reg = g && g.__researcherSuiteRegistry;
  if (reg && typeof reg.getPlugin === "function") {
    const entry = reg.getPlugin("citation-provenance");
    if (entry) return entry;
  }
  const inst = plugin && plugin.app && plugin.app.plugins && plugin.app.plugins.plugins && plugin.app.plugins.plugins["citation-provenance"];
  if (!inst) return null;
  return {
    auditActiveDraft: (f, o) => (typeof inst.auditActiveDraft === "function" ? inst.auditActiveDraft(f, o) : inst.runAudit(f, o)),
    getLatestState: () => ({
      path: (inst.state && inst.state.path) || null,
      isFolder: Boolean(inst.state && inst.state.isFolder),
      busy: (inst.state && inst.state.busy) || null,
      audit: (inst.state && inst.state.audit) || null,
      shield: (inst.state && inst.state.shield) || null,
      findings: [],
    }),
    jumpToFinding: (row) => (typeof inst.jumpTo === "function" ? inst.jumpTo(row) : undefined),
    openFullView: () => (typeof inst.activateView === "function" ? inst.activateView() : undefined),
  };
}

function renderEmbeddedProvenanceDrawer(plugin, parentEl, state, onRefresh) {
  const pos = (plugin && plugin.settings && plugin.settings.embeddedProvenanceDrawer) || "top";
  if (pos === "off") return null;
  const cpa = resolveCitationProvenanceApi(plugin);
  if (!cpa) return null;

  if (state.provDrawerOpen === null || typeof state.provDrawerOpen !== "boolean") {
    state.provDrawerOpen = Boolean(plugin.settings && plugin.settings.embeddedProvenanceExpanded);
  }
  if (!state.provFilter) state.provFilter = "all";

  const latest = typeof cpa.getLatestState === "function" ? (cpa.getLatestState() || {}) : {};
  const audit = latest.audit || null;
  const summary = audit && audit.summary ? audit.summary : null;
  const score = summary && typeof summary.score === "number" ? summary.score : null;
  const isBusy = Boolean(state.provAuditing || latest.busy);

  const drawer = parentEl.createDiv({ cls: "tzs-prov-drawer" + (state.provDrawerOpen ? " is-open" : "") });
  drawer.dataset.zsec = "provenance";
  drawer.dataset.provPos = pos;

  const head = drawer.createDiv({ cls: "tzs-prov-head" });
  const titleGrp = head.createDiv({ cls: "tzs-zsec-title-grp" });
  const shieldEl = titleGrp.createSpan({ cls: "tzs-prov-icon" });
  applyIcon(shieldEl, "shield-check", "S");
  titleGrp.createSpan({ cls: "tzs-zsec-label tzs-prov-title", text: "Provenance" });

  const shieldSummary = latest.shield && latest.shield.summary ? latest.shield.summary : null;
  const hasRetracted = Boolean(shieldSummary && (shieldSummary.retracted || 0) > 0);
  let statusCls = "is-ready";
  let statusTxt = "STANDBY";
  if (isBusy) {
    statusCls = "is-busy";
    statusTxt = "SCANNING…";
  } else if (hasRetracted) {
    statusCls = "is-bad";
    statusTxt = "RETRACTED";
  } else if (score !== null) {
    statusCls = score >= 85 ? "is-ok" : score >= 60 ? "is-warn" : "is-bad";
    statusTxt = String(score) + "/100";
  }
  titleGrp.createSpan({ cls: "tzs-prov-score " + statusCls, text: statusTxt });

  const acts = head.createDiv({ cls: "tzs-prov-acts" });
  const runSilentAudit = async (ev) => {
    if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
    if (state.provAuditing) return;
    state.provAuditing = true;
    state.provDrawerOpen = true;
    plugin.settings.embeddedProvenanceExpanded = true;
    if (typeof plugin.saveSettings === "function") plugin.saveSettings();
    onRefresh();
    try {
      if (typeof cpa.auditActiveDraft === "function") {
        await cpa.auditActiveDraft(null, { silent: true, quietNotice: true });
      }
    } finally {
      state.provAuditing = false;
      onRefresh();
    }
  };
  const auditBtn = acts.createEl("button", { type: "button", cls: "tzs-prov-icon-btn" });
  applyIcon(auditBtn, "refresh-cw", "R");
  setObsTip(auditBtn, "Audit active Markdown draft inline (no extra pane)");
  auditBtn.addEventListener("click", runSilentAudit);

  const splitBtn = acts.createEl("button", { type: "button", cls: "tzs-prov-icon-btn" });
  applyIcon(splitBtn, "layout-panel-top", "S");
  setObsTip(splitBtn, "Open full Citation Provenance Auditor split pane");
  splitBtn.addEventListener("click", (ev) => {
    ev.stopPropagation();
    if (typeof cpa.openFullView === "function") cpa.openFullView();
  });

  const toggleOpen = () => {
    state.provDrawerOpen = !state.provDrawerOpen;
    plugin.settings.embeddedProvenanceExpanded = state.provDrawerOpen;
    if (typeof plugin.saveSettings === "function") plugin.saveSettings();
    onRefresh();
  };

  const chevBtn = acts.createEl("button", {
    type: "button",
    cls: "tzs-prov-chev-btn",
    text: state.provDrawerOpen ? "▾" : "▸",
  });
  chevBtn.setAttribute("aria-expanded", String(state.provDrawerOpen));
  setObsTip(chevBtn, state.provDrawerOpen ? "Collapse Provenance section" : "Expand Provenance section");
  chevBtn.addEventListener("click", (ev) => {
    ev.stopPropagation();
    toggleOpen();
  });
  head.addEventListener("click", toggleOpen);

  if (!state.provDrawerOpen) return drawer;

  const body = drawer.createDiv({ cls: "tzs-prov-body" });
  if (isBusy) {
    body.createDiv({ cls: "tzs-muted", text: latest.busy || "Auditing quotes and references…" });
    return drawer;
  }
  if (!audit || !summary) {
    body.createDiv({ cls: "tzs-muted", text: "Run an inline audit on your active Markdown draft without leaving Zotero Desk." });
    const btnRow = body.createDiv({ cls: "tzs-prov-foot" });
    const goBtn = btnRow.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn is-primary", text: "Audit Active Draft" });
    goBtn.addEventListener("click", runSilentAudit);
    return drawer;
  }

  const fileLabel = latest.path ? String(latest.path).split("/").pop() : "Active draft";
  const fileRow = body.createDiv({ cls: "tzs-prov-file-row" });
  fileRow.createSpan({ cls: "tzs-prov-file", text: fileLabel });
  fileRow.createSpan({
    cls: "tzs-prov-ratio",
    text: `${summary.quotesChecked || 0}/${summary.quotes || 0} Q`,
  });

  // 10-Segment Illuminated Mini Integrity Bar
  const segMeter = body.createDiv({ cls: "tzs-prov-seg-meter" });
  const litSegs = score === null ? 0 : Math.max(0, Math.min(10, Math.round(score / 10)));
  const meterTone = hasRetracted ? "is-bad" : (score >= 85 ? "is-ok" : score >= 60 ? "is-warn" : "is-bad");
  for (let si = 0; si < 10; si++) {
    segMeter.createSpan({ cls: "tzs-prov-seg" + (si < litSegs ? " is-lit " + meterTone : "") });
  }

  const pageIssues = (summary.wrongPage || 0) + (summary.quotesMissingLocator || 0);
  const totalIssues = (summary.variance || 0) + pageIssues + (summary.unverified || 0) + (summary.missingReferences || 0);

  // Sunken 5-Lamp Hardware LED Annunciator Strip
  const metrics = body.createDiv({ cls: "tzs-prov-metrics is-lamp-grid" });
  for (const [mLbl, mVal, mTone] of [
    ["EXACT", summary.exact || 0, (summary.exact || 0) > 0 ? "is-ok" : "is-dim"],
    ["VAR", summary.variance || 0, (summary.variance || 0) > 0 ? "is-warn" : "is-dim"],
    ["PAGE", pageIssues, pageIssues > 0 ? "is-orange" : "is-ok-quiet"],
    ["UNVER", summary.unverified || 0, (summary.unverified || 0) > 0 ? "is-bad" : "is-ok-quiet"],
    ["MISS", summary.missingReferences || 0, (summary.missingReferences || 0) > 0 ? "is-bad" : "is-ok-quiet"],
  ]) {
    const lamp = metrics.createDiv({ cls: "tzs-prov-lamp " + mTone });
    const lTop = lamp.createDiv({ cls: "tzs-prov-lamp-top" });
    lTop.createSpan({ cls: "tzs-prov-led" });
    lTop.createSpan({ cls: "tzs-prov-lamp-val", text: String(mVal) });
    lamp.createDiv({ cls: "tzs-prov-lamp-lbl", text: mLbl });
  }

  const allFindings = Array.isArray(latest.findings) ? latest.findings : [];
  const isVerifiedFinding = (f) => f && (f.category === "exact" || f.category === "clean" || f.category === "verified");
  const isIssueFinding = (f) => f && !isVerifiedFinding(f);

  const filterRow = body.createDiv({ cls: "tzs-prov-filters" });
  const filters = [
    { id: "all", label: "All (" + allFindings.length + ")" },
    { id: "issues", label: "Issues (" + allFindings.filter(isIssueFinding).length + ")" },
    { id: "verified", label: "Verified (" + allFindings.filter(isVerifiedFinding).length + ")" },
  ];
  for (let i = 0; i < filters.length; i++) {
    const fl = filters[i];
    const fb = filterRow.createEl("button", {
      type: "button",
      cls: "tzs-prov-pill" + (state.provFilter === fl.id ? " is-active" : ""),
      text: fl.label,
    });
    fb.addEventListener("click", () => {
      state.provFilter = fl.id;
      onRefresh();
    });
  }

  const shown = allFindings.filter((f) => {
    if (state.provFilter === "issues") return isIssueFinding(f);
    if (state.provFilter === "verified") return isVerifiedFinding(f);
    return true;
  }).slice(0, 40);

  const list = body.createDiv({ cls: "tzs-prov-list" });
  if (!shown.length) {
    list.createDiv({ cls: "tzs-muted", text: totalIssues === 0 && state.provFilter === "issues" ? "No provenance issues found." : "No findings in this filter." });
  } else {
    for (let i = 0; i < shown.length; i++) {
      const r = shown[i];
      const row = list.createDiv({ cls: "tzs-prov-row is-cat-" + String(r.category || "info") });
      const top = row.createDiv({ cls: "tzs-prov-row-top" });
      if (r.icon) top.createSpan({ cls: "tzs-prov-row-ico", text: r.icon });
      top.createSpan({ cls: "tzs-prov-row-title", text: r.title || r.category || "Finding" });
      if (r.line) top.createSpan({ cls: "tzs-prov-row-line", text: "L" + r.line });
      if (r.citation) row.createDiv({ cls: "tzs-prov-row-cite", text: r.citation });
      if (r.zoteroUrl && /^zotero:\/\/open-pdf\//i.test(r.zoteroUrl)) {
        const pgMatch = /\d+/.exec(String(r.foundPage || r.claimedPage || ""));
        const targetUrl = pgMatch && !/[?&]page=/i.test(r.zoteroUrl)
          ? (r.zoteroUrl + (r.zoteroUrl.includes("?") ? "&" : "?") + "page=" + pgMatch[0])
          : r.zoteroUrl;
        const pdfBtn = top.createEl("button", { type: "button", cls: "tzs-prov-mini-btn", text: "PDF" });
        setObsTip(pdfBtn, "Open PDF in Zotero Desk Reader (split right)");
        pdfBtn.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          const spec = typeof plugin.resolvePdfSpecForPublicApi === "function"
            ? plugin.resolvePdfSpecForPublicApi(targetUrl)
            : null;
          if (spec && typeof plugin.openPdfInReaderTab === "function") {
            await plugin.openPdfInReaderTab(spec, "split-right");
          } else {
            plugin.openZoteroTarget(targetUrl);
          }
        });
      }
      if (r.line && typeof cpa.jumpToFinding === "function") {
        row.addClass("is-clickable");
        row.addEventListener("click", () => cpa.jumpToFinding(r));
      }
    }
  }

  const foot = body.createDiv({ cls: "tzs-prov-foot" });
  const fullBtn = foot.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Full View ↗" });
  fullBtn.addEventListener("click", () => {
    if (typeof cpa.openFullView === "function") cpa.openFullView();
  });
  const nextPos = pos === "top" ? "bottom" : "top";
  const moveBtn = foot.createEl("button", {
    type: "button",
    cls: "tzs-btn tzs-cc-mini-btn",
    text: nextPos === "bottom" ? "Move to Bottom" : "Move to Top",
  });
  moveBtn.addEventListener("click", async () => {
    plugin.settings.embeddedProvenanceDrawer = nextPos;
    if (typeof plugin.saveSettings === "function") await plugin.saveSettings();
    onRefresh();
  });
  return drawer;
}

function destroyInspectorNoteEditor(hostView, flushPlugin) {
  if (!hostView) return;
  if (hostView._noteSaveTimer) {
    clearTimeout(hostView._noteSaveTimer);
    hostView._noteSaveTimer = null;
  }
  if (flushPlugin && hostView._pendingNoteRec && typeof hostView._pendingNoteHtml === "string") {
    const rec = hostView._pendingNoteRec;
    const html = hostView._pendingNoteHtml;
    hostView._pendingNoteRec = null;
    hostView._pendingNoteHtml = null;
    flushPlugin.saveLocalNoteEdit(rec, html).catch(() => {});
  } else {
    hostView._pendingNoteRec = null;
    hostView._pendingNoteHtml = null;
  }
  if (hostView._activeNoteEditor && typeof hostView._activeNoteEditor.destroy === "function") {
    hostView._activeNoteEditor.destroy();
  }
  hostView._activeNoteEditor = null;
  hostView._activeNoteId = null;
  hostView._noteEditorEl = null;
  hostView._noteStatusEl = null;
  if (hostView.editor && hostView.editor.isZoteroHtmlNote) {
    hostView.editor = null;
  }
}

function resolveInspectorReadingNote(plugin, selectedItem, state) {
  const childrenList = selectedItem && Array.isArray(selectedItem.children) ? selectedItem.children : [];
  const activeSubKey = plugin.browserState && plugin.browserState.selectedSubItemKey;
  const activeNoteChild = activeSubKey
    ? childrenList.find((c) => c.id === activeSubKey && c.subType === "note")
    : null;
  let readingNoteObj = state && state.readingNote ? state.readingNote : null;
  let readingFromLegacyChild = false;
  if (!readingNoteObj && activeNoteChild && plugin.settings.noteFullPaneMode !== false) {
    const libScope = selectedItem ? selectedItem.libraryScope : "users/0";
    const keyUp = String(activeNoteChild.key || "").toUpperCase();
    const canonicalId = activeNoteChild.noteId || (keyUp ? (libScope + ":note:" + keyUp) : activeNoteChild.id);
    const noteOverrides = (plugin.localAnnotations && plugin.localAnnotations.noteOverrides) || {};
    const ov = noteOverrides[canonicalId] || null;
    const rawHtml = (ov && typeof ov.html === "string") ? ov.html : (activeNoteChild.rawHtml || activeNoteChild.fullText || "");
    const parts = core.extractNotePreviewParts(rawHtml, 260);
    const dateMod = (ov && ov.dateModified) || activeNoteChild.dateModified || "";
    const mergedTags = (ov && Array.isArray(ov.tags)) ? ov.tags.slice() : (Array.isArray(activeNoteChild.tags) ? activeNoteChild.tags.slice() : []);
    const mergedRel = (ov && Array.isArray(ov.relatedIds)) ? ov.relatedIds.slice() : [];
    const hasOv = Boolean(ov && (typeof ov.html === "string" || Array.isArray(ov.tags) || Array.isArray(ov.relatedIds)));
    readingNoteObj = {
      id: canonicalId,
      key: keyUp,
      libraryScope: libScope,
      parentItemId: selectedItem ? selectedItem.id : "",
      parentTitle: selectedItem ? (selectedItem.title || selectedItem.displayLabel) : "",
      isStandalone: false,
      title: parts.title || activeNoteChild.label || "Zotero Note",
      fullText: parts.fullText || activeNoteChild.fullText || "",
      rawHtml,
      tags: mergedTags,
      relations: (activeNoteChild.relations && typeof activeNoteChild.relations === "object") ? activeNoteChild.relations : {},
      localRelatedIds: mergedRel,
      compactDate: core.formatCompactDate(dateMod),
      selectUri: activeNoteChild.selectUri || activeNoteChild.openUrl || "",
      _localEdited: hasOv,
      _pendingSync: Boolean(ov && ov._pendingSync !== false),
    };
    readingFromLegacyChild = true;
  } else if (readingNoteObj && readingNoteObj.id) {
    const noteOverrides = (plugin.localAnnotations && plugin.localAnnotations.noteOverrides) || {};
    const ov = noteOverrides[readingNoteObj.id] || null;
    if (ov && (typeof ov.html === "string" || Array.isArray(ov.tags) || Array.isArray(ov.relatedIds))) {
      const next = Object.assign({}, readingNoteObj, {
        _localEdited: true,
        _pendingSync: ov._pendingSync !== false,
      });
      if (typeof ov.html === "string") {
        const parts = core.extractNotePreviewParts(ov.html, 260);
        next.title = parts.title || readingNoteObj.title;
        next.fullText = parts.fullText;
        next.rawHtml = ov.html;
      }
      if (Array.isArray(ov.tags)) next.tags = ov.tags.slice();
      if (Array.isArray(ov.relatedIds)) next.localRelatedIds = ov.relatedIds.slice();
      if (ov.dateModified) next.compactDate = core.formatCompactDate(ov.dateModified) || readingNoteObj.compactDate;
      readingNoteObj = next;
    }
  }
  return { readingNoteObj, readingFromLegacyChild };
}

function stripNoteInlineColorMarkup(rawHtml) {
  let prev = "";
  let cur = String(rawHtml || "");
  const ulProp = ["text", "decoration", "color"].join("-");
  const ulRe = new RegExp("(?:border-bottom|" + ulProp + ")\\s*:", "i");
  while (cur !== prev) {
    prev = cur;
    cur = cur
      .replace(/<mark\b[^>]*>([\s\S]*?)<\/mark>/gi, "$1")
      .replace(/<u\b([^>]*)>([\s\S]*?)<\/u>/gi, (full, attrs, inner) => {
        if (/\bdata-tzs-ul-color\s*=/i.test(attrs || "") || ulRe.test(attrs || "")) return inner;
        return full;
      })
      .replace(/<span\b([^>]*)>([\s\S]*?)<\/span>/gi, (full, attrs, inner) => {
        if (/(?:background-color|color)\s*:/i.test(attrs || "") || /\bdata-tzs-(?:fg|hl)-color\s*=/i.test(attrs || "")) return inner;
        return full;
      });
  }
  return cur;
}

function stripNoteTagOnly(rawHtml, mode) {
  let prev = "";
  let cur = String(rawHtml || "");
  const ulProp = ["text", "decoration", "color"].join("-");
  const ulRe = new RegExp("(?:border-bottom|" + ulProp + ")\\s*:", "i");
  while (cur !== prev) {
    prev = cur;
    if (mode === "fg") {
      cur = cur.replace(/<span\b([^>]*)>([\s\S]*?)<\/span>/gi, (full, attrs, inner) => {
        const sm = /\bstyle=["']([^"']*)["']/i.exec(attrs || "");
        const st = sm ? sm[1] : "";
        if (!/(?:^|;)\s*color\s*:/i.test(st)) return full;
        if (/background-color\s*:/i.test(st)) return full;
        return inner;
      });
    } else if (mode === "bg") {
      cur = cur
        .replace(/<mark\b[^>]*>([\s\S]*?)<\/mark>/gi, "$1")
        .replace(/<span\b([^>]*)>([\s\S]*?)<\/span>/gi, (full, attrs, inner) => {
          const sm = /\bstyle=["']([^"']*)["']/i.exec(attrs || "");
          if (!sm || !/background-color\s*:/i.test(sm[1])) return full;
          return inner;
        });
    } else if (mode === "ul") {
      cur = cur.replace(/<u\b([^>]*)>([\s\S]*?)<\/u>/gi, (full, attrs, inner) => {
        if (/\bdata-tzs-ul-color\s*=/i.test(attrs || "") || ulRe.test(attrs || "")) return inner;
        return full;
      });
    }
  }
  return cur;
}

const NOTE_EDITOR_FONTS = [
  { label: "Default (Obsidian)", stack: "" },
  { label: "Inter", stack: '"Inter", system-ui, sans-serif' },
  { label: "Lora", stack: '"Lora", Georgia, serif' },
  { label: "Georgia", stack: "Georgia, Cambria, serif" },
  { label: "Merriweather", stack: '"Merriweather", Georgia, serif' },
  { label: "Roboto Slab", stack: '"Roboto Slab", Georgia, serif' },
  { label: "JetBrains Mono", stack: '"JetBrains Mono", monospace' },
];

function renderEditableZoteroNote(plugin, containerEl, readingNoteObj, options) {
  const opts = options || {};
  const hostView = opts.hostView || null;
  const selectedItem = opts.selectedItem || null;
  const readingFromLegacyChild = Boolean(opts.readingFromLegacyChild);
  const state = opts.state || null;
  const onRefresh = typeof opts.onRefresh === "function" ? opts.onRefresh : () => {};
  const isStandaloneTab = Boolean(opts.isStandaloneTab);

  destroyInspectorNoteEditor(hostView, plugin);
  const full = containerEl.createDiv({ cls: "tzs-note-full-pane" + (isStandaloneTab ? " is-standalone-tab" : "") });
  const fHead = full.createDiv({ cls: "tzs-note-full-head" });
  if (!isStandaloneTab && state) {
    const backLbl = (!readingFromLegacyChild && state.readingReturnMode === "notes") ? "← Back to Notes" : "← Back to Item";
    const backBtn = fHead.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: backLbl });
    backBtn.addEventListener("click", () => {
      destroyInspectorNoteEditor(hostView, plugin);
      state.readingNote = null;
      if (readingFromLegacyChild && plugin.browserState) {
        plugin.browserState.selectedSubItemKey = null;
      } else {
        state.mode = state.readingReturnMode || "notes";
      }
      onRefresh();
      if (typeof plugin.refreshSyncViews === "function") plugin.refreshSyncViews();
    });
  }
  fHead.createSpan({ cls: "tzs-type-pill is-type-csv", text: "NOTE" });
  const exportedMdFile = typeof plugin.findExportedVaultNote === "function" ? plugin.findExportedVaultNote(readingNoteObj.key) : null;
  if (exportedMdFile) {
    const mdBadge = fHead.createEl("button", { type: "button", cls: "tzs-type-pill is-type-md", text: "MD" });
    setObsTip(mdBadge, "Open exported Obsidian note: " + exportedMdFile.path);
    mdBadge.addEventListener("click", (ev) => {
      ev.stopPropagation();
      plugin.openFileInObsidianPane(exportedMdFile, "tab");
    });
  }
  const statusPill = fHead.createSpan({
    cls: "tzs-note-status-pill" + (readingNoteObj._localEdited ? " is-edited" : ""),
    text: readingNoteObj._localEdited ? (readingNoteObj._pendingSync ? "Edited" : "Saved") : "Synced",
  });
  if (readingNoteObj.parentItemId && (isStandaloneTab || !selectedItem || selectedItem.id !== readingNoteObj.parentItemId)) {
    const goItemBtn = fHead.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Go to Item" });
    goItemBtn.addEventListener("click", () => {
      destroyInspectorNoteEditor(hostView, plugin);
      if (state) {
        state.readingNote = null;
        state.mode = "details";
        state.activeSection = "info";
      }
      plugin.showNoteInLibrary(readingNoteObj);
    });
  }

  const noteRecRef = Object.assign({}, readingNoteObj, {
    tags: Array.isArray(readingNoteObj.tags) ? readingNoteObj.tags.slice() : [],
    localRelatedIds: Array.isArray(readingNoteObj.localRelatedIds) ? readingNoteObj.localRelatedIds.slice() : [],
    relations: (readingNoteObj.relations && typeof readingNoteObj.relations === "object") ? readingNoteObj.relations : {},
  });

  let markdownMode = false;
  let revertBtn = null;
  let tagsDrawerOpen = false;
  let relatedDrawerOpen = false;
  let addingTagInline = false;
  let tagInputDraft = "";
  let addingRelInline = false;
  let relInputDraft = "";

  const setStatus = (txt, isEdited) => {
    if (!statusPill || !statusPill.isConnected) return;
    statusPill.textContent = txt;
    statusPill.toggleClass("is-edited", Boolean(isEdited));
  };

  // Compact Zotero-Style Note Editor Formatting Toolbar
  const toolbar = full.createDiv({ cls: "tzs-note-toolbar" });
  const keepSel = (el) => {
    el.addEventListener("mousedown", (ev) => {
      ev.preventDefault();
    });
  };
  const makeTbBtn = (cls, label, tipText, iconName) => {
    const b = toolbar.createEl("button", { type: "button", cls: "tzs-note-tb-btn" + (cls ? " " + cls : "") });
    if (iconName) applyIcon(b, iconName, label || "•");
    else b.textContent = label || "";
    setObsTip(b, tipText);
    keepSel(b);
    return b;
  };

  const palette = plugin.getActivePalette();

  const aaBtn = makeTbBtn("is-note-aa-btn", "Aa", "Format paragraph, heading, list, or inline style");
  const fgBtn = makeTbBtn("", "A", "Text color (9-slot Taxonomy Palette)", "baseline");
  const bgBtn = makeTbBtn("", "H", "Highlight color (9-slot Taxonomy Palette)", "highlighter");
  const ulBtn = makeTbBtn("", "U", "Colored underline (9-slot Taxonomy Palette)", "underline");
  const clrBtn = makeTbBtn("", "C", "Clear colors & highlights from selection", "eraser");
  const linkBtn = makeTbBtn("", "L", "Insert or wrap link (https://, zotero://, obsidian://)", "link");

  toolbar.createSpan({ cls: "tzs-note-tb-spacer" });

  const fontBtn = makeTbBtn("is-note-font-btn", "F", "Note editor font family");
  const obsBtn = makeTbBtn("is-note-obsidian-btn", "◆", "Export & open Zotero note in Obsidian Vault (.md)", "gem");
  const moreBtn = makeTbBtn("", "⋯", "More note actions (New Tab, Pop-Out Window, Markdown, Export…)", "more-horizontal");

  const titleEl = full.createDiv({ cls: "tzs-note-full-title", text: readingNoteObj.title || "Zotero Note" });
  const subParts = [];
  if (readingNoteObj.parentTitle) subParts.push("📄 " + readingNoteObj.parentTitle);
  else if (readingNoteObj.isStandalone) subParts.push("Standalone Note");
  if (readingNoteObj.compactDate) subParts.push(readingNoteObj.compactDate);
  if (subParts.length) full.createDiv({ cls: "tzs-muted tzs-znote-meta-sub", text: subParts.join(" · ") });

  const editorEl = full.createDiv({ cls: "tzs-note-full-body tzs-note-editor" });
  editorEl.setAttribute("contenteditable", "true");
  editorEl.setAttribute("spellcheck", "true");
  editorEl.setAttribute("role", "textbox");
  editorEl.setAttribute("aria-multiline", "true");
  editorEl.setAttribute("aria-label", "Editable Zotero note");
  if (plugin.settings.noteEditorFont) {
    editorEl.style.setProperty("--tzs-note-font", plugin.settings.noteEditorFont);
    editorEl.addClass("has-custom-font");
  }

  const mdArea = full.createEl("textarea", { cls: "tzs-note-md-source is-hidden" });
  mdArea.setAttribute("spellcheck", "true");
  mdArea.setAttribute("aria-label", "Zotero note Markdown source");

  const initialHtml = typeof readingNoteObj.rawHtml === "string" && readingNoteObj.rawHtml.length
    ? readingNoteObj.rawHtml
    : (readingNoteObj.fullText || "");
  mountSanitizedNoteHtml(editorEl, initialHtml, palette);

  const getCurrentHtml = () => {
    if (markdownMode) return core.convertInlineMarkdownToSafeHtml(mdArea.value, palette);
    return adapter.getValue();
  };

  const persistNow = async (htmlVal, optsSave) => {
    if (hostView && hostView._noteSaveTimer) {
      clearTimeout(hostView._noteSaveTimer);
      hostView._noteSaveTimer = null;
    }
    if (hostView) {
      hostView._pendingNoteRec = null;
      hostView._pendingNoteHtml = null;
    }
    const nextHtml = typeof htmlVal === "string" ? htmlVal : getCurrentHtml();
    setStatus("Saving…", true);
    const ok = await plugin.saveLocalNoteEdit(noteRecRef, nextHtml, optsSave && optsSave.extra);
    if (ok) {
      const parts = core.extractNotePreviewParts(nextHtml, 260);
      noteRecRef.rawHtml = nextHtml;
      noteRecRef.fullText = parts.fullText;
      noteRecRef.title = parts.title || noteRecRef.title;
      noteRecRef._localEdited = true;
      if (titleEl && titleEl.isConnected) titleEl.textContent = noteRecRef.title || "Zotero Note";
      if (revertBtn && revertBtn.isConnected) revertBtn.disabled = false;
      setStatus("Saved (local)", true);
      if (optsSave && optsSave.notify) new Notice("Saved Zotero note edit locally.");
    }
    return ok;
  };

  const scheduleSave = (htmlVal) => {
    setStatus("Edited", true);
    if (hostView) {
      hostView._pendingNoteRec = noteRecRef;
      hostView._pendingNoteHtml = htmlVal;
      if (hostView._noteSaveTimer) clearTimeout(hostView._noteSaveTimer);
      hostView._noteSaveTimer = setTimeout(() => {
        hostView._noteSaveTimer = null;
        persistNow(htmlVal).catch(() => {});
      }, 450);
    }
  };

  const adapter = new RichNoteEditorAdapter(editorEl, {
    paletteSlots: palette,
    onDirty: (htmlVal) => scheduleSave(htmlVal),
    onSave: (htmlVal) => { persistNow(htmlVal, { notify: true }).catch(() => {}); },
    onOpenLink: (href) => {
      if (/^zotero:\/\//i.test(href)) plugin.openZoteroTarget(href);
      else {
        const w = typeof activeWindow !== "undefined" ? activeWindow : (typeof window !== "undefined" ? window : null);
        if (w && typeof w.open === "function") w.open(href, "_external");
      }
    },
  });

  mdArea.addEventListener("input", () => {
    scheduleSave(core.convertInlineMarkdownToSafeHtml(mdArea.value, palette));
  });
  mdArea.addEventListener("keydown", (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && String(ev.key || "").toLowerCase() === "s") {
      ev.preventDefault();
      persistNow(core.convertInlineMarkdownToSafeHtml(mdArea.value, palette), { notify: true }).catch(() => {});
    }
  });

  const toggleMarkdownMode = () => {
    if (!markdownMode) {
      mdArea.value = core.convertNoteHtmlToMarkdown(adapter.getValue(), {
        highlightMode: plugin.getActiveHighlightMode(),
        paletteSlots: palette,
      });
      markdownMode = true;
      editorEl.addClass("is-hidden");
      mdArea.removeClass("is-hidden");
      mdArea.focus();
    } else {
      const converted = core.convertInlineMarkdownToSafeHtml(mdArea.value, palette);
      mountSanitizedNoteHtml(editorEl, converted, palette);
      markdownMode = false;
      mdArea.addClass("is-hidden");
      editorEl.removeClass("is-hidden");
      editorEl.focus();
      scheduleSave(converted);
    }
  };

  // Wire toolbar formatting buttons
  const applyWrapTag = (tagName, extraAttrs, stripMode) => {
    if (markdownMode) {
      new Notice("Switch back to Rich Editor to apply toolbar styling.");
      return;
    }
    const sel = adapter.getSelection();
    if (!sel) {
      new Notice("Select text in the note first.");
      return;
    }
    const inner = stripMode ? stripNoteTagOnly(sel, stripMode) : sel;
    adapter.replaceSelection("<" + tagName + (extraAttrs ? " " + extraAttrs : "") + ">" + inner + "</" + tagName + ">");
  };

  aaBtn.addEventListener("click", (ev) => {
    if (plugin.shouldSuppressMenuReopen(aaBtn)) return;
    if (markdownMode) {
      new Notice("Switch back to Rich Editor to use Aa formatting.");
      return;
    }
    const menu = new Menu();
    const curLine = adapter.getCursor("from").line;
    const setBlockPrefix = (pfx) => {
      const txt = adapter.getLine(curLine);
      adapter.setLine(curLine, pfx + txt);
    };
    menu.addItem((it) => it.setTitle("Paragraph").onClick(() => setBlockPrefix("")));
    menu.addItem((it) => it.setTitle("Heading 1").onClick(() => setBlockPrefix("# ")));
    menu.addItem((it) => it.setTitle("Heading 2").onClick(() => setBlockPrefix("## ")));
    menu.addItem((it) => it.setTitle("Heading 3").onClick(() => setBlockPrefix("### ")));
    menu.addItem((it) => it.setTitle("Blockquote").onClick(() => setBlockPrefix("> ")));
    menu.addItem((it) => it.setTitle("Bullet List").onClick(() => {
      const sel = adapter.getSelection() || adapter.getLine(curLine);
      adapter.replaceSelection("<ul><li>" + sel + "</li></ul>");
    }));
    menu.addItem((it) => it.setTitle("Numbered List").onClick(() => {
      const sel = adapter.getSelection() || adapter.getLine(curLine);
      adapter.replaceSelection("<ol><li>" + sel + "</li></ol>");
    }));
    menu.addSeparator();
    menu.addItem((it) => it.setTitle("Bold").onClick(() => applyWrapTag("strong", "")));
    menu.addItem((it) => it.setTitle("Italic").onClick(() => applyWrapTag("em", "")));
    menu.addItem((it) => it.setTitle("Strikethrough").onClick(() => applyWrapTag("s", "")));
    menu.addItem((it) => it.setTitle("Inline Code").onClick(() => applyWrapTag("code", "")));
    plugin.showMenu(menu, ev, aaBtn);
  });

  const openColorMenu = (ev, mode, anchorBtn) => {
    if (plugin.shouldSuppressMenuReopen(anchorBtn)) return;
    const menu = new Menu();
    for (let i = 0; i < palette.length; i++) {
      const sl = palette[i];
      menu.addItem((it) => {
        it.setTitle("● " + sl.name + (sl.label ? " — " + sl.label : "")).onClick(() => {
          const hex = core.normalizeHex(sl.hex, "#FFD400");
          if (mode === "fg") applyWrapTag("span", 'style="color: ' + hex + '"', "fg");
          else if (mode === "bg") applyWrapTag("span", 'style="background-color: ' + hex.toLowerCase() + '80"', "bg");
          else applyWrapTag("u", 'data-tzs-ul-color="' + hex + '" style="border-bottom: 2px solid ' + hex + '"', "ul");
        });
      });
    }
    plugin.showMenu(menu, ev, anchorBtn);
  };
  fgBtn.addEventListener("click", (ev) => openColorMenu(ev, "fg", fgBtn));
  bgBtn.addEventListener("click", (ev) => openColorMenu(ev, "bg", bgBtn));
  ulBtn.addEventListener("click", (ev) => openColorMenu(ev, "ul", ulBtn));

  clrBtn.addEventListener("click", () => {
    if (markdownMode) return;
    const sel = adapter.getSelection();
    if (!sel) {
      new Notice("Select text to clear colors and highlights.");
      return;
    }
    adapter.replaceSelection(stripNoteInlineColorMarkup(sel));
  });

  linkBtn.addEventListener("click", () => {
    if (markdownMode) return;
    const selText = core.stripNoteHtmlToText(adapter.getSelection());
    const modal = new TextPromptModal(plugin.app, {
      heading: "Insert Link",
      desc: "Supports https://, http://, zotero://, and obsidian:// URLs.",
      placeholder: "https://example.org or zotero://open-pdf/...",
      confirmLabel: "Insert Link",
      onSubmit: (rawUrl) => {
        const cleanUrl = rawUrl.trim();
        if (!/^(https?:|zotero:|obsidian:)\/\//i.test(cleanUrl)) {
          new Notice("Enter a valid https://, http://, zotero://, or obsidian:// URL.");
          return;
        }
        const safeUrl = cleanUrl.replace(/"/g, "&quot;");
        const lbl = (selText || cleanUrl).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        adapter.replaceSelection('<a data-tzs-href="' + safeUrl + '" href="' + safeUrl + '">' + lbl + "</a>");
      },
    });
    plugin.openModalInWindow(modal, linkBtn);
  });

  fontBtn.addEventListener("click", (ev) => {
    if (plugin.shouldSuppressMenuReopen(fontBtn)) return;
    const menu = new Menu();
    const curFont = plugin.settings.noteEditorFont || "";
    for (let i = 0; i < NOTE_EDITOR_FONTS.length; i++) {
      const f = NOTE_EDITOR_FONTS[i];
      menu.addItem((it) => {
        it.setTitle(f.label);
        if (typeof it.setChecked === "function") it.setChecked(curFont === f.stack);
        it.onClick(async () => {
          plugin.settings.noteEditorFont = f.stack;
          await plugin.saveSettings();
          if (f.stack) {
            editorEl.style.setProperty("--tzs-note-font", f.stack);
            editorEl.addClass("has-custom-font");
          } else {
            editorEl.style.removeProperty("--tzs-note-font");
            editorEl.removeClass("has-custom-font");
          }
        });
      });
    }
    plugin.showMenu(menu, ev, fontBtn);
  });

  obsBtn.addEventListener("click", () => {
    plugin.exportZoteroNoteToVaultMd(noteRecRef, getCurrentHtml()).catch(() => {});
  });

  moreBtn.addEventListener("click", (ev) => {
    if (plugin.shouldSuppressMenuReopen(moreBtn)) return;
    const menu = new Menu();
    menu.addItem((it) => it.setTitle("Open Note in New Tab").setIcon("file-plus").onClick(() => plugin.openZoteroNoteInPane(noteRecRef, "tab", moreBtn)));
    menu.addItem((it) => it.setTitle("Open Note in Split Right").setIcon("columns-2").onClick(() => plugin.openZoteroNoteInPane(noteRecRef, "split-right", moreBtn)));
    menu.addItem((it) => it.setTitle("Edit in a Separate Window").setIcon("external-link").onClick(() => plugin.openZoteroNoteInPane(noteRecRef, "window", moreBtn)));
    menu.addSeparator();
    menu.addItem((it) => it.setTitle("Show in Library").setIcon("library").onClick(() => plugin.showNoteInLibrary(noteRecRef)));
    if (noteRecRef.parentItemId) {
      const allRows = plugin.getSyncMatrixRows();
      const parentRow = allRows.find((r) => r.id === noteRecRef.parentItemId);
      const pdfChild = parentRow && Array.isArray(parentRow.children)
        ? parentRow.children.find((c) => c.badge && c.badge.kind === "pdf" && !c.badge.isVisualBook) || parentRow.children.find((c) => c.badge && c.badge.kind === "pdf")
        : null;
      if (pdfChild) {
        menu.addItem((it) => it.setTitle("Open Parent Attachment (PDF)").setIcon("file-text").onClick(() => plugin.openAttachmentOrNoteTarget(pdfChild, { paneMode: "tab", sourceEl: moreBtn })));
      }
    }
    menu.addSeparator();
    menu.addItem((it) => it.setTitle(markdownMode ? "Switch to Rich Editor" : "Edit as Markdown").setIcon("code").onClick(() => toggleMarkdownMode()));
    menu.addItem((it) => it.setTitle("Export Current Note to Vault (.md)…").setIcon("download").onClick(() => plugin.exportZoteroNoteToVaultMd(noteRecRef, getCurrentHtml())));
    menu.addSeparator();
    if (noteRecRef.selectUri) {
      menu.addItem((it) => it.setTitle("Copy Zotero Link").setIcon("link").onClick(async () => {
        await copyTextSafe(noteRecRef.selectUri, getSafeDoc(moreBtn));
        new Notice("Copied Zotero note link.");
      }));
    }
    menu.addItem((it) => it.setTitle("Copy with Highlights (Markdown)").setIcon("highlighter").onClick(async () => {
      const md = core.convertNoteHtmlToMarkdown(getCurrentHtml(), {
        highlightMode: plugin.getActiveHighlightMode(),
        paletteSlots: palette,
      });
      await copyTextSafe(md, getSafeDoc(moreBtn));
      new Notice("Copied Zotero note with highlights.");
    }));
    menu.addItem((it) => it.setTitle("Copy Note Text").setIcon("copy").onClick(async () => {
      await copyTextSafe(core.stripNoteHtmlToText(getCurrentHtml()), getSafeDoc(moreBtn));
      new Notice("Copied Zotero note text.");
    }));
    menu.addItem((it) => it.setTitle("Insert with Highlights").setIcon("file-plus-2").onClick(() => {
      const md = core.convertNoteHtmlToMarkdown(getCurrentHtml(), {
        highlightMode: plugin.getActiveHighlightMode(),
        paletteSlots: palette,
      });
      plugin.insertPlainTextIntoActiveNote(md, noteRecRef.title || "Zotero Note");
    }));
    menu.addItem((it) => it.setTitle("Insert into Active Note").setIcon("file-input").onClick(() => {
      plugin.insertPlainTextIntoActiveNote(core.stripNoteHtmlToText(getCurrentHtml()), noteRecRef.title || "Zotero Note");
    }));
    menu.addSeparator();
    menu.addItem((it) => it.setTitle("Push Edit → Zotero").setIcon("upload-cloud").onClick(async () => {
      await persistNow(getCurrentHtml());
      const ok = await plugin.pushLocalNoteEditToZotero(noteRecRef);
      if (ok) {
        setStatus("Synced", false);
        if (revertBtn && revertBtn.isConnected) revertBtn.disabled = true;
      }
    }));
    if (noteRecRef._localEdited) {
      menu.addItem((it) => it.setTitle("Revert Local Edit").setIcon("rotate-ccw").onClick(async () => {
        const ok = await plugin.revertLocalNoteEdit(noteRecRef.id);
        if (ok) {
          destroyInspectorNoteEditor(hostView, null);
          onRefresh();
        }
      }));
    }
    if (noteRecRef.selectUri) {
      menu.addItem((it) => it.setTitle("Open in Zotero Desktop").setIcon("external-link").onClick(() => plugin.openZoteroTarget(noteRecRef.selectUri)));
    }
    plugin.showMenu(menu, ev, moreBtn);
  });

  if (hostView) {
    hostView.editor = adapter;
    hostView._activeNoteEditor = adapter;
    hostView._activeNoteId = readingNoteObj.id;
    hostView._noteEditorEl = editorEl;
    hostView._noteStatusEl = statusPill;
  }
  if (plugin && plugin._pendingFocusNoteId && plugin._pendingFocusNoteId === readingNoteObj.id) {
    plugin._pendingFocusNoteId = null;
    setTimeout(() => {
      if (editorEl && editorEl.isConnected) {
        try { editorEl.focus(); } catch (_err) {}
      }
    }, 35);
  }

  editorEl.addEventListener("contextmenu", (ev) => {
    ev.preventDefault();
    const menu = new Menu();
    const selHtml = adapter.getSelection();
    if (selHtml && selHtml.trim()) {
      menu.addItem((it) => it.setTitle("Copy Selection with Highlights (Markdown)").setIcon("highlighter").onClick(async () => {
        const md = core.convertNoteHtmlToMarkdown(selHtml, {
          highlightMode: plugin.getActiveHighlightMode(),
          paletteSlots: palette,
        });
        await copyTextSafe(md, getSafeDoc(editorEl));
        new Notice("Copied selection with highlights.");
      }));
      menu.addSeparator();
    }
    menu.addItem((it) => it.setTitle("Copy with Highlights (Markdown)").setIcon("highlighter").onClick(async () => {
      const md = core.convertNoteHtmlToMarkdown(getCurrentHtml(), {
        highlightMode: plugin.getActiveHighlightMode(),
        paletteSlots: palette,
      });
      await copyTextSafe(md, getSafeDoc(editorEl));
      new Notice("Copied Zotero note with highlights.");
    }));
    menu.addItem((it) => it.setTitle("Copy Plain Text").setIcon("copy").onClick(async () => {
      await copyTextSafe(core.stripNoteHtmlToText(getCurrentHtml()), getSafeDoc(editorEl));
      new Notice("Copied Zotero note text.");
    }));
    menu.addItem((it) => it.setTitle("Insert with Highlights").setIcon("file-plus-2").onClick(() => {
      const md = core.convertNoteHtmlToMarkdown(getCurrentHtml(), {
        highlightMode: plugin.getActiveHighlightMode(),
        paletteSlots: palette,
      });
      plugin.insertPlainTextIntoActiveNote(md, noteRecRef.title || "Zotero Note");
    }));
    plugin.showMenu(menu, ev, editorEl);
  });

  // Collapsible Zotero Bottom-of-Note Drawers (Tags & Related)
  const footerDrawers = full.createDiv({ cls: "tzs-note-footer-drawers" });
  const tagsRowEl = footerDrawers.createDiv({ cls: "tzs-note-drawer-row" });
  const relatedRowEl = footerDrawers.createDiv({ cls: "tzs-note-drawer-row" });

  const persistMetaPatch = async (extraObj, noticeMsg) => {
    const ok = await plugin.saveLocalNoteEdit(noteRecRef, null, extraObj);
    if (ok) {
      noteRecRef._localEdited = true;
      if (revertBtn && revertBtn.isConnected) revertBtn.disabled = false;
      setStatus("Saved (local)", true);
      if (noticeMsg) new Notice(noticeMsg);
    }
    return ok;
  };

  const renderTagsDrawer = () => {
    tagsRowEl.empty();
    const list = Array.isArray(noteRecRef.tags) ? noteRecRef.tags : [];
    const head = tagsRowEl.createDiv({ cls: "tzs-note-drawer-head" });
    const left = head.createDiv({ cls: "tzs-note-drawer-left" });
    const iconEl = left.createSpan({ cls: "tzs-note-drawer-icon is-tags" });
    applyIcon(iconEl, "tag", "#");
    left.createSpan({ cls: "tzs-note-drawer-title", text: list.length + (list.length === 1 ? " Tag" : " Tags") });

    const acts = head.createDiv({ cls: "tzs-note-drawer-acts" });
    const addBtn = acts.createEl("button", { type: "button", cls: "tzs-note-drawer-act" });
    applyIcon(addBtn, "plus", "+");
    setObsTip(addBtn, "Add tag inline (Enter adds, Esc cancels)");
    const chevBtn = acts.createEl("button", { type: "button", cls: "tzs-note-drawer-act" });
    applyIcon(chevBtn, tagsDrawerOpen ? "chevron-up" : "chevron-down", tagsDrawerOpen ? "▴" : "▾");
    setObsTip(chevBtn, tagsDrawerOpen ? "Collapse tags" : "Expand tags");

    const toggleOpen = () => {
      tagsDrawerOpen = !tagsDrawerOpen;
      renderTagsDrawer();
    };
    left.addEventListener("click", toggleOpen);
    chevBtn.addEventListener("click", (ev) => { ev.stopPropagation(); toggleOpen(); });
    addBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      addingTagInline = true;
      tagsDrawerOpen = true;
      renderTagsDrawer();
    });

    if (addingTagInline) {
      const inlineRow = tagsRowEl.createDiv({ cls: "tzs-note-inline-add-row" });
      const bIcon = inlineRow.createSpan({ cls: "tzs-note-inline-icon is-blue-tag" });
      applyIcon(bIcon, "tag", "#");
      const dlId = "tzs-dl-tags-" + String(noteRecRef.key || "n") + "-" + Math.random().toString(36).slice(2, 7);
      const inp = inlineRow.createEl("input", { type: "text", cls: "tzs-note-inline-input" });
      inp.placeholder = "Add tag (Enter to add, Esc to cancel)";
      inp.value = tagInputDraft;
      inp.setAttribute("list", dlId);
      const dl = inlineRow.createEl("datalist");
      dl.id = dlId;
      const existingLow = new Set(list.map((t) => String(t).toLowerCase()));
      const libTags = typeof plugin.getUniqueLibraryTags === "function" ? plugin.getUniqueLibraryTags(120) : [];
      for (let ti = 0; ti < libTags.length; ti++) {
        if (existingLow.has(libTags[ti].toLowerCase())) continue;
        const opt = dl.createEl("option");
        opt.value = libTags[ti];
      }
      const cancelBtn = inlineRow.createEl("button", { type: "button", cls: "tzs-note-inline-cancel" });
      applyIcon(cancelBtn, "minus-circle", "⊖");
      setObsTip(cancelBtn, "Cancel tag input");
      const closeInline = () => {
        addingTagInline = false;
        tagInputDraft = "";
        renderTagsDrawer();
      };
      cancelBtn.addEventListener("click", (ev) => { ev.stopPropagation(); closeInline(); });
      inp.addEventListener("input", () => { tagInputDraft = inp.value; });
      inp.addEventListener("keydown", async (ev) => {
        if (ev.key === "Escape") {
          ev.preventDefault();
          ev.stopPropagation();
          closeInline();
          return;
        }
        if (ev.key === "Enter") {
          ev.preventDefault();
          ev.stopPropagation();
          const clean = inp.value.trim().replace(/^#+/, "");
          if (!clean) return;
          if (!noteRecRef.tags.includes(clean)) {
            noteRecRef.tags.push(clean);
            tagInputDraft = "";
            await persistMetaPatch({ tags: noteRecRef.tags.slice() }, "Added tag: " + clean);
          } else {
            tagInputDraft = "";
          }
          tagsDrawerOpen = true;
          addingTagInline = true;
          renderTagsDrawer();
        }
      });
      setTimeout(() => { if (inp.isConnected) inp.focus(); }, 0);
    }

    if (tagsDrawerOpen) {
      const body = tagsRowEl.createDiv({ cls: "tzs-note-drawer-body" });
      if (!list.length) {
        body.createSpan({ cls: "tzs-muted", text: "No tags on this note yet." });
      } else {
        for (let i = 0; i < list.length; i++) {
          const tagStr = list[i];
          const chip = body.createSpan({ cls: "tzs-tag-chip tzs-note-tag-chip" });
          const lbl = chip.createSpan({ cls: "tzs-note-tag-lbl", text: "#" + tagStr });
          lbl.addEventListener("click", () => {
            if (plugin.browserState) {
              if (!(plugin.browserState.activeTags instanceof Set)) plugin.browserState.activeTags = new Set();
              plugin.browserState.activeTags.clear();
              plugin.browserState.activeTags.add(tagStr);
              plugin.openCommandCenter("sync");
              plugin.refreshWorkspaceViews();
            }
          });
          const rm = chip.createEl("button", { type: "button", cls: "tzs-note-chip-rm", text: "×" });
          setObsTip(rm, "Remove tag locally");
          rm.addEventListener("click", async (ev) => {
            ev.stopPropagation();
            noteRecRef.tags = noteRecRef.tags.filter((t) => t !== tagStr);
            await persistMetaPatch({ tags: noteRecRef.tags.slice() }, "Removed tag: " + tagStr);
            renderTagsDrawer();
          });
        }
      }
    }
  };

  const renderRelatedDrawer = () => {
    relatedRowEl.empty();
    const allRows = plugin.getSyncMatrixRows();
    const zotRel = core.resolveRelatedItems(noteRecRef, allRows);
    const localIds = new Set(Array.isArray(noteRecRef.localRelatedIds) ? noteRecRef.localRelatedIds : []);
    const seen = new Set();
    const combined = [];
    for (let i = 0; i < zotRel.length; i++) {
      if (!seen.has(zotRel[i].id)) {
        seen.add(zotRel[i].id);
        combined.push({ row: zotRel[i], isLocal: false });
      }
    }
    localIds.forEach((lid) => {
      if (seen.has(lid)) return;
      const hit = allRows.find((r) => r.id === lid);
      if (hit) {
        seen.add(lid);
        combined.push({ row: hit, isLocal: true });
      }
    });

    const head = relatedRowEl.createDiv({ cls: "tzs-note-drawer-head" });
    const left = head.createDiv({ cls: "tzs-note-drawer-left" });
    const iconEl = left.createSpan({ cls: "tzs-note-drawer-icon is-related" });
    applyIcon(iconEl, "link-2", "⇄");
    left.createSpan({ cls: "tzs-note-drawer-title", text: combined.length + " Related" });

    const acts = head.createDiv({ cls: "tzs-note-drawer-acts" });
    const addBtn = acts.createEl("button", { type: "button", cls: "tzs-note-drawer-act" });
    applyIcon(addBtn, "plus", "+");
    setObsTip(addBtn, "Link a related Zotero item inline");
    const chevBtn = acts.createEl("button", { type: "button", cls: "tzs-note-drawer-act" });
    applyIcon(chevBtn, relatedDrawerOpen ? "chevron-up" : "chevron-down", relatedDrawerOpen ? "▴" : "▾");
    setObsTip(chevBtn, relatedDrawerOpen ? "Collapse related items" : "Expand related items");

    const toggleOpen = () => {
      relatedDrawerOpen = !relatedDrawerOpen;
      renderRelatedDrawer();
    };
    left.addEventListener("click", toggleOpen);
    chevBtn.addEventListener("click", (ev) => { ev.stopPropagation(); toggleOpen(); });
    addBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      addingRelInline = true;
      relatedDrawerOpen = true;
      renderRelatedDrawer();
    });

    if (addingRelInline) {
      const inlineRow = relatedRowEl.createDiv({ cls: "tzs-note-inline-add-row" });
      const rIcon = inlineRow.createSpan({ cls: "tzs-note-inline-icon is-blue-tag" });
      applyIcon(rIcon, "link-2", "⇄");
      const dlId = "tzs-dl-rel-" + String(noteRecRef.key || "n") + "-" + Math.random().toString(36).slice(2, 7);
      const inp = inlineRow.createEl("input", { type: "text", cls: "tzs-note-inline-input" });
      inp.placeholder = "Title, author, citekey, or Zotero key (Enter to link)";
      inp.value = relInputDraft;
      inp.setAttribute("list", dlId);
      const dl = inlineRow.createEl("datalist");
      dl.id = dlId;
      for (let ri = 0; ri < Math.min(allRows.length, 150); ri++) {
        const rr = allRows[ri];
        if (!rr || seen.has(rr.id)) continue;
        const opt = dl.createEl("option");
        opt.value = rr.title || rr.citekey || rr.key;
      }
      const cancelBtn = inlineRow.createEl("button", { type: "button", cls: "tzs-note-inline-cancel" });
      applyIcon(cancelBtn, "minus-circle", "⊖");
      setObsTip(cancelBtn, "Cancel related item input");
      const closeInline = () => {
        addingRelInline = false;
        relInputDraft = "";
        renderRelatedDrawer();
      };
      cancelBtn.addEventListener("click", (ev) => { ev.stopPropagation(); closeInline(); });
      inp.addEventListener("input", () => { relInputDraft = inp.value; });
      inp.addEventListener("keydown", async (ev) => {
        if (ev.key === "Escape") {
          ev.preventDefault();
          ev.stopPropagation();
          closeInline();
          return;
        }
        if (ev.key === "Enter") {
          ev.preventDefault();
          ev.stopPropagation();
          const qRaw = inp.value.trim();
          const q = qRaw.toLowerCase();
          if (!q) return;
          const rowsNow = plugin.getSyncMatrixRows();
          const match = rowsNow.find((r) => String(r.key || "").toLowerCase() === q)
            || rowsNow.find((r) => String(r.citekey || "").toLowerCase() === q)
            || rowsNow.find((r) => String(r.title || "").toLowerCase() === q)
            || rowsNow.find((r) => (String(r.title || "") + " " + String(r.creators || "")).toLowerCase().indexOf(q) !== -1);
          if (!match) {
            new Notice("No Zotero item matched \"" + qRaw + "\".");
            return;
          }
          if (!noteRecRef.localRelatedIds.includes(match.id)) {
            noteRecRef.localRelatedIds.push(match.id);
            relInputDraft = "";
            await persistMetaPatch({ relatedIds: noteRecRef.localRelatedIds.slice() }, "Linked related item: " + (match.title || match.key));
          } else {
            relInputDraft = "";
          }
          relatedDrawerOpen = true;
          addingRelInline = true;
          renderRelatedDrawer();
        }
      });
      setTimeout(() => { if (inp.isConnected) inp.focus(); }, 0);
    }

    if (relatedDrawerOpen) {
      const body = relatedRowEl.createDiv({ cls: "tzs-note-drawer-body is-related-list" });
      if (!combined.length) {
        body.createSpan({ cls: "tzs-muted", text: "No related items linked yet." });
      } else {
        for (let i = 0; i < combined.length; i++) {
          const entry = combined[i];
          const itemRow = body.createDiv({ cls: "tzs-note-rel-item" });
          const linkLbl = itemRow.createSpan({
            cls: "tzs-note-rel-title",
            text: (entry.row.title || entry.row.key) + (entry.row.year ? " (" + entry.row.year + ")" : ""),
          });
          linkLbl.addEventListener("click", () => {
            if (plugin.browserState) {
              plugin.browserState.selectedItemId = entry.row.id;
              plugin.browserState.selectedSubItemKey = null;
            }
            plugin.openCommandCenter("sync");
            plugin.refreshWorkspaceViews();
          });
          if (entry.isLocal) {
            const rm = itemRow.createEl("button", { type: "button", cls: "tzs-note-chip-rm", text: "×" });
            setObsTip(rm, "Unlink local related item");
            rm.addEventListener("click", async (ev) => {
              ev.stopPropagation();
              noteRecRef.localRelatedIds = noteRecRef.localRelatedIds.filter((id) => id !== entry.row.id);
              await persistMetaPatch({ relatedIds: noteRecRef.localRelatedIds.slice() }, "Unlinked related item.");
              renderRelatedDrawer();
            });
          }
        }
      }
    }
  };

  renderTagsDrawer();
  renderRelatedDrawer();

  const npActs = full.createDiv({ cls: "tzs-btn-row tzs-note-full-actions" });
  const saveZnBtn = npActs.createEl("button", { type: "button", cls: "tzs-btn is-primary tzs-cc-mini-btn", text: "Save" });
  setObsTip(saveZnBtn, "Save note edit locally (Ctrl/Cmd+S)");
  saveZnBtn.addEventListener("click", () => { persistNow(getCurrentHtml(), { notify: true }).catch(() => {}); });

  revertBtn = npActs.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Revert" });
  revertBtn.disabled = !noteRecRef._localEdited;
  setObsTip(revertBtn, "Discard local note edits and restore Zotero snapshot version");
  revertBtn.addEventListener("click", async () => {
    if (hostView && hostView._noteSaveTimer) {
      clearTimeout(hostView._noteSaveTimer);
      hostView._noteSaveTimer = null;
    }
    if (hostView) {
      hostView._pendingNoteRec = null;
      hostView._pendingNoteHtml = null;
    }
    const ok = await plugin.revertLocalNoteEdit(noteRecRef.id);
    if (ok) {
      destroyInspectorNoteEditor(hostView, null);
      onRefresh();
    }
  });

  const pushZnBtn = npActs.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Push → Zotero" });
  setObsTip(pushZnBtn, "Write edited note back to Zotero via optional Web API v3 PATCH");
  pushZnBtn.addEventListener("click", async () => {
    await persistNow(getCurrentHtml());
    const ok = await plugin.pushLocalNoteEditToZotero(noteRecRef);
    if (ok) {
      setStatus("Synced", false);
      if (revertBtn && revertBtn.isConnected) revertBtn.disabled = true;
    }
  });

  if (readingNoteObj.selectUri) {
    const openZnBtn = npActs.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Open in Zotero" });
    openZnBtn.addEventListener("click", () => plugin.openZoteroTarget(readingNoteObj.selectUri));
  }
  const copyHlZnBtn = npActs.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Copy w/ Highlights" });
  setObsTip(copyHlZnBtn, "Copy full note as Markdown preserving highlights in your active highlight format");
  copyHlZnBtn.addEventListener("click", async () => {
    const md = core.convertNoteHtmlToMarkdown(getCurrentHtml(), {
      highlightMode: plugin.getActiveHighlightMode(),
      paletteSlots: palette,
    });
    await copyTextSafe(md, getSafeDoc(copyHlZnBtn));
    new Notice("Copied Zotero note with highlights.");
  });
  const copyZnBtn = npActs.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Copy Text" });
  copyZnBtn.addEventListener("click", async () => {
    const liveText = core.stripNoteHtmlToText(getCurrentHtml());
    await copyTextSafe(liveText, getSafeDoc(copyZnBtn));
    new Notice("Copied Zotero note text.");
  });
  const insZnBtn = npActs.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Insert into Note" });
  insZnBtn.addEventListener("click", () => {
    const liveText = core.stripNoteHtmlToText(getCurrentHtml());
    plugin.insertPlainTextIntoActiveNote(liveText, noteRecRef.title || "Zotero Note");
  });
}

function formatInspectorApaReference(item) {
  if (!item) return "";
  const creators = String(item.creators || "Unknown author").trim();
  const year = String(item.year || item.date || "n.d.").trim();
  const title = String(item.title || item.displayLabel || "Untitled").trim().replace(/\.+$/, "");
  const pub = String(item.publicationTitle || item.publisher || "").trim();
  const volIss = item.volume
    ? `${item.volume}${item.issue ? "(" + item.issue + ")" : ""}`
    : "";
  const pages = item.pages ? String(item.pages).trim() : "";
  const tailParts = [pub, volIss, pages].filter(Boolean);
  const doiRaw = String(item.doi || "").trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
  const link = doiRaw ? `https://doi.org/${doiRaw}` : (item.url ? String(item.url).trim() : "");
  return [
    `${creators} (${year}).`,
    `${title}.`,
    tailParts.length ? `${tailParts.join(", ")}.` : "",
    link,
  ].filter(Boolean).join(" ");
}

function renderItemInspectorBody(plugin, hostEl, selectedItem, state, onRefresh, hostView) {
  if (!state.collapsedSections || typeof state.collapsedSections !== "object") state.collapsedSections = {};
  if (!state.previewOpenAnnKeys) state.previewOpenAnnKeys = new Set();
  if (!state.mode) state.mode = "details";
  if (!state.activeSection) state.activeSection = "info";
  if (!state.annLimit) state.annLimit = 150;
  if (!state.allNotesLimit) state.allNotesLimit = 25;
  if (typeof state.notesQuery !== "string") state.notesQuery = "";
  const curItemId = selectedItem ? selectedItem.id : "";
  const prevScrollEl = hostEl.querySelector(".tzs-inspector-main");
  if (prevScrollEl && state._lastInspItemId === curItemId) {
    state.lastMainScrollTop = prevScrollEl.scrollTop;
  } else if (state._lastInspItemId !== curItemId) {
    state._lastInspItemId = curItemId;
    state.lastMainScrollTop = 0;
  }
  const savedInspScrollTop = Number(state.lastMainScrollTop) || 0;

  hostEl.addClass("tzs-inspector-host");
  const shell = hostEl.createDiv({ cls: "tzs-inspector-shell" });
  const mainCol = shell.createDiv({ cls: "tzs-inspector-main" });
  const rail = shell.createDiv({ cls: "tzs-sidenav-rail" });

  const itemAnns = selectedItem ? plugin.getAnnotationsForItem(selectedItem.libraryScope, selectedItem.key) : [];
  const childrenList = selectedItem && Array.isArray(selectedItem.children) ? selectedItem.children : [];
  const attChildren = childrenList.filter((c) => c.subType !== "note");
  const activeSubKey = plugin.browserState && plugin.browserState.selectedSubItemKey;
  const allNotes = plugin.getAllZoteroNotes();
  const itemNotes = selectedItem ? allNotes.filter((n) => n.parentItemId === selectedItem.id) : [];
  const itemVaultMdNotes = childrenList.filter((c) => c.subType === "vault" && c.badge && c.badge.kind === "md" && c.vaultPath);
  const totalItemNotes = itemNotes.length + itemVaultMdNotes.length;
  const allRows = selectedItem ? plugin.getSyncMatrixRows() : [];
  const relatedRows = selectedItem ? core.resolveRelatedItems(selectedItem, allRows) : [];
  const colCount = selectedItem && Array.isArray(selectedItem.collectionNames) ? selectedItem.collectionNames.length : 0;
  const tagCount = selectedItem && Array.isArray(selectedItem.tags) ? selectedItem.tags.length : 0;

  // Determine whether Full-Pane Note Reader should display
  const resolved = resolveInspectorReadingNote(plugin, selectedItem, state);
  const readingNoteObj = resolved.readingNoteObj;
  const readingFromLegacyChild = resolved.readingFromLegacyChild;
  if (!readingNoteObj && hostView) {
    destroyInspectorNoteEditor(hostView, plugin);
  }

  // Right-Edge Vertical Sidenav Icon Rail (matching Zotero 7/8/10 + micro count pips)
  const railButtons = new Map();
  const sectionSpecs = [
    { id: "info", icon: "info", cls: "is-rail-info", tip: "Info", count: 0 },
    { id: "abstract", icon: "align-left", cls: "is-rail-abstract", tip: "Abstract", count: 0 },
    { id: "attachments", icon: "paperclip", cls: "is-rail-attachments", tip: "Attachments (" + attChildren.length + ")", count: attChildren.length },
    { id: "collections", icon: "library", cls: "is-rail-collections", tip: "Libraries & Collections (" + colCount + ")", count: colCount },
    { id: "tags", icon: "tag", cls: "is-rail-tags", tip: "Tags (" + tagCount + ")", count: tagCount },
    { id: "related", icon: "link-2", cls: "is-rail-related", tip: "Related (" + relatedRows.length + ")", count: relatedRows.length },
    { id: "annotations", icon: "highlighter", cls: "is-rail-annotations", tip: "Annotations (" + itemAnns.length + ")", count: itemAnns.length },
  ];

  const syncRailActive = (activeId) => {
    railButtons.forEach((btn, id) => {
      btn.toggleClass("is-active", id === activeId);
    });
  };

  const appendRailPip = (btn, n) => {
    if (!n || n <= 0) return;
    btn.createSpan({ cls: "tzs-rail-pip", text: n > 99 ? "99+" : String(n) });
  };

  for (let i = 0; i < sectionSpecs.length; i++) {
    const sp = sectionSpecs[i];
    const rb = rail.createEl("button", { type: "button", cls: "tzs-sidenav-btn " + sp.cls });
    applyIcon(rb, sp.icon, sp.tip[0]);
    appendRailPip(rb, sp.count);
    setObsTip(rb, sp.tip);
    if (state.mode === "details" && !readingNoteObj && state.activeSection === sp.id) rb.addClass("is-active");
    rb.addEventListener("click", () => {
      destroyInspectorNoteEditor(hostView, plugin);
      state.mode = "details";
      state.readingNote = null;
      state.activeSection = sp.id;
      state.collapsedSections[sp.id] = false;
      state.pendingScrollToSection = sp.id;
      if (plugin.browserState) plugin.browserState.selectedSubItemKey = null;
      onRefresh();
      if (typeof plugin.refreshSyncViews === "function") plugin.refreshSyncViews();
    });
    railButtons.set(sp.id, rb);
  }

  rail.createDiv({ cls: "tzs-sidenav-sep" });

  const notesRailBtn = rail.createEl("button", { type: "button", cls: "tzs-sidenav-btn is-rail-notes" });
  applyIcon(notesRailBtn, "sticky-note", "N");
  appendRailPip(notesRailBtn, totalItemNotes);
  setObsTip(notesRailBtn, "Notes — Item Notes (" + totalItemNotes + ") & All Notes (" + allNotes.length + ")");
  if (state.mode === "notes" || Boolean(readingNoteObj)) notesRailBtn.addClass("is-active");
  notesRailBtn.addEventListener("click", () => {
    destroyInspectorNoteEditor(hostView, plugin);
    if (state.mode === "notes" && !state.readingNote) {
      state.mode = "details";
    } else {
      state.mode = "notes";
    }
    state.readingNote = null;
    if (plugin.browserState) plugin.browserState.selectedSubItemKey = null;
    onRefresh();
    if (typeof plugin.refreshSyncViews === "function") plugin.refreshSyncViews();
  });
  railButtons.set("notes", notesRailBtn);

  const installedCompanions = core.getInstalledSuiteCompanions(
    plugin.app && plugin.app.plugins && plugin.app.plugins.plugins
  );
  if (installedCompanions.length > 0) {
    rail.createDiv({ cls: "tzs-sidenav-sep" });
    for (let i = 0; i < installedCompanions.length; i++) {
      const comp = installedCompanions[i];
      const cb = rail.createEl("button", { type: "button", cls: "tzs-sidenav-btn " + comp.railCls });
      cb.dataset.suiteTarget = comp.target;
      const useEmbeddedProv = comp.target === "citation-provenance" && ((plugin.settings && plugin.settings.embeddedProvenanceDrawer) || "top") !== "off";
      if (useEmbeddedProv) {
        const isProvOpen = state.provDrawerOpen !== null ? Boolean(state.provDrawerOpen) : Boolean(plugin.settings && plugin.settings.embeddedProvenanceExpanded);
        if (isProvOpen) cb.addClass("is-active");
        const provTip = "L4 · Citation Provenance Auditor — click to toggle embedded drawer (Shift+click for split pane)";
        cb.setAttribute("aria-label", provTip);
        applyIcon(cb, comp.icon, comp.label[0]);
        setObsTip(cb, provTip);
        cb.addEventListener("click", (ev) => {
          if (ev && ev.shiftKey) {
            plugin.openSuiteCompanion(comp.target, selectedItem, cb);
            return;
          }
          destroyInspectorNoteEditor(hostView, plugin);
          const cur = state.provDrawerOpen !== null ? Boolean(state.provDrawerOpen) : Boolean(plugin.settings && plugin.settings.embeddedProvenanceExpanded);
          state.provDrawerOpen = !cur;
          plugin.settings.embeddedProvenanceExpanded = state.provDrawerOpen;
          if (typeof plugin.saveSettings === "function") plugin.saveSettings();
          state.mode = "details";
          state.readingNote = null;
          onRefresh();
        });
      } else {
        cb.setAttribute("aria-label", comp.tip);
        applyIcon(cb, comp.icon, comp.label[0]);
        setObsTip(cb, comp.tip);
        cb.addEventListener("click", () => plugin.openSuiteCompanion(comp.target, selectedItem, cb));
      }
    }
  }

  // 1. Full-Pane Editable Rich-HTML Zotero Note Editor (works for Item Notes & All Notes while keeping rail pinned)
  if (readingNoteObj) {
    renderEditableZoteroNote(plugin, mainCol, readingNoteObj, {
      hostView,
      selectedItem,
      readingFromLegacyChild,
      state,
      onRefresh,
      isStandaloneTab: false,
    });
    return;
  }

  // 2. Dedicated Zotero Notes Pane (Item Notes + All Notes + Search Notes)
  if (state.mode === "notes") {
    const searchWrap = mainCol.createDiv({ cls: "tzs-notes-search-wrap" });
    const sIcon = searchWrap.createSpan({ cls: "tzs-notes-search-icon" });
    applyIcon(sIcon, "search", "?");
    const sInput = searchWrap.createEl("input", { type: "text", cls: "tzs-notes-search-input" });
    sInput.placeholder = "Search Notes";
    sInput.value = state.notesQuery || "";
    const clrBtn = searchWrap.createEl("button", { type: "button", cls: "tzs-notes-search-clear", text: "×" });
    clrBtn.toggleClass("is-hidden", !state.notesQuery);
    setObsTip(clrBtn, "Clear notes search");

    const notesListHost = mainCol.createDiv({ cls: "tzs-notes-list-host" });

    const openNoteContextMenu = (ev, noteRec) => {
      const srcEl = ev && (ev.currentTarget || ev.target) || mainCol;
      const menu = new Menu();
      menu.addItem((item) => {
        item.setTitle("Read Full Note").setIcon("book-open").onClick(() => {
          state.readingNote = noteRec;
          state.readingReturnMode = "notes";
          onRefresh();
        });
      });
      menu.addItem((item) => {
        item.setTitle("Open Note in New Tab").setIcon("file-plus").onClick(() => plugin.openZoteroNoteInPane(noteRec, "tab", srcEl));
      });
      menu.addItem((item) => {
        item.setTitle("Open Note in Split Right").setIcon("columns-2").onClick(() => plugin.openZoteroNoteInPane(noteRec, "split-right", srcEl));
      });
      menu.addItem((item) => {
        item.setTitle("Edit in a Separate Window").setIcon("external-link").onClick(() => plugin.openZoteroNoteInPane(noteRec, "window", srcEl));
      });
      menu.addSeparator();
      menu.addItem((item) => {
        item.setTitle("Export to Vault (.md)").setIcon("download").onClick(() => plugin.exportZoteroNoteToVaultMd(noteRec, noteRec.rawHtml || noteRec.fullText || ""));
      });
      menu.addItem((item) => {
        item.setTitle("Copy with Highlights (Markdown)").setIcon("highlighter").onClick(async () => {
          const md = core.convertNoteHtmlToMarkdown(noteRec.rawHtml || noteRec.fullText || "", {
            highlightMode: plugin.getActiveHighlightMode(),
            paletteSlots: plugin.getActivePalette(),
          });
          await copyTextSafe(md, getSafeDoc(mainCol));
          new Notice("Copied Zotero note with highlights.");
        });
      });
      menu.addItem((item) => {
        item.setTitle("Copy Note Text").setIcon("copy").onClick(async () => {
          await copyTextSafe(noteRec.fullText || "", getSafeDoc(mainCol));
          new Notice("Copied Zotero note text.");
        });
      });
      menu.addItem((item) => {
        item.setTitle("Insert into Active Note").setIcon("file-plus").onClick(() => {
          plugin.insertPlainTextIntoActiveNote(noteRec.fullText || "", noteRec.title || "Zotero Note");
        });
      });
      if (!noteRec.isStandalone && noteRec.parentItemId) {
        menu.addItem((item) => {
          item.setTitle("Jump to Parent Item").setIcon("arrow-up-right").onClick(() => {
            if (plugin.browserState) {
              plugin.browserState.selectedItemId = noteRec.parentItemId;
              plugin.browserState.selectedSubItemKey = null;
            }
            state.readingNote = null;
            state.mode = "details";
            state.activeSection = "info";
            plugin.refreshWorkspaceViews();
          });
        });
      }
      if (noteRec.selectUri) {
        menu.addSeparator();
        menu.addItem((item) => {
          item.setTitle("Open in Zotero").setIcon("external-link").onClick(() => plugin.openZoteroTarget(noteRec.selectUri));
        });
      }
      plugin.showMenu(menu, ev, null);
    };

    const renderNoteCard = (parentEl, noteRec) => {
      const card = parentEl.createDiv({ cls: "tzs-znote-card" });
      if (noteRec.isStandalone) card.addClass("is-standalone");
      const topRow = card.createDiv({ cls: "tzs-znote-parent" });
      const pIcon = topRow.createSpan({ cls: "tzs-znote-parent-icon" });
      applyIcon(pIcon, noteRec.isStandalone ? "sticky-note" : "file-text", "•");
      topRow.createSpan({
        cls: "tzs-znote-parent-label",
        text: noteRec.isStandalone ? (noteRec.libraryName || "Standalone Note") : (noteRec.parentTitle || noteRec.parentKey),
      });
      card.createDiv({ cls: "tzs-znote-title", text: noteRec.title || "(Untitled Note)" });
      if (noteRec.snippet) card.createDiv({ cls: "tzs-znote-snippet", text: noteRec.snippet });
      if (noteRec.compactDate || noteRec._localEdited) {
        const metaRow = card.createDiv({ cls: "tzs-znote-meta-row" });
        if (noteRec._localEdited) metaRow.createSpan({ cls: "tzs-note-status-pill is-edited is-inline-pill", text: "Edited" });
        if (noteRec.compactDate) metaRow.createSpan({ cls: "tzs-znote-date", text: noteRec.compactDate });
      }
      card.addEventListener("click", () => {
        if (noteRec.parentItemId && typeof plugin.recordRecentlyRead === "function") {
          plugin.recordRecentlyRead(noteRec.parentItemId);
        }
        state.readingNote = noteRec;
        state.readingReturnMode = "notes";
        onRefresh();
        if (typeof plugin.refreshSyncViews === "function") plugin.refreshSyncViews();
      });
      card.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        openNoteContextMenu(ev, noteRec);
      });
    };

    const renderVaultMdCard = (parentEl, ch) => {
      const f = plugin.app.vault.getAbstractFileByPath(ch.vaultPath);
      const liveFile = f instanceof TFile ? f : null;
      const lastSlash = String(ch.vaultPath || "").lastIndexOf("/");
      const folder = lastSlash > 0 ? ch.vaultPath.slice(0, lastSlash) : "";
      const roleLabel = ch.isExportedNote ? "Exported Zotero Note" : "Obsidian Literature Note";

      const card = parentEl.createDiv({ cls: "tzs-znote-card is-vault-md" });
      const topRow = card.createDiv({ cls: "tzs-znote-parent" });
      topRow.createSpan({ cls: "tzs-type-pill is-type-md", text: "MD" });
      topRow.createSpan({
        cls: "tzs-znote-parent-label",
        text: roleLabel + (folder ? " · " + folder : ""),
      });
      card.createDiv({
        cls: "tzs-znote-title",
        text: liveFile ? liveFile.basename : String(ch.label || "").replace(/\.md$/i, ""),
      });
      if (liveFile && liveFile.stat && liveFile.stat.mtime) {
        const metaRow = card.createDiv({ cls: "tzs-znote-meta-row" });
        metaRow.createSpan({
          cls: "tzs-znote-date",
          text: core.formatCompactDate(new Date(liveFile.stat.mtime).toISOString()),
        });
      }
      card.addEventListener("click", async () => {
        const target = plugin.app.vault.getAbstractFileByPath(ch.vaultPath);
        if (target instanceof TFile) await plugin.openFileInObsidianPane(target, "tab", card);
      });
      card.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (typeof Menu !== "function") return;
        const menu = new Menu();
        const openMode = (mode) => async () => {
          const target = plugin.app.vault.getAbstractFileByPath(ch.vaultPath);
          if (target instanceof TFile) await plugin.openFileInObsidianPane(target, mode, card);
        };
        menu.addItem((mi) => mi.setTitle("Open in New Tab").setIcon("file-text").onClick(openMode("tab")));
        menu.addItem((mi) => mi.setTitle("Split Right").setIcon("split-square-horizontal").onClick(openMode("split-right")));
        menu.addItem((mi) => mi.setTitle("Split Down (Lower Pane)").setIcon("split-square-vertical").onClick(openMode("split-down")));
        menu.addItem((mi) => mi.setTitle("New Window").setIcon("external-link").onClick(openMode("window")));
        if (ch.isLiteratureNote && selectedItem) {
          menu.addSeparator();
          menu.addItem((mi) => mi.setTitle("Re-Sync Literature Note").setIcon("refresh-cw").onClick(() => plugin.syncItem(selectedItem.libraryScope, selectedItem.key)));
        }
        menu.addSeparator();
        menu.addItem((mi) => mi.setTitle("Copy Vault Path").setIcon("copy").onClick(async () => {
          await copyTextSafe(ch.vaultPath || "", getSafeDoc(mainCol));
          new Notice("Copied vault path.");
        }));
        plugin.showMenu(menu, ev, null);
      });
    };

    const renderNotesLists = () => {
      notesListHost.empty();
      const q = state.notesQuery || "";
      const qLow = q.trim().toLowerCase();
      const filteredItemNotes = core.filterNotesList(itemNotes, q);
      const filteredVaultMdNotes = !qLow
        ? itemVaultMdNotes
        : itemVaultMdNotes.filter((ch) => {
            const hay = [
              ch.label || "",
              ch.vaultPath || "",
              selectedItem ? (selectedItem.title || "") : "",
              selectedItem ? (selectedItem.citekey || "") : "",
              "md obsidian literature note",
            ].join(" ").toLowerCase();
            return hay.indexOf(qLow) !== -1;
          });
      const filteredAllNotes = core.filterNotesList(allNotes, q);

      if (selectedItem) {
        const iSec = notesListHost.createDiv({ cls: "tzs-zsec" });
        const iHead = iSec.createDiv({ cls: "tzs-zsec-head" });
        const iTitleGrp = iHead.createDiv({ cls: "tzs-zsec-title-grp" });
        const iIcon = iTitleGrp.createSpan({ cls: "tzs-zsec-icon is-rail-notes" });
        applyIcon(iIcon, "sticky-note", "N");
        iTitleGrp.createSpan({ cls: "tzs-zsec-label", text: "Item Notes" });
        iTitleGrp.createSpan({ cls: "tzs-zsec-count", text: String(filteredVaultMdNotes.length + filteredItemNotes.length) });
        const iActs = iHead.createDiv({ cls: "tzs-zsec-acts" });
        const canEditScope = plugin.isLibraryScopeEditable(selectedItem.libraryScope);
        const addChildBtn = iActs.createEl("button", { type: "button", cls: "tzs-zsec-icon-btn", text: "+" });
        addChildBtn.disabled = !canEditScope;
        setObsTip(addChildBtn, canEditScope ? "Add subordinate Zotero child note under this item" : "Read-only group library");
        addChildBtn.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          if (!canEditScope) return;
          await plugin.createChildNoteForItem(selectedItem.libraryScope, selectedItem.key, { sourceEl: addChildBtn });
        });
        const iChev = iActs.createSpan({ cls: "tzs-zsec-chev", text: state.itemNotesCollapsed ? "▸" : "▾" });
        iHead.addEventListener("click", () => {
          state.itemNotesCollapsed = !state.itemNotesCollapsed;
          renderNotesLists();
        });
        if (!state.itemNotesCollapsed) {
          const iBody = iSec.createDiv({ cls: "tzs-zsec-body tzs-notes-card-stack" });
          if (!selectedItem.notePath && !q.trim()) {
            const impBtn = iBody.createEl("button", {
              type: "button",
              cls: "tzs-btn tzs-cc-mini-btn tzs-znote-lit-link is-import-lit",
              text: "+ Import Obsidian Literature Note (.md)",
            });
            impBtn.addEventListener("click", async () => {
              await plugin.syncItem(selectedItem.libraryScope, selectedItem.key, { revealInDesk: true });
            });
          }
          for (let i = 0; i < filteredVaultMdNotes.length; i++) renderVaultMdCard(iBody, filteredVaultMdNotes[i]);
          for (let i = 0; i < filteredItemNotes.length; i++) renderNoteCard(iBody, filteredItemNotes[i]);
          if (filteredVaultMdNotes.length === 0 && filteredItemNotes.length === 0) {
            iBody.createDiv({ cls: "tzs-empty", text: q.trim() ? "No item notes match your search." : "No Zotero notes on this item." });
          }
        }
        iChev.setAttribute("aria-hidden", "true");
      }

      const aSec = notesListHost.createDiv({ cls: "tzs-zsec" });
      const aHead = aSec.createDiv({ cls: "tzs-zsec-head" });
      const aTitleGrp = aHead.createDiv({ cls: "tzs-zsec-title-grp" });
      const aIcon = aTitleGrp.createSpan({ cls: "tzs-zsec-icon is-rail-notes" });
      applyIcon(aIcon, "sticky-note", "N");
      aTitleGrp.createSpan({ cls: "tzs-zsec-label", text: "All Notes" });
      aTitleGrp.createSpan({ cls: "tzs-zsec-count", text: String(filteredAllNotes.length) });
      const aActs = aHead.createDiv({ cls: "tzs-zsec-acts" });
      const openDeskBtn = aActs.createEl("button", { type: "button", cls: "tzs-zsec-icon-btn", text: "+" });
      setObsTip(openDeskBtn, "Open Zotero Desk");
      openDeskBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        plugin.openCommandCenter("sync");
      });
      aActs.createSpan({ cls: "tzs-zsec-chev", text: state.allNotesCollapsed ? "▸" : "▾" });
      aHead.addEventListener("click", () => {
        state.allNotesCollapsed = !state.allNotesCollapsed;
        renderNotesLists();
      });

      if (!state.allNotesCollapsed) {
        const aBody = aSec.createDiv({ cls: "tzs-zsec-body tzs-notes-card-stack" });
        if (!filteredAllNotes.length) {
          aBody.createDiv({ cls: "tzs-empty", text: q.trim() ? "No notes match \"" + q.trim() + "\"." : "No Zotero notes indexed yet. Run Sync Now in Zotero Desk." });
        } else {
          const shown = Math.min(filteredAllNotes.length, Math.max(25, state.allNotesLimit || 25));
          for (let i = 0; i < shown; i++) renderNoteCard(aBody, filteredAllNotes[i]);
          if (filteredAllNotes.length > shown) {
            const rem = filteredAllNotes.length - shown;
            const moreBtn = aBody.createEl("button", {
              type: "button",
              cls: "tzs-notes-more-btn",
              text: rem + " more…",
            });
            moreBtn.addEventListener("click", () => {
              state.allNotesLimit = shown + 50;
              renderNotesLists();
            });
          }
        }
      }
    };

    sInput.addEventListener("input", () => {
      state.notesQuery = sInput.value;
      state.allNotesLimit = 25;
      clrBtn.toggleClass("is-hidden", !state.notesQuery);
      renderNotesLists();
    });
    clrBtn.addEventListener("click", () => {
      state.notesQuery = "";
      sInput.value = "";
      clrBtn.addClass("is-hidden");
      renderNotesLists();
      sInput.focus();
    });
    renderNotesLists();
    return;
  }

  // 3. Empty State in Details Mode
  const provDrawerPos = (plugin.settings && plugin.settings.embeddedProvenanceDrawer) || "top";
  if (provDrawerPos === "top") {
    renderEmbeddedProvenanceDrawer(plugin, mainCol, state, onRefresh);
  }
  if (!selectedItem) {
    const sbCard = mainCol.createDiv({ cls: "tzs-insp-standby" });
    const sbHead = sbCard.createDiv({ cls: "tzs-insp-standby-head" });
    sbHead.createSpan({ cls: "tzs-insp-standby-led" });
    sbHead.createSpan({ cls: "tzs-insp-standby-kicker", text: "ZOTERO INSPECTOR STANDBY · L0 LIVE BRIDGE" });
    sbCard.createDiv({
      cls: "tzs-insp-standby-copy",
      text: "Select any item row in Zotero Desk — or open a synced Literature Note — to inspect bibliographic telemetry, PDF highlights, 2-way notes, and citation provenance.",
    });
    const sbActs = sbCard.createDiv({ cls: "tzs-insp-standby-acts" });
    const browseBtn = sbActs.createEl("button", { type: "button", cls: "tzs-keypad-btn is-note", text: "Browse Notes (" + allNotes.length + ")" });
    browseBtn.addEventListener("click", () => {
      state.mode = "notes";
      onRefresh();
    });
    const openDeskBtn = sbActs.createEl("button", { type: "button", cls: "tzs-keypad-btn is-pdf", text: "Open Zotero Desk" });
    openDeskBtn.addEventListener("click", () => plugin.openCommandCenter("sync", undefined, openDeskBtn));
    if (provDrawerPos === "bottom") {
      renderEmbeddedProvenanceDrawer(plugin, mainCol, state, onRefresh);
    }
    return;
  }

  // 4. Mode A — Collapsible Zotero Item Details Sections (matching Zotero 7/8/10)
  const SECTION_ICON_MAP = {
    info: { icon: "info", cls: "is-rail-info" },
    preview: { icon: "eye", cls: "is-rail-preview" },
    abstract: { icon: "align-left", cls: "is-rail-abstract" },
    attachments: { icon: "paperclip", cls: "is-rail-attachments" },
    collections: { icon: "library", cls: "is-rail-collections" },
    tags: { icon: "tag", cls: "is-rail-tags" },
    related: { icon: "link-2", cls: "is-rail-related" },
    annotations: { icon: "highlighter", cls: "is-rail-annotations" },
    notes: { icon: "sticky-note", cls: "is-rail-notes" },
  };
  const makeZoteroSection = (id, label, countText, opts) => {
    const o = opts || {};
    const defaultCollapsed = Boolean(o.defaultCollapsed);
    const isCollapsed = Object.prototype.hasOwnProperty.call(state.collapsedSections, id)
      ? Boolean(state.collapsedSections[id])
      : defaultCollapsed;
    const sec = mainCol.createDiv({ cls: "tzs-zsec" });
    sec.dataset.zsec = id;
    const head = sec.createDiv({ cls: "tzs-zsec-head" });
    const titleGrp = head.createDiv({ cls: "tzs-zsec-title-grp" });
    const iconMeta = SECTION_ICON_MAP[id];
    if (iconMeta) {
      const sIcon = titleGrp.createSpan({ cls: "tzs-zsec-icon " + iconMeta.cls });
      applyIcon(sIcon, iconMeta.icon, label[0]);
    }
    titleGrp.createSpan({ cls: "tzs-zsec-label", text: label });
    if (countText != null && countText !== "") titleGrp.createSpan({ cls: "tzs-zsec-count", text: String(countText) });
    const acts = head.createDiv({ cls: "tzs-zsec-acts" });
    if (typeof o.onExtraBtn === "function") {
      o.onExtraBtn(acts);
    }
    if (typeof o.onAdd === "function") {
      const addBtn = acts.createEl("button", { type: "button", cls: "tzs-zsec-icon-btn", text: "+" });
      setObsTip(addBtn, o.addTip || ("Add " + label));
      addBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        o.onAdd(addBtn);
      });
    }
    acts.createSpan({ cls: "tzs-zsec-chev", text: isCollapsed ? "▸" : "▾" });
    head.addEventListener("click", () => {
      state.collapsedSections[id] = !isCollapsed;
      state.activeSection = id;
      onRefresh();
    });
    const body = isCollapsed ? null : sec.createDiv({ cls: "tzs-zsec-body" });
    return { sec, head, body };
  };

  // Section 1: Info — Source Dossier, 4-Lamp Readiness Annunciator & Tactile Quick-Launch Keypad
  const infoSec = makeZoteroSection("info", "Info", selectedItem.year || "", {});
  if (infoSec.body) {
    const syncSpec = core.getSyncNoteButtonSpec(selectedItem);
    const openLitNoteAction = async (srcBtn) => {
      if (selectedItem.notePath) {
        const f = plugin.app.vault.getAbstractFileByPath(selectedItem.notePath);
        if (f instanceof TFile) {
          await plugin.openFileInObsidianPane(f, "tab", srcBtn);
          return;
        }
      }
      await plugin.syncItem(selectedItem.libraryScope, selectedItem.key, { revealInDesk: true });
      plugin.refreshWorkspaceViews();
    };
    const syncLitNoteAction = async () => {
      await plugin.syncItem(selectedItem.libraryScope, selectedItem.key, { revealInDesk: true });
      plugin.refreshWorkspaceViews();
    };
    const openPdfReaderAction = (srcBtn) => {
      if (!selectedItem.pdfUri) {
        plugin.openZoteroTarget(selectedItem.selectUri);
        return;
      }
      plugin.openAttachmentOrNoteTarget({
        attachmentKey: selectedItem.primaryPdf ? selectedItem.primaryPdf.key : "",
        parentKey: selectedItem.key,
        libraryScope: selectedItem.libraryScope,
        filename: selectedItem.primaryPdf ? selectedItem.primaryPdf.filename : "",
        label: selectedItem.title,
        badge: { kind: "pdf", canLightbox: "pdf" },
        openUrl: selectedItem.pdfUri,
        selectUri: selectedItem.selectUri,
      }, { sourceEl: srcBtn });
    };

    const metaCard = infoSec.body.createDiv({ cls: "tzs-inspector-meta" });
    const kindBadge = getItemKindBadge(selectedItem.itemType);
    const badgeRow = metaCard.createDiv({ cls: "tzs-meta-pills" });
    const kindPill = badgeRow.createSpan({ cls: "tzs-type-pill " + kindBadge.cls, text: kindBadge.label });
    setObsTip(kindPill, kindBadge.fullLabel);
    const ckPill = badgeRow.createEl("button", { type: "button", cls: "tzs-citekey-chip", text: "@" + selectedItem.citekey });
    setObsTip(ckPill, "Click to copy citekey @" + selectedItem.citekey);
    ckPill.addEventListener("click", async () => {
      await copyTextSafe("@" + selectedItem.citekey, getSafeDoc(ckPill));
      new Notice("Copied @" + selectedItem.citekey);
    });
    renderItemTypePills(plugin, badgeRow, selectedItem, { showAll: true });

    metaCard.createDiv({ cls: "tzs-inspector-title", text: selectedItem.title || selectedItem.displayLabel });
    const byLine = [
      selectedItem.creators || "Unknown creator",
      selectedItem.year || "",
      selectedItem.publicationTitle || "",
    ].filter(Boolean).join(" · ");
    metaCard.createDiv({ cls: "tzs-inspector-byline", text: byLine });

    // Sunken 4-Lamp Source Readiness Annunciator Well
    const readyWell = metaCard.createDiv({ cls: "tzs-ready-well" });
    const noteLampSpec = !selectedItem.notePath
      ? { lbl: "LIT NOTE", val: "IMPORT", tone: "is-violet", tip: "No Obsidian Literature Note yet — click to create & sync", run: () => syncLitNoteAction() }
      : syncSpec.tone === "delta"
        ? { lbl: "LIT NOTE", val: "UPDATE", tone: "is-amber", tip: syncSpec.tip, run: () => syncLitNoteAction() }
        : { lbl: "LIT NOTE", val: "SYNCED", tone: "is-emerald", tip: "Synced Literature Note — click to open in Obsidian", run: (b) => openLitNoteAction(b) };
    const pdfLampSpec = selectedItem.pdfUri
      ? { lbl: "PDF FILE", val: "READY", tone: "is-crimson-ok", tip: "Primary PDF ready — click to open in Zotero Desk PDF Reader", run: (b) => openPdfReaderAction(b) }
      : { lbl: "PDF FILE", val: "NONE", tone: "is-dim", tip: "No PDF attachment indexed — click to inspect item in Zotero", run: () => plugin.openZoteroTarget(selectedItem.selectUri) };
    const annLampSpec = {
      lbl: "HIGHLIGHT",
      val: String(itemAnns.length),
      tone: itemAnns.length > 0 ? "is-pink" : "is-dim",
      tip: itemAnns.length > 0 ? `${itemAnns.length} PDF annotation(s) — click to jump to Annotations` : "0 PDF annotations on this item",
      run: () => {
        state.collapsedSections.annotations = false;
        state.activeSection = "annotations";
        state.pendingScrollToSection = "annotations";
        onRefresh();
      },
    };
    const doiLampSpec = selectedItem.doi
      ? {
          lbl: "DOI",
          val: "LINKED",
          tone: "is-emerald",
          tip: "DOI: " + selectedItem.doi + " — click to copy",
          run: async (b) => {
            await copyTextSafe(selectedItem.doi, getSafeDoc(b));
            new Notice("Copied DOI: " + selectedItem.doi);
          },
        }
      : selectedItem.url
        ? {
            lbl: "SOURCE",
            val: "URL ↗",
            tone: "is-sky",
            tip: "Open external URL: " + selectedItem.url,
            run: () => {
              const win = typeof activeWindow !== "undefined" ? activeWindow : (typeof window !== "undefined" ? window : null);
              if (win && typeof win.open === "function") win.open(selectedItem.url, "_external");
            },
          }
        : {
            lbl: "DOI",
            val: "NO DOI",
            tone: "is-amber-quiet",
            tip: "No DOI recorded — click to copy APA reference",
            run: async (b) => {
              const apa = formatInspectorApaReference(selectedItem);
              await copyTextSafe(apa, getSafeDoc(b));
              new Notice("Copied bibliographic reference.");
            },
          };

    for (const ls of [noteLampSpec, pdfLampSpec, annLampSpec, doiLampSpec]) {
      const lamp = readyWell.createEl("button", { type: "button", cls: "tzs-ready-lamp " + ls.tone });
      setObsTip(lamp, ls.tip);
      const lTop = lamp.createDiv({ cls: "tzs-ready-lamp-top" });
      lTop.createSpan({ cls: "tzs-ready-led" });
      lTop.createSpan({ cls: "tzs-ready-val", text: ls.val });
      lamp.createDiv({ cls: "tzs-ready-lbl", text: ls.lbl });
      lamp.addEventListener("click", () => ls.run(lamp));
    }

    // 2-Deck Tactile Labeled Quick-Launch Keypad
    const keypad = metaCard.createDiv({ cls: "tzs-info-keypad" });
    const primaryRow = keypad.createDiv({ cls: "tzs-keypad-row is-two-col" });
    const mkKeypadBtn = (hostRow, iconName, fallbackTxt, labelTxt, toneCls, tipTxt, onClick) => {
      const b = hostRow.createEl("button", { type: "button", cls: "tzs-keypad-btn " + toneCls });
      const ic = b.createSpan({ cls: "tzs-keypad-ico" });
      applyIcon(ic, iconName, fallbackTxt);
      b.createSpan({ cls: "tzs-keypad-lbl", text: labelTxt });
      setObsTip(b, tipTxt);
      b.addEventListener("click", (ev) => onClick(b, ev));
      return b;
    };

    if (selectedItem.notePath) {
      mkKeypadBtn(
        primaryRow,
        "file-text",
        "N",
        "Open Note",
        "is-note",
        "Open this paper's synced Obsidian Literature Note in a new tab",
        (b) => openLitNoteAction(b)
      );
    } else {
      mkKeypadBtn(
        primaryRow,
        "file-plus",
        "+",
        "Import Note",
        "is-import",
        syncSpec.tip,
        () => syncLitNoteAction()
      );
    }

    if (selectedItem.pdfUri) {
      mkKeypadBtn(
        primaryRow,
        "book-open",
        "P",
        "Read PDF",
        "is-pdf",
        "Open primary PDF in Zotero Desk's in-tab 9-slot PDF Reader",
        (b) => openPdfReaderAction(b)
      );
    } else {
      mkKeypadBtn(
        primaryRow,
        syncSpec.icon,
        "↻",
        selectedItem.notePath ? "Re-Sync" : "Zotero ↗",
        selectedItem.notePath ? ("is-sync-" + syncSpec.tone) : "is-neutral",
        selectedItem.notePath ? syncSpec.tip : "Open item in Zotero Desktop",
        () => (selectedItem.notePath ? syncLitNoteAction() : plugin.openZoteroTarget(selectedItem.selectUri))
      );
    }

    const utilCols = selectedItem.notePath && selectedItem.pdfUri ? "is-three-col" : "is-two-col";
    const utilRow = keypad.createDiv({ cls: "tzs-keypad-row " + utilCols });
    if (selectedItem.notePath && selectedItem.pdfUri) {
      mkKeypadBtn(
        utilRow,
        syncSpec.icon,
        "↻",
        syncSpec.tone === "delta" ? "Update" : "Sync",
        "is-sync-" + syncSpec.tone,
        syncSpec.tip,
        () => syncLitNoteAction()
      );
    }
    mkKeypadBtn(
      utilRow,
      "quote",
      "❝",
      "Copy Cite",
      "is-neutral",
      "Copy formatted APA reference (Shift+Click to copy [@" + selectedItem.citekey + "])",
      async (b, ev) => {
        if (ev && ev.shiftKey) {
          const mdCite = "[@" + selectedItem.citekey + "]";
          await copyTextSafe(mdCite, getSafeDoc(b));
          new Notice("Copied " + mdCite);
          return;
        }
        const apa = formatInspectorApaReference(selectedItem);
        await copyTextSafe(apa, getSafeDoc(b));
        new Notice("Copied bibliographic reference.");
      }
    );
    mkKeypadBtn(
      utilRow,
      "external-link",
      "↗",
      "Zotero",
      "is-neutral",
      "Jump directly to this item inside Zotero Desktop",
      () => plugin.openZoteroTarget(selectedItem.selectUri)
    );

    const grid = metaCard.createDiv({ cls: "tzs-info-grid" });
    const addInfoRow = (k, v, onClick, tip) => {
      if (!v) return;
      grid.createSpan({ cls: "tzs-info-key", text: k });
      if (typeof onClick === "function") {
        const btn = grid.createEl("button", { type: "button", cls: "tzs-info-val is-link", text: v });
        if (tip) setObsTip(btn, tip);
        btn.addEventListener("click", onClick);
      } else {
        grid.createSpan({ cls: "tzs-info-val", text: v });
      }
    };
    addInfoRow("Publication", selectedItem.publicationTitle);
    const vip = [
      selectedItem.volume ? "Vol. " + selectedItem.volume : "",
      selectedItem.issue ? "No. " + selectedItem.issue : "",
      selectedItem.pages ? "pp. " + selectedItem.pages : "",
    ].filter(Boolean).join(", ");
    addInfoRow("Details", vip);
    addInfoRow("Publisher", selectedItem.publisher);
    addInfoRow("Date", selectedItem.date || selectedItem.year);
    addInfoRow("Language", selectedItem.language);
    if (selectedItem.doi) {
      addInfoRow("DOI", selectedItem.doi, async () => {
        await copyTextSafe(selectedItem.doi, getSafeDoc(metaCard));
        new Notice("Copied DOI: " + selectedItem.doi);
      }, "Click to copy DOI");
    }
    if (selectedItem.url) {
      addInfoRow("URL", selectedItem.url, () => {
        const win = typeof activeWindow !== "undefined" ? activeWindow : (typeof window !== "undefined" ? window : null);
        if (win && typeof win.open === "function") win.open(selectedItem.url, "_external");
      }, "Open URL externally");
    }
    addInfoRow("Added", core.formatCompactDate(selectedItem.dateAdded));
    addInfoRow("Modified", core.formatCompactDate(selectedItem.dateModified));
    addInfoRow("Extra", selectedItem.extra);
  }

  // Section 1.5: Visual Preview (SVG board, Visual Book PDF, Excalidraw, PDF page 1, or HTML snapshot)
  if (!plugin.settings || plugin.settings.inspectorVisualPreview !== false) {
    const previewTarget = plugin.pickInspectorVisualPreviewTarget(selectedItem, activeSubKey);
    if (previewTarget) {
      const prevDoc = getSafeDoc(mainCol);
      const isInv = plugin.shouldInvertVisualPreview(prevDoc);
      const prevSec = makeZoteroSection("preview", "Visual Preview", previewTarget.badgeLabel, {
        onExtraBtn: (actsEl) => {
          const dkBtn = actsEl.createEl("button", {
            type: "button",
            cls: "tzs-zsec-icon-btn tzs-preview-dark-toggle" + (isInv ? " is-dark-on" : ""),
          });
          applyIcon(dkBtn, isInv ? "moon" : "sun", isInv ? "☾" : "☀");
          setObsTip(
            dkBtn,
            isInv
              ? "Dark eye-comfort PDF preview ON — click for original bright white paper"
              : "Original bright paper preview — click for dark eye-comfort PDF preview"
          );
          dkBtn.addEventListener("click", async (ev) => {
            ev.stopPropagation();
            const nextDark = !plugin.shouldInvertVisualPreview(getSafeDoc(dkBtn));
            plugin.settings.visualPreviewTheme = nextDark ? "dark" : "original";
            plugin.settings.darkPdfMode = nextDark;
            plugin.settings.pdfReaderTheme = nextDark ? "dark" : "original";
            await plugin.saveSettings();
            plugin.syncAllPdfReaderThemes();
            plugin.refreshWorkspaceViews();
          });
        },
      });
      if (prevSec.body) {
        const box = prevSec.body.createDiv({ cls: "tzs-inspector-preview-box" });
        plugin.renderVisualPreviewInto(box, previewTarget, { maxHeightPx: 250, clickable: true });
      }
    }
  }

  // Section 2: Abstract
  const absSec = makeZoteroSection("abstract", "Abstract", "", { defaultCollapsed: !selectedItem.abstractNote });
  if (absSec.body) {
    if (selectedItem.abstractNote) {
      absSec.body.createDiv({ cls: "tzs-zsec-abstract", text: selectedItem.abstractNote });
    } else {
      absSec.body.createDiv({ cls: "tzs-muted", text: "No abstract recorded." });
    }
  }

  // Section 3: Attachments (+ quick link to Notes pane)
  const attSec = makeZoteroSection("attachments", "Attachments", attChildren.length, {});
  if (attSec.body) {
    if (attChildren.length > 0) {
      const chWrap = attSec.body.createDiv({ cls: "tzs-inspector-children" });
      for (let i = 0; i < attChildren.length; i++) {
        const ch = attChildren[i];
        const chRow = chWrap.createDiv({ cls: "tzs-inspector-child-row" });
        if (activeSubKey && activeSubKey === ch.id) chRow.addClass("is-active");
        const badge = ch.badge || { label: "FILE", cls: "is-type-other" };
        chRow.createSpan({ cls: "tzs-type-pill " + badge.cls, text: badge.label });
        const chLbl = chRow.createSpan({ cls: "tzs-inspector-child-label", text: ch.label });
        setObsTip(chLbl, ch.filename || ch.label);
        const actBtn = chRow.createEl("button", {
          type: "button",
          cls: "tzs-btn tzs-cc-mini-btn tzs-sub-open-btn",
          text: "Open",
        });
        actBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          plugin.openAttachmentOrNoteTarget(ch, { sourceEl: actBtn });
        });
        chRow.addEventListener("click", () => {
          plugin.browserState.selectedSubItemKey = ch.id;
          plugin.openAttachmentOrNoteTarget(ch, { sourceEl: chRow });
        });
        chRow.addEventListener("contextmenu", (ev) => {
          ev.preventDefault();
          plugin.openSubItemContextMenu(ev, selectedItem, ch);
        });
      }
    } else {
      attSec.body.createDiv({ cls: "tzs-muted", text: "No file attachments linked." });
    }
    if (totalItemNotes > 0) {
      const jumpNotesBtn = attSec.body.createEl("button", {
        type: "button",
        cls: "tzs-btn tzs-cc-mini-btn tzs-mt-sm",
        text: totalItemNotes + " item note" + (totalItemNotes === 1 ? "" : "s") + " → View in Notes pane",
      });
      jumpNotesBtn.addEventListener("click", () => {
        state.mode = "notes";
        state.readingNote = null;
        onRefresh();
      });
    }
  }

  // Section 4: Libraries & Collections (Hierarchical Zotero-style listing)
  const colSec = makeZoteroSection("collections", "Libraries & Collections", colCount, {
    onAdd: (btn) => plugin.promptAddCollection(selectedItem.libraryScope, selectedItem.key, btn),
    addTip: "Manage Zotero collections for this item",
  });
  if (colSec.body) {
    const treeBox = colSec.body.createDiv({ cls: "tzs-insp-col-tree" });
    const isGroupLib = String(selectedItem.libraryScope || "").startsWith("groups/");
    const folderGold = plugin.settings && plugin.settings.folderIconStyle === "classic-gold";
    const libRow = treeBox.createDiv({ cls: "tzs-insp-col-row is-lib-root" });
    const libIcon = libRow.createSpan({ cls: "tzs-tree-icon is-lib" + (isGroupLib ? " is-group-lib" : " is-personal" + (folderGold ? " is-gold" : "")) });
    applyIcon(libIcon, "landmark", "");
    const libLbl = libRow.createSpan({ cls: "tzs-insp-col-label is-bold", text: selectedItem.libraryName || selectedItem.libraryScope });
    setObsTip(libLbl, "Filter Zotero Desk to " + (selectedItem.libraryName || selectedItem.libraryScope));
    libRow.addEventListener("click", () => {
      if (plugin.browserState) {
        plugin.browserState.libraryFilter = selectedItem.libraryScope;
        plugin.browserState.activeCollectionKey = null;
        plugin.browserState.activeVirtualScope = null;
        plugin.refreshWorkspaceViews();
      }
    });

    const colKeys = Array.isArray(selectedItem.collectionKeys) ? selectedItem.collectionKeys : [];
    const libObj = plugin.getIndexedLibraries().find((l) => l.apiPath === selectedItem.libraryScope) || null;
    const hierarchy = core.buildItemCollectionHierarchy(libObj ? (libObj.collections || []) : [], colKeys);

    const renderInspNodes = (nodes, depth) => {
      for (let i = 0; i < nodes.length; i++) {
        const nd = nodes[i];
        const cRow = treeBox.createDiv({ cls: "tzs-insp-col-row" + (nd.isDirectMember ? " is-member" : " is-ancestor") });
        cRow.style.paddingLeft = (14 + depth * 14) + "px";
        const fIcon = cRow.createSpan({ cls: "tzs-tree-icon is-folder" + (folderGold ? " is-gold" : "") });
        applyIcon(fIcon, "folder", "");
        const cLbl = cRow.createSpan({ cls: "tzs-insp-col-label", text: nd.name });
        setObsTip(cLbl, (nd.fullPath || nd.name) + (nd.isDirectMember ? " · Click to filter" : " (parent folder)"));
        if (nd.isDirectMember) {
          const rmBtn = cRow.createEl("button", { type: "button", cls: "tzs-insp-row-rm-btn", text: "×" });
          setObsTip(rmBtn, "Remove item from " + nd.name);
          rmBtn.addEventListener("click", async (ev) => {
            ev.stopPropagation();
            await plugin.toggleItemCollectionMembership(selectedItem.libraryScope, selectedItem.key, { key: nd.key, name: nd.name }, "remove");
          });
        }
        cRow.addEventListener("click", () => {
          if (plugin.browserState && nd.key) {
            plugin.browserState.libraryFilter = selectedItem.libraryScope;
            plugin.browserState.activeCollectionKey = nd.key;
            plugin.browserState.activeVirtualScope = null;
            plugin.refreshWorkspaceViews();
          }
        });
        if (nd.children && nd.children.length > 0) {
          renderInspNodes(nd.children, depth + 1);
        }
      }
    };
    if (hierarchy.length > 0) {
      renderInspNodes(hierarchy, 0);
    } else {
      treeBox.createDiv({ cls: "tzs-muted tzs-insp-col-empty", text: "Not filed in any collection." });
    }
  }

  // Section 5: Tags
  const tagSec = makeZoteroSection("tags", "Tags", tagCount, {
    onAdd: (btn) => plugin.promptAddTag(selectedItem.libraryScope, selectedItem.key, btn),
    addTip: "Add Zotero tag",
  });
  if (tagSec.body) {
    if (tagCount > 0) {
      const tRow = tagSec.body.createDiv({ cls: "tzs-meta-pills" });
      for (let i = 0; i < selectedItem.tags.length; i++) {
        const tg = selectedItem.tags[i];
        const isTagActive = Boolean(plugin.browserState && findTagKeyInSet(plugin.browserState.activeTags, tg));
        const tb = tRow.createEl("button", {
          type: "button",
          cls: "tzs-tag-chip" + (isTagActive ? " is-active" : ""),
          text: tg,
        });
        tb.setAttribute("aria-pressed", String(isTagActive));
        setObsTip(tb, isTagActive ? "Active tag filter — click to remove" : "Click to filter Zotero Desk by tag");
        tb.addEventListener("click", () => {
          if (plugin.browserState) {
            if (!(plugin.browserState.activeTags instanceof Set)) plugin.browserState.activeTags = new Set();
            const existing = findTagKeyInSet(plugin.browserState.activeTags, tg);
            if (existing) plugin.browserState.activeTags.delete(existing);
            else plugin.browserState.activeTags.add(tg);
            plugin.browserState.tableDisplayLimit = 200;
            plugin.refreshWorkspaceViews();
          }
        });
      }
    } else {
      tagSec.body.createDiv({ cls: "tzs-muted", text: "No tags." });
    }
  }

  // Section 6: Related
  const relSec = makeZoteroSection("related", "Related", relatedRows.length, {
    defaultCollapsed: relatedRows.length === 0,
    onAdd: (btn) => plugin.promptAddRelation(selectedItem.libraryScope, selectedItem.key, btn),
    addTip: "Link related Zotero item",
  });
  if (relSec.body) {
    if (relatedRows.length > 0) {
      const rWrap = relSec.body.createDiv({ cls: "tzs-inspector-children" });
      for (let i = 0; i < relatedRows.length; i++) {
        const rel = relatedRows[i];
        const rRow = rWrap.createDiv({ cls: "tzs-inspector-child-row" });
        const kb = getItemKindBadge(rel.itemType);
        rRow.createSpan({ cls: "tzs-type-pill " + kb.cls, text: kb.label });
        rRow.createSpan({ cls: "tzs-inspector-child-label", text: rel.title || rel.displayLabel });
        const rmRelBtn = rRow.createEl("button", { type: "button", cls: "tzs-insp-row-rm-btn", text: "×" });
        setObsTip(rmRelBtn, "Unlink related item");
        rmRelBtn.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          await plugin.toggleRelatedItems(selectedItem, [rel], "remove");
        });
        rRow.addEventListener("click", () => {
          if (plugin.browserState) {
            plugin.browserState.selectedItemId = rel.id;
            plugin.browserState.selectedSubItemKey = null;
          }
          state.activeSection = "info";
          plugin.refreshWorkspaceViews();
        });
      }
    } else {
      relSec.body.createDiv({ cls: "tzs-muted", text: "No related items linked." });
    }
  }

  // Section 7: Annotations (Color & Origin filters + 150-card pagination)
  const activeSlots = new Map();
  for (let i = 0; i < itemAnns.length; i++) {
    const a = itemAnns[i];
    if (!activeSlots.has(a.slotId)) activeSlots.set(a.slotId, { id: a.slotId, name: a.slotName, color: a.color });
  }
  const filteredAnns = itemAnns.filter((a) => {
    if (state.slotFilter !== "all" && a.slotId !== state.slotFilter) return false;
    if (state.originFilter !== "all" && a.origin !== state.originFilter) return false;
    return true;
  });

  const annSec = makeZoteroSection("annotations", "Annotations", filteredAnns.length + "/" + itemAnns.length, {});
  if (annSec.body) {
    if (itemAnns.length > 0) {
      const filterBezel = annSec.body.createDiv({ cls: "tzs-ann-filter-bezel" });
      const slotFilterRow = filterBezel.createDiv({ cls: "tzs-cc-pill-group" });
      const allSlotBtn = slotFilterRow.createEl("button", { type: "button", cls: "tzs-cc-pill", text: "All Slots" });
      if (state.slotFilter === "all") allSlotBtn.addClass("is-active");
      allSlotBtn.addEventListener("click", () => { state.slotFilter = "all"; state.annLimit = 150; onRefresh(); });
      for (const sl of activeSlots.values()) {
        const sb = slotFilterRow.createEl("button", { type: "button", cls: "tzs-cc-pill is-swatch-pill" });
        makeDotSpan(sb, sl.color);
        setObsTip(sb, sl.name);
        if (state.slotFilter === sl.id) sb.addClass("is-active");
        sb.addEventListener("click", () => { state.slotFilter = sl.id; state.annLimit = 150; onRefresh(); });
      }

      const origRow = filterBezel.createDiv({ cls: "tzs-cc-pill-group is-origin-row" });
      [
        { id: "all", label: "All" },
        { id: "manual", label: "Manual" },
        { id: "ai-first-pass", label: "AI Pass" },
        { id: "e-ink", label: "E-Ink" },
      ].forEach((og) => {
        const ob = origRow.createEl("button", { type: "button", cls: "tzs-cc-pill", text: og.label });
        if (state.originFilter === og.id) ob.addClass("is-active");
        ob.addEventListener("click", () => { state.originFilter = og.id; state.annLimit = 150; onRefresh(); });
      });
    }

    if (!filteredAnns.length) {
      annSec.body.createDiv({ cls: "tzs-empty", text: itemAnns.length ? "No annotations match the active inspector filters." : "No PDF annotations found on this source yet." });
    } else {
      const shownCount = Math.min(filteredAnns.length, Math.max(150, state.annLimit || 150));
      for (let i = 0; i < shownCount; i++) {
        const ann = filteredAnns[i];
        const card = annSec.body.createDiv({ cls: "tzs-ann-card" });
        card.style.borderLeftColor = ann.color;
        const cTop = card.createDiv({ cls: "tzs-hit-top" });
        makeDotSpan(cTop, ann.color);
        cTop.createSpan({ cls: "tzs-hit-source", text: ann.slotName });
        cTop.createSpan({ cls: "tzs-ann-page-badge", text: "p. " + (ann.pageLabel || "?") });
        if (ann.origin === "ai-first-pass") cTop.createSpan({ cls: "tzs-cc-cell-pill is-outdated", text: "#ai-first-pass" });
        if (ann.origin === "e-ink") cTop.createSpan({ cls: "tzs-cc-cell-pill is-ok", text: "E-Ink" });
        if (ann.text) card.createDiv({ cls: "tzs-hit-quote", text: "“" + ann.text + "”" });
        if (ann.comment) card.createDiv({ cls: "tzs-hit-comment", text: ann.comment });

        const actRow = card.createDiv({ cls: "tzs-ann-actions is-four-key" });
        const insBtn = actRow.createEl("button", { type: "button", cls: "tzs-ann-act-btn is-primary-act", text: "+ Insert" });
        setObsTip(insBtn, "Insert formatted quotation & citation into active Markdown note");
        insBtn.addEventListener("click", () => plugin.insertAnnotationQuote(ann));
        const cphBtn = actRow.createEl("button", { type: "button", cls: "tzs-ann-act-btn", text: "Copy MD" });
        setObsTip(cphBtn, "Copy annotation quote & page link formatted in your active highlight mode");
        cphBtn.addEventListener("click", async () => {
          const formatted = core.formatAnnotationWithHighlight(ann, plugin.getActivePalette(), {
            highlightMode: plugin.getActiveHighlightMode(),
          });
          await copyTextSafe(formatted, getSafeDoc(cphBtn));
          new Notice("Copied highlight & citation.");
        });
        const zlBtn = actRow.createEl("button", { type: "button", cls: "tzs-ann-act-btn", text: "Z-Link" });
        setObsTip(zlBtn, "Copy zotero://open-pdf deep link to exact page & highlight");
        zlBtn.addEventListener("click", async () => {
          await copyTextSafe(ann.zoteroUri, getSafeDoc(zlBtn));
          new Notice("Copied Z-Link.");
        });
        const pKey = ann.annotationKey || ann.id;
        const isPrev = state.previewOpenAnnKeys.has(pKey);
        const pvBtn = actRow.createEl("button", { type: "button", cls: "tzs-ann-act-btn" + (isPrev ? " is-active" : ""), text: isPrev ? "Hide" : "Loupe" });
        setObsTip(pvBtn, isPrev ? "Hide rendered PDF crop preview" : "Render high-DPI PDF page region crop via PDF.js");
        pvBtn.addEventListener("click", () => {
          if (state.previewOpenAnnKeys.has(pKey)) state.previewOpenAnnKeys.delete(pKey);
          else state.previewOpenAnnKeys.add(pKey);
          onRefresh();
        });
        if (isPrev) {
          const pHost = card.createDiv({ cls: "tzs-loupe-preview-host tzs-mt-sm" });
          pHost.createDiv({ cls: "tzs-muted", text: "Rendering PDF region via loadPdfJs()…" });
          plugin.renderPdfCropInto(pHost, {
            libraryScope: ann.libraryScope,
            attachmentKey: ann.attachmentKey,
            pageLabel: ann.pageLabel || "1",
            position: ann.position,
            color: ann.color,
          });
        }
      }
      if (filteredAnns.length > shownCount) {
        const pager = annSec.body.createDiv({ cls: "tzs-pdf-ann-pager" });
        pager.createSpan({ cls: "tzs-muted", text: "Showing " + shownCount + " of " + filteredAnns.length });
        const moreBtn = pager.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Load +200" });
        moreBtn.addEventListener("click", () => { state.annLimit = shownCount + 200; onRefresh(); });
        const allBtn = pager.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Show all" });
        allBtn.addEventListener("click", () => { state.annLimit = filteredAnns.length; onRefresh(); });
      }
    }
  }

  if (provDrawerPos === "bottom") {
    renderEmbeddedProvenanceDrawer(plugin, mainCol, state, onRefresh);
  }

  // Scroll-spy keeps active rail icon synced while scrolling through sections
  mainCol.addEventListener("scroll", () => {
    state.lastMainScrollTop = mainCol.scrollTop;
    const secs = mainCol.querySelectorAll("[data-zsec]");
    const topAnchor = mainCol.getBoundingClientRect().top + 36;
    let activeId = "info";
    for (let i = 0; i < secs.length; i++) {
      if (secs[i].getBoundingClientRect().top <= topAnchor) {
        activeId = secs[i].dataset.zsec || activeId;
      } else {
        break;
      }
    }
    state.activeSection = activeId;
    syncRailActive(activeId);
  }, { passive: true });

  if (state.pendingScrollToSection) {
    const targetId = state.pendingScrollToSection;
    state.pendingScrollToSection = null;
    const targetEl = mainCol.querySelector('[data-zsec="' + targetId + '"]');
    if (targetEl && typeof targetEl.scrollIntoView === "function") {
      setTimeout(() => {
        if (targetEl.isConnected) targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 20);
    }
  } else if (savedInspScrollTop > 0) {
    mainCol.scrollTop = savedInspScrollTop;
    const win = getSafeDoc(mainCol) && getSafeDoc(mainCol).defaultView;
    if (win && typeof win.requestAnimationFrame === "function") {
      win.requestAnimationFrame(() => {
        if (mainCol.isConnected) mainCol.scrollTop = savedInspScrollTop;
      });
    }
    setTimeout(() => {
      if (mainCol.isConnected) mainCol.scrollTop = savedInspScrollTop;
    }, 0);
  }
}

// ── Command Center ItemView (Full Bento Chrome) ──────────────────────────

class TaxonomyZoteroSyncView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.activeTab = "sync";
    this.selectedRowKeys = new Set();
    this._lastSelectionAnchorId = null;
    this.inspectorState = getInspectorStateDefaults();
    this._pendingFocus = null;
    this._suppressSortUntil = 0;
    this.statusFilter = "all";
    this.slotFilter = "all";
    this.queryText = "";
    this.searchQuery = "";
    this.selectedHitId = null;
    this.drawerCollapsed = false;
    this.splitLeftPct = 56;
    this.splitTopPx = 290;
    this.dualLeftPct = 50;
    this.dualBottomPx = 155;
    this.dualState = {
      sourceA: null,
      pageA: 1,
      quoteA: "",
      slotA: "green",
      sourceB: null,
      pageB: 1,
      quoteB: "",
      slotB: "red",
      relation: "Contradicts",
      synthesisNote: "",
      linkDcRelation: false,
    };
    this.einkState = {
      device: "auto",
      pdfFilePath: "",
      annots: [],
      colorGroups: [],
      overrides: {},
      statusMsg: "",
      pushToZotero: false,
    };
    this.migrationState = {
      scanned: false,
      legacyNotes: [],
      importedSettings: null,
      lastResult: "",
    };
  }

  getViewType() {
    return VIEW_TYPE;
  }

  getDisplayText() {
    return "Zotero Desk";
  }

  getIcon() {
    return "refresh-cw";
  }

  setTab(tabId, hygieneCategory) {
    if (["sync", "search", "dual-pdf", "eink", "hygiene", "migration"].includes(tabId)) {
      this.activeTab = tabId;
      if (tabId === "hygiene" && hygieneCategory && this.hygieneState) {
        this.hygieneState.category = String(hygieneCategory);
        this.hygieneState.limit = 50;
      }
      this.render();
    }
  }

  async onOpen() {
    const wasOnline = Boolean(this.plugin.zoteroLocalOnline);
    this.render();
    this.plugin.probeLocalApi().then((ok) => {
      if (ok !== wasOnline && this.containerEl && this.containerEl.isConnected) {
        this.render();
      }
    }).catch(() => {});
  }

  cleanupActiveDrags() {
    if (this._activeDragCleanups) {
      for (const fn of [...this._activeDragCleanups]) {
        try { fn(); } catch (_err) {}
      }
      this._activeDragCleanups.clear();
    }
    if (this.plugin && this.plugin._activeSplitterCleanups) {
      for (const fn of [...this.plugin._activeSplitterCleanups]) {
        try { fn(); } catch (_err) {}
      }
      this.plugin._activeSplitterCleanups.clear();
    }
  }

  async onClose() {
    this.cleanupActiveDrags();
    clearTimeout(this._filterTimer);
    clearTimeout(this._sTimer);
    if (this._headerResizeObserver) {
      try { this._headerResizeObserver.disconnect(); } catch (_err) {}
      this._headerResizeObserver = null;
    }
    destroyInspectorNoteEditor(this, this.plugin);
  }

  render() {
    this.cleanupActiveDrags();
    const container = this.containerEl.children[1];
    if (!container) return;
    const bsForScroll = this.plugin && this.plugin.browserState ? this.plugin.browserState : {};
    const scrollScopeKey = [
      this.activeTab || "sync",
      bsForScroll.libraryFilter || "",
      bsForScroll.activeCollectionKey || "",
      bsForScroll.activeVirtualScope || "",
      this.queryText || "",
    ].join("|");
    const sameScrollScope = this._lastScrollScopeKey === scrollScopeKey;
    this._lastScrollScopeKey = scrollScopeKey;
    const prevTableEl = sameScrollScope ? container.querySelector(".tzs-center-table-wrap") : null;
    const prevTreeEl = container.querySelector(".tzs-tree-body");
    const savedTableTop = prevTableEl ? prevTableEl.scrollTop : 0;
    const savedTableLeft = prevTableEl ? prevTableEl.scrollLeft : 0;
    const savedTreeTop = prevTreeEl ? prevTreeEl.scrollTop : 0;
    const doc = getSafeDoc(container);
    container.empty();

    const effTheme = this.plugin.getEffectiveTheme(doc);
    const themeMode = this.plugin.settings.themeMode || "auto";
    const root = container.createDiv({ cls: "tzs-cc-root" });
    if (themeMode === "oled-dark") root.dataset.tzsTheme = "oled";
    else if (themeMode === "light") root.dataset.tzsTheme = "light";
    if (this.plugin.settings.compactMode) root.addClass("is-compact-mode");
    if (this.plugin.settings.typeBadgeStyle !== "tinted") root.addClass("is-muted-type-badges");

    this.renderHeader(root, effTheme, doc);
    this.renderTabTray(root);
    if (!this.plugin.settings.compactMode) {
      this.renderTabBanner(root, effTheme);
    }

    const body = root.createDiv({ cls: "tzs-cc-body" });
    if (this.activeTab === "sync") this.renderSyncTab(body);
    else if (this.activeTab === "search") this.renderSearchLoupeTab(body);
    else if (this.activeTab === "dual-pdf") this.renderDualPdfTab(body);
    else if (this.activeTab === "eink") this.renderEinkTab(body);
    else if (this.activeTab === "hygiene") this.renderHygieneTab(body);
    else if (this.activeTab === "migration") this.renderMigrationTab(body);

    if (this.activeTab === "sync") {
      if (savedTreeTop > 0) {
        const nextTreeEl = container.querySelector(".tzs-tree-body");
        if (nextTreeEl) nextTreeEl.scrollTop = savedTreeTop;
      }
      const nextTableEl = container.querySelector(".tzs-center-table-wrap");
      if (nextTableEl && (savedTableTop > 0 || savedTableLeft > 0)) {
        nextTableEl.scrollTop = savedTableTop;
        nextTableEl.scrollLeft = savedTableLeft;
      }
      if (this.plugin && this.plugin._pendingScrollToSubId) {
        const targetSubId = this.plugin._pendingScrollToSubId;
        this.plugin._pendingScrollToSubId = null;
        if (nextTableEl) {
          const subRows = nextTableEl.querySelectorAll("[data-sub-id]");
          for (let si = 0; si < subRows.length; si++) {
            if (subRows[si].dataset && subRows[si].dataset.subId === targetSubId) {
              if (typeof subRows[si].scrollIntoView === "function") {
                subRows[si].scrollIntoView({ block: "nearest" });
              }
              break;
            }
          }
        }
      }
    }
  }

  renderHeader(root, effTheme, doc) {
    if (this._headerResizeObserver) {
      try { this._headerResizeObserver.disconnect(); } catch (_err) {}
      this._headerResizeObserver = null;
    }
    const head = root.createDiv({ cls: "tzs-cc-header" });
    const uhead = renderUnifiedHeader(head, this.app, {
      variant: "workspace",
      extraClass: "tzs-cc-header-main",
      logoClass: "tzs-logo-graphic",
      titleClass: "tzs-brand-title",
      rightClass: "tzs-cc-header-actions",
      dockClass: "tzs-suite-dock",
      tone: "zotero",
      stageId: "l0",
      selfTarget: "zotero-desk",
      bentoSvg: bento.renderSyncLogoBentoSVG(effTheme),
      title: "Zotero Desk",
      navView: this,
      navOpts: {
        getCurrentState: () => this.activeTab || "sync",
        onRestoreState: (st) => {
          this.activeTab = st;
          this.render();
        },
      },
      onOpenCompanion: (target, sb) => {
        const sel = typeof this.plugin.getActiveInspectorItem === "function"
          ? this.plugin.getActiveInspectorItem()
          : null;
        this.plugin.openSuiteCompanion(target, sel, sb);
      },
    });
    const mainRow = uhead.rootEl;
    const brand = uhead.leftEl;
    const logoCol = uhead.logoColEl;
    const logoHost = uhead.logoHostEl;
    const titleRow = uhead.titleRowEl;
    const subEl = uhead.subrowEl;
    const right = uhead.rightEl;
    const overflow = head.createDiv({ cls: "tzs-cc-header-overflow" });

    const sbMeta = this.plugin.computeCurrentStatusBarState();
    const syncWrap = right.createDiv({ cls: "tzs-sync-split" });
    const syncBtn = syncWrap.createEl("button", {
      type: "button",
      cls: "tzs-cc-sat-pill tzs-sync-pill is-split-main " + sbMeta.headerPillClass,
    });
    syncBtn.dataset.tzsSyncPill = "1";
    syncBtn.createSpan({ cls: "tzs-sync-pulse-dot " + sbMeta.dotClass });
    const syncLbl = syncBtn.createSpan({
      cls: "tzs-sync-label",
      text: sbMeta.headerLabel,
    });
    setObsTip(syncBtn, sbMeta.tooltip);
    syncBtn.addEventListener("click", async () => {
      if (this.plugin.getPendingQueueCounts().errors > 0) {
        this.plugin.openSyncSettingsModal(syncBtn);
        return;
      }
      syncBtn.disabled = true;
      syncLbl.textContent = "Syncing";
      try {
        await this.plugin.syncNow({ interactive: true });
        if (this.plugin.getPendingLocalEditCount() > 0) {
          await this.plugin.flushPendingLocalEdits({ interactive: true, retryFailed: true });
        }
      } finally {
        this.render();
      }
    });
    const syncCfgBtn = syncWrap.createEl("button", {
      type: "button",
      cls: "tzs-cc-sat-pill tzs-sync-cfg-cap " + sbMeta.headerPillClass,
    });
    syncCfgBtn.dataset.tzsSyncCfgBtn = "1";
    syncCfgBtn.setAttribute("aria-label", "Open Zotero 2-Way Sync & Auto-Sync Settings");
    applyIcon(syncCfgBtn, "sliders-horizontal", "⚙");
    setObsTip(syncCfgBtn, "Open Zotero 2-Way Sync & Auto-Sync Settings (auto-sync, write-back & Literature Note opt-out)");
    syncCfgBtn.addEventListener("click", () => {
      this.plugin.openSyncSettingsModal(syncCfgBtn);
    });
    const showSyncMenu = (ev) => {
      if (typeof Menu !== "function") return;
      ev.preventDefault();
      const menu = new Menu();
      const counts = this.plugin.getPendingQueueCounts();
      if (counts.errors > 0) {
        menu.addItem((mi) => mi.setTitle(`Inspect Sync Errors (${counts.errors})…`).setIcon("alert-triangle").onClick(() => {
          this.plugin.openSyncSettingsModal(syncBtn);
        }));
        menu.addItem((mi) => mi.setTitle(counts.bugErrors > 0 ? "Report Sync Bug via Suite Doctor…" : "Troubleshoot Sync in Suite Doctor…").setIcon("stethoscope").onClick(() => {
          this.plugin.openSyncBugReportInDoctor(syncBtn, { initialTab: counts.bugErrors > 0 ? "issue" : "doctor", issueType: "bug" });
        }));
        menu.addSeparator();
      }
      menu.addItem((mi) => mi.setTitle("Sync & Auto-Sync Settings…").setIcon("sliders-horizontal").onClick(() => {
        this.plugin.openSyncSettingsModal(syncBtn);
      }));
      menu.addItem((mi) => mi.setTitle("Reconnect / Test Zotero API").setIcon("plug").onClick(async () => {
        await this.plugin.reconnectAndNotify();
        this.render();
      }));
      menu.addSeparator();
      menu.addItem((mi) => mi.setTitle("Incremental Delta Sync + Flush").setIcon("refresh-cw").onClick(async () => {
        await this.plugin.syncNow({ interactive: true });
        if (this.plugin.getPendingLocalEditCount() > 0) await this.plugin.flushPendingLocalEdits({ interactive: true, retryFailed: true });
        this.render();
      }));
      menu.addItem((mi) => mi.setTitle("Force Full Resync (Reset Cursors)").setIcon("rotate-ccw").onClick(async () => {
        await this.plugin.syncNow({ interactive: true, fullResync: true });
        if (this.plugin.getPendingLocalEditCount() > 0) await this.plugin.flushPendingLocalEdits({ interactive: true, retryFailed: true });
        this.render();
      }));
      this.plugin.showMenu(menu, ev, null);
    };
    syncBtn.addEventListener("contextmenu", showSyncMenu);
    syncCfgBtn.addEventListener("contextmenu", showSyncMenu);

    const brandPair = right.createDiv({ cls: "tzs-aa-brand-pair" });
    if (typeof appendBetaBadge === "function") {
      appendBetaBadge(brandPair, this.app, {
        sourcePluginId: "taxonomy-zotero-sync",
        sourcePluginName: "Zotero Desk",
      });
    }
    appendSuiteDoctorButton(brandPair, this.app, {
      compact: true,
      sourcePluginId: "taxonomy-zotero-sync",
      sourcePluginName: "Zotero Desk",
      getContext: () => ({ activeTab: this.activeTab || "library" }),
    });

    const guideBtn = brandPair.createEl("button", { type: "button", cls: "aa-guide-icon-btn is-compact" });
    guideBtn.setAttribute("aria-label", "Open 60-Second Zotero Desk Interactive Guide");
    mountGuideQuestionIcon(guideBtn, 13);
    setObsTip(guideBtn, "Open 60-Second Zotero Desk Interactive Guide");
    guideBtn.addEventListener("click", () => {
      this.plugin.openQuickGuideModal(guideBtn);
    });

    const aaOrb = brandPair.createEl("button", { type: "button", cls: "tzs-aa-mark is-icon-only" });
    setObsTip(aaOrb, "Aporia Atelier · Scholarly Research Suite — Zotero Desk");
    bento.mountSvg(aaOrb, bento.renderAporiaAtelierEmblemSVG(effTheme, 16));
    bindTzsAporiaClick(aaOrb, this.plugin.app, "Aporia Atelier · Zotero Desk");

    const moreBtn = right.createEl("button", { type: "button", cls: "tzs-btn tzs-header-more-btn aa-ws-nav-btn" });
    moreBtn.setAttribute("aria-label", "More options");
    applyIcon(moreBtn, "more-vertical", "⋮");
    setObsTip(moreBtn, "More options (view & pane actions)");
    moreBtn.addEventListener("click", (ev) => {
      if (this.plugin.shouldSuppressMenuReopen(moreBtn)) return;
      if (typeof openWorkspaceMoreMenu === "function") {
        openWorkspaceMoreMenu(this.app, this, ev, {
          anchorEl: moreBtn,
          sourcePluginId: "taxonomy-zotero-sync",
          sourcePluginName: "Zotero Desk",
          activeTab: this.activeTab || "sync",
          onOpenGuide: () => this.plugin.openQuickGuideModal(moreBtn),
          items: [
            { title: "Sync Zotero Now (Delta + Flush)", icon: "refresh-cw", onClick: () => { void this.plugin.syncNow({ interactive: true }); } },
            {
              title: "Create / Re-sync Literature Note (Selected Item)",
              icon: "file-plus",
              onClick: () => {
                const sel = this.plugin.getActiveInspectorItem();
                if (!sel) {
                  new Notice("Select an item in Zotero Desk first.");
                  return;
                }
                void this.plugin.syncItem(sel.libraryScope, sel.key, { revealInDesk: true });
              },
            },
            {
              title: "+ Add Subordinate Item Note (Selected Item)",
              icon: "sticky-note",
              onClick: () => {
                const sel = this.plugin.getActiveInspectorItem();
                if (!sel) {
                  new Notice("Select an item in Zotero Desk first.");
                  return;
                }
                void this.plugin.createChildNoteForItem(sel.libraryScope, sel.key, { sourceEl: moreBtn });
              },
            },
            { title: "Visual Import Template Studio…", icon: "layout-template", onClick: () => this.plugin.openTemplateStudioModal(moreBtn) },
            { title: "Zotero 2-Way Sync & Auto-Sync Settings…", icon: "sliders-horizontal", onClick: () => this.plugin.openSyncSettingsModal(moreBtn) },
            { title: "Search Annotations & Loupe…", icon: "search", onClick: () => this.plugin.openSearchModal("", moreBtn) },
          ],
        });
        return;
      }
      if (typeof Menu !== "function") return;
      const menu = new Menu();
      if (typeof this.onPaneMenu === "function") this.onPaneMenu(menu, "more-options");
      this.plugin.showMenu(menu, ev, moreBtn);
    });

    // Keep [BETA] [Cart] [Doctor] [?] [Orb] + ⋮ permanently pinned upper-right on Row 1;
    // Zotero Local API (:23119) indicator now lives cleanly in the Obsidian Status Bar.
    const overflowableItems = [syncWrap];
    const pinnedItems = [brandPair, moreBtn];
    let lastSplitIdx = -1;
    const layoutHeaderActions = () => {
      if (!head.isConnected) return;
      const win = (doc && doc.defaultView) || (typeof window !== "undefined" ? window : null);
      const cs = win && typeof win.getComputedStyle === "function" ? win.getComputedStyle(head) : null;
      const padX = cs ? (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) : 20;
      const headInnerW = Math.floor(head.clientWidth - padX);
      if (headInnerW <= 0) return;

      const logoW = (logoCol && logoCol.offsetWidth) || logoHost.offsetWidth || 0;
      let titleNatW = 0;
      let visTitleChildren = 0;
      for (let i = 0; i < titleRow.children.length; i++) {
        const ch = titleRow.children[i];
        const w = ch.offsetWidth || 0;
        if (w > 0) {
          const ccs = win && typeof win.getComputedStyle === "function" ? win.getComputedStyle(ch) : null;
          const mx = ccs ? (parseFloat(ccs.marginLeft) || 0) + (parseFloat(ccs.marginRight) || 0) : 0;
          titleNatW += (visTitleChildren > 0 ? 6 : 0) + w + mx;
          visTitleChildren++;
        }
      }
      const subW = subEl && subEl.offsetWidth > 0 ? (subEl.scrollWidth || subEl.offsetWidth) : 0;
      const brandNaturalW = Math.ceil(logoW + (logoW > 0 ? 10 : 0) + Math.max(titleNatW, subW)) + 6;
      const availW = headInnerW - brandNaturalW - 10;

      let usedW = 0;
      let keptVisible = 0;
      for (let i = pinnedItems.length - 1; i >= 0; i--) {
        const pw = pinnedItems[i].offsetWidth || 0;
        if (pw > 0) {
          usedW += pw + (keptVisible > 0 ? 5 : 0);
          keptVisible++;
        }
      }

      let splitIdx = overflowableItems.length;
      for (let i = overflowableItems.length - 1; i >= 0; i--) {
        const item = overflowableItems[i];
        const w = item.offsetWidth || 0;
        if (w <= 0) continue;
        const needed = w + (keptVisible > 0 ? 5 : 0);
        if (usedW + needed <= availW) {
          usedW += needed;
          keptVisible++;
          splitIdx = i;
        } else {
          break;
        }
      }
      if (splitIdx === lastSplitIdx) return;
      lastSplitIdx = splitIdx;

      for (let i = 0; i < overflowableItems.length; i++) {
        const item = overflowableItems[i];
        const isHidden = (item.offsetWidth || 0) <= 0;
        if (i < splitIdx && !isHidden) {
          overflow.appendChild(item);
        } else {
          right.appendChild(item);
        }
      }
      for (let i = 0; i < pinnedItems.length; i++) {
        right.appendChild(pinnedItems[i]);
      }
    };

    const RO = (doc && doc.defaultView && doc.defaultView.ResizeObserver) || (typeof ResizeObserver === "function" ? ResizeObserver : null);
    if (typeof RO === "function") {
      try {
        const ro = new RO(() => layoutHeaderActions());
        ro.observe(head);
        ro.observe(brand);
        this._headerResizeObserver = ro;
      } catch (_err) {}
    }
    const hostWin = doc && doc.defaultView ? doc.defaultView : null;
    if (hostWin && typeof hostWin.requestAnimationFrame === "function") {
      hostWin.requestAnimationFrame(() => layoutHeaderActions());
    } else if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => layoutHeaderActions());
    }
  }

  renderTabTray(root) {
    const tray = root.createDiv({ cls: "tzs-cc-tabs" });
    const leftTabs = tray.createDiv({ cls: "tzs-cc-tabs-left" });
    const tabs = [
      { id: "sync", label: "Library & Sync" },
      { id: "search", label: "Search & Loupe" },
      { id: "dual-pdf", label: "Dual-PDF Split" },
      { id: "eink", label: "E-Ink Import" },
      { id: "hygiene", label: "Hygiene" },
      { id: "migration", label: "Migration" },
    ];
    for (let i = 0; i < tabs.length; i++) {
      const t = tabs[i];
      const btn = leftTabs.createEl("button", { cls: "tzs-cc-tab-btn", text: t.label });
      if (this.activeTab === t.id) btn.addClass("is-active");
      setObsTip(btn, "Switch to " + t.label + " workspace");
      btn.addEventListener("click", () => {
        this.activeTab = t.id;
        this.render();
      });
    }

    const utils = tray.createDiv({ cls: "tzs-cc-tabs-utils" });
    const collectionsDocked = this.plugin.isCollectionsDockedInSidebar();
    const inspectorDocked = this.plugin.isInspectorDockedInSidebar();

    // ── Note & Template Creation Instrument Cluster (Lit Note · + Item Note · Templates) ──
    const resolveTrayTargetItem = () => {
      const rows = this.plugin.getSyncMatrixRows();
      const bs = this.plugin.browserState || {};
      return (bs.selectedItemId && rows.find((r) => r.id === bs.selectedItemId))
        || this.plugin.getActiveInspectorItem()
        || rows[0]
        || null;
    };

    const litBtn = utils.createEl("button", {
      type: "button",
      cls: "tzs-btn tzs-suite-icon-btn tzs-tab-util-btn tzs-tray-action-pill is-litnote",
    });
    renderZoteroRowVectorIcon(
      litBtn,
      { rowKind: "subitem", subType: "vault", isLiteratureNote: true, badge: { kind: "md" } },
      { size: 14, noTooltip: true, extraCls: "tzs-tray-pill-vico" }
    );

    const childBtn = utils.createEl("button", {
      type: "button",
      cls: "tzs-btn tzs-suite-icon-btn tzs-tab-util-btn tzs-tray-action-pill is-childnote",
    });
    renderZoteroRowVectorIcon(
      childBtn,
      { rowKind: "subitem", subType: "note", badge: { kind: "note" } },
      { size: 14, noTooltip: true, extraCls: "tzs-tray-pill-vico" }
    );

    const tplBtn = utils.createEl("button", {
      type: "button",
      cls: "tzs-btn tzs-suite-icon-btn tzs-tab-util-btn tzs-tray-action-pill is-templates tzs-tpl-studio-btn",
    });
    const tplIco = tplBtn.createSpan({ cls: "tzs-tray-pill-ico" });
    applyIcon(tplIco, "layout-template", "⊞");

    const syncTrayNoteButtons = () => {
      const sel = resolveTrayTargetItem();
      const tplCfg = this.plugin.getImportTemplatesConfig();
      const activeTpl = templateCore.getTemplateById(tplCfg, tplCfg.activeTemplateId);
      const activeTplName = activeTpl ? activeTpl.name : "Aporia Atelier Suite";
      const tplTip = "Visual Import Template Studio (Active: " + activeTplName + ") — Click to customize layout · Right-click to switch preset";
      tplBtn.setAttribute("aria-label", tplTip);
      setObsTip(tplBtn, tplTip);

      if (!sel) {
        litBtn.disabled = true;
        childBtn.disabled = true;
        litBtn.removeClass("is-synced", "is-delta");
        setObsTip(litBtn, "Obsidian Literature Note — Select a library item first");
        setObsTip(childBtn, "Add Subordinate Zotero Item Note — Select a library item first");
        return;
      }
      const shortTitle = String(sel.title || sel.displayLabel || sel.key).slice(0, 56);
      const hasLit = Boolean(sel.notePath);
      const isDelta = hasLit && sel.status === "pending";
      litBtn.disabled = false;
      litBtn.toggleClass("is-synced", hasLit && !isDelta);
      litBtn.toggleClass("is-delta", isDelta);
      const litTip = !hasLit
        ? ("Create Obsidian Literature Note under \"" + shortTitle + "\" (Template: " + activeTplName + " · Shift+Click to open · Right-click to choose template)")
        : isDelta
          ? ("Re-sync pending updates to Literature Note for \"" + shortTitle + "\" (Right-click for templates & open options)")
          : ("Literature Note synced for \"" + shortTitle + "\" — Click to reveal / open · Shift+Click to re-sync · Right-click for templates");
      litBtn.setAttribute("aria-label", litTip);
      setObsTip(litBtn, litTip);

      const editable = this.plugin.isLibraryScopeEditable(sel.libraryScope);
      childBtn.disabled = !editable;
      const childTip = editable
        ? ("Add subordinate Zotero Item Note under \"" + shortTitle + "\" — Click for blank note · Shift+Click or Right-click for Note Templates")
        : ("Cannot add subordinate Item Notes in read-only group library (" + (sel.libraryName || sel.libraryScope) + ")");
      childBtn.setAttribute("aria-label", childTip);
      setObsTip(childBtn, childTip);
    };
    this._syncTrayNoteButtons = syncTrayNoteButtons;
    syncTrayNoteButtons();

    litBtn.addEventListener("click", async (ev) => {
      const sel = resolveTrayTargetItem();
      if (!sel) return;
      if (!sel.notePath || sel.status === "pending" || (ev && ev.shiftKey)) {
        const created = await this.plugin.syncItem(sel.libraryScope, sel.key, { revealInDesk: true });
        if (created && ev && ev.shiftKey && !sel.notePath) {
          await this.plugin.openFileInObsidianPane(created, "tab", litBtn);
        }
        return;
      }
      const parentRowId = sel.id;
      const litSubId = parentRowId + ":vault:md";
      const bs = this.plugin.browserState;
      const alreadyExpandedAndSelected = Boolean(
        bs && bs.expandedItemIds && bs.expandedItemIds.has(parentRowId) && bs.selectedSubItemKey === litSubId
      );
      if (!alreadyExpandedAndSelected && bs) {
        if (bs.expandedItemIds) bs.expandedItemIds.add(parentRowId);
        bs.selectedItemId = parentRowId;
        bs.selectedSubItemKey = litSubId;
        this.plugin._pendingScrollToSubId = litSubId;
        this.plugin.refreshWorkspaceViews();
      }
      if (!(ev && ev.altKey)) {
        const f = this.app.vault.getAbstractFileByPath(sel.notePath);
        if (f instanceof TFile) {
          await this.plugin.openFileInObsidianPane(f, "tab", litBtn);
        }
      }
    });
    litBtn.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      const sel = resolveTrayTargetItem();
      this.plugin.openLiteratureNoteTemplateMenu(ev, sel, litBtn, () => this.render());
    });

    childBtn.addEventListener("click", async (ev) => {
      const sel = resolveTrayTargetItem();
      if (!sel || !this.plugin.isLibraryScopeEditable(sel.libraryScope)) return;
      if (ev && ev.shiftKey) {
        this.plugin.openChildNoteTemplateMenu(ev, sel, childBtn, () => this.render());
        return;
      }
      await this.plugin.createChildNoteForItem(sel.libraryScope, sel.key, { sourceEl: childBtn });
    });
    childBtn.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      const sel = resolveTrayTargetItem();
      this.plugin.openChildNoteTemplateMenu(ev, sel, childBtn, () => this.render());
    });

    tplBtn.addEventListener("click", () => this.plugin.openTemplateStudioModal(tplBtn));
    tplBtn.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      const sel = resolveTrayTargetItem();
      this.plugin.openLiteratureNoteTemplateMenu(ev, sel, tplBtn, () => this.render());
    });

    utils.createSpan({ cls: "tzs-tab-util-sep" });

    const lDockBtn = utils.createEl("button", {
      type: "button",
      cls: "tzs-btn tzs-suite-icon-btn tzs-tab-util-btn" + (collectionsDocked ? " is-active-toggle" : ""),
    });
    lDockBtn.setAttribute("aria-label", collectionsDocked ? "Move Collections back inline" : "Dock Collections to Left Sidebar");
    applyIcon(lDockBtn, "panel-left", "L");
    setObsTip(lDockBtn, collectionsDocked ? "Move Collections back inline" : "Dock Collections to Left Sidebar");
    lDockBtn.addEventListener("click", () => {
      if (collectionsDocked) this.plugin.undockCollectionsToInline();
      else this.plugin.dockCollectionsToLeftSidebar();
    });

    const rDockBtn = utils.createEl("button", {
      type: "button",
      cls: "tzs-btn tzs-suite-icon-btn tzs-tab-util-btn" + (inspectorDocked ? " is-active-toggle" : ""),
    });
    rDockBtn.setAttribute("aria-label", inspectorDocked ? "Move Inspector back inline" : "Dock Inspector to Right Sidebar");
    applyIcon(rDockBtn, "panel-right", "R");
    setObsTip(rDockBtn, inspectorDocked ? "Move Inspector back inline" : "Dock Inspector to Right Sidebar");
    rDockBtn.addEventListener("click", () => {
      if (inspectorDocked) this.plugin.undockInspectorToInline();
      else this.plugin.dockInspectorToRightSidebar();
    });

    utils.createSpan({ cls: "tzs-tab-util-sep" });

    const searchBtn = utils.createEl("button", { type: "button", cls: "tzs-btn tzs-suite-icon-btn tzs-tab-util-btn" });
    searchBtn.setAttribute("aria-label", "Quick Search — Instant <50ms annotation search modal");
    applyIcon(searchBtn, "search", "Q");
    setObsTip(searchBtn, "Quick Search — Instant <50ms annotation search modal");
    searchBtn.addEventListener("click", () => this.plugin.openSearchModal("", searchBtn));

    const isCardsLayout = this.plugin.settings.libraryLayoutMode === "cards";
    const layoutBtn = utils.createEl("button", {
      type: "button",
      cls: "tzs-btn tzs-suite-icon-btn tzs-tab-util-btn tzs-layout-toggle-btn" + (isCardsLayout ? " is-active-toggle" : ""),
    });
    const layoutTip = isCardsLayout
      ? "Switch to Zotero Desktop multi-column table view"
      : "Switch to Zotero Mobile / ZotLit Cards view";
    layoutBtn.setAttribute("aria-label", layoutTip);
    applyIcon(layoutBtn, isCardsLayout ? "table-2" : "layout-list", isCardsLayout ? "⊞" : "☰");
    setObsTip(layoutBtn, layoutTip);
    layoutBtn.addEventListener("click", async () => {
      this.plugin.settings.libraryLayoutMode = isCardsLayout ? "table" : "cards";
      await this.plugin.saveSettings();
      this.render();
    });

    const curMode = this.plugin.settings.themeMode || "auto";
    const themeLabel = curMode === "oled-dark" ? "OLED Dark" : curMode === "light" ? "Light" : "Native Obsidian";
    const themeIcon = curMode === "oled-dark" ? "moon" : curMode === "light" ? "sun" : "monitor";
    const nextMode = curMode === "auto" ? "oled-dark" : curMode === "oled-dark" ? "light" : "auto";
    const themeBtn = utils.createEl("button", { type: "button", cls: "tzs-btn tzs-suite-icon-btn tzs-tab-util-btn" });
    themeBtn.setAttribute("aria-label", "Theme: " + themeLabel + " — Click to cycle Native → OLED Dark → Light");
    applyIcon(themeBtn, themeIcon, "T");
    setObsTip(themeBtn, "Theme: " + themeLabel + " — Click to cycle Native → OLED Dark → Light");
    themeBtn.addEventListener("click", async () => {
      this.plugin.settings.themeMode = nextMode;
      await this.plugin.saveSettings();
      this.render();
    });

    const isCompact = Boolean(this.plugin.settings.compactMode);
    const compactBtn = utils.createEl("button", {
      type: "button",
      cls: "tzs-btn tzs-suite-icon-btn tzs-tab-util-btn tzs-compact-btn" + (isCompact ? " is-active-toggle" : ""),
    });
    compactBtn.setAttribute("aria-label", isCompact ? "Exit Compact Mode — Restore full header and banner" : "Compact Mode — Shrink header, hide banner, and tighten rows");
    applyIcon(compactBtn, isCompact ? "maximize-2" : "minimize-2", isCompact ? "⤢" : "⤡");
    setObsTip(compactBtn, isCompact ? "Exit Compact Mode — Restore full header and banner" : "Compact Mode — Shrink header, hide banner, and tighten rows");
    compactBtn.addEventListener("click", async () => {
      this.plugin.settings.compactMode = !isCompact;
      await this.plugin.saveSettings();
      this.render();
    });
  }

  renderTabBanner(root, effTheme) {
    const metaMap = {
      sync: {
        kicker: "INCREMENTAL DELTA SYNC",
        heading: "Personal & Group Libraries with Anti-Overwrite Notes",
        desc: "Zotero 7/8/10 Official Local API (localhost:" + (Number(this.plugin.settings.localPort) || 23119) + "/api) with since=<lastVersion> cursors, native citationKey resolution, and ^block-id preservation.",
        accent: "#cc2936",
      },
      search: {
        kicker: "INSTANT INDEX & HOVER LOUPE",
        heading: "Sub-50ms Annotation Search & PDF Crop Preview",
        desc: "Filter highlights, underlines, notes, and crops by 9-slot color, collection, library, origin, and attachment type with live PDF.js region rendering.",
        accent: "#38bdf8",
      },
      "dual-pdf": {
        kicker: "DIALECTICAL COMPARISON",
        heading: "Side-by-Side Dual-PDF Split & Provenance-Safe Callouts",
        desc: "Pair passages across two PDFs (Supports, Contradicts, Extends, Methodological Critique) and emit Layer 4-compatible [!quote] blocks + optional Related Item link.",
        accent: "#34d399",
      },
      eink: {
        kicker: "TABLET & E-INK NORMALIZER",
        heading: "Import Annotated PDFs (iPad / Onyx Boox / reMarkable / Kindle Scribe)",
        desc: "Read embedded /Annots via built-in PDF.js, snap device highlight colors to your active 9-slot palette with CIE Lab preview, and bypass cloud caps.",
        accent: "#a78bfa",
      },
      hygiene: {
        kicker: "LIBRARY SENTINEL",
        heading: "APA 7 Case Linter, Preprint Upgrades & Hygiene Audit",
        desc: "Instant offline scan across your library for APA 7 sentence-case titles, preprint upgrade candidates (opt-in Crossref lookup), missing PDFs, duplicates, and metadata gaps.",
        accent: "#14b8a6",
      },
      migration: {
        kicker: "ONE-TIME NON-DESTRUCTIVE MIGRATION",
        heading: "Migrate from ZotLit + ZotFlow Bridge",
        desc: "Import storage path, libraries, and note folders; wrap legacy ZF_NOTE_BEG / [!zotflow-*] / data-annotation zones into TNT_SYNC_START/END while keeping prose intact.",
        accent: "#fbbf24",
      },
    };
    const meta = metaMap[this.activeTab] || metaMap.sync;
    const isRolled = Boolean(this.plugin.settings.bannerCollapsed);
    if (isRolled) {
      const strip = root.createDiv({ cls: "tzs-page-banner is-rolled-up" });
      strip.style.setProperty("--tzs-banner-accent", meta.accent);
      setObsTip(strip, "Expand graphic banner");
      strip.createSpan({ cls: "tzs-page-banner-kicker", text: meta.kicker });
      strip.createSpan({ cls: "tzs-page-banner-rolled-title", text: meta.heading });
      const expBtn = strip.createEl("button", { type: "button", cls: "tzs-cc-drawer-expand-btn tzs-banner-toggle-btn", text: "▾" });
      setObsTip(expBtn, "Expand graphic banner");
      const expandBanner = async () => {
        this.plugin.settings.bannerCollapsed = false;
        await this.plugin.saveSettings();
        this.render();
      };
      expBtn.addEventListener("click", (ev) => { ev.stopPropagation(); expandBanner(); });
      strip.addEventListener("click", expandBanner);
      return;
    }

    const banner = root.createDiv({ cls: "tzs-page-banner" });
    banner.style.setProperty("--tzs-banner-accent", meta.accent);
    const graphic = banner.createDiv({ cls: "tzs-page-banner-graphic" });
    bento.mountSvg(graphic, bento.renderTabBannerSVG(this.activeTab, effTheme));
    const copy = banner.createDiv({ cls: "tzs-page-banner-copy" });
    const titleRow = copy.createDiv({ cls: "tzs-page-banner-title-row" });
    titleRow.createSpan({ cls: "tzs-page-banner-kicker", text: meta.kicker });
    titleRow.createEl("h3", { cls: "tzs-page-banner-title", text: meta.heading });
    copy.createDiv({ cls: "tzs-page-banner-desc", text: meta.desc });
    const colBtn = banner.createEl("button", { type: "button", cls: "tzs-cc-drawer-expand-btn tzs-banner-toggle-btn", text: "▴" });
    setObsTip(colBtn, "Roll up graphic banner for more vertical space");
    colBtn.addEventListener("click", async () => {
      this.plugin.settings.bannerCollapsed = true;
      await this.plugin.saveSettings();
      this.render();
    });
  }

  // ── Tab 1: Zotero-Native 3-Pane Library Browser & Sync ────────────────

  renderSyncTab(body) {
    const s = this.plugin.settings;
    const bs = this.plugin.browserState;
    const allRows = this.plugin.getSyncMatrixRows();
    const libs = this.plugin.getIndexedLibraries();
    const { libTrees, colLabelByKey } = buildLibraryTrees(libs, allRows);
    const collectionsDocked = this.plugin.isCollectionsDockedInSidebar();
    const inspectorDocked = this.plugin.isInspectorDockedInSidebar();

    // Active collection descendant set (when filtering a parent collection).
    let activeCollectionKeySet = null;
    if (bs.activeCollectionKey && bs.libraryFilter !== "all") {
      activeCollectionKeySet = core.collectDescendantCollectionKeys(
        libTrees.get(bs.libraryFilter) || [],
        bs.activeCollectionKey
      );
    }

    // Active saved search / publications / duplicates / trash scoping
    const isTrashView = bs.activeVirtualScope === "trash";
    let allowedIds = null;
    let activeSavedSearchObj = null;
    let trashDisplayRows = [];
    if (bs.activeVirtualScope === "saved-search" && bs.activeSavedSearchKey) {
      const libObj = libs.find((l) => l.apiPath === bs.libraryFilter) || libs.find((l) => l.type !== "group") || libs[0];
      const ssList = (libObj && Array.isArray(libObj.savedSearches)) ? libObj.savedSearches : [];
      activeSavedSearchObj = ssList.find((x) => x && x.key === bs.activeSavedSearchKey) || null;
      allowedIds = new Set();
      if (libObj && activeSavedSearchObj && Array.isArray(activeSavedSearchObj.topKeys)) {
        for (let k = 0; k < activeSavedSearchObj.topKeys.length; k++) {
          allowedIds.add(libObj.apiPath + ":" + String(activeSavedSearchObj.topKeys[k]).toUpperCase());
        }
      }
    } else if (bs.activeVirtualScope === "publications") {
      const libObj = libs.find((l) => l.apiPath === bs.libraryFilter) || libs.find((l) => l.type !== "group") || libs[0];
      allowedIds = new Set();
      if (libObj && Array.isArray(libObj.publicationKeys)) {
        for (let k = 0; k < libObj.publicationKeys.length; k++) {
          allowedIds.add(libObj.apiPath + ":" + String(libObj.publicationKeys[k]).toUpperCase());
        }
      }
    } else if (bs.activeVirtualScope === "duplicates") {
      allowedIds = this.plugin.getDuplicateItemIds(bs.libraryFilter !== "all" ? bs.libraryFilter : null);
    } else if (isTrashView) {
      const libObj = libs.find((l) => l.apiPath === bs.libraryFilter) || libs.find((l) => l.type !== "group") || libs[0];
      trashDisplayRows = (libObj && Array.isArray(libObj.trashItems)) ? libObj.trashItems : [];
    }

    if (!(bs.activeTags instanceof Set)) bs.activeTags = new Set();
    const filteredRaw = isTrashView
      ? core.filterLibraryRows(trashDisplayRows, { query: this.queryText })
      : core.filterLibraryRows(allRows, {
        libraryScope: bs.libraryFilter,
        collectionKey: bs.activeCollectionKey,
        collectionKeySet: activeCollectionKeySet,
        allowedIds,
        virtualScope: bs.activeVirtualScope,
        tags: bs.activeTags,
        query: this.queryText,
      });
    const isRecentView = bs.activeVirtualScope === "recently-read";
    const sortBy = isRecentView && !bs.userSortedInRecent ? "lastRead" : (s.sortBy || "dateModified");
    const sortDir = isRecentView && !bs.userSortedInRecent ? "desc" : (s.sortDir === "asc" ? "asc" : "desc");
    const filtered = core.sortLibraryRows(filteredRaw, sortBy, sortDir);
    const shownCount = Math.min(filtered.length, bs.tableDisplayLimit);
    const visibleRows = filtered.slice(0, shownCount);

    // Resolve selected item & its annotations for Inspector badge/body.
    const selectedItem = filtered.find((r) => r.id === bs.selectedItemId)
      || allRows.find((r) => r.id === bs.selectedItemId)
      || visibleRows[0]
      || null;
    if (selectedItem && !bs.selectedItemId) bs.selectedItemId = selectedItem.id;
    const itemAnns = selectedItem ? this.plugin.getAnnotationsForItem(selectedItem.libraryScope, selectedItem.key) : [];

    // 3-Pane container
    const leftPx = Math.max(150, Math.min(340, Number(s.leftPanePx) || 220));
    const rightPx = Math.max(230, Math.min(520, Number(s.rightPanePx) || 320));
    const threePane = body.createDiv({ cls: "tzs-3pane" });
    threePane.style.setProperty("--tzs-left-px", leftPx + "px");
    threePane.style.setProperty("--tzs-right-px", rightPx + "px");

    // ── Pane 1 (Left): Libraries, Nested Collections, Quick Views & Tags ──
    if (!collectionsDocked) {
      if (s.leftPaneCollapsed) {
        const lRail = threePane.createDiv({ cls: "tzs-cc-collapsed-drawer is-left" });
        setObsTip(lRail, "Expand Libraries & Collections tree");
        const expBtn = lRail.createEl("button", { cls: "tzs-cc-drawer-expand-btn", text: "›" });
        setObsTip(expBtn, "Expand Libraries & Collections tree");
        const expandLeft = async () => {
          s.leftPaneCollapsed = false;
          await this.plugin.saveSettings();
          this.render();
        };
        expBtn.addEventListener("click", (ev) => { ev.stopPropagation(); expandLeft(); });
        lRail.createDiv({ cls: "tzs-cc-drawer-vlabel", text: "COLLECTIONS" });
        lRail.addEventListener("click", expandLeft);
      } else {
        const treePane = threePane.createDiv({ cls: "tzs-tree-pane" });
        const tHead = treePane.createDiv({ cls: "tzs-tree-head" });
        renderCollectionsHeaderBar(this.plugin, tHead, libs, libTrees, () => this.plugin.refreshWorkspaceViews(), {
          isDocked: false,
          onCollapseInline: () => this.render(),
        });

        const tBody = treePane.createDiv({ cls: "tzs-tree-body" });
        renderCollectionsTreeBody(this.plugin, tBody, allRows, libs, libTrees, () => this.plugin.refreshWorkspaceViews());

        const lResizer = threePane.createDiv({ cls: "tzs-cc-resizer" });
        setObsTip(lResizer, "Drag to resize Collections tree · Double-click to reset");
        this.bindPixelResizer(lResizer, threePane, "--tzs-left-px", 150, 340, 220, false, async (px) => {
          s.leftPanePx = px;
          await this.plugin.saveSettings();
        });
      }
    }

    // ── Pane 2 (Center): Toolbar, Batch Bar, Sortable Table & Pager ───────
    const centerPane = threePane.createDiv({ cls: "tzs-center-pane" });

    const toolbar = centerPane.createDiv({ cls: "tzs-center-toolbar" });
    const searchRow = toolbar.createDiv({ cls: "tzs-center-search-row" });
    const searchWrap = searchRow.createDiv({ cls: "tzs-center-search-wrap" + (this.queryText ? " has-query" : "") });
    const searchInput = searchWrap.createEl("input", { cls: "tzs-cc-search-input tzs-center-search", type: "text", attr: { "aria-label": "Search Zotero library items" } });
    searchInput.placeholder = "Search title, author, citekey…";
    searchInput.value = this.queryText;
    const countBadge = searchWrap.createSpan({ cls: "tzs-search-count-badge", text: filtered.length === 1 ? "1 item" : (filtered.length + " items") });
    setObsTip(countBadge, filtered.length + " matching item(s) in current view");
    const searchClrBtn = searchWrap.createEl("button", { type: "button", cls: "tzs-search-clear-btn", text: "×" });
    searchClrBtn.toggleClass("is-hidden", !this.queryText);
    setObsTip(searchClrBtn, "Clear search");
    searchClrBtn.addEventListener("click", () => {
      this.queryText = "";
      searchInput.value = "";
      searchClrBtn.addClass("is-hidden");
      searchWrap.removeClass("has-query");
      bs.tableDisplayLimit = 200;
      this._pendingFocus = { role: "main-search", selStart: 0, selEnd: 0 };
      this.render();
    });

    const isDense = s.tableDensity === "dense";
    const isCardsLayout = s.libraryLayoutMode === "cards";
    const expandableVisible = visibleRows.filter((r) => r.children && r.children.length > 0);
    const searchActs = searchRow.createDiv({ cls: "tzs-center-search-acts" });
    if (expandableVisible.length > 0) {
      const anyExpanded = expandableVisible.some((r) => bs.expandedItemIds.has(r.id));
      const expAllBtn = searchActs.createEl("button", {
        type: "button",
        cls: "tzs-btn tzs-suite-icon-btn tzs-toolbar-icon-btn tzs-exp-all-btn" + (anyExpanded ? " is-active-toggle" : ""),
      });
      applyIcon(expAllBtn, anyExpanded ? "chevrons-down-up" : "chevrons-up-down", anyExpanded ? "▾" : "▸");
      setObsTip(expAllBtn, anyExpanded ? "Collapse all expanded sub-items" : "Expand visible rows to show PDFs, Visual Books & Zotero notes");
      expAllBtn.addEventListener("click", () => {
        if (anyExpanded) {
          bs.expandedItemIds.clear();
        } else {
          for (let i = 0; i < expandableVisible.length; i++) bs.expandedItemIds.add(expandableVisible[i].id);
        }
        this.render();
      });
    }
    const densityBtn = searchActs.createEl("button", {
      type: "button",
      cls: "tzs-btn tzs-suite-icon-btn tzs-toolbar-icon-btn tzs-density-btn" + (isDense ? " is-active-toggle" : ""),
    });
    applyIcon(densityBtn, isDense ? "rows-3" : "align-justify", "≡");
    setObsTip(densityBtn, isDense ? "Switch to comfortable row spacing" : "Switch to dense single-line spacing");
    densityBtn.addEventListener("click", async () => {
      s.tableDensity = isDense ? "comfortable" : "dense";
      await this.plugin.saveSettings();
      this.render();
    });
    const colsBtn = searchActs.createEl("button", {
      type: "button",
      cls: "tzs-btn tzs-suite-icon-btn tzs-toolbar-icon-btn tzs-cols-btn",
    });
    applyIcon(colsBtn, "columns-3", "⊞");
    setObsTip(colsBtn, "Toggle columns, badge style, or reset widths (or right-click table header)");
    colsBtn.addEventListener("click", (ev) => {
      if (this.plugin.shouldSuppressMenuReopen(colsBtn)) return;
      this.openColumnMenu(ev, colsBtn);
    });

    const missingInScope = isTrashView ? [] : filtered.filter((r) => r.status === "missing");
    const batchActive = Boolean(this.plugin._batchSyncState && this.plugin._batchSyncState.running);
    const hasSelection = this.selectedRowKeys.size > 0;
    const scopeName = bs.activeCollectionKey
      ? (colLabelByKey.get(bs.libraryFilter + ":" + bs.activeCollectionKey) || "Collection")
      : (activeSavedSearchObj ? activeSavedSearchObj.name : (bs.activeVirtualScope ? "View" : "List"));
    const hasActiveChips = Boolean(bs.activeCollectionKey || bs.activeVirtualScope || (bs.activeTags && bs.activeTags.size > 0));
    const showImportBtn = missingInScope.length > 0 && !batchActive && !hasSelection && !isTrashView;

    if (hasActiveChips) {
      const crumbs = toolbar.createDiv({ cls: "tzs-cc-pill-group tzs-active-filter-bar" });
      if (bs.activeCollectionKey) {
        let cLabel = colLabelByKey.get(bs.libraryFilter + ":" + bs.activeCollectionKey) || "";
        if (!cLabel) {
          colLabelByKey.forEach((v, k) => {
            if (!cLabel && k.endsWith(":" + bs.activeCollectionKey)) cLabel = v;
          });
        }
        const chip = crumbs.createEl("button", { cls: "tzs-cc-pill is-active", text: "Collection: " + (cLabel || bs.activeCollectionKey) + " ×" });
        chip.addEventListener("click", () => { bs.activeCollectionKey = null; this.plugin.refreshWorkspaceViews(); });
      }
      if (bs.activeVirtualScope) {
        const vLabels = {
          unfiled: "Unfiled Items",
          "with-pdf": "With PDFs",
          synced: "Synced Notes",
          pending: "Pending Delta",
          "local-edits": "Local Edits",
          "recently-read": "Recently Read",
          unimported: "Unimported",
          "saved-search": activeSavedSearchObj ? activeSavedSearchObj.name : "Saved Search",
          publications: "My Publications",
          duplicates: "Duplicate Items",
          trash: "Trash",
        };
        const chip = crumbs.createEl("button", { cls: "tzs-cc-pill is-active", text: "View: " + (vLabels[bs.activeVirtualScope] || bs.activeVirtualScope) + " ×" });
        chip.addEventListener("click", () => {
          bs.activeVirtualScope = null;
          bs.activeSavedSearchKey = null;
          bs.userSortedInRecent = false;
          this.plugin.refreshWorkspaceViews();
        });
      }
      if (bs.activeTags && bs.activeTags.size > 0) {
        bs.activeTags.forEach((tg) => {
          const chip = crumbs.createEl("button", { cls: "tzs-cc-pill is-active", text: "Tag: " + tg + " ×" });
          chip.addEventListener("click", () => {
            bs.activeTags.delete(tg);
            this.plugin.refreshWorkspaceViews();
          });
        });
      }
    }

    if (isTrashView) {
      toolbar.createDiv({
        cls: "tzs-picker-mode-note tzs-mt-xs",
        text: "Zotero Trash (read-only snapshot) — restore or permanently empty items inside Zotero Desktop.",
      });
    }

    // Batch Action Bar (visible while batch running OR rows selected; updates in-place on selection changes)
    const batchBarHost = centerPane.createDiv({ cls: "tzs-batch-bar-host" });
    let listBodyEl = null;
    let headerAllChkEl = null;
    let visibleRowsRef = visibleRows;

    const renderBatchBar = () => {
      batchBarHost.empty();
      const batchSt = this.plugin._batchSyncState;
      if (batchSt && batchSt.running) {
        const batchBar = batchBarHost.createDiv({ cls: "tzs-batch-bar is-running" });
        const pct = batchSt.total > 0 ? Math.min(100, Math.round((batchSt.done / batchSt.total) * 100)) : 0;
        batchBar.createSpan({
          cls: "tzs-cc-cell-pill is-outdated",
          text: "Importing " + batchSt.done + "/" + batchSt.total + " (" + pct + "%)" + (batchSt.label ? " · " + batchSt.label : ""),
        });
        const progTrack = batchBar.createDiv({ cls: "tzs-batch-prog-track" });
        const progFill = progTrack.createDiv({ cls: "tzs-batch-prog-fill" });
        progFill.style.width = pct + "%";
        const cancelBtn = batchBar.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Cancel" });
        cancelBtn.addEventListener("click", () => {
          batchSt.cancelled = true;
          cancelBtn.disabled = true;
          cancelBtn.textContent = "Cancelling…";
        });
      } else if (this.selectedRowKeys.size > 0) {
        const batchBar = batchBarHost.createDiv({ cls: "tzs-batch-bar" });
        batchBar.createSpan({ cls: "tzs-cc-cell-pill is-ok", text: this.selectedRowKeys.size + " selected" });
        const selectedRows = allRows.filter((r) => this.selectedRowKeys.has(r.id));
        const selMissing = selectedRows.filter((r) => r.status === "missing");

        if (selMissing.length > 0) {
          const impSelBtn = batchBar.createEl("button", {
            type: "button",
            cls: "tzs-btn tzs-cc-mini-btn is-import-violet",
            text: "+ Import (" + selMissing.length + ")",
          });
          setObsTip(impSelBtn, "Import Obsidian Literature Notes for the " + selMissing.length + " missing/unimported selected item(s)");
          impSelBtn.addEventListener("click", () => {
            this.plugin.batchSyncItems(selMissing, {
              mode: "import-missing",
              label: selMissing.length + " selected",
              onDone: () => {
                this.selectedRowKeys.clear();
                this.render();
              },
            });
          });
        }

        if (missingInScope.length > selMissing.length) {
          const impScopeBtn = batchBar.createEl("button", {
            type: "button",
            cls: "tzs-btn tzs-cc-mini-btn tzs-import-all-btn is-import-violet",
            text: "+ Import Scope (" + missingInScope.length + ")",
          });
          setObsTip(impScopeBtn, "Import Literature Notes for all " + missingInScope.length + " missing/unimported item(s) in " + scopeName + " (confirms if >25)");
          impScopeBtn.addEventListener("click", () => {
            this.plugin.batchSyncItems(missingInScope, {
              mode: "import-missing",
              label: scopeName,
              onDone: () => {
                this.selectedRowKeys.clear();
                this.render();
              },
            });
          });
        }

        const allSelSynced = selectedRows.length > 0 && selectedRows.every((r) => r.status === "synced" && !r.hasLocalEdits);
        const syncSelBtn = batchBar.createEl("button", {
          type: "button",
          cls: "tzs-btn tzs-cc-mini-btn " + (allSelSynced ? "is-resync-synced" : "is-resync-amber"),
        });
        syncSelBtn.createSpan({ text: "Re-Sync All (" });
        syncSelBtn.createSpan({ cls: "tzs-resync-count", text: String(selectedRows.length) });
        syncSelBtn.createSpan({ text: ")" });
        setObsTip(syncSelBtn, allSelSynced ? "All selected items are synced — click to force re-sync" : "Re-sync selected items to update Literature Notes");
        syncSelBtn.addEventListener("click", () => {
          this.plugin.batchSyncItems(selectedRows, {
            mode: "sync-all",
            label: selectedRows.length + " selected",
            onDone: () => {
              this.selectedRowKeys.clear();
              this.render();
            },
          });
        });

        const openSelBtn = batchBar.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn", text: "Open in Zotero" });
        openSelBtn.addEventListener("click", async () => {
          const cap = Math.min(5, selectedRows.length);
          for (let i = 0; i < cap; i++) {
            await this.plugin.openZoteroTarget(selectedRows[i].selectUri);
          }
          if (selectedRows.length > 5) new Notice("Opened first 5 of " + selectedRows.length + " selected items in Zotero.");
        });

        const copyCkBtn = batchBar.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn", text: "Copy Citekeys" });
        copyCkBtn.addEventListener("click", async () => {
          const citeList = selectedRows.map((r) => "@" + r.citekey).join(", ");
          await copyTextSafe(citeList, getSafeDoc(copyCkBtn));
          new Notice("Copied " + selectedRows.length + " citekey(s).");
        });

        const clrBtn = batchBar.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn", text: "Clear" });
        clrBtn.addEventListener("click", () => {
          this.selectedRowKeys.clear();
          this._lastSelectionAnchorId = null;
          syncSelectionVisuals();
        });
      }
    };

    const syncSelectionVisuals = () => {
      if (listBodyEl) {
        const rowNodes = listBodyEl.querySelectorAll("[data-row-id]");
        for (let i = 0; i < rowNodes.length; i++) {
          const rn = rowNodes[i];
          const rid = rn.dataset && rn.dataset.rowId;
          const checked = Boolean(rid && this.selectedRowKeys.has(rid));
          rn.toggleClass("is-checked-row", checked);
          const cb = rn.querySelector('input[type="checkbox"]');
          if (cb && cb.checked !== checked) cb.checked = checked;
        }
      }
      if (headerAllChkEl) {
        headerAllChkEl.checked = visibleRowsRef.length > 0 && visibleRowsRef.every((r) => this.selectedRowKeys.has(r.id));
      }
      renderBatchBar();
    };

    const markSelectedRowInPlace = (targetRowEl) => {
      if (!listBodyEl || !targetRowEl) return;
      const prevSel = listBodyEl.querySelectorAll(".is-selected-row");
      for (let i = 0; i < prevSel.length; i++) {
        if (prevSel[i] !== targetRowEl) prevSel[i].removeClass("is-selected-row");
      }
      targetRowEl.addClass("is-selected-row");
      if (typeof this._syncTrayNoteButtons === "function") this._syncTrayNoteButtons();
    };

    renderBatchBar();

    // Sortable, Draggable, Resizable, Toggleable Sticky-Header Table OR Zotero Mobile / ZotLit Cards View
    const visColsMap = s.visibleColumns || DEFAULT_VISIBLE_COLUMNS;
    const colWidths = s.columnWidths || {};
    const savedOrder = Array.isArray(s.columnOrder) ? s.columnOrder : [];
    const orderedCols = [];
    const seenColIds = new Set();
    for (let oi = 0; oi < savedOrder.length; oi++) {
      const found = LIBRARY_COLUMNS.find((c) => c.id === savedOrder[oi]);
      if (found && !seenColIds.has(found.id)) {
        orderedCols.push(found);
        seenColIds.add(found.id);
      }
    }
    for (let oi = 0; oi < LIBRARY_COLUMNS.length; oi++) {
      if (!seenColIds.has(LIBRARY_COLUMNS[oi].id)) {
        orderedCols.push(LIBRARY_COLUMNS[oi]);
        seenColIds.add(LIBRARY_COLUMNS[oi].id);
      }
    }
    const visibleCols = orderedCols.filter((c) => c.required || Boolean(visColsMap[c.id]) || (isRecentView && c.id === "lastRead"));
    const getColW = (c) => {
      const saved = Number(colWidths[c.id]);
      if (Number.isFinite(saved) && saved > 0) return Math.max(c.minPx, Math.min(c.maxPx, Math.round(saved)));
      return c.defaultPx;
    };

    const tableWrap = centerPane.createDiv({
      cls: "tzs-cc-table-wrap tzs-center-table-wrap"
        + (isDense ? " is-dense-list" : "")
        + (isCardsLayout ? " is-cards-layout" : ""),
    });
    tableWrap.setAttribute("tabindex", "0");

    if (isCardsLayout) {
      const cardsHead = tableWrap.createDiv({ cls: "tzs-cards-head" });
      const allChk = cardsHead.createEl("input", { type: "checkbox", attr: { "aria-label": "Select all visible items" } });
      headerAllChkEl = allChk;
      setObsTip(allChk, "Select all visible items for batch import, re-sync, or citekey copy");
      allChk.checked = visibleRows.length > 0 && visibleRows.every((r) => this.selectedRowKeys.has(r.id));
      allChk.addEventListener("change", () => {
        if (allChk.checked) {
          for (let i = 0; i < visibleRows.length; i++) this.selectedRowKeys.add(visibleRows[i].id);
        } else {
          for (let i = 0; i < visibleRows.length; i++) this.selectedRowKeys.delete(visibleRows[i].id);
        }
        syncSelectionVisuals();
      });
      cardsHead.createSpan({ cls: "tzs-cards-head-label", text: "Library" });
      if (showImportBtn) {
        const impCardsBtn = cardsHead.createEl("button", {
          type: "button",
          cls: "tzs-btn tzs-cc-mini-btn tzs-th-import-btn is-import-violet",
          text: "+ Import (" + missingInScope.length + ")",
        });
        setObsTip(impCardsBtn, "Create Literature Notes for all " + missingInScope.length + " missing/unimported item(s) in " + scopeName + " (confirms if >25)");
        impCardsBtn.addEventListener("click", () => {
          this.plugin.batchSyncItems(missingInScope, {
            mode: "import-missing",
            label: scopeName,
            onDone: () => this.render(),
          });
        });
      }
      const sortMeta = LIBRARY_COLUMNS.find((c) => c.id === sortBy) || { label: "Modified" };
      const sortBtn = cardsHead.createEl("button", {
        type: "button",
        cls: "tzs-btn tzs-cc-mini-btn tzs-cards-sort-btn",
        text: "Sort: " + sortMeta.label + (sortDir === "asc" ? " ▲" : " ▼"),
      });
      setObsTip(sortBtn, "Click to cycle sort field (or switch to Table view for column headers)");
      sortBtn.addEventListener("click", (ev) => {
        if (typeof Menu !== "function") return;
        if (this.plugin.shouldSuppressMenuReopen(sortBtn)) return;
        const menu = new Menu();
        ["lastRead", "dateModified", "dateAdded", "title", "creators", "year", "annotationCount", "status"].forEach((cid) => {
          const cm = LIBRARY_COLUMNS.find((c) => c.id === cid);
          if (!cm) return;
          menu.addItem((mi) => {
            mi.setTitle(cm.label + (sortBy === cid ? (sortDir === "asc" ? " ▲" : " ▼") : ""));
            if (typeof mi.setChecked === "function") mi.setChecked(sortBy === cid);
            mi.onClick(async () => {
              if (isRecentView) bs.userSortedInRecent = true;
              if (s.sortBy === cid) s.sortDir = s.sortDir === "asc" ? "desc" : "asc";
              else {
                s.sortBy = cid;
                s.sortDir = (cid === "title" || cid === "creators") ? "asc" : "desc";
              }
              await this.plugin.saveSettings();
              this.render();
            });
          });
        });
        this.plugin.showMenu(menu, ev, sortBtn);
      });

      const cardList = tableWrap.createDiv({ cls: "tzs-mobile-cards-list" });
      listBodyEl = cardList;
      if (!visibleRows.length) {
        cardList.createDiv({
          cls: "tzs-empty",
          text: allRows.length
            ? "No items match the active filters."
            : "No Zotero items indexed yet. Start Zotero Desktop (Local API enabled) and click Sync Now.",
        });
      } else {
        const visibleIds = visibleRows.map((r) => r.id);
        if (!bs.expandedAnnotationItemIds) bs.expandedAnnotationItemIds = new Set();
        if (!bs.collapsedAttachmentAnnIds) bs.collapsedAttachmentAnnIds = new Set();
        if (!bs.annSubrowLimitByItem) bs.annSubrowLimitByItem = new Map();
        const isLightMobileUi = this.plugin.getEffectiveTheme(getSafeDoc(cardList)) === "light";
        for (let i = 0; i < visibleRows.length; i++) {
          const item = visibleRows[i];
          const children = Array.isArray(item.children) ? item.children : [];
          const hasKids = children.length > 0;
          const isExpanded = hasKids && bs.expandedItemIds.has(item.id);
          const rawItemAnns = item.annotationCount > 0
            ? this.plugin.getAnnotationsForItem(item.libraryScope, item.key)
            : [];
          const annOrg = rawItemAnns.length > 0
            ? core.organizeItemAnnotationsForDesk(children, rawItemAnns)
            : null;
          const hasAnns = Boolean(annOrg && annOrg.totalCount > 0);
          const isAnnExpanded = hasAnns && bs.expandedAnnotationItemIds.has(item.id);
          const isChecked = this.selectedRowKeys.has(item.id);

          const card = cardList.createDiv({
            cls: "tzs-mobile-card-row"
              + (selectedItem && selectedItem.id === item.id && !bs.selectedSubItemKey ? " is-selected-row" : "")
              + (isChecked ? " is-checked-row" : ""),
          });
          card.dataset.rowId = item.id;

          card.addEventListener("click", (ev) => {
            if (ev && ev.shiftKey) {
              ev.preventDefault();
              const doc = getSafeDoc(card);
              const win = doc && doc.defaultView ? doc.defaultView : null;
              if (win && typeof win.getSelection === "function") {
                try { win.getSelection().removeAllRanges(); } catch (_err) {}
              }
              const anchor = this._lastSelectionAnchorId || bs.selectedItemId || item.id;
              const range = core.computeShiftRangeIds(visibleIds, anchor, item.id);
              for (let ri = 0; ri < range.length; ri++) this.selectedRowKeys.add(range[ri]);
              this._lastSelectionAnchorId = item.id;
              bs.selectedItemId = item.id;
              bs.selectedSubItemKey = null;
              syncSelectionVisuals();
              markSelectedRowInPlace(card);
              this.plugin.refreshInspectorViews();
              return;
            }
            if (ev && (ev.ctrlKey || ev.metaKey)) {
              ev.preventDefault();
              if (this.selectedRowKeys.has(item.id)) this.selectedRowKeys.delete(item.id);
              else this.selectedRowKeys.add(item.id);
              this._lastSelectionAnchorId = item.id;
              bs.selectedItemId = item.id;
              bs.selectedSubItemKey = null;
              syncSelectionVisuals();
              markSelectedRowInPlace(card);
              this.plugin.refreshInspectorViews();
              return;
            }
            this._lastSelectionAnchorId = item.id;
            bs.selectedItemId = item.id;
            bs.selectedSubItemKey = null;
            if (inspectorDocked && listBodyEl) {
              markSelectedRowInPlace(card);
              this.plugin.refreshInspectorViews();
            } else {
              this.render();
              this.plugin.refreshInspectorViews();
            }
          });
          card.addEventListener("dblclick", async () => {
            if (item.notePath) {
              const f = this.app.vault.getAbstractFileByPath(item.notePath);
              if (f instanceof TFile) {
                await this.plugin.openFileInObsidianPane(f, "tab", card);
                return;
              }
            }
            const created = await this.plugin.syncItem(item.libraryScope, item.key);
            if (created) await this.plugin.openFileInObsidianPane(created, "tab", card);
            this.render();
          });
          card.addEventListener("contextmenu", (ev) => {
            ev.preventDefault();
            const batchSel = this.selectedRowKeys.has(item.id) && this.selectedRowKeys.size > 1
              ? allRows.filter((r) => this.selectedRowKeys.has(r.id))
              : null;
            if (!batchSel && bs.selectedItemId !== item.id) {
              this._lastSelectionAnchorId = item.id;
              bs.selectedItemId = item.id;
              bs.selectedSubItemKey = null;
              markSelectedRowInPlace(card);
              this.plugin.refreshInspectorViews();
            }
            this.plugin.openItemContextMenu(ev, item, () => this.render(), batchSel);
          });

          const chkStack = card.createDiv({ cls: "tzs-chk-twisty-stack" });
          const chk = chkStack.createEl("input", { type: "checkbox", cls: "tzs-card-chk", attr: { "aria-label": "Select item" } });
          chk.checked = isChecked;
          let cardShiftHandled = false;
          chk.addEventListener("click", (ev) => {
            ev.stopPropagation();
            if (ev && ev.shiftKey) {
              cardShiftHandled = true;
              const anchor = this._lastSelectionAnchorId || item.id;
              const range = core.computeShiftRangeIds(visibleIds, anchor, item.id);
              for (let ri = 0; ri < range.length; ri++) {
                if (chk.checked) this.selectedRowKeys.add(range[ri]);
                else this.selectedRowKeys.delete(range[ri]);
              }
              this._lastSelectionAnchorId = item.id;
              syncSelectionVisuals();
            }
          });
          chk.addEventListener("change", () => {
            if (cardShiftHandled) {
              cardShiftHandled = false;
              return;
            }
            if (chk.checked) this.selectedRowKeys.add(item.id);
            else this.selectedRowKeys.delete(item.id);
            this._lastSelectionAnchorId = item.id;
            syncSelectionVisuals();
          });

          let twMobileBtn = null;
          let annTwMobileBtn = null;
          let reconcileMobileSubcards = null;

          const buildSubCardEl = (ch, pdfAnns, attAnnOpen) => {
            const doc = getSafeDoc(cardList);
            const subCard = doc.createElement("div");
            subCard.className = "tzs-mobile-subrow" + (bs.selectedSubItemKey === ch.id ? " is-selected-row" : "");
            subCard.dataset.subId = ch.id;
            subCard.dataset.parentId = item.id;
            subCard.addEventListener("click", () => {
              if (ch.subType === "note") {
                this.plugin.openChildNoteInInspector(item, ch);
              } else {
                bs.selectedItemId = item.id;
                bs.selectedSubItemKey = ch.id;
                markSelectedRowInPlace(subCard);
                this.plugin.refreshInspectorViews();
              }
            });
            subCard.addEventListener("dblclick", () => {
              if (ch.subType === "note") {
                this.plugin.openChildNoteInInspector(item, ch);
              } else {
                this.plugin.openAttachmentOrNoteTarget(ch, { sourceEl: subCard });
              }
            });
            subCard.addEventListener("contextmenu", (ev) => {
              ev.preventDefault();
              this.plugin.openSubItemContextMenu(ev, item, ch);
            });
            if (Array.isArray(pdfAnns) && pdfAnns.length > 0) {
              const pdfOrg = core.organizeItemAnnotationsForDesk([ch], pdfAnns);
              const subTw = subCard.createEl("button", {
                type: "button",
                cls: "tzs-twisty-btn tzs-ann-twisty-btn is-sub-pdf-twirl" + (attAnnOpen ? " is-expanded" : ""),
                text: attAnnOpen ? "▾" : "▸",
              });
              subTw.style.setProperty("--tzs-ann-twirl-c", core.resolveTwirlDisplayColor(pdfOrg.dominantColor, isLightMobileUi));
              setObsTip(subTw, (attAnnOpen ? "Collapse " : "Expand ") + pdfAnns.length + " PDF annotation(s)");
              subTw.addEventListener("click", (ev) => {
                ev.stopPropagation();
                if (!bs.expandedAnnotationItemIds.has(item.id)) {
                  bs.expandedAnnotationItemIds.add(item.id);
                  bs.collapsedAttachmentAnnIds.delete(ch.id);
                } else if (bs.collapsedAttachmentAnnIds.has(ch.id)) {
                  bs.collapsedAttachmentAnnIds.delete(ch.id);
                } else {
                  bs.collapsedAttachmentAnnIds.add(ch.id);
                }
                if (reconcileMobileSubcards) reconcileMobileSubcards();
              });
            }
            renderZoteroRowVectorIcon(subCard, Object.assign({ rowKind: "subitem" }, ch));
            const lbl = subCard.createDiv({ cls: "tzs-sub-label tzs-mobile-sub-label", text: ch.label });
            setObsTip(lbl, ch.filename || ch.label);
            if (ch.annotationCount > 0) {
              const sc = subCard.createSpan({ cls: "tzs-mobile-ann-count", text: String(ch.annotationCount) });
              setObsTip(sc, ch.annotationCount + " annotation(s)");
            }
            const isReadingOpen = ch.subType === "note" && this.plugin.isChildNoteOpenInInspector(ch);
            const openB = subCard.createEl("button", {
              type: "button",
              cls: "tzs-btn tzs-cc-mini-btn tzs-sub-open-btn" + (isReadingOpen ? " is-reading-active" : ""),
              text: ch.subType === "note" ? "Read" : "Open",
            });
            openB.addEventListener("click", (ev) => {
              ev.stopPropagation();
              if (ch.subType === "note") this.plugin.openChildNoteInInspector(item, ch);
              else this.plugin.openAttachmentOrNoteTarget(ch, { sourceEl: openB });
            });
            return subCard;
          };

          const buildMobileAnnotationSubcardEl = (ann, pdfChild) => {
            const doc = getSafeDoc(cardList);
            const annSubId = "ann:" + (ann.annotationKey || ann.id);
            const subCard = doc.createElement("div");
            subCard.className = "tzs-mobile-subrow tzs-ann-subrow" + (bs.selectedSubItemKey === annSubId ? " is-selected-row" : "");
            subCard.dataset.subId = annSubId;
            subCard.dataset.parentId = item.id;
            subCard.dataset.annKey = ann.annotationKey || "";
            subCard.style.setProperty("--tzs-ann-accent", core.resolveTwirlDisplayColor(ann.color, isLightMobileUi));
            subCard.addEventListener("click", () => {
              markSelectedRowInPlace(subCard);
              this.plugin.focusAnnotationInInspector(item, ann);
            });
            subCard.addEventListener("dblclick", () => {
              this.plugin.openAnnotationTargetInPdf(item, ann, pdfChild, { sourceEl: subCard });
            });
            subCard.addEventListener("contextmenu", (ev) => {
              ev.preventDefault();
              this.plugin.openAnnotationSubrowContextMenu(ev, item, ann, pdfChild);
            });
            renderZoteroRowVectorIcon(subCard, Object.assign({ rowKind: "annotation" }, ann));
            const quoteRaw = String(ann.text || "").replace(/\s+/g, " ").trim();
            const cmtRaw = String(ann.comment || "").replace(/\s+/g, " ").trim();
            const displayTxt = quoteRaw ? ("“" + quoteRaw + "”") : (cmtRaw || ("[" + (ann.annotationType || "Highlight") + "]"));
            const bodyWrap = subCard.createDiv({ cls: "tzs-ann-subrow-body tzs-mobile-sub-label" });
            bodyWrap.createSpan({ cls: "tzs-sub-label tzs-quote tzs-ann-subrow-quote", text: displayTxt });
            if (quoteRaw && cmtRaw) {
              bodyWrap.createSpan({ cls: "tzs-hit-comment tzs-ann-subrow-comment", text: " — " + cmtRaw });
            }
            const fullTip = [
              ann.slotName ? (ann.slotName + (ann.pageLabel ? " · p. " + ann.pageLabel : "")) : (ann.pageLabel ? "p. " + ann.pageLabel : ""),
              quoteRaw ? ("“" + quoteRaw + "”") : "",
              cmtRaw ? ("Note: " + cmtRaw) : "",
            ].filter(Boolean).join("\n");
            setObsTip(bodyWrap, fullTip);
            if (ann.pageLabel) {
              const pgBtn = subCard.createEl("button", {
                type: "button",
                cls: "tzs-type-pill tzs-ann-page-pill",
                text: "p. " + ann.pageLabel,
              });
              setObsTip(pgBtn, "Open PDF at page " + ann.pageLabel);
              pgBtn.addEventListener("click", (ev) => {
                ev.stopPropagation();
                this.plugin.openAnnotationTargetInPdf(item, ann, pdfChild, { sourceEl: pgBtn });
              });
            }
            return subCard;
          };

          reconcileMobileSubcards = () => {
            const nowMain = hasKids && bs.expandedItemIds.has(item.id);
            const nowAnn = hasAnns && bs.expandedAnnotationItemIds.has(item.id);
            if (twMobileBtn) {
              twMobileBtn.textContent = nowMain ? "▾" : "▸";
              twMobileBtn.toggleClass("is-expanded", nowMain);
              setObsTip(twMobileBtn, (nowMain ? "Collapse " : "Expand ") + children.length + " primary sub-item(s) (→ / ←)");
            }
            if (annTwMobileBtn && annOrg) {
              annTwMobileBtn.textContent = nowAnn ? "▾" : "▸";
              annTwMobileBtn.toggleClass("is-expanded", nowAnn);
              setObsTip(
                annTwMobileBtn,
                (nowAnn ? "Collapse " : "Expand ") + annOrg.totalCount + " PDF annotation(s)"
                  + (annOrg.colorSummary ? " — " + annOrg.colorSummary : "") + " (Alt+→ / Alt+←)"
              );
            }
            let sib = card.nextElementSibling;
            while (sib && sib.dataset && sib.dataset.parentId === item.id) {
              const nextSib = sib.nextElementSibling;
              sib.remove();
              sib = nextSib;
            }
            const visibleSub = core.buildVisibleDeskSubrows({
              children,
              organized: annOrg,
              mainExpanded: nowMain,
              annExpanded: nowAnn,
              maxAnnotations: bs.annSubrowLimitByItem.get(item.id) || 60,
              collapsedAttachmentIds: bs.collapsedAttachmentAnnIds,
            });
            let anchor = card;
            for (let si = 0; si < visibleSub.length; si++) {
              const entry = visibleSub[si];
              let node = null;
              if (entry.kind === "annotation-more") {
                const doc = getSafeDoc(cardList);
                node = doc.createElement("div");
                node.className = "tzs-mobile-subrow tzs-ann-subrow tzs-ann-more-row";
                node.dataset.parentId = item.id;
                node.createSpan({ cls: "tzs-sub-muted", text: "+" + entry.remainingCount + " more annotation(s)" });
                const mBtn = node.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn tzs-sub-open-btn", text: "Load +150" });
                mBtn.addEventListener("click", (ev) => {
                  ev.stopPropagation();
                  bs.annSubrowLimitByItem.set(item.id, (bs.annSubrowLimitByItem.get(item.id) || 60) + 150);
                  reconcileMobileSubcards();
                });
              } else {
                node = entry.kind === "annotation"
                  ? buildMobileAnnotationSubcardEl(entry.ann, entry.pdfChild)
                  : buildSubCardEl(entry.child, entry.pdfAnns, entry.attAnnOpen);
              }
              anchor.after(node);
              anchor = node;
            }
          };

          if (hasKids) {
            const tw = chkStack.createEl("button", {
              type: "button",
              cls: "tzs-twisty-btn" + (isExpanded ? " is-expanded" : ""),
              text: isExpanded ? "▾" : "▸",
            });
            twMobileBtn = tw;
            setObsTip(tw, (isExpanded ? "Collapse " : "Expand ") + children.length + " primary sub-item(s) (→ / ←)");
            tw.addEventListener("click", (ev) => {
              ev.stopPropagation();
              if (bs.expandedItemIds.has(item.id)) bs.expandedItemIds.delete(item.id);
              else bs.expandedItemIds.add(item.id);
              reconcileMobileSubcards();
            });
          }
          if (hasAnns && annOrg) {
            const annTw = chkStack.createEl("button", {
              type: "button",
              cls: "tzs-twisty-btn tzs-ann-twisty-btn" + (isAnnExpanded ? " is-expanded" : ""),
              text: isAnnExpanded ? "▾" : "▸",
            });
            annTwMobileBtn = annTw;
            annTw.style.setProperty("--tzs-ann-twirl-c", core.resolveTwirlDisplayColor(annOrg.dominantColor, isLightMobileUi));
            setObsTip(
              annTw,
              (isAnnExpanded ? "Collapse " : "Expand ") + annOrg.totalCount + " PDF annotation(s)"
                + (annOrg.colorSummary ? " — " + annOrg.colorSummary : "") + " (Alt+→ / Alt+←)"
            );
            annTw.addEventListener("click", (ev) => {
              ev.stopPropagation();
              if (bs.expandedAnnotationItemIds.has(item.id)) {
                bs.expandedAnnotationItemIds.delete(item.id);
              } else {
                bs.expandedAnnotationItemIds.add(item.id);
                for (let ci = 0; ci < children.length; ci++) {
                  bs.collapsedAttachmentAnnIds.delete(children[ci].id);
                }
              }
              reconcileMobileSubcards();
            });
          }

          const bodyCol = card.createDiv({ cls: "tzs-mobile-card-body" });
          const line1 = bodyCol.createDiv({ cls: "tzs-cc-title-line" });
          renderZoteroRowVectorIcon(line1, { itemType: item.itemType });
          line1.createSpan({ cls: "tzs-cc-item-name", text: item.title || item.displayLabel });

          const line2 = bodyCol.createDiv({ cls: "tzs-mobile-card-sub" });
          const byParts = [];
          if (item.creators) byParts.push(item.creators);
          if (item.year) byParts.push(item.year);
          if (item.publicationTitle) byParts.push(item.publicationTitle);
          else if (item.collectionLabel) byParts.push(item.collectionLabel);
          line2.createSpan({ cls: "tzs-mobile-card-meta", text: byParts.join(" · ") || item.libraryName || "" });
          if (hasKids && !isExpanded) {
            line2.createSpan({ cls: "tzs-muted tzs-subcount", text: "· " + children.length + " sub" });
          }

          const rightCol = card.createDiv({ cls: "tzs-mobile-card-acts" });
          renderItemTypePills(this.plugin, rightCol, item, { collapsedOnly: true });
          if (item.annotationCount > 0) {
            const annChip = rightCol.createSpan({ cls: "tzs-mobile-ann-count", text: String(item.annotationCount) });
            setObsTip(annChip, item.annotationCount + " PDF annotation(s)");
          }
          const pillCls = item.status === "synced" ? "is-ok" : item.status === "pending" ? "is-outdated" : "is-missing";
          const pillTxt = item.status === "synced" ? "Synced" : item.status === "pending" ? "Delta" : "+ Import";
          const sPill = rightCol.createEl("button", { type: "button", cls: "tzs-cc-cell-pill " + pillCls, text: pillTxt });
          setObsTip(sPill, item.status === "missing" ? "Create Literature Note for this item" : "Re-sync this item surgically");
          sPill.addEventListener("click", async (ev) => {
            ev.stopPropagation();
            await this.plugin.syncItem(item.libraryScope, item.key, { revealInDesk: item.status === "missing" });
            this.render();
          });

          if (isExpanded || isAnnExpanded) {
            const initSub = core.buildVisibleDeskSubrows({
              children,
              organized: annOrg,
              mainExpanded: isExpanded,
              annExpanded: isAnnExpanded,
              maxAnnotations: bs.annSubrowLimitByItem.get(item.id) || 60,
              collapsedAttachmentIds: bs.collapsedAttachmentAnnIds,
            });
            for (let si = 0; si < initSub.length; si++) {
              const entry = initSub[si];
              if (entry.kind === "annotation-more") {
                const doc = getSafeDoc(cardList);
                const mRow = doc.createElement("div");
                mRow.className = "tzs-mobile-subrow tzs-ann-subrow tzs-ann-more-row";
                mRow.dataset.parentId = item.id;
                mRow.createSpan({ cls: "tzs-sub-muted", text: "+" + entry.remainingCount + " more annotation(s)" });
                const mBtn = mRow.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn tzs-sub-open-btn", text: "Load +150" });
                mBtn.addEventListener("click", (ev) => {
                  ev.stopPropagation();
                  bs.annSubrowLimitByItem.set(item.id, (bs.annSubrowLimitByItem.get(item.id) || 60) + 150);
                  reconcileMobileSubcards();
                });
                cardList.appendChild(mRow);
              } else {
                cardList.appendChild(
                  entry.kind === "annotation"
                    ? buildMobileAnnotationSubcardEl(entry.ann, entry.pdfChild)
                    : buildSubCardEl(entry.child, entry.pdfAnns, entry.attAnnOpen)
                );
              }
            }
          }
        }
      }
    } else {
      const fixedSum = visibleCols
        .filter((c) => c.id !== "title")
        .reduce((acc, c) => acc + (getColW(c) || 80), 0);
      const savedTitleW = Number(colWidths.title);
      const hasTitleW = Number.isFinite(savedTitleW) && savedTitleW > 0;
      const titleW = hasTitleW ? Math.max(150, Math.min(600, Math.round(savedTitleW))) : null;

      const table = tableWrap.createEl("table", { cls: "tzs-cc-table" });
      table.style.minWidth = (30 + (titleW || 180) + fixedSum) + "px";
      if (titleW) table.style.width = (30 + titleW + fixedSum) + "px";

      const thead = table.createEl("thead");
      thead.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        this.openColumnMenu(ev, null);
      });
      const hrow = thead.createEl("tr");

      const thChk = hrow.createEl("th", { cls: "tzs-col-chk" });
      setObsTip(thChk, "Select all visible rows for batch import, re-sync, or citekey copy");
      const allChk = thChk.createEl("input", { type: "checkbox", attr: { "aria-label": "Select all visible items" } });
      headerAllChkEl = allChk;
      allChk.checked = visibleRows.length > 0 && visibleRows.every((r) => this.selectedRowKeys.has(r.id));
      allChk.addEventListener("change", () => {
        if (allChk.checked) {
          for (let i = 0; i < visibleRows.length; i++) this.selectedRowKeys.add(visibleRows[i].id);
        } else {
          for (let i = 0; i < visibleRows.length; i++) this.selectedRowKeys.delete(visibleRows[i].id);
        }
        syncSelectionVisuals();
      });

      let draggedColId = null;
      for (let i = 0; i < visibleCols.length; i++) {
        const col = visibleCols[i];
        const th = hrow.createEl("th", { cls: "tzs-col-" + col.id + " tzs-th-draggable" });
        th.dataset.colId = col.id;
        th.draggable = true;
        const wPx = col.id === "title" ? titleW : getColW(col);
        if (wPx) th.style.width = wPx + "px";
        const colTipBase = col.tip ? col.tip + " · " : "";
        setObsTip(th, colTipBase + "Drag column to reorder · Drag right edge to resize");

        th.addEventListener("dragstart", (ev) => {
          if (this._colResizingActive) {
            ev.preventDefault();
            return;
          }
          draggedColId = col.id;
          th.addClass("is-col-dragging");
          if (ev.dataTransfer) {
            ev.dataTransfer.effectAllowed = "move";
            try { ev.dataTransfer.setData("text/plain", col.id); } catch (_err) {}
          }
        });
        th.addEventListener("dragover", (ev) => {
          if (!draggedColId || draggedColId === col.id) return;
          ev.preventDefault();
          if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move";
          const rect = th.getBoundingClientRect();
          const placeAfter = ev.clientX > rect.left + rect.width / 2;
          th.toggleClass("is-col-drop-right", placeAfter);
          th.toggleClass("is-col-drop-left", !placeAfter);
        });
        th.addEventListener("dragleave", () => {
          th.removeClass("is-col-drop-left", "is-col-drop-right");
        });
        th.addEventListener("drop", async (ev) => {
          ev.preventDefault();
          const fromId = draggedColId || (ev.dataTransfer ? ev.dataTransfer.getData("text/plain") : "");
          const rect = th.getBoundingClientRect();
          const placeAfter = ev.clientX > rect.left + rect.width / 2;
          th.removeClass("is-col-drop-left", "is-col-drop-right");
          draggedColId = null;
          if (!fromId || fromId === col.id) return;
          const nextOrder = orderedCols.map((c) => c.id);
          const fromIdx = nextOrder.indexOf(fromId);
          if (fromIdx < 0) return;
          nextOrder.splice(fromIdx, 1);
          let toIdx = nextOrder.indexOf(col.id);
          if (toIdx < 0) return;
          if (placeAfter) toIdx += 1;
          nextOrder.splice(toIdx, 0, fromId);
          s.columnOrder = nextOrder;
          this._suppressSortUntil = Date.now() + 260;
          await this.plugin.saveSettings();
          this.render();
        });
        th.addEventListener("dragend", () => {
          draggedColId = null;
          th.removeClass("is-col-dragging", "is-col-drop-left", "is-col-drop-right");
          hrow.querySelectorAll("th").forEach((elTh) => elTh.removeClass("is-col-dragging", "is-col-drop-left", "is-col-drop-right"));
        });
        if (col.id === "status" && showImportBtn) {
          th.addClass("tzs-th-sortable", "tzs-th-has-import");
          const wrap = th.createDiv({ cls: "tzs-th-import-wrap" });
          const impThBtn = wrap.createEl("button", {
            type: "button",
            cls: "tzs-btn tzs-cc-mini-btn tzs-th-import-btn is-import-violet",
            text: "+ Import (" + missingInScope.length + ")",
          });
          setObsTip(impThBtn, "Create Literature Notes for all " + missingInScope.length + " missing/unimported item(s) in " + scopeName + " (confirms if >25)");
          impThBtn.addEventListener("click", (ev) => {
            ev.stopPropagation();
            this.plugin.batchSyncItems(missingInScope, {
              mode: "import-missing",
              label: scopeName,
              onDone: () => this.render(),
            });
          });
          if (sortBy === col.id) {
            wrap.createSpan({ cls: "tzs-th-sort-arrow", text: sortDir === "asc" ? "▲" : "▼" });
            th.addClass("is-sorted");
          }
          th.addEventListener("click", async () => {
            if (Date.now() < this._suppressSortUntil) return;
            if (s.sortBy === col.id) s.sortDir = s.sortDir === "asc" ? "desc" : "asc";
            else {
              s.sortBy = col.id;
              s.sortDir = "desc";
            }
            await this.plugin.saveSettings();
            this.render();
          });
        } else if (col.sortable) {
          th.addClass("tzs-th-sortable");
          const arrow = sortBy === col.id ? (sortDir === "asc" ? " ▲" : " ▼") : "";
          th.textContent = col.label + arrow;
          if (sortBy === col.id) th.addClass("is-sorted");
          th.addEventListener("click", async () => {
            if (Date.now() < this._suppressSortUntil) return;
            if (isRecentView) bs.userSortedInRecent = true;
            if (s.sortBy === col.id) s.sortDir = s.sortDir === "asc" ? "desc" : "asc";
            else {
              s.sortBy = col.id;
              s.sortDir = (col.id === "year" || col.id === "annotationCount" || col.id === "attachmentCount" || col.id === "noteCount" || col.id === "status" || col.id === "suite" || col.id === "dateModified" || col.id === "dateAdded" || col.id === "lastRead") ? "desc" : "asc";
            }
            await this.plugin.saveSettings();
            this.render();
          });
        } else {
          th.textContent = col.label;
        }
        const rHandle = th.createSpan({ cls: "tzs-col-resize-handle" });
        setObsTip(rHandle, "Drag to resize · Double-click to reset");
        this.bindColumnResizer(rHandle, th, table, col, visibleCols);
      }

      const tbody = table.createEl("tbody");
      listBodyEl = tbody;
      if (!visibleRows.length) {
        const td = tbody.createEl("tr").createEl("td", {
          cls: "tzs-empty",
          text: allRows.length
            ? "No items match the active filters."
            : "No Zotero items indexed yet. Start Zotero Desktop (Local API enabled) and click Sync Now.",
        });
        td.colSpan = 1 + visibleCols.length;
      } else {
        const visibleIds = visibleRows.map((r) => r.id);
        if (!bs.expandedAnnotationItemIds) bs.expandedAnnotationItemIds = new Set();
        if (!bs.collapsedAttachmentAnnIds) bs.collapsedAttachmentAnnIds = new Set();
        if (!bs.annSubrowLimitByItem) bs.annSubrowLimitByItem = new Map();
        const isLightTableUi = this.plugin.getEffectiveTheme(getSafeDoc(tbody)) === "light";
        const hasFilesColumnVisible = visibleCols.some((c) => c.id === "files");
        for (let i = 0; i < visibleRows.length; i++) {
          const item = visibleRows[i];
          const children = Array.isArray(item.children) ? item.children : [];
          const hasKids = children.length > 0;
          const isExpanded = hasKids && bs.expandedItemIds.has(item.id);
          const rawItemAnns = item.annotationCount > 0
            ? this.plugin.getAnnotationsForItem(item.libraryScope, item.key)
            : [];
          const annOrg = rawItemAnns.length > 0
            ? core.organizeItemAnnotationsForDesk(children, rawItemAnns)
            : null;
          const hasAnns = Boolean(annOrg && annOrg.totalCount > 0);
          const isAnnExpanded = hasAnns && bs.expandedAnnotationItemIds.has(item.id);
          const isChecked = this.selectedRowKeys.has(item.id);

          const tr = tbody.createEl("tr");
          tr.dataset.rowId = item.id;
          if (selectedItem && selectedItem.id === item.id && !bs.selectedSubItemKey) tr.addClass("is-selected-row");
          if (isChecked) tr.addClass("is-checked-row");

          tr.addEventListener("click", (ev) => {
            if (ev && ev.shiftKey) {
              ev.preventDefault();
              const doc = getSafeDoc(tr);
              const win = doc && doc.defaultView ? doc.defaultView : null;
              if (win && typeof win.getSelection === "function") {
                try { win.getSelection().removeAllRanges(); } catch (_err) {}
              }
              const anchor = this._lastSelectionAnchorId || bs.selectedItemId || item.id;
              const range = core.computeShiftRangeIds(visibleIds, anchor, item.id);
              for (let ri = 0; ri < range.length; ri++) this.selectedRowKeys.add(range[ri]);
              this._lastSelectionAnchorId = item.id;
              bs.selectedItemId = item.id;
              bs.selectedSubItemKey = null;
              syncSelectionVisuals();
              markSelectedRowInPlace(tr);
              this.plugin.refreshInspectorViews();
              return;
            }
            if (ev && (ev.ctrlKey || ev.metaKey)) {
              ev.preventDefault();
              if (this.selectedRowKeys.has(item.id)) this.selectedRowKeys.delete(item.id);
              else this.selectedRowKeys.add(item.id);
              this._lastSelectionAnchorId = item.id;
              bs.selectedItemId = item.id;
              bs.selectedSubItemKey = null;
              syncSelectionVisuals();
              markSelectedRowInPlace(tr);
              this.plugin.refreshInspectorViews();
              return;
            }
            this._lastSelectionAnchorId = item.id;
            bs.selectedItemId = item.id;
            bs.selectedSubItemKey = null;
            if (inspectorDocked && listBodyEl) {
              markSelectedRowInPlace(tr);
              this.plugin.refreshInspectorViews();
            } else {
              this.render();
              this.plugin.refreshInspectorViews();
            }
          });
          tr.addEventListener("dblclick", async () => {
            if (item.notePath) {
              const f = this.app.vault.getAbstractFileByPath(item.notePath);
              if (f instanceof TFile) {
                await this.plugin.openFileInObsidianPane(f, "tab", tr);
                return;
              }
            }
            const created = await this.plugin.syncItem(item.libraryScope, item.key);
            if (created) await this.plugin.openFileInObsidianPane(created, "tab", tr);
            this.render();
          });
          tr.addEventListener("contextmenu", (ev) => {
            ev.preventDefault();
            const batchSel = this.selectedRowKeys.has(item.id) && this.selectedRowKeys.size > 1
              ? allRows.filter((r) => this.selectedRowKeys.has(r.id))
              : null;
            if (!batchSel && bs.selectedItemId !== item.id) {
              this._lastSelectionAnchorId = item.id;
              bs.selectedItemId = item.id;
              bs.selectedSubItemKey = null;
              markSelectedRowInPlace(tr);
              this.plugin.refreshInspectorViews();
            }
            this.plugin.openItemContextMenu(ev, item, () => this.render(), batchSel);
          });

          const tdC = tr.createEl("td", { cls: "tzs-col-chk" });
          const chkStack = tdC.createDiv({ cls: "tzs-chk-twisty-stack" });
          const chk = chkStack.createEl("input", { type: "checkbox", attr: { "aria-label": "Select item" } });
          chk.checked = isChecked;
          let rowShiftHandled = false;
          chk.addEventListener("click", (ev) => {
            ev.stopPropagation();
            if (ev && ev.shiftKey) {
              rowShiftHandled = true;
              const anchor = this._lastSelectionAnchorId || item.id;
              const range = core.computeShiftRangeIds(visibleIds, anchor, item.id);
              for (let ri = 0; ri < range.length; ri++) {
                if (chk.checked) this.selectedRowKeys.add(range[ri]);
                else this.selectedRowKeys.delete(range[ri]);
              }
              this._lastSelectionAnchorId = item.id;
              syncSelectionVisuals();
            }
          });
          chk.addEventListener("change", () => {
            if (rowShiftHandled) {
              rowShiftHandled = false;
              return;
            }
            if (chk.checked) this.selectedRowKeys.add(item.id);
            else this.selectedRowKeys.delete(item.id);
            this._lastSelectionAnchorId = item.id;
            syncSelectionVisuals();
          });

          let twRowBtn = null;
          let annTwRowBtn = null;
          let reconcileTableSubrows = null;

          const buildTableSubrowEl = (ch, pdfAnns, attAnnOpen) => {
            const doc = getSafeDoc(tbody);
            const str = doc.createElement("tr");
            str.className = "tzs-subrow" + (bs.selectedSubItemKey === ch.id ? " is-selected-row" : "");
            str.dataset.subId = ch.id;
            str.dataset.parentId = item.id;
            str.addEventListener("click", () => {
              if (ch.subType === "note") {
                this.plugin.openChildNoteInInspector(item, ch);
              } else {
                bs.selectedItemId = item.id;
                bs.selectedSubItemKey = ch.id;
                markSelectedRowInPlace(str);
                this.plugin.refreshInspectorViews();
              }
            });
            str.addEventListener("dblclick", () => {
              if (ch.subType === "note") {
                this.plugin.openChildNoteInInspector(item, ch);
              } else {
                this.plugin.openAttachmentOrNoteTarget(ch, { sourceEl: str });
              }
            });
            str.addEventListener("contextmenu", (ev) => {
              ev.preventDefault();
              this.plugin.openSubItemContextMenu(ev, item, ch);
            });
            str.createEl("td", { cls: "tzs-col-chk tzs-sub-chk" });
            for (let ci = 0; ci < visibleCols.length; ci++) {
              const col = visibleCols[ci];
              if (col.id === "title") {
                const sTitle = str.createEl("td", { cls: "tzs-sub-title-cell" });
                const sLead = sTitle.createDiv({ cls: "tzs-sub-lead-row" });
                if (Array.isArray(pdfAnns) && pdfAnns.length > 0) {
                  const pdfOrg = core.organizeItemAnnotationsForDesk([ch], pdfAnns);
                  const subTw = sLead.createEl("button", {
                    type: "button",
                    cls: "tzs-twisty-btn tzs-ann-twisty-btn is-sub-pdf-twirl" + (attAnnOpen ? " is-expanded" : ""),
                    text: attAnnOpen ? "▾" : "▸",
                  });
                  subTw.style.setProperty("--tzs-ann-twirl-c", core.resolveTwirlDisplayColor(pdfOrg.dominantColor, isLightTableUi));
                  setObsTip(
                    subTw,
                    (attAnnOpen ? "Collapse " : "Expand ") + pdfAnns.length + " PDF annotation(s)"
                      + (pdfOrg.colorSummary ? " — " + pdfOrg.colorSummary : "")
                  );
                  subTw.addEventListener("click", (ev) => {
                    ev.stopPropagation();
                    if (!bs.expandedAnnotationItemIds.has(item.id)) {
                      bs.expandedAnnotationItemIds.add(item.id);
                      bs.collapsedAttachmentAnnIds.delete(ch.id);
                    } else if (bs.collapsedAttachmentAnnIds.has(ch.id)) {
                      bs.collapsedAttachmentAnnIds.delete(ch.id);
                    } else {
                      bs.collapsedAttachmentAnnIds.add(ch.id);
                    }
                    if (reconcileTableSubrows) reconcileTableSubrows();
                  });
                }
                renderZoteroRowVectorIcon(sLead, Object.assign({ rowKind: "subitem" }, ch));
                const lbl = sLead.createDiv({ cls: "tzs-sub-label", text: ch.label });
                setObsTip(lbl, ch.filename || ch.label);
              } else if (col.id === "creators") {
                let role = ch.isLiteratureNote
                  ? "Literature Note"
                  : ch.isExportedNote
                    ? "Exported Note"
                    : ch.subType === "vault"
                      ? "Obsidian Vault"
                      : ch.subType === "note"
                        ? "Zotero Note"
                        : (ch.badge && ch.badge.isVisualBook ? "Visual Book" : "Attachment");
                if (ch.crossVaultName) role += " · " + ch.crossVaultName + " vault";
                str.createEl("td", { cls: "tzs-td-creator tzs-sub-muted", text: role });
              } else if (col.id === "year") {
                str.createEl("td", { cls: "tzs-td-year tzs-sub-muted", text: "" });
              } else if (col.id === "files") {
                const tdF = str.createEl("td", { cls: "tzs-td-files" });
                const fWrap = tdF.createDiv({ cls: "tzs-sub-files-wrap" });
                const badge = ch.badge || { label: "FILE", cls: "is-type-other" };
                const pBtn = fWrap.createEl("button", { type: "button", cls: "tzs-type-pill " + badge.cls, text: badge.label });
                setObsTip(pBtn, ch.subType === "note" ? "Preview Zotero note in Inspector" : "Open " + (ch.filename || ch.label));
                if (ch.subType === "note" && ch._localEdited) {
                  fWrap.createSpan({ cls: "tzs-note-status-pill is-edited is-inline-pill", text: "Edited" });
                }
                pBtn.addEventListener("click", (ev) => {
                  ev.stopPropagation();
                  if (ch.subType === "note") {
                    this.plugin.openChildNoteInInspector(item, ch);
                  } else {
                    this.plugin.openAttachmentOrNoteTarget(ch, { sourceEl: pBtn });
                  }
                });
              } else if (col.id === "annotationCount") {
                str.createEl("td", { cls: "tzs-td-anns tzs-sub-muted", text: ch.annotationCount > 0 ? String(ch.annotationCount) : "—" });
              } else if (col.id === "status") {
                const tdAct = str.createEl("td", { cls: "tzs-cc-status-cell" });
                const isReadingOpen = ch.subType === "note" && this.plugin.isChildNoteOpenInInspector(ch);
                const openB = tdAct.createEl("button", {
                  type: "button",
                  cls: "tzs-btn tzs-cc-mini-btn tzs-sub-open-btn" + (isReadingOpen ? " is-reading-active" : ""),
                  text: ch.subType === "note" ? "Read" : "Open",
                });
                if (ch.subType === "note") {
                  if (isReadingOpen) {
                    openB.setAttribute("aria-pressed", "true");
                    setObsTip(openB, "Open in Right Pane — click to highlight");
                  } else {
                    setObsTip(openB, "Read note in Right Pane");
                  }
                }
                openB.addEventListener("click", (ev) => {
                  ev.stopPropagation();
                  if (ch.subType === "note") {
                    this.plugin.openChildNoteInInspector(item, ch);
                  } else {
                    this.plugin.openAttachmentOrNoteTarget(ch, { sourceEl: openB });
                  }
                });
              } else if (col.id === "dateModified") {
                const rawM = String(ch.dateModified || "");
                str.createEl("td", { cls: "tzs-td-modified tzs-sub-muted", text: rawM.length >= 10 ? rawM.slice(0, 10) : "—" });
              } else {
                str.createEl("td", { cls: "tzs-sub-muted", text: "—" });
              }
            }
            return str;
          };

          const buildTableAnnotationSubrowEl = (ann, pdfChild) => {
            const doc = getSafeDoc(tbody);
            const annSubId = "ann:" + (ann.annotationKey || ann.id);
            const str = doc.createElement("tr");
            str.className = "tzs-subrow tzs-ann-subrow" + (bs.selectedSubItemKey === annSubId ? " is-selected-row" : "");
            str.dataset.subId = annSubId;
            str.dataset.parentId = item.id;
            str.dataset.annKey = ann.annotationKey || "";
            str.style.setProperty("--tzs-ann-accent", core.resolveTwirlDisplayColor(ann.color, isLightTableUi));
            str.addEventListener("click", () => {
              markSelectedRowInPlace(str);
              this.plugin.focusAnnotationInInspector(item, ann);
            });
            str.addEventListener("dblclick", () => {
              this.plugin.openAnnotationTargetInPdf(item, ann, pdfChild, { sourceEl: str });
            });
            str.addEventListener("contextmenu", (ev) => {
              ev.preventDefault();
              this.plugin.openAnnotationSubrowContextMenu(ev, item, ann, pdfChild);
            });
            str.createEl("td", { cls: "tzs-col-chk tzs-sub-chk tzs-ann-sub-chk" });
            const quoteRaw = String(ann.text || "").replace(/\s+/g, " ").trim();
            const cmtRaw = String(ann.comment || "").replace(/\s+/g, " ").trim();
            const displayTxt = quoteRaw ? ("“" + quoteRaw + "”") : (cmtRaw || ("[" + (ann.annotationType || "Highlight") + "]"));
            const fullTip = [
              ann.slotName ? (ann.slotName + (ann.slotLabel ? " — " + ann.slotLabel : "")) : "",
              ann.pageLabel ? ("Page " + ann.pageLabel) : "",
              quoteRaw ? ("“" + quoteRaw + "”") : "",
              cmtRaw ? ("Note: " + cmtRaw) : "",
            ].filter(Boolean).join("\n");

            for (let ci = 0; ci < visibleCols.length; ci++) {
              const col = visibleCols[ci];
              if (col.id === "title") {
                const sTitle = str.createEl("td", { cls: "tzs-sub-title-cell tzs-ann-title-cell" });
                const sLead = sTitle.createDiv({ cls: "tzs-sub-lead-row tzs-ann-lead-row" });
                renderZoteroRowVectorIcon(sLead, Object.assign({ rowKind: "annotation" }, ann));
                const bodyWrap = sLead.createDiv({ cls: "tzs-ann-subrow-body" });
                bodyWrap.createSpan({ cls: "tzs-sub-label tzs-quote tzs-ann-subrow-quote", text: displayTxt });
                if (quoteRaw && cmtRaw) {
                  bodyWrap.createSpan({ cls: "tzs-hit-comment tzs-ann-subrow-comment", text: " — " + cmtRaw });
                }
                setObsTip(bodyWrap, fullTip + "\nDouble-click to open PDF at highlight · Right-click for quote actions");
              } else if (col.id === "creators") {
                const tdSlot = str.createEl("td", { cls: "tzs-td-creator tzs-sub-muted tzs-ann-slot-cell", text: ann.slotName || "Highlight" });
                if (ann.slotLabel) setObsTip(tdSlot, ann.slotName + " — " + ann.slotLabel);
              } else if (col.id === "year") {
                str.createEl("td", {
                  cls: "tzs-td-year tzs-sub-muted",
                  text: !hasFilesColumnVisible && ann.pageLabel ? ("p. " + ann.pageLabel) : "—",
                });
              } else if (col.id === "files") {
                const tdF = str.createEl("td", { cls: "tzs-td-files" });
                const fWrap = tdF.createDiv({ cls: "tzs-sub-files-wrap" });
                const pgBtn = fWrap.createEl("button", {
                  type: "button",
                  cls: "tzs-type-pill tzs-ann-page-pill",
                  text: ann.pageLabel ? ("p. " + ann.pageLabel) : "PDF",
                });
                setObsTip(pgBtn, "Open PDF directly at " + (ann.pageLabel ? "page " + ann.pageLabel : "this highlight"));
                pgBtn.addEventListener("click", (ev) => {
                  ev.stopPropagation();
                  this.plugin.openAnnotationTargetInPdf(item, ann, pdfChild, { sourceEl: pgBtn });
                });
              } else if (col.id === "status") {
                const tdAct = str.createEl("td", { cls: "tzs-cc-status-cell" });
                const insB = tdAct.createEl("button", {
                  type: "button",
                  cls: "tzs-btn tzs-cc-mini-btn tzs-sub-open-btn",
                  text: "+ Quote",
                });
                setObsTip(insB, "Insert formatted quotation & citation into active Markdown note");
                insB.addEventListener("click", (ev) => {
                  ev.stopPropagation();
                  this.plugin.insertAnnotationQuote(ann);
                });
              } else {
                str.createEl("td", { cls: "tzs-sub-muted", text: "—" });
              }
            }
            return str;
          };

          const buildTableAnnMoreSubrowEl = (moreSpec) => {
            const doc = getSafeDoc(tbody);
            const str = doc.createElement("tr");
            str.className = "tzs-subrow tzs-ann-subrow tzs-ann-more-row";
            str.dataset.parentId = item.id;
            str.createEl("td", { cls: "tzs-col-chk tzs-sub-chk tzs-ann-sub-chk" });
            const td = str.createEl("td", { cls: "tzs-sub-title-cell tzs-ann-title-cell" });
            td.colSpan = Math.max(1, visibleCols.length);
            const bar = td.createDiv({ cls: "tzs-sub-lead-row tzs-ann-more-bar" });
            bar.createSpan({
              cls: "tzs-sub-muted",
              text: "Showing " + moreSpec.shownCount + " of " + moreSpec.totalCount + " PDF annotations (" + moreSpec.remainingCount + " more)",
            });
            const moreB = bar.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn tzs-sub-open-btn", text: "Load +150" });
            moreB.addEventListener("click", (ev) => {
              ev.stopPropagation();
              bs.annSubrowLimitByItem.set(item.id, (bs.annSubrowLimitByItem.get(item.id) || 60) + 150);
              if (reconcileTableSubrows) reconcileTableSubrows();
            });
            const allB = bar.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn tzs-sub-open-btn", text: "Show all" });
            allB.addEventListener("click", (ev) => {
              ev.stopPropagation();
              bs.annSubrowLimitByItem.set(item.id, moreSpec.totalCount);
              if (reconcileTableSubrows) reconcileTableSubrows();
            });
            return str;
          };

          reconcileTableSubrows = () => {
            const nowMain = hasKids && bs.expandedItemIds.has(item.id);
            const nowAnn = hasAnns && bs.expandedAnnotationItemIds.has(item.id);
            if (twRowBtn) {
              twRowBtn.textContent = nowMain ? "▾" : "▸";
              twRowBtn.toggleClass("is-expanded", nowMain);
              setObsTip(twRowBtn, (nowMain ? "Collapse " : "Expand ") + children.length + " primary sub-item(s) (→ / ←)");
            }
            if (annTwRowBtn && annOrg) {
              annTwRowBtn.textContent = nowAnn ? "▾" : "▸";
              annTwRowBtn.toggleClass("is-expanded", nowAnn);
              setObsTip(
                annTwRowBtn,
                (nowAnn ? "Collapse " : "Expand ") + annOrg.totalCount + " PDF annotation(s)"
                  + (annOrg.colorSummary ? " — " + annOrg.colorSummary : "") + " (Alt+→ / Alt+←)"
              );
            }
            let sib = tr.nextElementSibling;
            while (sib && sib.dataset && sib.dataset.parentId === item.id) {
              const nextSib = sib.nextElementSibling;
              sib.remove();
              sib = nextSib;
            }
            const visibleSub = core.buildVisibleDeskSubrows({
              children,
              organized: annOrg,
              mainExpanded: nowMain,
              annExpanded: nowAnn,
              maxAnnotations: bs.annSubrowLimitByItem.get(item.id) || 60,
              collapsedAttachmentIds: bs.collapsedAttachmentAnnIds,
            });
            let anchor = tr;
            for (let si = 0; si < visibleSub.length; si++) {
              const entry = visibleSub[si];
              const node = entry.kind === "annotation-more"
                ? buildTableAnnMoreSubrowEl(entry)
                : (entry.kind === "annotation"
                  ? buildTableAnnotationSubrowEl(entry.ann, entry.pdfChild)
                  : buildTableSubrowEl(entry.child, entry.pdfAnns, entry.attAnnOpen));
              anchor.after(node);
              anchor = node;
            }
          };

          if (hasKids) {
            const tw = chkStack.createEl("button", {
              type: "button",
              cls: "tzs-twisty-btn" + (isExpanded ? " is-expanded" : ""),
              text: isExpanded ? "▾" : "▸",
            });
            twRowBtn = tw;
            setObsTip(tw, (isExpanded ? "Collapse " : "Expand ") + children.length + " primary sub-item(s) (→ / ←)");
            tw.addEventListener("click", (ev) => {
              ev.stopPropagation();
              if (bs.expandedItemIds.has(item.id)) bs.expandedItemIds.delete(item.id);
              else bs.expandedItemIds.add(item.id);
              reconcileTableSubrows();
            });
          }
          if (hasAnns && annOrg) {
            const annTw = chkStack.createEl("button", {
              type: "button",
              cls: "tzs-twisty-btn tzs-ann-twisty-btn" + (isAnnExpanded ? " is-expanded" : ""),
              text: isAnnExpanded ? "▾" : "▸",
            });
            annTwRowBtn = annTw;
            annTw.style.setProperty("--tzs-ann-twirl-c", core.resolveTwirlDisplayColor(annOrg.dominantColor, isLightTableUi));
            setObsTip(
              annTw,
              (isAnnExpanded ? "Collapse " : "Expand ") + annOrg.totalCount + " PDF annotation(s)"
                + (annOrg.colorSummary ? " — " + annOrg.colorSummary : "") + " (Alt+→ / Alt+←)"
            );
            annTw.addEventListener("click", (ev) => {
              ev.stopPropagation();
              if (bs.expandedAnnotationItemIds.has(item.id)) {
                bs.expandedAnnotationItemIds.delete(item.id);
              } else {
                bs.expandedAnnotationItemIds.add(item.id);
                for (let ci = 0; ci < children.length; ci++) {
                  bs.collapsedAttachmentAnnIds.delete(children[ci].id);
                }
              }
              reconcileTableSubrows();
            });
          }

          for (let ci = 0; ci < visibleCols.length; ci++) {
            const col = visibleCols[ci];
            if (col.id === "title") {
              const tdTitle = tr.createEl("td", { cls: "tzs-cc-meta-cell" });
              const lead = tdTitle.createDiv({ cls: "tzs-row-lead" });
              const tBodyCell = lead.createDiv({ cls: "tzs-row-lead-body" });
              const top = tBodyCell.createDiv({ cls: "tzs-cc-title-line" });
              renderZoteroRowVectorIcon(top, { itemType: item.itemType });
              top.createSpan({ cls: "tzs-cc-item-name", text: item.title || item.displayLabel });
              const sub = tBodyCell.createDiv({ cls: "tzs-cc-pack-sub" });
              const subMeta = item.publicationTitle || item.collectionLabel || "";
              if (subMeta) sub.createSpan({ cls: "tzs-muted tzs-col-sub", text: subMeta });
              if (hasKids && !isExpanded) {
                sub.createSpan({ cls: "tzs-muted tzs-subcount", text: (subMeta ? "· " : "") + children.length + " sub" });
              }
            } else if (col.id === "creators") {
              tr.createEl("td", { cls: "tzs-td-creator", text: item.creators || "—" });
            } else if (col.id === "year") {
              tr.createEl("td", { cls: "tzs-td-year", text: item.year || "—" });
            } else if (col.id === "files") {
              const tdFiles = tr.createEl("td", { cls: "tzs-td-files" });
              const stack = tdFiles.createDiv({ cls: "tzs-type-stack" });
              const nPills = renderItemTypePills(this.plugin, stack, item, { collapsedOnly: true });
              if (nPills === 0) stack.createSpan({ cls: "tzs-muted", text: "—" });
            } else if (col.id === "annotationCount") {
              tr.createEl("td", { cls: "tzs-td-anns", text: String(item.annotationCount) });
            } else if (col.id === "status") {
              const tdStatus = tr.createEl("td", { cls: "tzs-cc-status-cell" });
              const pillCls = item.status === "synced" ? "is-ok" : item.status === "pending" ? "is-outdated" : "is-missing";
              const pillTxt = item.status === "synced" ? "Synced" : item.status === "pending" ? "Delta" : "+ Import";
              const sPill = tdStatus.createEl("button", { cls: "tzs-cc-cell-pill " + pillCls, text: pillTxt });
              setObsTip(sPill, item.status === "missing" ? "Create Literature Note for this item" : "Re-sync this item surgically");
              sPill.addEventListener("click", async (ev) => {
                ev.stopPropagation();
                await this.plugin.syncItem(item.libraryScope, item.key, { revealInDesk: item.status === "missing" });
                this.render();
              });
            } else if (col.id === "suite") {
              const tdSuite = tr.createEl("td", { cls: "tzs-td-suite" });
              const wrap = tdSuite.createDiv({ cls: "tzs-suite-cell" });
              const sig = item.suiteSignals || null;
              const hasAny = Boolean(sig && (sig.triageLabel || sig.hasVisualBook || sig.provenanceStatus));
              if (sig && sig.summaryTip) setObsTip(wrap, sig.summaryTip);
              const isRowEditable = this.plugin.isLibraryScopeEditable(item.libraryScope);
              const curSuiteTier = String((sig && sig.triageTier) || "").toLowerCase();
              const applySuiteReadingTier = async (tierLabel, tierTag) => {
                await this.plugin.applyReadingTierToRows([item], tierLabel, tierTag, () => this.render());
              };
              const addTierSubmenuItems = (menuObj, withLeadingSeparator = false) => {
                if (withLeadingSeparator) menuObj.addSeparator();
                if (!isRowEditable) {
                  menuObj.addItem((mi) => mi.setTitle("Designate Reading Tier (Read-only group)").setIcon("lock").setDisabled(true));
                  return;
                }
                menuObj.addItem((mi) =>
                  mi
                    .setTitle((curSuiteTier.includes("full") ? "✓ " : "") + "Full Read (#triage-tier-1)")
                    .setIcon("check-circle-2")
                    .onClick(() => applySuiteReadingTier("Full Read", "triage-full-read"))
                );
                menuObj.addItem((mi) =>
                  mi
                    .setTitle((curSuiteTier.includes("skim") ? "✓ " : "") + "Targeted Skim (#triage-tier-2)")
                    .setIcon("eye")
                    .onClick(() => applySuiteReadingTier("Targeted Skim", "triage-skim"))
                );
                menuObj.addItem((mi) =>
                  mi
                    .setTitle((curSuiteTier.includes("park") ? "✓ " : "") + "Parked (#triage-tier-3)")
                    .setIcon("archive")
                    .onClick(() => applySuiteReadingTier("Parked", "triage-parked"))
                );
                if (sig && sig.triageLabel) {
                  menuObj.addItem((mi) => mi.setTitle("Clear Reading Tier").setIcon("x").onClick(() => applySuiteReadingTier("", "")));
                }
              };
              if (sig && sig.triageLabel) {
                const tBtn = wrap.createEl("button", {
                  type: "button",
                  cls: "tzs-suite-pill " + (sig.triageTone || "is-triaged"),
                  text: sig.triageLabel,
                });
                setObsTip(tBtn, "Taxonomy Triage: " + sig.triageTier + (sig.verifiedCount > 0 ? " (" + sig.verifiedCount + " verified)" : "") + " — click for Research Radar · right-click to change tier");
                tBtn.addEventListener("click", (ev) => {
                  ev.stopPropagation();
                  this.plugin.openSuiteCompanion("research-radar", item);
                });
                tBtn.addEventListener("contextmenu", (ev) => {
                  ev.preventDefault();
                  ev.stopPropagation();
                  if (typeof Menu !== "function") return;
                  const tMenu = new Menu();
                  addTierSubmenuItems(tMenu);
                  this.plugin.showMenu(tMenu, ev, tBtn);
                });
              }
              if (sig && sig.hasVisualBook) {
                const vbBtn = wrap.createEl("button", {
                  type: "button",
                  cls: "tzs-suite-pill is-vb",
                  text: "VB",
                });
                setObsTip(vbBtn, "Visual Book (" + (sig.visualBookKind || "visual").toUpperCase() + ") — click to open");
                vbBtn.addEventListener("click", (ev) => {
                  ev.stopPropagation();
                  const vbChild = (item.children || []).find((c) => c.badge && c.badge.isVisualBook);
                  if (vbChild) {
                    this.plugin.openAttachmentOrNoteTarget(vbChild, { sourceEl: vbBtn });
                  } else if (item.excalPath) {
                    const ef = this.app.vault.getAbstractFileByPath(item.excalPath);
                    if (ef instanceof TFile) this.plugin.openFileInObsidianPane(ef, "tab", vbBtn);
                  } else if (item.svgPath) {
                    const sf = this.app.vault.getAbstractFileByPath(item.svgPath);
                    if (sf instanceof TFile) this.plugin.openFileInObsidianPane(sf, "tab", vbBtn);
                  } else {
                    this.plugin.openSuiteCompanion("research-radar", item);
                  }
                });
              }
              if (sig && sig.provenanceStatus) {
                const pLbl = sig.provenanceTone === "is-bad"
                  ? "✕"
                  : sig.provenanceTone === "is-warn"
                    ? "⚠"
                    : (sig.provenanceScore !== null ? "✓ " + sig.provenanceScore : "✓");
                const pBtn = wrap.createEl("button", {
                  type: "button",
                  cls: "tzs-suite-pill is-prov-" + (sig.provenanceTone === "is-bad" ? "bad" : (sig.provenanceTone === "is-warn" ? "warn" : "ok")),
                  text: pLbl,
                });
                setObsTip(pBtn, "Citation Provenance: " + sig.provenanceStatus + (sig.provenanceScore !== null ? " (" + sig.provenanceScore + "/100)" : "") + " — click to inspect");
                pBtn.addEventListener("click", (ev) => {
                  ev.stopPropagation();
                  this.plugin.openSuiteCompanion("citation-provenance", item);
                });
              }
              const actBtn = wrap.createEl("button", {
                type: "button",
                cls: "tzs-suite-act-btn",
                text: hasAny ? "⋯" : "+",
              });
              actBtn.setAttribute("aria-label", "Aporia Atelier actions for this item");
              setObsTip(actBtn, hasAny ? "Aporia Atelier suite actions" : "Run Triage or open Aporia Atelier tool for this item");
              actBtn.addEventListener("click", (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                if (this.plugin.shouldSuppressMenuReopen(actBtn)) return;
                const menu = new Menu();
                this.plugin.appendSuiteItemContextActions(menu, item, [item], () => this.render(), actBtn, {
                  isSuiteButton: true,
                });
                this.plugin.showMenu(menu, ev, actBtn);
              });
            } else if (col.id === "publicationTitle") {
              const tdPub = tr.createEl("td", { cls: "tzs-td-pub", text: item.publicationTitle || "—" });
              if (item.publicationTitle) setObsTip(tdPub, item.publicationTitle);
            } else if (col.id === "itemType") {
              const tdKind = tr.createEl("td", { cls: "tzs-td-kind" });
              const kb = getItemKindBadge(item.itemType);
              const kp = tdKind.createSpan({ cls: "tzs-type-pill " + kb.cls, text: kb.label });
              setObsTip(kp, kb.fullLabel);
            } else if (col.id === "citekey") {
              const tdCk = tr.createEl("td", { cls: "tzs-td-citekey", text: item.citekey || "—" });
              if (item.citekey) setObsTip(tdCk, "@" + item.citekey);
            } else if (col.id === "dateAdded") {
              const rawAdd = String(item.dateAdded || "");
              const isoA = rawAdd.length >= 10 ? rawAdd.slice(0, 10) : "—";
              const tdAdd = tr.createEl("td", { cls: "tzs-td-modified", text: isoA });
              if (rawAdd) setObsTip(tdAdd, rawAdd);
            } else if (col.id === "dateModified") {
              const rawMod = String(item.dateModified || "");
              const iso = rawMod.length >= 10 ? rawMod.slice(0, 10) : "—";
              const tdMod = tr.createEl("td", { cls: "tzs-td-modified", text: iso });
              if (rawMod) setObsTip(tdMod, rawMod);
            } else if (col.id === "lastRead") {
              const rawLr = String(item.lastReadAt || "");
              const tdLr = tr.createEl("td", { cls: "tzs-td-modified", text: rawLr ? core.formatCompactDateTime(rawLr) : "—" });
              if (rawLr) setObsTip(tdLr, rawLr);
            } else if (col.id === "publisher") {
              const tdPubr = tr.createEl("td", { cls: "tzs-td-pub", text: item.publisher || "—" });
              if (item.publisher) setObsTip(tdPubr, item.publisher);
            } else if (col.id === "attachmentCount") {
              tr.createEl("td", { cls: "tzs-td-anns", text: String(item.attachmentCount || 0) });
            } else if (col.id === "noteCount") {
              tr.createEl("td", { cls: "tzs-td-anns", text: String(item.noteCount || 0) });
            } else if (col.id === "extra") {
              const tdEx = tr.createEl("td", { cls: "tzs-td-pub", text: item.extra || "—" });
              if (item.extra) setObsTip(tdEx, item.extra);
            } else if (col.id === "doi") {
              const tdDoi = tr.createEl("td", { cls: "tzs-td-citekey", text: item.doi || "—" });
              if (item.doi) setObsTip(tdDoi, item.doi);
            }
          }

          // Expandable Zotero-style sub-rows (Level-1 primary sub-items + Level-2 PDF annotations)
          if (isExpanded || isAnnExpanded) {
            const initSub = core.buildVisibleDeskSubrows({
              children,
              organized: annOrg,
              mainExpanded: isExpanded,
              annExpanded: isAnnExpanded,
              maxAnnotations: bs.annSubrowLimitByItem.get(item.id) || 60,
              collapsedAttachmentIds: bs.collapsedAttachmentAnnIds,
            });
            for (let si = 0; si < initSub.length; si++) {
              const entry = initSub[si];
              tbody.appendChild(
                entry.kind === "annotation-more"
                  ? buildTableAnnMoreSubrowEl(entry)
                  : (entry.kind === "annotation"
                    ? buildTableAnnotationSubrowEl(entry.ann, entry.pdfChild)
                    : buildTableSubrowEl(entry.child, entry.pdfAnns, entry.attAnnOpen))
              );
            }
          }
        }
      }
    }

    tableWrap.addEventListener("keydown", async (ev) => {
      if (!visibleRows.length) return;
      const idx = visibleRows.findIndex((r) => selectedItem && r.id === selectedItem.id);
      if (ev.key === "ArrowDown") {
        ev.preventDefault();
        const next = visibleRows[Math.min(visibleRows.length - 1, idx + 1)];
        bs.selectedItemId = next.id;
        bs.selectedSubItemKey = null;
        this._pendingFocus = { role: "table-nav" };
        this.plugin.refreshWorkspaceViews();
      } else if (ev.key === "ArrowUp") {
        ev.preventDefault();
        const prev = visibleRows[Math.max(0, idx - 1)];
        bs.selectedItemId = prev.id;
        bs.selectedSubItemKey = null;
        this._pendingFocus = { role: "table-nav" };
        this.plugin.refreshWorkspaceViews();
      } else if (ev.key === "ArrowRight" && ev.altKey && selectedItem && selectedItem.annotationCount > 0) {
        ev.preventDefault();
        if (!bs.expandedAnnotationItemIds) bs.expandedAnnotationItemIds = new Set();
        bs.expandedAnnotationItemIds.add(selectedItem.id);
        this._pendingFocus = { role: "table-nav" };
        this.render();
      } else if (ev.key === "ArrowLeft" && ev.altKey && selectedItem && bs.expandedAnnotationItemIds && bs.expandedAnnotationItemIds.has(selectedItem.id)) {
        ev.preventDefault();
        bs.expandedAnnotationItemIds.delete(selectedItem.id);
        this._pendingFocus = { role: "table-nav" };
        this.render();
      } else if (ev.key === "ArrowRight" && selectedItem && selectedItem.children && selectedItem.children.length > 0 && !bs.expandedItemIds.has(selectedItem.id)) {
        ev.preventDefault();
        bs.expandedItemIds.add(selectedItem.id);
        this._pendingFocus = { role: "table-nav" };
        this.render();
      } else if (ev.key === "ArrowLeft" && selectedItem && bs.expandedItemIds.has(selectedItem.id)) {
        ev.preventDefault();
        bs.expandedItemIds.delete(selectedItem.id);
        bs.selectedSubItemKey = null;
        this._pendingFocus = { role: "table-nav" };
        this.render();
      } else if (ev.key === "Enter" && selectedItem) {
        ev.preventDefault();
        if (selectedItem.notePath) {
          const f = this.app.vault.getAbstractFileByPath(selectedItem.notePath);
          if (f instanceof TFile) {
            await this.plugin.openFileInObsidianPane(f, "tab", tableWrap);
            return;
          }
        }
        const created = await this.plugin.syncItem(selectedItem.libraryScope, selectedItem.key);
        if (created) await this.plugin.openFileInObsidianPane(created, "tab", tableWrap);
        this.render();
      }
    });

    if (filtered.length > shownCount) {
      const pager = centerPane.createDiv({ cls: "tzs-pager-bar" });
      pager.createSpan({ cls: "tzs-muted", text: "Showing " + shownCount + " of " + filtered.length + " items" });
      const moreBtn = pager.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn", text: "Load +200" });
      moreBtn.addEventListener("click", () => { bs.tableDisplayLimit += 200; this.render(); });
      const allRowBtn = pager.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn", text: "Show all" });
      allRowBtn.addEventListener("click", () => { bs.tableDisplayLimit = filtered.length; this.render(); });
    }

    searchInput.addEventListener("input", () => {
      this.queryText = searchInput.value;
      searchClrBtn.toggleClass("is-hidden", !this.queryText);
      searchWrap.toggleClass("has-query", Boolean(this.queryText));
      const pos = searchInput.selectionStart;
      bs.tableDisplayLimit = 200;
      clearTimeout(this._filterTimer);
      this._filterTimer = setTimeout(() => {
        this._pendingFocus = { role: "main-search", selStart: pos, selEnd: pos };
        this.render();
      }, 140);
    });

    if (this._pendingFocus) {
      const pf = this._pendingFocus;
      if (pf.role === "main-search") {
        this._pendingFocus = null;
        searchInput.focus();
        try { searchInput.setSelectionRange(pf.selStart, pf.selEnd); } catch (_err) {}
      } else if (pf.role === "table-nav") {
        this._pendingFocus = null;
        tableWrap.focus();
        const selEl = listBodyEl ? listBodyEl.querySelector(".is-selected-row") : null;
        if (selEl && typeof selEl.scrollIntoView === "function") selEl.scrollIntoView({ block: "nearest" });
      }
    }

    // ── Pane 3 (Right): Collapsible Item Inspector & Annotations Drawer ───
    if (!inspectorDocked) {
      if (!s.rightPaneCollapsed) {
        const rResizer = threePane.createDiv({ cls: "tzs-cc-resizer" });
        setObsTip(rResizer, "Drag to resize Item Inspector · Double-click to reset");
        this.bindPixelResizer(rResizer, threePane, "--tzs-right-px", 230, 520, 320, true, async (px) => {
          s.rightPanePx = px;
          await this.plugin.saveSettings();
        });
      }

      if (s.rightPaneCollapsed) {
        const rail = threePane.createDiv({ cls: "tzs-cc-collapsed-drawer" });
        setObsTip(rail, "Expand Item Inspector Drawer");
        const expBtn = rail.createEl("button", { cls: "tzs-cc-drawer-expand-btn", text: "‹" });
        setObsTip(expBtn, "Expand Item Inspector Drawer");
        const expandRight = async () => {
          s.rightPaneCollapsed = false;
          await this.plugin.saveSettings();
          this.render();
        };
        expBtn.addEventListener("click", (ev) => { ev.stopPropagation(); expandRight(); });
        rail.createDiv({ cls: "tzs-cc-drawer-vlabel", text: "INSPECTOR (" + itemAnns.length + ")" });
        rail.addEventListener("click", expandRight);
      } else {
        const drawer = threePane.createDiv({ cls: "tzs-cc-studio-pane tzs-right-pane" });
        const dHead = drawer.createDiv({ cls: "tzs-cc-studio-head is-inspector-bar" });
        const dLeft = dHead.createDiv({ cls: "tzs-insp-bar-left" });
        const ledTone = !selectedItem ? "is-standby" : selectedItem.notePath ? "is-synced" : "is-active";
        dLeft.createSpan({ cls: "tzs-insp-bar-led " + ledTone });
        const isNotesMode = this.inspectorState && this.inspectorState.mode === "notes";
        dLeft.createSpan({
          cls: "tzs-insp-bar-kicker",
          text: isNotesMode ? "NOTES DECK" : "INSPECTOR",
        });
        if (selectedItem) {
          dLeft.createSpan({
            cls: "tzs-insp-bar-sub",
            text: "@" + (selectedItem.citekey || selectedItem.key) + (itemAnns.length ? " · " + itemAnns.length + " ann" : ""),
          });
        } else {
          dLeft.createSpan({ cls: "tzs-insp-bar-sub", text: "Standby" });
        }

        const rActs = dHead.createDiv({ cls: "tzs-head-actions" });
        const modeBtn = rActs.createEl("button", {
          type: "button",
          cls: "tzs-insp-mode-btn" + (isNotesMode ? " is-active" : ""),
          text: isNotesMode ? "Details" : "Notes",
        });
        setObsTip(modeBtn, isNotesMode ? "Return to Bibliographic Details & Annotations" : "Switch to Item & Library Notes Deck");
        modeBtn.addEventListener("click", () => {
          destroyInspectorNoteEditor(this, this.plugin);
          this.inspectorState.readingNote = null;
          this.inspectorState.mode = isNotesMode ? "details" : "notes";
          this.render();
        });
        const dockRBtn = rActs.createEl("button", { type: "button", cls: "tzs-cc-drawer-expand-btn" });
        applyIcon(dockRBtn, "panel-right", "R");
        setObsTip(dockRBtn, "Dock Zotero Inspector to Obsidian Right Sidebar");
        dockRBtn.addEventListener("click", () => this.plugin.dockInspectorToRightSidebar());
        const colBtn = rActs.createEl("button", { type: "button", cls: "tzs-cc-drawer-expand-btn", text: "›" });
        setObsTip(colBtn, "Collapse Inspector Drawer to slim rail");
        colBtn.addEventListener("click", async () => {
          s.rightPaneCollapsed = true;
          await this.plugin.saveSettings();
          this.render();
        });

        const dBody = drawer.createDiv({ cls: "tzs-cc-studio-body tzs-inspector-host" });
        renderItemInspectorBody(this.plugin, dBody, selectedItem, this.inspectorState, () => this.render(), this);
      }
    }
  }

  // ── Tab 2: Search & Loupe ──────────────────────────────────────────────

  renderSearchLoupeTab(body) {
    const filterBar = body.createDiv({ cls: "tzs-cc-filter-bar" });
    const sInput = filterBar.createEl("input", { cls: "tzs-cc-search-input tzs-grow", type: "text" });
    sInput.placeholder = "Instant <50ms search across quotes, comments, authors, tags...";
    sInput.value = this.searchQuery;

    const palette = this.plugin.getActivePalette();
    const slotGrp = filterBar.createDiv({ cls: "tzs-cc-pill-group" });
    const mk = (id, lbl, hex) => {
      const cnt = id === "all" ? this.plugin.searchIndex.length : this.plugin.searchIndex.filter((r) => r.slotId === id).length;
      const b = slotGrp.createEl("button", { cls: "tzs-cc-pill" });
      if (this.slotFilter === id) b.addClass("is-active");
      if (cnt === 0 && id !== "all") b.addClass("is-zero");
      if (hex) makeDotSpan(b, hex);
      b.createSpan({ text: " " + lbl + " (" + cnt + ")" });
      b.addEventListener("click", () => {
        this.slotFilter = id;
        this.render();
      });
    };
    mk("all", "All", null);
    for (let i = 0; i < palette.length; i++) {
      mk(palette[i].id, String(palette[i].name || palette[i].num).split(/\s+/)[0], palette[i].hex);
    }

    const hits = core.searchIndexRecords(this.plugin.searchIndex, this.searchQuery, { slotId: this.slotFilter, limit: 150 });
    const split = body.createDiv({ cls: "tzs-cc-split has-studio" });
    split.style.setProperty("--tzs-cc-split-left", this.splitLeftPct + "%");

    const left = split.createDiv({ cls: "tzs-cc-matrix-pane tzs-cc-body-scroll" });
    const wrap = left.createDiv({ cls: "tzs-cc-table-wrap" });
    const table = wrap.createEl("table", { cls: "tzs-cc-table" });
    const hr = table.createEl("thead").createEl("tr");
    ["Slot", "Source", "Excerpt", "Page"].forEach((t) => hr.createEl("th", { text: t }));
    const tb = table.createEl("tbody");

    for (let i = 0; i < hits.length; i++) {
      const hit = hits[i];
      const tr = tb.createEl("tr");
      if (this.selectedHitId === hit.id) tr.addClass("is-selected-row");
      const tdSlot = tr.createEl("td");
      makeDotSpan(tdSlot, hit.color);
      tdSlot.createSpan({ text: " " + hit.slotName });
      tr.createEl("td", { text: hit.displayLabel });
      tr.createEl("td", { text: (hit.text || hit.comment || "[Crop]").slice(0, 110) });
      tr.createEl("td", { text: hit.pageLabel || "?" });
      tr.addEventListener("click", () => {
        this.selectedHitId = hit.id;
        this.render();
      });
      tr.addEventListener("dblclick", () => {
        this.plugin.openSearchResultInObsidian(hit, "tab");
      });
      tr.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        this.plugin.openSearchHitContextMenu(ev, hit);
      });
    }

    const vRes = split.createDiv({ cls: "tzs-cc-resizer" });
    this.bindVerticalResizer(vRes, split, (pct) => { this.splitLeftPct = pct; }, 56);

    const right = split.createDiv({ cls: "tzs-cc-studio-pane" });
    const rHead = right.createDiv({ cls: "tzs-cc-studio-head" });
    rHead.createSpan({ cls: "tzs-studio-title", text: "Live PDF Hover-Crop Loupe" });
    const isDkPdf = Boolean(this.plugin.settings.darkPdfMode);
    const dkToggle = rHead.createEl("button", {
      type: "button",
      cls: "tzs-btn tzs-cc-mini-btn tzs-loupe-dark-btn" + (isDkPdf ? " is-dark-on" : ""),
    });
    const dkIc = dkToggle.createSpan({ cls: "tzs-btn-inline-icon" });
    applyIcon(dkIc, isDkPdf ? "moon" : "sun", isDkPdf ? "☾" : "☀");
    dkToggle.createSpan({ text: isDkPdf ? "Dark PDF" : "Original" });
    setObsTip(dkToggle, isDkPdf ? "Dark PDF crop preview ON — click for Light/Original" : "Light/Original PDF crop preview — click for Dark PDF");
    dkToggle.addEventListener("click", async () => {
      this.plugin.settings.darkPdfMode = !this.plugin.settings.darkPdfMode;
      this.plugin.settings.pdfReaderTheme = this.plugin.settings.darkPdfMode ? "dark" : "original";
      await this.plugin.saveSettings();
      this.plugin.syncAllPdfReaderThemes();
      this.render();
    });
    const rBody = right.createDiv({ cls: "tzs-cc-studio-body tzs-cc-body-scroll" });

    const sel = hits.find((h) => h.id === this.selectedHitId) || hits[0] || null;
    if (!sel) {
      rBody.createDiv({ cls: "tzs-empty", text: "Select an annotation to render a live PDF.js region crop preview." });
    } else {
      const pdfPage = core.resolveAnnotationPdfPage(sel);
      rBody.createDiv({ cls: "tzs-hit-source", text: sel.displayLabel + " · p. " + (sel.pageLabel || String(pdfPage)) });
      const canvasHost = rBody.createDiv({ cls: "tzs-loupe-preview-host" + (sel.attachmentKey ? " is-clickable-loupe" : "") });
      canvasHost.createDiv({ cls: "tzs-muted", text: "Rendering PDF region via loadPdfJs()…" });
      if (sel.attachmentKey) {
        setObsTip(canvasHost, "Click to open p. " + (sel.pageLabel || String(pdfPage)) + " at this exact passage in PDF Reader");
        canvasHost.addEventListener("click", () => this.plugin.openPdfInReaderTab({
          libraryScope: sel.libraryScope || "users/0",
          attachmentKey: sel.attachmentKey,
          parentKey: sel.parentKey || "",
          title: sel.displayLabel || "PDF",
          page: pdfPage,
          annotationKey: sel.annotationKey || "",
          targetPosition: sel.position || null,
        }, "tab", canvasHost));
      }
      this.plugin.renderPdfCropInto(canvasHost, {
        libraryScope: sel.libraryScope,
        attachmentKey: sel.attachmentKey,
        pageLabel: sel.pageLabel || String(pdfPage),
        position: sel.position,
        color: sel.color,
      });
      if (sel.text) {
        const qWrap = rBody.createDiv({ cls: "tzs-loupe-quote-wrap tzs-mt-sm" });
        qWrap.createDiv({ cls: "tzs-hit-quote", text: "“" + sel.text + "”" });
        const cpQBtn = qWrap.createEl("button", { type: "button", cls: "tzs-loupe-copy-btn" });
        applyIcon(cpQBtn, "copy", "⧉");
        setObsTip(cpQBtn, "Copy passage quote & citation");
        cpQBtn.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          const cite = [sel.displayLabel || "", sel.pageLabel ? ("p. " + sel.pageLabel) : ""].filter(Boolean).join(", ");
          const formatted = "“" + sel.text + "”" + (cite ? " (" + cite + ")" : "");
          await copyTextSafe(formatted, getSafeDoc(cpQBtn));
          applyIcon(cpQBtn, "check", "✓");
          this.plugin.showNotice("Copied quote & citation.", 2200, cpQBtn);
          setTimeout(() => { if (cpQBtn.isConnected) applyIcon(cpQBtn, "copy", "⧉"); }, 1200);
        });
      }
      if (sel.comment) rBody.createDiv({ cls: "tzs-hit-comment tzs-mt-sm", text: sel.comment });
      const act = rBody.createDiv({ cls: "tzs-btn-row tzs-mt-sm" });
      const insBtn = act.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Insert Quote" });
      setObsTip(insBtn, "Insert this passage as a formatted quote in your active Markdown note");
      insBtn.addEventListener("click", () => this.plugin.insertAnnotationQuote(sel));
      const cphBtn = act.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Copy w/ Highlight" });
      setObsTip(cphBtn, "Copy passage formatted with highlight markup & citation link");
      cphBtn.addEventListener("click", async () => {
        const formatted = core.formatAnnotationWithHighlight(sel, this.plugin.getActivePalette(), {
          highlightMode: this.plugin.getActiveHighlightMode(),
        });
        await copyTextSafe(formatted, getSafeDoc(cphBtn));
        this.plugin.showNotice("Copied highlight & citation.", 2200, cphBtn);
      });
      if (sel.attachmentKey) {
        const rdBtn = act.createEl("button", { type: "button", cls: "tzs-btn is-primary tzs-cc-mini-btn", text: "Open in PDF Reader" });
        setObsTip(rdBtn, "Open this PDF and jump straight to the highlighted passage on p. " + (sel.pageLabel || String(pdfPage)));
        rdBtn.addEventListener("click", () => this.plugin.openPdfInReaderTab({
          libraryScope: sel.libraryScope || "users/0",
          attachmentKey: sel.attachmentKey,
          parentKey: sel.parentKey || "",
          title: sel.displayLabel || "PDF",
          page: pdfPage,
          annotationKey: sel.annotationKey || "",
          targetPosition: sel.position || null,
        }, "tab", rdBtn));
      }
      const openBtn = act.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Open in Zotero Reader" });
      setObsTip(openBtn, "Open this passage inside Zotero Desktop's PDF Reader");
      openBtn.addEventListener("click", () => this.plugin.openZoteroTarget(sel.zoteroUri));
      const copyBtn = act.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn tzs-icon-text-btn" });
      const cIc = copyBtn.createSpan({ cls: "tzs-btn-inline-icon" });
      applyIcon(cIc, "link-2", "🔗");
      copyBtn.createSpan({ text: "Copy Z-Link" });
      setObsTip(copyBtn, "Copy Zotero deep-link (zotero://open-pdf/...) to this exact page");
      copyBtn.addEventListener("click", async () => {
        await copyTextSafe(sel.zoteroUri, getSafeDoc(copyBtn));
        this.plugin.showNotice("Copied Z-Link.", 2200, copyBtn);
      });
    }

    sInput.addEventListener("input", () => {
      this.searchQuery = sInput.value;
      const pos = sInput.selectionStart;
      clearTimeout(this._sTimer);
      this._sTimer = setTimeout(() => {
        this._pendingFocus = { role: "loupe-search", selStart: pos, selEnd: pos };
        this.render();
      }, 120);
    });

    if (this._pendingFocus && this._pendingFocus.role === "loupe-search") {
      const pf = this._pendingFocus;
      this._pendingFocus = null;
      sInput.focus();
      try { sInput.setSelectionRange(pf.selStart, pf.selEnd); } catch (_err) {}
    }
  }

  // ── Tab 3: Side-by-Side Dual-PDF Dialectical Pair Split ────────────────

  renderDualPdfTab(body) {
    const sources = this.plugin.getDualPdfSourceOptions();
    const outer = body.createDiv({ cls: "tzs-dual-outer" });
    const topSplit = outer.createDiv({ cls: "tzs-cc-split has-studio tzs-dual-top" });
    topSplit.style.setProperty("--tzs-cc-split-left", this.dualLeftPct + "%");

    const buildPane = (sideKey, label, onQuoteInput) => {
      const pane = topSplit.createDiv({ cls: "tzs-dual-pane" });
      const bar = pane.createDiv({ cls: "tzs-dual-bar" });
      bar.createSpan({ cls: "tzs-section-label", text: label });
      const curSrc = this.dualState["source" + sideKey];
      const pickBtn = bar.createEl("button", {
        cls: "tzs-pdf-picker-btn",
        text: curSrc ? curSrc.label : "Choose Vault or Zotero PDF…",
      });
      setObsTip(pickBtn, curSrc ? (curSrc.vaultPath || curSrc.label) : "Choose Vault or Zotero PDF");
      pickBtn.addEventListener("click", () => {
        const modal = new PdfPickerModal(
          this.app,
          this.plugin,
          "Select " + label,
          sources,
          curSrc ? curSrc.id : "",
          (picked) => {
            this.dualState["source" + sideKey] = picked || null;
            this.dualState["page" + sideKey] = 1;
            this.render();
          }
        );
        this.plugin.openModalInWindow(modal, pickBtn);
      });
      const pgInput = bar.createEl("input", { cls: "tzs-page-input", type: "number" });
      pgInput.min = "1";
      pgInput.value = String(this.dualState["page" + sideKey] || 1);
      setObsTip(pgInput, "PDF page number");

      const loadBtn = bar.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn", text: "Render" });
      const viewHost = pane.createDiv({ cls: "tzs-dual-canvas-host tzs-cc-body-scroll" });
      if (curSrc) {
        this.plugin.renderFullPdfPageInto(viewHost, curSrc, this.dualState["page" + sideKey] || 1);
      } else {
        viewHost.createDiv({ cls: "tzs-empty", text: "Select a PDF above to inspect side-by-side." });
      }

      const quoteBox = pane.createEl("textarea", { cls: "tzs-textarea" });
      quoteBox.placeholder = "Paste or type verbatim passage " + sideKey + " from this PDF...";
      quoteBox.value = this.dualState["quote" + sideKey] || "";
      quoteBox.addEventListener("input", () => {
        this.dualState["quote" + sideKey] = quoteBox.value;
        if (typeof onQuoteInput === "function") onQuoteInput();
      });

      pgInput.addEventListener("change", () => {
        this.dualState["page" + sideKey] = Math.max(1, Number(pgInput.value) || 1);
      });
      loadBtn.addEventListener("click", () => {
        this.dualState["page" + sideKey] = Math.max(1, Number(pgInput.value) || 1);
        this.render();
      });
    };

    let refreshDualGuide = () => {};
    buildPane("A", "PDF A", () => refreshDualGuide());
    const vRes = topSplit.createDiv({ cls: "tzs-cc-resizer" });
    this.bindVerticalResizer(vRes, topSplit, (pct) => { this.dualLeftPct = pct; }, 50);
    buildPane("B", "PDF B", () => refreshDualGuide());

    const hRes = outer.createDiv({ cls: "tzs-cc-resizer is-horizontal" });
    setObsTip(hRes, "Drag to resize Dialectical Pair bar · Double-click to reset");
    const bottom = outer.createDiv({ cls: "tzs-dual-bottom" });
    bottom.style.height = this.dualBottomPx + "px";
    this.bindHorizontalResizer(hRes, bottom, (px) => { this.dualBottomPx = px; }, 155);

    const relTips = {
      supports: "Supports — Passage B corroborates, replicates, or strengthens the claim in Passage A",
      contradicts: "Contradicts — Passage B challenges, refutes, or presents counter-evidence to Passage A",
      extends: "Extends — Passage B builds on, refines, or applies Passage A in a new context",
      critique: "Methodological Critique — Passage B flags limitations, sampling gaps, or design flaws in Passage A",
      methodological_critique: "Methodological Critique — Passage B flags limitations, sampling gaps, or design flaws in Passage A",
    };
    const row = bottom.createDiv({ cls: "tzs-cc-filter-bar" });
    const relGroup = row.createDiv({ cls: "tzs-cc-pill-group" });
    for (let i = 0; i < core.DIALECTICAL_RELATIONS.length; i++) {
      const rel = core.DIALECTICAL_RELATIONS[i];
      const b = relGroup.createEl("button", { type: "button", cls: "tzs-cc-pill", text: rel.label });
      if (this.dualState.relation === rel.id) b.addClass("is-active");
      setObsTip(b, relTips[rel.id] || ("Tag the dialectical relationship between Passage A and Passage B as " + rel.label));
      b.addEventListener("click", () => {
        this.dualState.relation = rel.id;
        this.render();
      });
    }

    const synthInput = row.createEl("input", { cls: "tzs-cc-search-input tzs-grow", type: "text" });
    synthInput.placeholder = "Optional one-line synthesis note connecting A and B...";
    synthInput.value = this.dualState.synthesisNote;
    synthInput.addEventListener("input", () => { this.dualState.synthesisNote = synthInput.value; });

    const dcWrap = bottom.createDiv({ cls: "tzs-btn-row tzs-mt-sm" });
    const dcLbl = dcWrap.createEl("label", { cls: "tzs-checkbox-label" });
    const dcChk = dcLbl.createEl("input", { type: "checkbox" });
    dcChk.checked = this.dualState.linkDcRelation;
    dcLbl.createSpan({ text: " Also link as Related Item in Zotero (bidirectional, opt-in write-back)" });
    setObsTip(dcLbl, "Adds a two-way Zotero Related link (dc:relation) between PDF A and PDF B when write-back is enabled in Settings");
    dcChk.addEventListener("change", () => { this.dualState.linkDcRelation = dcChk.checked; });

    const palette = this.plugin.getActivePalette();
    const emitBtn = dcWrap.createEl("button", { type: "button", cls: "tzs-btn is-primary", text: "Emit Dialectical Pair [!quote]" });
    setObsTip(emitBtn, "Insert a Layer-4 Citation Provenance compatible multi-bullet [!quote] callout pairing Passage A and B into your active Markdown note (or copy to clipboard if no note is open)");
    emitBtn.addEventListener("click", async () => {
      if (!this.dualState.quoteA.trim() || !this.dualState.quoteB.trim()) {
        this.plugin.showNotice("Enter both Passage A and Passage B before emitting a Dialectical Pair.", 3000, emitBtn);
        return;
      }
      const sA = this.dualState.sourceA || { authorYear: "Source A", author: "Source A", year: "" };
      const sB = this.dualState.sourceB || { authorYear: "Source B", author: "Source B", year: "" };
      const slotA = palette.find((s) => s.id === this.dualState.slotA) || palette[3];
      const slotB = palette.find((s) => s.id === this.dualState.slotB) || palette[2];
      const md = core.formatDialecticalPairCallout({
        relation: this.dualState.relation,
        synthesisNote: this.dualState.synthesisNote,
        passageA: {
          authorYear: sA.authorYear || sA.label,
          author: sA.author || sA.label,
          year: sA.year || "",
          pageLabel: String(this.dualState.pageA || 1),
          quote: this.dualState.quoteA,
          slot: slotA,
          hex: slotA.hex,
          zoteroUri: sA.attachmentKey ? core.buildZoteroUri("open-pdf", sA.libraryScope || "users/0", sA.attachmentKey, { page: this.dualState.pageA || 1 }) : "",
        },
        passageB: {
          authorYear: sB.authorYear || sB.label,
          author: sB.author || sB.label,
          year: sB.year || "",
          pageLabel: String(this.dualState.pageB || 1),
          quote: this.dualState.quoteB,
          slot: slotB,
          hex: slotB.hex,
          zoteroUri: sB.attachmentKey ? core.buildZoteroUri("open-pdf", sB.libraryScope || "users/0", sB.attachmentKey, { page: this.dualState.pageB || 1 }) : "",
        },
      });
      const inserted = await this.plugin.insertMarkdownInActiveOrCopy(md);
      if (this.dualState.linkDcRelation && sA.itemKey && sB.itemKey) {
        await this.plugin.linkBidirectionalDcRelation(sA, sB);
      }
      if (inserted) {
        this.plugin.showNotice("Emitted Layer 4 Provenance-compatible Dialectical Pair callout.", 3000, emitBtn);
      }
    });

    const guide = bottom.createDiv({ cls: "tzs-dual-guide tzs-muted" });
    refreshDualGuide = () => {
      const hasA = Boolean(this.dualState.quoteA.trim());
      const hasB = Boolean(this.dualState.quoteB.trim());
      if (hasA || hasB) {
        const relObj = core.DIALECTICAL_RELATIONS.find((r) => r.id === this.dualState.relation);
        const aLbl = this.dualState.sourceA ? this.dualState.sourceA.authorYear : "Source A";
        const bLbl = this.dualState.sourceB ? this.dualState.sourceB.authorYear : "Source B";
        guide.textContent = "Ready preview: [!quote] " + (relObj ? relObj.label : "Pair")
          + " · " + aLbl + " p. " + (this.dualState.pageA || 1) + (hasA ? " ✓" : " (empty)")
          + " ↔ " + bLbl + " p. " + (this.dualState.pageB || 1) + (hasB ? " ✓" : " (empty)")
          + " · Inserts verbatim callout with Zotero PDF deep-links.";
      } else {
        guide.textContent = "1. Pick PDF A & B above (Search, Zotero Library, or Vault folders) · 2. Paste two passages and pick a stance (Supports / Contradicts / Extends / Critique) · 3. Click Emit to insert a Provenance-anchored [!quote] callout into your active note.";
      }
    };
    refreshDualGuide();
  }

  // ── Tab 4: Tablet / E-Ink PDF /Annots Normalizer ───────────────────────

  renderEinkTab(body) {
    const scroll = body.createDiv({ cls: "tzs-cc-body-scroll" });
    const ctrl = scroll.createDiv({ cls: "tzs-card" });
    ctrl.createEl("h4", { text: "Import Annotated PDF (iPad / Onyx Boox / reMarkable / Kindle Scribe)" });
    const bar = ctrl.createDiv({ cls: "tzs-cc-filter-bar tzs-mt-sm" });

    const devSel = bar.createEl("select", { cls: "tzs-select" });
    for (let i = 0; i < core.EINK_DEVICE_PRESETS.length; i++) {
      const p = core.EINK_DEVICE_PRESETS[i];
      const o = devSel.createEl("option", { text: p.label });
      o.value = p.id;
      if (this.einkState.device === p.id) o.selected = true;
    }
    devSel.addEventListener("change", () => { this.einkState.device = devSel.value; });

    const pdfFiles = this.app.vault.getFiles().filter((f) => f.extension.toLowerCase() === "pdf");
    const pdfSel = bar.createEl("select", { cls: "tzs-select tzs-grow" });
    const blank = pdfSel.createEl("option", { text: "Choose an annotated PDF in this vault..." });
    blank.value = "";
    for (let i = 0; i < pdfFiles.length; i++) {
      const o = pdfSel.createEl("option", { text: pdfFiles[i].path });
      o.value = pdfFiles[i].path;
      if (this.einkState.pdfFilePath === pdfFiles[i].path) o.selected = true;
    }
    pdfSel.addEventListener("change", () => { this.einkState.pdfFilePath = pdfSel.value; });

    const scanBtn = bar.createEl("button", { cls: "tzs-btn is-primary", text: "Scan PDF /Annots" });
    scanBtn.addEventListener("click", async () => {
      const target = this.app.vault.getAbstractFileByPath(this.einkState.pdfFilePath);
      if (!(target instanceof TFile)) {
        new Notice("Select a PDF file from your vault first.");
        return;
      }
      const palette = this.plugin.getActivePalette();
      const annots = await this.plugin.extractPdfAnnotsFromVaultFile(target, palette);
      this.einkState.annots = annots;
      this.einkState.colorGroups = core.groupUniqueRawColors(annots, palette);
      this.einkState.overrides = {};
      this.einkState.statusMsg = "Found " + annots.length + " embedded /Annots item(s) across " + this.einkState.colorGroups.length + " unique color(s).";
      this.render();
    });

    if (this.einkState.statusMsg) {
      ctrl.createDiv({ cls: "tzs-muted tzs-mt-sm", text: this.einkState.statusMsg });
    }

    if (this.einkState.colorGroups.length) {
      const mapCard = scroll.createDiv({ cls: "tzs-card tzs-mt-sm" });
      mapCard.createEl("h4", { text: "Color-Snap Confirmation Table (CIE76 Lab Nearest Slot)" });
      const wrap = mapCard.createDiv({ cls: "tzs-cc-table-wrap" });
      const table = wrap.createEl("table", { cls: "tzs-cc-table" });
      const hr = table.createEl("thead").createEl("tr");
      ["Device Color", "Count", "Auto-Snap Slot", "Lab ΔE", "Override Mapping"].forEach((h) => hr.createEl("th", { text: h }));
      const tb = table.createEl("tbody");
      const palette = this.plugin.getActivePalette();

      for (let i = 0; i < this.einkState.colorGroups.length; i++) {
        const g = this.einkState.colorGroups[i];
        const tr = tb.createEl("tr");
        const tdHex = tr.createEl("td");
        makeDotSpan(tdHex, g.sourceHex);
        tdHex.createSpan({ text: " " + g.sourceHex });
        tr.createEl("td", { text: String(g.count) });
        const tdSnap = tr.createEl("td");
        makeDotSpan(tdSnap, g.snappedHex);
        tdSnap.createSpan({ text: " " + g.slotName });
        tr.createEl("td", { text: String(g.distanceLab) });
        const tdSel = tr.createEl("td");
        const sel = tdSel.createEl("select", { cls: "tzs-select" });
        for (let pi = 0; pi < palette.length; pi++) {
          const sl = palette[pi];
          const o = sel.createEl("option", { text: sl.num + ". " + sl.name });
          o.value = sl.id;
          const activeId = this.einkState.overrides[g.sourceHex] || g.slotId;
          if (sl.id === activeId) o.selected = true;
        }
        sel.addEventListener("change", () => {
          this.einkState.overrides[g.sourceHex] = sel.value;
        });
      }

      const optsRow = mapCard.createDiv({ cls: "tzs-btn-row tzs-mt-sm" });
      const pushLbl = optsRow.createEl("label", { cls: "tzs-checkbox-label" });
      const pushChk = pushLbl.createEl("input", { type: "checkbox" });
      pushChk.checked = this.einkState.pushToZotero;
      pushLbl.createSpan({ text: " Also push normalized annotations to Zotero (opt-in write-back)" });
      pushChk.addEventListener("change", () => { this.einkState.pushToZotero = pushChk.checked; });

      const impBtn = optsRow.createEl("button", { cls: "tzs-btn is-primary", text: "Write Synced Literature Note" });
      impBtn.addEventListener("click", async () => {
        const file = await this.plugin.writeEinkLiteratureNote(this.einkState);
        if (file) {
          new Notice("Created/updated E-Ink Literature Note: " + file.path);
          await this.plugin.openFileInObsidianPane(file, "tab");
        }
      });
    }
  }

  // ── Tab 5: Library Sentinel Hygiene Audit ──────────────────────────────

  renderHygieneTab(body) {
    if (!this.hygieneState) {
      this.hygieneState = {
        category: "apa",
        query: "",
        limit: 50,
        upgrades: new Map(),
        checkingKey: null,
        batchChecking: false,
        batchDone: 0,
        batchTotal: 0,
        batchCancelled: false,
        frontierQuery: "",
        frontierDays: 30,
        frontierLoading: false,
        frontierResults: [],
        frontierError: "",
        chaserInput: "",
        chaserParsed: null,
        chaserLoading: false,
        chaserCandidates: [],
        chaserError: "",
      };
    }
    const hs = this.hygieneState;
    const allRows = this.plugin.getSyncMatrixRows();
    const unified = this.plugin.getUnifiedHygieneAudit(allRows);
    const report = unified.report;
    const tagCollisions = unified.tagCollisions || [];
    const filenameIssues = unified.filenameIssues || [];
    const s = report.summary;

    const scroll = body.createDiv({ cls: "tzs-cc-body-scroll tzs-hygiene-wrap" });
    const kpiCard = scroll.createDiv({ cls: "tzs-card tzs-hygiene-kpi-card" });
    const topRow = kpiCard.createDiv({ cls: "tzs-hygiene-top-row" });
    const scoreCls = s.healthScore >= 85 ? "is-ok" : s.healthScore >= 60 ? "is-warn" : "is-bad";
    topRow.createSpan({ cls: "tzs-hygiene-score " + scoreCls, text: "Hygiene " + s.healthScore + "/100" });
    topRow.createSpan({ cls: "tzs-muted", text: s.totalItems + " items scanned offline" });

    const topActs = topRow.createDiv({ cls: "tzs-btn-row" });
    const rescanBtn = topActs.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Re-scan" });
    rescanBtn.addEventListener("click", () => {
      this._hygieneCache = null;
      this.plugin._unifiedHygieneCache = null;
      this.render();
    });
    const copyRepBtn = topActs.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Copy Report (.md)" });
    copyRepBtn.addEventListener("click", async () => {
      await copyTextSafe(sentinel.formatHygieneReportMD(report), getSafeDoc(copyRepBtn));
      new Notice("Copied Library Sentinel hygiene report.");
    });

    const pillRow = kpiCard.createDiv({ cls: "tzs-hygiene-pills" });
    const cats = [
      { id: "apa", label: "APA 7 Titles", count: s.apaCount },
      { id: "preprints", label: "Preprints", count: s.preprintCount },
      { id: "missing-pdf", label: "Missing PDFs", count: s.missingPdfCount },
      { id: "duplicates", label: "Duplicates", count: s.duplicateGroupCount },
      { id: "gaps", label: "Metadata Gaps", count: s.metadataGapCount },
      { id: "tag-collisions", label: "Tag Collisions", count: tagCollisions.length },
      { id: "pdf-filenames", label: "PDF Filenames", count: filenameIssues.length },
      { id: "frontier", label: "Living Frontier", count: hs.frontierResults.length },
      { id: "chaser", label: "Citation Chaser", count: hs.chaserCandidates.length },
    ];
    for (let i = 0; i < cats.length; i++) {
      const c = cats[i];
      const pb = pillRow.createEl("button", {
        type: "button",
        cls: "tzs-cc-pill tzs-hygiene-pill" + (hs.category === c.id ? " is-active" : ""),
        text: c.label + " (" + c.count + ")",
      });
      pb.addEventListener("click", () => {
        hs.category = c.id;
        hs.limit = 50;
        this.render();
      });
    }

    const searchRow = kpiCard.createDiv({ cls: "tzs-hygiene-search-row" });
    const searchInput = searchRow.createEl("input", { type: "text", cls: "tzs-input tzs-hygiene-search" });
    searchInput.placeholder = "Filter hygiene results by title, author, citekey, DOI…";
    searchInput.value = hs.query;

    const listHost = scroll.createDiv({ cls: "tzs-hygiene-list" });
    const inspectItem = (itemId) => {
      if (!itemId) return;
      this.plugin.browserState.selectedItemId = itemId;
      this.plugin.refreshWorkspaceViews();
    };

    const renderList = () => {
      listHost.empty();
      const q = String(hs.query || "").trim().toLowerCase();
      const matches = (obj) => {
        if (!q) return true;
        const hay = [obj.title, obj.proposedTitle, obj.creators, obj.citekey, obj.key, obj.doi, obj.server].filter(Boolean).join(" ").toLowerCase();
        return hay.indexOf(q) !== -1;
      };

      if (hs.category === "apa") {
        const items = report.apaIssues.filter(matches);
        if (!items.length) {
          listHost.createDiv({ cls: "tzs-empty", text: "All matching scholarly titles follow APA 7 sentence case." });
          return;
        }
        const shown = items.slice(0, hs.limit);
        for (let i = 0; i < shown.length; i++) {
          const it = shown[i];
          const card = listHost.createDiv({ cls: "tzs-card tzs-hygiene-card is-compact-hygiene-card" });
          const cHead = card.createDiv({ cls: "tzs-hygiene-card-head" });
          cHead.createSpan({ cls: "tzs-cc-cell-pill is-disabled", text: it.citekey ? "@" + it.citekey : it.key });
          cHead.createSpan({ cls: "tzs-hygiene-meta", text: [it.creators, it.year, it.itemType].filter(Boolean).join(" · ") });
          for (let j = 0; j < it.titleIssues.length; j++) {
            cHead.createSpan({ cls: "tzs-cc-cell-pill is-outdated", text: it.titleIssues[j] });
          }
          const acts = cHead.createDiv({ cls: "tzs-btn-row tzs-hygiene-card-acts" });
          const cp = acts.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn is-primary", text: "Copy Proposed" });
          setObsTip(cp, "Copy the APA 7 sentence-case title proposal to clipboard");
          cp.addEventListener("click", async () => {
            await copyTextSafe(it.proposedTitle, getSafeDoc(cp));
            this.plugin.showNotice("Copied proposed APA 7 title.", 2500, cp);
          });
          const ins = acts.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Inspect" });
          setObsTip(ins, "Select this item in Zotero Desk Inspector");
          ins.addEventListener("click", () => inspectItem(it.id));
          card.createDiv({ cls: "tzs-hygiene-diff-old", text: it.title });
          card.createDiv({ cls: "tzs-hygiene-diff-new", text: it.proposedTitle });
        }
        if (items.length > shown.length) {
          const more = listHost.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Load +50 (" + (items.length - shown.length) + " remaining)" });
          more.addEventListener("click", () => { hs.limit += 50; renderList(); });
        }
        return;
      }

      if (hs.category === "preprints") {
        const PREPRINT_SERVER_TIPS = {
          SSRN: "SSRN — Social Science Research Network preprint detected via DOI prefix (10.2139/ssrn), URL, or venue",
          arXiv: "arXiv — Physics, CS & Math preprint archive detected via DOI prefix (10.48550/arxiv), URL, or venue",
          bioRxiv: "bioRxiv — Biology preprint server detected via DOI prefix (10.1101/), URL, or venue",
          medRxiv: "medRxiv — Health sciences preprint server detected via DOI prefix (10.1101/), URL, or venue",
          PsyArXiv: "PsyArXiv — Psychology preprint server detected via DOI prefix (10.31234/), URL, or venue",
          SocArXiv: "SocArXiv — Sociology & social science preprint server detected via DOI prefix (10.31235/), URL, or venue",
          "OSF Preprints": "OSF Preprints — Open Science Framework preprint detected via DOI prefix (10.31219/), URL, or venue",
          ChemRxiv: "ChemRxiv — Chemistry preprint server detected via DOI prefix (10.26434/chemrxiv), URL, or venue",
          "Research Square": "Research Square — Multidisciplinary preprint detected via DOI prefix (10.21203/rs), URL, or venue",
        };
        const items = report.preprints.filter(matches);
        const lookupItems = items.filter((p) => Boolean(p.lookupUrl));
        const upgradeMatches = [];
        for (let i = 0; i < items.length; i++) {
          const u = hs.upgrades.get(items[i].id);
          if (u && u.candidate) upgradeMatches.push({ pp: items[i], upg: u });
        }

        const topBar = listHost.createDiv({ cls: "tzs-hygiene-preprint-bar" });
        topBar.createDiv({
          cls: "tzs-muted tzs-hygiene-offline-note",
          text: hs.batchChecking
            ? ("Checking Crossref " + hs.batchDone + "/" + hs.batchTotal + "…")
            : "Offline scan — Crossref is queried only when you click Check Upgrade or Batch Check.",
        });
        const barActs = topBar.createDiv({ cls: "tzs-btn-row" });
        if (hs.batchChecking) {
          const cancelBtn = barActs.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Cancel" });
          cancelBtn.addEventListener("click", () => {
            hs.batchCancelled = true;
            cancelBtn.disabled = true;
            cancelBtn.textContent = "Cancelling…";
          });
        } else if (lookupItems.length > 0) {
          const batchBtn = barActs.createEl("button", {
            type: "button",
            cls: "tzs-btn tzs-cc-mini-btn is-crossref-btn",
            text: "Batch Check Crossref (" + lookupItems.length + ")",
          });
          setObsTip(batchBtn, "Query Crossref sequentially (polite 250ms delay, opt-in) for all " + lookupItems.length + " preprint(s) in this list");
          batchBtn.addEventListener("click", async () => {
            hs.batchChecking = true;
            hs.batchDone = 0;
            hs.batchTotal = lookupItems.length;
            hs.batchCancelled = false;
            renderList();
            for (let i = 0; i < lookupItems.length; i++) {
              if (hs.batchCancelled) break;
              const target = lookupItems[i];
              hs.checkingKey = target.id;
              renderList();
              try {
                const resp = await requestUrl({ url: target.lookupUrl, headers: { Accept: "application/json" } });
                const json = resp.json || (resp.text ? JSON.parse(resp.text) : {});
                const cand = sentinel.parsePublishedUpgradeCandidate(json, "crossref", target);
                const plan = cand ? sentinel.planPreprintUpgradeMerge(target, cand) : null;
                hs.upgrades.set(target.id, { candidate: cand, plan });
              } catch (err) {
                hs.upgrades.set(target.id, { error: "Crossref lookup failed: " + String((err && err.message) || err) });
              } finally {
                hs.checkingKey = null;
                hs.batchDone = i + 1;
              }
              if (!hs.batchCancelled && i < lookupItems.length - 1) {
                await new Promise((resolve) => setTimeout(resolve, 250));
              }
            }
            hs.batchChecking = false;
            hs.batchCancelled = false;
            renderList();
            new Notice("Crossref preprint check complete (" + hs.batchDone + "/" + hs.batchTotal + ").");
          });
        }
        if (upgradeMatches.length > 0 && !hs.batchChecking) {
          const cpUpBtn = barActs.createEl("button", {
            type: "button",
            cls: "tzs-btn tzs-cc-mini-btn",
            text: "Copy Upgrades (" + upgradeMatches.length + ")",
          });
          setObsTip(cpUpBtn, "Copy all found Crossref journal upgrade candidates as Markdown");
          cpUpBtn.addEventListener("click", async () => {
            const lines = ["# Preprint Upgrade Candidates", ""];
            for (let i = 0; i < upgradeMatches.length; i++) {
              const { pp, upg } = upgradeMatches[i];
              const c = upg.candidate;
              lines.push("- **" + (pp.citekey ? "@" + pp.citekey : pp.key) + "** (" + pp.server + "): " + pp.title);
              lines.push("  - Published: *" + c.publicationTitle + "*" + (c.year ? " (" + c.year + ")" : "") + (c.doi ? " · DOI: `" + c.doi + "`" : "") + " (" + Math.round(c.similarity * 100) + "% match)");
            }
            await copyTextSafe(lines.join("\n"), getSafeDoc(cpUpBtn));
            new Notice("Copied " + upgradeMatches.length + " upgrade candidate(s).");
          });
        }

        if (!items.length) {
          listHost.createDiv({ cls: "tzs-empty", text: "No preprint items detected in the current library snapshot." });
          return;
        }
        const shown = items.slice(0, hs.limit);
        for (let i = 0; i < shown.length; i++) {
          const pp = shown[i];
          const card = listHost.createDiv({ cls: "tzs-card tzs-hygiene-card is-preprint-card" });
          const cHead = card.createDiv({ cls: "tzs-hygiene-card-head" });
          const srvPill = cHead.createSpan({ cls: "tzs-cc-cell-pill is-ok", text: pp.server });
          setObsTip(srvPill, PREPRINT_SERVER_TIPS[pp.server] || (pp.server + " — Preprint server detected from item metadata"));
          cHead.createSpan({ cls: "tzs-cc-cell-pill is-disabled", text: pp.citekey ? "@" + pp.citekey : pp.key });
          if (pp.libraryScope && pp.libraryScope.startsWith("groups/")) {
            const gBadge = cHead.createSpan({ cls: "tzs-cc-cell-pill is-ok", text: pp.libraryName || "Group" });
            setObsTip(gBadge, "Group Library: " + (pp.libraryName || pp.libraryScope));
          }
          if (pp.preprintId) cHead.createSpan({ cls: "tzs-hygiene-meta", text: pp.preprintId });

          const acts = cHead.createDiv({ cls: "tzs-btn-row tzs-hygiene-card-acts" });
          if (pp.lookupUrl) {
            const chk = acts.createEl("button", {
              type: "button",
              cls: "tzs-btn tzs-cc-mini-btn is-crossref-btn",
              text: hs.checkingKey === pp.id ? "Checking…" : "Check Upgrade (Crossref)",
            });
            setObsTip(chk, "Query Crossref API (opt-in) to check whether this preprint has a published journal version and preview metadata merge");
            chk.disabled = hs.checkingKey === pp.id || hs.batchChecking;
            chk.addEventListener("click", async () => {
              hs.checkingKey = pp.id;
              renderList();
              try {
                const resp = await requestUrl({ url: pp.lookupUrl, headers: { Accept: "application/json" } });
                const json = resp.json || (resp.text ? JSON.parse(resp.text) : {});
                const cand = sentinel.parsePublishedUpgradeCandidate(json, "crossref", pp);
                const plan = cand ? sentinel.planPreprintUpgradeMerge(pp, cand) : null;
                hs.upgrades.set(pp.id, { candidate: cand, plan });
              } catch (err) {
                hs.upgrades.set(pp.id, { error: "Crossref lookup failed: " + String((err && err.message) || err) });
              } finally {
                hs.checkingKey = null;
                renderList();
              }
            });
          }
          const ins = acts.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Inspect" });
          setObsTip(ins, "Select this item in Zotero Desk Inspector");
          ins.addEventListener("click", () => inspectItem(pp.id));

          card.createDiv({ cls: "tzs-hygiene-title", text: pp.title });
          const upg = hs.upgrades.get(pp.id);
          if (upg) {
            const box = card.createDiv({ cls: "tzs-hygiene-upgrade-box" });
            if (upg.error) {
              box.createDiv({ cls: "tzs-muted", text: upg.error });
            } else if (!upg.candidate) {
              box.createDiv({ cls: "tzs-muted", text: "No published journal match found on Crossref yet." });
            } else {
              box.createDiv({ cls: "tzs-hygiene-diff-new", text: "Match (" + Math.round(upg.candidate.similarity * 100) + "%): " + upg.candidate.publicationTitle + (upg.candidate.year ? " (" + upg.candidate.year + ")" : "") });
              if (upg.candidate.doi) box.createDiv({ cls: "tzs-hygiene-meta", text: "DOI: " + upg.candidate.doi });
              if (upg.plan && upg.plan.summary) box.createDiv({ cls: "tzs-muted", text: upg.plan.summary });
            }
          }
        }
        return;
      }

      if (hs.category === "missing-pdf") {
        const items = report.missingPdfs.filter(matches);
        if (!items.length) {
          listHost.createDiv({ cls: "tzs-empty", text: "Every matching scholarly item has an attached PDF." });
          return;
        }
        const shown = items.slice(0, hs.limit);
        for (let i = 0; i < shown.length; i++) {
          const it = shown[i];
          const card = listHost.createDiv({ cls: "tzs-card tzs-hygiene-card is-compact-hygiene-card" });
          const cHead = card.createDiv({ cls: "tzs-hygiene-card-head" });
          cHead.createSpan({ cls: "tzs-cc-cell-pill is-disabled", text: it.citekey ? "@" + it.citekey : it.key });
          cHead.createSpan({ cls: "tzs-hygiene-meta", text: [it.creators, it.year, it.itemType].filter(Boolean).join(" · ") });
          const acts = cHead.createDiv({ cls: "tzs-btn-row tzs-hygiene-card-acts" });
          const ins = acts.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Inspect" });
          setObsTip(ins, "Select this item in Zotero Desk Inspector");
          ins.addEventListener("click", () => inspectItem(it.id));
          if (it.doi) {
            const doiBtn = acts.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Copy DOI" });
            setObsTip(doiBtn, "Copy DOI to clipboard");
            doiBtn.addEventListener("click", async () => {
              await copyTextSafe(it.doi, getSafeDoc(doiBtn));
              this.plugin.showNotice("Copied DOI: " + it.doi, 2500, doiBtn);
            });
          }
          card.createDiv({ cls: "tzs-hygiene-title", text: it.title });
        }
        if (items.length > shown.length) {
          const more = listHost.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Load +50 (" + (items.length - shown.length) + " remaining)" });
          more.addEventListener("click", () => { hs.limit += 50; renderList(); });
        }
        return;
      }

      if (hs.category === "duplicates") {
        const groups = [
          ...report.duplicateDois.map((g) => ({ kind: "DOI", label: g.doi, items: g.items })),
          ...report.duplicateTitleYears.map((g) => ({ kind: "Title+Year", label: g.title + " (" + g.year + ")", items: g.items })),
        ].filter((g) => !q || g.label.toLowerCase().indexOf(q) !== -1 || g.items.some(matches));
        if (!groups.length) {
          listHost.createDiv({ cls: "tzs-empty", text: "No duplicate DOI or title+year groups detected." });
          return;
        }
        const shown = groups.slice(0, hs.limit);
        for (let i = 0; i < shown.length; i++) {
          const g = shown[i];
          const card = listHost.createDiv({ cls: "tzs-card tzs-hygiene-card" });
          const cHead = card.createDiv({ cls: "tzs-hygiene-card-head" });
          cHead.createSpan({ cls: "tzs-cc-cell-pill is-outdated", text: g.kind + " ×" + g.items.length });
          cHead.createSpan({ cls: "tzs-hygiene-title", text: g.label });
          for (let j = 0; j < g.items.length; j++) {
            const m = g.items[j];
            const mr = card.createDiv({ cls: "tzs-hygiene-dup-row" });
            mr.createSpan({ cls: "tzs-hygiene-meta", text: "[" + (m.libraryName || m.libraryScope) + "] " + (m.citekey ? "@" + m.citekey : m.key) + (m.hasPdf ? " · PDF" : "") });
            const ins = mr.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Inspect" });
            ins.addEventListener("click", () => inspectItem(m.id));
          }
        }
        return;
      }

      if (hs.category === "tag-collisions") {
        const filtered = tagCollisions.filter((g) => !q || String(g.canonical || g.lowerKey || "").toLowerCase().indexOf(q) !== -1 || (g.variants || []).some((v) => String(v.tag || v).toLowerCase().indexOf(q) !== -1));
        if (!filtered.length) {
          listHost.createDiv({ cls: "tzs-empty", text: "No case-colliding tags detected across synced libraries." });
          return;
        }
        const bar = listHost.createDiv({ cls: "tzs-hygiene-preprint-bar" });
        bar.createDiv({ cls: "tzs-muted tzs-hygiene-offline-note", text: "100% offline scan — merge case-colliding tags inside Zotero Library Sentinel (Tools -> Library Sentinel) or copy this canonical map." });
        const copyMapBtn = bar.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn is-primary", text: "Copy Canonical Map (.md)" });
        copyMapBtn.addEventListener("click", async () => {
          const md = ["# Tag Case-Collision Canonical Map", ""].concat(
            filtered.map((g) => "- **`" + g.canonical + "`** <- " + (g.variants || []).map((v) => "`" + (v.tag || v) + "` (" + (v.count || 1) + ")").join(", "))
          ).join("\n");
          await copyTextSafe(md, getSafeDoc(copyMapBtn));
          this.plugin.showNotice("Copied " + filtered.length + " canonical tag mapping(s).", 2500, copyMapBtn);
        });
        const shown = filtered.slice(0, hs.limit);
        for (let i = 0; i < shown.length; i++) {
          const g = shown[i];
          const card = listHost.createDiv({ cls: "tzs-card tzs-hygiene-card is-compact-hygiene-card" });
          const cHead = card.createDiv({ cls: "tzs-hygiene-card-head" });
          cHead.createSpan({ cls: "tzs-cc-cell-pill is-ok", text: "Canonical: " + g.canonical });
          cHead.createSpan({ cls: "tzs-hygiene-meta", text: (g.itemCount || (g.itemKeys && g.itemKeys.length) || 0) + " item(s)" });
          const cp = cHead.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Copy Canonical" });
          cp.addEventListener("click", async () => {
            await copyTextSafe(g.canonical, getSafeDoc(cp));
            this.plugin.showNotice("Copied tag: " + g.canonical, 2200, cp);
          });
          const varRow = card.createDiv({ cls: "tzs-hygiene-meta" });
          varRow.textContent = "Variants: " + (g.variants || []).map((v) => (v.tag || v) + " (" + (v.count || 1) + ")").join(" · ");
        }
        return;
      }

      if (hs.category === "pdf-filenames") {
        const filtered = filenameIssues.filter((f) => !q || [f.currentFilename, f.proposedFilename, f.title, f.citekey].filter(Boolean).join(" ").toLowerCase().indexOf(q) !== -1);
        if (!filtered.length) {
          listHost.createDiv({ cls: "tzs-empty", text: "All synced PDF attachment filenames match the scholarly naming convention." });
          return;
        }
        const bar = listHost.createDiv({ cls: "tzs-hygiene-preprint-bar" });
        bar.createDiv({ cls: "tzs-muted tzs-hygiene-offline-note", text: "100% offline scan — flags opaque arXiv/publisher filenames and proposes {{authorYear}} - {{title}}.pdf." });
        const copyAll = bar.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn is-primary", text: "Copy Rename Plan (.md)" });
        copyAll.addEventListener("click", async () => {
          const md = ["# PDF Filename Rename Plan", ""].concat(
            filtered.map((f) => "- `" + (f.currentFilename || f.filename) + "` -> `" + (f.proposedFilename || f.suggested) + "`")
          ).join("\n");
          await copyTextSafe(md, getSafeDoc(copyAll));
          this.plugin.showNotice("Copied " + filtered.length + " proposed PDF rename(s).", 2500, copyAll);
        });
        const shown = filtered.slice(0, hs.limit);
        for (let i = 0; i < shown.length; i++) {
          const f = shown[i];
          const card = listHost.createDiv({ cls: "tzs-card tzs-hygiene-card is-compact-hygiene-card" });
          const cHead = card.createDiv({ cls: "tzs-hygiene-card-head" });
          cHead.createSpan({ cls: "tzs-cc-cell-pill is-disabled", text: f.citekey ? "@" + f.citekey : (f.key || "PDF") });
          if (f.isOpaque) cHead.createSpan({ cls: "tzs-cc-cell-pill is-outdated", text: "Opaque ID" });
          const acts = cHead.createDiv({ cls: "tzs-btn-row tzs-hygiene-card-acts" });
          const cp = acts.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn is-primary", text: "Copy Proposed" });
          cp.addEventListener("click", async () => {
            await copyTextSafe(f.proposedFilename || f.suggested || "", getSafeDoc(cp));
            this.plugin.showNotice("Copied proposed PDF filename.", 2200, cp);
          });
          if (f.id) {
            const ins = acts.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Inspect" });
            ins.addEventListener("click", () => inspectItem(f.id));
          }
          card.createDiv({ cls: "tzs-hygiene-diff-old", text: f.currentFilename || f.filename || "" });
          card.createDiv({ cls: "tzs-hygiene-diff-new", text: f.proposedFilename || f.suggested || "" });
        }
        return;
      }

      if (hs.category === "frontier") {
        const panel = listHost.createDiv({ cls: "tzs-card tzs-hygiene-card" });
        panel.createDiv({ cls: "tzs-hygiene-title", text: "OpenAlex Living Literature Frontier (Opt-In)" });
        panel.createDiv({ cls: "tzs-muted", text: "Zero background calls — OpenAlex is queried strictly when you click Search Recent Arrivals." });
        const fRow = panel.createDiv({ cls: "tzs-btn-row tzs-mt-sm" });
        const qIn = fRow.createEl("input", { type: "text", cls: "tzs-input", attr: { placeholder: "Topic or construct (e.g. digital art provenance authenticity)..." } });
        qIn.value = hs.frontierQuery || "";
        qIn.addEventListener("input", () => { hs.frontierQuery = qIn.value; });
        const daysSel = fRow.createEl("select", { cls: "tzs-select" });
        for (const d of [14, 30, 90, 180]) {
          const opt = daysSel.createEl("option", { value: String(d), text: "Last " + d + " days" });
          if (hs.frontierDays === d) opt.selected = true;
        }
        daysSel.addEventListener("change", () => { hs.frontierDays = Number(daysSel.value) || 30; });
        const runBtn = fRow.createEl("button", { type: "button", cls: "tzs-btn is-primary", text: hs.frontierLoading ? "Searching..." : "Search Recent Arrivals" });
        runBtn.disabled = hs.frontierLoading;
        runBtn.addEventListener("click", async () => {
          const term = String(hs.frontierQuery || "").trim();
          if (!term) {
            this.plugin.showNotice("Enter a topic query first.", 2200, runBtn);
            return;
          }
          hs.frontierLoading = true;
          hs.frontierError = "";
          renderList();
          try {
            const url = sentinel.buildOpenAlexFrontierUrl(term, { days: hs.frontierDays, perPage: 15 });
            const res = await requestUrl({ url, method: "GET", headers: { Accept: "application/json" } });
            const raw = res.json || JSON.parse(res.text || "{}");
            const works = Array.isArray(raw.results) ? raw.results : [];
            hs.frontierResults = works.map((w) => ({
              title: w.display_name || w.title || "Untitled",
              year: w.publication_year || "",
              date: w.publication_date || "",
              doi: sentinel.normalizeDoi ? sentinel.normalizeDoi(w.doi) : (w.doi || ""),
              venue: (w.primary_location && w.primary_location.source && w.primary_location.source.display_name) || "",
              authors: Array.isArray(w.authorships) ? w.authorships.slice(0, 4).map((a) => a.author && a.author.display_name).filter(Boolean).join(", ") : "",
              oaUrl: (w.open_access && w.open_access.oa_url) || "",
            }));
          } catch (err) {
            hs.frontierError = "OpenAlex lookup failed: " + String((err && err.message) || err);
          } finally {
            hs.frontierLoading = false;
            renderList();
          }
        });
        if (hs.frontierResults.length > 0) {
          const cpMd = fRow.createEl("button", { type: "button", cls: "tzs-btn", text: "Copy Digest (.md)" });
          cpMd.addEventListener("click", async () => {
            const md = sentinel.formatFrontierDigestMD(hs.frontierResults, { title: "Living Frontier: " + (hs.frontierQuery || "Topic") });
            await copyTextSafe(md, getSafeDoc(cpMd));
            this.plugin.showNotice("Copied Living Frontier Markdown digest.", 2500, cpMd);
          });
        }
        if (hs.frontierError) panel.createDiv({ cls: "tzs-muted", text: hs.frontierError });
        for (let i = 0; i < hs.frontierResults.length; i++) {
          const r = hs.frontierResults[i];
          const card = listHost.createDiv({ cls: "tzs-card tzs-hygiene-card is-compact-hygiene-card" });
          const cHead = card.createDiv({ cls: "tzs-hygiene-card-head" });
          cHead.createSpan({ cls: "tzs-cc-cell-pill is-ok", text: r.date || String(r.year || "New") });
          cHead.createSpan({ cls: "tzs-hygiene-meta", text: [r.authors, r.venue].filter(Boolean).join(" · ") });
          if (r.doi) {
            const cp = cHead.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Copy DOI" });
            cp.addEventListener("click", async () => {
              await copyTextSafe(r.doi, getSafeDoc(cp));
              this.plugin.showNotice("Copied DOI: " + r.doi, 2200, cp);
            });
          }
          card.createDiv({ cls: "tzs-hygiene-title", text: r.title });
        }
        return;
      }

      if (hs.category === "chaser") {
        const panel = listHost.createDiv({ cls: "tzs-card tzs-hygiene-card" });
        panel.createDiv({ cls: "tzs-hygiene-title", text: "Citation Chaser — Parse & Verify Any Bibliography Line" });
        panel.createDiv({ cls: "tzs-muted", text: "Paste a reference or DOI to parse offline immediately, then click Verify via Crossref/OpenAlex on demand." });
        const ta = panel.createEl("textarea", { cls: "tzs-input tzs-mt-sm", attr: { rows: "3", placeholder: "Paste citation line, e.g. Locher, P., Krupinski, E. A., & Schaefer, A. (2015). Art and authenticity... doi:10.1037/aca0000026" } });
        ta.value = hs.chaserInput || "";
        ta.addEventListener("input", () => {
          hs.chaserInput = ta.value;
          hs.chaserParsed = sentinel.parseSelectedReferenceText(ta.value);
        });
        const btnRow = panel.createDiv({ cls: "tzs-btn-row tzs-mt-sm" });
        const parseBtn = btnRow.createEl("button", { type: "button", cls: "tzs-btn", text: "Parse Offline" });
        parseBtn.addEventListener("click", () => {
          hs.chaserParsed = sentinel.parseSelectedReferenceText(hs.chaserInput || "");
          renderList();
        });
        const verifyBtn = btnRow.createEl("button", { type: "button", cls: "tzs-btn is-primary", text: hs.chaserLoading ? "Verifying..." : "Verify via Crossref / OpenAlex" });
        verifyBtn.disabled = hs.chaserLoading;
        verifyBtn.addEventListener("click", async () => {
          const parsed = sentinel.parseSelectedReferenceText(hs.chaserInput || "");
          hs.chaserParsed = parsed;
          const urls = sentinel.buildCitationChaserLookupUrls(parsed);
          if (!urls.crossrefUrl && !urls.openAlexUrl) {
            hs.chaserError = "Paste a citation title or DOI first.";
            renderList();
            return;
          }
          hs.chaserLoading = true;
          hs.chaserError = "";
          hs.chaserCandidates = [];
          renderList();
          try {
            const cands = [];
            if (urls.crossrefUrl) {
              const r1 = await requestUrl({ url: urls.crossrefUrl, method: "GET", headers: { Accept: "application/json" } });
              const c1 = sentinel.parseCitationChaserCandidate(r1.json || JSON.parse(r1.text || "{}"), "crossref");
              if (c1) cands.push(c1);
            }
            if (urls.openAlexUrl) {
              const r2 = await requestUrl({ url: urls.openAlexUrl, method: "GET", headers: { Accept: "application/json" } });
              const c2 = sentinel.parseCitationChaserCandidate(r2.json || JSON.parse(r2.text || "{}"), "openalex");
              if (c2 && !cands.some((x) => x.doi && c2.doi && x.doi.toLowerCase() === c2.doi.toLowerCase())) cands.push(c2);
            }
            hs.chaserCandidates = cands;
          } catch (err) {
            hs.chaserError = "Lookup failed: " + String((err && err.message) || err);
          } finally {
            hs.chaserLoading = false;
            renderList();
          }
        });
        if (hs.chaserParsed && hs.chaserParsed.cleaned) {
          const p = hs.chaserParsed;
          panel.createDiv({
            cls: "tzs-muted tzs-mt-sm",
            text: "Parsed offline -> " + [p.doi ? "DOI: " + p.doi : "", p.year ? "Year: " + p.year : "", p.firstAuthor ? "Author: " + p.firstAuthor : "", p.titleQuery ? "Title: " + p.titleQuery : ""].filter(Boolean).join(" · "),
          });
        }
        if (hs.chaserError) panel.createDiv({ cls: "tzs-muted", text: hs.chaserError });
        for (let i = 0; i < hs.chaserCandidates.length; i++) {
          const c = hs.chaserCandidates[i];
          const card = listHost.createDiv({ cls: "tzs-card tzs-hygiene-card is-compact-hygiene-card" });
          const cHead = card.createDiv({ cls: "tzs-hygiene-card-head" });
          cHead.createSpan({ cls: "tzs-cc-cell-pill is-ok", text: (c.source || "verified").toUpperCase() });
          if (c.year) cHead.createSpan({ cls: "tzs-cc-cell-pill is-disabled", text: String(c.year) });
          if (c.doi) {
            const cp = cHead.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn is-primary", text: "Copy DOI" });
            cp.addEventListener("click", async () => {
              await copyTextSafe(c.doi, getSafeDoc(cp));
              this.plugin.showNotice("Copied DOI: " + c.doi, 2200, cp);
            });
          }
          card.createDiv({ cls: "tzs-hygiene-title", text: c.title || "Untitled" });
          card.createDiv({ cls: "tzs-hygiene-meta", text: [c.authorsText || (Array.isArray(c.creators) ? c.creators.map((x) => x.lastName || x.name).join(", ") : ""), c.venue, c.doi].filter(Boolean).join(" · ") });
        }
        return;
      }

      // Metadata gaps
      const items = report.metadataGaps.filter(matches);
      if (!items.length) {
        listHost.createDiv({ cls: "tzs-empty", text: "No metadata gaps found." });
        return;
      }
      const shown = items.slice(0, hs.limit);
      for (let i = 0; i < shown.length; i++) {
        const it = shown[i];
        const card = listHost.createDiv({ cls: "tzs-card tzs-hygiene-card is-compact-hygiene-card" });
        const cHead = card.createDiv({ cls: "tzs-hygiene-card-head" });
        cHead.createSpan({ cls: "tzs-cc-cell-pill is-disabled", text: it.citekey ? "@" + it.citekey : it.key });
        for (let j = 0; j < it.metadataGaps.length; j++) {
          cHead.createSpan({ cls: "tzs-cc-cell-pill is-outdated", text: it.metadataGaps[j] });
        }
        const acts = cHead.createDiv({ cls: "tzs-btn-row tzs-hygiene-card-acts" });
        const ins = acts.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Inspect" });
        setObsTip(ins, "Select this item in Zotero Desk Inspector");
        ins.addEventListener("click", () => inspectItem(it.id));
        card.createDiv({ cls: "tzs-hygiene-title", text: it.title });
      }
      if (items.length > shown.length) {
        const more = listHost.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Load +50 (" + (items.length - shown.length) + " remaining)" });
        more.addEventListener("click", () => { hs.limit += 50; renderList(); });
      }
    };

    searchInput.addEventListener("input", () => {
      hs.query = searchInput.value;
      hs.limit = 50;
      renderList();
    });
    renderList();
  }

  // ── Tab 6: Passive ZotLit + ZotFlow Migration Wizard ───────────────────

  renderMigrationTab(body) {
    const scroll = body.createDiv({ cls: "tzs-cc-body-scroll" });
    const card = scroll.createDiv({ cls: "tzs-card" });
    card.createEl("h4", { text: "Passive 1-Click Migration from ZotLit + ZotFlow Bridge" });
    card.createDiv({
      cls: "tzs-muted",
      text: "Detects installed legacy plugin settings (storage path, libraries, note folder) and scans vault notes for <!-- ZF_NOTE_BEG_... -->, [!zotflow-*], and data-annotation markers. Zero live coupling to ZotFlow internals.",
    });

    const stepsGrid = card.createDiv({ cls: "tzs-mig-steps tzs-mt-sm" });
    const migSteps = [
      { n: "1", title: "Read-Only Scan", desc: "Inspects vault notes and legacy plugin config without modifying a single byte." },
      { n: "2", title: "Import Settings", desc: "Copies your literature folder, attachment path, and Zotero storage path into Zotero Desk." },
      { n: "3", title: "Safe Wrap", desc: "Adds <!-- TNT_SYNC_START/END --> fences around legacy blocks while preserving all prose, AI summaries, and ^block-ids." },
    ];
    for (let si = 0; si < migSteps.length; si++) {
      const ms = stepsGrid.createDiv({ cls: "tzs-mig-step" });
      ms.createSpan({ cls: "tzs-mig-step-num", text: migSteps[si].n });
      const copy = ms.createDiv({ cls: "tzs-mig-step-copy" });
      copy.createDiv({ cls: "tzs-mig-step-title", text: migSteps[si].title });
      copy.createDiv({ cls: "tzs-muted", text: migSteps[si].desc });
    }

    const row = card.createDiv({ cls: "tzs-btn-row tzs-mt-sm" });
    const hasReadyMigration = this.migrationState.legacyNotes.some((n) => !n.alreadyMigrated);
    const scanBtn = row.createEl("button", {
      type: "button",
      cls: "tzs-btn" + (this.migrationState.scanned && hasReadyMigration ? "" : " is-primary"),
      text: "1. Scan Legacy Settings & Notes",
    });
    setObsTip(scanBtn, "Read-only scan for ZotFlow / ZotLit settings and legacy annotation markers across your vault");
    scanBtn.addEventListener("click", async () => {
      const imported = await this.plugin.detectLegacySettingsReadOnlyAsync();
      const legacyNotes = await this.plugin.scanLegacyLiteratureNotes();
      this.migrationState.scanned = true;
      this.migrationState.importedSettings = imported;
      this.migrationState.legacyNotes = legacyNotes;
      const readyCount = legacyNotes.filter((n) => !n.alreadyMigrated).length;
      const alreadyCount = legacyNotes.length - readyCount;
      if (readyCount > 0) {
        this.migrationState.lastResult = "Detected " + readyCount + " legacy note(s) ready for non-destructive TNT_SYNC wrapping" + (alreadyCount > 0 ? " (" + alreadyCount + " already wrapped)." : ".");
      } else if (alreadyCount > 0) {
        this.migrationState.lastResult = "All " + alreadyCount + " detected legacy note(s) are already wrapped in TNT_SYNC.";
      } else {
        this.migrationState.lastResult = "No legacy ZotLit/ZotFlow markers found in this vault.";
      }
      this.render();
    });

    const applySettingsBtn = row.createEl("button", { type: "button", cls: "tzs-btn", text: "2. Import Settings Only" });
    setObsTip(applySettingsBtn, "Copy detected folder paths from ZotFlow/ZotLit into Zotero Desk (does not disable or alter legacy plugins)");
    const hasLegacySettings = Boolean(this.migrationState.importedSettings && this.migrationState.importedSettings.hasDetectedLegacy);
    applySettingsBtn.disabled = !hasLegacySettings;
    applySettingsBtn.addEventListener("click", async () => {
      await this.plugin.applyImportedLegacySettings(this.migrationState.importedSettings);
      this.migrationState.lastResult = "Imported storage path, literature folder, and attachment folder settings.";
      this.render();
    });

    const wrapBtn = row.createEl("button", { type: "button", cls: "tzs-btn is-primary", text: "3. Wrap Legacy Notes Non-Destructively" });
    setObsTip(wrapBtn, "Preview a 1-note diff and confirm before inserting TNT_SYNC safety fences around legacy ZotFlow/ZotLit blocks");
    wrapBtn.disabled = !this.migrationState.legacyNotes.some((n) => !n.alreadyMigrated);
    wrapBtn.addEventListener("click", async () => {
      const readyNotes = this.migrationState.legacyNotes.filter((n) => n && !n.alreadyMigrated && n.file instanceof TFile);
      if (!readyNotes.length) return;
      const alreadyCount = this.migrationState.legacyNotes.length - readyNotes.length;
      const samplePath = readyNotes[0].path || readyNotes[0].file.path || "";
      let preview = { lineStart: 1, beforeSnippet: "(preview unavailable)", afterSnippet: "(preview unavailable)" };
      try {
        const sampleRaw = await this.app.vault.read(readyNotes[0].file);
        const sampleRes = core.migrateLegacyNoteNonDestructive(sampleRaw);
        preview = buildMigrationPreviewSnippet(sampleRaw, sampleRes && sampleRes.markdown ? sampleRes.markdown : sampleRaw);
      } catch (_err) {}
      const confirmModal = new LegacyMigrationConfirmModal(this.app, {
        readyCount: readyNotes.length,
        alreadyCount,
        samplePath,
        lineStart: preview.lineStart,
        beforeSnippet: preview.beforeSnippet,
        afterSnippet: preview.afterSnippet,
        onConfirm: async () => {
          const count = await this.plugin.wrapLegacyNotes(this.migrationState.legacyNotes);
          this.migrationState.legacyNotes = await this.plugin.scanLegacyLiteratureNotes();
          this.migrationState.lastResult = "Wrapped " + count + " legacy note(s) in <!-- TNT_SYNC_START/END --> while preserving all prose and ^block-id anchors.";
          this.render();
        },
      });
      this.plugin.openModalInWindow(confirmModal, wrapBtn);
    });

    if (this.migrationState.lastResult) {
      card.createDiv({ cls: "tzs-callout-ok tzs-mt-sm", text: this.migrationState.lastResult });
    }

    if (this.migrationState.importedSettings && this.migrationState.importedSettings.hasDetectedLegacy) {
      const imp = this.migrationState.importedSettings;
      const box = scroll.createDiv({ cls: "tzs-card tzs-mt-sm" });
      box.createEl("h4", { text: "Detected Legacy Settings" });
      const srcLabels = [];
      if (imp.detectedSources && imp.detectedSources.zotflow) srcLabels.push("ZotFlow");
      if (imp.detectedSources && imp.detectedSources.zotlit) srcLabels.push("ZotLit");
      if (imp.detectedSources && imp.detectedSources.bridge) srcLabels.push("ZotLit–ZotFlow Bridge");
      if (srcLabels.length) {
        box.createDiv({ cls: "tzs-muted", text: "Detected plugins: " + srcLabels.join(" · ") });
      }
      box.createDiv({ cls: "tzs-muted", text: "Literature folder: " + imp.literatureFolder + " · Attachments: " + imp.annotationImageFolder });
      box.createDiv({ cls: "tzs-muted", text: "Zotero storage: " + (imp.zoteroStoragePath || "(auto-discover)") + " · Libraries: " + imp.libraries.length });
    } else if (this.migrationState.scanned) {
      scroll.createDiv({ cls: "tzs-muted tzs-mt-sm", text: "No installed ZotFlow, ZotLit, or Bridge plugin settings detected." });
    }

    if (this.migrationState.scanned) {
      const wrap = scroll.createDiv({ cls: "tzs-cc-table-wrap tzs-mt-sm" });
      const table = wrap.createEl("table", { cls: "tzs-cc-table tzs-mig-table" });
      const hr = table.createEl("thead").createEl("tr");
      const migCols = [
        { label: "Note Path", cls: "tzs-mig-col-path", tip: "Click any note path to open natively in Obsidian" },
        { label: "ZF¹", cls: "tzs-mig-col-num", tip: "Legacy <!-- ZF_NOTE_BEG_... --> markers" },
        { label: "Callouts²", cls: "tzs-mig-col-num", tip: "Legacy [!zotflow-*] callout blocks" },
        { label: "Data³", cls: "tzs-mig-col-num", tip: "Legacy data-annotation span attributes" },
        { label: "Status", cls: "tzs-mig-col-status", tip: "Migration wrap status" },
      ];
      for (let m = 0; m < migCols.length; m++) {
        const th = hr.createEl("th", { cls: migCols[m].cls, text: migCols[m].label });
        setObsTip(th, migCols[m].tip);
      }
      const tb = table.createEl("tbody");
      if (!this.migrationState.legacyNotes.length) {
        const td = tb.createEl("tr").createEl("td", { cls: "tzs-empty", text: "No legacy ZotFlow/ZotLit notes found in your vault." });
        td.colSpan = 5;
      } else {
        for (let i = 0; i < this.migrationState.legacyNotes.length; i++) {
          const n = this.migrationState.legacyNotes[i];
          const tr = tb.createEl("tr");
          const tdP = tr.createEl("td", { cls: "tzs-mig-path-cell" });
          const pLink = tdP.createEl("button", { type: "button", cls: "tzs-mig-path-btn", text: n.path });
          setObsTip(pLink, "Open " + n.path + " in Obsidian");
          pLink.addEventListener("click", async () => {
            const f = this.app.vault.getAbstractFileByPath(n.path);
            if (f instanceof TFile) await this.plugin.openFileInObsidianPane(f, "tab");
          });
          tr.createEl("td", { cls: "tzs-mig-num-cell", text: String(n.info.zfNoteBegCount) });
          tr.createEl("td", { cls: "tzs-mig-num-cell", text: String(n.info.zfCalloutCount) });
          tr.createEl("td", { cls: "tzs-mig-num-cell", text: String(n.info.dataAnnoCount) });
          const tdS = tr.createEl("td", { cls: "tzs-mig-status-cell" });
          tdS.createSpan({
            cls: "tzs-cc-cell-pill " + (n.alreadyMigrated ? "is-ok" : "is-outdated"),
            text: n.alreadyMigrated ? "Wrapped" : "Ready",
          });
        }
      }
      const legend = scroll.createDiv({ cls: "tzs-mig-legend tzs-muted" });
      [
        "ZF¹: Legacy <!-- ZF_NOTE_BEG --> markers",
        "Callouts²: [!zotflow-*] callout blocks",
        "Data³: data-annotation span attributes",
        "Wrapped: Protected by TNT_SYNC fences",
        "Ready: Can be wrapped safely without data loss",
      ].forEach((txt) => legend.createSpan({ cls: "tzs-mig-legend-item", text: txt }));
    }
  }

  // ── Draggable Split Resizers (Pop-Out Safe via ownerDocument) ──────────

  bindVerticalResizer(handleEl, splitEl, onChange, defaultPct) {
    handleEl.style.touchAction = "none";
    handleEl.addEventListener("dblclick", () => {
      splitEl.style.setProperty("--tzs-cc-split-left", defaultPct + "%");
      onChange(defaultPct);
    });
    handleEl.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      const doc = getSafeDoc(handleEl);
      if (!doc) return;
      handleEl.addClass("is-dragging");
      const rect = splitEl.getBoundingClientRect();
      const onMove = (mv) => {
        if (!rect.width) return;
        const raw = ((mv.clientX - rect.left) / rect.width) * 100;
        const pct = Math.max(28, Math.min(74, Math.round(raw)));
        splitEl.style.setProperty("--tzs-cc-split-left", pct + "%");
        onChange(pct);
      };
      const win = doc.defaultView;
      const onUp = () => {
        handleEl.removeClass("is-dragging");
        doc.removeEventListener("pointermove", onMove);
        doc.removeEventListener("pointerup", onUp);
        doc.removeEventListener("pointercancel", onUp);
        if (win) win.removeEventListener("blur", onUp);
        if (this._activeDragCleanups) this._activeDragCleanups.delete(onUp);
      };
      if (!this._activeDragCleanups) this._activeDragCleanups = new Set();
      this._activeDragCleanups.add(onUp);
      doc.addEventListener("pointermove", onMove);
      doc.addEventListener("pointerup", onUp);
      doc.addEventListener("pointercancel", onUp);
      if (win) win.addEventListener("blur", onUp);
    });
  }

  bindPixelResizer(handleEl, hostEl, cssVar, minPx, maxPx, defaultPx, fromRight, onCommit) {
    handleEl.style.touchAction = "none";
    handleEl.addEventListener("dblclick", () => {
      hostEl.style.setProperty(cssVar, defaultPx + "px");
      onCommit(defaultPx);
    });
    handleEl.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      const doc = getSafeDoc(handleEl);
      if (!doc) return;
      handleEl.addClass("is-dragging");
      const startX = ev.clientX;
      const curRaw = parseInt(String(hostEl.style.getPropertyValue(cssVar) || defaultPx), 10) || defaultPx;
      let latest = curRaw;
      const onMove = (mv) => {
        const dx = mv.clientX - startX;
        latest = Math.max(minPx, Math.min(maxPx, Math.round(fromRight ? curRaw - dx : curRaw + dx)));
        hostEl.style.setProperty(cssVar, latest + "px");
      };
      const win = doc.defaultView;
      const teardown = (commit) => {
        handleEl.removeClass("is-dragging");
        doc.removeEventListener("pointermove", onMove);
        doc.removeEventListener("pointerup", onUp);
        doc.removeEventListener("pointercancel", onCancel);
        if (win) win.removeEventListener("blur", onCancel);
        if (this._activeDragCleanups) this._activeDragCleanups.delete(onCancel);
        if (commit) onCommit(latest);
      };
      const onUp = () => teardown(true);
      const onCancel = () => teardown(false);
      if (!this._activeDragCleanups) this._activeDragCleanups = new Set();
      this._activeDragCleanups.add(onCancel);
      doc.addEventListener("pointermove", onMove);
      doc.addEventListener("pointerup", onUp);
      doc.addEventListener("pointercancel", onCancel);
      if (win) win.addEventListener("blur", onCancel);
    });
  }

  bindHorizontalResizer(handleEl, targetEl, onChange, defaultPx) {
    handleEl.style.touchAction = "none";
    handleEl.addEventListener("dblclick", () => {
      targetEl.style.height = defaultPx + "px";
      onChange(defaultPx);
    });
    handleEl.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      const doc = getSafeDoc(handleEl);
      if (!doc) return;
      handleEl.addClass("is-dragging");
      const startY = ev.clientY;
      const startH = targetEl.getBoundingClientRect().height;
      const onMove = (mv) => {
        const nextH = Math.max(96, Math.min(360, Math.round(startH - (mv.clientY - startY))));
        targetEl.style.height = nextH + "px";
        onChange(nextH);
      };
      const win = doc.defaultView;
      const onUp = () => {
        handleEl.removeClass("is-dragging");
        doc.removeEventListener("pointermove", onMove);
        doc.removeEventListener("pointerup", onUp);
        doc.removeEventListener("pointercancel", onUp);
        if (win) win.removeEventListener("blur", onUp);
        if (this._activeDragCleanups) this._activeDragCleanups.delete(onUp);
      };
      if (!this._activeDragCleanups) this._activeDragCleanups = new Set();
      this._activeDragCleanups.add(onUp);
      doc.addEventListener("pointermove", onMove);
      doc.addEventListener("pointerup", onUp);
      doc.addEventListener("pointercancel", onUp);
      if (win) win.addEventListener("blur", onUp);
    });
  }

  openColumnMenu(ev, anchorEl) {
    if (typeof Menu !== "function") return;
    const s = this.plugin.settings;
    if (!s.visibleColumns) s.visibleColumns = Object.assign({}, DEFAULT_VISIBLE_COLUMNS);
    const menu = new Menu();
    for (let i = 0; i < LIBRARY_COLUMNS.length; i++) {
      const col = LIBRARY_COLUMNS[i];
      if (col.required) continue;
      const isOn = Boolean(s.visibleColumns[col.id]);
      menu.addItem((item) => {
        item
          .setTitle(col.menuLabel || col.label)
          .setChecked(isOn)
          .onClick(async () => {
            s.visibleColumns[col.id] = !isOn;
            await this.plugin.saveSettings();
            this.render();
          });
      });
    }
    menu.addSeparator();
    const isMutedBadges = s.typeBadgeStyle !== "tinted";
    menu.addItem((item) => {
      item
        .setTitle("Neutral Gray Type Badges (Colored Text)")
        .setChecked(isMutedBadges)
        .onClick(async () => {
          s.typeBadgeStyle = isMutedBadges ? "tinted" : "muted";
          await this.plugin.saveSettings();
          this.plugin.refreshWorkspaceViews();
        });
    });
    menu.addSeparator();
    menu.addItem((item) => {
      item
        .setTitle("Reset Column Order, Widths & Visibility")
        .setIcon("rotate-ccw")
        .onClick(async () => {
          s.columnOrder = [];
          s.columnWidths = {};
          s.visibleColumns = Object.assign({}, DEFAULT_VISIBLE_COLUMNS);
          await this.plugin.saveSettings();
          this.render();
        });
    });
    this.plugin.showMenu(menu, ev, anchorEl || null);
  }

  bindColumnResizer(handleEl, thEl, tableEl, col, visibleCols) {
    handleEl.addEventListener("click", (ev) => {
      ev.stopPropagation();
    });
    handleEl.addEventListener("dblclick", async (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
      if (this.plugin.settings.columnWidths) {
        delete this.plugin.settings.columnWidths[col.id];
      }
      await this.plugin.saveSettings();
      this.render();
    });
    handleEl.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const doc = getSafeDoc(handleEl);
      if (!doc) return;
      const s = this.plugin.settings;
      if (!s.columnWidths) s.columnWidths = {};
      this._colResizingActive = true;
      thEl.draggable = false;
      handleEl.addClass("is-dragging");
      const startX = ev.clientX;
      const startW = Math.round(thEl.getBoundingClientRect().width) || col.defaultPx || col.minPx;
      let lastPx = startW;

      const calcOtherFixed = () => {
        let sum = 0;
        for (let i = 0; i < visibleCols.length; i++) {
          const c = visibleCols[i];
          if (c.id === "title" || c.id === col.id) continue;
          const saved = Number(s.columnWidths[c.id]);
          const w = Number.isFinite(saved) && saved > 0 ? Math.max(c.minPx, Math.min(c.maxPx, Math.round(saved))) : (c.defaultPx || 80);
          sum += w;
        }
        return sum;
      };

      const onMove = (mv) => {
        const minW = Math.max(36, col.minPx || 44);
        const maxW = Math.max(260, col.maxPx || 640);
        const nextPx = Math.max(minW, Math.min(maxW, Math.round(startW + (mv.clientX - startX))));
        lastPx = nextPx;
        thEl.style.width = nextPx + "px";
        thEl.style.minWidth = nextPx + "px";
        const otherFixed = calcOtherFixed();
        if (col.id === "title") {
          const total = 30 + nextPx + otherFixed;
          tableEl.style.minWidth = total + "px";
          tableEl.style.width = total + "px";
        } else {
          const savedT = Number(s.columnWidths.title);
          const tMin = Number.isFinite(savedT) && savedT > 0 ? Math.max(150, Math.min(600, Math.round(savedT))) : 180;
          const total = 30 + tMin + otherFixed + nextPx;
          tableEl.style.minWidth = total + "px";
          if (Number.isFinite(savedT) && savedT > 0) {
            tableEl.style.width = total + "px";
          }
        }
      };

      const win = doc.defaultView;
      const teardownCol = async (commit) => {
        this._colResizingActive = false;
        thEl.draggable = true;
        handleEl.removeClass("is-dragging");
        doc.removeEventListener("pointermove", onMove);
        doc.removeEventListener("pointerup", onUp);
        doc.removeEventListener("pointercancel", onCancel);
        if (win) win.removeEventListener("blur", onCancel);
        if (this._activeDragCleanups) this._activeDragCleanups.delete(onCancel);
        this._suppressSortUntil = Date.now() + 250;
        if (commit && !this.plugin._unloaded) {
          s.columnWidths[col.id] = lastPx;
          await this.plugin.saveSettings();
        }
      };
      const onUp = () => teardownCol(true);
      const onCancel = () => teardownCol(false);
      if (!this._activeDragCleanups) this._activeDragCleanups = new Set();
      this._activeDragCleanups.add(onCancel);

      doc.addEventListener("pointermove", onMove);
      doc.addEventListener("pointerup", onUp);
      doc.addEventListener("pointercancel", onCancel);
      if (win) win.addEventListener("blur", onCancel);
    });
  }
}

// ── Dockable Companion Sidebar Views (Left Collections + Right Inspector) ──

class ZoteroCollectionsView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType() {
    return COLLECTIONS_VIEW_TYPE;
  }

  getDisplayText() {
    return "Zotero Collections";
  }

  getIcon() {
    return "folder-tree";
  }

  async onOpen() {
    this.render();
    this.plugin.refreshSyncViews();
  }

  async onClose() {
    if (this.plugin && this.plugin._activeSplitterCleanups) {
      for (const fn of [...this.plugin._activeSplitterCleanups]) {
        try { fn(); } catch (_err) {}
      }
      this.plugin._activeSplitterCleanups.clear();
    }
    setTimeout(() => {
      if (this.plugin && !this.plugin._unloaded) this.plugin.refreshSyncViews();
    }, 0);
  }

  render() {
    const container = this.containerEl.children[1];
    if (!container) return;
    const prevScroll = container.querySelector(".tzs-collections-top-scroll");
    if (prevScroll) this.plugin._colTreeScrollTop = prevScroll.scrollTop;
    container.empty();

    const doc = getSafeDoc(container);
    const effTheme = this.plugin.getEffectiveTheme ? this.plugin.getEffectiveTheme(doc) : "dark";
    const pane = container.createDiv({ cls: "tzs-sidebar-pane" + (this.plugin.settings.typeBadgeStyle !== "tinted" ? " is-muted-type-badges" : "") });
    const allRows = this.plugin.getSyncMatrixRows();
    const libs = this.plugin.getIndexedLibraries();
    const { libTrees } = buildLibraryTrees(libs, allRows);

    const openCompanionFromCol = (target, sb) => {
      if (target === "zotero-desk") {
        this.plugin.openCommandCenter("sync", undefined, sb);
        return;
      }
      const sel = typeof this.plugin.getActiveInspectorItem === "function" ? this.plugin.getActiveInspectorItem() : null;
      this.plugin.openSuiteCompanion(target, sel, sb);
    };

    const headerWrap = pane.createDiv({ cls: "tzs-insp-head-wrap" });
    const headerCard = headerWrap.createDiv({ cls: "tzs-sent-head-card tzs-insp-head-card tzs-col-head-card" });
    const uhead = renderUnifiedHeader(headerCard, this.app, {
      variant: "sidebar",
      logoClass: "tzs-sent-logo-box",
      titleClass: "tzs-sent-title",
      subtitleClass: "tzs-sent-sub",
      rightClass: "tzs-sent-head-acts",
      dockClass: "tzs-sent-dock",
      tone: "zotero",
      stageId: "l0",
      selfTarget: "zotero-collections",
      bentoSvg: bento.renderSyncLogoBentoSVG(effTheme),
      title: "Collections",
      subtitle: `${allRows.length} items · ${libs.length} Lib.`,
      onOpenCompanion: openCompanionFromCol,
    });

    const colHeadActs = uhead.rightEl;
    appendSuiteDoctorButton(colHeadActs, this.app, {
      compact: true,
      sourcePluginId: "taxonomy-zotero-sync",
      sourcePluginName: "Zotero Collections",
    });
    const colGuideBtn = colHeadActs.createEl("button", { type: "button", cls: "aa-guide-icon-btn is-compact" });
    colGuideBtn.setAttribute("aria-label", "Open Zotero Desk Visual Guide");
    mountGuideQuestionIcon(colGuideBtn, 13);
    setObsTip(colGuideBtn, "Open Zotero Desk Visual Guide");
    colGuideBtn.addEventListener("click", () => this.plugin.openQuickGuideModal(colGuideBtn, "overview"));
    const colOrb = colHeadActs.createEl("button", { type: "button", cls: "tzs-aa-mark is-icon-only" });
    bento.mountSvg(colOrb, bento.renderAporiaAtelierEmblemSVG(effTheme, 16));
    bindTzsAporiaClick(colOrb, this.app, "Aporia Atelier · Zotero Collections");

    const head = pane.createDiv({ cls: "tzs-sidebar-head is-sub-toolbar" });
    renderCollectionsHeaderBar(this.plugin, head, libs, libTrees, () => this.plugin.refreshWorkspaceViews(), {
      isDocked: true,
    });

    const body = pane.createDiv({ cls: "tzs-sidebar-body" });
    renderCollectionsTreeBody(this.plugin, body, allRows, libs, libTrees, () => this.plugin.refreshWorkspaceViews());
  }
}

class ZoteroInspectorView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.inspectorState = getInspectorStateDefaults();
  }

  getViewType() {
    return INSPECTOR_VIEW_TYPE;
  }

  getDisplayText() {
    return "Zotero Inspector";
  }

  getIcon() {
    return "book-open";
  }

  async onOpen() {
    this.render();
    this.plugin.refreshSyncViews();
  }

  async onClose() {
    destroyInspectorNoteEditor(this, this.plugin);
    setTimeout(() => {
      if (this.plugin && !this.plugin._unloaded) this.plugin.refreshSyncViews();
    }, 0);
  }

  render() {
    const container = this.containerEl.children[1];
    if (!container) return;

    const selectedItem = this.plugin.getActiveInspectorItem();
    const inspByline = selectedItem
      ? ([
          selectedItem.creators ? String(selectedItem.creators).split(/[;,]/)[0].trim() : "",
          selectedItem.year || "",
          selectedItem.citekey ? "@" + selectedItem.citekey : "",
        ].filter(Boolean).join(" · ") || selectedItem.title || selectedItem.displayLabel)
      : "Metadata, Highlights, Notes & Provenance";

    const resolved = resolveInspectorReadingNote(this.plugin, selectedItem, this.inspectorState);
    if (
      resolved.readingNoteObj &&
      this._activeNoteEditor &&
      this._activeNoteId === resolved.readingNoteObj.id &&
      this._noteEditorEl &&
      this._noteEditorEl.isConnected
    ) {
      const subEl = container.querySelector(".tzs-insp-head-card .tzs-sent-sub");
      if (subEl) subEl.textContent = inspByline;
      return;
    }

    const prevMainEl = container.querySelector(".tzs-inspector-main");
    const curItemId = selectedItem ? selectedItem.id : "";
    if (prevMainEl && this.inspectorState._lastInspItemId === curItemId) {
      this.inspectorState.lastMainScrollTop = prevMainEl.scrollTop;
    } else if (this.inspectorState._lastInspItemId !== curItemId) {
      this.inspectorState._lastInspItemId = curItemId;
      this.inspectorState.lastMainScrollTop = 0;
    }

    destroyInspectorNoteEditor(this, this.plugin);
    container.empty();

    const doc = getSafeDoc(container);
    const effTheme = this.plugin.getEffectiveTheme ? this.plugin.getEffectiveTheme(doc) : "dark";
    const pane = container.createDiv({ cls: "tzs-sidebar-pane" + (this.plugin.settings.typeBadgeStyle !== "tinted" ? " is-muted-type-badges" : "") });

    // Unified Crimson L0 Sidebar Header (1:1 parity with Library Sentinel & Citation Provenance)
    const headerWrap = pane.createDiv({ cls: "tzs-insp-head-wrap" });
    const headerCard = headerWrap.createDiv({ cls: "tzs-sent-head-card tzs-insp-head-card" });
    const uhead = renderUnifiedHeader(headerCard, this.app, {
      variant: "sidebar",
      logoClass: "tzs-sent-logo-box",
      titleClass: "tzs-sent-title",
      subtitleClass: "tzs-sent-sub",
      rightClass: "tzs-sent-head-acts",
      dockClass: "tzs-sent-dock",
      tone: "zotero",
      stageId: "l0",
      selfTarget: "zotero-inspector",
      bentoSvg: bento.renderSyncLogoBentoSVG(effTheme),
      title: "Zotero Inspector",
      subtitle: inspByline,
      onOpenCompanion: (target, sb) => {
        if (target === "zotero-desk") {
          this.plugin.openCommandCenter("sync", undefined, sb);
          return;
        }
        this.plugin.openSuiteCompanion(target, selectedItem, sb);
      },
    });
    const acts = uhead.rightEl;
    const inlineBtn = acts.createEl("button", { type: "button", cls: "tzs-sent-icon-btn" });
    applyIcon(inlineBtn, "panel-right", "R");
    setObsTip(inlineBtn, "Move Zotero Inspector back inside Zotero Desk tab (Inline)");
    inlineBtn.addEventListener("click", () => this.plugin.undockInspectorToInline());

    appendSuiteDoctorButton(acts, this.app, {
      compact: true,
      sourcePluginId: "taxonomy-zotero-sync",
      sourcePluginName: "Zotero Inspector",
    });

    const inspGuideBtn = acts.createEl("button", { type: "button", cls: "aa-guide-icon-btn is-compact" });
    inspGuideBtn.setAttribute("aria-label", "Open Zotero Desk & Item Inspector Visual Guide");
    mountGuideQuestionIcon(inspGuideBtn, 13);
    setObsTip(inspGuideBtn, "Open Zotero Desk & Item Inspector Visual Guide");
    inspGuideBtn.addEventListener("click", () => this.plugin.openQuickGuideModal(inspGuideBtn, "overview"));

    const aaOrb = acts.createEl("button", { type: "button", cls: "tzs-aa-mark is-icon-only" });
    bento.mountSvg(aaOrb, bento.renderAporiaAtelierEmblemSVG(effTheme, 16));
    bindTzsAporiaClick(aaOrb, this.app, "Aporia Atelier · Zotero Inspector");

    const body = pane.createDiv({ cls: "tzs-sidebar-body tzs-inspector-host" });
    renderItemInspectorBody(this.plugin, body, selectedItem, this.inspectorState, () => this.render(), this);
  }
}

class LibrarySentinelSidebarView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this._lastResolvedId = "";
  }

  getViewType() {
    return SENTINEL_SIDEBAR_VIEW_TYPE;
  }

  getDisplayText() {
    return "Library Sentinel";
  }

  getIcon() {
    return "shield-check";
  }

  async onOpen() {
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", (leaf) => {
        const av = leaf && leaf.view;
        if (av && av.getViewType && av.getViewType() === SENTINEL_SIDEBAR_VIEW_TYPE) return;
        this.render();
      })
    );
    this.registerEvent(
      this.app.workspace.on("file-open", () => {
        this.render();
      })
    );
    this.render();
  }

  resolveActiveItem(allRows) {
    const rows = Array.isArray(allRows) ? allRows : [];
    const activeFile = this.app.workspace.getActiveFile ? this.app.workspace.getActiveFile() : null;
    if (activeFile && activeFile.extension === "md") {
      const cache = this.app.metadataCache && this.app.metadataCache.getFileCache ? this.app.metadataCache.getFileCache(activeFile) : null;
      const fm = (cache && cache.frontmatter) || {};
      const rawKey = String(fm["zotero-key"] || fm.zotero_key || fm.zoteroKey || "").trim();
      const rawCite = String(fm.citekey || fm["citation-key"] || fm.citation_key || "").replace(/^@/, "").trim().toLowerCase();
      const rawDoi = sentinel.normalizeDoi ? sentinel.normalizeDoi(fm.doi || fm.DOI || "") : "";
      if (rawKey || rawCite || rawDoi) {
        const hit = rows.find((r) => {
          if (!r) return false;
          if (rawKey && (String(r.key || "") === rawKey || String(r.id || "").endsWith(":" + rawKey))) return true;
          if (rawCite && String(r.citekey || "").replace(/^@/, "").trim().toLowerCase() === rawCite) return true;
          if (rawDoi && sentinel.normalizeDoi && sentinel.normalizeDoi(r.doi || "") === rawDoi) return true;
          return false;
        });
        if (hit) return { item: hit, sourceLabel: "Active note: " + activeFile.basename };
      }
      const baseClean = String(activeFile.basename || "").replace(/^@/, "").trim().toLowerCase();
      if (baseClean) {
        const hitByName = rows.find((r) => r && r.citekey && String(r.citekey).replace(/^@/, "").trim().toLowerCase() === baseClean);
        if (hitByName) return { item: hitByName, sourceLabel: "Active note: " + activeFile.basename };
      }
    }
    const insp = typeof this.plugin.getActiveInspectorItem === "function" ? this.plugin.getActiveInspectorItem() : null;
    if (insp) return { item: insp, sourceLabel: "Selected in Zotero Desk" };
    return { item: null, sourceLabel: "" };
  }

  render() {
    const root = this.contentEl;
    if (!root) return;
    root.empty();
    root.addClass("tzs-sent-root");

    const doc = getSafeDoc(root);
    const theme = this.plugin.getEffectiveTheme ? this.plugin.getEffectiveTheme(doc) : "dark";
    const isDemo = Boolean(this._demoMode);
    const demoBundle = isDemo && typeof sentinel.buildSampleHygieneAudit === "function" ? sentinel.buildSampleHygieneAudit() : null;
    const allRows = isDemo && demoBundle
      ? demoBundle.items
      : (typeof this.plugin.getSyncMatrixRows === "function" ? this.plugin.getSyncMatrixRows() : []);
    const resolved = isDemo && demoBundle && demoBundle.items.length
      ? { item: demoBundle.items[0], sourceLabel: "Demo Sample Item (Read-Only)" }
      : this.resolveActiveItem(allRows);
    const { item, sourceLabel } = resolved;
    const byline = item
      ? [item.creators ? String(item.creators).split(/[;,]/)[0].trim() : "", item.year || ""].filter(Boolean).join(" · ") || item.itemType || "Scholarly item"
      : "APA 7, Preprints, Filenames & Tags";

    // 1. Unified Sidebar Header (Emerald Sentinel tone + L0 LIBRARY emerald micro-pill under Bento + canonical Suite Button Bar)
    const headerCard = root.createDiv({ cls: "tzs-sent-head-card" });
    const uhead = renderUnifiedHeader(headerCard, this.app, {
      variant: "sidebar",
      logoClass: "tzs-sent-logo-box",
      titleClass: "tzs-sent-title",
      subtitleClass: "tzs-sent-sub",
      rightClass: "tzs-sent-head-acts",
      dockClass: "tzs-sent-dock",
      tone: "sentinel",
      stageId: "l0-sentinel",
      selfTarget: "library-sentinel",
      bentoSvg: bento.renderSentinelLogoBentoSVG(theme),
      title: "Library Sentinel",
      subtitle: byline,
      onOpenCompanion: (target, sb) => {
        if (target === "zotero-desk") {
          this.plugin.openCommandCenter("sync", undefined, sb);
          return;
        }
        this.plugin.openSuiteCompanion(target, item, sb);
      },
    });
    const headActs = uhead.rightEl;
    const refBtn = headActs.createEl("button", { type: "button", cls: "tzs-sent-icon-btn", text: "↻" });
    setObsTip(refBtn, "Refresh Library Sentinel for the active note or Zotero item");
    refBtn.addEventListener("click", () => this.render());

    appendSuiteDoctorButton(headActs, this.app, {
      compact: true,
      sourcePluginId: "taxonomy-zotero-sync",
      sourcePluginName: "Library Sentinel",
    });

    const sentGuideBtn = headActs.createEl("button", { type: "button", cls: "aa-guide-icon-btn is-compact" });
    sentGuideBtn.setAttribute("aria-label", "Open Library Sentinel — 5-Tab Hygiene, Frontier & Citation Chaser Guide");
    mountGuideQuestionIcon(sentGuideBtn, 13);
    setObsTip(sentGuideBtn, "Open Library Sentinel — 5-Tab Hygiene, Frontier & Citation Chaser Visual Guide");
    sentGuideBtn.addEventListener("click", () => {
      if (typeof openStudioGuideModal === "function") {
        openStudioGuideModal(this.app, "library-sentinel", {
          sourceEl: sentGuideBtn,
          actions: [
            {
              label: "Zotero Desk Guide",
              closeOnClick: true,
              onClick: () => this.plugin.openQuickGuideModal(sentGuideBtn, "overview"),
            },
          ],
        });
        return;
      }
      this.plugin.openQuickGuideModal(sentGuideBtn, "recipes");
    });

    const aaOrb = headActs.createEl("button", { type: "button", cls: "tzs-aa-mark is-icon-only" });
    bento.mountSvg(aaOrb, bento.renderAporiaAtelierEmblemSVG(theme, 16));
    bindTzsAporiaClick(aaOrb, this.app, "Aporia Atelier · Library Sentinel");

    if (isDemo) {
      const demoBanner = root.createDiv({ cls: "tzs-demo-banner" });
      demoBanner.createSpan({ cls: "tzs-demo-banner-txt", text: "🧪 Sample Hygiene Audit (6 synthetic items · read-only)" });
      const exitBtn = demoBanner.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Exit Demo" });
      exitBtn.addEventListener("click", () => {
        this._demoMode = false;
        this.render();
      });
    }

    // 2. Active Item Hygiene Card (1:1 parity with Zotero Library Sentinel right-sidebar card)
    const itemCard = root.createDiv({ cls: "tzs-sent-card" });
    if (!item) {
      itemCard.createDiv({
        cls: "tzs-sent-empty",
        text: allRows.length
          ? "Open a Literature Note or select an item in Zotero Desk to inspect APA 7 title case, preprint status, PDF filenames, and tag collisions."
          : "Sync your Zotero library in Zotero Desk to populate live item and library hygiene diagnostics.",
      });
    } else {
      const extraProperNouns = (this.plugin.settings && this.plugin.settings.sentinelExtraProperNouns) || "";
      const lint = sentinel.lintApa7Title(item, { extraProperNouns });
      const pp = sentinel.detectPreprintSource(item);
      const hasPdf = Boolean(item.hasPdf || (Array.isArray(item.attachments) && item.attachments.some((a) => a && /pdf/i.test(String(a.contentType || a.filename || "")))));
      const normDoi = sentinel.normalizeDoi ? sentinel.normalizeDoi(item.doi || "") : String(item.doi || "").trim();
      const hasDoi = Boolean(normDoi);
      const rawCite = String(item.citekey || "").replace(/^@/, "").trim();
      const hasCite = Boolean(rawCite);
      const itemPdfAtts = core.extractPdfAttachmentsForHygiene([item]);
      const renamePattern = String((this.plugin.settings && this.plugin.settings.attachmentRenamePattern) || "{{authorYear}} - {{title}}");
      const fnIssues = typeof sentinel.lintAttachmentFilenames === "function"
        ? sentinel.lintAttachmentFilenames(itemPdfAtts, { pattern: renamePattern, onlyOpaque: true })
        : [];
      const unified = this.plugin.getUnifiedHygieneAudit(allRows, { skipCache: isDemo });
      const tagCols = unified.tagCollisions || [];
      const itemTagSet = new Set((Array.isArray(item.tags) ? item.tags : []).map((t) => String(typeof t === "string" ? t : (t && t.tag) || "").toLowerCase()).filter(Boolean));
      const itemTagCollisions = tagCols.filter((c) => {
        if (!c) return false;
        const colKey = String(c.lowerKey || c.canonicalTag || c.canonical || "").toLowerCase();
        if (colKey && itemTagSet.has(colKey)) return true;
        if (Array.isArray(c.itemKeys) && item.key && c.itemKeys.includes(item.key)) return true;
        return false;
      });

      // 6-Lamp Hardware Annunciator Telemetry States
      const apaNeedsFix = Boolean(lint && (lint.titleChanged || lint.needsFix));
      const isPrep = Boolean(pp && pp.isPreprint);
      const hasFnIssue = hasPdf && fnIssues.length > 0;
      const lamps = [
        {
          id: "apa",
          kicker: "APA 7",
          state: apaNeedsFix ? "warn" : "ok",
          value: apaNeedsFix ? "FIX CASE" : "CLEAN",
          tip: apaNeedsFix && lint.proposedTitle
            ? "APA 7 sentence-case fix suggested:\n" + lint.proposedTitle + "\n(Click to copy proposed title)"
            : "Title passes APA 7 sentence-case & proper-noun check (Click to open APA 7 tab)",
          onClick: async (btnEl) => {
            if (apaNeedsFix && lint.proposedTitle) {
              await copyTextSafe(lint.proposedTitle, getSafeDoc(btnEl));
              this.plugin.showNotice("Copied proposed APA 7 title.", 2200, btnEl);
            } else {
              this.plugin.openCommandCenter("hygiene", "apa", btnEl);
            }
          },
        },
        {
          id: "venue",
          kicker: "VENUE",
          state: isPrep ? "warn" : "ok",
          value: isPrep ? String(pp.server || "PREPRINT").toUpperCase().slice(0, 9) : "JOURNAL",
          tip: isPrep
            ? "Preprint detected (" + (pp.server || "Preprint") + ") — click to check Crossref journal upgrades"
            : "Published / standard scholarly venue — click to open Preprints tab",
          onClick: (btnEl) => this.plugin.openCommandCenter("hygiene", "preprints", btnEl),
        },
        {
          id: "pdf",
          kicker: "FULL TEXT",
          state: hasPdf ? "ok" : "miss",
          value: hasPdf ? "PDF READY" : "NO PDF",
          tip: hasPdf
            ? "Full-text PDF attached — click to open PDF in Zotero Desk"
            : "No PDF attachment detected — click to open Missing PDFs tab",
          onClick: (btnEl) => {
            if (hasPdf && item.primaryPdf && typeof this.plugin.openPdfInReaderTab === "function") {
              this.plugin.openPdfInReaderTab({
                libraryScope: item.libraryScope || "users/0",
                attachmentKey: item.primaryPdf.key,
                parentKey: item.key,
                filename: item.primaryPdf.filename,
                title: item.title,
              }, "tab");
              return;
            }
            this.plugin.openCommandCenter(hasPdf ? "sync" : "hygiene", hasPdf ? undefined : "missing-pdf", btnEl);
          },
        },
        {
          id: "doi",
          kicker: "DOI",
          state: hasDoi ? "ok" : "miss",
          value: hasDoi ? "VERIFIED" : "NO DOI",
          tip: hasDoi ? "DOI: " + normDoi + " (Click to copy DOI)" : "No DOI recorded on this item — click to inspect in Hygiene Workspace",
          onClick: async (btnEl) => {
            if (hasDoi) {
              await copyTextSafe(normDoi, getSafeDoc(btnEl));
              this.plugin.showNotice("Copied DOI: " + normDoi, 2200, btnEl);
            } else {
              this.plugin.openCommandCenter("hygiene", undefined, btnEl);
            }
          },
        },
        {
          id: "citekey",
          kicker: "CITEKEY",
          state: hasCite ? "ok" : "miss",
          value: hasCite ? ("@" + (rawCite.length > 8 ? rawCite.slice(0, 7) + "…" : rawCite)) : "NO KEY",
          tip: hasCite ? "Better BibTeX Citekey: @" + rawCite + " (Click to copy [@" + rawCite + "])" : "No Better BibTeX citekey assigned — click to open Zotero Desk",
          onClick: async (btnEl) => {
            if (hasCite) {
              await copyTextSafe("[@" + rawCite + "]", getSafeDoc(btnEl));
              this.plugin.showNotice("Copied [@" + rawCite + "]", 2200, btnEl);
            } else {
              this.plugin.openCommandCenter("sync", undefined, btnEl);
            }
          },
        },
        {
          id: "filename",
          kicker: "PDF FILE",
          state: !hasPdf ? "miss" : hasFnIssue ? "warn" : "ok",
          value: !hasPdf ? "N/A" : hasFnIssue ? "OPAQUE" : "CLEAN",
          tip: !hasPdf
            ? "No PDF attachment to lint"
            : hasFnIssue
            ? "Opaque PDF filename detected — Suggested: " + fnIssues[0].proposedFilename + " (Click to open PDF Filenames tab)"
            : "PDF attachment filename follows clean Author_Year_Title convention",
          onClick: (btnEl) => this.plugin.openCommandCenter("hygiene", "pdf-filenames", btnEl),
        },
      ];

      const cleanCount = lamps.filter((l) => l.state === "ok").length;
      const warnCount = lamps.filter((l) => l.state === "warn").length + (itemTagCollisions.length > 0 ? 1 : 0);

      // Top Readiness Bar
      const annunTop = itemCard.createDiv({ cls: "tzs-sent-annun-top" });
      annunTop.createSpan({ cls: "tzs-sent-source", text: sourceLabel || "ITEM TELEMETRY" });
      const meterWrap = annunTop.createDiv({ cls: "tzs-sent-meter-wrap" });
      const segMeter = meterWrap.createDiv({ cls: "tzs-sent-seg-meter", attr: { "aria-hidden": "true" } });
      for (let li = 0; li < lamps.length; li++) {
        segMeter.createSpan({ cls: "tzs-sent-seg is-" + lamps[li].state });
      }
      meterWrap.createSpan({
        cls: "tzs-sent-meter-lbl " + (cleanCount === 6 && warnCount === 0 ? "is-ok" : warnCount > 0 ? "is-warn" : "is-muted"),
        text: cleanCount + "/6 CLEAN",
      });

      const fullTitleTxt = item.title || item.displayLabel || item.key || "Untitled Item";
      const titleRow = itemCard.createDiv({ cls: "tzs-sent-item-title is-single-line", text: fullTitleTxt });
      setObsTip(titleRow, fullTitleTxt);

      // Sunken 3x2 Machined Glass 6-Lamp Annunciator Bezel
      const bezel = itemCard.createDiv({ cls: "tzs-sent-bezel" });
      const lampGrid = bezel.createDiv({ cls: "tzs-sent-lamp-grid" });
      for (let li = 0; li < lamps.length; li++) {
        const lp = lamps[li];
        const cell = lampGrid.createEl("button", {
          type: "button",
          cls: "tzs-sent-lamp is-" + lp.state,
        });
        const top = cell.createDiv({ cls: "tzs-sent-lamp-top" });
        top.createSpan({ cls: "tzs-sent-led is-" + lp.state });
        top.createSpan({ cls: "tzs-sent-lamp-kicker", text: lp.kicker });
        cell.createDiv({ cls: "tzs-sent-lamp-val", text: lp.value });
        setObsTip(cell, lp.tip);
        cell.addEventListener("click", () => lp.onClick(cell));
      }

      if (itemTagCollisions.length > 0) {
        const colSample = itemTagCollisions
          .slice(0, 2)
          .map((c) => (c.variants || []).map((v) => v.tag).join(" vs "))
          .join(" · ");
        const faultBtn = bezel.createEl("button", {
          type: "button",
          cls: "tzs-sent-fault-strip",
        });
        faultBtn.createSpan({ cls: "tzs-sent-led is-warn" });
        faultBtn.createSpan({
          cls: "tzs-sent-fault-txt",
          text: itemTagCollisions.length + " TAG COLLISION" + (itemTagCollisions.length === 1 ? "" : "S") + " · " + colSample,
        });
        setObsTip(faultBtn, "Case-variant tags detected on this item — click to merge in Hygiene Workspace");
        faultBtn.addEventListener("click", () => this.plugin.openCommandCenter("hygiene", "tag-collisions", faultBtn));
      }

      // Recessed 1-Line Suggestion Micro-Console (only when actionable repairs exist)
      if ((apaNeedsFix && lint.proposedTitle) || hasFnIssue) {
        const consoleBox = itemCard.createDiv({ cls: "tzs-sent-console" });
        if (apaNeedsFix && lint.proposedTitle) {
          const r = consoleBox.createDiv({ cls: "tzs-sent-console-row" });
          r.createSpan({ cls: "tzs-sent-console-tag", text: "APA 7" });
          const val = r.createSpan({ cls: "tzs-sent-console-val", text: lint.proposedTitle });
          setObsTip(val, "Proposed APA 7 title:\n" + lint.proposedTitle);
          const cp = r.createEl("button", { type: "button", cls: "tzs-sent-console-btn", text: "Copy" });
          setObsTip(cp, "Copy proposed APA 7 sentence-case title");
          cp.addEventListener("click", async () => {
            await copyTextSafe(lint.proposedTitle, getSafeDoc(cp));
            this.plugin.showNotice("Copied proposed APA 7 title.", 2200, cp);
          });
        }
        if (hasFnIssue && fnIssues[0] && fnIssues[0].proposedFilename) {
          const propFn = fnIssues[0].proposedFilename;
          const r = consoleBox.createDiv({ cls: "tzs-sent-console-row" });
          r.createSpan({ cls: "tzs-sent-console-tag", text: "PDF" });
          const val = r.createSpan({ cls: "tzs-sent-console-val", text: propFn });
          setObsTip(val, "Suggested clean PDF filename:\n" + propFn);
          const cp = r.createEl("button", { type: "button", cls: "tzs-sent-console-btn", text: "Copy" });
          setObsTip(cp, "Copy suggested clean PDF filename");
          cp.addEventListener("click", async () => {
            await copyTextSafe(propFn, getSafeDoc(cp));
            this.plugin.showNotice("Copied suggested PDF filename.", 2200, cp);
          });
        }
      }

      const actRow = itemCard.createDiv({ cls: "tzs-sent-actions" });
      const wsBtn = actRow.createEl("button", {
        type: "button",
        cls: "tzs-sent-btn is-accent",
        text: "↗ Hygiene Workspace",
      });
      wsBtn.addEventListener("click", () =>
        this.plugin.openCommandCenter("hygiene", apaNeedsFix ? "apa" : hasFnIssue ? "pdf-filenames" : undefined, wsBtn)
      );
      const deskBtn = actRow.createEl("button", { type: "button", cls: "tzs-sent-btn", text: "📚 Zotero Desk" });
      deskBtn.addEventListener("click", () => this.plugin.openCommandCenter("sync", undefined, deskBtn));
    }

    // 3. Library-Wide Hygiene Pulse (1-click jump into any of the 9 Hygiene Workspace tabs)
    const unifiedPulse = this.plugin.getUnifiedHygieneAudit(allRows, { skipCache: isDemo });
    const pulseCard = root.createDiv({ cls: "tzs-sent-card" });
    const pHead = pulseCard.createDiv({ cls: "tzs-sent-pulse-head" });
    pHead.createSpan({ cls: "tzs-sent-kicker", text: "LIBRARY HYGIENE PULSE" });
    pHead.createSpan({
      cls: "tzs-sent-count",
      text: allRows.length > 0 ? ("Hygiene " + unifiedPulse.hygieneScore + "/100 · " + allRows.length + " items") : "0 items",
    });

    if (allRows.length > 0) {
      const c = unifiedPulse.counts;
      const chips = pulseCard.createDiv({ cls: "tzs-sent-pulse-grid" });
      const items = [
        { id: "apa", label: "APA 7 Fixes", n: c.apaCount },
        { id: "preprints", label: "Preprints", n: c.preprintCount },
        { id: "duplicates", label: "Duplicates", n: c.duplicateCount },
        { id: "tag-collisions", label: "Tag Collisions", n: c.tagCollisionCount },
        { id: "pdf-filenames", label: "PDF Filenames", n: c.filenameIssueCount },
        { id: "missing-pdf", label: "Missing PDFs", n: c.missingPdfCount },
      ];
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const b = chips.createEl("button", {
          type: "button",
          cls: "tzs-sent-pulse-btn" + (it.n > 0 ? " has-hits" : ""),
        });
        b.createSpan({ cls: "tzs-sent-pulse-val", text: String(it.n) });
        b.createSpan({ cls: "tzs-sent-pulse-lbl", text: it.label });
        setObsTip(b, "Open Hygiene Workspace -> " + it.label);
        b.addEventListener("click", () => this.plugin.openCommandCenter("hygiene", it.id, b));
      }
    }

    const footRow = pulseCard.createDiv({ cls: "tzs-sent-actions tzs-sent-foot-acts" });
    const fullBtn = footRow.createEl("button", { type: "button", cls: "tzs-sent-btn is-accent", text: "↗ Open 9-Tab Hygiene" });
    fullBtn.addEventListener("click", () => this.plugin.openCommandCenter("hygiene"));
    const chaseBtn = footRow.createEl("button", { type: "button", cls: "tzs-sent-btn", text: "🔎 Citation Chaser" });
    chaseBtn.addEventListener("click", () => this.plugin.openCommandCenter("hygiene", "chaser"));
    const demoAuditBtn = footRow.createEl("button", {
      type: "button",
      cls: "tzs-sent-btn" + (isDemo ? " is-active-toggle" : ""),
      text: isDemo ? "Exit Sample Audit" : "🧪 Sample Audit",
    });
    setObsTip(demoAuditBtn, isDemo ? "Return to your live Zotero library diagnostics" : "Run a 100% in-memory sample hygiene audit over 6 synthetic defective items (zero library writes)");
    demoAuditBtn.addEventListener("click", () => {
      this._demoMode = !this._demoMode;
      this.render();
    });
  }
}

class ZoteroNoteEditorView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.noteState = { noteId: "", key: "", libraryScope: "users/0", title: "Zotero Note" };
  }

  getViewType() {
    return NOTE_VIEW_TYPE;
  }

  getDisplayText() {
    return this.noteState.title || "Zotero Note";
  }

  getIcon() {
    return "sticky-note";
  }

  getState() {
    return Object.assign({}, this.noteState);
  }

  async setState(state, result) {
    this.noteState = Object.assign({
      noteId: "",
      key: "",
      libraryScope: "users/0",
      title: "Zotero Note",
    }, state || {});
    if (this.leaf && typeof this.leaf.updateHeader === "function") {
      try { this.leaf.updateHeader(); } catch (_err) {}
    }
    this.render();
    await super.setState(this.getState(), result);
  }

  async onOpen() {
    this.render();
  }

  async onClose() {
    destroyInspectorNoteEditor(this, this.plugin);
  }

  render() {
    const container = this.containerEl.children[1];
    if (!container) return;
    const allNotes = this.plugin.getAllZoteroNotes();
    const match = allNotes.find((n) => n.id === this.noteState.noteId)
      || (this.noteState.key ? allNotes.find((n) => n.key === String(this.noteState.key).toUpperCase()) : null);
    if (
      match &&
      this._activeNoteEditor &&
      this._activeNoteId === match.id &&
      this._noteEditorEl &&
      this._noteEditorEl.isConnected
    ) {
      return;
    }

    destroyInspectorNoteEditor(this, this.plugin);
    container.empty();
    const doc = getSafeDoc(container);
    const effTheme = this.plugin.getEffectiveTheme(doc);
    const themeMode = this.plugin.settings.themeMode || "auto";
    const host = container.createDiv({
      cls: "tzs-note-tab-host" + (this.plugin.settings.typeBadgeStyle !== "tinted" ? " is-muted-type-badges" : ""),
    });
    if (themeMode === "oled-dark") host.dataset.tzsTheme = "oled";
    else if (themeMode === "light" || (themeMode === "auto" && effTheme === "light")) host.dataset.tzsTheme = "light";
    if (!match) {
      host.createDiv({ cls: "tzs-empty", text: "Zotero note not found in current library snapshot." });
      return;
    }
    this.noteState.title = match.title || this.noteState.title;
    if (this.leaf && typeof this.leaf.updateHeader === "function") {
      try { this.leaf.updateHeader(); } catch (_err) {}
    }
    renderEditableZoteroNote(this.plugin, host, match, {
      hostView: this,
      selectedItem: null,
      readingFromLegacyChild: false,
      state: null,
      onRefresh: () => this.render(),
      isStandaloneTab: true,
    });
  }
}

// ── Obsidian 1.13+ Setting Tab with Bento Logo & SecretStorage ───────────

class TaxonomyZoteroSyncSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  getSettingDefinitions() {
    return [
      { id: "useLocalApi", name: "Use Zotero Local HTTP API", desc: "Connect directly to Zotero 7/8/10 at http://localhost:23119/api.", type: "toggle" },
      { id: "localApiPort", name: "Local API port", desc: "Default port 23119 for local Zotero Desktop connections.", type: "text" },
      { id: "literatureNotesFolder", name: "Literature notes folder", desc: "Target vault folder for synced Zotero literature notes.", type: "text" },
      { id: "highlightOutputMode", name: "Highlight import & clipboard format", desc: "Taxonomy Note-Taker native, exact Zotero HTML, or plain ==Markdown== highlights.", type: "dropdown" },
      { id: "templateStudio", name: "Active import template", desc: "Visual Import Template Studio and default layout template with live real-paper preview.", type: "dropdown" },
      { id: "pdfReaderDarkMode", name: "PDF Reader theme", desc: "Adapt embedded PDF pages for OLED/dark reading sessions (Auto, Snow, Sepia, Dark, Black).", type: "dropdown" },
      { id: "compactMode", name: "Compact Mode", desc: "Space-saving toolbar and table density for smaller screens.", type: "toggle" },
      { id: "provenanceDrawerPosition", name: "Embedded Citation Provenance drawer", desc: "Mount Citation Provenance Auditor inline at top, bottom, or off inside Zotero Desk.", type: "dropdown" },
      { id: "syncHeartbeat", name: "Background auto-sync & live Tray/API heartbeat", desc: "Optional periodic delta check against Zotero Local HTTP API.", type: "toggle" },
    ];
  }

  renderTab() {
    this.display();
  }

  getElementForDefinition(def) {
    if (!def || !this.containerEl) return null;
    if (def.id) {
      const safeId = String(def.id).replace(/"/g, '\\"');
      const byId = this.containerEl.querySelector('[data-setting-id="' + safeId + '"]');
      if (byId) return byId;
    }
    const want = String(def.name || "").trim().toLowerCase();
    if (!want) return null;
    const items = Array.from(this.containerEl.querySelectorAll(".setting-item"));
    let partial = null;
    for (const item of items) {
      const nameEl = item.querySelector(".setting-item-name");
      const txt = String((nameEl && nameEl.textContent) || "").trim().toLowerCase();
      if (!txt) continue;
      if (txt === want) return item;
      if (!partial && (txt.includes(want) || want.includes(txt))) partial = item;
    }
    return partial;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();
    const s = this.plugin.settings;
    const save = () => this.plugin.saveSettings();
    const tagSetting = (setting, id) => {
      if (setting && setting.settingEl && id) setting.settingEl.dataset.settingId = id;
      return setting;
    };

    const setTheme = this.plugin.getEffectiveTheme(containerEl.ownerDocument);
    const uhead = renderUnifiedHeader(containerEl, this.app, {
      variant: "modal",
      extraClass: "tzs-brand-row tzs-settings-brand",
      tone: "desk",
      stageId: "l0",
      bentoSvg: bento.renderSyncLogoBentoSVG(setTheme),
      title: "Zotero Desk",
      subtitle: "Direct Zotero 7–10 Local HTTP API · Zero ZotLit/ZotFlow dependencies",
    });
    const setCluster = uhead.rightEl;
    if (typeof appendBetaBadge === "function") {
      appendBetaBadge(setCluster, this.app, {
        sourcePluginId: "taxonomy-zotero-sync",
        sourcePluginName: "Zotero Desk Settings",
      });
    }
    appendSuiteDoctorButton(setCluster, this.app, {
      compact: true,
      sourcePluginId: "taxonomy-zotero-sync",
      sourcePluginName: "Zotero Desk Settings",
    });
    const setGuideBtn = setCluster.createEl("button", { type: "button", cls: "aa-guide-icon-btn is-compact" });
    setGuideBtn.setAttribute("aria-label", "Open 60-Second Zotero Desk Interactive Guide");
    mountGuideQuestionIcon(setGuideBtn, 13);
    setObsTip(setGuideBtn, "Open 60-Second Zotero Desk Interactive Guide");
    setGuideBtn.addEventListener("click", () => this.plugin.openQuickGuideModal(setGuideBtn));
    const aaSetOrb = setCluster.createEl("button", { type: "button", cls: "tzs-aa-mark is-icon-only" });
    setObsTip(aaSetOrb, "Aporia Atelier · Scholarly Research Suite — Zotero Desk");
    bento.mountSvg(aaSetOrb, bento.renderAporiaAtelierEmblemSVG(setTheme, 16));
    bindTzsAporiaClick(aaSetOrb, this.plugin.app, "Aporia Atelier · Zotero Desk");

    new Setting(containerEl).setName("Primary transport (Local HTTP API)").setHeading();
    tagSetting(
      new Setting(containerEl)
        .setName("Use Zotero Local HTTP API")
        .setDesc("Connect directly to Zotero Desktop on this computer (http://localhost:23119/api) with zero cloud account or API key required. Enable in Zotero → Settings → Advanced → 'Allow other applications on this computer to communicate with Zotero'.")
        .addToggle((t) => t.setValue(s.useLocalApi).onChange(async (v) => { s.useLocalApi = v; await save(); })),
      "useLocalApi"
    );
    tagSetting(
      new Setting(containerEl)
        .setName("Local API port")
        .setDesc("Default is 23119. Strictly uses localhost (never raw IP literals).")
        .addText((t) => t.setPlaceholder("23119").setValue(String(s.localPort)).onChange(async (v) => {
          s.localPort = core.sanitizeLocalPort(v);
          await save();
        })),
      "localApiPort"
    );
    new Setting(containerEl)
      .setName("Include Group Libraries")
      .setDesc("Automatically index Zotero group libraries alongside My Library (users/0).")
      .addToggle((t) => t.setValue(s.syncGroups).onChange(async (v) => { s.syncGroups = v; await save(); }));
    new Setting(containerEl)
      .setName("Auto-sync on startup")
      .setDesc("On by default. Runs incremental since=<lastVersion> delta sync and flushes pending edits when Obsidian finishes loading.")
      .addToggle((t) => t.setValue(s.autoSyncOnLoad !== false).onChange(async (v) => { s.autoSyncOnLoad = v; await save(); }));
    tagSetting(
      new Setting(containerEl)
        .setName("Background auto-sync & live Tray/API heartbeat")
        .setDesc("On by default. Periodically probes Zotero Desktop, runs quiet incremental syncs, flushes pending edits, and keeps the Tray and Zotero Desk API/Sync lights live.")
        .addToggle((t) => t.setValue(s.enableBackgroundAutoSync !== false).onChange(async (v) => {
          s.enableBackgroundAutoSync = v;
          await save();
          this.plugin.restartBackgroundAutoSyncLoop();
        })),
      "syncHeartbeat"
    );
    new Setting(containerEl)
      .setName("Background auto-sync interval (seconds)")
      .setDesc("How often to check Zotero Desktop and run incremental sync + pending flush (15–300 seconds, default 45).")
      .addText((t) => t.setPlaceholder("45").setValue(String(s.autoSyncIntervalSec || 45)).onChange(async (v) => {
        const n = Math.max(15, Math.min(300, parseInt(v, 10) || 45));
        s.autoSyncIntervalSec = n;
        await save();
        this.plugin.restartBackgroundAutoSyncLoop();
      }));

    new Setting(containerEl).setName("Optional mobile / remote fallback (Web API v3)").setHeading();
    new Setting(containerEl)
      .setName("Enable Web API v3 fallback")
      .setDesc("Disabled by default. Uses https://api.zotero.org when Zotero Desktop is unreachable.")
      .addToggle((t) => t.setValue(s.useWebApiFallback).onChange(async (v) => { s.useWebApiFallback = v; await save(); }));
    new Setting(containerEl)
      .setName("Zotero numeric User ID")
      .setDesc("Required only when Web API v3 fallback is enabled.")
      .addText((t) => t.setPlaceholder("1234567").setValue(s.webUserId).onChange(async (v) => { s.webUserId = v.trim(); await save(); }));
    new Setting(containerEl)
      .setName("Zotero API key (SecretStorage)")
      .setDesc(this.plugin.hasSecretStorage()
        ? "Stored securely inside Obsidian SecretStorage (" + SECRET_API_KEY_ID + "), never written into vault files."
        : "Obsidian SecretStorage is unavailable in this app version; update Obsidian to store keys securely.")
      .addText((t) => {
        t.inputEl.type = "password";
        t.setPlaceholder(this.plugin.getApiKey() ? "•••••••• (stored in SecretStorage)" : "Enter Zotero Web API key");
        t.onChange(async (v) => {
          if (v.trim()) await this.plugin.setApiKey(v.trim());
        });
      });

    new Setting(containerEl).setName("Literature notes & taxonomy").setHeading();
    tagSetting(
      new Setting(containerEl)
        .setName("Literature notes folder")
        .setDesc("Target vault folder for synced Literature Notes (future syncs keep your notes and quote links intact).")
        .addText((t) => t.setPlaceholder("_Literature_Notes").setValue(s.literatureFolder).onChange(async (v) => {
          s.literatureFolder = normalizePath(v.trim() || "_Literature_Notes");
          await save();
        })),
      "literatureNotesFolder"
    );
    new Setting(containerEl)
      .setName("Mirror Zotero collection tree")
      .setDesc("Place newly created Literature Notes in subfolders matching Zotero collections.")
      .addToggle((t) => t.setValue(s.mirrorCollectionTree).onChange(async (v) => { s.mirrorCollectionTree = v; await save(); }));
    new Setting(containerEl)
      .setName("Show semantic 9-slot names")
      .setDesc("Render slot label next to true-color circular dot (●) on synced annotations.")
      .addToggle((t) => t.setValue(s.showSemanticLabels).onChange(async (v) => { s.showSemanticLabels = v; await save(); }));
    tagSetting(
      new Setting(containerEl)
        .setName("Highlight import & clipboard format")
        .setDesc("Format used when importing Zotero child notes, exporting .md copies, or clicking Copy with Highlights.")
        .addDropdown((d) => d
          .addOption("notetaker", "Taxonomy Note-Taker Native (<mark class=\"hl-...\">)")
          .addOption("zotero-html", "Exact Zotero HTML Colors (<span style=\"background-color:...\">)")
          .addOption("markdown", "Plain Obsidian Markdown (==highlight==, zero HTML)")
          .setValue(this.plugin.getActiveHighlightMode())
          .onChange(async (v) => {
            s.highlightImportMode = v;
            const cfg = this.plugin.getImportTemplatesConfig();
            cfg.globalHighlightMode = v;
            s.importTemplatesConfig = cfg;
            await save();
          })),
      "highlightOutputMode"
    );
    const tplCfg = this.plugin.getImportTemplatesConfig();
    tagSetting(
      new Setting(containerEl)
        .setName("Active import template")
        .setDesc("Default layout template for imported Literature Notes (templates with item-type auto-matching override this automatically).")
        .addDropdown((d) => {
          const allTpls = templateCore.getAllTemplates(tplCfg);
          for (let i = 0; i < allTpls.length; i++) {
            d.addOption(allTpls[i].id, (allTpls[i].isBuiltin ? "[Preset] " : "[Custom] ") + allTpls[i].name);
          }
          d.setValue(tplCfg.activeTemplateId);
          d.onChange(async (v) => {
            const next = this.plugin.getImportTemplatesConfig();
            next.activeTemplateId = v;
            s.importTemplatesConfig = next;
            await save();
          });
        })
        .addButton((b) => b.setButtonText("Open Template Studio…").onClick(() => {
          this.plugin.openTemplateStudioModal(containerEl);
        })),
      "templateStudio"
    );

    new Setting(containerEl).setName("PDF loupe, write-back & UI").setHeading();
    new Setting(containerEl)
      .setName("Zotero storage directory (desktop)")
      .setDesc("Optional path to Zotero/storage for direct PDF reads before falling back to Local API /file.")
      .addText((t) => t.setPlaceholder("Auto-discover via profiles.ini / prefs.js").setValue(s.zoteroStoragePath).onChange(async (v) => {
        s.zoteroStoragePath = v.trim();
        await save();
      }))
      .addButton((b) => b.setButtonText("Auto-discover").onClick(async () => {
        this.plugin._discoveredStoragePath = undefined;
        const found = discoverZoteroStoragePath();
        if (found) {
          s.zoteroStoragePath = found;
          this.plugin._discoveredStoragePath = found;
          await save();
          new Notice("Found Zotero storage directory.");
          this.display();
        } else {
          new Notice("Could not locate Zotero storage directory automatically (desktop only).");
        }
      }));
    new Setting(containerEl)
      .setName("Live PDF hover-crop loupe")
      .setDesc("Float a miniature PDF.js crop when hovering zotero://open-pdf links inside notes.")
      .addToggle((t) => t.setValue(s.enableHoverLoupe).onChange(async (v) => { s.enableHoverLoupe = v; await save(); }));
    new Setting(containerEl)
      .setName("Show write-back bar on Literature Notes")
      .setDesc("Show compact Sync / Open / +Tag / +Collection / +Related action bar.")
      .addToggle((t) => t.setValue(s.enableWriteBackBar).onChange(async (v) => {
        s.enableWriteBackBar = v;
        await save();
        if (!v) this.plugin.removeAllWriteBackBars();
        else this.plugin.refreshWriteBackBar();
      }));
    new Setting(containerEl)
      .setName("Enable Zotero 2-way write-back")
      .setDesc("On by default. Pushes PDF annotations, note edits, tags, collections, relations, Literature Notes, and suite assets to Zotero via the local Aporia Write Bridge (zero API key needed when Zotero Taxonomy Triage is installed) or Zotero Web API v3 fallback.")
      .addToggle((t) => t.setValue(s.enableWriteBackRequests !== false).onChange(async (v) => {
        s.enableWriteBackRequests = v;
        await save();
        this.plugin.updateStatusBar();
      }));
    new Setting(containerEl)
      .setName("Sync Literature Notes back to Zotero")
      .setDesc("On by default. When a Literature Note is created or updated in Zotero Desk (citekey-named or individual item note), sync a clickable Obsidian link and/or mirrored child note back to the parent Zotero item. Turn off if you prefer to keep citekey Literature Notes strictly inside Obsidian.")
      .addToggle((t) => t.setValue(s.syncLiteratureNotesBackToZotero !== false).onChange(async (v) => {
        s.syncLiteratureNotesBackToZotero = v;
        await save();
      }));
    new Setting(containerEl)
      .setName("Literature Note sync-back mode")
      .setDesc("Choose whether Literature Notes attach both a clickable obsidian:// link + searchable Zotero child note (default), a clickable link only, or stay Obsidian-only (Off).")
      .addDropdown((d) => d
        .addOption("link-and-note", "Obsidian Link + Searchable Zotero Child Note (Default)")
        .addOption("link-only", "Clickable Obsidian Link Attachment Only (No Child Note)")
        .addOption("off", "Off — Keep Literature Notes in Obsidian Only")
        .setValue(s.syncLiteratureNoteMode || "link-and-note")
        .onChange(async (v) => {
          s.syncLiteratureNoteMode = v;
          if (v === "off") s.syncLiteratureNotesBackToZotero = false;
          else s.syncLiteratureNotesBackToZotero = true;
          await save();
        }));
    new Setting(containerEl)
      .setName("Sync Suite Assets back to Zotero (Visual Books, AI Summaries & Constellation)")
      .setDesc("On by default. Automatically links newly created Visual Books (.excalidraw.md/.svg/.pdf), AI Summaries, and Constellation notes back to their parent Zotero item without duplicates.")
      .addToggle((t) => t.setValue(s.syncSuiteAssetsBackToZotero !== false).onChange(async (v) => {
        s.syncSuiteAssetsBackToZotero = v;
        await save();
      }));
    new Setting(containerEl)
      .setName("Default PDF open action")
      .setDesc("Open PDFs inside Obsidian's native Zotero PDF Reader tab, a quick Lightbox popup, or externally in Zotero Reader.")
      .addDropdown((d) => d
        .addOption("tab", "In-Tab PDF Reader (Obsidian)")
        .addOption("lightbox", "Quick Lightbox Popup")
        .addOption("zotero", "Zotero Reader (external)")
        .setValue(s.defaultPdfOpenMode || "tab")
        .onChange(async (v) => { s.defaultPdfOpenMode = v; s.pdfReaderDefaultMigrated = true; await save(); }));
    new Setting(containerEl)
      .setName("Auto-sync reader highlights to Literature Notes")
      .setDesc("When you highlight inside the in-tab PDF Reader, update the paper's existing Literature Note automatically.")
      .addToggle((t) => t.setValue(s.autoSyncReaderHighlights !== false).onChange(async (v) => { s.autoSyncReaderHighlights = v; await save(); }));
    new Setting(containerEl)
      .setName("Auto-sync note edits to Zotero & exported Markdown")
      .setDesc("Automatically update an already-exported Vault .md copy and push Zotero note edits to Zotero (2s debounce) via the local zero-API-key Zotero Write Bridge (/aporia-atelier/sync-write) or optional Web API v3 fallback.")
      .addToggle((t) => t.setValue(s.autoSyncNoteEdits !== false).onChange(async (v) => { s.autoSyncNoteEdits = v; await save(); }));
    tagSetting(
      new Setting(containerEl)
        .setName("PDF Reader theme")
        .setDesc("Follow Obsidian's active dark/light theme by default, or lock Light/Original, Snow, Sepia, Dark, or Black.")
        .addDropdown((d) => d
          .addOption("auto", "Auto (Follow Obsidian)")
          .addOption("original", "Original (Light Paper)")
          .addOption("snow", "Snow")
          .addOption("sepia", "Sepia")
          .addOption("dark", "Dark")
          .addOption("black", "Black")
          .setValue(s.pdfReaderTheme || "auto")
          .onChange(async (v) => {
            s.pdfReaderTheme = v;
            s.darkPdfMode = (v === "dark" || v === "black" || v === "auto");
            await save();
            this.plugin.syncAllPdfReaderThemes();
          })),
      "pdfReaderDarkMode"
    );
    new Setting(containerEl)
      .setName("Library layout mode")
      .setDesc("Switch between Zotero Desktop multi-column table view and Zotero Mobile / ZotLit stacked cards view.")
      .addDropdown((d) => d
        .addOption("table", "Table (Zotero Desktop multi-column)")
        .addOption("cards", "Cards (Zotero Mobile / ZotLit 2-line list)")
        .setValue(s.libraryLayoutMode === "cards" ? "cards" : "table")
        .onChange(async (v) => {
          s.libraryLayoutMode = v === "cards" ? "cards" : "table";
          await save();
          this.plugin.refreshWorkspaceViews();
        }));
    new Setting(containerEl)
      .setName("Type badge style")
      .setDesc("Choose calm neutral gray boxes with colored text labels, or tinted colored pills.")
      .addDropdown((d) => d
        .addOption("muted", "Neutral Gray (Colored Text)")
        .addOption("tinted", "Tinted Colored Pills")
        .setValue(s.typeBadgeStyle === "tinted" ? "tinted" : "muted")
        .onChange(async (v) => {
          s.typeBadgeStyle = v === "tinted" ? "tinted" : "muted";
          await save();
          this.plugin.refreshWorkspaceViews();
        }));
    new Setting(containerEl)
      .setName("Table row density")
      .setDesc("Choose comfortable two-line spacing or dense single-line spacing.")
      .addDropdown((d) => d
        .addOption("comfortable", "Comfortable (two-line rows)")
        .addOption("dense", "Dense (single-line list)")
        .setValue(s.tableDensity === "dense" ? "dense" : "comfortable")
        .onChange(async (v) => {
          s.tableDensity = v === "dense" ? "dense" : "comfortable";
          await save();
          this.plugin.refreshWorkspaceViews();
        }));
    tagSetting(
      new Setting(containerEl)
        .setName("Compact Mode")
        .setDesc("Space-saving toolbar and table density for smaller screens.")
        .addToggle((t) => t.setValue(Boolean(s.compactMode)).onChange(async (v) => {
          s.compactMode = v;
          await save();
          this.plugin.refreshWorkspaceViews();
        })),
      "compactMode"
    );
    new Setting(containerEl)
      .setName("Collections folder icon style")
      .setDesc("Render Zotero Blue Lucide vector folders or Classic Gold folders in the tree and picker.")
      .addDropdown((d) => d
        .addOption("zotero-blue", "Zotero Blue")
        .addOption("classic-gold", "Classic Gold")
        .setValue(s.folderIconStyle === "classic-gold" ? "classic-gold" : "zotero-blue")
        .onChange(async (v) => {
          s.folderIconStyle = v === "classic-gold" ? "classic-gold" : "zotero-blue";
          await save();
          this.plugin.refreshWorkspaceViews();
        }));
    new Setting(containerEl)
      .setName("Collections tree auto-collapse")
      .setDesc("Manual keeps folders open; Accordion keeps one sibling open; Auto-close collapses inactive branches.")
      .addDropdown((d) => d
        .addOption("manual", "Manual (keep expanded)")
        .addOption("accordion", "Accordion (one sibling open)")
        .addOption("auto-close", "Auto-close inactive branches")
        .setValue(["manual", "accordion", "auto-close"].includes(s.collectionsAutoCollapse) ? s.collectionsAutoCollapse : "manual")
        .onChange(async (v) => {
          s.collectionsAutoCollapse = ["manual", "accordion", "auto-close"].includes(v) ? v : "manual";
          await save();
          this.plugin.refreshWorkspaceViews();
        }));
    tagSetting(
      new Setting(containerEl)
        .setName("Embedded Citation Provenance drawer")
        .setDesc("Show a compact collapsible Citation Provenance Auditor drawer inside Zotero Desk's Right Sidebar Inspector.")
        .addDropdown((d) => d
          .addOption("top", "Top of Zotero Inspector (Recommended)")
          .addOption("bottom", "Bottom of Zotero Inspector")
          .addOption("off", "Off (Open Split / Standalone Pane)")
          .setValue(["top", "bottom", "off"].includes(s.embeddedProvenanceDrawer) ? s.embeddedProvenanceDrawer : "top")
          .onChange(async (v) => {
            s.embeddedProvenanceDrawer = ["top", "bottom", "off"].includes(v) ? v : "top";
            await save();
            this.plugin.refreshWorkspaceViews();
          })),
      "provenanceDrawerPosition"
    );
    new Setting(containerEl)
      .setName("Inspector Visual Preview card")
      .setDesc("Show a compact Visual Board / PDF page-1 preview directly below Info in the Right Sidebar Inspector.")
      .addToggle((t) => t.setValue(s.inspectorVisualPreview !== false).onChange(async (v) => {
        s.inspectorVisualPreview = v;
        await save();
        this.plugin.refreshWorkspaceViews();
      }));
    new Setting(containerEl)
      .setName("File-type badge hover preview (opt-in)")
      .setDesc("Show a ~280px floating thumbnail when hovering over PDF, SVG, or HTML type pills. Off by default to keep cursor uncluttered.")
      .addToggle((t) => t.setValue(s.badgeHoverPreview === true).onChange(async (v) => {
        s.badgeHoverPreview = v;
        await save();
        this.plugin.refreshWorkspaceViews();
      }));
    new Setting(containerEl)
      .setName("Command Center theme")
      .setDesc("Follow Obsidian's native neutral theme by default, or select OLED Dark (#05070a) or Light.")
      .addDropdown((d) => d
        .addOption("auto", "Follow Obsidian theme")
        .addOption("oled-dark", "OLED Dark (#05070a)")
        .addOption("light", "Light")
        .setValue(s.themeMode)
        .onChange(async (v) => { s.themeMode = v; await save(); }));
  }
}

// ── Main Plugin Class ────────────────────────────────────────────────────

class TaxonomyZoteroSyncPlugin extends Plugin {
  constructor(app, manifest) {
    super(app, manifest);
    this.sentinelCore = sentinel;
  }

  async onload() {
    this.sentinelCore = sentinel;
    this.settings = Object.assign({}, DEFAULT_SETTINGS);
    this.settings.visibleColumns = Object.assign({}, DEFAULT_VISIBLE_COLUMNS);
    this.settings.columnWidths = {};
    this._activeMenuRecord = null;
    this._suppressedMenuAnchors = new WeakMap();
    this.snapshot = { libraries: [] };
    this.localAnnotations = {
      byAttachment: {},
      overrides: {},
      noteOverrides: {},
      itemOverrides: {},
      pendingLitNotes: {},
      pendingSuiteAssets: {},
      recentlyRead: {},
    };
    this._colTreeScrollTop = 0;
    this.searchIndex = [];
    this._allNotesCache = null;
    this._unifiedHygieneCache = null;
    this._recentNotesByKey = new Map();
    this._recentExportedByNoteKey = new Map();
    this._noteAutoPushTimers = new Map();
    this._litNoteSyncTimers = new Map();
    this._autoSyncIntervalId = null;
    this._autoSyncConsecutiveFailures = 0;
    this._autoSyncLoopGen = 0;
    this._unloaded = false;
    this._localAnnotationsWriteQueue = Promise.resolve();
    this._localAnnotationsSaveTimer = null;
    this._localAnnotationsDirty = false;
    this._localAnnotationsDebouncePromise = null;
    this._localAnnotationsDebounceResolve = null;
    this._lastFocusProbeMs = 0;
    this.zoteroLocalOnline = false;
    this.zoteroWriteBridgeOnline = false;
    this.pdfDocCache = new Map();
    this._loupeEl = null;
    this._loupeTimer = null;
    this._loupeHideTimer = null;
    this._boundLoupeDocs = new Set();
    this._syncInFlight = null;
    this._pdfRenderSeq = 0;
    this._discoveredStoragePath = undefined;
    this.lastMarkdownLeaf = null;
    this.lastActivePdfLeaf = null;
    this._tagTimer = null;
    this._colSearchTimer = null;
    this._pendingTreeFocus = null;
    this._refreshingViews = false;
    this._refreshRafId = 0;
    this._refreshSeq = 0;
    this._visualPreviewCache = new Map();
    this._visualPreviewBlobUrls = new Set();
    this._badgeHoverTimer = null;
    this._badgeHoverEl = null;
    this._dupIdsCache = { snapRef: null, byScope: new Map() };
    this.browserState = {
      libraryFilter: "all",
      activeCollectionKey: null,
      activeVirtualScope: null,
      activeSavedSearchKey: null,
      activeTags: new Set(),
      tagQuery: "",
      collectionSearchOpen: false,
      collectionQuery: "",
      userSortedInRecent: false,
      expandedCollections: new Set(),
      expandedItemIds: new Set(),
      expandedAnnotationItemIds: new Set(),
      collapsedAttachmentAnnIds: new Set(),
      annSubrowLimitByItem: new Map(),
      selectedItemId: null,
      selectedSubItemKey: null,
      tableDisplayLimit: 200,
    };

    // Register views synchronously before awaiting disk I/O so restored/deferred leaves
    // (such as taxonomy-zotero-sync-pdf-annotations) immediately resolve getDisplayText().
    this.registerView(VIEW_TYPE, (leaf) => new TaxonomyZoteroSyncView(leaf, this));
    this.registerView(COLLECTIONS_VIEW_TYPE, (leaf) => new ZoteroCollectionsView(leaf, this));
    this.registerView(INSPECTOR_VIEW_TYPE, (leaf) => new ZoteroInspectorView(leaf, this));
    this.registerView(SENTINEL_SIDEBAR_VIEW_TYPE, (leaf) => new LibrarySentinelSidebarView(leaf, this));
    this.registerView(PDF_VIEW_TYPE, (leaf) => new ZoteroPdfReaderView(leaf, this));
    this.registerView(PDF_ANNOTATIONS_VIEW_TYPE, (leaf) => new ZoteroPdfAnnotationsView(leaf, this));
    this.registerView(NOTE_VIEW_TYPE, (leaf) => new ZoteroNoteEditorView(leaf, this));

    const loaded = (await this.loadData()) || {};
    this.settings = Object.assign({}, DEFAULT_SETTINGS, loaded);
    this.settings.visibleColumns = Object.assign({}, DEFAULT_VISIBLE_COLUMNS, this.settings.visibleColumns || {});
    this.settings.columnWidths = Object.assign({}, this.settings.columnWidths || {});
    let migratedDefaults = false;
    if (!loaded.pdfReaderDefaultMigrated && this.settings.defaultPdfOpenMode === "lightbox") {
      this.settings.defaultPdfOpenMode = "tab";
      this.settings.pdfReaderDefaultMigrated = true;
      migratedDefaults = true;
    } else if (!loaded.pdfReaderDefaultMigrated) {
      this.settings.pdfReaderDefaultMigrated = true;
      migratedDefaults = true;
    }
    if (!loaded.pdfDarkAutoV2Migrated) {
      if (!this.settings.pdfReaderTheme || this.settings.pdfReaderTheme === "auto") {
        this.settings.darkPdfMode = true;
      }
      this.settings.pdfDarkAutoV2Migrated = true;
      migratedDefaults = true;
    }
    if (!loaded.suiteColumnDefaultMigrated) {
      this.settings.visibleColumns.suite = true;
      this.settings.suiteColumnDefaultMigrated = true;
      migratedDefaults = true;
    }
    if (!loaded.syncDefaultsV2Migrated) {
      this.settings.autoSyncOnLoad = true;
      this.settings.enableBackgroundAutoSync = true;
      this.settings.enableWriteBackRequests = true;
      this.settings.syncLiteratureNotesBackToZotero = true;
      if (!this.settings.syncLiteratureNoteMode) this.settings.syncLiteratureNoteMode = "link-and-note";
      this.settings.syncSuiteAssetsBackToZotero = true;
      if (!this.settings.autoSyncIntervalSec) this.settings.autoSyncIntervalSec = 45;
      this.settings.syncDefaultsV2Migrated = true;
      migratedDefaults = true;
    }

    await this.loadLocalAnnotations();
    await this.loadIndexCache();
    if (migratedDefaults) this.saveSettings().catch(() => {});
    this.refreshWorkspaceViews();
    if (typeof installSuiteMultiWindowMenuGuard === "function") {
      installSuiteMultiWindowMenuGuard(this.app, (this.manifest && this.manifest.id) || "taxonomy-zotero-sync");
    }

    this.addSettingTab(new TaxonomyZoteroSyncSettingTab(this.app, this));

    this.addRibbonIcon("refresh-cw", "Open Zotero Desk", () => this.openCommandCenter("sync"));

    this.addCommand({
      id: "open-command-center",
      name: "Open workspace",
      callback: () => this.openCommandCenter("sync"),
    });
    this.addCommand({
      id: "open-sentinel-sidebar",
      name: "Open Library Sentinel sidebar",
      callback: () => this.openSentinelSidebar(),
    });
    this.addCommand({
      id: "open-hygiene-sentinel",
      name: "Open Hygiene Sentinel (APA 7, preprints, tags, PDFs)",
      callback: () => this.openCommandCenter("hygiene"),
    });
    this.addCommand({
      id: "sync-zotero-now",
      name: "Sync Zotero now (incremental delta)",
      callback: () => this.syncNow({ interactive: true }),
    });
    this.addCommand({
      id: "force-full-resync",
      name: "Force full resync (reset delta cursors)",
      callback: () => this.syncNow({ interactive: true, fullResync: true }),
    });
    this.addCommand({
      id: "open-pdf-annotations-sidebar",
      name: "Dock PDF annotations to left sidebar",
      callback: () => this.dockPdfAnnotationsToLeftSidebar(),
    });
    this.addCommand({
      id: "open-active-note-pdf",
      name: "Open PDF for active literature note",
      callback: () => this.openPdfForActiveNote(),
    });
    this.addCommand({
      id: "search-annotations",
      name: "Search library and annotations",
      callback: () => this.openSearchModal(),
    });
    this.addCommand({
      id: "open-dual-pdf-split",
      name: "Open dual-PDF dialectical pair split",
      callback: () => this.openCommandCenter("dual-pdf"),
    });
    this.addCommand({
      id: "import-eink-pdf",
      name: "Import annotated PDF (iPad, Boox, reMarkable, Scribe)",
      callback: () => this.openCommandCenter("eink"),
    });
    this.addCommand({
      id: "migrate-from-zotlit-zotflow",
      name: "Migrate from ZotLit and ZotFlow",
      callback: () => this.openCommandCenter("migration"),
    });
    this.addCommand({
      id: "open-zotero-collections",
      name: "Dock Zotero collections to left sidebar",
      callback: () => this.dockCollectionsToLeftSidebar(),
    });
    this.addCommand({
      id: "open-zotero-inspector",
      name: "Dock Zotero inspector to right sidebar",
      callback: () => this.dockInspectorToRightSidebar(),
    });
    this.addCommand({
      id: "toggle-compact-mode",
      name: "Toggle compact mode",
      callback: async () => {
        this.settings.compactMode = !this.settings.compactMode;
        await this.saveSettings();
        this.refreshSyncViews();
      },
    });
    this.addCommand({
      id: "open-template-studio",
      name: "Open visual import template studio",
      callback: () => this.openTemplateStudioModal(null),
    });
    this.addCommand({
      id: "create-literature-note-selected",
      name: "Create or re-sync Literature Note for selected item",
      callback: async () => {
        const sel = this.getActiveInspectorItem();
        if (!sel) {
          new Notice("Select an item in Zotero Desk first.");
          return;
        }
        await this.syncItem(sel.libraryScope, sel.key, { revealInDesk: true });
      },
    });
    this.addCommand({
      id: "add-child-note-selected",
      name: "Add subordinate item note under selected item",
      callback: async () => {
        const sel = this.getActiveInspectorItem();
        if (!sel) {
          new Notice("Select an item in Zotero Desk first.");
          return;
        }
        await this.createChildNoteForItem(sel.libraryScope, sel.key, {});
      },
    });
    this.addCommand({
      id: "open-quick-guide",
      name: "Open 60-second interactive guide",
      callback: () => this.openQuickGuideModal(null),
    });
    this.addCommand({
      id: "open-sync-settings",
      name: "Open Zotero 2-way sync and auto-sync settings",
      callback: () => this.openSyncSettingsModal(null),
    });

    this.registerObsidianProtocolHandler("taxonomy-zotero-sync", async (params) => {
      const parsed = core.parseObsidianProtocolParams(params);
      if (parsed.action === "sync") await this.syncNow({ interactive: true });
      else if (parsed.action === "search") this.openSearchModal(parsed.query);
      else if (parsed.action === "dual-pdf") await this.openCommandCenter("dual-pdf");
      else if (parsed.action === "eink") await this.openCommandCenter("eink");
      else if (parsed.action === "migrate") await this.openCommandCenter("migration");
      else if (parsed.action === "open-pdf") {
        const pNum = Math.max(1, parseInt(parsed.page, 10) || 1);
        const targetPosition = parsed.rect ? { pageIndex: pNum - 1, rects: [parsed.rect] } : null;
        if (parsed.vaultPath) {
          const base = parsed.vaultPath.split("/").pop() || "PDF Reader";
          await this.openPdfInReaderTab({
            vaultPath: parsed.vaultPath,
            filename: base,
            title: base.replace(/\.pdf$/i, ""),
            page: pNum,
            annotationKey: parsed.annotationKey || "",
            targetPosition,
          }, "tab");
        } else if (parsed.attachmentKey || parsed.itemKey) {
          await this.openZoteroPdfUriInReader(
            core.buildZoteroUri("open-pdf", parsed.library || "users/0", parsed.attachmentKey || parsed.itemKey, {
              page: String(pNum),
              annotation: parsed.annotationKey || undefined,
              rect: parsed.rect || undefined,
            })
          );
        }
      } else await this.openCommandCenter(parsed.tab || "sync");
    });

    this.api = this.getPublicApi();
    this.registerWithSuiteRegistry();

    this.app.workspace.onLayoutReady(() => {
      this.setupHoverLoupeListeners();
      this.refreshWriteBackBar();
      this.refreshWorkspaceViews();
      this.registerEvent(this.app.workspace.on("active-leaf-change", (leaf) => {
        if (leaf && leaf.view instanceof MarkdownView) this.lastMarkdownLeaf = leaf;
        const vt = leaf && leaf.view && typeof leaf.view.getViewType === "function" ? leaf.view.getViewType() : "";
        if (vt === PDF_VIEW_TYPE) {
          const prevPdfLeaf = this.lastActivePdfLeaf;
          this.lastActivePdfLeaf = leaf;
          const st = leaf.view.state;
          if (st && st.parentKey) {
            const nextId = (st.libraryScope || "users/0") + ":" + String(st.parentKey).toUpperCase();
            if (this.browserState.selectedItemId !== nextId) {
              this.browserState.selectedItemId = nextId;
              this.refreshInspectorViews();
            }
          }
          const nextPdfId = typeof leaf.view.getIdentityKey === "function" ? leaf.view.getIdentityKey() : "";
          const annLeaves = this.app.workspace.getLeavesOfType(PDF_ANNOTATIONS_VIEW_TYPE);
          const needsAnnRefresh = prevPdfLeaf !== leaf || annLeaves.some((al) => !al.view || al.view._renderedIdentity !== nextPdfId);
          if (needsAnnRefresh) this.refreshPdfAnnotationsSidebarViews();
          const annLeaf = annLeaves[0];
          if (annLeaf) this.selectSidebarTabSilent(annLeaf);
        } else if (vt === VIEW_TYPE) {
          const colLeaf = this.app.workspace.getLeavesOfType(COLLECTIONS_VIEW_TYPE)[0];
          if (colLeaf) this.selectSidebarTabSilent(colLeaf);
        }
        this.refreshWriteBackBar();
        this.syncActiveItemFromMarkdownLeaf();
      }));
      this.registerEvent(this.app.workspace.on("file-open", () => {
        const recentLeaf = this.app.workspace.getMostRecentLeaf ? this.app.workspace.getMostRecentLeaf() : null;
        if (recentLeaf && recentLeaf.view instanceof MarkdownView) this.lastMarkdownLeaf = recentLeaf;
        this.refreshWriteBackBar();
        this.syncActiveItemFromMarkdownLeaf();
      }));
      this.registerEvent(this.app.metadataCache.on("changed", (file) => {
        this.invalidateMatrixCache();
        const activeMd = this.app.workspace.getActiveViewOfType(MarkdownView);
        if (activeMd && activeMd.file && file && activeMd.file.path === file.path) {
          this.refreshWriteBackBar();
        }
      }));
      this.registerEvent(this.app.vault.on("create", (file) => {
        this.invalidateMatrixCache();
        this.handleVaultFileSyncCandidate(file, "create");
      }));
      this.registerEvent(this.app.vault.on("modify", (file) => {
        this.handleVaultFileSyncCandidate(file, "modify");
      }));
      this.registerEvent(this.app.vault.on("delete", () => this.invalidateMatrixCache()));
      this.registerEvent(this.app.vault.on("rename", () => this.invalidateMatrixCache()));
      this.registerEvent(this.app.workspace.on("css-change", () => {
        this.refreshWorkspaceViews();
      }));
      this.registerEvent(this.app.workspace.on("window-open", (_win, domWin) => {
        if (domWin && domWin.document) this.bindHoverLoupeOnDoc(domWin.document);
      }));
      this._statusBarEl = null;
      this._zoteroWriteBridgeVersion = "";
      this._syncInFlightQuiet = false;
      this._syncRevealTimer = null;
      this._notifiedSyncBugFingerprints = new Set();
      this._lastSavedSearchesSyncMs = 0;
      if (!Platform?.isMobileApp && typeof this.addStatusBarItem === "function") {
        this._statusBarEl = this.addStatusBarItem();
        this._statusBarEl.addClass("mod-clickable", "tzs-statusbar-item");
        this._statusBarEl.addEventListener("click", () => {
          this.openSyncSettingsModal(this._statusBarEl);
        });
        this._statusBarEl.addEventListener("contextmenu", (ev) => {
          if (typeof Menu !== "function") return;
          ev.preventDefault();
          const m = new Menu();
          const counts = this.getPendingQueueCounts();
          if (counts.errors > 0) {
            m.addItem((mi) => mi.setTitle(`Inspect Sync Errors (${counts.errors})…`).setIcon("alert-triangle").onClick(() => this.openSyncSettingsModal(this._statusBarEl)));
            m.addItem((mi) => mi.setTitle(counts.bugErrors > 0 ? "Report Sync Bug via Suite Doctor…" : "Troubleshoot Sync in Suite Doctor…").setIcon("stethoscope").onClick(() => {
              this.openSyncBugReportInDoctor(this._statusBarEl, { initialTab: counts.bugErrors > 0 ? "issue" : "doctor", issueType: "bug" });
            }));
            m.addSeparator();
          }
          m.addItem((mi) => mi.setTitle("Sync & Auto-Sync Settings…").setIcon("sliders-horizontal").onClick(() => this.openSyncSettingsModal(this._statusBarEl)));
          m.addItem((mi) => mi.setTitle("Reconnect / Test Zotero API").setIcon("plug").onClick(() => this.reconnectAndNotify()));
          m.addSeparator();
          m.addItem((mi) => mi.setTitle("Sync Now (Delta + Flush)").setIcon("refresh-cw").onClick(async () => {
            await this.syncNow({ interactive: true });
            if (this.getPendingLocalEditCount() > 0) await this.flushPendingLocalEdits({ interactive: true, retryFailed: true });
            this.refreshWorkspaceViews();
          }));
          m.addItem((mi) => mi.setTitle("Open Zotero Desk").setIcon("layout-dashboard").onClick(() => this.openCommandCenter("sync")));
          m.addSeparator();
          m.addItem((mi) => mi.setTitle("Force Full Resync (Reset Delta Cursors)").setIcon("rotate-ccw").onClick(async () => {
            await this.syncNow({ interactive: true, fullResync: true });
            if (this.getPendingLocalEditCount() > 0) await this.flushPendingLocalEdits({ interactive: true, retryFailed: true });
            this.refreshWorkspaceViews();
          }));
          this.showMenu(m, ev, null);
        });
        this.updateStatusBar();
      }
      this.probeLocalApi().catch(() => {});
      if (this.settings.autoSyncOnLoad !== false) {
        this._startupSyncTimer = setTimeout(() => {
          this._startupSyncTimer = null;
          if (this._unloaded) return;
          this.runAutoSyncCycle({ interactive: false, quiet: true });
        }, 1500);
      }
      this.restartBackgroundAutoSyncLoop();
      if (typeof window !== "undefined" && typeof this.registerDomEvent === "function") {
        this.registerDomEvent(window, "focus", () => {
          const now = Date.now();
          if (now - (this._lastFocusProbeMs || 0) < 12000) return;
          this._lastFocusProbeMs = now;
          if (this.settings.enableBackgroundAutoSync !== false) {
            this.runAutoSyncCycle({ interactive: false, quiet: true }).catch(() => {});
          } else {
            this.probeLocalApi().catch(() => {});
          }
        });
      }
    });
  }

  onunload() {
    this._unloaded = true;
    this._autoSyncLoopGen = (this._autoSyncLoopGen || 0) + 1;
    this.dismissActiveMenu();
    this.hideBadgeHoverPreview();
    if (this._refreshRafId) {
      try { cancelAnimationFrame(this._refreshRafId); } catch (_err) {}
      this._refreshRafId = 0;
    }
    if (this._visualPreviewBlobUrls) {
      this._visualPreviewBlobUrls.forEach((u) => {
        try { URL.revokeObjectURL(u); } catch (_err) {}
      });
      this._visualPreviewBlobUrls.clear();
    }
    if (this._visualPreviewCache) this._visualPreviewCache.clear();
    clearTimeout(this._tagTimer);
    clearTimeout(this._colSearchTimer);
    this._colSearchTimer = null;
    clearTimeout(this._startupSyncTimer);
    this._startupSyncTimer = null;
    if (this._activeSplitterCleanups) {
      for (const fn of [...this._activeSplitterCleanups]) {
        try { fn(); } catch (_err) {}
      }
      this._activeSplitterCleanups.clear();
    }
    clearTimeout(this._loupeTimer);
    clearTimeout(this._loupeHideTimer);
    clearTimeout(this._bgWorkspaceRefreshTimer);
    this._bgWorkspaceRefreshTimer = null;
    if (this._syncRevealTimer) {
      clearTimeout(this._syncRevealTimer);
      this._syncRevealTimer = null;
    }
    if (this._noteAutoPushTimers) {
      this._noteAutoPushTimers.forEach((t) => clearTimeout(t));
      this._noteAutoPushTimers.clear();
    }
    if (this._litNoteSyncTimers) {
      this._litNoteSyncTimers.forEach((t) => clearTimeout(t));
      this._litNoteSyncTimers.clear();
    }
    if (this._autoSyncIntervalId) {
      clearTimeout(this._autoSyncIntervalId);
      clearInterval(this._autoSyncIntervalId);
      this._autoSyncIntervalId = null;
    }
    this.flushLocalAnnotationsSave().catch(() => {});
    this._statusBarEl = null;
    if (this._boundLoupeDocs) {
      this._boundLoupeDocs.forEach((doc) => {
        try { delete doc._tzsLoupeBound; } catch (_err) { doc._tzsLoupeBound = false; }
      });
      this._boundLoupeDocs.clear();
    }
    this.unregisterFromSuiteRegistry();
    this.hideLoupe();
    this.clearPdfCache();
    this.removeAllWriteBackBars();
    if (typeof dismissActiveWorkspaceMenu === "function") {
      try { dismissActiveWorkspaceMenu(null, this.app); } catch (_err) {}
    }
    if (typeof teardownFloatingSuiteDocks === "function") {
      try { teardownFloatingSuiteDocks(this.app); } catch (_err) {}
    }
    if (typeof teardownSuiteWorkspaceHistoryIfEmpty === "function") {
      try { teardownSuiteWorkspaceHistoryIfEmpty(this.app); } catch (_err) {}
    }
    if (typeof teardownSuiteMultiWindowMenuGuard === "function") {
      try { teardownSuiteMultiWindowMenuGuard(this.app, (this.manifest && this.manifest.id) || "taxonomy-zotero-sync"); } catch (_err) {}
    }
  }

  // ── Suite Registry Contract (Layer 0) ──────────────────────────────────

  getSuiteRegistry() {
    const g = typeof window !== "undefined" ? window : globalThis;
    if (!g) return null;
    if (!g.__researcherSuiteRegistry) {
      const plugins = new Map();
      g.__researcherSuiteRegistry = {
        plugins,
        registerPlugin(spec) {
          if (!spec || !spec.id) return null;
          plugins.set(spec.id, spec);
          return spec;
        },
        unregisterPlugin(id) {
          plugins.delete(id);
        },
        getPlugin(id) {
          return plugins.get(id) || null;
        },
        listPlugins() {
          return [...plugins.values()];
        },
      };
    }
    return g.__researcherSuiteRegistry;
  }

  getItemByKey(itemKeyOrId, libraryScope) {
    const parsed = core.resolvePublicApiKeyArgs(itemKeyOrId, libraryScope);
    if (!parsed.itemKey) return null;
    const rows = this.getSyncMatrixRows();
    if (parsed.libraryScope) {
      const exact = rows.find((r) => r.libraryScope === parsed.libraryScope && r.key === parsed.itemKey);
      if (exact) return exact;
    }
    return rows.find((r) => r.key === parsed.itemKey) || null;
  }

  getItemByCitekey(citekey, libraryScope) {
    const want = String(citekey || "").trim().replace(/^@+/, "").toLowerCase();
    if (!want) return null;
    const rows = this.getSyncMatrixRows();
    if (libraryScope) {
      const exact = rows.find((r) => r.libraryScope === libraryScope && String(r.citekey || "").toLowerCase() === want);
      if (exact) return exact;
    }
    return rows.find((r) => String(r.citekey || "").toLowerCase() === want) || null;
  }

  resolvePdfSpecForPublicApi(specOrUri) {
    if (!specOrUri) return null;
    if (typeof specOrUri === "string") {
      const parsed = core.parseZoteroUri(specOrUri);
      if (!parsed) return null;
      return this.resolvePdfSpecForPublicApi({
        libraryScope: parsed.libraryScope,
        attachmentKey: parsed.itemKey,
        page: parsed.page,
        annotationKey: parsed.annotation,
        zoteroUri: parsed.raw,
      });
    }
    if (typeof specOrUri !== "object") return null;
    const out = Object.assign({}, specOrUri);
    if (out.zoteroUri && !out.attachmentKey && !out.itemKey && !out.citekey && !out.vaultPath) {
      const parsed = core.parseZoteroUri(out.zoteroUri);
      if (parsed) {
        out.libraryScope = out.libraryScope || parsed.libraryScope;
        out.attachmentKey = parsed.itemKey;
        if (out.page == null && parsed.page != null) out.page = parsed.page;
        if (!out.annotationKey && parsed.annotation) out.annotationKey = parsed.annotation;
      }
    }
    if (!out.attachmentKey && !out.vaultPath && (out.itemKey || out.citekey)) {
      const row = out.itemKey
        ? this.getItemByKey(out.itemKey, out.libraryScope)
        : this.getItemByCitekey(out.citekey, out.libraryScope);
      if (row && row.primaryPdf) {
        out.libraryScope = row.libraryScope;
        out.parentKey = row.key;
        out.attachmentKey = row.primaryPdf.key;
        out.filename = out.filename || row.primaryPdf.filename || "";
        out.title = out.title || row.title || row.displayLabel || "";
      }
    }
    if (out.attachmentKey && (!out.parentKey || !out.filename || !out.title || !out.libraryScope)) {
      const attUp = String(out.attachmentKey).toUpperCase();
      const libs = this.getIndexedLibraries();
      const orderedLibs = out.libraryScope
        ? libs.filter((l) => l.apiPath === out.libraryScope).concat(libs.filter((l) => l.apiPath !== out.libraryScope))
        : libs;
      for (let li = 0; li < orderedLibs.length; li++) {
        const lib = orderedLibs[li];
        const items = Array.isArray(lib.items) ? lib.items : [];
        const match = items.find((it) => String((it.data && it.data.key) || it.key || "").toUpperCase() === attUp);
        if (!match) continue;
        const d = match.data || match;
        out.libraryScope = out.libraryScope || lib.apiPath;
        if (d.itemType === "attachment") {
          out.parentKey = out.parentKey || String(d.parentItem || "").toUpperCase();
          out.filename = out.filename || String(d.filename || "");
          out.contentType = out.contentType || String(d.contentType || "");
          const parentRow = out.parentKey ? this.getItemByKey(out.parentKey, lib.apiPath) : null;
          out.title = out.title || core.pickPdfReaderTabTitle(
            d.title,
            d.filename,
            parentRow && (parentRow.displayLabel || parentRow.title),
            attUp
          );
        } else {
          const row = this.getItemByKey(attUp, lib.apiPath);
          if (row && row.primaryPdf) {
            out.parentKey = row.key;
            out.attachmentKey = row.primaryPdf.key;
            out.filename = out.filename || row.primaryPdf.filename || "";
            out.title = out.title || row.title || row.displayLabel || "";
          }
        }
        break;
      }
    }
    return out;
  }

  getPublicApi() {
    return {
      apiVersion: 1,
      pluginId: core.PLUGIN_ID,
      version: (this.manifest && this.manifest.version) || core.PLUGIN_VERSION,
      getHealth: () => this.getHealth(),
      getItems: (opts) => {
        const rows = this.getSyncMatrixRows();
        return opts ? core.filterLibraryRows(rows, opts) : rows;
      },
      getItemByKey: (itemKeyOrId, libraryScope) => this.getItemByKey(itemKeyOrId, libraryScope),
      getItemByCitekey: (citekey, libraryScope) => this.getItemByCitekey(citekey, libraryScope),
      getAnnotationsForItem: (first, second) => {
        const parsed = core.resolvePublicApiKeyArgs(first, second);
        if (!parsed.itemKey) return [];
        let scope = parsed.libraryScope;
        if (!scope) {
          const row = this.getItemByKey(parsed.itemKey);
          scope = row ? row.libraryScope : "users/0";
        }
        return this.getAnnotationsForItem(scope, parsed.itemKey);
      },
      getAllAnnotations: (opts) => (
        opts ? core.searchIndexRecords(this.searchIndex, opts.query || "", opts) : this.searchIndex.slice()
      ),
      getAllNotes: (opts) => {
        let notes = this.getAllZoteroNotes();
        if (opts && opts.parentItemId) {
          notes = notes.filter((n) => n.parentItemId === opts.parentItemId);
        }
        if (opts && opts.query) {
          notes = core.filterNotesList(notes, opts.query);
        }
        return notes;
      },
      resolveAttachmentBinary: (specOrUri) => {
        const resolved = this.resolvePdfSpecForPublicApi(specOrUri);
        return resolved ? this.resolveAttachmentBinary(resolved) : Promise.resolve(null);
      },
      openPdfInReaderTab: (specOrUri, paneMode) => {
        const resolved = this.resolvePdfSpecForPublicApi(specOrUri);
        return resolved ? this.openPdfInReaderTab(resolved, paneMode || "tab") : Promise.resolve(false);
      },
      openZoteroTarget: (uriOrRef) => this.openZoteroTarget(uriOrRef),
      syncItem: (libraryPath, itemKey, opts) => this.syncItem(libraryPath, itemKey, opts),
      syncNow: (opts) => this.syncNow(opts),
      searchAnnotations: (query, opts) => core.searchIndexRecords(this.searchIndex, query, opts),
      sentinelCore: this.sentinelCore || sentinel,
      getSentinelCohortItems: () => this.getSentinelCohortItems(),
      evaluateChronicleStaleness: (chronicle, opts) => this.evaluateChronicleStaleness(chronicle, opts),
      getLibraryHygieneScore: () => this.getLibraryHygieneScore(),
      getChronicleLevelReport: (opts) => this.getChronicleLevelReport(opts),
      isWriteBridgeOnline: () => Boolean(this.zoteroWriteBridgeOnline),
      callLocalWriteBridge: (payload) => this.callLocalWriteBridge(payload),
      patchZoteroItemTags: (rowOrSpec, patch) => this.patchZoteroItemTags(rowOrSpec, patch),
      isLibraryEditable: (scope) => this.isLibraryScopeEditable(scope),
    };
  }

  getSentinelCohortItems() {
    const rows = this.getSyncMatrixRows();
    return core.normalizeSentinelCohortItems(rows, this.sentinelCore || sentinel);
  }

  evaluateChronicleStaleness(chronicle, opts) {
    const sCore = this.sentinelCore || sentinel;
    const o = opts && typeof opts === "object" ? opts : {};
    const items = Array.isArray(o.libraryItems) ? o.libraryItems : this.getSentinelCohortItems();
    return sCore.evaluateStudyChronicleStaleness(chronicle, items, o);
  }

  getUnifiedHygieneAudit(customRows, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const rows = Array.isArray(customRows) ? customRows : this.getSyncMatrixRows();
    const isLive = !Array.isArray(customRows) || customRows === (this._matrixCache && this._matrixCache.rows);
    const cacheKey = (this._matrixCacheVersion || 0) + ":" + rows.length + ":" + String((this.settings && this.settings.lastSyncIso) || "");
    if (isLive && !o.skipCache && this._unifiedHygieneCache && this._unifiedHygieneCache.key === cacheKey) {
      return this._unifiedHygieneCache.value;
    }
    const value = core.computeUnifiedHygieneSummary(rows, this.sentinelCore || sentinel, o);
    if (isLive && !o.skipCache) {
      this._unifiedHygieneCache = { key: cacheKey, value };
    }
    return value;
  }

  getLibraryHygieneScore() {
    return this.getUnifiedHygieneAudit().hygieneScore;
  }

  getChronicleLevelReport() {
    const rows = this.getSyncMatrixRows();
    const health = this.getHealth();
    const withPdf = rows.filter((r) => r && r.hasPdf).length;
    const withNote = rows.filter((r) => r && r.notePath).length;
    const hygieneScore = typeof health.hygieneScore === "number" ? health.hygieneScore : this.getLibraryHygieneScore();
    const hasRun = rows.length > 0 || Boolean(health && health.zoteroLocalOnline);
    const citekeys = rows.map((r) => r && r.citekey).filter(Boolean).slice(0, 300);
    const zoteroKeys = rows.map((r) => r && r.key).filter(Boolean).slice(0, 300);
    const norm = pipeCore.normalizeChronicleLevelReport({
      levelCode: "L0",
      hasRun,
      runAt: hasRun ? new Date().toISOString() : "",
      pluginId: "taxonomy-zotero-sync",
      pluginName: "Zotero Desk & Library Sentinel",
      platform: "obsidian",
      headline: `${rows.length} library items indexed · ${withPdf} PDFs · ${withNote} Literature Notes · Hygiene ${hygieneScore}/100`,
      metrics: {
        libraryItems: rows.length,
        pdfsAttached: withPdf,
        literatureNotes: withNote,
        hygieneScore,
        zoteroBridge: health && health.zoteroLocalOnline ? "Online" : "Offline",
      },
      rehydration: { citekeys, zoteroKeys },
    }, "L0");
    norm.hygieneScore = hygieneScore;
    return norm;
  }

  registerWithSuiteRegistry() {
    const reg = this.getSuiteRegistry();
    if (!reg || typeof reg.registerPlugin !== "function") return;
    try {
      const api = this.getPublicApi();
      reg.registerPlugin(Object.assign({}, api, {
        id: core.PLUGIN_ID,
        name: core.PLUGIN_NAME,
        layer: 0,
        version: api.version,
        getActions: () => [
          { label: "🔄 Sync Zotero Now", run: () => this.syncNow({ interactive: true }) },
          { label: "🔍 Search Annotations", run: () => this.openSearchModal() },
          { label: "📲 Import E-Ink PDF", run: () => this.openCommandCenter("eink") },
        ],
      }));
    } catch (_err) {
      // Non-fatal if registry is frozen.
    }
  }

  unregisterFromSuiteRegistry() {
    const reg = this.getSuiteRegistry();
    if (!reg || typeof reg.unregisterPlugin !== "function") return;
    try {
      reg.unregisterPlugin(core.PLUGIN_ID);
    } catch (_err) {
      // Ignore teardown errors.
    }
  }

  getHealth() {
    const libs = this.snapshot && Array.isArray(this.snapshot.libraries) ? this.snapshot.libraries : [];
    let itemCount = 0;
    for (let i = 0; i < libs.length; i++) {
      const items = Array.isArray(libs[i].items) ? libs[i].items : [];
      for (let j = 0; j < items.length; j++) {
        const d = items[j] && (items[j].data || items[j]);
        const t = d && d.itemType;
        if (t && t !== "attachment" && t !== "note" && t !== "annotation") itemCount++;
      }
    }
    const qCounts = this.getPendingQueueCounts();
    const topErrEntry = qCounts.errors > 0 ? this.getPendingQueueEntries().find((e) => e.isError) : null;
    return {
      id: core.PLUGIN_ID,
      active: true,
      version: (this.manifest && this.manifest.version) || core.PLUGIN_VERSION,
      zoteroLocalOnline: Boolean(this.zoteroLocalOnline),
      zoteroWriteBridgeOnline: Boolean(this.zoteroWriteBridgeOnline),
      writeBridgeVersion: String(this._zoteroWriteBridgeVersion || ""),
      localPort: Number(this.settings.localPort) || 23119,
      useLocalApi: this.settings.useLocalApi !== false,
      enableWriteBackRequests: this.settings.enableWriteBackRequests !== false,
      autoSyncOnStartup: this.settings.autoSyncOnLoad !== false,
      backgroundAutoSync: this.settings.enableBackgroundAutoSync !== false,
      autoSyncIntervalSec: Number(this.settings.autoSyncIntervalSec) || 45,
      syncLiteratureNotesToZotero: core.shouldSyncLiteratureNoteToZotero(this.settings),
      literatureNoteSyncMode: String(this.settings.syncLiteratureNoteMode || "link-and-note"),
      hasWebApiFallback: Boolean(this.settings.useWebApiFallback && this.getApiKey()),
      librariesIndexed: libs.length,
      itemCount,
      hygieneScore: this.getLibraryHygieneScore(),
      pendingLocalEdits: qCounts.total,
      syncQueuedCount: qCounts.queued,
      syncErrorCount: qCounts.errors,
      syncBugErrorCount: qCounts.bugErrors,
      syncUnmatchedCount: qCounts.unmatched,
      topSyncError: topErrEntry && topErrEntry.error ? String(topErrEntry.error.message || "") : "",
      lastSyncIso: this.settings.lastSyncIso || null,
      annotationCount: this.searchIndex.length,
    };
  }

  getActivePalette() {
    try {
      const reg = this.getSuiteRegistry();
      const nt = reg && typeof reg.getPlugin === "function" ? reg.getPlugin("taxonomy-notetaker") : null;
      if (nt && typeof nt.getPalette === "function") {
        const pal = nt.getPalette();
        if (pal) return core.normalizePaletteSlots(pal);
      }
    } catch (_err) {
      // Fallback to default palette.
    }
    return core.cloneDefaultSlots();
  }

  // ── Settings & SecretStorage Helpers ───────────────────────────────────

  async saveSettings() {
    await this.saveData(this.settings);
    this.invalidateMatrixCache();
  }

  getEffectiveTheme(doc) {
    if (this.settings.themeMode === "oled-dark") return "dark";
    if (this.settings.themeMode === "light") return "light";
    return bento.getUiTheme(doc);
  }

  hasSecretStorage() {
    return Boolean(
      this.app.secretStorage &&
      typeof this.app.secretStorage.getSecret === "function" &&
      typeof this.app.secretStorage.setSecret === "function"
    );
  }

  getApiKey() {
    if (!this.hasSecretStorage()) return "";
    try {
      return String(this.app.secretStorage.getSecret(SECRET_API_KEY_ID) || "");
    } catch (_err) {
      return "";
    }
  }

  async setApiKey(val) {
    if (!this.hasSecretStorage()) {
      new Notice("SecretStorage unavailable — upgrade Obsidian to store API keys securely.");
      return;
    }
    await this.app.secretStorage.setSecret(SECRET_API_KEY_ID, val);
    // Best-effort interop if Vault Fleet Sync relay is enabled.
    try {
      const fleet = this.app && this.app.plugins && this.app.plugins.plugins && this.app.plugins.plugins["vault-fleet-sync"];
      if (fleet && typeof fleet.getSecretRelayStatus === "function" && typeof fleet.pushCurrentVaultSecretsToRelay === "function") {
        const st = fleet.getSecretRelayStatus();
        if (st && st.enabled && st.autoPushOnSave && !st.currentVaultExcluded) {
          fleet.pushCurrentVaultSecretsToRelay([SECRET_API_KEY_ID], { silent: true });
        }
      }
    } catch (_err) {
      // Non-fatal.
    }
  }

  // ── Cache Persistence ──────────────────────────────────────────────────

  getIndexCachePath() {
    return normalizePath(this.app.vault.configDir + "/plugins/" + core.PLUGIN_ID + "/" + INDEX_CACHE_FILE);
  }

  getLocalAnnotationsPath() {
    return normalizePath(this.app.vault.configDir + "/plugins/" + core.PLUGIN_ID + "/" + LOCAL_ANNOTATIONS_FILE);
  }

  async loadLocalAnnotations() {
    try {
      const p = this.getLocalAnnotationsPath();
      if (await this.app.vault.adapter.exists(p)) {
        const raw = await this.app.vault.adapter.read(p);
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          this.localAnnotations = {
            byAttachment: parsed.byAttachment && typeof parsed.byAttachment === "object" ? parsed.byAttachment : {},
            overrides: parsed.overrides && typeof parsed.overrides === "object" ? parsed.overrides : {},
            noteOverrides: parsed.noteOverrides && typeof parsed.noteOverrides === "object" ? parsed.noteOverrides : {},
            itemOverrides: parsed.itemOverrides && typeof parsed.itemOverrides === "object" ? parsed.itemOverrides : {},
            pendingLitNotes: parsed.pendingLitNotes && typeof parsed.pendingLitNotes === "object" ? parsed.pendingLitNotes : {},
            pendingSuiteAssets: parsed.pendingSuiteAssets && typeof parsed.pendingSuiteAssets === "object" ? parsed.pendingSuiteAssets : {},
            recentlyRead: parsed.recentlyRead && typeof parsed.recentlyRead === "object" ? parsed.recentlyRead : {},
          };
        }
      }
    } catch (_err) {
      this.localAnnotations = {
        byAttachment: {},
        overrides: {},
        noteOverrides: {},
        itemOverrides: {},
        pendingLitNotes: {},
        pendingSuiteAssets: {},
        recentlyRead: {},
      };
    }
  }

  recordRecentlyRead(itemIdOrKey, libraryScope) {
    if (!itemIdOrKey) return;
    let recId = String(itemIdOrKey).trim();
    if (!recId) return;
    if (recId.indexOf(":") === -1) {
      recId = (libraryScope || "users/0") + ":" + recId.toUpperCase();
    } else {
      const parts = recId.split(":");
      recId = parts[0] + ":" + String(parts[parts.length - 1] || "").toUpperCase();
    }
    if (!this.localAnnotations.recentlyRead || typeof this.localAnnotations.recentlyRead !== "object") {
      this.localAnnotations.recentlyRead = {};
    }
    this.localAnnotations.recentlyRead[recId] = new Date().toISOString();
    const keys = Object.keys(this.localAnnotations.recentlyRead);
    if (keys.length > 1000) {
      keys.sort((a, b) => (Date.parse(this.localAnnotations.recentlyRead[b]) || 0) - (Date.parse(this.localAnnotations.recentlyRead[a]) || 0));
      for (let i = 1000; i < keys.length; i++) delete this.localAnnotations.recentlyRead[keys[i]];
    }
    this.saveLocalAnnotations().catch(() => {});
  }

  _enqueueLocalAnnotationsDiskWrite() {
    const runWrite = async () => {
      const payload = JSON.stringify(this.localAnnotations);
      await this.app.vault.adapter.write(this.getLocalAnnotationsPath(), payload);
    };
    const prev = this._localAnnotationsWriteQueue || Promise.resolve();
    const next = prev.catch(() => {}).then(runWrite);
    this._localAnnotationsWriteQueue = next.catch(() => {});
    return next;
  }

  async flushLocalAnnotationsSave() {
    if (this._localAnnotationsSaveTimer) {
      clearTimeout(this._localAnnotationsSaveTimer);
      this._localAnnotationsSaveTimer = null;
    }
    const resolveBatch = this._localAnnotationsDebounceResolve;
    this._localAnnotationsDebounceResolve = null;
    this._localAnnotationsDebouncePromise = null;
    try {
      if (this._localAnnotationsDirty) {
        this._localAnnotationsDirty = false;
        await this._enqueueLocalAnnotationsDiskWrite().catch(() => {});
      } else if (this._localAnnotationsWriteQueue) {
        await this._localAnnotationsWriteQueue.catch(() => {});
      }
    } finally {
      if (typeof resolveBatch === "function") resolveBatch();
    }
  }

  saveLocalAnnotations(opts) {
    this.invalidateMatrixCache();
    this.updateStatusBar();
    this._localAnnotationsDirty = true;
    if (opts && opts.immediate) {
      return this.flushLocalAnnotationsSave();
    }
    if (!this._localAnnotationsDebouncePromise) {
      this._localAnnotationsDebouncePromise = new Promise((resolve) => {
        this._localAnnotationsDebounceResolve = resolve;
      });
    }
    if (this._localAnnotationsSaveTimer) {
      clearTimeout(this._localAnnotationsSaveTimer);
    }
    this._localAnnotationsSaveTimer = setTimeout(() => {
      this._localAnnotationsSaveTimer = null;
      this.flushLocalAnnotationsSave().catch(() => {});
    }, 150);
    return this._localAnnotationsDebouncePromise;
  }

  getAttachmentScopeKey(libraryScope, attachmentKey, vaultPath) {
    if (vaultPath) return "vault:" + vaultPath;
    return (libraryScope || "users/0") + ":" + String(attachmentKey || "").toUpperCase();
  }

  getAnnotationsForAttachment(libraryScope, attachmentKey, vaultPath) {
    const scopeKey = this.getAttachmentScopeKey(libraryScope, attachmentKey, vaultPath);
    const localList = (this.localAnnotations && this.localAnnotations.byAttachment && this.localAnnotations.byAttachment[scopeKey]) || [];
    const overridesMap = (this.localAnnotations && this.localAnnotations.overrides && this.localAnnotations.overrides[scopeKey]) || null;
    let zoteroAnns = [];
    const attUp = String(attachmentKey || "").toUpperCase();
    if (attUp) {
      const targetScope = libraryScope || "users/0";
      if (this._zoteroAnnsByAttachment && this._zoteroAnnsByAttachmentSnapRef === this.snapshot) {
        zoteroAnns = this._zoteroAnnsByAttachment.get(targetScope + ":" + attUp) || [];
      } else {
        const lib = this.getIndexedLibraries().find((l) => l.apiPath === targetScope);
        if (lib && Array.isArray(lib.items)) {
          zoteroAnns = lib.items
            .map((it) => (it && it.data) || it)
            .filter((d) => d && d.itemType === "annotation" && String(d.parentItem || "").toUpperCase() === attUp);
        }
      }
    }
    return core.mergeAttachmentAnnotations(zoteroAnns, localList, overridesMap);
  }

  rebuildSearchIndex() {
    const baseLibs = (this.snapshot && Array.isArray(this.snapshot.libraries)) ? this.snapshot.libraries : [];
    const byAtt = (this.localAnnotations && this.localAnnotations.byAttachment) || {};
    const ovByAtt = (this.localAnnotations && this.localAnnotations.overrides) || {};
    const mergedLibs = baseLibs.map((lib) => {
      const prefix = lib.apiPath + ":";
      const overrideByKey = Object.create(null);
      const ovScopes = Object.keys(ovByAtt);
      for (let oi = 0; oi < ovScopes.length; oi++) {
        if (!ovScopes[oi].startsWith(prefix)) continue;
        const bucket = ovByAtt[ovScopes[oi]];
        if (!bucket || typeof bucket !== "object") continue;
        const bKeys = Object.keys(bucket);
        for (let bi = 0; bi < bKeys.length; bi++) {
          const bk = String(bKeys[bi] || "").toUpperCase();
          if (bk && bucket[bKeys[bi]]) overrideByKey[bk] = bucket[bKeys[bi]];
        }
      }

      const rawItems = Array.isArray(lib.items) ? lib.items : [];
      const items = [];
      const existingKeys = new Set();
      for (let i = 0; i < rawItems.length; i++) {
        const it = rawItems[i];
        const ik = String((it && it.data && it.data.key) || (it && it.key) || "").toUpperCase();
        const itemType = (it && it.data && it.data.itemType) || (it && it.itemType) || "";
        if (ik && itemType === "annotation" && overrideByKey[ik]) {
          const applied = core.applyAnnotationOverrideToItem(it, overrideByKey[ik]);
          if (applied === null) {
            existingKeys.add(ik);
            continue;
          }
          items.push(applied);
          existingKeys.add(ik);
          continue;
        }
        items.push(it);
        if (ik) existingKeys.add(ik);
      }

      const scopeKeys = Object.keys(byAtt);
      for (let i = 0; i < scopeKeys.length; i++) {
        if (!scopeKeys[i].startsWith(prefix)) continue;
        const locals = Array.isArray(byAtt[scopeKeys[i]]) ? byAtt[scopeKeys[i]] : [];
        for (let j = 0; j < locals.length; j++) {
          const rec = locals[j];
          if (!rec) continue;
          const rk = String(rec.key || "").toUpperCase();
          const zk = String(rec.zoteroKey || "").toUpperCase();
          if ((zk && existingKeys.has(zk)) || (rk && existingKeys.has(rk))) continue;
          items.push(rec);
        }
      }
      return Object.assign({}, lib, { items });
    });
    this.searchIndex = core.buildSearchIndex({ libraries: mergedLibs }, this.getActivePalette());
    this._searchIndexByAnnKey = new Map();
    this._searchIndexByParent = new Map();
    for (let si = 0; si < this.searchIndex.length; si++) {
      const hit = this.searchIndex[si];
      if (!hit) continue;
      if (hit.annotationKey) this._searchIndexByAnnKey.set(String(hit.annotationKey).toUpperCase(), hit);
      if (hit.parentKey) {
        const pk = (hit.libraryScope || "users/0") + ":" + String(hit.parentKey).toUpperCase();
        if (!this._searchIndexByParent.has(pk)) this._searchIndexByParent.set(pk, []);
        this._searchIndexByParent.get(pk).push(hit);
      }
    }
    const zoteroAnnsByAtt = new Map();
    for (let li = 0; li < baseLibs.length; li++) {
      const lib = baseLibs[li];
      const rawItems = Array.isArray(lib && lib.items) ? lib.items : [];
      const scopePrefix = (lib && lib.apiPath ? lib.apiPath : "users/0") + ":";
      for (let ri = 0; ri < rawItems.length; ri++) {
        const d = (rawItems[ri] && rawItems[ri].data) || rawItems[ri];
        if (!d || d.itemType !== "annotation" || !d.parentItem) continue;
        const ak = scopePrefix + String(d.parentItem).toUpperCase();
        if (!zoteroAnnsByAtt.has(ak)) zoteroAnnsByAtt.set(ak, []);
        zoteroAnnsByAtt.get(ak).push(d);
      }
    }
    this._zoteroAnnsByAttachment = zoteroAnnsByAtt;
    this._zoteroAnnsByAttachmentSnapRef = this.snapshot;
    this._allNotesCache = null;
    this.invalidateMatrixCache();
  }

  invalidateMatrixCache() {
    this._matrixCacheVersion = (this._matrixCacheVersion || 0) + 1;
    this._matrixCache = null;
    this._uniqueTagsCache = null;
  }

  getAllZoteroNotes() {
    if (!this._allNotesCache) {
      const base = core.buildAllNotesIndex(this.snapshot);
      const ov = (this.localAnnotations && this.localAnnotations.noteOverrides) || {};
      this._allNotesCache = core.mergeNoteOverridesIntoIndex(base, ov);
    }
    return this._allNotesCache;
  }

  async loadIndexCache() {
    try {
      const p = this.getIndexCachePath();
      if (await this.app.vault.adapter.exists(p)) {
        const raw = await this.app.vault.adapter.read(p);
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.libraries)) {
          this.snapshot = parsed;
          this.rebuildSearchIndex();
        }
      }
    } catch (_err) {
      // Fresh empty index.
    }
  }

  async saveIndexCache() {
    try {
      await this.app.vault.adapter.write(this.getIndexCachePath(), JSON.stringify(this.snapshot));
    } catch (_err) {
      // Non-fatal cache write error.
    }
  }

  // ── Transport: Local API + Optional Web API v3 Delta Sync ──────────────

  async discoverLibraries() {
    const libs = [{ type: "user", id: "0", apiPath: "users/0", uriScope: "library", name: "My Library" }];
    if (!this.settings.syncGroups) return libs;

    const opts = { port: this.settings.localPort };
    const headers = core.getLocalHeaders();
    try {
      let res = await httpRequest({ url: core.buildLocalApiUrl("root", "groups", { format: "json" }, opts), headers });
      if (res.status !== 200 || !Array.isArray(res.json)) {
        res = await httpRequest({ url: core.buildLocalApiUrl("users/0", "groups", { format: "json" }, opts), headers });
      }
      if (res.status === 200 && Array.isArray(res.json)) {
        for (let i = 0; i < res.json.length; i++) {
          const g = res.json[i];
          const gd = (g && g.data) || g || {};
          const gm = (g && g.meta) || {};
          const gid = gd.id != null ? String(gd.id) : (g && g.id != null ? String(g.id) : "");
          if (!gid) continue;
          const explicitReadOnly =
            gm.editable === false ||
            gd.editable === false ||
            (g && g.editable === false) ||
            (String(gd.type || "").toLowerCase() === "publicopen" && String(gd.libraryEditing || "").toLowerCase() === "admins" && gm.numItems != null && gd.owner != null && Array.isArray(gd.admins) && gd.admins.length === 0 && gd.members && gd.members.length === 0 && gm.editable === false);
          libs.push({
            type: "group",
            id: gid,
            apiPath: "groups/" + gid,
            uriScope: "groups/" + gid,
            name: String(gd.name || ("Group " + gid)),
            editable: !explicitReadOnly,
          });
        }
      }
    } catch (_err) {
      // Continue with Personal library only.
    }
    return libs;
  }

  async probeLocalApi() {
    if (!this.settings.useLocalApi) {
      this.zoteroLocalOnline = false;
      this.zoteroWriteBridgeOnline = false;
      this.updateStatusBar();
      return false;
    }
    const prevOnline = Boolean(this.zoteroLocalOnline);
    const prevWbOnline = Boolean(this.zoteroWriteBridgeOnline);
    const prevWbVersion = String(this._zoteroWriteBridgeVersion || "");
    try {
      const url = core.buildLocalApiUrl("users/0", "items", { limit: 1, format: "json" }, { port: this.settings.localPort });
      const res = await httpRequest({ url, headers: core.getLocalHeaders() });
      this.zoteroLocalOnline = res.status >= 200 && res.status < 300;
      if (this.zoteroLocalOnline) {
        try {
          const wbUrl = core.buildLocalWriteBridgeUrl({ port: this.settings.localPort });
          const wbRes = await httpRequest({ url: wbUrl, headers: core.getLocalHeaders() });
          const wbJson = wbRes.json;
          this.zoteroWriteBridgeOnline = Boolean(wbRes.status >= 200 && wbRes.status < 300 && wbJson && wbJson.write_bridge);
          if (this.zoteroWriteBridgeOnline && wbJson && wbJson.version) {
            this._zoteroWriteBridgeVersion = String(wbJson.version);
          }
        } catch (_wbErr) {
          this.zoteroWriteBridgeOnline = false;
        }
      } else {
        this.zoteroWriteBridgeOnline = false;
      }
      // If Zotero restarted or Write Bridge upgraded/reconnected, clear recoverable bridge/schema errors so they auto-heal!
      const bridgeUpgraded = this.zoteroWriteBridgeOnline && (
        (!prevWbOnline && Boolean(this._hasProbedWriteBridgeOnce)) ||
        (prevWbVersion && this._zoteroWriteBridgeVersion && prevWbVersion !== this._zoteroWriteBridgeVersion)
      );
      this._hasProbedWriteBridgeOnce = true;
      if (bridgeUpgraded) {
        this.resetRecoverableSyncErrors();
      }
      this.updateStatusBar();
      if (prevOnline !== this.zoteroLocalOnline || prevWbOnline !== this.zoteroWriteBridgeOnline) {
        this.scheduleWorkspaceRefresh();
      }
      if (this.zoteroLocalOnline && (this._autoSyncConsecutiveFailures || 0) > 0) {
        this.resetBackgroundAutoSyncBackoff(true);
      }
      return this.zoteroLocalOnline;
    } catch (_err) {
      this.zoteroLocalOnline = false;
      this.zoteroWriteBridgeOnline = false;
      this.updateStatusBar();
      if (prevOnline || prevWbOnline) {
        this.scheduleWorkspaceRefresh();
      }
      return false;
    }
  }

  async reconnectAndNotify() {
    this.resetBackgroundAutoSyncBackoff(true);
    const ok = await this.probeLocalApi();
    const port = Number(this.settings && this.settings.localPort) || 23119;
    const counts = this.getPendingQueueCounts();
    if (!ok) {
      new Notice(`Zotero Local API offline at localhost:${port}. Verify Zotero Desktop is open with Local API enabled.`);
      return false;
    }
    const wbMsg = this.zoteroWriteBridgeOnline
      ? (`2-Way Write Bridge ready${this._zoteroWriteBridgeVersion ? " (v" + this._zoteroWriteBridgeVersion + ")" : ""}`)
      : "Read-Only (restart Zotero with Taxonomy Triage add-on for local write-back)";
    const qMsg = counts.errors > 0
      ? ` · ${counts.errors} sync error(s) need inspection`
      : (counts.queued > 0 ? ` · ${counts.queued} queued edit(s)` : " · All synced");
    new Notice(`Zotero API connected on :${port} — ${wbMsg}${qMsg}.`);
    if (this.zoteroWriteBridgeOnline && counts.queued > 0) {
      await this.flushPendingLocalEdits({ interactive: true });
    }
    this.updateStatusBar();
    return true;
  }

  hasWritableTransport(libraryScope) {
    if (this.settings.enableWriteBackRequests === false) return false;
    if (this.zoteroWriteBridgeOnline) return true;
    return Boolean(this.getApiKey() && this.resolveWebApiScope(libraryScope || "users/0"));
  }

  async callLocalWriteBridge(payload) {
    if (!this.settings.useLocalApi || this.settings.enableWriteBackRequests === false) {
      return {
        ok: false,
        status: 0,
        code: "DISABLED",
        category: "disabled",
        retryable: false,
        likelyPluginBug: false,
        selfHealable: null,
        bridgeAlive: false,
        error: "disabled",
      };
    }
    try {
      const url = core.buildLocalWriteBridgeUrl({ port: this.settings.localPort });
      const res = await httpRequest({
        url,
        method: "POST",
        headers: core.getLocalHeaders(),
        contentType: "application/json",
        body: JSON.stringify(payload || {}),
      });
      const classified = core.classifySyncWriteOutcome(res);
      if (classified.ok) {
        this.zoteroLocalOnline = true;
        this.zoteroWriteBridgeOnline = true;
        return Object.assign({ status: res.status, bridgeAlive: true, code: "OK", category: "ok" }, res.json || {}, { ok: true });
      }
      // Critical: ONLY mark Write Bridge offline when the endpoint itself is unreachable/unregistered.
      // Structured JSON 404/400/403/500 responses prove the Write Bridge IS online!
      if (!classified.bridgeAlive) {
        this.zoteroWriteBridgeOnline = false;
      } else {
        this.zoteroLocalOnline = true;
        this.zoteroWriteBridgeOnline = true;
      }
      return classified;
    } catch (err) {
      this.zoteroWriteBridgeOnline = false;
      return core.classifySyncWriteOutcome({ status: 0, error: String((err && err.message) || err) });
    }
  }

  getAutoSyncDelayMs() {
    const baseSec = Math.max(15, Math.min(300, Number(this.settings.autoSyncIntervalSec) || 45));
    const failures = Math.max(0, Math.min(4, Number(this._autoSyncConsecutiveFailures) || 0));
    const backoffSec = Math.min(300, baseSec * Math.pow(2, failures));
    return backoffSec * 1000;
  }

  resetBackgroundAutoSyncBackoff(reschedule = true) {
    this._autoSyncConsecutiveFailures = 0;
    if (reschedule && !this._unloaded && this.settings.enableBackgroundAutoSync !== false) {
      this._scheduleNextAutoSyncTick();
    }
  }

  _scheduleNextAutoSyncTick() {
    if (this._autoSyncIntervalId) {
      clearTimeout(this._autoSyncIntervalId);
      clearInterval(this._autoSyncIntervalId);
      this._autoSyncIntervalId = null;
    }
    if (this._unloaded || this.settings.enableBackgroundAutoSync === false) return;
    const gen = (this._autoSyncLoopGen = (this._autoSyncLoopGen || 0) + 1);
    const delayMs = this.getAutoSyncDelayMs();
    this._autoSyncIntervalId = setTimeout(async () => {
      this._autoSyncIntervalId = null;
      if (this._unloaded || this._autoSyncLoopGen !== gen || this.settings.enableBackgroundAutoSync === false) return;
      let cycleRes = null;
      try {
        cycleRes = await this.runAutoSyncCycle({ interactive: false, quiet: true });
      } catch (_err) {
        cycleRes = { ok: false, reason: "offline" };
      }
      if (this._unloaded || this._autoSyncLoopGen !== gen || this.settings.enableBackgroundAutoSync === false) return;
      if (cycleRes && cycleRes.ok) {
        this._autoSyncConsecutiveFailures = 0;
      } else if (!this.zoteroLocalOnline) {
        this._autoSyncConsecutiveFailures = Math.min(4, (this._autoSyncConsecutiveFailures || 0) + 1);
      }
      this._scheduleNextAutoSyncTick();
    }, delayMs);
  }

  restartBackgroundAutoSyncLoop() {
    this._autoSyncConsecutiveFailures = 0;
    this._autoSyncLoopGen = (this._autoSyncLoopGen || 0) + 1;
    if (this._autoSyncIntervalId) {
      clearTimeout(this._autoSyncIntervalId);
      clearInterval(this._autoSyncIntervalId);
      this._autoSyncIntervalId = null;
    }
    if (this._unloaded || this.settings.enableBackgroundAutoSync === false) return;
    this._scheduleNextAutoSyncTick();
  }

  async runAutoSyncCycle(opts) {
    if (this._unloaded) return { ok: false, reason: "unloaded", pushed: 0 };
    const interactive = Boolean(opts && opts.interactive);
    const quiet = Boolean(opts && opts.quiet && !interactive);
    if (interactive) this.resetBackgroundAutoSyncBackoff(true);
    const localOk = await this.probeLocalApi();
    if (!localOk && !(this.settings.useWebApiFallback && this.getApiKey() && this.settings.webUserId)) {
      return { ok: false, reason: "offline", pushed: 0 };
    }
    const syncRes = await this.syncNow({ interactive, quiet, skipProbe: true });
    const qCounts = this.getPendingQueueCounts();
    let flushRes = { pushed: 0, remaining: qCounts.total, errors: qCounts.errors };
    // Background heartbeats only flush genuinely queued (retryable) items — circuit-broken errors wait for user retry or bridge reconnect!
    const shouldFlush = interactive ? (qCounts.total > 0) : (qCounts.queued > 0);
    if (shouldFlush && this.settings.enableWriteBackRequests !== false) {
      flushRes = await this.flushPendingLocalEdits({ interactive, retryFailed: interactive });
    }
    this.updateStatusBar();
    return { ok: Boolean(syncRes && syncRes.ok), syncRes, flushRes };
  }

  resolveWebApiScope(libraryScope) {
    const scope = core.getLibraryScope(libraryScope || "users/0");
    if (scope.type === "group") return scope.apiPath;
    if (scope.id && scope.id !== "0") return "users/" + scope.id;
    const uid = String(this.settings.webUserId || "").trim();
    return uid ? "users/" + uid : "";
  }

  async syncNow(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    if (o.interactive) {
      this.resetBackgroundAutoSyncBackoff(true);
    }
    if (this._syncInFlight) return this._syncInFlight;
    const isQuiet = Boolean(o.quiet && !o.interactive && !o.fullResync);
    this._syncInFlightQuiet = isQuiet;
    if (this._syncRevealTimer) {
      clearTimeout(this._syncRevealTimer);
      this._syncRevealTimer = null;
    }
    // If a quiet background sync runs longer than 450ms (e.g. downloading real deltas), subtly show Cyan Syncing…
    if (isQuiet) {
      this._syncRevealTimer = setTimeout(() => {
        this._syncRevealTimer = null;
        if (this._syncInFlight && this._syncInFlightQuiet) {
          this._syncInFlightQuiet = false;
          this.updateStatusBar();
        }
      }, 450);
    }
    this._syncInFlight = this._runSyncNow(o).finally(() => {
      if (this._syncRevealTimer) {
        clearTimeout(this._syncRevealTimer);
        this._syncRevealTimer = null;
      }
      this._syncInFlight = null;
      this._syncInFlightQuiet = false;
      this.updateStatusBar();
    });
    if (!isQuiet) this.updateStatusBar();
    return this._syncInFlight;
  }

  async _runSyncNow(opts) {
    const interactive = Boolean(opts && opts.interactive);
    const fullResync = Boolean(opts && opts.fullResync);
    const skipProbe = Boolean(opts && opts.skipProbe);
    const localOk = skipProbe ? Boolean(this.zoteroLocalOnline) : await this.probeLocalApi();
    const canWeb = !localOk && this.settings.useWebApiFallback && Boolean(this.getApiKey()) && Boolean(this.settings.webUserId);

    if (!localOk && !canWeb) {
      if (interactive) {
        new Notice("Zotero Local API is offline at localhost:" + this.settings.localPort + ". Start Zotero Desktop with Local API enabled.");
      }
      return { ok: false, reason: "offline", itemsUpdated: 0, annotationsIndexed: this.searchIndex.length };
    }

    const mode = localOk ? "local" : "web";
    const headers = mode === "local" ? core.getLocalHeaders() : core.getWebHeaders(this.getApiKey());
    const libs = mode === "local"
      ? await this.discoverLibraries()
      : [{ type: "user", id: this.settings.webUserId, apiPath: "users/" + this.settings.webUserId, uriScope: "library", name: "My Library (Web)" }];

    const prevByScope = new Map((this.snapshot.libraries || []).map((l) => [l.apiPath, l]));
    const nextByScope = new Map(prevByScope);
    let totalUpdated = 0;
    let totalDeleted = 0;
    let anyTruncated = false;
    let anyLibraryChanged = fullResync || libs.length !== prevByScope.size;
    const nowMs = Date.now();
    const shouldRefreshSavedSearches = fullResync || interactive || (nowMs - (this._lastSavedSearchesSyncMs || 0) > 600000);

    for (let i = 0; i < libs.length; i++) {
      const lib = libs[i];
      const prevCursor = fullResync ? 0 : Number(this.settings.libraryCursors[lib.apiPath] || 0);
      const prevLib = prevByScope.get(lib.apiPath) || null;
      const buildUrl = (resourcePath, params) => mode === "local"
        ? core.buildLocalApiUrl(lib, resourcePath, params, { port: this.settings.localPort })
        : core.buildWebApiUrl(lib, resourcePath, params);

      const itemsRes = await core.loadAllPaginated(
        (u) => httpRequest({ url: u, headers }),
        (start, limit) => buildUrl("items", { format: "json", since: prevCursor > 0 ? prevCursor : undefined, start, limit, includeTrashed: 0 }),
        { limit: 100, maxPages: 1000 }
      );

      // Fast path: when Zotero's library-wide Last-Modified-Version (clientVersion) is unchanged,
      // skip re-fetching collections, saved searches, trash, rebuilding the 20k search index, and rewriting 42 MB sync-index.json!
      const libUnchanged = !fullResync && core.isLibraryDeltaUnchanged(prevLib, prevCursor, itemsRes);
      if (libUnchanged && !shouldRefreshSavedSearches) {
        continue;
      }
      if (libUnchanged && shouldRefreshSavedSearches && mode === "local") {
        // Only refresh time-relative saved searches periodically without rewriting unchanged items/collections
        let ssChanged = false;
        let savedSearches = Array.isArray(prevLib.savedSearches) ? prevLib.savedSearches : [];
        try {
          const ssRes = await httpRequest({ url: buildUrl("searches", { limit: 100 }), headers });
          if (ssRes.status === 200 && Array.isArray(ssRes.json)) {
            const parsedSearches = [];
            for (let si = 0; si < ssRes.json.length; si++) {
              const sObj = ssRes.json[si];
              const sd = (sObj && sObj.data) || sObj || {};
              const sk = String(sd.key || sObj.key || "").trim().toUpperCase();
              if (!sk) continue;
              let topKeys = null;
              try {
                const kRes = await httpRequest({ url: buildUrl("searches/" + sk + "/items", { format: "keys" }), headers });
                if (kRes.status === 200 && typeof kRes.text === "string") {
                  topKeys = core.mapSavedSearchKeysToTopItems(kRes.text, prevLib.items || []);
                }
              } catch (_err) {
                topKeys = null;
              }
              parsedSearches.push({
                key: sk,
                name: String(sd.name || sk),
                conditions: Array.isArray(sd.conditions) ? sd.conditions : [],
                topKeys: Array.isArray(topKeys) ? topKeys : [],
              });
            }
            if (JSON.stringify(parsedSearches) !== JSON.stringify(savedSearches)) {
              savedSearches = parsedSearches;
              ssChanged = true;
            }
          }
        } catch (_err) {}
        if (ssChanged) {
          anyLibraryChanged = true;
          nextByScope.set(lib.apiPath, Object.assign({}, prevLib, { savedSearches }));
        }
        continue;
      }

      const colsRes = await core.loadAllPaginated(
        (u) => httpRequest({ url: u, headers }),
        (start, limit) => buildUrl("collections", { format: "json", start, limit }),
        { limit: 100, maxPages: 1000 }
      );

      const safePrevLib = prevLib || { items: [], collections: [] };
      const mergedItems = new Map((safePrevLib.items || []).map((it) => [String((it.data && it.data.key) || it.key || "").toUpperCase(), it]));
      if (itemsRes.ok && Array.isArray(itemsRes.items)) {
        totalUpdated += itemsRes.items.length;
        for (let k = 0; k < itemsRes.items.length; k++) {
          const it = itemsRes.items[k];
          const key = String((it.data && it.data.key) || it.key || "").toUpperCase();
          if (key) mergedItems.set(key, it);
        }
      }

      const deletedColKeys = new Set();
      if (prevCursor > 0) {
        try {
          const delRes = await httpRequest({ url: buildUrl("deleted", { since: prevCursor }), headers });
          if (delRes.status === 200 && delRes.json && typeof delRes.json === "object") {
            const delItems = Array.isArray(delRes.json.items) ? delRes.json.items : [];
            for (let di = 0; di < delItems.length; di++) {
              const dk = String(delItems[di] || "").toUpperCase();
              if (dk && mergedItems.delete(dk)) totalDeleted++;
            }
            const delCols = Array.isArray(delRes.json.collections) ? delRes.json.collections : [];
            for (let dc = 0; dc < delCols.length; dc++) {
              const ck = String(delCols[dc] || "").toUpperCase();
              if (ck) deletedColKeys.add(ck);
            }
          }
        } catch (_err) {
          // Non-fatal if /deleted is unavailable.
        }
      }

      if (itemsRes.truncated) anyTruncated = true;
      const nextCursor = (itemsRes.ok && !itemsRes.truncated)
        ? core.computeNextDeltaCursor(prevCursor, itemsRes.lastModifiedVersion, itemsRes.items)
        : Number(this.settings.libraryCursors[lib.apiPath] || 0);
      if (itemsRes.ok && !itemsRes.truncated) {
        this.settings.libraryCursors[lib.apiPath] = nextCursor;
      }

      const nextCols = colsRes.ok
        ? colsRes.items
        : (safePrevLib.collections || []).filter((c) => {
          const ck = String((c && c.data && c.data.key) || (c && c.key) || "").toUpperCase();
          return !ck || !deletedColKeys.has(ck);
        });

      const mergedItemList = Array.from(mergedItems.values());
      let savedSearches = Array.isArray(safePrevLib.savedSearches) ? safePrevLib.savedSearches : [];
      let publicationKeys = Array.isArray(safePrevLib.publicationKeys) ? safePrevLib.publicationKeys : [];
      let trashItems = Array.isArray(safePrevLib.trashItems) ? safePrevLib.trashItems : [];
      anyLibraryChanged = true;

      if (mode === "local") {
        try {
          const ssRes = await httpRequest({ url: buildUrl("searches", { limit: 100 }), headers });
          if (ssRes.status === 200 && Array.isArray(ssRes.json)) {
            const parsedSearches = [];
            for (let si = 0; si < ssRes.json.length; si++) {
              const sObj = ssRes.json[si];
              const sd = (sObj && sObj.data) || sObj || {};
              const sk = String(sd.key || sObj.key || "").trim().toUpperCase();
              if (!sk) continue;
              let topKeys = null;
              try {
                const kRes = await httpRequest({ url: buildUrl("searches/" + sk + "/items", { format: "keys" }), headers });
                if (kRes.status === 200 && typeof kRes.text === "string") {
                  topKeys = core.mapSavedSearchKeysToTopItems(kRes.text, mergedItemList);
                }
              } catch (_err) {
                topKeys = null;
              }
              parsedSearches.push({
                key: sk,
                name: String(sd.name || sk),
                conditions: Array.isArray(sd.conditions) ? sd.conditions : [],
                topKeys: Array.isArray(topKeys) ? topKeys : [],
              });
            }
            savedSearches = parsedSearches;
          }
        } catch (_err) {}

        if (lib.type !== "group") {
          try {
            const pubRes = await httpRequest({ url: buildUrl("publications/items", { format: "keys" }), headers });
            if (pubRes.status === 200 && typeof pubRes.text === "string") {
              publicationKeys = core.mapSavedSearchKeysToTopItems(pubRes.text, mergedItemList);
            }
          } catch (_err) {}
          try {
            const trRes = await httpRequest({ url: buildUrl("items/trash", { format: "json", limit: 100 }), headers });
            if (trRes.status === 200 && Array.isArray(trRes.json)) {
              trashItems = trRes.json
                .map((it) => (it && it.data) || it)
                .filter((d) => d && d.key && d.itemType !== "attachment" && d.itemType !== "annotation")
                .map((d) => {
                  const k = String(d.key).toUpperCase();
                  return {
                    id: lib.apiPath + ":trash:" + k,
                    key: k,
                    libraryScope: lib.apiPath,
                    libraryName: lib.name,
                    itemType: d.itemType || "item",
                    title: d.title || d.shortTitle || (d.itemType === "note" ? core.extractNotePreviewParts(d.note || "", 90).title : k),
                    displayLabel: d.title || d.shortTitle || k,
                    creators: core.formatCreatorsShort(d.creators || []),
                    year: core.extractYear(d.date || ""),
                    publicationTitle: d.publicationTitle || d.bookTitle || "",
                    collectionKeys: [],
                    collectionLabel: "Trash (read-only)",
                    tags: (Array.isArray(d.tags) ? d.tags : []).map((t) => (typeof t === "string" ? t : (t && t.tag) || "")).filter(Boolean),
                    annotationCount: 0,
                    attachmentCount: 0,
                    noteCount: 0,
                    hasPdf: false,
                    status: "synced",
                    isTrash: true,
                    dateAdded: d.dateAdded || "",
                    dateModified: d.dateModified || "",
                    citekey: core.resolveCitationKey(d),
                    doi: core.extractDoi(d),
                    extra: d.extra || "",
                    abstractNote: d.abstractNote || "",
                    selectUri: core.buildZoteroItemUri(lib, k),
                    children: [],
                  };
                });
            }
          } catch (_err) {}
        }
      }

      nextByScope.set(lib.apiPath, {
        type: lib.type,
        id: lib.id,
        apiPath: lib.apiPath,
        uriScope: lib.uriScope,
        name: lib.name,
        editable: lib.editable !== false,
        version: nextCursor,
        items: mergedItemList,
        collections: nextCols,
        savedSearches,
        publicationKeys,
        trashItems,
      });
    }

    if (shouldRefreshSavedSearches) {
      this._lastSavedSearchesSyncMs = nowMs;
    }

    const nextLibs = Array.from(nextByScope.values());
    if (anyLibraryChanged) {
      this.snapshot = { libraries: nextLibs };
      this.rebuildSearchIndex();
      this.settings.lastSyncIso = new Date().toISOString();
      await this.saveSettings();
      await this.saveIndexCache();
      this.refreshWorkspaceViews();
    } else {
      this._lastZeroDeltaCheckIso = new Date().toISOString();
    }

    if (anyTruncated) {
      new Notice("Zotero sync hit the pagination safety limit; delta cursor was held so no items are skipped.");
    } else if (interactive) {
      const delMsg = totalDeleted > 0 ? ", " + totalDeleted + " pruned" : "";
      const summaryMsg = anyLibraryChanged
        ? (totalUpdated + " delta item(s)" + delMsg)
        : "up to date (0 changes)";
      new Notice("Zotero sync complete (" + mode + "): " + summaryMsg + ", " + this.searchIndex.length + " annotation(s) indexed.");
    }
    return {
      ok: true,
      mode,
      unchanged: !anyLibraryChanged,
      truncated: anyTruncated,
      librariesIndexed: nextLibs.length,
      itemsUpdated: totalUpdated,
      itemsDeleted: totalDeleted,
      annotationsIndexed: this.searchIndex.length,
      lastSyncIso: this.settings.lastSyncIso,
    };
  }

  // ── Surgical Literature Note Generation & Lookup ───────────────────────

  getIndexedLibraries() {
    return (this.snapshot && Array.isArray(this.snapshot.libraries)) ? this.snapshot.libraries : [];
  }

  getAllIndexedCollections() {
    const out = [];
    const libs = this.getIndexedLibraries();
    for (let i = 0; i < libs.length; i++) {
      const lib = libs[i];
      const paths = core.buildCollectionPaths(lib.collections || []);
      for (let j = 0; j < (lib.collections || []).length; j++) {
        const d = (lib.collections[j] && lib.collections[j].data) || lib.collections[j] || {};
        if (!d.key) continue;
        out.push({
          key: String(d.key).toUpperCase(),
          name: String(d.name || d.key),
          pathLabel: paths.get(String(d.key).toUpperCase()) || String(d.name || d.key),
          libraryScope: lib.apiPath,
          libraryName: lib.name,
        });
      }
    }
    return out;
  }

  findNoteForZoteroKey(itemKey) {
    const target = String(itemKey || "").toUpperCase();
    if (!target) return null;
    const files = this.app.vault.getMarkdownFiles();
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (/\.excalidraw\.md$/i.test(f.path)) continue;
      const cache = this.app.metadataCache.getFileCache(f);
      const fm = cache && cache.frontmatter;
      if (!fm || fm["excalidraw-plugin"]) continue;
      const zk = String(fm["zotero-key"] || fm.zotero_key || fm.zoteroKey || "").toUpperCase();
      if (zk === target) return f;
    }
    const recent = this._recentNotesByKey && this._recentNotesByKey.get(target);
    if (recent && recent.file) {
      const live = this.app.vault.getAbstractFileByPath(recent.file.path);
      if (live instanceof TFile) return live;
    }
    return null;
  }

  findExportedVaultNote(noteKey) {
    const target = String(noteKey || "").toUpperCase();
    if (!target) return null;
    const recent = this._recentExportedByNoteKey && this._recentExportedByNoteKey.get(target);
    if (recent && recent.file) {
      const live = this.app.vault.getAbstractFileByPath(recent.file.path);
      if (live instanceof TFile) return live;
    }
    const files = this.app.vault.getMarkdownFiles();
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (/\.excalidraw\.md$/i.test(f.path)) continue;
      const fm = this.app.metadataCache.getFileCache(f)?.frontmatter;
      if (!fm) continue;
      const nk = String(fm.zotero_note_key || fm["zotero-note-key"] || "").toUpperCase();
      if (nk === target) return f;
    }
    return null;
  }

  getUniqueLibraryTags(limit) {
    const maxN = Number(limit) > 0 ? Number(limit) : 60;
    const ver = this._matrixCacheVersion || 0;
    if (this._uniqueTagsCache && this._uniqueTagsCache.ver === ver && this._uniqueTagsCache.snapRef === this.snapshot && this._uniqueTagsCache.maxN >= maxN) {
      return this._uniqueTagsCache.list.slice(0, maxN);
    }
    const counts = new Map();
    const bump = (raw) => {
      const s = typeof raw === "string" ? raw.trim() : (raw && typeof raw.tag === "string" ? raw.tag.trim() : "");
      if (!s) return;
      counts.set(s, (counts.get(s) || 0) + 1);
    };
    const libs = this.getIndexedLibraries();
    for (let i = 0; i < libs.length; i++) {
      const items = libs[i].items || [];
      for (let j = 0; j < items.length; j++) {
        const d = (items[j] && items[j].data) || items[j] || {};
        if (Array.isArray(d.tags)) d.tags.forEach(bump);
      }
    }
    const ov = (this.localAnnotations && this.localAnnotations.noteOverrides) || {};
    Object.keys(ov).forEach((k) => {
      if (ov[k] && Array.isArray(ov[k].tags)) ov[k].tags.forEach(bump);
    });
    const sorted = Array.from(counts.entries())
      .sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0]))
      .slice(0, Math.max(maxN, 120))
      .map((e) => e[0]);
    this._uniqueTagsCache = { ver, snapRef: this.snapshot, maxN: Math.max(maxN, 120), list: sorted };
    return sorted.slice(0, maxN);
  }

  buildVaultAssetIndex() {
    const noteByKey = new Map();
    const recentSyncedAtByKey = new Map();
    const excalByKey = new Map();
    const excalByCitekey = new Map();
    const exportedNoteByKey = new Map();
    const exportedNotesByParentKey = new Map();
    const mdFiles = this.app.vault.getMarkdownFiles();
    for (let i = 0; i < mdFiles.length; i++) {
      const f = mdFiles[i];
      const cache = this.app.metadataCache.getFileCache(f);
      const fm = cache && cache.frontmatter;
      if (!fm) continue;
      const zk = String(fm["zotero-key"] || fm.zotero_key || fm.zoteroKey || "").toUpperCase();
      const isExcal = /\.excalidraw\.md$/i.test(f.path) || Boolean(fm["excalidraw-plugin"]);
      if (isExcal) {
        if (zk && !excalByKey.has(zk)) excalByKey.set(zk, f);
        const ck = String(fm.citekey || fm.citationKey || "").replace(/^@/, "").trim().toLowerCase();
        if (ck && !excalByCitekey.has(ck)) excalByCitekey.set(ck, f);
      } else {
        if (zk && !noteByKey.has(zk)) noteByKey.set(zk, f);
        const nk = String(fm.zotero_note_key || fm["zotero-note-key"] || "").toUpperCase();
        const pk = String(fm.zotero_parent_key || fm["zotero-parent-key"] || "").toUpperCase();
        if (nk) {
          if (!exportedNoteByKey.has(nk)) exportedNoteByKey.set(nk, f);
          if (pk) {
            if (!exportedNotesByParentKey.has(pk)) exportedNotesByParentKey.set(pk, []);
            exportedNotesByParentKey.get(pk).push({ noteKey: nk, file: f });
          }
        }
      }
    }
    if (this._recentNotesByKey) {
      this._recentNotesByKey.forEach((rec, keyUp) => {
        if (!rec || !rec.file) return;
        const live = this.app.vault.getAbstractFileByPath(rec.file.path);
        if (!(live instanceof TFile)) return;
        if (!noteByKey.has(keyUp)) noteByKey.set(keyUp, live);
        if (rec.syncedAtIso) recentSyncedAtByKey.set(keyUp, Date.parse(rec.syncedAtIso) || 0);
      });
    }
    if (this._recentExportedByNoteKey) {
      this._recentExportedByNoteKey.forEach((rec, nk) => {
        if (!rec || !rec.file) return;
        const live = this.app.vault.getAbstractFileByPath(rec.file.path);
        if (!(live instanceof TFile)) return;
        if (!exportedNoteByKey.has(nk)) exportedNoteByKey.set(nk, live);
        const pk = String(rec.parentKey || "").toUpperCase();
        if (pk) {
          if (!exportedNotesByParentKey.has(pk)) exportedNotesByParentKey.set(pk, []);
          const arr = exportedNotesByParentKey.get(pk);
          if (!arr.some((x) => x.file.path === live.path)) arr.push({ noteKey: nk, file: live });
        }
      });
    }
    const svgFiles = [];
    const filesByNameLower = new Map();
    const allFiles = typeof this.app.vault.getFiles === "function" ? this.app.vault.getFiles() : [];
    for (let i = 0; i < allFiles.length; i++) {
      const f = allFiles[i];
      if (!f) continue;
      if (f.name) filesByNameLower.set(String(f.name).toLowerCase(), f);
      if (f.extension && String(f.extension).toLowerCase() === "svg") {
        svgFiles.push({ file: f, lower: String(f.name || f.path).toLowerCase() });
      }
    }
    return { noteByKey, recentSyncedAtByKey, excalByKey, excalByCitekey, exportedNoteByKey, exportedNotesByParentKey, svgFiles, filesByNameLower };
  }

  getSyncMatrixRows() {
    const ver = this._matrixCacheVersion || 0;
    if (this._matrixCache && this._matrixCache.ver === ver && this._matrixCache.snapRef === this.snapshot) {
      return this._matrixCache.rows;
    }
    const rows = [];
    const libs = this.getIndexedLibraries();
    const assets = this.buildVaultAssetIndex();
    for (let i = 0; i < libs.length; i++) {
      const lib = libs[i];
      const colPaths = core.buildCollectionPaths(lib.collections || []);
      const attsByParent = new Map();
      const notesByParent = new Map();
      const annsByAtt = new Map();
      const items = lib.items || [];
      for (let j = 0; j < items.length; j++) {
        const d = (items[j] && items[j].data) || items[j] || {};
        if (d.itemType === "attachment" && d.parentItem) {
          const pk = String(d.parentItem).toUpperCase();
          if (!attsByParent.has(pk)) attsByParent.set(pk, []);
          attsByParent.get(pk).push(d);
        } else if (d.itemType === "note" && d.parentItem) {
          const pk = String(d.parentItem).toUpperCase();
          if (!notesByParent.has(pk)) notesByParent.set(pk, []);
          notesByParent.get(pk).push(d);
        } else if (d.itemType === "annotation" && d.parentItem) {
          const ak = String(d.parentItem).toUpperCase();
          if (!annsByAtt.has(ak)) annsByAtt.set(ak, []);
          annsByAtt.get(ak).push(d);
        }
      }
      for (let j = 0; j < items.length; j++) {
        const d = (items[j] && items[j].data) || items[j] || {};
        if (!d.key || d.itemType === "attachment" || d.itemType === "annotation" || d.itemType === "note") continue;
        const keyUp = String(d.key).toUpperCase();
        const atts = attsByParent.get(keyUp) || [];
        const baseChildNotes = notesByParent.get(keyUp) || [];
        const pendingLocalChildNotes = core.collectPendingLocalChildNotes(
          (this.localAnnotations && this.localAnnotations.noteOverrides) || null,
          lib.apiPath,
          keyUp
        );
        let childNotes = baseChildNotes;
        if (pendingLocalChildNotes.length > 0) {
          const seenNoteKeys = new Set(baseChildNotes.map((cn) => String((cn && cn.key) || "").toUpperCase()));
          childNotes = baseChildNotes.slice();
          for (let pi = 0; pi < pendingLocalChildNotes.length; pi++) {
            const pcn = pendingLocalChildNotes[pi];
            if (!seenNoteKeys.has(pcn.key)) {
              seenNoteKeys.add(pcn.key);
              childNotes.push(pcn);
            }
          }
        }
        let annCount = 0;
        for (let a = 0; a < atts.length; a++) {
          annCount += (annsByAtt.get(String(atts[a].key).toUpperCase()) || []).length;
        }
        const citekey = core.resolveCitationKey(d);
        const ckLow = String(citekey || "").replace(/^@/, "").trim().toLowerCase();
        const noteFile = assets.noteByKey.get(keyUp) || null;
        const excalFile = assets.excalByKey.get(keyUp) || (ckLow ? assets.excalByCitekey.get(ckLow) : null) || null;
        let svgFile = null;
        if (ckLow.length >= 4 && assets.svgFiles.length) {
          const ckBoundRe = ckLow.length < 6
            ? new RegExp("(^|[^a-z0-9])" + ckLow.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "([^a-z0-9]|$)")
            : null;
          for (let sIdx = 0; sIdx < assets.svgFiles.length; sIdx++) {
            const lower = assets.svgFiles[sIdx].lower;
            if (ckBoundRe ? ckBoundRe.test(lower) : lower.indexOf(ckLow) !== -1) {
              svgFile = assets.svgFiles[sIdx].file;
              break;
            }
          }
        }
        const primaryPdf = core.pickPrimaryPdfAttachment(atts);
        const primaryPdfKey = primaryPdf && primaryPdf.key ? String(primaryPdf.key).toUpperCase() : "";
        let zoteroExcalUrl = null;
        let zoteroSvgUri = null;
        let htmlUri = null;

        // Build Zotero-style ordered children array: attachments -> vault assets -> Zotero notes
        const curVaultLow = typeof this.app.vault.getName === "function" ? String(this.app.vault.getName() || "").toLowerCase() : "";
        const attChildren = atts
          .filter((a) => a && a.key)
          .map((a) => {
            const ak = String(a.key).toUpperCase();
            const badge = core.classifyAttachmentBadge(a);
            const isPrimary = primaryPdfKey && ak === primaryPdfKey;
            const rawUrl = String(a.url || "").trim();
            const selectUri = core.buildZoteroUri("select", lib, ak);
            const openUrl = badge.kind === "pdf"
              ? core.buildZoteroUri("open-pdf", lib, ak)
              : (rawUrl && /^(obsidian|https?):\/\//i.test(rawUrl) ? rawUrl : selectUri);
            let crossVaultName = "";
            if (/^obsidian:\/\/open\?/i.test(rawUrl)) {
              const parsed = core.parseObsidianOpenUrl(rawUrl);
              if (parsed && parsed.vault) {
                const localExact = this.app.vault.getAbstractFileByPath(parsed.file) || this.app.vault.getAbstractFileByPath(normalizePath(parsed.file));
                const localByName = parsed.basename ? assets.filesByNameLower.get(String(parsed.basename).toLowerCase()) : null;
                if (!(localExact instanceof TFile) && !(localByName instanceof TFile) && parsed.vault.toLowerCase() !== curVaultLow) {
                  crossVaultName = parsed.vault;
                }
              }
            }
            if (badge.kind === "excal" && !zoteroExcalUrl) zoteroExcalUrl = openUrl;
            if (badge.kind === "svg" && !zoteroSvgUri) zoteroSvgUri = selectUri;
            if (badge.kind === "html" && !htmlUri) htmlUri = selectUri;
            const rank = isPrimary ? 0 : (badge.kind === "pdf" && !badge.isVisualBook ? 1 : (badge.kind === "pdf" ? 2 : (badge.kind === "excal" || badge.kind === "svg" ? 3 : 4)));
            return {
              _rank: rank,
              id: lib.apiPath + ":" + keyUp + ":att:" + ak,
              key: ak,
              libraryScope: lib.apiPath,
              parentKey: keyUp,
              attachmentKey: ak,
              contentType: String(a.contentType || ""),
              subType: "attachment",
              label: String(a.title || a.filename || ak).trim(),
              filename: String(a.filename || "").trim(),
              badge,
              annotationCount: (annsByAtt.get(ak) || []).length,
              openUrl,
              selectUri,
              crossVaultName,
              dateModified: a.dateModified || "",
            };
          })
          .sort((a, b) => (a._rank - b._rank) || a.label.localeCompare(b.label));

        const children = attChildren.map((c) => {
          const { _rank, ...rest } = c;
          return rest;
        });

        const addedVaultPaths = new Set();
        if (noteFile) {
          addedVaultPaths.add(noteFile.path);
          const insertAt = (children.length > 0 && children[0].badge && children[0].badge.kind === "pdf") ? 1 : 0;
          children.splice(insertAt, 0, {
            id: lib.apiPath + ":" + keyUp + ":vault:md",
            key: "VAULT_MD_" + keyUp,
            subType: "vault",
            isLiteratureNote: true,
            label: noteFile.basename + ".md",
            filename: noteFile.path,
            badge: { kind: "md", label: "MD", cls: "is-type-md", isVisualBook: false },
            vaultPath: noteFile.path,
            annotationCount: 0,
            dateModified: "",
          });
        }
        const exportedForParent = assets.exportedNotesByParentKey.get(keyUp) || [];
        for (let ei = 0; ei < exportedForParent.length; ei++) {
          const exp = exportedForParent[ei];
          if (!exp || !exp.file || addedVaultPaths.has(exp.file.path)) continue;
          addedVaultPaths.add(exp.file.path);
          children.push({
            id: lib.apiPath + ":" + keyUp + ":vault:note-md:" + exp.noteKey,
            key: "VAULT_NOTE_MD_" + exp.noteKey,
            subType: "vault",
            isExportedNote: true,
            label: exp.file.basename + ".md",
            filename: exp.file.path,
            badge: { kind: "md", label: "MD", cls: "is-type-md", isVisualBook: false },
            vaultPath: exp.file.path,
            annotationCount: 0,
            dateModified: "",
          });
        }
        if (excalFile) {
          children.push({
            id: lib.apiPath + ":" + keyUp + ":vault:excal",
            key: "VAULT_EXCAL_" + keyUp,
            subType: "vault",
            label: excalFile.basename + ".md",
            filename: excalFile.path,
            badge: { kind: "excal", label: "EXCAL", cls: "is-type-excal", isVisualBook: true },
            vaultPath: excalFile.path,
            annotationCount: 0,
            dateModified: "",
          });
        }
        if (svgFile) {
          children.push({
            id: lib.apiPath + ":" + keyUp + ":vault:svg",
            key: "VAULT_SVG_" + keyUp,
            subType: "vault",
            label: svgFile.name,
            filename: svgFile.path,
            badge: { kind: "svg", label: "SVG", cls: "is-type-svg", isVisualBook: true },
            vaultPath: svgFile.path,
            annotationCount: 0,
            dateModified: "",
          });
        }
        const noteOverridesMap = (this.localAnnotations && this.localAnnotations.noteOverrides) || {};
        for (let ni = 0; ni < childNotes.length; ni++) {
          const cn = childNotes[ni];
          if (!cn || !cn.key) continue;
          const nk = String(cn.key).toUpperCase();
          const noteId = lib.apiPath + ":note:" + nk;
          const ov = noteOverridesMap[noteId] || null;
          const selectUri = core.buildZoteroUri("select", lib, nk);
          const baseTags = (Array.isArray(cn.tags) ? cn.tags : [])
            .map((t) => (typeof t === "string" ? t.trim() : (t && typeof t.tag === "string" ? t.tag.trim() : "")))
            .filter(Boolean);
          const effHtml = (ov && typeof ov.html === "string") ? ov.html : String(cn.note || "");
          const effTags = (ov && Array.isArray(ov.tags)) ? ov.tags.slice() : baseTags;
          const effRelIds = (ov && Array.isArray(ov.relatedIds)) ? ov.relatedIds.slice() : [];
          children.push({
            id: lib.apiPath + ":" + keyUp + ":note:" + nk,
            noteId,
            key: nk,
            libraryScope: lib.apiPath,
            parentItemId: lib.apiPath + ":" + keyUp,
            subType: "note",
            label: core.extractNoteTitleSnippet(effHtml, 96) || "Zotero Note",
            fullText: core.stripNoteHtmlToText(effHtml),
            rawHtml: effHtml,
            tags: effTags,
            localRelatedIds: effRelIds,
            relations: (cn.relations && typeof cn.relations === "object") ? cn.relations : {},
            _localEdited: Boolean(ov),
            _pendingSync: Boolean(ov && ov._pendingSync),
            filename: "",
            badge: { kind: "note", label: "NOTE", cls: "is-type-csv", isVisualBook: false },
            selectUri,
            openUrl: selectUri,
            annotationCount: 0,
            dateModified: (ov && ov.dateModified) || cn.dateModified || "",
          });
        }

        const colKeys = Array.isArray(d.collections) ? d.collections.map((c) => String(c).toUpperCase()) : [];
        const colNames = colKeys.map((k) => colPaths.get(k) || k);
        const colLabel = colNames.length ? colNames[0] : "";
        const cleanTags = (Array.isArray(d.tags) ? d.tags : [])
          .map((t) => (typeof t === "string" ? t.trim() : (t && typeof t.tag === "string" ? t.tag.trim() : "")))
          .filter(Boolean);
        let status = "missing";
        let noteFm = {};
        if (noteFile) {
          noteFm = this.app.metadataCache.getFileCache(noteFile)?.frontmatter || {};
          const fm = noteFm;
          const syncedAt = (fm.tzs_synced_at ? Date.parse(fm.tzs_synced_at) : 0) || (assets.recentSyncedAtByKey.get(keyUp) || 0);
          let latestModAt = d.dateModified ? Date.parse(d.dateModified) || 0 : 0;
          for (let a = 0; a < atts.length; a++) {
            const attMod = atts[a].dateModified ? Date.parse(atts[a].dateModified) || 0 : 0;
            if (attMod > latestModAt) latestModAt = attMod;
            const childAnns = annsByAtt.get(String(atts[a].key || "").toUpperCase()) || [];
            for (let ai = 0; ai < childAnns.length; ai++) {
              const annMod = childAnns[ai].dateModified ? Date.parse(childAnns[ai].dateModified) || 0 : 0;
              if (annMod > latestModAt) latestModAt = annMod;
            }
          }
          for (let ni = 0; ni < childNotes.length; ni++) {
            const nMod = childNotes[ni].dateModified ? Date.parse(childNotes[ni].dateModified) || 0 : 0;
            if (nMod > latestModAt) latestModAt = nMod;
          }
          status = syncedAt && latestModAt && latestModAt > syncedAt + 2000 ? "pending" : "synced";
        }
        const la = this.localAnnotations || {};
        const noteOvMap = la.noteOverrides && typeof la.noteOverrides === "object" ? la.noteOverrides : {};
        const itemOvMap = la.itemOverrides && typeof la.itemOverrides === "object" ? la.itemOverrides : {};
        const annOvMap = la.overrides && typeof la.overrides === "object" ? la.overrides : {};
        const localAnnMap = la.byAttachment && typeof la.byAttachment === "object" ? la.byAttachment : {};
        const recentMap = la.recentlyRead && typeof la.recentlyRead === "object" ? la.recentlyRead : {};
        const rowIdStr = lib.apiPath + ":" + keyUp;
        const itemOv = itemOvMap[rowIdStr] || null;
        let effColKeys = colKeys.slice();
        let effRelations = (d.relations && typeof d.relations === "object") ? Object.assign({}, d.relations) : {};
        let hasLocalEdits = false;
        if (itemOv && typeof itemOv === "object") {
          const cSet = new Set(effColKeys);
          if (Array.isArray(itemOv.collectionsRemove)) {
            itemOv.collectionsRemove.forEach((ck) => cSet.delete(String(ck || "").toUpperCase()));
          }
          if (Array.isArray(itemOv.collectionsAdd)) {
            itemOv.collectionsAdd.forEach((ck) => { if (ck) cSet.add(String(ck).toUpperCase()); });
          }
          effColKeys = Array.from(cSet);
          if (Array.isArray(itemOv.relationsRemove)) {
            itemOv.relationsRemove.forEach((uri) => {
              effRelations = core.buildDcRelationRemovePayload(effRelations, uri).relations;
            });
          }
          if (Array.isArray(itemOv.relationsAdd)) {
            itemOv.relationsAdd.forEach((uri) => {
              effRelations = core.buildDcRelationPatchPayload(effRelations, uri).relations;
            });
          }
          hasLocalEdits = true;
        }
        const effColNames = effColKeys.map((k) => colPaths.get(k) || k);
        const effColLabel = effColNames.length ? effColNames[0] : "";
        let latestRecentMs = recentMap[rowIdStr] ? (Date.parse(recentMap[rowIdStr]) || 0) : 0;
        const recentCutoffMs = Date.now() - 30 * 86400 * 1000;
        for (let a = 0; a < atts.length; a++) {
          const attSk = this.getAttachmentScopeKey(lib.apiPath, atts[a].key, "");
          const lArr = localAnnMap[attSk];
          if (Array.isArray(lArr) && lArr.some((x) => x && x._localOnly && !x.zoteroKey)) hasLocalEdits = true;
          const ovB = annOvMap[attSk];
          if (ovB && typeof ovB === "object" && Object.keys(ovB).some((k) => ovB[k] && !ovB[k].deleted && ovB[k]._pendingSync !== false)) {
            hasLocalEdits = true;
          }
          if (!recentMap[rowIdStr]) {
            const childAnnsR = annsByAtt.get(String(atts[a].key || "").toUpperCase()) || [];
            for (let ai = 0; ai < childAnnsR.length; ai++) {
              const am = childAnnsR[ai].dateModified ? (Date.parse(childAnnsR[ai].dateModified) || 0) : 0;
              if (am >= recentCutoffMs && am > latestRecentMs) latestRecentMs = am;
            }
          }
        }
        for (let ni = 0; ni < childNotes.length; ni++) {
          const nKeyUp = String(childNotes[ni].key || "").toUpperCase();
          if (noteOvMap[lib.apiPath + ":note:" + nKeyUp]) hasLocalEdits = true;
          if (!recentMap[rowIdStr]) {
            const nm = childNotes[ni].dateModified ? (Date.parse(childNotes[ni].dateModified) || 0) : 0;
            if (nm >= recentCutoffMs && nm > latestRecentMs) latestRecentMs = nm;
          }
        }
        const lastReadAt = recentMap[rowIdStr] || (latestRecentMs > 0 ? new Date(latestRecentMs).toISOString() : "");
        const suiteSignals = core.extractRowSuiteSignals({
          frontmatter: noteFm,
          tags: cleanTags,
          attachments: children,
          childNotes,
          hasExcalidraw: Boolean(excalFile || zoteroExcalUrl),
          hasSvg: Boolean(svgFile || zoteroSvgUri),
        });

        rows.push({
          id: rowIdStr,
          key: keyUp,
          suiteSignals,
          suiteRank: suiteSignals.suiteRank,
          itemType: String(d.itemType || "document"),
          title: String(d.title || d.shortTitle || keyUp),
          creators: core.formatCreatorsShort(d.creators),
          year: core.extractYear(d.date),
          publicationTitle: String(d.publicationTitle || d.bookTitle || d.proceedingsTitle || d.websiteTitle || ""),
          libraryScope: lib.apiPath,
          libraryName: lib.name,
          citekey,
          displayLabel: core.formatDisplayLabel(d),
          collectionKeys: effColKeys,
          collectionNames: effColNames,
          collectionLabel: effColLabel,
          tags: cleanTags,
          primaryPdf: primaryPdf ? { key: primaryPdfKey, filename: String(primaryPdf.filename || ""), title: String(primaryPdf.title || "") } : null,
          hasPdf: Boolean(primaryPdfKey),
          pdfUri: primaryPdfKey ? core.buildZoteroUri("open-pdf", lib, primaryPdfKey) : null,
          excalPath: excalFile ? excalFile.path : null,
          svgPath: svgFile ? svgFile.path : null,
          zoteroExcalUrl,
          zoteroSvgUri,
          htmlUri,
          childNoteCount: childNotes.length,
          children,
          doi: core.extractDoi(d),
          publisher: String(d.publisher || d.institution || d.university || ""),
          abstractNote: String(d.abstractNote || "").trim(),
          url: String(d.url || "").trim(),
          volume: String(d.volume || "").trim(),
          issue: String(d.issue || "").trim(),
          pages: String(d.pages || "").trim(),
          date: String(d.date || "").trim(),
          language: String(d.language || "").trim(),
          relations: effRelations,
          extra: String(d.extra || "").trim(),
          dateAdded: String(d.dateAdded || ""),
          attachmentCount: atts.length,
          noteCount: childNotes.length,
          annotationCount: annCount,
          notePath: noteFile ? noteFile.path : null,
          status,
          hasLocalEdits,
          lastReadAt,
          dateModified: d.dateModified || "",
          selectUri: core.buildZoteroUri("select", lib, keyUp),
        });
      }
    }
    this._matrixCache = { ver, snapRef: this.snapshot, rows };
    return rows;
  }

  getAnnotationsForItem(libraryScope, itemKey) {
    const keyUp = String(itemKey || "").toUpperCase();
    const scope = libraryScope || "users/0";
    if (this._searchIndexByParent) {
      return this._searchIndexByParent.get(scope + ":" + keyUp) || [];
    }
    return this.searchIndex.filter((r) => r.libraryScope === scope && r.parentKey === keyUp);
  }

  isUnsafeVaultRelativePath(rawPath) {
    const raw = String(rawPath == null ? "" : rawPath);
    if (!raw || raw.indexOf("\0") !== -1) return true;
    let decoded = raw;
    try {
      decoded = decodeURIComponent(raw);
    } catch (_err) {}
    const variants = decoded === raw ? [raw] : [raw, decoded];
    for (let v = 0; v < variants.length; v++) {
      const norm = variants[v].replace(/\\/g, "/").trim();
      if (!norm) continue;
      if (norm.indexOf("\0") !== -1) return true;
      if (norm.startsWith("/") || /^[A-Za-z]:/.test(norm)) return true;
      const segs = norm.split("/");
      for (let i = 0; i < segs.length; i++) {
        const seg = segs[i].trim();
        if (!seg) continue;
        const low = seg.toLowerCase();
        if (seg === ".." || seg === ".") return true;
        if (low === ".obsidian" || low === ".git") return true;
        if (low.indexOf("_irb_key_local_only") !== -1) return true;
        if (/^pseudonyms\.json(?:\.(?:bak|tmp|old|backup|\d+))?$/.test(low)) return true;
      }
    }
    return false;
  }

  assertSafeVaultRelativePath(rawPath, label) {
    const str = String(rawPath == null ? "" : rawPath).trim();
    if (!str || this.isUnsafeVaultRelativePath(str)) {
      throw new Error("Blocked unsafe vault path" + (label ? " (" + label + ")" : "") + ": " + str);
    }
    return normalizePath(str);
  }

  async ensureFolder(folderPath) {
    const raw = String(folderPath == null ? "" : folderPath).trim();
    if (!raw || raw === ".") return;
    const clean = this.assertSafeVaultRelativePath(raw, "folder");
    if (!clean || clean === ".") return;
    if (await this.app.vault.adapter.exists(clean)) return;
    await this.app.vault.createFolder(clean);
  }

  async syncItem(libraryPath, itemKey, opts) {
    const quiet = Boolean(opts && opts.quiet);
    const skipRefresh = Boolean(opts && opts.skipRefresh);
    const scope = core.getLibraryScope(libraryPath);
    const keyUp = String(itemKey || "").toUpperCase();
    const lib = this.getIndexedLibraries().find((l) => l.apiPath === scope.apiPath);
    if (!lib) {
      if (!quiet) new Notice("Library not indexed yet. Run Sync Now first.");
      return null;
    }
    const items = lib.items || [];
    const rawItem = items.find((it) => String((it.data && it.data.key) || it.key || "").toUpperCase() === keyUp);
    if (!rawItem) {
      if (!quiet) new Notice("Item " + keyUp + " not found in " + scope.apiPath);
      return null;
    }
    const d = rawItem.data || rawItem;
    const atts = items.map((x) => x.data || x).filter((x) => x.itemType === "attachment" && String(x.parentItem || "").toUpperCase() === keyUp);
    const primaryPdf = core.pickPrimaryPdfAttachment(atts) || atts[0] || null;
    const attKeys = new Set(atts.map((a) => String(a.key || "").toUpperCase()));
    const zAnns = items.map((x) => x.data || x).filter((x) => x.itemType === "annotation" && attKeys.has(String(x.parentItem || "").toUpperCase()));
    let localAnns = [];
    const mergedOverrides = {};
    const byAtt = (this.localAnnotations && this.localAnnotations.byAttachment) || {};
    const ovByAtt = (this.localAnnotations && this.localAnnotations.overrides) || {};
    attKeys.forEach((ak) => {
      const sk = scope.apiPath + ":" + ak;
      if (Array.isArray(byAtt[sk])) localAnns = localAnns.concat(byAtt[sk]);
      if (ovByAtt[sk] && typeof ovByAtt[sk] === "object") {
        Object.assign(mergedOverrides, ovByAtt[sk]);
      }
    });
    const anns = core.mergeAttachmentAnnotations(zAnns, localAnns, mergedOverrides);

    const colPaths = core.buildCollectionPaths(lib.collections || []);
    const colKeys = Array.isArray(d.collections) ? d.collections.map((c) => String(c).toUpperCase()) : [];
    const colNames = colKeys.map((k) => colPaths.get(k) || k);

    const palette = this.getActivePalette();
    const tplCfg = this.getImportTemplatesConfig();
    const matchedTemplate = (opts && opts.templateId)
      ? templateCore.getTemplateById(tplCfg, opts.templateId)
      : templateCore.resolveTemplateForItem(d, tplCfg);
    const activeHighlightMode = this.getActiveHighlightMode(matchedTemplate);
    const childNotes = this.collectChildNotesForItem(lib, keyUp, scope);
    let file = this.findNoteForZoteroKey(keyUp);
    const existing = file ? await this.app.vault.read(file) : "";
    const renderCtx = {
      library: scope,
      attachmentKey: primaryPdf ? primaryPdf.key : "",
      baseFolder: this.settings.literatureFolder || "_Literature_Notes",
      mirrorCollectionTree: Boolean(this.settings.mirrorCollectionTree),
      collectionNames: colNames,
    };
    const renderOpts = {
      template: matchedTemplate,
      highlightMode: activeHighlightMode,
      collectionNames: colNames,
      showSemanticLabels: this.settings.showSemanticLabels,
    };
    let merged = "";
    if (matchedTemplate && matchedTemplate.customTemplateMode && matchedTemplate.customTemplateFile) {
      const tplPath = normalizePath(matchedTemplate.customTemplateFile);
      const tplFile = this.app.vault.getAbstractFileByPath(tplPath);
      if (tplFile instanceof TFile) {
        const tplText = await this.app.vault.read(tplFile);
        merged = templateCore.renderCustomMarkdownTemplate(existing, tplText, d, anns, childNotes, renderCtx, palette, renderOpts);
      }
    }
    if (!merged) {
      merged = templateCore.renderLiteratureNoteWithTemplate(existing, d, anns, childNotes, renderCtx, palette, renderOpts);
    }

    if (file) {
      await this.app.vault.modify(file, merged);
      if (this._recentNotesByKey) this._recentNotesByKey.set(keyUp, { file, syncedAtIso: new Date().toISOString() });
      this.invalidateMatrixCache();
      if (Boolean(opts && opts.revealInDesk) && !Boolean(opts && opts.batch) && this.browserState) {
        const parentRowId = scope.apiPath + ":" + keyUp;
        const litSubId = parentRowId + ":vault:md";
        if (this.browserState.expandedItemIds) this.browserState.expandedItemIds.add(parentRowId);
        this.browserState.selectedItemId = parentRowId;
        this.browserState.selectedSubItemKey = litSubId;
        this._pendingScrollToSubId = litSubId;
      }
      if (core.shouldSyncLiteratureNoteToZotero(this.settings)) {
        this.scheduleLiteratureNoteSyncBack(file, scope.apiPath, keyUp, d);
      }
      if (!quiet) new Notice("Surgically updated Literature Note: " + file.basename);
      if (!skipRefresh) this.refreshWorkspaceViews();
      return file;
    }

    const pathInfo = templateCore.resolveImportTargetPath(d, matchedTemplate, renderCtx);
    const subFolder = this.assertSafeVaultRelativePath(pathInfo.folder, "literature folder");
    let fullPath = this.assertSafeVaultRelativePath(pathInfo.fullPath, "literature note");
    await this.ensureFolder(subFolder);
    const baseName = pathInfo.filename.replace(/\.md$/i, "");
    if (await this.app.vault.adapter.exists(fullPath)) {
      fullPath = this.assertSafeVaultRelativePath(subFolder + "/" + baseName + " (" + keyUp + ").md", "literature note");
    }
    file = await this.app.vault.create(fullPath, merged);
    if (this._recentNotesByKey) this._recentNotesByKey.set(keyUp, { file, syncedAtIso: new Date().toISOString() });
    this.invalidateMatrixCache();
    if (!Boolean(opts && opts.batch) && this.browserState) {
      const parentRowId = scope.apiPath + ":" + keyUp;
      const litSubId = parentRowId + ":vault:md";
      if (this.browserState.expandedItemIds) this.browserState.expandedItemIds.add(parentRowId);
      this.browserState.selectedItemId = parentRowId;
      this.browserState.selectedSubItemKey = litSubId;
      this._pendingScrollToSubId = litSubId;
    }
    if (core.shouldSyncLiteratureNoteToZotero(this.settings)) {
      this.scheduleLiteratureNoteSyncBack(file, scope.apiPath, keyUp, d);
    }
    new Notice("Created Literature Note: " + file.basename);
    if (!skipRefresh) this.refreshWorkspaceViews();
    return file;
  }

  handleVaultFileSyncCandidate(file, eventKind) {
    if (!(file instanceof TFile)) return;
    if (this.settings.enableWriteBackRequests === false) return;
    // Skip temporary/sandbox demo files
    if (/^_(?:Zotero_Desk_Sandbox|QDA_Demo|Dev_Testing\/_tmp_)/i.test(file.path)) return;
    // 1. Check Suite Assets (Visual Books, AI Summaries, Constellation exports) on create
    if (eventKind === "create" && this.settings.syncSuiteAssetsBackToZotero !== false) {
      const assetMeta = core.classifySyncableSuiteAsset(file.path);
      if (assetMeta) {
        setTimeout(() => this.tryQueueSuiteAssetSyncBack(file, assetMeta).catch(() => {}), 800);
      }
    }
    // 2. Check Literature Notes (citekey-named or individual item notes with zotero-key / citekey)
    if (file.extension === "md" && core.shouldSyncLiteratureNoteToZotero(this.settings)) {
      const cache = this.app && this.app.metadataCache ? this.app.metadataCache.getFileCache(file) : null;
      const fm = (cache && cache.frontmatter) || null;
      let zKey = fm && (fm["zotero-key"] || fm.zotero_key || fm.zoteroKey);
      let libScope = String((fm && (fm["zotero-library"] || fm.zotero_library)) || "users/0").trim() || "users/0";
      const litRoot = normalizePath(this.settings.literatureFolder || "_Literature_Notes");
      const inLitFolder = file.path === litRoot || file.path.startsWith(litRoot + "/");
      if (!zKey) {
        const fmCitekey = fm && (fm.citekey || fm["citation-key"] || fm.citationKey);
        const candidateCk = fmCitekey || (inLitFolder ? file.basename.replace(/^@/, "") : "");
        if (candidateCk && candidateCk.length >= 4 && typeof this.getItemByCitekey === "function") {
          const hit = this.getItemByCitekey(candidateCk);
          if (hit && hit.key) {
            zKey = hit.key;
            libScope = hit.libraryScope || libScope;
          }
        }
      }
      if (zKey && /^[A-Za-z0-9]{6,12}$/.test(String(zKey).trim())) {
        const keyUp = String(zKey).trim().toUpperCase();
        // Guard: when a synced Zotero snapshot is loaded, skip synthetic/non-existent keys even inside literatureFolder
        const hasSnapshotItems = this.getIndexedLibraries().some((l) => Array.isArray(l.items) && l.items.length > 0);
        if (hasSnapshotItems) {
          const found = this.findKeyAcrossLibraries(keyUp);
          if (!found) return;
          libScope = found.libraryScope || libScope;
        }
        this.scheduleLiteratureNoteSyncBack(file, libScope, keyUp, null);
      }
    }
  }

  async tryQueueSuiteAssetSyncBack(file, assetMeta) {
    if (!(file instanceof TFile) || !assetMeta) return false;
    const cache = this.app && this.app.metadataCache ? this.app.metadataCache.getFileCache(file) : null;
    const fm = (cache && cache.frontmatter) || null;
    let zKey = fm && (fm["zotero-key"] || fm.zotero_key || fm.zoteroKey || fm.parent_zotero_key);
    let libScope = String((fm && (fm["zotero-library"] || fm.zotero_library)) || "users/0").trim() || "users/0";
    if (!zKey) {
      // Match by citekey or basename against indexed Zotero rows
      const baseLow = file.basename.toLowerCase();
      const rows = this.getSyncMatrixRows();
      const hit = rows.find((r) => {
        const ck = String(r.citekey || "").replace(/^@/, "").toLowerCase();
        return ck.length >= 4 && baseLow.includes(ck);
      });
      if (hit) {
        zKey = hit.key;
        libScope = hit.libraryScope || "users/0";
      }
    }
    if (!zKey) return false;
    const keyUp = String(zKey).trim().toUpperCase();
    const id = libScope + ":asset:" + keyUp + ":" + file.path;
    if (!this.localAnnotations.pendingSuiteAssets || typeof this.localAnnotations.pendingSuiteAssets !== "object") {
      this.localAnnotations.pendingSuiteAssets = {};
    }
    const entry = {
      id,
      libraryScope: libScope,
      parentKey: keyUp,
      vaultPath: file.path,
      title: assetMeta.title,
      prefix: assetMeta.prefix,
      tag: assetMeta.tag,
      dateModified: new Date().toISOString(),
    };
    this.localAnnotations.pendingSuiteAssets[id] = entry;
    await this.saveLocalAnnotations();
    if (this.hasWritableTransport(libScope)) {
      return this.pushSuiteAssetToZotero(entry, { quiet: true });
    }
    return false;
  }

  scheduleLiteratureNoteSyncBack(file, libraryScope, parentKey, itemData) {
    if (!(file instanceof TFile) || !parentKey) return;
    if (!core.shouldSyncLiteratureNoteToZotero(this.settings)) return;
    const keyUp = String(parentKey).trim().toUpperCase();
    const scope = String(libraryScope || "users/0").trim() || "users/0";
    const id = scope + ":litnote:" + keyUp;
    if (!this.localAnnotations.pendingLitNotes || typeof this.localAnnotations.pendingLitNotes !== "object") {
      this.localAnnotations.pendingLitNotes = {};
    }
    const entry = {
      id,
      libraryScope: scope,
      parentKey: keyUp,
      vaultPath: file.path,
      basename: file.basename,
      title: (itemData && itemData.title) || file.basename,
      citekey: (itemData && core.resolveCitationKey(itemData)) || "",
      dateModified: new Date().toISOString(),
    };
    this.localAnnotations.pendingLitNotes[id] = entry;
    this.updateStatusBar();
    if (!this._litNoteSyncTimers) this._litNoteSyncTimers = new Map();
    const prev = this._litNoteSyncTimers.get(id);
    if (prev) clearTimeout(prev);
    const t = setTimeout(async () => {
      if (this._litNoteSyncTimers) this._litNoteSyncTimers.delete(id);
      await this.saveLocalAnnotations();
      if (this.hasWritableTransport(scope)) {
        await this.pushLiteratureNoteToZotero(entry, { quiet: true }).catch(() => {});
      }
    }, 1800);
    this._litNoteSyncTimers.set(id, t);
  }

  async pushLiteratureNoteToZotero(entry, opts) {
    const quiet = Boolean(opts && opts.quiet);
    if (!entry || !entry.parentKey || !entry.vaultPath) return false;
    if (!core.shouldSyncLiteratureNoteToZotero(this.settings)) {
      if (this.localAnnotations.pendingLitNotes && this.localAnnotations.pendingLitNotes[entry.id]) {
        delete this.localAnnotations.pendingLitNotes[entry.id];
        await this.saveLocalAnnotations();
      }
      return false;
    }
    const mode = String(this.settings.syncLiteratureNoteMode || "link-and-note").toLowerCase();
    const file = this.app.vault.getAbstractFileByPath(entry.vaultPath);
    if (!(file instanceof TFile)) {
      if (this.localAnnotations.pendingLitNotes && this.localAnnotations.pendingLitNotes[entry.id]) {
        delete this.localAnnotations.pendingLitNotes[entry.id];
        await this.saveLocalAnnotations();
      }
      return false;
    }
    const vaultName = typeof this.app.vault.getName === "function" ? this.app.vault.getName() : "";
    const openUrl = core.buildObsidianNoteOpenUrl(vaultName, file.path);
    const linkTitle = "Obsidian Literature Note — " + file.basename;
    let pushedAny = false;
    let lastFail = null;
    const runWriteForScope = async (targetScope) => {
      const linkRes = await this.callLocalWriteBridge({
        action: "upsert-obsidian-link",
        libraryScope: targetScope,
        parentKey: entry.parentKey,
        url: openUrl,
        title: linkTitle,
        dedupePrefix: "Obsidian Literature Note — ",
        tags: ["obsidian-literature-note", "zotero-desk-sync"],
      });
      if (!linkRes.ok) return { ok: false, res: linkRes, action: "upsert-obsidian-link" };
      if (mode === "link-and-note") {
        const mdText = await this.app.vault.read(file);
        const syncHtml = core.convertObsidianLitNoteToZoteroSyncHtml(mdText, {
          obsidianPath: file.path,
          openUrl,
          title: file.basename,
          palette: this.getActivePalette(),
        });
        const noteRes = await this.callLocalWriteBridge({
          action: "upsert-note",
          libraryScope: targetScope,
          parentKey: entry.parentKey,
          obsidianPath: file.path,
          html: syncHtml,
          tags: ["obsidian-literature-note", "zotero-desk-sync"],
        });
        if (!noteRes.ok) return { ok: false, res: noteRes, action: "upsert-note" };
      }
      return { ok: true };
    };

    if (this.zoteroWriteBridgeOnline) {
      const initialScope = entry.libraryScope || "users/0";
      let attempt = await runWriteForScope(initialScope);
      // Smart Self-Heal: if 404 Parent not found, check if the item moved to another Zotero library scope!
      if (!attempt.ok && attempt.res && attempt.res.selfHealable === "relocate_scope") {
        const relocated = this.findKeyAcrossLibraries(entry.parentKey, initialScope);
        if (relocated && relocated.libraryScope && relocated.libraryScope !== initialScope) {
          const retryAttempt = await runWriteForScope(relocated.libraryScope);
          if (retryAttempt.ok) {
            entry.libraryScope = relocated.libraryScope;
            attempt = retryAttempt;
          }
        }
      }
      if (attempt.ok) {
        pushedAny = true;
      } else if (attempt.res) {
        lastFail = Object.assign({ action: attempt.action || "upsert-obsidian-link" }, attempt.res);
      }
    } else if (this.getApiKey() && this.resolveWebApiScope(entry.libraryScope)) {
      const webScope = this.resolveWebApiScope(entry.libraryScope);
      const url = core.buildWebApiUrl(webScope, "items", null);
      const payloads = [{
        itemType: "attachment",
        parentItem: entry.parentKey,
        linkMode: "linked_url",
        title: linkTitle,
        url: openUrl,
        tags: [{ tag: "obsidian-literature-note" }, { tag: "zotero-desk-sync" }],
      }];
      if (mode === "link-and-note") {
        const mdText = await this.app.vault.read(file);
        payloads.push({
          itemType: "note",
          parentItem: entry.parentKey,
          note: core.convertObsidianLitNoteToZoteroSyncHtml(mdText, {
            obsidianPath: file.path,
            openUrl,
            title: file.basename,
            palette: this.getActivePalette(),
          }),
          tags: [{ tag: "obsidian-literature-note" }, { tag: "zotero-desk-sync" }],
        });
      }
      const res = await httpRequest({
        url,
        method: "POST",
        headers: core.getWebHeaders(this.getApiKey()),
        contentType: "application/json",
        body: JSON.stringify(payloads),
      });
      if (res.status >= 200 && res.status < 300) {
        pushedAny = true;
      } else {
        lastFail = Object.assign({ action: "web-upsert-litnote" }, core.classifySyncWriteOutcome(res));
      }
    }

    if (pushedAny) {
      delete entry._syncError;
      if (this.localAnnotations.pendingLitNotes && this.localAnnotations.pendingLitNotes[entry.id]) {
        delete this.localAnnotations.pendingLitNotes[entry.id];
        await this.saveLocalAnnotations();
      }
      this.updateStatusBar();
      if (!quiet) new Notice("Synced Literature Note to Zotero: " + file.basename);
      return true;
    }
    if (lastFail && !lastFail.retryable) {
      const suggestion = lastFail.category === "not_found" ? this.findSuggestedZoteroItemForFile(file) : null;
      this.stampSyncErrorOnTarget(entry, lastFail, suggestion);
      await this.saveLocalAnnotations();
      this.updateStatusBar();
    }
    return false;
  }

  async pushSuiteAssetToZotero(entry, opts) {
    const quiet = Boolean(opts && opts.quiet);
    if (!entry || !entry.parentKey || !entry.vaultPath) return false;
    if (this.settings.enableWriteBackRequests === false || this.settings.syncSuiteAssetsBackToZotero === false) return false;
    const vaultName = typeof this.app.vault.getName === "function" ? this.app.vault.getName() : "";
    const openUrl = core.buildObsidianNoteOpenUrl(vaultName, entry.vaultPath);
    let ok = false;
    let lastFail = null;
    if (this.zoteroWriteBridgeOnline) {
      const initialScope = entry.libraryScope || "users/0";
      let res = await this.callLocalWriteBridge({
        action: "upsert-obsidian-link",
        libraryScope: initialScope,
        parentKey: entry.parentKey,
        url: openUrl,
        title: entry.title || "Aporia Atelier Asset",
        dedupePrefix: entry.prefix || "",
        tags: [entry.tag || "aporia-atelier-asset", "zotero-desk-sync"],
      });
      if (!res.ok && res.selfHealable === "relocate_scope") {
        const relocated = this.findKeyAcrossLibraries(entry.parentKey, initialScope);
        if (relocated && relocated.libraryScope && relocated.libraryScope !== initialScope) {
          const retryRes = await this.callLocalWriteBridge({
            action: "upsert-obsidian-link",
            libraryScope: relocated.libraryScope,
            parentKey: entry.parentKey,
            url: openUrl,
            title: entry.title || "Aporia Atelier Asset",
            dedupePrefix: entry.prefix || "",
            tags: [entry.tag || "aporia-atelier-asset", "zotero-desk-sync"],
          });
          if (retryRes.ok) {
            entry.libraryScope = relocated.libraryScope;
            res = retryRes;
          }
        }
      }
      ok = Boolean(res && res.ok);
      if (!ok) lastFail = Object.assign({ action: "upsert-obsidian-link" }, res);
    } else if (this.getApiKey() && this.resolveWebApiScope(entry.libraryScope)) {
      const webScope = this.resolveWebApiScope(entry.libraryScope);
      const url = core.buildWebApiUrl(webScope, "items", null);
      const res = await httpRequest({
        url,
        method: "POST",
        headers: core.getWebHeaders(this.getApiKey()),
        contentType: "application/json",
        body: JSON.stringify([{
          itemType: "attachment",
          parentItem: entry.parentKey,
          linkMode: "linked_url",
          title: entry.title || "Aporia Atelier Asset",
          url: openUrl,
          tags: [{ tag: entry.tag || "aporia-atelier-asset" }, { tag: "zotero-desk-sync" }],
        }]),
      });
      ok = res.status >= 200 && res.status < 300;
      if (!ok) lastFail = Object.assign({ action: "web-upsert-asset" }, core.classifySyncWriteOutcome(res));
    }
    if (ok) {
      delete entry._syncError;
      if (this.localAnnotations.pendingSuiteAssets && this.localAnnotations.pendingSuiteAssets[entry.id]) {
        delete this.localAnnotations.pendingSuiteAssets[entry.id];
        await this.saveLocalAnnotations();
      }
      this.updateStatusBar();
      if (!quiet) new Notice("Linked suite asset in Zotero: " + (entry.title || entry.vaultPath));
      return true;
    }
    if (lastFail && !lastFail.retryable) {
      this.stampSyncErrorOnTarget(entry, lastFail, null);
      await this.saveLocalAnnotations();
      this.updateStatusBar();
    }
    return false;
  }

  // ── UI Launchers & Editor Helpers ──────────────────────────────────────

  getImportTemplatesConfig() {
    const cfg = templateCore.normalizeImportTemplatesConfig(this.settings && this.settings.importTemplatesConfig);
    if (this.settings && this.settings.highlightImportMode) {
      cfg.globalHighlightMode = templateCore.normalizeHighlightMode(this.settings.highlightImportMode);
    }
    return cfg;
  }

  async saveImportTemplatesConfig(cfg) {
    const norm = templateCore.normalizeImportTemplatesConfig(cfg);
    this.settings.importTemplatesConfig = norm;
    this.settings.highlightImportMode = norm.globalHighlightMode;
    await this.saveSettings();
    return norm;
  }

  getActiveHighlightMode(template) {
    if (template && template.highlightMode) return templateCore.normalizeHighlightMode(template.highlightMode);
    if (this.settings && this.settings.highlightImportMode) return templateCore.normalizeHighlightMode(this.settings.highlightImportMode);
    const cfg = this.getImportTemplatesConfig();
    return cfg.globalHighlightMode || "notetaker";
  }

  collectChildNotesForItem(lib, itemKey, scope) {
    const items = (lib && Array.isArray(lib.items)) ? lib.items : [];
    const keyUp = String(itemKey || "").toUpperCase();
    const noteOverrides = (this.localAnnotations && this.localAnnotations.noteOverrides) || {};
    const pendingLocal = core.collectPendingLocalChildNotes(noteOverrides, scope.apiPath, keyUp);
    const seenKeys = new Set();
    const out = [];
    const pushIfNotLitMirror = (d) => {
      if (!d || d.itemType !== "note" || String(d.parentItem || "").toUpperCase() !== keyUp) return;
      const nk = String(d.key || "").toUpperCase();
      if (!nk || seenKeys.has(nk)) return;
      const tagsList = (Array.isArray(d.tags) ? d.tags : [])
        .map((t) => String((t && t.tag) || t || "").trim().toLowerCase());
      const noteId = scope.apiPath + ":note:" + nk;
      const ov = noteOverrides[noteId] || null;
      const rawHtml = (ov && typeof ov.html === "string") ? ov.html : (d.note || "");
      if (tagsList.includes("obsidian-literature-note") || /\bdata-obsidian-path\s*=/i.test(rawHtml)) {
        return;
      }
      seenKeys.add(nk);
      out.push({
        key: nk,
        id: noteId,
        rawHtml,
        fullText: core.stripNoteHtmlToText(rawHtml),
        selectUri: core.buildZoteroUri("select", scope, nk),
      });
    };
    for (let i = 0; i < items.length; i++) {
      pushIfNotLitMirror((items[i] && items[i].data) || items[i] || {});
    }
    for (let pi = 0; pi < pendingLocal.length; pi++) {
      pushIfNotLitMirror(pendingLocal[pi]);
    }
    return out;
  }

  openLiteratureNoteTemplateMenu(ev, item, anchorEl, onRefresh) {
    if (typeof Menu !== "function") return;
    const menu = new Menu();
    const tplCfg = this.getImportTemplatesConfig();
    const allTpls = templateCore.getAllTemplates(tplCfg);
    const activeId = tplCfg.activeTemplateId;
    if (item && item.key) {
      const noteFile = item.notePath ? this.app.vault.getAbstractFileByPath(item.notePath) : null;
      if (noteFile instanceof TFile) {
        menu.addItem((mi) => mi.setTitle("Open Literature Note (New Tab)").setIcon("file-text").onClick(() => this.openFileInObsidianPane(noteFile, "tab", anchorEl)));
        menu.addItem((mi) => mi.setTitle("Reveal Under Article in Zotero Desk").setIcon("corner-down-right").onClick(() => {
          if (this.browserState) {
            if (this.browserState.expandedItemIds) this.browserState.expandedItemIds.add(item.id);
            this.browserState.selectedItemId = item.id;
            this.browserState.selectedSubItemKey = item.id + ":vault:md";
            this._pendingScrollToSubId = item.id + ":vault:md";
          }
          this.refreshWorkspaceViews();
        }));
        menu.addSeparator();
      }
      menu.addItem((mi) =>
        mi
          .setTitle(item.notePath ? "Re-sync with Active / Matched Template" : "Create with Active / Matched Template")
          .setIcon(item.notePath ? "refresh-cw" : "file-plus")
          .onClick(async () => {
            await this.syncItem(item.libraryScope, item.key, { revealInDesk: true });
            if (onRefresh) onRefresh();
          })
      );
      menu.addSeparator();
      for (let i = 0; i < allTpls.length; i++) {
        const tpl = allTpls[i];
        const prefix = tpl.id === activeId ? "★ " : "";
        const verb = item.notePath ? "Re-sync with \"" : "Create with \"";
        menu.addItem((mi) =>
          mi
            .setTitle(prefix + verb + tpl.name + "\"")
            .setIcon("layout-template")
            .onClick(async () => {
              await this.syncItem(item.libraryScope, item.key, { templateId: tpl.id, revealInDesk: true });
              if (onRefresh) onRefresh();
            })
        );
      }
      menu.addSeparator();
    } else {
      for (let i = 0; i < allTpls.length; i++) {
        const tpl = allTpls[i];
        menu.addItem((mi) => {
          mi.setTitle((tpl.id === activeId ? "★ " : "") + "Set Active Template: " + tpl.name).setIcon("layout-template");
          if (typeof mi.setChecked === "function") mi.setChecked(tpl.id === activeId);
          mi.onClick(async () => {
            const next = this.getImportTemplatesConfig();
            next.activeTemplateId = tpl.id;
            await this.saveImportTemplatesConfig(next);
            new Notice("Active Literature Note template: " + tpl.name);
            if (onRefresh) onRefresh();
          });
        });
      }
      menu.addSeparator();
    }
    menu.addItem((mi) =>
      mi
        .setTitle("Open Visual Import Template Studio…")
        .setIcon("sliders-horizontal")
        .onClick(() => this.openTemplateStudioModal(anchorEl))
    );
    this.showMenu(menu, ev, anchorEl);
  }

  openChildNoteTemplateMenu(ev, item, anchorEl, onRefresh) {
    if (typeof Menu !== "function") return;
    const menu = new Menu();
    if (!item || !item.key) {
      menu.addItem((mi) => mi.setTitle("Select a library item first").setDisabled(true));
      this.showMenu(menu, ev, anchorEl);
      return;
    }
    const editable = this.isLibraryScopeEditable(item.libraryScope);
    if (!editable) {
      menu.addItem((mi) => mi.setTitle("Read-only group library — cannot add child notes").setIcon("lock").setDisabled(true));
      this.showMenu(menu, ev, anchorEl);
      return;
    }
    const presets = templateCore.CHILD_NOTE_PRESETS || [];
    for (let i = 0; i < presets.length; i++) {
      const pr = presets[i];
      menu.addItem((mi) =>
        mi
          .setTitle("+ " + pr.name)
          .setIcon(pr.id === "blank" ? "sticky-note" : "layout-template")
          .onClick(async () => {
            await this.createChildNoteForItem(item.libraryScope, item.key, {
              childTemplateId: pr.id,
              sourceEl: anchorEl,
            });
            if (onRefresh) onRefresh();
          })
      );
    }
    menu.addSeparator();
    menu.addItem((mi) =>
      mi
        .setTitle("+ Blank Item Note (Open in New Tab)")
        .setIcon("file-plus")
        .onClick(async () => {
          const res = await this.createChildNoteForItem(item.libraryScope, item.key, {
            openInInspector: false,
            sourceEl: anchorEl,
          });
          if (res && res.noteId) {
            const noteRec = this.getAllZoteroNotes().find((n) => n.id === res.noteId) || {
              id: res.noteId,
              key: res.key,
              libraryScope: item.libraryScope,
              parentItemId: item.id,
              title: "Zotero Note",
            };
            await this.openZoteroNoteInPane(noteRec, "tab", anchorEl);
          }
          if (onRefresh) onRefresh();
        })
    );
    menu.addSeparator();
    menu.addItem((mi) =>
      mi
        .setTitle("Open Visual Import Template Studio…")
        .setIcon("sliders-horizontal")
        .onClick(() => this.openTemplateStudioModal(anchorEl))
    );
    this.showMenu(menu, ev, anchorEl);
  }

  openTemplateStudioModal(sourceEl) {
    const modal = new TemplateStudioModal(this.app, this);
    return this.openModalInWindow(modal, sourceEl);
  }

  openQuickGuideModal(sourceEl, initialTab) {
    const modal = new ZoteroDeskQuickGuideModal(this.app, this, sourceEl, initialTab);
    return openModalInHostDoc(modal, sourceEl);
  }

  openSyncSettingsModal(sourceEl) {
    const modal = new ZoteroSyncSettingsModal(this.app, this, sourceEl);
    return this.openModalInWindow(modal, sourceEl);
  }

  revealLeafWithWindowFocus(leaf, sourceEl, label) {
    if (!leaf) return;
    this.app.workspace.revealLeaf(leaf);
    const targetDoc =
      (leaf.view && leaf.view.containerEl && leaf.view.containerEl.ownerDocument) ||
      (leaf.containerEl && leaf.containerEl.ownerDocument) ||
      null;
    const targetWin = targetDoc && targetDoc.defaultView ? targetDoc.defaultView : null;
    if (targetWin && typeof targetWin.focus === "function") {
      try { targetWin.focus(); } catch (_err) {}
    }
    const sourceDoc = sourceEl ? getSafeDoc(sourceEl) : null;
    if (sourceDoc && targetDoc && sourceDoc !== targetDoc && typeof showWindowAwareNotice === "function") {
      showWindowAwareNotice(`${label || "View"} focused in its open window.`, sourceEl, 2400);
    }
  }

  async openCommandCenter(tabId, hygieneCategory, sourceEl) {
    const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
    const leaf = existing || this.app.workspace.getLeaf("tab");
    await leaf.setViewState({ type: VIEW_TYPE, active: true });
    this.revealLeafWithWindowFocus(leaf, sourceEl, "Zotero Desk");
    if (tabId && leaf.view && typeof leaf.view.setTab === "function") {
      leaf.view.setTab(tabId, hygieneCategory);
    }
  }

  async openSentinelSidebar(sourceEl) {
    const ws = this.app.workspace;
    const rightSplit = ws.rightSplit;
    const existing = ws.getLeavesOfType(SENTINEL_SIDEBAR_VIEW_TYPE)[0];
    let leaf = existing || null;
    if (!leaf) {
      const tabsGroup = this.findSidebarTabGroup(rightSplit);
      if (tabsGroup && typeof ws.createLeafInParent === "function") {
        leaf = ws.createLeafInParent(tabsGroup, tabsGroup.children.length);
      } else {
        leaf = ws.getRightLeaf(false);
      }
    }
    if (!leaf) return;
    if (rightSplit && rightSplit.collapsed && typeof rightSplit.expand === "function") rightSplit.expand();
    await leaf.setViewState({ type: SENTINEL_SIDEBAR_VIEW_TYPE, active: true });
    this.revealLeafWithWindowFocus(leaf, sourceEl, "Library Sentinel");
    if (leaf.view && typeof leaf.view.render === "function") leaf.view.render();
  }

  isCollectionsDockedInSidebar() {
    return this.app.workspace.getLeavesOfType(COLLECTIONS_VIEW_TYPE).length > 0;
  }

  isInspectorDockedInSidebar() {
    return this.app.workspace.getLeavesOfType(INSPECTOR_VIEW_TYPE).length > 0;
  }

  findSidebarTabGroup(splitRoot) {
    if (!splitRoot || typeof splitRoot !== "object") return null;
    if (splitRoot.type === "tabs" && Array.isArray(splitRoot.children)) return splitRoot;
    if (Array.isArray(splitRoot.children)) {
      for (let i = 0; i < splitRoot.children.length; i++) {
        const hit = this.findSidebarTabGroup(splitRoot.children[i]);
        if (hit) return hit;
      }
    }
    return null;
  }

  async dockCollectionsToLeftSidebar() {
    const ws = this.app.workspace;
    const leftSplit = ws.leftSplit;
    const allExisting = ws.getLeavesOfType(COLLECTIONS_VIEW_TYPE) || [];
    let leaf = allExisting.find((l) => l && (!leftSplit || (typeof l.getRoot === "function" && l.getRoot() === leftSplit))) || null;
    if (!leaf) {
      allExisting.forEach((l) => { if (l && typeof l.detach === "function") l.detach(); });
      const tabsGroup = this.findSidebarTabGroup(leftSplit);
      if (tabsGroup && typeof ws.createLeafInParent === "function") {
        leaf = ws.createLeafInParent(tabsGroup, tabsGroup.children.length);
      } else {
        leaf = ws.getLeftLeaf(false);
      }
    }
    if (!leaf) return;
    if (leftSplit && leftSplit.collapsed && typeof leftSplit.expand === "function") leftSplit.expand();
    await leaf.setViewState({ type: COLLECTIONS_VIEW_TYPE, active: true });
    ws.revealLeaf(leaf);
    this.refreshSyncViews();
  }

  undockCollectionsToInline() {
    const leaves = (this.app.workspace.getLeavesOfType(COLLECTIONS_VIEW_TYPE) || []).slice();
    for (let i = 0; i < leaves.length; i++) {
      if (leaves[i] && typeof leaves[i].detach === "function") leaves[i].detach();
    }
    this.settings.leftPaneCollapsed = false;
    this.saveSettings().catch(() => {});
    this.refreshSyncViews();
  }

  async dockInspectorToRightSidebar() {
    const ws = this.app.workspace;
    const rightSplit = ws.rightSplit;
    const allExisting = ws.getLeavesOfType(INSPECTOR_VIEW_TYPE) || [];
    let leaf = allExisting.find((l) => l && (!rightSplit || (typeof l.getRoot === "function" && l.getRoot() === rightSplit))) || null;
    if (!leaf) {
      // Detach only stray Inspector leaves outside rightSplit — never touch sibling right-sidebar tabs
      allExisting.forEach((l) => { if (l && typeof l.detach === "function") l.detach(); });
      if (typeof ws.createLeafBySplit === "function") {
        const provLeaves = ws.getLeavesOfType("citation-provenance-audit") || [];
        const provInRight = provLeaves.find((l) => l && (!rightSplit || (typeof l.getRoot === "function" && l.getRoot() === rightSplit)));
        if (provInRight) {
          leaf = ws.createLeafBySplit(provInRight, "horizontal", false);
        }
      }
      if (!leaf) {
        const tabsGroup = this.findSidebarTabGroup(rightSplit);
        if (tabsGroup && typeof ws.createLeafInParent === "function") {
          leaf = ws.createLeafInParent(tabsGroup, tabsGroup.children.length);
        } else {
          leaf = ws.getRightLeaf(false);
        }
      }
    }
    if (!leaf) return;
    if (rightSplit && rightSplit.collapsed && typeof rightSplit.expand === "function") rightSplit.expand();
    await leaf.setViewState({ type: INSPECTOR_VIEW_TYPE, active: true });
    ws.revealLeaf(leaf);
    this.refreshSyncViews();
  }

  undockInspectorToInline() {
    const leaves = (this.app.workspace.getLeavesOfType(INSPECTOR_VIEW_TYPE) || []).slice();
    for (let i = 0; i < leaves.length; i++) {
      if (leaves[i] && typeof leaves[i].detach === "function") leaves[i].detach();
    }
    this.settings.rightPaneCollapsed = false;
    this.saveSettings().catch(() => {});
    this.refreshSyncViews();
  }

  isPdfAnnotationsDockedInSidebar() {
    return this.app.workspace.getLeavesOfType(PDF_ANNOTATIONS_VIEW_TYPE).length > 0;
  }

  getActivePdfReaderView() {
    const active = this.app.workspace.getActiveViewOfType(ZoteroPdfReaderView);
    if (active) return active;
    const last = this.lastActivePdfLeaf;
    if (last && last.view instanceof ZoteroPdfReaderView && last.view.containerEl && last.view.containerEl.isConnected) {
      return last.view;
    }
    const first = this.app.workspace.getLeavesOfType(PDF_VIEW_TYPE)[0];
    return first && first.view instanceof ZoteroPdfReaderView ? first.view : null;
  }

  selectSidebarTabSilent(leaf) {
    if (!leaf || !leaf.parent || typeof leaf.parent.selectTab !== "function") return false;
    const leftSplit = this.app.workspace.leftSplit;
    if (leftSplit && leftSplit.collapsed) return false;
    if (typeof leaf.parent.currentTab === "number" && leaf.parent.children && leaf.parent.children[leaf.parent.currentTab] === leaf) {
      return true;
    }
    try {
      leaf.parent.selectTab(leaf);
      return true;
    } catch (_err) {
      return false;
    }
  }

  selectPdfAnnotationsSidebarTab() {
    const annLeaf = this.app.workspace.getLeavesOfType(PDF_ANNOTATIONS_VIEW_TYPE)[0];
    if (!annLeaf) return false;
    return this.selectSidebarTabSilent(annLeaf);
  }

  async dockPdfAnnotationsToLeftSidebar() {
    const existing = this.app.workspace.getLeavesOfType(PDF_ANNOTATIONS_VIEW_TYPE)[0];
    const leaf = existing || this.app.workspace.getLeftLeaf(false);
    if (!leaf) return;
    await leaf.setViewState({ type: PDF_ANNOTATIONS_VIEW_TYPE, active: true });
    if (typeof leaf.updateHeader === "function") {
      try { leaf.updateHeader(); } catch (_err) {}
    }
    this.app.workspace.revealLeaf(leaf);
    this.refreshPdfReaderLayout();
    this.refreshPdfAnnotationsSidebarViews();
  }

  undockPdfAnnotationsToInline() {
    this.app.workspace.detachLeavesOfType(PDF_ANNOTATIONS_VIEW_TYPE);
    this.settings.pdfReaderSidebarOpen = true;
    this.saveSettings().catch(() => {});
    this.refreshPdfReaderLayout();
  }

  refreshPdfAnnotationsSidebarViews() {
    if (this._refreshingViews) return;
    this._refreshingViews = true;
    try {
      const leaves = this.app.workspace.getLeavesOfType(PDF_ANNOTATIONS_VIEW_TYPE);
      for (let i = 0; i < leaves.length; i++) {
        if (leaves[i].view && typeof leaves[i].view.render === "function") leaves[i].view.render();
      }
    } finally {
      this._refreshingViews = false;
    }
  }

  refreshPdfReaderLayout() {
    const leaves = this.app.workspace.getLeavesOfType(PDF_VIEW_TYPE);
    for (let i = 0; i < leaves.length; i++) {
      const v = leaves[i].view;
      if (!v) continue;
      if (typeof v.syncSidebarVisibility === "function") v.syncSidebarVisibility();
      if (typeof v.renderSidebar === "function") v.renderSidebar();
    }
  }

  getActiveInspectorItem() {
    const allRows = this.getSyncMatrixRows();
    if (!allRows.length) return null;
    const id = this.browserState && this.browserState.selectedItemId;
    if (id) {
      const hit = allRows.find((r) => r.id === id);
      if (hit) return hit;
    }
    return allRows[0] || null;
  }

  syncActiveItemFromMarkdownLeaf() {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view || !view.file) return;
    const fm = this.app.metadataCache.getFileCache(view.file)?.frontmatter;
    const zKey = fm && (fm["zotero-key"] || fm.zotero_key || fm.zoteroKey);
    if (!zKey) return;
    const keyUp = String(zKey).toUpperCase();
    const libPath = String(fm["zotero-library"] || (fm["zotero-group-id"] ? "groups/" + fm["zotero-group-id"] : ""));
    const allRows = this.getSyncMatrixRows();
    const match = allRows.find((r) => r.key === keyUp && (!libPath || r.libraryScope === libPath))
      || allRows.find((r) => r.key === keyUp);
    if (match && this.browserState.selectedItemId !== match.id) {
      this.browserState.selectedItemId = match.id;
      this.refreshInspectorViews();
    }
  }

  refreshSyncViews() {
    if (this._unloaded || this._refreshingViews) return;
    this._refreshingViews = true;
    try {
      const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE);
      for (let i = 0; i < leaves.length; i++) {
        if (leaves[i].view && typeof leaves[i].view.render === "function") leaves[i].view.render();
      }
    } finally {
      this._refreshingViews = false;
    }
    this.updateStatusBar();
  }

  refreshInspectorViews() {
    if (this._unloaded || this._refreshingViews) return;
    this._refreshingViews = true;
    try {
      const leaves = this.app.workspace.getLeavesOfType(INSPECTOR_VIEW_TYPE);
      for (let i = 0; i < leaves.length; i++) {
        if (leaves[i].view && typeof leaves[i].view.render === "function") leaves[i].view.render();
      }
    } finally {
      this._refreshingViews = false;
    }
  }

  showNotice(message, timeout, sourceEl) {
    const msg = String(message || "");
    const ms = Number(timeout) > 0 ? Number(timeout) : 3500;
    const targetDoc = getSafeDoc(sourceEl);
    const actDoc = typeof activeDocument !== "undefined" ? activeDocument : (typeof document !== "undefined" ? document : null);
    if (!targetDoc || !actDoc || targetDoc === actDoc) {
      return new Notice(msg, ms);
    }
    let container = targetDoc.querySelector(".notice-container");
    if (!container && targetDoc.body) {
      container = targetDoc.body.createDiv({ cls: "notice-container" });
    }
    if (!container) return new Notice(msg, ms);
    const noticeWrap = container.createDiv({ cls: "notice" });
    noticeWrap.createDiv({ cls: "notice-message", text: msg });
    const removeNow = () => {
      if (noticeWrap.isConnected) {
        try { noticeWrap.remove(); } catch (_err) {}
      }
    };
    noticeWrap.addEventListener("click", removeNow);
    const win = targetDoc.defaultView || (typeof window !== "undefined" ? window : null);
    const setT = win && typeof win.setTimeout === "function" ? win.setTimeout.bind(win) : setTimeout;
    setT(removeNow, ms);
    return { noticeEl: noticeWrap, hide: removeNow };
  }

  scheduleWorkspaceRefresh() {
    this._refreshSeq = (this._refreshSeq || 0) + 1;
    const seq = this._refreshSeq;
    const win = typeof activeWindow !== "undefined" ? activeWindow : (typeof window !== "undefined" ? window : null);
    const raf = win && typeof win.requestAnimationFrame === "function" ? win.requestAnimationFrame.bind(win) : null;
    if (this._refreshRafId && win && typeof win.cancelAnimationFrame === "function") {
      try { win.cancelAnimationFrame(this._refreshRafId); } catch (_err) {}
    }
    if (raf) {
      this._refreshRafId = raf(() => {
        this._refreshRafId = 0;
        if (seq !== this._refreshSeq) return;
        this.refreshWorkspaceViews();
      });
    } else {
      setTimeout(() => {
        if (seq !== this._refreshSeq) return;
        this.refreshWorkspaceViews();
      }, 0);
    }
  }

  getDuplicateItemIds(libScope) {
    if (!this._dupIdsCache || this._dupIdsCache.snapRef !== this.snapshot) {
      const byScope = new Map();
      const allDup = new Set();
      const rows = this.getSyncMatrixRows();
      const report = sentinel.auditLibraryHygiene(rows);
      const addGroupList = (groups) => {
        for (let i = 0; i < (groups || []).length; i++) {
          const items = groups[i].items || [];
          for (let j = 0; j < items.length; j++) {
            const it = items[j];
            if (!it || !it.id) continue;
            allDup.add(it.id);
            const sc = it.libraryScope || "users/0";
            if (!byScope.has(sc)) byScope.set(sc, new Set());
            byScope.get(sc).add(it.id);
          }
        }
      };
      addGroupList(report.duplicateDois);
      addGroupList(report.duplicateTitleYears);
      byScope.set("__all__", allDup);
      this._dupIdsCache = { snapRef: this.snapshot, byScope };
    }
    if (!libScope) return this._dupIdsCache.byScope.get("__all__") || new Set();
    return this._dupIdsCache.byScope.get(libScope) || new Set();
  }

  async ensureSavedSearchKeys(libScope, searchKey) {
    const libs = this.snapshot && Array.isArray(this.snapshot.libraries) ? this.snapshot.libraries : [];
    const lib = libs.find((l) => l.apiPath === libScope);
    if (!lib || !Array.isArray(lib.savedSearches)) return;
    const ss = lib.savedSearches.find((x) => x && x.key === searchKey);
    if (!ss) return;
    try {
      const url = core.buildLocalApiUrl(lib, "searches/" + searchKey + "/items", { format: "keys" }, { port: this.settings.localPort });
      const res = await requestUrl({ url, headers: core.getLocalHeaders() });
      if (res.status === 200 && typeof res.text === "string") {
        ss.topKeys = core.mapSavedSearchKeysToTopItems(res.text, lib.items || []);
        await this.saveIndexCache();
      }
    } catch (_err) {}
  }

  pickInspectorVisualPreviewTarget(item, activeSubKey) {
    if (!item) return null;
    const children = Array.isArray(item.children) ? item.children : [];
    if (activeSubKey) {
      const sub = children.find((c) => c && c.id === activeSubKey);
      if (sub && sub.subType !== "note") {
        const bk = sub.badge && sub.badge.kind;
        if (bk === "svg" || bk === "pdf" || bk === "html" || bk === "excal") {
          return {
            kind: bk,
            badgeLabel: sub.badge ? sub.badge.label : bk.toUpperCase(),
            libraryScope: sub.libraryScope || item.libraryScope,
            attachmentKey: sub.attachmentKey || "",
            parentKey: item.key,
            vaultPath: sub.vaultPath || "",
            filename: sub.filename || "",
            title: sub.label || item.title,
            openUrl: sub.openUrl || "",
            selectUri: sub.selectUri || item.selectUri,
            isVisualBook: Boolean(core.isVisualBookAttachment({ filename: sub.filename, title: sub.label, path: sub.vaultPath })),
            fallbackSvg: bk === "excal" ? (item.svgPath ? { kind: "svg", vaultPath: item.svgPath } : children.find((c) => c.badge && c.badge.kind === "svg")) : null,
            fallbackVbPdf: bk === "excal" ? children.find((c) => c.badge && c.badge.kind === "pdf" && core.isVisualBookAttachment(c)) : null,
          };
        }
      }
    }
    const svgChild = children.find((c) => c && c.badge && c.badge.kind === "svg");
    if (svgChild || item.svgPath) {
      return {
        kind: "svg",
        badgeLabel: "SVG",
        libraryScope: (svgChild && svgChild.libraryScope) || item.libraryScope,
        attachmentKey: (svgChild && svgChild.attachmentKey) || "",
        parentKey: item.key,
        vaultPath: (svgChild && svgChild.vaultPath) || item.svgPath || "",
        filename: (svgChild && svgChild.filename) || "",
        title: (svgChild && svgChild.label) || item.title,
        openUrl: (svgChild && svgChild.openUrl) || item.zoteroSvgUri || "",
        selectUri: (svgChild && svgChild.selectUri) || item.selectUri,
        isVisualBook: true,
      };
    }
    const vbPdf = children.find((c) => c && c.badge && c.badge.kind === "pdf" && core.isVisualBookAttachment(c));
    if (vbPdf) {
      return {
        kind: "pdf",
        badgeLabel: "VB PDF",
        libraryScope: vbPdf.libraryScope || item.libraryScope,
        attachmentKey: vbPdf.attachmentKey || "",
        parentKey: item.key,
        vaultPath: vbPdf.vaultPath || "",
        filename: vbPdf.filename || "",
        title: vbPdf.label || item.title,
        openUrl: vbPdf.openUrl || "",
        selectUri: vbPdf.selectUri || item.selectUri,
        isVisualBook: true,
      };
    }
    if (item.hasPdf && item.primaryPdf) {
      return {
        kind: "pdf",
        badgeLabel: "PDF",
        libraryScope: item.libraryScope,
        attachmentKey: item.primaryPdf.key || "",
        parentKey: item.key,
        vaultPath: "",
        filename: item.primaryPdf.filename || "",
        title: item.title,
        openUrl: item.pdfUri || "",
        selectUri: item.selectUri,
        isVisualBook: Boolean(core.isVisualBookAttachment(item.primaryPdf)),
      };
    }
    if (item.excalPath) {
      return {
        kind: "excal",
        badgeLabel: "EXCAL",
        libraryScope: item.libraryScope,
        parentKey: item.key,
        vaultPath: item.excalPath,
        title: item.title,
        selectUri: item.selectUri,
        isVisualBook: true,
      };
    }
    if (item.htmlUri) {
      return {
        kind: "html",
        badgeLabel: "HTML",
        libraryScope: item.libraryScope,
        parentKey: item.key,
        title: item.title,
        openUrl: item.htmlUri,
        selectUri: item.selectUri,
      };
    }
    return null;
  }

  async renderVisualPreviewInto(hostEl, target, opts) {
    if (!hostEl || !target) return;
    const o = opts || {};
    const maxH = Number(o.maxHeightPx) || 240;
    const doc = getSafeDoc(hostEl);
    hostEl.empty();

    const cacheKey = target.kind + ":" + (target.vaultPath || ((target.libraryScope || "users/0") + ":" + (target.attachmentKey || target.title || "")));
    const bindOpen = (el) => {
      if (!o.clickable) return;
      el.addClass("is-clickable");
      setObsTip(el, "Click to open " + (target.badgeLabel || target.kind.toUpperCase()));
      el.addEventListener("click", () => {
        if (target.kind === "svg") {
          this.openAttachmentOrNoteTarget({
            attachmentKey: target.attachmentKey,
            parentKey: target.parentKey,
            libraryScope: target.libraryScope,
            vaultPath: target.vaultPath,
            filename: target.filename,
            label: target.title,
            badge: { kind: "svg", canLightbox: "image" },
            openUrl: target.openUrl,
            selectUri: target.selectUri,
          }, { sourceEl: el });
        } else if (target.kind === "pdf") {
          this.openAttachmentOrNoteTarget({
            attachmentKey: target.attachmentKey,
            parentKey: target.parentKey,
            libraryScope: target.libraryScope,
            vaultPath: target.vaultPath,
            filename: target.filename,
            label: target.title,
            badge: { kind: "pdf", canLightbox: "pdf" },
            openUrl: target.openUrl,
            selectUri: target.selectUri,
          }, { sourceEl: el });
        } else if (target.kind === "excal" && target.vaultPath) {
          const f = this.app.vault.getAbstractFileByPath(target.vaultPath);
          if (f instanceof TFile) this.openFileInObsidianPane(f, "tab", el);
        } else if (target.kind === "html" && target.openUrl) {
          this.openZoteroTarget(target.openUrl);
        }
      });
    };

    const effective = target.kind === "excal" && (target.fallbackSvg || target.fallbackVbPdf)
      ? Object.assign({}, target.fallbackSvg || target.fallbackVbPdf, {
        kind: target.fallbackSvg ? "svg" : "pdf",
        badgeLabel: "EXCAL",
        isVisualBook: true,
      })
      : target;

    if (effective.kind === "html") {
      const card = hostEl.createDiv({ cls: "tzs-preview-card-stub" });
      card.createDiv({ cls: "tzs-preview-stub-title", text: target.title || "HTML Snapshot" });
      card.createDiv({ cls: "tzs-muted", text: "HTML Snapshot — click to open in Zotero" });
      bindOpen(card);
      return;
    }

    if (effective.kind === "excal") {
      const card = hostEl.createDiv({ cls: "tzs-preview-card-stub" });
      card.createDiv({ cls: "tzs-preview-stub-title", text: target.title || "Excalidraw Visual Book" });
      card.createDiv({ cls: "tzs-muted", text: "Excalidraw canvas — click to open in Obsidian" });
      bindOpen(card);
      return;
    }

    const shouldDarkVisual = (effective.kind === "pdf" || effective.kind === "svg" || Boolean(effective.isVisualBook)) && this.shouldInvertVisualPreview(doc);

    if (this._visualPreviewCache && this._visualPreviewCache.has(cacheKey)) {
      const dataUrl = this._visualPreviewCache.get(cacheKey);
      const img = hostEl.createEl("img", { cls: "tzs-preview-img" + (shouldDarkVisual ? " is-dark-pdf" : "") });
      img.src = dataUrl;
      img.alt = target.title || "Preview";
      img.style.maxHeight = maxH + "px";
      bindOpen(img);
      return;
    }

    hostEl.createDiv({ cls: "tzs-muted tzs-preview-loading", text: "Loading preview…" });
    try {
      const buf = await this.resolveAttachmentBinary(effective);
      if (!hostEl.isConnected) return;
      if (!buf) {
        hostEl.empty();
        hostEl.createDiv({ cls: "tzs-muted", text: "Preview unavailable locally." });
        return;
      }
      let srcUrl = "";
      if (effective.kind === "svg") {
        const mime = "image/svg+xml";
        const blob = new Blob([buf], { type: mime });
        srcUrl = URL.createObjectURL(blob);
        this._visualPreviewBlobUrls.add(srcUrl);
      } else {
        const pdfDoc = await this.getOrLoadPdfDoc(effective.vaultPath || ((effective.libraryScope || "users/0") + ":" + (effective.attachmentKey || "")), buf);
        if (!hostEl.isConnected || !pdfDoc) return;
        const page = await pdfDoc.getPage(1);
        const vp0 = page.getViewport({ scale: 1.0 });
        const sc = Math.max(0.25, Math.min(0.85, 320 / Math.max(1, vp0.width)));
        const vp = page.getViewport({ scale: sc });
        const canvas = doc.createElement("canvas");
        canvas.width = Math.max(1, Math.round(vp.width));
        canvas.height = Math.max(1, Math.round(vp.height));
        await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
        if (!hostEl.isConnected) return;
        srcUrl = canvas.toDataURL("image/png");
        if (this._visualPreviewCache) {
          if (this._visualPreviewCache.size >= 40) {
            const firstKey = this._visualPreviewCache.keys().next().value;
            this._visualPreviewCache.delete(firstKey);
          }
          this._visualPreviewCache.set(cacheKey, srcUrl);
        }
      }
      hostEl.empty();
      const img = hostEl.createEl("img", { cls: "tzs-preview-img" + (shouldDarkVisual ? " is-dark-pdf" : "") });
      img.src = srcUrl;
      img.alt = target.title || "Preview";
      img.style.maxHeight = maxH + "px";
      bindOpen(img);
    } catch (_err) {
      if (hostEl.isConnected) {
        hostEl.empty();
        hostEl.createDiv({ cls: "tzs-muted", text: "Preview failed to render." });
      }
    }
  }

  scheduleBadgeHoverPreview(anchorEl, spec) {
    this.hideBadgeHoverPreview();
    if (!anchorEl || !spec || !this.settings || this.settings.badgeHoverPreview !== true) return;
    this._badgeHoverTimer = setTimeout(() => {
      if (!anchorEl.isConnected) return;
      const doc = getSafeDoc(anchorEl);
      if (!doc || !doc.body) return;
      const pop = doc.body.createDiv({ cls: "tzs-badge-hover-preview" });
      this._badgeHoverEl = pop;
      const r = anchorEl.getBoundingClientRect();
      const left = Math.max(8, Math.min(doc.defaultView.innerWidth - 296, r.left));
      const top = r.bottom + 8 + 230 > doc.defaultView.innerHeight ? Math.max(8, r.top - 220) : r.bottom + 8;
      pop.style.left = Math.round(left) + "px";
      pop.style.top = Math.round(top) + "px";
      this.renderVisualPreviewInto(pop, spec, { maxHeightPx: 200, clickable: false });
    }, 320);
  }

  hideBadgeHoverPreview() {
    clearTimeout(this._badgeHoverTimer);
    this._badgeHoverTimer = null;
    if (this._badgeHoverEl) {
      try { this._badgeHoverEl.remove(); } catch (_err) {}
      this._badgeHoverEl = null;
    }
  }

  refreshWorkspaceViews() {
    if (this._refreshingViews) return;
    this._refreshingViews = true;
    try {
      const types = [VIEW_TYPE, COLLECTIONS_VIEW_TYPE, INSPECTOR_VIEW_TYPE, SENTINEL_SIDEBAR_VIEW_TYPE, PDF_ANNOTATIONS_VIEW_TYPE];
      for (let t = 0; t < types.length; t++) {
        const leaves = this.app.workspace.getLeavesOfType(types[t]);
        for (let i = 0; i < leaves.length; i++) {
          if (leaves[i].view && typeof leaves[i].view.render === "function") leaves[i].view.render();
        }
      }
    } finally {
      this._refreshingViews = false;
    }
    this.updateStatusBar();
  }

  collectOpenDocuments() {
    const docs = new Set();
    if (typeof document !== "undefined") docs.add(document);
    if (typeof activeDocument !== "undefined" && activeDocument) docs.add(activeDocument);
    if (this.app && this.app.workspace && typeof this.app.workspace.iterateAllLeaves === "function") {
      this.app.workspace.iterateAllLeaves((l) => {
        const d = l && l.containerEl && l.containerEl.ownerDocument;
        if (d) docs.add(d);
      });
    }
    return Array.from(docs);
  }

  findLeafForElement(el) {
    if (!el || !this.app || !this.app.workspace || typeof this.app.workspace.iterateAllLeaves !== "function") return null;
    let found = null;
    this.app.workspace.iterateAllLeaves((l) => {
      if (found || !l || !l.containerEl) return;
      if (l.containerEl === el || (typeof l.containerEl.contains === "function" && l.containerEl.contains(el))) {
        found = l;
      }
    });
    return found;
  }

  activateWindowForElement(el) {
    const hostDoc = getSafeDoc(el);
    const hostWin = hostDoc && hostDoc.defaultView ? hostDoc.defaultView : (typeof window !== "undefined" ? window : null);
    const hostLeaf = this.findLeafForElement(el);
    if (hostWin && typeof activeWindow !== "undefined" && activeWindow !== hostWin) {
      try { hostWin.focus(); } catch (_err) {}
    }
    if (hostLeaf && this.app && this.app.workspace && typeof this.app.workspace.setActiveLeaf === "function") {
      try { this.app.workspace.setActiveLeaf(hostLeaf, { focus: false }); } catch (_err) {}
    }
    return { hostDoc, hostWin, hostLeaf };
  }

  shouldSuppressMenuReopen(anchorEl) {
    if (!anchorEl || !this._suppressedMenuAnchors) return false;
    const until = this._suppressedMenuAnchors.get(anchorEl) || 0;
    if (Date.now() < until) {
      this._suppressedMenuAnchors.delete(anchorEl);
      return true;
    }
    return false;
  }

  dismissActiveMenu() {
    const rec = this._activeMenuRecord;
    if (!rec) return;
    this._activeMenuRecord = null;
    if (typeof rec.cleanup === "function") {
      try { rec.cleanup(); } catch (_err) {}
    }
    if (rec.menu) {
      try { if (typeof rec.menu.close === "function") rec.menu.close(); } catch (_err) {}
      try { if (typeof rec.menu.hide === "function") rec.menu.hide(); } catch (_err) {}
      try {
        if (rec.menu.dom && rec.menu.dom.parentNode) {
          rec.menu.dom.parentNode.removeChild(rec.menu.dom);
        }
      } catch (_err) {}
    }
  }

  showMenu(menu, ev, anchorEl, opts) {
    if (!menu) return false;
    const o = opts || {};
    if (typeof globalThis !== "undefined" && typeof globalThis.__aaDismissActiveWorkspaceMenu === "function") {
      try { globalThis.__aaDismissActiveWorkspaceMenu(); } catch (_err) {}
    }
    if (this._activeMenuRecord && anchorEl && this._activeMenuRecord.anchorEl === anchorEl) {
      this.dismissActiveMenu();
      return false;
    }
    this.dismissActiveMenu();

    const triggerEl = anchorEl || (ev && (ev.currentTarget || ev.target)) || null;
    const { hostDoc, hostWin } = this.activateWindowForElement(triggerEl);
    if (hostWin && typeof syncActiveWindowForTarget === "function") {
      try { syncActiveWindowForTarget(hostWin); } catch (_err) {}
    }

    if (typeof menu.setParentElement === "function" && triggerEl) {
      try { menu.setParentElement(triggerEl); } catch (_err) {}
    }

    const docs = this.collectOpenDocuments();
    let cleaned = false;
    let armTimer = null;
    const boundHandlers = [];
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      if (armTimer) { clearTimeout(armTimer); armTimer = null; }
      for (let i = 0; i < boundHandlers.length; i++) {
        const bh = boundHandlers[i];
        try { bh.target.removeEventListener(bh.type, bh.fn, bh.capture); } catch (_err) {}
      }
      boundHandlers.length = 0;
      if (this._activeMenuRecord && this._activeMenuRecord.menu === menu) {
        this._activeMenuRecord = null;
      }
    };

    const rec = { menu, anchorEl: anchorEl || null, hostDoc, cleanup };
    this._activeMenuRecord = rec;

    if (typeof menu.onHide === "function") {
      try { menu.onHide(() => cleanup()); } catch (_err) {}
    }

    if (anchorEl && typeof anchorEl.getBoundingClientRect === "function") {
      const r = anchorEl.getBoundingClientRect();
      const vw = (hostWin && hostWin.innerWidth) || 1200;
      const vh = (hostWin && hostWin.innerHeight) || 800;
      const pos = {
        x: Math.max(8, Math.min(vw - 24, Math.round(r.left))),
        y: Math.max(8, Math.min(vh - 24, Math.round(o.preferAbove ? r.top : (r.bottom + 4)))),
      };
      menu.showAtPosition(pos, hostDoc);
    } else if (ev && typeof menu.showAtMouseEvent === "function") {
      menu.showAtMouseEvent(ev);
    } else if (ev && typeof menu.showAtPosition === "function") {
      menu.showAtPosition({ x: Math.round(ev.clientX || 40), y: Math.round(ev.clientY || 40) }, hostDoc);
    }

    armTimer = setTimeout(() => {
      armTimer = null;
      if (this._activeMenuRecord !== rec) return;
      const isInsideMenu = (target) => Boolean(target && typeof target.closest === "function" && target.closest(".menu"));
      const onPointerOrMouse = (mev) => {
        if (isInsideMenu(mev.target)) return;
        const onAnchor = Boolean(anchorEl && mev.target && (mev.target === anchorEl || (typeof anchorEl.contains === "function" && anchorEl.contains(mev.target))));
        if (onAnchor && this._suppressedMenuAnchors) {
          this._suppressedMenuAnchors.set(anchorEl, Date.now() + 260);
        }
        this.dismissActiveMenu();
      };
      const onKey = (kev) => {
        if (kev && kev.key === "Escape") this.dismissActiveMenu();
      };
      const onBlur = () => {
        this.dismissActiveMenu();
      };
      const onVis = (vev) => {
        const td = (vev && vev.target) || hostDoc;
        if (!td || td.hidden || (typeof td.visibilityState === "string" && td.visibilityState !== "visible")) {
          this.dismissActiveMenu();
        }
      };
      const seenWins = new Set();
      for (let i = 0; i < docs.length; i++) {
        const d = docs[i];
        d.addEventListener("pointerdown", onPointerOrMouse, true);
        d.addEventListener("mousedown", onPointerOrMouse, true);
        d.addEventListener("contextmenu", onPointerOrMouse, true);
        d.addEventListener("keydown", onKey, true);
        d.addEventListener("visibilitychange", onVis, false);
        boundHandlers.push({ target: d, type: "pointerdown", fn: onPointerOrMouse, capture: true });
        boundHandlers.push({ target: d, type: "mousedown", fn: onPointerOrMouse, capture: true });
        boundHandlers.push({ target: d, type: "contextmenu", fn: onPointerOrMouse, capture: true });
        boundHandlers.push({ target: d, type: "keydown", fn: onKey, capture: true });
        boundHandlers.push({ target: d, type: "visibilitychange", fn: onVis, capture: false });
        const w = d && d.defaultView;
        if (w && !seenWins.has(w)) {
          seenWins.add(w);
          const onFc = () => {
            try {
              if (w.electronWindow && typeof w.electronWindow.isFocused === "function" && !w.electronWindow.isFocused()) {
                this.dismissActiveMenu();
              }
            } catch (_err) {}
          };
          w.addEventListener("blur", onBlur, false);
          w.addEventListener("focuschange", onFc, false);
          boundHandlers.push({ target: w, type: "blur", fn: onBlur, capture: false });
          boundHandlers.push({ target: w, type: "focuschange", fn: onFc, capture: false });
        }
      }
      if (hostWin) {
        if (!seenWins.has(hostWin)) {
          hostWin.addEventListener("blur", onBlur, false);
          boundHandlers.push({ target: hostWin, type: "blur", fn: onBlur, capture: false });
        }
        hostWin.addEventListener("pagehide", onBlur, false);
        boundHandlers.push({ target: hostWin, type: "pagehide", fn: onBlur, capture: false });
      }
    }, 0);
    return true;
  }

  openModalInWindow(modal, sourceEl) {
    if (!modal) return null;
    const { hostDoc, hostWin } = this.activateWindowForElement(sourceEl);
    openModalInHostDoc(modal, sourceEl || hostDoc);
    if (hostDoc && modal.containerEl) {
      modal.win = hostWin;
      if (hostWin && typeof window !== "undefined" && hostWin !== window && typeof modal.onWindowClose === "function") {
        const onPageHide = modal.onWindowClose;
        try { hostWin.addEventListener("pagehide", onPageHide); } catch (_err) {}
        if (!modal.__tzsPagehideDetached) {
          modal.__tzsPagehideDetached = true;
          const origOnClose = typeof modal.onClose === "function" ? modal.onClose.bind(modal) : null;
          modal.onClose = function (...args) {
            try { hostWin.removeEventListener("pagehide", onPageHide); } catch (_err) {}
            modal.__tzsPagehideDetached = false;
            if (origOnClose) return origOnClose(...args);
          };
        }
      }
      setTimeout(() => {
        const focusable = modal.containerEl.querySelector("input, textarea, button:not(.modal-close-button)");
        if (focusable && typeof focusable.focus === "function" && focusable.isConnected) {
          try { focusable.focus(); } catch (_err) {}
        }
      }, 0);
    }
    return modal;
  }

  getTargetTabLeaf(mode, sourceEl) {
    const ws = this.app.workspace;
    if (mode === "window") {
      if (Platform?.isMobileApp || Platform?.isMobile) {
        new Notice("Pop-out windows aren't supported on mobile — opened in a new tab.");
        return ws.getLeaf("tab");
      }
      try {
        return ws.getLeaf("window");
      } catch (_err) {
        new Notice("Pop-out windows aren't supported here — opened in a new tab.");
        return ws.getLeaf("tab");
      }
    }
    const deskLeaves = typeof ws.getLeavesOfType === "function" ? ws.getLeavesOfType(VIEW_TYPE) : [];
    const hostDoc = sourceEl ? getSafeDoc(sourceEl) : (deskLeaves[0] && deskLeaves[0].containerEl ? deskLeaves[0].containerEl.ownerDocument : null);
    let anchorLeaf = null;
    if (hostDoc) {
      const isInSidebar = (l) => {
        const r = l && typeof l.getRoot === "function" ? l.getRoot() : null;
        return Boolean(r && (r === ws.leftSplit || r === ws.rightSplit));
      };
      anchorLeaf = deskLeaves.find((l) => l && l.containerEl && l.containerEl.ownerDocument === hostDoc && !isInSidebar(l)) || null;
      if (!anchorLeaf && typeof ws.iterateAllLeaves === "function") {
        ws.iterateAllLeaves((l) => {
          if (anchorLeaf || !l || !l.containerEl || isInSidebar(l)) return;
          if (l.containerEl.ownerDocument === hostDoc) anchorLeaf = l;
        });
      }
      if (!anchorLeaf) {
        anchorLeaf = deskLeaves.find((l) => l && !isInSidebar(l)) || null;
      }
    }
    if (anchorLeaf) {
      if (mode === "split-right" && typeof ws.createLeafBySplit === "function") return ws.createLeafBySplit(anchorLeaf, "vertical");
      if (mode === "split-down" && typeof ws.createLeafBySplit === "function") return ws.createLeafBySplit(anchorLeaf, "horizontal");
      if (mode === "tab" || !mode) {
        if (anchorLeaf.parent && typeof ws.createLeafInTabGroup === "function") {
          return ws.createLeafInTabGroup(anchorLeaf.parent);
        }
        if (anchorLeaf.parent && typeof ws.createLeafInParent === "function") {
          return ws.createLeafInParent(anchorLeaf.parent, anchorLeaf.parent.children.length);
        }
      }
      return anchorLeaf;
    }
    if (mode === "split-right") return ws.getLeaf("split", "vertical");
    if (mode === "split-down") return ws.getLeaf("split", "horizontal");
    if (mode === "tab") return ws.getLeaf("tab");
    return ws.getLeaf(false);
  }

  openPluginSettings(focusSection) {
    const setting = this.app && this.app.setting;
    if (!setting || typeof setting.open !== "function") {
      new Notice("Open Settings → Community Plugins → Zotero Desk.");
      return false;
    }
    setting.open();
    if (typeof setting.openTabById === "function") {
      setting.openTabById((this.manifest && this.manifest.id) || "taxonomy-zotero-sync");
    }
    if (focusSection === "write-back") {
      const tryHighlight = (attemptsLeft) => {
        const candidates = [];
        if (setting.activeTab && setting.activeTab.containerEl) candidates.push(setting.activeTab.containerEl);
        if (setting.containerEl) candidates.push(setting.containerEl);
        const docs = this.collectOpenDocuments();
        for (let di = 0; di < docs.length; di++) {
          const tabContent = docs[di] && docs[di].querySelector(".vertical-tab-content");
          if (tabContent) candidates.push(tabContent);
        }
        for (let ci = 0; ci < candidates.length; ci++) {
          const host = candidates[ci];
          const items = host.querySelectorAll(".setting-item");
          for (let i = 0; i < items.length; i++) {
            const txt = String(items[i].textContent || "");
            if (/Enable Zotero write-back requests|write-back requests/i.test(txt)) {
              if (typeof items[i].scrollIntoView === "function") items[i].scrollIntoView({ behavior: "smooth", block: "center" });
              items[i].addClass("tzs-setting-highlight");
              setTimeout(() => { if (items[i].isConnected) items[i].removeClass("tzs-setting-highlight"); }, 1800);
              return;
            }
          }
        }
        if (attemptsLeft > 0) setTimeout(() => tryHighlight(attemptsLeft - 1), 150);
      };
      setTimeout(() => tryHighlight(5), 120);
    }
    return true;
  }

  syncAllPdfReaderThemes() {
    const leaves = this.app && this.app.workspace && typeof this.app.workspace.getLeavesOfType === "function"
      ? this.app.workspace.getLeavesOfType(PDF_VIEW_TYPE)
      : [];
    for (let i = 0; i < leaves.length; i++) {
      const v = leaves[i] && leaves[i].view;
      if (!v) continue;
      if (typeof v.applyReaderThemeClass === "function") v.applyReaderThemeClass();
      if (typeof v.syncDarkModeOnPages === "function") v.syncDarkModeOnPages();
    }
  }

  openSearchModal(initialQuery, sourceEl) {
    return this.openModalInWindow(new AnnotationSearchModal(this.app, this, initialQuery), sourceEl);
  }

  insertAnnotationQuote(hit, opts) {
    const text = core.formatAnnotationQuoteMarkdown(hit);
    return this.insertMarkdownInActiveOrCopy(text, Object.assign({}, opts || {}, {
      parentKey: (opts && opts.parentKey) || (hit && hit.parentKey) || "",
    }));
  }

  insertPlainTextIntoActiveNote(text, title, opts) {
    const body = String(text || "").trim();
    if (!body) {
      new Notice("Note is empty.");
      return false;
    }
    const header = title ? "**" + String(title).trim() + "**\n" : "";
    return this.insertMarkdownInActiveOrCopy(header + body + "\n\n", opts);
  }

  openSuiteCompanion(targetId, selectedItem, sourceEl) {
    const plugins = (this.app && this.app.plugins && this.app.plugins.plugins) || {};
    const cmds = (this.app && this.app.commands && this.app.commands.commands) || {};
    const tryExec = (id) => {
      if (cmds[id] && typeof this.app.commands.executeCommandById === "function") {
        this.app.commands.executeCommandById(id);
        return true;
      }
      return false;
    };
    const focusCompanionViewTypes = (viewTypes, label) => {
      if (!sourceEl || !this.app || !this.app.workspace || typeof this.app.workspace.getLeavesOfType !== "function") return;
      setTimeout(() => {
        for (let i = 0; i < viewTypes.length; i++) {
          const leaves = this.app.workspace.getLeavesOfType(viewTypes[i]) || [];
          if (leaves[0]) {
            this.revealLeafWithWindowFocus(leaves[0], sourceEl, label);
            break;
          }
        }
      }, 20);
    };
    if (targetId === "library-sentinel") {
      this.openSentinelSidebar(sourceEl);
      return true;
    } else if (targetId === "taxonomy-notetaker") {
      const tnt = plugins["taxonomy-notetaker"];
      if (tnt && typeof tnt.openQuickStartModal === "function") {
        tnt.openQuickStartModal(sourceEl);
        return true;
      }
      if (tryExec("taxonomy-notetaker:taxonomy-quick-start-guide")) return true;
    } else if (targetId === "command-center") {
      const tpt = plugins["taxonomy-pdf-triage"];
      if (tpt && typeof tpt.activateCommandCenterView === "function") {
        Promise.resolve(tpt.activateCommandCenterView("objectives")).then(() => {
          focusCompanionViewTypes(["tpt-command-center", "taxonomy-command-center"], "Command Center");
        }).catch(() => {});
        return true;
      }
      if (tryExec("taxonomy-pdf-triage:open-command-center")) {
        focusCompanionViewTypes(["tpt-command-center", "taxonomy-command-center"], "Command Center");
        return true;
      }
    } else if (targetId === "research-radar" || targetId === "taxonomy-pdf-triage") {
      const tpt = plugins["taxonomy-pdf-triage"];
      const noteFile = selectedItem && selectedItem.notePath
        ? this.app.vault.getAbstractFileByPath(selectedItem.notePath)
        : null;
      const targetNote = noteFile instanceof TFile ? noteFile : null;
      if (tpt && typeof tpt.activateResearchRadarView === "function") {
        Promise.resolve(
          tpt.activateResearchRadarView(targetNote, {
            splitBelowZoteroInspector: true,
            zoteroRow: selectedItem || null,
          })
        ).then(() => {
          focusCompanionViewTypes(["tpt-research-radar", "taxonomy-research-radar"], "Research Radar");
        }).catch(() => {});
        return true;
      }
      if (tryExec("taxonomy-pdf-triage:open-research-radar")) {
        focusCompanionViewTypes(["tpt-research-radar", "taxonomy-research-radar"], "Research Radar");
        return true;
      }
      if (tpt && typeof tpt.activateCommandCenterView === "function") {
        Promise.resolve(tpt.activateCommandCenterView("radar")).then(() => {
          focusCompanionViewTypes(["tpt-command-center", "taxonomy-command-center"], "Research Radar");
        }).catch(() => {});
        return true;
      }
      if (tryExec("taxonomy-pdf-triage:open-command-center")) return true;
    } else if (targetId === "taxonomy-constellation") {
      const con = plugins["taxonomy-constellation"];
      if (con && typeof con.activateView === "function") {
        Promise.resolve(con.activateView()).then(() => {
          focusCompanionViewTypes(["taxonomy-constellation-view", "taxonomy-constellation"], "Taxonomy Constellation");
        }).catch(() => {});
        return true;
      }
      if (tryExec("taxonomy-constellation:open-constellation")) {
        focusCompanionViewTypes(["taxonomy-constellation-view", "taxonomy-constellation"], "Taxonomy Constellation");
        return true;
      }
    } else if (targetId === "evidence-loom") {
      const el = plugins["evidence-loom"];
      if (el && typeof el.activateView === "function") {
        Promise.resolve(el.activateView()).then(() => {
          focusCompanionViewTypes(["evidence-loom-view", "evidence-loom"], "Evidence Loom");
        }).catch(() => {});
        return true;
      }
      if (tryExec("evidence-loom:open-evidence-loom")) {
        focusCompanionViewTypes(["evidence-loom-view", "evidence-loom"], "Evidence Loom");
        return true;
      }
    } else if (targetId === "citation-provenance") {
      const cpa = plugins["citation-provenance"];
      const noteFile = selectedItem && selectedItem.notePath
        ? this.app.vault.getAbstractFileByPath(selectedItem.notePath)
        : null;
      const targetNote = noteFile instanceof TFile ? noteFile : null;
      if (cpa && typeof cpa.activateView === "function") {
        Promise.resolve(cpa.activateView()).then(() => {
          if (targetNote && typeof cpa.runAudit === "function") {
            void Promise.resolve(cpa.runAudit(targetNote, { silent: true, quietNotice: true })).catch(() => {});
          }
          focusCompanionViewTypes(["citation-provenance-audit", "citation-provenance"], "Citation Provenance Auditor");
        }).catch(() => {});
        return true;
      }
      if (tryExec("citation-provenance:open-sidebar") || tryExec("citation-provenance:audit-current-note")) {
        focusCompanionViewTypes(["citation-provenance-audit", "citation-provenance"], "Citation Provenance Auditor");
        return true;
      }
    } else if (targetId === "qualitative-studio") {
      const qs = plugins["qualitative-studio"];
      if (qs && typeof qs.activateView === "function") {
        Promise.resolve(qs.activateView()).then(() => {
          focusCompanionViewTypes(["qualitative-studio-view", "qualitative-studio"], "Qualitative Studio");
        }).catch(() => {});
        return true;
      }
      if (tryExec("qualitative-studio:open-qualitative-studio")) {
        focusCompanionViewTypes(["qualitative-studio-view", "qualitative-studio"], "Qualitative Studio");
        return true;
      }
    } else if (targetId === "atelier-organon") {
      const ao = plugins["atelier-organon"];
      if (ao && typeof ao.activateView === "function") {
        Promise.resolve(ao.activateView(sourceEl)).then(() => {
          focusCompanionViewTypes(["atelier-organon-view", "atelier-organon-workbench", "atelier-organon"], "Atelier Organon");
        }).catch(() => {});
        return true;
      }
      if (tryExec("atelier-organon:open-workbench")) {
        focusCompanionViewTypes(["atelier-organon-view", "atelier-organon-workbench", "atelier-organon"], "Atelier Organon");
        return true;
      }
    } else if (targetId === "vault-fleet-sync") {
      const vfs = plugins["vault-fleet-sync"];
      if (vfs && typeof vfs.activateMatrixView === "function") {
        Promise.resolve(vfs.activateMatrixView()).then(() => {
          focusCompanionViewTypes(["vault-fleet-matrix", "vault-fleet-sync"], "Vault Fleet Sync");
        }).catch(() => {});
        return true;
      }
      if (tryExec("vault-fleet-sync:open-fleet-matrix")) {
        focusCompanionViewTypes(["vault-fleet-matrix", "vault-fleet-sync"], "Vault Fleet Sync");
        return true;
      }
    }
    this.showNotice(`Companion plugin "${targetId}" is not installed or enabled in this vault.`, 3500, sourceEl || null);
    return false;
  }

  resolveTargetMarkdownView(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const ws = this.app && this.app.workspace;
    if (!ws) return null;
    const sourceDoc = o.sourceEl ? getSafeDoc(o.sourceEl) : (o.sourceDoc || null);
    const active = typeof ws.getActiveViewOfType === "function" ? ws.getActiveViewOfType(MarkdownView) : null;
    if (active && active.file && active.containerEl && active.containerEl.isConnected) {
      return active;
    }
    const allMdLeaves = typeof ws.getLeavesOfType === "function" ? ws.getLeavesOfType("markdown") : [];
    const connectedLeaves = allMdLeaves.filter((l) => l && l.view instanceof MarkdownView && l.view.file && l.view.containerEl && l.view.containerEl.isConnected);
    const isVisibleLeaf = (l) => {
      try {
        const el = l && l.containerEl;
        if (!el || !el.isConnected) return false;
        const r = el.getBoundingClientRect();
        return r.width > 40 && r.height > 40;
      } catch (_err) {
        return false;
      }
    };
    const sameDoc = (l) => !sourceDoc || (l && l.containerEl && l.containerEl.ownerDocument === sourceDoc);

    // Priority 1: Visible split note matching the PDF's linked Zotero parentKey
    if (o.parentKey) {
      const linkedFile = this.findNoteForZoteroKey(o.parentKey);
      if (linkedFile instanceof TFile) {
        const linkedSameDoc = connectedLeaves.find((l) => l.view.file.path === linkedFile.path && sameDoc(l) && isVisibleLeaf(l));
        if (linkedSameDoc) return linkedSameDoc.view;
        const linkedAny = connectedLeaves.find((l) => l.view.file.path === linkedFile.path);
        if (linkedAny) return linkedAny.view;
      }
    }

    // Priority 2: Connected lastMarkdownLeaf (prefer same window)
    const last = this.lastMarkdownLeaf;
    if (last && last.view instanceof MarkdownView && last.view.file && last.view.containerEl && last.view.containerEl.isConnected) {
      if (sameDoc(last) || !connectedLeaves.some((l) => sameDoc(l) && isVisibleLeaf(l))) {
        return last.view;
      }
    }

    // Priority 3: Any visible Markdown pane in the same window (e.g., side-by-side split note)
    const visSameDoc = connectedLeaves.find((l) => sameDoc(l) && isVisibleLeaf(l));
    if (visSameDoc) return visSameDoc.view;

    // Priority 4: Any visible Markdown pane across windows, then any connected Markdown leaf
    const visAny = connectedLeaves.find((l) => isVisibleLeaf(l));
    if (visAny) return visAny.view;
    return connectedLeaves[0] ? connectedLeaves[0].view : null;
  }

  async insertMarkdownInActiveOrCopy(mdText, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const view = this.resolveTargetMarkdownView(o);
    const noteName = view && view.file ? view.file.basename : "note";
    const notify = (msg) => {
      if (typeof this.showNotice === "function") this.showNotice(msg, 2400, o.sourceEl || null);
      else new Notice(msg);
    };
    if (view && view.file) {
      const mode = typeof view.getMode === "function" ? view.getMode() : "source";
      if (mode === "preview" || !view.editor) {
        const existing = await this.app.vault.read(view.file);
        const prefix = existing && !existing.endsWith("\n") ? "\n\n" : (existing && !existing.endsWith("\n\n") ? "\n" : "");
        await this.app.vault.append(view.file, prefix + mdText);
        notify("Appended quote to " + noteName + " (Reading View).");
        return true;
      }
      const cur = typeof view.editor.getCursor === "function" ? view.editor.getCursor("from") : null;
      const lineText = cur && typeof view.editor.getLine === "function" ? String(view.editor.getLine(cur.line) || "") : "";
      const prefix = cur && cur.ch > 0 && lineText.trim().length > 0 ? "\n" : "";
      view.editor.replaceSelection(prefix + mdText);
      notify("Inserted quote into " + noteName + ".");
      return true;
    }
    await copyTextSafe(mdText, o.sourceEl ? getSafeDoc(o.sourceEl) : getSafeDoc());
    notify("No open Markdown note — copied formatted quote to clipboard.");
    return false;
  }

  scheduleBackgroundWorkspaceRefresh(delayMs) {
    const ms = Number.isFinite(delayMs) ? Math.max(60, delayMs) : 350;
    clearTimeout(this._bgWorkspaceRefreshTimer);
    this._bgWorkspaceRefreshTimer = setTimeout(() => {
      this._bgWorkspaceRefreshTimer = null;
      try { this.rebuildSearchIndex(); } catch (_err) {}
      try { this.refreshWorkspaceViews(); } catch (_err) {}
    }, ms);
  }

  async restoreLastDeletedLocalAnnotation() {
    const snap = this._lastDeletedLocalAnnotation;
    if (!snap || !snap.scopeKey || !snap.rec) return false;
    this._lastDeletedLocalAnnotation = null;
    if (!this.localAnnotations.byAttachment) this.localAnnotations.byAttachment = {};
    if (!Array.isArray(this.localAnnotations.byAttachment[snap.scopeKey])) {
      this.localAnnotations.byAttachment[snap.scopeKey] = [];
    }
    const list = this.localAnnotations.byAttachment[snap.scopeKey];
    const keyUp = String(snap.rec.key || "").toUpperCase();
    if (!list.some((r) => String(r.key || "").toUpperCase() === keyUp)) {
      list.push(snap.rec);
    }
    await this.saveLocalAnnotations();
    this.refreshPdfReaderViews(snap.scopeKey);
    this.scheduleBackgroundWorkspaceRefresh(350);
    new Notice("Restored deleted annotation.");
    return true;
  }

  async openZoteroTarget(uriOrRef) {
    const uri = String(uriOrRef || "").trim();
    if (!/^zotero:\/\//i.test(uri)) return false;
    const win = typeof activeWindow !== "undefined" ? activeWindow : typeof window !== "undefined" ? window : null;
    if (win && typeof win.open === "function") {
      win.open(uri, "_external");
      return true;
    }
    return false;
  }

  refreshPdfReaderViews(onlyScopeKey) {
    const leaves = this.app.workspace.getLeavesOfType(PDF_VIEW_TYPE);
    for (let i = 0; i < leaves.length; i++) {
      const v = leaves[i].view;
      if (!v || typeof v.refreshAnnotations !== "function") continue;
      if (onlyScopeKey && typeof v.getScopeKey === "function" && v.getScopeKey() !== onlyScopeKey) continue;
      v.refreshAnnotations();
    }
  }

  async launchSandboxPdfDemo() {
    const folder = "_ZotDesk_Demo";
    const pdfPath = normalizePath(folder + "/Demo_Scholarly_Article.pdf");
    const existingFolder = this.app.vault.getAbstractFileByPath(folder);
    if (!existingFolder) {
      try { await this.app.vault.createFolder(folder); } catch (_err) {}
    }
    const bytes = core.buildSandboxDemoPdfBytes();
    const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const existingFile = this.app.vault.getAbstractFileByPath(pdfPath);
    if (existingFile instanceof TFile) {
      await this.app.vault.modifyBinary(existingFile, ab);
    } else {
      await this.app.vault.createBinary(pdfPath, ab);
    }
    const scopeKey = "vault:" + pdfPath;
    if (!this.localAnnotations.byAttachment) this.localAnnotations.byAttachment = {};
    const curList = this.localAnnotations.byAttachment[scopeKey];
    if (!Array.isArray(curList) || curList.length === 0) {
      this.localAnnotations.byAttachment[scopeKey] = core.buildSandboxDemoAnnotations(this.getActivePalette());
      await this.saveLocalAnnotations();
    }
    await this.openPdfInReaderTab({
      vaultPath: pdfPath,
      filename: "Demo_Scholarly_Article.pdf",
      title: "Demo — Perceptual Verisimilitude & Provenance (Sandbox PDF)",
      page: 1,
    }, "tab");
    new Notice("Loaded 2-page Interactive Sandbox PDF with 3 sample highlights.");
    return pdfPath;
  }

  async clearSandboxPdfDemo() {
    const folder = "_ZotDesk_Demo";
    const pdfPath = normalizePath(folder + "/Demo_Scholarly_Article.pdf");
    const scopeKey = "vault:" + pdfPath;
    const leaves = this.app.workspace.getLeavesOfType(PDF_VIEW_TYPE);
    for (let i = 0; i < leaves.length; i++) {
      const st = leaves[i].view && leaves[i].view.state;
      if (st && st.vaultPath === pdfPath) {
        if (this.lastActivePdfLeaf === leaves[i]) this.lastActivePdfLeaf = null;
        try { leaves[i].detach(); } catch (_err) {}
      }
    }
    this.refreshPdfAnnotationsSidebarViews();
    if (this.localAnnotations.byAttachment && this.localAnnotations.byAttachment[scopeKey]) {
      delete this.localAnnotations.byAttachment[scopeKey];
      await this.saveLocalAnnotations();
    }
    if (this.pdfDocCache && this.pdfDocCache.has(scopeKey)) {
      this.pdfDocCache.delete(scopeKey);
    }
    const f = this.app.vault.getAbstractFileByPath(pdfPath);
    if (f instanceof TFile) {
      try { await this.app.fileManager.trashFile(f); } catch (_err) {}
    }
    const dir = this.app.vault.getAbstractFileByPath(folder);
    if (dir && Array.isArray(dir.children) && dir.children.length === 0) {
      try { await this.app.fileManager.trashFile(dir); } catch (_err) {}
    }
    new Notice("Cleared Zotero Desk Sandbox PDF demo.");
    return true;
  }

  async openPdfInReaderTab(spec, paneMode, sourceEl) {
    if (!spec || (!spec.attachmentKey && !spec.vaultPath)) return false;
    const mode = paneMode || "tab";
    const wantKey = String(spec.attachmentKey || "").toUpperCase();
    const wantScope = spec.libraryScope || "users/0";
    const wantVault = spec.vaultPath || "";
    const pageNum = core.resolveAnnotationPdfPage(spec);
    const annKey = spec.annotationKey ? String(spec.annotationKey).toUpperCase() : "";
    const targetPos = spec.targetPosition || spec.position || null;
    const mediaKind = spec.mediaKind || "";
    const contentType = spec.contentType || "";
    if (spec.parentKey) this.recordRecentlyRead(spec.parentKey, wantScope);

    if (mode === "tab") {
      const existing = this.app.workspace.getLeavesOfType(PDF_VIEW_TYPE).find((l) => {
        const st = l.view && l.view.state;
        if (!st) return false;
        if (wantVault && st.vaultPath === wantVault) return true;
        return Boolean(wantKey && String(st.attachmentKey || "").toUpperCase() === wantKey && (st.libraryScope || "users/0") === wantScope);
      });
      if (existing) {
        this.app.workspace.revealLeaf(existing);
        if (existing.view && typeof existing.view.jumpToTarget === "function") {
          await existing.view.jumpToTarget(pageNum, annKey, targetPos);
        }
        return true;
      }
    }

    const ws = this.app.workspace;
    let leaf = this.getTargetTabLeaf(mode, sourceEl);
    if (!leaf) leaf = ws.getLeaf("tab");

    await leaf.setViewState({
      type: PDF_VIEW_TYPE,
      active: true,
      state: {
        libraryScope: wantScope,
        attachmentKey: wantKey,
        parentKey: String(spec.parentKey || "").toUpperCase(),
        vaultPath: wantVault,
        filename: spec.filename || "",
        title: spec.title || spec.label || spec.filename || "Zotero PDF Reader",
        contentType,
        mediaKind,
        page: pageNum,
        annotationKey: annKey,
        targetPosition: targetPos,
        zoom: 1.0,
        fitWidth: true,
      },
    });
    ws.revealLeaf(leaf);
    return true;
  }

  async openOrCreateNoteForItem(libraryScope, itemKey, paneMode) {
    const keyUp = String(itemKey || "").toUpperCase();
    if (!keyUp) return null;
    let file = this.findNoteForZoteroKey(keyUp);
    if (!(file instanceof TFile)) {
      file = await this.syncItem(libraryScope || "users/0", keyUp);
    }
    if (file instanceof TFile) {
      await this.openFileInObsidianPane(file, paneMode || "split-right");
      return file;
    }
    return null;
  }

  async openPdfForActiveNote() {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view || !view.file) {
      new Notice("Open a Literature Note first.");
      return false;
    }
    const fm = this.app.metadataCache.getFileCache(view.file)?.frontmatter || {};
    const zKey = fm["zotero-key"] || fm.zotero_key || fm.zoteroKey;
    if (!zKey) {
      const einkPdf = fm.eink_source_pdf;
      if (einkPdf) {
        return this.openPdfInReaderTab({ vaultPath: String(einkPdf), title: view.file.basename }, "split-right");
      }
      new Notice("Active note has no linked Zotero item.");
      return false;
    }
    const libPath = String(fm["zotero-library"] || (fm["zotero-group-id"] ? "groups/" + fm["zotero-group-id"] : "users/0"));
    const row = this.getSyncMatrixRows().find((r) => r.key === String(zKey).toUpperCase() && r.libraryScope === libPath)
      || this.getSyncMatrixRows().find((r) => r.key === String(zKey).toUpperCase());
    if (!row || !row.hasPdf || !row.primaryPdf) {
      new Notice("No PDF attachment found for this item.");
      return false;
    }
    return this.openPdfInReaderTab({
      libraryScope: row.libraryScope,
      attachmentKey: row.primaryPdf.key,
      parentKey: row.key,
      filename: row.primaryPdf.filename,
      title: row.title,
    }, "split-right");
  }

  async createReaderAnnotation(spec) {
    if (!spec) return null;
    const scopeKey = this.getAttachmentScopeKey(spec.libraryScope, spec.attachmentKey, spec.vaultPath);
    const rec = core.buildReaderAnnotationRecord(spec, this.getActivePalette());
    if (!this.localAnnotations.byAttachment) this.localAnnotations.byAttachment = {};
    if (!Array.isArray(this.localAnnotations.byAttachment[scopeKey])) {
      this.localAnnotations.byAttachment[scopeKey] = [];
    }
    this.localAnnotations.byAttachment[scopeKey].push(rec);
    await this.saveLocalAnnotations();
    this.refreshPdfReaderViews(scopeKey);
    this.scheduleBackgroundWorkspaceRefresh(350);

    if (this.settings.autoSyncReaderHighlights !== false && spec.parentKey) {
      const noteFile = this.findNoteForZoteroKey(spec.parentKey);
      if (noteFile instanceof TFile) {
        this.syncItem(spec.libraryScope || "users/0", spec.parentKey, { quiet: true }).catch(() => {});
      }
    }

    // Layer B: non-blocking write-back via Local Write Bridge FIRST, then Web API v3 fallback.
    if (this.settings.enableWriteBackRequests !== false && spec.attachmentKey && this.hasWritableTransport(spec.libraryScope)) {
      this.pushSingleLocalAnnotation(scopeKey, rec, spec.libraryScope, spec.attachmentKey).catch(() => {});
    }
    return rec;
  }

  async pushSingleLocalAnnotation(scopeKey, rec, libraryScope, attachmentKey) {
    if (!rec || !attachmentKey || this.settings.enableWriteBackRequests === false) return false;
    const targetScope = core.getLibraryScope(libraryScope || "users/0").apiPath;
    let lastFail = null;
    if (this.zoteroWriteBridgeOnline) {
      const buildBridgePayload = (scopePath) => core.normalizeAnnotationPayloadForZotero({
        action: "create-annotation",
        libraryScope: scopePath,
        attachmentKey: String(attachmentKey).toUpperCase(),
        annotationType: rec.annotationType || "highlight",
        annotationText: rec.annotationText || "",
        annotationComment: rec.annotationComment || "",
        annotationColor: rec.annotationColor || "#ffd400",
        annotationPageLabel: rec.annotationPageLabel || "1",
        annotationSortIndex: rec.annotationSortIndex || "00000|000000|00000",
        annotationPosition: rec.annotationPosition || JSON.stringify({ pageIndex: 0, rects: [] }),
        tags: Array.isArray(rec.tags) ? rec.tags : [],
      });
      let activeScope = targetScope;
      let wbRes = await this.callLocalWriteBridge(buildBridgePayload(activeScope));
      // Smart Self-Heal: if attachment moved to another library scope, relocate & retry once
      if (!wbRes.ok && wbRes.selfHealable === "relocate_scope") {
        const relocated = this.findKeyAcrossLibraries(attachmentKey, activeScope);
        if (relocated && relocated.libraryScope && relocated.libraryScope !== activeScope) {
          const retryRes = await this.callLocalWriteBridge(buildBridgePayload(relocated.libraryScope));
          if (retryRes.ok) {
            activeScope = relocated.libraryScope;
            wbRes = retryRes;
          }
        }
      }
      // Smart Self-Heal: if schema/color error, re-normalize conservatively (fallback yellow + canonical sortIndex) and retry once
      if (!wbRes.ok && wbRes.selfHealable === "normalize_annotation") {
        const healedPayload = core.normalizeAnnotationPayloadForZotero(buildBridgePayload(activeScope));
        if (!/^#[a-f0-9]{6}$/.test(String(healedPayload.annotationColor || ""))) {
          healedPayload.annotationColor = "#ffd400";
        }
        const retryRes = await this.callLocalWriteBridge(healedPayload);
        if (retryRes.ok) wbRes = retryRes;
        else wbRes = retryRes;
      }
      if (wbRes.ok && wbRes.key) {
        const zKey = String(wbRes.key).toUpperCase();
        rec.zoteroKey = zKey;
        rec._localOnly = false;
        rec._pendingSync = false;
        delete rec._syncError;
        const lib = this.getIndexedLibraries().find((l) => l.apiPath === activeScope);
        if (lib && Array.isArray(lib.items) && wbRes.item) lib.items.push(wbRes.item);
        await this.saveLocalAnnotations();
        await this.saveIndexCache();
        this.rebuildSearchIndex();
        this.refreshPdfReaderViews(scopeKey);
        this.refreshWorkspaceViews();
        return true;
      }
      lastFail = Object.assign({ action: "create-annotation" }, wbRes);
    }
    const webScope = this.resolveWebApiScope(libraryScope);
    if (this.getApiKey() && webScope) {
      const payload = core.normalizeAnnotationPayloadForZotero(core.buildZoteroAnnotationWritePayload(rec, attachmentKey, 0));
      const url = core.buildWebApiUrl(webScope, "items", null);
      const res = await httpRequest({
        url,
        method: "POST",
        headers: core.getWebHeaders(this.getApiKey()),
        contentType: "application/json",
        body: JSON.stringify([payload]),
      });
      if (res.status >= 200 && res.status < 300 && res.json && res.json.successful && res.json.successful["0"]) {
        const created = res.json.successful["0"];
        const zKey = String((created.data && created.data.key) || created.key || "").toUpperCase();
        if (zKey) {
          rec.zoteroKey = zKey;
          rec._localOnly = false;
          rec._pendingSync = false;
          delete rec._syncError;
          const lib = this.getIndexedLibraries().find((l) => l.apiPath === targetScope || l.apiPath === webScope);
          if (lib && Array.isArray(lib.items)) lib.items.push(created);
          await this.saveLocalAnnotations();
          await this.saveIndexCache();
          this.rebuildSearchIndex();
          this.refreshPdfReaderViews(scopeKey);
          this.refreshWorkspaceViews();
          return true;
        }
      }
      lastFail = Object.assign({ action: "web-create-annotation" }, core.classifySyncWriteOutcome(res));
    }
    if (lastFail && !lastFail.retryable) {
      this.stampSyncErrorOnTarget(rec, lastFail, null);
      await this.saveLocalAnnotations();
      this.updateStatusBar();
    }
    return false;
  }

  async pushLocalAnnotationsForAttachment(libraryScope, attachmentKey) {
    const scopeKey = this.getAttachmentScopeKey(libraryScope, attachmentKey, "");
    const list = (this.localAnnotations.byAttachment && this.localAnnotations.byAttachment[scopeKey]) || [];
    const pending = list.filter((r) => r && r._localOnly && r._pendingSync !== false);
    const ovBucket = (this.localAnnotations.overrides && this.localAnnotations.overrides[scopeKey]) || null;
    const pendingOverrideKeys = ovBucket
      ? Object.keys(ovBucket).filter((k) => ovBucket[k] && !ovBucket[k].deleted && ovBucket[k]._pendingSync !== false)
      : [];
    if (!pending.length && !pendingOverrideKeys.length) {
      new Notice("No pending local annotations to push.");
      return 0;
    }
    if (!this.settings.enableWriteBackRequests) {
      new Notice("Enable 'Enable Zotero write-back requests' in Zotero Desk settings first.");
      return 0;
    }
    const webScope = this.resolveWebApiScope(libraryScope);
    if (!this.getApiKey() || !webScope) {
      new Notice("Configure a Zotero Web API key and User ID in Zotero Desk settings for Zotero sync-back.");
      return 0;
    }
    const url = core.buildWebApiUrl(webScope, "items", null);
    let pushed = 0;
    const targetScope = core.getLibraryScope(libraryScope).apiPath;
    const lib = this.getIndexedLibraries().find((l) => l.apiPath === targetScope || l.apiPath === webScope);
    for (let offset = 0; offset < pending.length; offset += 50) {
      const chunk = pending.slice(offset, offset + 50);
      const payloads = chunk.map((rec, idx) => core.normalizeAnnotationPayloadForZotero(core.buildZoteroAnnotationWritePayload(rec, attachmentKey, offset + idx)));
      const res = await httpRequest({
        url,
        method: "POST",
        headers: core.getWebHeaders(this.getApiKey()),
        contentType: "application/json",
        body: JSON.stringify(payloads),
      });
      if (res.status >= 200 && res.status < 300 && res.json && res.json.successful) {
        const suc = res.json.successful;
        Object.keys(suc).forEach((k) => {
          const idx = parseInt(k, 10);
          const created = suc[k];
          const rec = chunk[idx];
          if (rec && created) {
            rec.zoteroKey = String((created.data && created.data.key) || created.key || "").toUpperCase();
            rec._localOnly = false;
            rec._pendingSync = false;
            if (lib && Array.isArray(lib.items)) lib.items.push(created);
            pushed++;
          }
        });
      } else {
        new Notice("Zotero annotation push rejected (HTTP " + res.status + ") after " + pushed + " item(s).");
        break;
      }
    }
    for (let i = 0; i < pendingOverrideKeys.length; i++) {
      const annKey = pendingOverrideKeys[i];
      const ov = ovBucket[annKey];
      const patchObj = core.sanitizeAnnotationPatch(ov);
      delete patchObj.deleted;
      if (!Object.keys(patchObj).length) continue;
      const ok = await this.writeBackItemPatch(libraryScope, annKey, () => patchObj, "");
      if (ok) {
        delete ovBucket[annKey];
        if (!Object.keys(ovBucket).length) delete this.localAnnotations.overrides[scopeKey];
        pushed++;
      }
    }
    await this.saveLocalAnnotations();
    await this.saveIndexCache();
    this.rebuildSearchIndex();
    this.refreshPdfReaderViews();
    this.refreshWorkspaceViews();
    if (pushed > 0) new Notice("Pushed " + pushed + " annotation change(s) to Zotero.");
    return pushed;
  }

  async updateReaderAnnotation(scopeKey, annKey, patch, stateSpec) {
    const cleanPatch = core.sanitizeAnnotationPatch(patch);
    if (!Object.keys(cleanPatch).length) return false;
    const keyUp = String(annKey || "").toUpperCase();
    const list = (this.localAnnotations.byAttachment && this.localAnnotations.byAttachment[scopeKey]) || [];
    const localRec = list.find((r) => String(r.key || "").toUpperCase() === keyUp || String(r.zoteroKey || "").toUpperCase() === keyUp);
    if (localRec) {
      if (cleanPatch.annotationType !== undefined) localRec.annotationType = cleanPatch.annotationType;
      if (cleanPatch.annotationColor !== undefined) localRec.annotationColor = core.normalizeHex(cleanPatch.annotationColor, localRec.annotationColor);
      if (cleanPatch.annotationComment !== undefined) localRec.annotationComment = core.cleanAnnotationText(cleanPatch.annotationComment);
      if (cleanPatch.tags !== undefined) localRec.tags = cleanPatch.tags;
      localRec.dateModified = new Date().toISOString();
      await this.saveLocalAnnotations();
      this.refreshPdfReaderViews(scopeKey);
      this.scheduleBackgroundWorkspaceRefresh(350);
      if (this.settings.autoSyncReaderHighlights !== false && stateSpec && stateSpec.parentKey) {
        const noteFile = this.findNoteForZoteroKey(stateSpec.parentKey);
        if (noteFile instanceof TFile) this.syncItem(stateSpec.libraryScope || "users/0", stateSpec.parentKey, { quiet: true }).catch(() => {});
      }
      if (!localRec._localOnly && localRec.zoteroKey && this.hasWritableTransport((stateSpec && stateSpec.libraryScope) || "users/0")) {
        this.writeBackItemPatch((stateSpec && stateSpec.libraryScope) || "users/0", localRec.zoteroKey, () => cleanPatch, "Updated annotation in Zotero.", { itemType: "annotation" }).catch(() => {});
      }
      return true;
    }

    if (!this.localAnnotations.overrides || typeof this.localAnnotations.overrides !== "object") {
      this.localAnnotations.overrides = {};
    }
    if (!this.localAnnotations.overrides[scopeKey] || typeof this.localAnnotations.overrides[scopeKey] !== "object") {
      this.localAnnotations.overrides[scopeKey] = {};
    }
    const prevOv = this.localAnnotations.overrides[scopeKey][keyUp] || {};
    this.localAnnotations.overrides[scopeKey][keyUp] = Object.assign({}, prevOv, cleanPatch, {
      deleted: false,
      _pendingSync: true,
      dateModified: new Date().toISOString(),
    });
    await this.saveLocalAnnotations();
    this.refreshPdfReaderViews(scopeKey);
    this.scheduleBackgroundWorkspaceRefresh(350);
    if (this.settings.autoSyncReaderHighlights !== false && stateSpec && stateSpec.parentKey) {
      const noteFile = this.findNoteForZoteroKey(stateSpec.parentKey);
      if (noteFile instanceof TFile) this.syncItem(stateSpec.libraryScope || "users/0", stateSpec.parentKey, { quiet: true }).catch(() => {});
    }
    if (stateSpec && stateSpec.libraryScope && this.hasWritableTransport(stateSpec.libraryScope)) {
      this.writeBackItemPatch(stateSpec.libraryScope, keyUp, () => cleanPatch, "Updated Zotero annotation.", { itemType: "annotation" }).then(async (ok) => {
        if (ok && this.localAnnotations.overrides && this.localAnnotations.overrides[scopeKey]) {
          delete this.localAnnotations.overrides[scopeKey][keyUp];
          if (!Object.keys(this.localAnnotations.overrides[scopeKey]).length) {
            delete this.localAnnotations.overrides[scopeKey];
          }
          await this.saveLocalAnnotations();
          this.refreshPdfReaderViews(scopeKey);
          this.scheduleBackgroundWorkspaceRefresh(350);
        }
      }).catch(() => {});
    }
    return true;
  }

  async revertReaderAnnotationOverride(scopeKey, annKey, stateSpec) {
    const keyUp = String(annKey || "").toUpperCase();
    const bucket = this.localAnnotations.overrides && this.localAnnotations.overrides[scopeKey];
    if (!bucket || !bucket[keyUp]) return false;
    delete bucket[keyUp];
    if (!Object.keys(bucket).length) {
      delete this.localAnnotations.overrides[scopeKey];
    }
    await this.saveLocalAnnotations();
    this.refreshPdfReaderViews(scopeKey);
    this.scheduleBackgroundWorkspaceRefresh(350);
    if (this.settings.autoSyncReaderHighlights !== false && stateSpec && stateSpec.parentKey) {
      const noteFile = this.findNoteForZoteroKey(stateSpec.parentKey);
      if (noteFile instanceof TFile) this.syncItem(stateSpec.libraryScope || "users/0", stateSpec.parentKey, { quiet: true }).catch(() => {});
    }
    new Notice("Reverted local annotation edit.");
    return true;
  }

  async deleteReaderAnnotation(scopeKey, annKey, stateSpec) {
    const keyUp = String(annKey || "").toUpperCase();
    const list = (this.localAnnotations.byAttachment && this.localAnnotations.byAttachment[scopeKey]) || [];
    const removed = list.find((r) => String(r.key || "").toUpperCase() === keyUp) || null;
    const next = list.filter((r) => String(r.key || "").toUpperCase() !== keyUp);
    if (next.length !== list.length) {
      this.localAnnotations.byAttachment[scopeKey] = next;
      if (removed) {
        this._lastDeletedLocalAnnotation = { scopeKey, rec: JSON.parse(JSON.stringify(removed)) };
      }
      await this.saveLocalAnnotations();
      this.refreshPdfReaderViews(scopeKey);
      this.scheduleBackgroundWorkspaceRefresh(350);
      if (this.settings.autoSyncReaderHighlights !== false && stateSpec && stateSpec.parentKey) {
        const noteFile = this.findNoteForZoteroKey(stateSpec.parentKey);
        if (noteFile instanceof TFile) this.syncItem(stateSpec.libraryScope || "users/0", stateSpec.parentKey, { quiet: true }).catch(() => {});
      }
      const doc = getSafeDoc();
      if (doc && typeof doc.createDocumentFragment === "function") {
        const frag = doc.createDocumentFragment();
        const wrap = doc.createElement("div");
        wrap.className = "tzs-undo-notice";
        const span = doc.createElement("span");
        span.textContent = "Removed local annotation. ";
        wrap.appendChild(span);
        const undoBtn = doc.createElement("button");
        undoBtn.type = "button";
        undoBtn.className = "tzs-btn tzs-cc-mini-btn";
        undoBtn.textContent = "Undo";
        undoBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this.restoreLastDeletedLocalAnnotation().catch(() => {});
          if (notice && typeof notice.hide === "function") notice.hide();
        });
        wrap.appendChild(undoBtn);
        frag.appendChild(wrap);
        var notice = new Notice(frag, 6000);
      } else {
        new Notice("Removed local annotation.");
      }
      return true;
    }

    if (!this.localAnnotations.overrides || typeof this.localAnnotations.overrides !== "object") {
      this.localAnnotations.overrides = {};
    }
    if (!this.localAnnotations.overrides[scopeKey] || typeof this.localAnnotations.overrides[scopeKey] !== "object") {
      this.localAnnotations.overrides[scopeKey] = {};
    }
    this.localAnnotations.overrides[scopeKey][keyUp] = {
      deleted: true,
      _pendingSync: this.settings.enableWriteBackRequests !== false,
      dateModified: new Date().toISOString(),
    };
    await this.saveLocalAnnotations();
    this.refreshPdfReaderViews(scopeKey);
    this.scheduleBackgroundWorkspaceRefresh(350);
    if (this.settings.autoSyncReaderHighlights !== false && stateSpec && stateSpec.parentKey) {
      const noteFile = this.findNoteForZoteroKey(stateSpec.parentKey);
      if (noteFile instanceof TFile) this.syncItem(stateSpec.libraryScope || "users/0", stateSpec.parentKey, { quiet: true }).catch(() => {});
    }
    if (this.settings.enableWriteBackRequests !== false && this.zoteroWriteBridgeOnline && stateSpec && stateSpec.libraryScope) {
      const delRes = await this.callLocalWriteBridge({
        action: "delete-annotation",
        libraryScope: stateSpec.libraryScope || "users/0",
        itemKey: keyUp,
      });
      if (delRes.ok && this.localAnnotations.overrides && this.localAnnotations.overrides[scopeKey] && this.localAnnotations.overrides[scopeKey][keyUp]) {
        this.localAnnotations.overrides[scopeKey][keyUp]._pendingSync = false;
        await this.saveLocalAnnotations();
        new Notice("Deleted annotation in Zotero.");
        return true;
      }
    }
    new Notice("Removed annotation locally (queued for Zotero sync).");
    return true;
  }

  async saveLocalNoteEdit(noteRec, nextHtml, extraFields) {
    if (!noteRec || !noteRec.id) return false;
    if (!this.localAnnotations.noteOverrides || typeof this.localAnnotations.noteOverrides !== "object") {
      this.localAnnotations.noteOverrides = {};
    }
    const prev = this.localAnnotations.noteOverrides[noteRec.id] || {};
    const entry = Object.assign({}, prev, {
      key: String(noteRec.key || prev.key || "").toUpperCase(),
      libraryScope: noteRec.libraryScope || prev.libraryScope || "users/0",
      dateModified: new Date().toISOString(),
      _pendingSync: true,
    });
    if (typeof nextHtml === "string") entry.html = nextHtml;
    if (extraFields && typeof extraFields === "object") {
      if (Array.isArray(extraFields.tags)) entry.tags = extraFields.tags.slice();
      if (Array.isArray(extraFields.relatedIds)) entry.relatedIds = extraFields.relatedIds.slice();
    }
    this.localAnnotations.noteOverrides[noteRec.id] = entry;
    this._allNotesCache = null;
    this.invalidateMatrixCache();
    await this.saveLocalAnnotations();
    const activeEl = getSafeDoc() && getSafeDoc().activeElement;
    const inlineFocused = Boolean(activeEl && activeEl.closest && activeEl.closest(".tzs-cc-root .tzs-note-editor, .tzs-cc-root .tzs-note-inline-input"));
    if (!inlineFocused) {
      this.refreshSyncViews();
    } else if (typeof nextHtml === "string" && entry.key) {
      const liveLabel = core.extractNoteTitleSnippet(nextHtml, 96) || "Zotero Note";
      const suffix = ":note:" + entry.key;
      const docs = this.collectOpenDocuments();
      for (let di = 0; di < docs.length; di++) {
        const subEls = docs[di].querySelectorAll("[data-sub-id]");
        for (let si = 0; si < subEls.length; si++) {
          const sid = String((subEls[si].dataset && subEls[si].dataset.subId) || "");
          if (sid.endsWith(suffix)) {
            const lblEl = subEls[si].querySelector(".tzs-sub-label");
            if (lblEl) {
              lblEl.textContent = liveLabel;
              setObsTip(lblEl, liveLabel);
            }
          }
        }
      }
    }

    if (this.settings.autoSyncNoteEdits !== false) {
      const exportedFile = this.findExportedVaultNote(entry.key);
      if (exportedFile instanceof TFile) {
        this.syncExportedVaultNoteSilent(exportedFile, noteRec, entry).catch(() => {});
      }
      if (this.hasWritableTransport(noteRec.libraryScope || "users/0")) {
        if (!this._noteAutoPushTimers) this._noteAutoPushTimers = new Map();
        const prevTimer = this._noteAutoPushTimers.get(noteRec.id);
        if (prevTimer) clearTimeout(prevTimer);
        const timer = setTimeout(() => {
          if (this._noteAutoPushTimers) this._noteAutoPushTimers.delete(noteRec.id);
          this.pushLocalNoteEditToZotero(noteRec, { quiet: true }).catch(() => {});
        }, 2000);
        this._noteAutoPushTimers.set(noteRec.id, timer);
      }
    }
    return true;
  }

  async syncExportedVaultNoteSilent(file, noteRec, entry) {
    if (!(file instanceof TFile) || !noteRec) return false;
    const mdBody = core.convertNoteHtmlToMarkdown((entry && typeof entry.html === "string" ? entry.html : null) || noteRec.rawHtml || noteRec.fullText || "", {
      highlightMode: this.getActiveHighlightMode(),
      paletteSlots: this.getActivePalette(),
    });
    const fmLines = [
      "---",
      'zotero_note_key: "' + String((entry && entry.key) || noteRec.key || "").toUpperCase() + '"',
      'zotero_library: "' + String((entry && entry.libraryScope) || noteRec.libraryScope || "users/0") + '"',
    ];
    if (noteRec.parentItemId) {
      const pk = String(noteRec.parentItemId).split(":").pop() || "";
      if (pk) fmLines.push('zotero_parent_key: "' + pk + '"');
    }
    if (noteRec.selectUri) fmLines.push('zotero_uri: "' + noteRec.selectUri + '"');
    const srcTags = (entry && Array.isArray(entry.tags)) ? entry.tags : (Array.isArray(noteRec.tags) ? noteRec.tags : []);
    if (srcTags.length) {
      const cleanTags = [];
      const seenTags = new Set();
      srcTags.forEach((t) => {
        const sanitized = core.sanitizeObsidianTag(t);
        if (sanitized && !seenTags.has(sanitized.toLowerCase())) {
          seenTags.add(sanitized.toLowerCase());
          cleanTags.push(sanitized);
        }
      });
      if (cleanTags.length) {
        fmLines.push("tags:");
        cleanTags.forEach((t) => fmLines.push('  - "' + t + '"'));
      }
    }
    fmLines.push("---", "");
    const docText = fmLines.join("\n") + mdBody + "\n";
    await this.app.vault.modify(file, docText);
    return true;
  }

  async revertLocalNoteEdit(noteId) {
    if (this._noteAutoPushTimers && this._noteAutoPushTimers.has(noteId)) {
      clearTimeout(this._noteAutoPushTimers.get(noteId));
      this._noteAutoPushTimers.delete(noteId);
    }
    const map = this.localAnnotations && this.localAnnotations.noteOverrides;
    if (!map || !map[noteId]) return false;
    delete map[noteId];
    this._allNotesCache = null;
    this.invalidateMatrixCache();
    await this.saveLocalAnnotations();
    this.refreshSyncViews();
    new Notice("Reverted local note edits.");
    return true;
  }

  async pushLocalNoteEditToZotero(noteRec, opts) {
    const quiet = Boolean(opts && opts.quiet);
    if (!noteRec || !noteRec.key) {
      if (!quiet) new Notice("No Zotero note key available for write-back.");
      return false;
    }
    if (this.settings.enableWriteBackRequests === false) {
      if (!quiet) new Notice("Enable 'Enable Zotero 2-way write-back' in Zotero Desk settings first.");
      return false;
    }
    if (!this.hasWritableTransport(noteRec.libraryScope || "users/0") && quiet) return false;
    const ov = (this.localAnnotations && this.localAnnotations.noteOverrides && this.localAnnotations.noteOverrides[noteRec.id]) || null;
    const html = (ov && typeof ov.html === "string") ? ov.html : String(noteRec.rawHtml || "");
    const patchTags = (ov && Array.isArray(ov.tags)) ? ov.tags.map((t) => ({ tag: t })) : null;
    const isCreateNew = Boolean(
      ov && (ov._createNew || /^LOCALN[A-Z0-9]+$/.test(String(noteRec.key || ""))) && ov.parentKey
    );
    const createParentKey = isCreateNew ? String(ov.parentKey || "").trim().toUpperCase() : "";
    let createdRemoteKey = "";
    let createdRemoteVersion = 0;
    let ok = false;
    let lastFail = null;
    if (this.zoteroWriteBridgeOnline) {
      const initialScope = noteRec.libraryScope || (ov && ov.libraryScope) || "users/0";
      const bridgePayload = isCreateNew
        ? {
            action: "upsert-note",
            libraryScope: initialScope,
            parentKey: createParentKey,
            html,
            tags: patchTags || undefined,
          }
        : {
            action: "upsert-note",
            libraryScope: initialScope,
            itemKey: noteRec.key,
            html,
            tags: patchTags || undefined,
          };
      let bRes = await this.callLocalWriteBridge(bridgePayload);
      if (!bRes.ok && bRes.selfHealable === "relocate_scope") {
        const lookupKey = isCreateNew ? createParentKey : noteRec.key;
        const relocated = this.findKeyAcrossLibraries(lookupKey, initialScope);
        if (relocated && relocated.libraryScope && relocated.libraryScope !== initialScope) {
          const retryPayload = Object.assign({}, bridgePayload, { libraryScope: relocated.libraryScope });
          const retryRes = await this.callLocalWriteBridge(retryPayload);
          if (retryRes.ok) {
            if (ov) ov.libraryScope = relocated.libraryScope;
            bRes = retryRes;
          }
        }
      }
      ok = Boolean(bRes && bRes.ok);
      if (ok && isCreateNew && bRes.key) {
        createdRemoteKey = String(bRes.key).trim().toUpperCase();
        createdRemoteVersion = Number(bRes.version) || 0;
      }
      if (!ok) lastFail = Object.assign({ action: "upsert-note" }, bRes);
    }
    if (!ok && this.getApiKey() && this.resolveWebApiScope(noteRec.libraryScope || "users/0")) {
      if (isCreateNew) {
        const webScope = this.resolveWebApiScope(noteRec.libraryScope || "users/0");
        const url = core.buildWebApiUrl(webScope, "items", null);
        const res = await httpRequest({
          url,
          method: "POST",
          headers: core.getWebHeaders(this.getApiKey()),
          contentType: "application/json",
          body: JSON.stringify([{
            itemType: "note",
            parentItem: createParentKey,
            note: html,
            tags: patchTags || [],
          }]),
        });
        if (res.status >= 200 && res.status < 300) {
          ok = true;
          const succObj = res.json && res.json.successful && res.json.successful["0"];
          const succKey = (succObj && (succObj.key || (succObj.data && succObj.data.key))) || (res.json && res.json.success && res.json.success["0"]) || "";
          if (succKey) createdRemoteKey = String(succKey).trim().toUpperCase();
          createdRemoteVersion = Number((succObj && succObj.version) || 0);
        } else {
          lastFail = Object.assign({ action: "web-create-note" }, core.classifySyncWriteOutcome(res));
        }
      } else {
        ok = await this.writeBackItemPatch(
          noteRec.libraryScope || "users/0",
          noteRec.key,
          () => (patchTags ? { note: html, tags: patchTags } : { note: html }),
          quiet ? "" : "Updated note in Zotero."
        );
        if (!ok && this._lastWriteBackError) lastFail = this._lastWriteBackError;
      }
    }
    if (ok) {
      const effScope = (ov && ov.libraryScope) || noteRec.libraryScope || "users/0";
      const oldKeyUp = String(noteRec.key || "").toUpperCase();
      const finalKeyUp = createdRemoteKey || oldKeyUp;
      const lib = this.getIndexedLibraries().find((l) => l.apiPath === effScope);
      if (lib && Array.isArray(lib.items)) {
        const nowIso = new Date().toISOString();
        let matched = false;
        for (let li = 0; li < lib.items.length; li++) {
          const it = lib.items[li];
          const d = (it && it.data) || it;
          const ik = String((d && d.key) || (it && it.key) || "").toUpperCase();
          if (ik === oldKeyUp || (finalKeyUp && ik === finalKeyUp)) {
            if (it && it.data) {
              it.key = finalKeyUp;
              if (createdRemoteVersion > 0) it.version = createdRemoteVersion;
              delete it._localCreated;
              it.data.key = finalKeyUp;
              if (createdRemoteVersion > 0) it.data.version = createdRemoteVersion;
              it.data.note = html;
              if (patchTags) it.data.tags = patchTags;
              it.data.dateModified = nowIso;
              delete it.data._localCreated;
            } else if (d) {
              d.key = finalKeyUp;
              d.note = html;
              if (patchTags) d.tags = patchTags;
              d.dateModified = nowIso;
              delete d._localCreated;
            }
            matched = true;
            break;
          }
        }
        if (!matched && isCreateNew && finalKeyUp) {
          lib.items.push({
            key: finalKeyUp,
            version: createdRemoteVersion,
            data: {
              key: finalKeyUp,
              version: createdRemoteVersion,
              itemType: "note",
              parentItem: createParentKey,
              note: html,
              tags: patchTags || [],
              relations: {},
              dateAdded: nowIso,
              dateModified: nowIso,
            },
          });
        }
        this.saveIndexCache().catch(() => {});
      }
      if (isCreateNew && createdRemoteKey && createdRemoteKey !== oldKeyUp) {
        const oldSubId = effScope + ":" + createParentKey + ":note:" + oldKeyUp;
        const newSubId = effScope + ":" + createParentKey + ":note:" + createdRemoteKey;
        if (this.browserState && this.browserState.selectedSubItemKey === oldSubId) {
          this.browserState.selectedSubItemKey = newSubId;
        }
        noteRec.key = createdRemoteKey;
        noteRec.id = effScope + ":note:" + createdRemoteKey;
      }
      if (this.localAnnotations.noteOverrides && this.localAnnotations.noteOverrides[ov ? (effScope + ":note:" + oldKeyUp) : noteRec.id]) {
        delete this.localAnnotations.noteOverrides[effScope + ":note:" + oldKeyUp];
      }
      if (this.localAnnotations.noteOverrides && this.localAnnotations.noteOverrides[noteRec.id]) {
        delete this.localAnnotations.noteOverrides[noteRec.id];
      }
      this._allNotesCache = null;
      this.invalidateMatrixCache();
      await this.saveLocalAnnotations();
      const openLeaves = this.app.workspace.getLeavesOfType(INSPECTOR_VIEW_TYPE)
        .concat(this.app.workspace.getLeavesOfType(VIEW_TYPE))
        .concat(this.app.workspace.getLeavesOfType(NOTE_VIEW_TYPE));
      const oldNoteId = effScope + ":note:" + oldKeyUp;
      const newNoteId = effScope + ":note:" + finalKeyUp;
      for (let i = 0; i < openLeaves.length; i++) {
        const v = openLeaves[i].view;
        if (v && (v._activeNoteId === noteRec.id || v._activeNoteId === oldNoteId)) {
          v._activeNoteId = newNoteId;
          if (v._noteStatusEl && v._noteStatusEl.isConnected) {
            v._noteStatusEl.textContent = "Synced";
            v._noteStatusEl.removeClass("is-edited");
          }
        }
      }
      const activeEl = getSafeDoc() && getSafeDoc().activeElement;
      const inlineFocused = Boolean(activeEl && activeEl.closest && activeEl.closest(".tzs-cc-root .tzs-note-editor, .tzs-cc-root .tzs-note-inline-input"));
      if (!inlineFocused) this.refreshSyncViews();
    } else if (!ok && ov && lastFail && !lastFail.retryable) {
      this.stampSyncErrorOnTarget(ov, lastFail, null);
      await this.saveLocalAnnotations();
      this.updateStatusBar();
    }
    return ok;
  }

  findKeyAcrossLibraries(itemKey, excludeScope) {
    const keyUp = String(itemKey || "").trim().toUpperCase();
    if (!keyUp) return null;
    const libs = this.getIndexedLibraries();
    for (let i = 0; i < libs.length; i++) {
      const lib = libs[i];
      if (!lib || (excludeScope && lib.apiPath === excludeScope)) continue;
      const items = Array.isArray(lib.items) ? lib.items : [];
      for (let j = 0; j < items.length; j++) {
        const it = items[j];
        const k = String((it && it.data && it.data.key) || (it && it.key) || "").toUpperCase();
        if (k === keyUp) {
          return { libraryScope: lib.apiPath || "users/0", item: it };
        }
      }
    }
    return null;
  }

  findSuggestedZoteroItemForFile(file) {
    if (!(file instanceof TFile) || !this.app || !this.app.metadataCache) return null;
    const cache = this.app.metadataCache.getFileCache(file);
    const fm = (cache && cache.frontmatter) || null;
    const rawCk = fm && (fm.citekey || fm["citation-key"] || fm.citationKey);
    const baseCk = file.basename.startsWith("@") ? file.basename.slice(1).split("_")[0] : "";
    const ck = String(rawCk || baseCk || "").replace(/^@/, "").trim();
    if (ck.length >= 4 && typeof this.getItemByCitekey === "function") {
      const hit = this.getItemByCitekey(ck);
      if (hit && hit.key) return { key: String(hit.key).toUpperCase(), libraryScope: hit.libraryScope || "users/0" };
    }
    const rawDoi = String((fm && fm.doi) || "").trim().toLowerCase().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
    if (rawDoi.length >= 6) {
      const libs = this.getIndexedLibraries();
      for (let i = 0; i < libs.length; i++) {
        const items = Array.isArray(libs[i] && libs[i].items) ? libs[i].items : [];
        for (let j = 0; j < items.length; j++) {
          const d = (items[j] && items[j].data) || items[j] || {};
          const dDoi = core.extractDoi(d).toLowerCase();
          if (dDoi && dDoi === rawDoi && d.key) {
            return { key: String(d.key).toUpperCase(), libraryScope: libs[i].apiPath || "users/0" };
          }
        }
      }
    }
    return null;
  }

  stampSyncErrorOnTarget(target, failRes, suggestion) {
    if (!target || typeof target !== "object" || !failRes) return;
    target._syncError = {
      status: Number(failRes.status || 0),
      code: String(failRes.code || "ERROR"),
      category: String(failRes.category || "server_bug"),
      action: String(failRes.action || "sync-write"),
      message: String(failRes.error || failRes.message || "Sync write rejected"),
      likelyPluginBug: Boolean(failRes.likelyPluginBug),
      retryable: Boolean(failRes.retryable),
      failedAtIso: new Date().toISOString(),
      suggestedKey: suggestion && suggestion.key ? String(suggestion.key).toUpperCase() : "",
      suggestedScope: suggestion && suggestion.libraryScope ? String(suggestion.libraryScope) : "",
    };
  }

  resetRecoverableSyncErrors() {
    const la = this.localAnnotations || {};
    let changed = false;
    const maybeClear = (obj) => {
      if (!obj || typeof obj !== "object" || !obj._syncError) return;
      const cat = String(obj._syncError.category || "");
      if (cat === "schema_bug" || cat === "server_bug" || cat === "bridge_unavailable" || cat === "offline" || cat === "rate_limit") {
        delete obj._syncError;
        changed = true;
      }
    };
    Object.values(la.noteOverrides || {}).forEach(maybeClear);
    Object.values(la.itemOverrides || {}).forEach(maybeClear);
    Object.values(la.overrides || {}).forEach((b) => { if (b && typeof b === "object") Object.values(b).forEach(maybeClear); });
    Object.values(la.byAttachment || {}).forEach((arr) => { if (Array.isArray(arr)) arr.forEach(maybeClear); });
    Object.values(la.pendingLitNotes || {}).forEach(maybeClear);
    Object.values(la.pendingSuiteAssets || {}).forEach(maybeClear);
    if (changed) {
      this.saveLocalAnnotations().catch(() => {});
    }
    return changed;
  }

  getPendingQueueEntries() {
    const entries = [];
    const la = this.localAnnotations || {};
    const makeItem = (bucket, id, meta, targetObj) => {
      const err = targetObj && targetObj._syncError && typeof targetObj._syncError === "object" ? targetObj._syncError : null;
      const isError = Boolean(err);
      return {
        bucket,
        id,
        scopeKey: meta.scopeKey || "",
        itemKey: meta.itemKey || "",
        libraryScope: meta.libraryScope || "users/0",
        label: meta.label || id,
        error: err,
        isError,
        isQueued: !isError,
        likelyPluginBug: Boolean(err && err.likelyPluginBug),
        category: err ? String(err.category || "server_bug") : "queued",
        suggestedKey: err && err.suggestedKey ? String(err.suggestedKey) : "",
        suggestedScope: err && err.suggestedScope ? String(err.suggestedScope) : "",
        targetRef: targetObj,
      };
    };

    if (la.byAttachment && typeof la.byAttachment === "object") {
      Object.keys(la.byAttachment).forEach((sk) => {
        if (String(sk).startsWith("vault:")) return;
        const splitIdx = sk.lastIndexOf(":");
        const libScope = splitIdx > 0 ? sk.slice(0, splitIdx) : "users/0";
        const attKey = splitIdx > 0 ? sk.slice(splitIdx + 1) : sk;
        const arr = la.byAttachment[sk];
        if (!Array.isArray(arr)) return;
        for (let i = 0; i < arr.length; i++) {
          const rec = arr[i];
          if (!rec || !rec._localOnly || rec.zoteroKey || rec._pendingSync === false) continue;
          const k = String(rec.key || ("idx-" + i));
          entries.push(makeItem("byAttachment", sk + "::" + k, {
            scopeKey: sk,
            itemKey: attKey,
            libraryScope: libScope,
            label: `PDF ${rec.annotationType || "highlight"} (${attKey}${rec.annotationPageLabel ? ", p." + rec.annotationPageLabel : ""})`,
          }, rec));
        }
      });
    }

    if (la.overrides && typeof la.overrides === "object") {
      Object.keys(la.overrides).forEach((sk) => {
        if (String(sk).startsWith("vault:")) return;
        const splitIdx = sk.lastIndexOf(":");
        const libScope = splitIdx > 0 ? sk.slice(0, splitIdx) : "users/0";
        const bucket = la.overrides[sk];
        if (!bucket || typeof bucket !== "object") return;
        Object.keys(bucket).forEach((ak) => {
          const ov = bucket[ak];
          if (!ov || ov._pendingSync !== true) return;
          entries.push(makeItem("overrides", sk + "::" + ak, {
            scopeKey: sk,
            itemKey: ak,
            libraryScope: libScope,
            label: `PDF Annotation ${ov.deleted ? "Delete" : "Edit"} (${ak})`,
          }, ov));
        });
      });
    }

    if (la.noteOverrides && typeof la.noteOverrides === "object") {
      Object.keys(la.noteOverrides).forEach((nid) => {
        const ov = la.noteOverrides[nid];
        if (!ov) return;
        entries.push(makeItem("noteOverrides", nid, {
          itemKey: ov.key || nid,
          libraryScope: ov.libraryScope || "users/0",
          label: `Zotero Note Edit (${ov.key || nid})`,
        }, ov));
      });
    }

    if (la.itemOverrides && typeof la.itemOverrides === "object") {
      Object.keys(la.itemOverrides).forEach((iid) => {
        const ov = la.itemOverrides[iid];
        if (!ov || typeof ov !== "object") return;
        const delta = (Array.isArray(ov.collectionsAdd) ? ov.collectionsAdd.length : 0)
          + (Array.isArray(ov.collectionsRemove) ? ov.collectionsRemove.length : 0)
          + (Array.isArray(ov.relationsAdd) ? ov.relationsAdd.length : 0)
          + (Array.isArray(ov.relationsRemove) ? ov.relationsRemove.length : 0)
          + (Array.isArray(ov.tagsAdd) ? ov.tagsAdd.length : 0)
          + (Array.isArray(ov.tagsRemove) ? ov.tagsRemove.length : 0);
        if (delta <= 0) return;
        entries.push(makeItem("itemOverrides", iid, {
          itemKey: ov.key || iid,
          libraryScope: ov.libraryScope || "users/0",
          label: `Item Tags/Collections (${ov.key || iid})`,
        }, ov));
      });
    }

    if (la.pendingLitNotes && typeof la.pendingLitNotes === "object" && core.shouldSyncLiteratureNoteToZotero(this.settings)) {
      Object.keys(la.pendingLitNotes).forEach((pid) => {
        const ent = la.pendingLitNotes[pid];
        if (!ent) return;
        entries.push(makeItem("pendingLitNotes", pid, {
          itemKey: ent.parentKey || pid,
          libraryScope: ent.libraryScope || "users/0",
          label: `Literature Note → ${ent.parentKey || "?"} (${ent.basename || ent.vaultPath || pid})`,
        }, ent));
      });
    }

    if (la.pendingSuiteAssets && typeof la.pendingSuiteAssets === "object" && this.settings.syncSuiteAssetsBackToZotero !== false) {
      Object.keys(la.pendingSuiteAssets).forEach((aid) => {
        const ent = la.pendingSuiteAssets[aid];
        if (!ent) return;
        entries.push(makeItem("pendingSuiteAssets", aid, {
          itemKey: ent.parentKey || aid,
          libraryScope: ent.libraryScope || "users/0",
          label: `Suite Asset → ${ent.parentKey || "?"} (${ent.title || ent.vaultPath || aid})`,
        }, ent));
      });
    }

    // Sort errors (bugs first, then other errors) before queued items
    entries.sort((a, b) => {
      const ra = a.isError ? (a.likelyPluginBug ? 0 : 1) : 2;
      const rb = b.isError ? (b.likelyPluginBug ? 0 : 1) : 2;
      return ra - rb;
    });
    return entries;
  }

  getPendingQueueCounts() {
    const entries = this.getPendingQueueEntries();
    let queued = 0;
    let errors = 0;
    let bugErrors = 0;
    let unmatched = 0;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (e.isError) {
        errors++;
        if (e.likelyPluginBug) bugErrors++;
        if (e.category === "not_found" && (e.bucket === "pendingLitNotes" || e.bucket === "pendingSuiteAssets")) {
          unmatched++;
        }
      } else {
        queued++;
      }
    }
    return { total: entries.length, queued, errors, bugErrors, unmatched };
  }

  getPendingLocalEditCount() {
    return this.getPendingQueueCounts().total;
  }

  async dismissPendingQueueEntry(entry) {
    if (!entry || !this.localAnnotations) return false;
    const la = this.localAnnotations;
    let removed = false;
    if (entry.bucket === "byAttachment" && la.byAttachment && la.byAttachment[entry.scopeKey]) {
      const arr = la.byAttachment[entry.scopeKey];
      const idx = arr.indexOf(entry.targetRef);
      if (idx >= 0) {
        arr.splice(idx, 1);
        removed = true;
      }
    } else if (entry.bucket === "overrides" && la.overrides && la.overrides[entry.scopeKey]) {
      if (entry.itemKey in la.overrides[entry.scopeKey]) {
        delete la.overrides[entry.scopeKey][entry.itemKey];
        if (!Object.keys(la.overrides[entry.scopeKey]).length) delete la.overrides[entry.scopeKey];
        removed = true;
      }
    } else if (entry.bucket === "noteOverrides" && la.noteOverrides && entry.id in la.noteOverrides) {
      delete la.noteOverrides[entry.id];
      this._allNotesCache = null;
      removed = true;
    } else if (entry.bucket === "itemOverrides" && la.itemOverrides && entry.id in la.itemOverrides) {
      delete la.itemOverrides[entry.id];
      removed = true;
    } else if (entry.bucket === "pendingLitNotes" && la.pendingLitNotes && entry.id in la.pendingLitNotes) {
      delete la.pendingLitNotes[entry.id];
      removed = true;
    } else if (entry.bucket === "pendingSuiteAssets" && la.pendingSuiteAssets && entry.id in la.pendingSuiteAssets) {
      delete la.pendingSuiteAssets[entry.id];
      removed = true;
    }
    if (removed) {
      await this.saveLocalAnnotations();
      this.updateStatusBar();
      this.refreshWorkspaceViews();
    }
    return removed;
  }

  async clearUnmatchedQueueEntries() {
    const entries = this.getPendingQueueEntries().filter(
      (e) => e.isError && e.category === "not_found" && (e.bucket === "pendingLitNotes" || e.bucket === "pendingSuiteAssets")
    );
    let count = 0;
    for (let i = 0; i < entries.length; i++) {
      const ok = await this.dismissPendingQueueEntry(entries[i]);
      if (ok) count++;
    }
    return count;
  }

  async relinkPendingLitNote(entry, newKey, newScope) {
    if (!entry || entry.bucket !== "pendingLitNotes" || !entry.targetRef || !newKey) return false;
    const keyUp = String(newKey).trim().toUpperCase();
    const scope = String(newScope || entry.libraryScope || "users/0").trim() || "users/0";
    const la = this.localAnnotations;
    if (!la.pendingLitNotes) return false;
    const oldId = entry.id;
    const nextId = scope + ":litnote:" + keyUp;
    const updated = Object.assign({}, entry.targetRef, {
      id: nextId,
      libraryScope: scope,
      parentKey: keyUp,
      dateModified: new Date().toISOString(),
    });
    delete updated._syncError;
    if (oldId !== nextId) delete la.pendingLitNotes[oldId];
    la.pendingLitNotes[nextId] = updated;
    await this.saveLocalAnnotations();
    await this.probeLocalApi();
    const ok = await this.pushLiteratureNoteToZotero(updated, { quiet: false });
    this.updateStatusBar();
    return ok;
  }

  async retrySingleQueueEntry(entry) {
    if (!entry || !entry.targetRef) return false;
    delete entry.targetRef._syncError;
    await this.saveLocalAnnotations();
    await this.probeLocalApi();
    let ok = false;
    if (entry.bucket === "byAttachment") {
      ok = await this.pushSingleLocalAnnotation(entry.scopeKey, entry.targetRef, entry.libraryScope, entry.itemKey);
    } else if (entry.bucket === "pendingLitNotes") {
      ok = await this.pushLiteratureNoteToZotero(entry.targetRef, { quiet: false });
    } else if (entry.bucket === "pendingSuiteAssets") {
      ok = await this.pushSuiteAssetToZotero(entry.targetRef, { quiet: false });
    } else if (entry.bucket === "noteOverrides") {
      const rec = this.getAllZoteroNotes().find((n) => n.id === entry.id) || {
        id: entry.id,
        key: entry.itemKey,
        libraryScope: entry.libraryScope,
        rawHtml: entry.targetRef.html || "",
      };
      ok = await this.pushLocalNoteEditToZotero(rec, { quiet: false });
    } else {
      const flushRes = await this.flushPendingLocalEdits({ interactive: true, retryFailed: true });
      ok = flushRes.pushed > 0;
    }
    this.updateStatusBar();
    return ok;
  }

  async retryAllFailedQueueEntries(opts) {
    const entries = this.getPendingQueueEntries();
    for (let i = 0; i < entries.length; i++) {
      if (entries[i].targetRef && entries[i].targetRef._syncError) {
        delete entries[i].targetRef._syncError;
      }
    }
    await this.saveLocalAnnotations();
    await this.probeLocalApi();
    return this.flushPendingLocalEdits(Object.assign({}, opts || {}, { retryFailed: true }));
  }

  async openSyncBugReportInDoctor(anchorEl, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const errEntries = this.getPendingQueueEntries().filter((e) => e.isError);
    const report = core.buildScrubbedSyncBugReport(errEntries, {
      pluginVersion: (this.manifest && this.manifest.version) || core.PLUGIN_VERSION,
      localPort: Number(this.settings && this.settings.localPort) || 23119,
      localOnline: Boolean(this.zoteroLocalOnline),
      writeBridgeOnline: Boolean(this.zoteroWriteBridgeOnline),
      writeBridgeVersion: String(this._zoteroWriteBridgeVersion || ""),
    });
    let safeActiveIssue = report.activeIssue;
    let safePromptText = report.promptText;
    try {
      const keyPath = "_IRB_Key_Local_Only/pseudonyms.json";
      const af = this.app?.vault?.getAbstractFileByPath?.(keyPath);
      const exists = Boolean(af) || Boolean(this.app?.vault?.adapter?.exists && await this.app.vault.adapter.exists(keyPath));
      if (exists) {
        const reg = typeof window !== "undefined" ? window.__researcherSuiteRegistry : null;
        if (reg && typeof reg.scrubIrbText === "function") {
          const s1 = await reg.scrubIrbText(safeActiveIssue);
          const s2 = await reg.scrubIrbText(safePromptText);
          if (s1 && typeof s1.text === "string") safeActiveIssue = s1.text;
          if (s2 && typeof s2.text === "string") safePromptText = s2.text;
        } else {
          const rawJson = af ? await this.app.vault.read(af) : await this.app.vault.adapter.read(keyPath);
          const parsed = JSON.parse(String(rawJson || ""));
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Corrupt IRB store");
          const entries = Array.isArray(parsed.entries) ? parsed.entries : [];
          if (parsed.enabled !== false && entries.length > 0) {
            const pairs = [];
            for (const e of entries) {
              const p = String(e?.pseudonym || e?.token || e?.code || "").trim();
              if (!p) continue;
              const vals = [e?.real, e?.original, e?.realName, ...(Array.isArray(e?.aliases) ? e.aliases : [])];
              for (const v of vals) {
                const sv = String(v || "").trim();
                if (sv) pairs.push([sv, p]);
              }
            }
            pairs.sort((a, b) => b[0].length - a[0].length);
            for (const [real, pseudo] of pairs) {
              const esc = real.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
              const rx = new RegExp(esc, "gi");
              safeActiveIssue = safeActiveIssue.replace(rx, pseudo);
              safePromptText = safePromptText.replace(rx, pseudo);
            }
          }
        }
      }
    } catch (irbErr) {
      new Notice(`IRB Shield blocked sync bug report escalation: ${irbErr?.message || irbErr}`, 7000);
      return;
    }
    if (typeof openSuiteDoctorOrFallback === "function") {
      openSuiteDoctorOrFallback(this.app, {
        sourcePluginId: "taxonomy-zotero-sync",
        sourcePluginName: "Zotero Desk",
        initialTab: o.initialTab || (errEntries.some((e) => e.likelyPluginBug) ? "issue" : "doctor"),
        issueType: o.issueType || "bug",
        activeIssue: safeActiveIssue,
        initialPrompt: safePromptText,
        sourceEl: anchorEl || this._statusBarEl || null,
      });
    } else {
      new Notice(safeActiveIssue, 9000);
    }
  }

  notifySyncBugOnce(bugEntries) {
    const list = Array.isArray(bugEntries) ? bugEntries.filter((e) => e && e.likelyPluginBug) : [];
    if (!list.length) return;
    const report = core.buildScrubbedSyncBugReport(list, {
      pluginVersion: (this.manifest && this.manifest.version) || core.PLUGIN_VERSION,
      localPort: Number(this.settings && this.settings.localPort) || 23119,
      localOnline: Boolean(this.zoteroLocalOnline),
      writeBridgeOnline: Boolean(this.zoteroWriteBridgeOnline),
      writeBridgeVersion: String(this._zoteroWriteBridgeVersion || ""),
    });
    if (!this._notifiedSyncBugFingerprints) this._notifiedSyncBugFingerprints = new Set();
    if (report.fingerprint && this._notifiedSyncBugFingerprints.has(report.fingerprint)) return;
    if (report.fingerprint) this._notifiedSyncBugFingerprints.add(report.fingerprint);

    const doc = getSafeDoc();
    if (!doc || typeof doc.createDocumentFragment !== "function") {
      new Notice(report.activeIssue + " — Click the red Zotero status indicator to inspect or report via Suite Doctor.", 12000);
      return;
    }
    const frag = doc.createDocumentFragment();
    const wrap = doc.createElement("div");
    wrap.className = "tzs-sync-notice-wrap";
    const title = doc.createElement("div");
    title.className = "tzs-sync-notice-title";
    title.textContent = "Zotero Desk Sync Error (Auto-Heal Failed)";
    const msg = doc.createElement("div");
    msg.className = "tzs-sync-notice-msg";
    const first = report.groups[0];
    msg.textContent = first
      ? `${list.length} edit(s) rejected by Zotero (${first.code}${first.status ? " HTTP " + first.status : ""}: ${first.message}).`
      : `${list.length} edit(s) could not be synced to Zotero.`;
    const acts = doc.createElement("div");
    acts.className = "tzs-sync-notice-acts";
    const noticeRef = { n: null };
    const inspectBtn = doc.createElement("button");
    inspectBtn.type = "button";
    inspectBtn.className = "tzs-sync-notice-btn";
    inspectBtn.textContent = "Inspect Queue";
    inspectBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (noticeRef.n && typeof noticeRef.n.hide === "function") noticeRef.n.hide();
      this.openSyncSettingsModal(inspectBtn);
    });
    const reportBtn = doc.createElement("button");
    reportBtn.type = "button";
    reportBtn.className = "tzs-sync-notice-btn tzs-doctor-cta-btn";
    const rIcon = doc.createElement("span");
    rIcon.className = "tzs-doctor-cta-icon";
    if (typeof renderDoctorPulseSvg === "function") {
      bento.mountSvg(rIcon, renderDoctorPulseSvg(12));
    }
    const rLbl = doc.createElement("span");
    rLbl.textContent = "Report via Suite Doctor";
    reportBtn.appendChild(rIcon);
    reportBtn.appendChild(rLbl);
    reportBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (noticeRef.n && typeof noticeRef.n.hide === "function") noticeRef.n.hide();
      this.openSyncBugReportInDoctor(reportBtn, { initialTab: "issue", issueType: "bug" });
    });
    acts.appendChild(inspectBtn);
    acts.appendChild(reportBtn);
    wrap.appendChild(title);
    wrap.appendChild(msg);
    wrap.appendChild(acts);
    frag.appendChild(wrap);
    noticeRef.n = new Notice(frag, 14000);
  }

  computeCurrentStatusBarState() {
    const counts = this.getPendingQueueCounts();
    const topErrEntry = counts.errors > 0 ? this.getPendingQueueEntries().find((e) => e.isError) : null;
    const topError = topErrEntry && topErrEntry.error ? String(topErrEntry.error.message || "") : "";
    return core.resolveStatusBarState({
      port: Number(this.settings && this.settings.localPort) || 23119,
      isSyncing: Boolean(this._syncInFlight),
      isQuietSync: Boolean(this._syncInFlightQuiet),
      online: Boolean(this.zoteroLocalOnline),
      writeBridgeOnline: Boolean(this.zoteroWriteBridgeOnline),
      writeBridgeVersion: String(this._zoteroWriteBridgeVersion || ""),
      queuedCount: counts.queued,
      errorCount: counts.errors,
      bugErrorCount: counts.bugErrors,
      unmatchedCount: counts.unmatched,
      hasWebApiFallback: Boolean(this.getApiKey()),
      topError,
    });
  }

  syncHeaderStatusLights() {
    if (!this.app || !this.app.workspace || typeof this.app.workspace.getLeavesOfType !== "function") return;
    const online = Boolean(this.zoteroLocalOnline);
    const wbOnline = Boolean(this.zoteroWriteBridgeOnline);
    const sbMeta = this.computeCurrentStatusBarState();
    const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE);
    for (let i = 0; i < leaves.length; i++) {
      const root = leaves[i] && leaves[i].view && leaves[i].view.containerEl;
      if (!root) continue;
      const apiPill = root.querySelector('[data-tzs-api-pill="1"]');
      if (apiPill) {
        apiPill.toggleClass("is-ok", online);
        apiPill.toggleClass("is-outdated", !online);
        apiPill.setAttribute(
          "aria-label",
          online ? "Zotero Local API Online — Click for Sync Settings" : "Zotero Local API Offline — Click for Sync Settings"
        );
        setObsTip(
          apiPill,
          online
            ? ("Zotero Local HTTP API Online (localhost:" + this.settings.localPort + ")"
              + (wbOnline ? " · Local 2-Way Write Bridge Ready" : " · Read-Only (install Zotero Taxonomy Triage or configure Web API key for 2-way write-back)") + " · Click for Sync Settings")
            : ("Zotero Local HTTP API Offline (localhost:" + this.settings.localPort + ") — open Zotero Desktop with Local API enabled · Click for Sync Settings")
        );
      }
      const syncPill = root.querySelector('[data-tzs-sync-pill="1"]');
      if (syncPill) {
        syncPill.removeClass("is-ok", "is-outdated", "is-error", "is-syncing", "is-offline");
        syncPill.addClass(sbMeta.headerPillClass);
        const cfgCap = root.querySelector('[data-tzs-sync-cfg-btn="1"]');
        if (cfgCap) {
          cfgCap.removeClass("is-ok", "is-outdated", "is-error", "is-syncing", "is-offline");
          cfgCap.addClass(sbMeta.headerPillClass);
        }
        const dot = syncPill.querySelector(".tzs-sync-pulse-dot");
        if (dot) {
          dot.removeClass("is-green", "is-yellow", "is-orange", "is-cyan", "is-red", "is-offline");
          dot.addClass(sbMeta.dotClass);
        }
        const sLbl = syncPill.querySelector(".tzs-sync-label");
        if (sLbl) sLbl.textContent = sbMeta.headerLabel;
        setObsTip(syncPill, sbMeta.tooltip);
      }
    }
  }

  updateStatusBar() {
    this.syncHeaderStatusLights();
    if (!this._statusBarEl) return;
    const sbMeta = this.computeCurrentStatusBarState();
    this._statusBarEl.empty();
    this._statusBarEl.removeClass("is-ok", "is-pending", "is-syncing", "is-error", "is-offline");
    this._statusBarEl.addClass(sbMeta.statusBarClass);
    this._statusBarEl.createSpan({ cls: "tzs-sync-pulse-dot " + sbMeta.dotClass });
    this._statusBarEl.createSpan({ text: sbMeta.label });
    setObsTip(this._statusBarEl, sbMeta.tooltip);
  }

  async flushPendingLocalEdits(opts) {
    const interactive = Boolean(opts && opts.interactive);
    const retryFailed = Boolean(opts && opts.retryFailed);
    const la = this.localAnnotations || {};
    const countsBefore = this.getPendingQueueCounts();
    const totalPendingBefore = countsBefore.total;
    if (totalPendingBefore === 0) {
      return { pushed: 0, remaining: 0, errors: 0 };
    }
    if (!retryFailed && countsBefore.queued === 0) {
      // All remaining entries are circuit-broken errors; do not hammer Zotero every 45s
      this.updateStatusBar();
      return { pushed: 0, remaining: totalPendingBefore, errors: countsBefore.errors };
    }
    if (this.settings.enableWriteBackRequests === false) {
      if (interactive) {
        new Notice(totalPendingBefore + " local edit(s) stayed local (Enable Zotero 2-way write-back in Settings to push).");
      }
      return { pushed: 0, remaining: totalPendingBefore, errors: countsBefore.errors };
    }
    if (!this.zoteroWriteBridgeOnline && this.settings.useLocalApi) {
      await this.probeLocalApi();
    }
    if (!this.zoteroWriteBridgeOnline && !this.getApiKey()) {
      if (interactive) {
        new Notice(totalPendingBefore + " local edit(s) stayed local (restart Zotero with Aporia Atelier plugins for Local Write Bridge, or configure a Web API key in Settings).");
      }
      return { pushed: 0, remaining: totalPendingBefore, errors: countsBefore.errors };
    }

    const shouldAttempt = (targetObj) => retryFailed || !(targetObj && targetObj._syncError);
    let pushed = 0;

    // 1. Flush newly created local PDF annotations (byAttachment)
    const byAtt = la.byAttachment || {};
    const byAttScopes = Object.keys(byAtt);
    for (let s = 0; s < byAttScopes.length; s++) {
      const sk = byAttScopes[s];
      if (sk.startsWith("vault:")) continue;
      const splitIdx = sk.lastIndexOf(":");
      if (splitIdx <= 0) continue;
      const libScope = sk.slice(0, splitIdx);
      const attKey = sk.slice(splitIdx + 1);
      const arr = Array.isArray(byAtt[sk]) ? byAtt[sk] : [];
      for (let i = 0; i < arr.length; i++) {
        const rec = arr[i];
        if (!rec || !rec._localOnly || rec.zoteroKey || rec._pendingSync === false) continue;
        if (!shouldAttempt(rec)) continue;
        const ok = await this.pushSingleLocalAnnotation(sk, rec, libScope, attKey);
        if (ok) pushed++;
      }
    }

    // 2. Flush edited or deleted Zotero PDF annotations (overrides)
    const ovMap = la.overrides || {};
    const ovScopes = Object.keys(ovMap);
    for (let s = 0; s < ovScopes.length; s++) {
      const sk = ovScopes[s];
      if (sk.startsWith("vault:")) continue;
      const splitIdx = sk.lastIndexOf(":");
      const libScope = splitIdx > 0 ? sk.slice(0, splitIdx) : "users/0";
      const bucket = ovMap[sk];
      if (!bucket || typeof bucket !== "object") continue;
      const keys = Object.keys(bucket);
      for (let k = 0; k < keys.length; k++) {
        const annKey = keys[k];
        const ov = bucket[annKey];
        if (!ov || ov._pendingSync !== true) continue;
        if (!shouldAttempt(ov)) continue;
        if (ov.deleted) {
          if (this.zoteroWriteBridgeOnline) {
            const dRes = await this.callLocalWriteBridge({ action: "delete-annotation", libraryScope: libScope, itemKey: annKey });
            if (dRes.ok) {
              ov._pendingSync = false;
              delete ov._syncError;
              pushed++;
            } else if (!dRes.retryable) {
              this.stampSyncErrorOnTarget(ov, Object.assign({ action: "delete-annotation" }, dRes), null);
            }
          } else if (this.getApiKey() && this.resolveWebApiScope(libScope)) {
            const webScope = this.resolveWebApiScope(libScope);
            const headers = core.getWebHeaders(this.getApiKey());
            const url = core.buildWebApiUrl(webScope, "items/" + annKey, null);
            const cur = await httpRequest({ url, headers });
            if (cur.status === 404) {
              ov._pendingSync = false;
              delete ov._syncError;
              pushed++;
            } else if (cur.status === 200 && cur.json) {
              const ver = String(cur.json.version || (cur.json.data && cur.json.data.version) || 0);
              const delRes = await httpRequest({
                url,
                method: "DELETE",
                headers: Object.assign({}, headers, { "If-Unmodified-Since-Version": ver }),
              });
              if (delRes.status >= 200 && delRes.status < 300) {
                ov._pendingSync = false;
                delete ov._syncError;
                pushed++;
              }
            }
          }
        } else {
          const patchObj = core.sanitizeAnnotationPatch(ov);
          delete patchObj.deleted;
          if (Object.keys(patchObj).length) {
            const ok = await this.writeBackItemPatch(libScope, annKey, () => patchObj, "", { itemType: "annotation" });
            if (ok) {
              delete bucket[annKey];
              pushed++;
            } else if (this._lastWriteBackError && !this._lastWriteBackError.retryable) {
              this.stampSyncErrorOnTarget(ov, this._lastWriteBackError, null);
            }
          }
        }
      }
      if (!Object.keys(bucket).length) delete ovMap[sk];
    }

    // 3. Flush Zotero child/standalone note edits (noteOverrides)
    const noteMap = la.noteOverrides || {};
    const noteIds = Object.keys(noteMap);
    const allNotes = noteIds.length ? this.getAllZoteroNotes() : [];
    for (let i = 0; i < noteIds.length; i++) {
      const nid = noteIds[i];
      const ov = noteMap[nid];
      if (!shouldAttempt(ov)) continue;
      const rec = allNotes.find((n) => n.id === nid) || {
        id: nid,
        key: ov && ov.key,
        libraryScope: (ov && ov.libraryScope) || "users/0",
        rawHtml: (ov && ov.html) || "",
      };
      if (!rec || !rec.key) continue;
      const ok = await this.pushLocalNoteEditToZotero(rec, { quiet: true });
      if (ok) pushed++;
    }

    // 4. Flush item-level tags, collections & dc:relation edits (itemOverrides)
    const itemOvMap = la.itemOverrides || {};
    const itemOvIds = Object.keys(itemOvMap);
    for (let i = 0; i < itemOvIds.length; i++) {
      const iid = itemOvIds[i];
      const ov = itemOvMap[iid];
      if (!ov || !ov.key) continue;
      if (!shouldAttempt(ov)) continue;
      const ok = await this.writeBackItemPatch(
        ov.libraryScope || "users/0",
        ov.key,
        (d) => {
          const patch = {};
          if ((ov.collectionsAdd && ov.collectionsAdd.length) || (ov.collectionsRemove && ov.collectionsRemove.length)) {
            const set = new Set((Array.isArray(d.collections) ? d.collections : []).map((c) => String(c).toUpperCase()).filter(Boolean));
            (ov.collectionsRemove || []).forEach((k) => set.delete(String(k).toUpperCase()));
            (ov.collectionsAdd || []).forEach((k) => set.add(String(k).toUpperCase()));
            patch.collections = Array.from(set);
          }
          if ((ov.relationsAdd && ov.relationsAdd.length) || (ov.relationsRemove && ov.relationsRemove.length)) {
            let rel = d.relations;
            (ov.relationsRemove || []).forEach((u) => { rel = core.buildDcRelationRemovePayload(rel, u).relations; });
            (ov.relationsAdd || []).forEach((u) => { rel = core.buildDcRelationPatchPayload(rel, u).relations; });
            patch.relations = rel;
          }
          if ((ov.tagsAdd && ov.tagsAdd.length) || (ov.tagsRemove && ov.tagsRemove.length)) {
            const curTags = Array.isArray(d.tags) ? d.tags.map((t) => (typeof t === "string" ? t : String(t && t.tag || ""))).filter(Boolean) : [];
            const removeSet = new Set((ov.tagsRemove || []).map((t) => String(t).trim().toLowerCase()));
            const kept = curTags.filter((t) => !removeSet.has(t.trim().toLowerCase()));
            const seen = new Set(kept.map((t) => t.trim().toLowerCase()));
            (ov.tagsAdd || []).forEach((t) => {
              const clean = String(t || "").trim();
              if (clean && !seen.has(clean.toLowerCase())) {
                seen.add(clean.toLowerCase());
                kept.push(clean);
              }
            });
            patch.tags = kept.map((tag) => ({ tag }));
          }
          return patch;
        },
        ""
      );
      if (ok) {
        delete this.localAnnotations.itemOverrides[iid];
        pushed++;
      } else if (this._lastWriteBackError && !this._lastWriteBackError.retryable) {
        this.stampSyncErrorOnTarget(ov, this._lastWriteBackError, null);
      }
    }

    // 5. Flush Literature Notes queued for Zotero sync-back (respecting user opt-out!)
    if (la.pendingLitNotes && core.shouldSyncLiteratureNoteToZotero(this.settings)) {
      const litIds = Object.keys(la.pendingLitNotes);
      for (let i = 0; i < litIds.length; i++) {
        const entry = la.pendingLitNotes[litIds[i]];
        if (!entry || !shouldAttempt(entry)) continue;
        const ok = await this.pushLiteratureNoteToZotero(entry, { quiet: true });
        if (ok) pushed++;
      }
    }

    // 6. Flush Suite Assets (Visual Books, AI Summaries, Constellation)
    if (la.pendingSuiteAssets && this.settings.syncSuiteAssetsBackToZotero !== false) {
      const assetIds = Object.keys(la.pendingSuiteAssets);
      for (let i = 0; i < assetIds.length; i++) {
        const entry = la.pendingSuiteAssets[assetIds[i]];
        if (!entry || !shouldAttempt(entry)) continue;
        const ok = await this.pushSuiteAssetToZotero(entry, { quiet: true });
        if (ok) pushed++;
      }
    }

    await this.saveLocalAnnotations();
    const countsAfter = this.getPendingQueueCounts();
    const allErrors = countsAfter.errors > 0 ? this.getPendingQueueEntries().filter((e) => e.isError) : [];
    const bugErrors = allErrors.filter((e) => e.likelyPluginBug);
    if (bugErrors.length > 0) {
      this.notifySyncBugOnce(bugErrors);
    }
    if (interactive) {
      if (pushed > 0 && countsAfter.errors === 0) {
        new Notice("Synced " + pushed + " local change(s) to Zotero.");
      } else if (countsAfter.errors > 0) {
        const firstMsg = allErrors[0] && allErrors[0].error ? allErrors[0].error.message : "rejected by Zotero";
        const pushedPart = pushed > 0 ? ("Synced " + pushed + " change(s), but ") : "";
        new Notice(
          pushedPart + countsAfter.errors + " edit(s) failed to sync (" + firstMsg + "). Click the red Zotero status indicator to inspect.",
          9000
        );
      } else if (pushed === 0 && countsAfter.queued > 0) {
        new Notice(countsAfter.queued + " local edit(s) still queued — waiting for Zotero write-back.");
      }
    }
    this.updateStatusBar();
    return { pushed, remaining: countsAfter.total, errors: countsAfter.errors, queued: countsAfter.queued };
  }

  async openZoteroNoteInPane(noteRec, paneMode, sourceEl) {
    if (!noteRec || !noteRec.id) return null;
    if (noteRec.parentItemId) this.recordRecentlyRead(noteRec.parentItemId);
    const ws = this.app.workspace;
    let leaf = this.getTargetTabLeaf(paneMode || "tab", sourceEl);
    if (!leaf) leaf = ws.getLeaf("tab");
    await leaf.setViewState({
      type: NOTE_VIEW_TYPE,
      active: true,
      state: {
        noteId: noteRec.id,
        key: String(noteRec.key || "").toUpperCase(),
        libraryScope: noteRec.libraryScope || "users/0",
        title: noteRec.title || "Zotero Note",
      },
    });
    ws.revealLeaf(leaf);
    return leaf;
  }

  async exportZoteroNoteToVaultMd(noteRec, liveHtml) {
    if (!noteRec) return null;
    const folder = normalizePath((this.settings.literatureFolder || "_Literature_Notes") + "/_Zotero_Notes");
    await this.ensureFolder(folder);
    const title = String(noteRec.title || noteRec.key || "Zotero Note").trim();
    const safeName = core.sanitizeFilename(title, 85);
    const filePath = normalizePath(folder + "/" + safeName + ".md");
    const mdBody = core.convertNoteHtmlToMarkdown(liveHtml || noteRec.rawHtml || noteRec.fullText || "", {
      highlightMode: this.getActiveHighlightMode(),
      paletteSlots: this.getActivePalette(),
    });
    const fmLines = [
      "---",
      'zotero_note_key: "' + String(noteRec.key || "").toUpperCase() + '"',
      'zotero_library: "' + String(noteRec.libraryScope || "users/0") + '"',
    ];
    if (noteRec.parentItemId) {
      const pk = String(noteRec.parentItemId).split(":").pop() || "";
      if (pk) fmLines.push('zotero_parent_key: "' + pk + '"');
    }
    if (noteRec.selectUri) fmLines.push('zotero_uri: "' + noteRec.selectUri + '"');
    if (Array.isArray(noteRec.tags) && noteRec.tags.length) {
      const cleanTags = [];
      const seenTags = new Set();
      noteRec.tags.forEach((t) => {
        const sanitized = core.sanitizeObsidianTag(t);
        if (sanitized && !seenTags.has(sanitized.toLowerCase())) {
          seenTags.add(sanitized.toLowerCase());
          cleanTags.push(sanitized);
        }
      });
      if (cleanTags.length) {
        fmLines.push("tags:");
        cleanTags.forEach((t) => fmLines.push('  - "' + t + '"'));
      }
    }
    fmLines.push("---", "");
    const docText = fmLines.join("\n") + mdBody + "\n";
    let file = this.app.vault.getAbstractFileByPath(filePath);
    if (file instanceof TFile) {
      await this.app.vault.modify(file, docText);
    } else {
      file = await this.app.vault.create(filePath, docText);
    }
    const nk = String(noteRec.key || "").toUpperCase();
    const pk = noteRec.parentItemId ? String(noteRec.parentItemId).split(":").pop() || "" : "";
    if (nk && this._recentExportedByNoteKey) {
      this._recentExportedByNoteKey.set(nk, { file, parentKey: pk.toUpperCase() });
    }
    this.invalidateMatrixCache();
    if (pk && this.browserState) {
      const parentRowId = String(noteRec.libraryScope || "users/0") + ":" + pk.toUpperCase();
      const expSubId = parentRowId + ":vault:note-md:" + nk;
      if (this.browserState.expandedItemIds) this.browserState.expandedItemIds.add(parentRowId);
      this.browserState.selectedItemId = parentRowId;
      this.browserState.selectedSubItemKey = expSubId;
      this._pendingScrollToSubId = expSubId;
    }
    this.refreshWorkspaceViews();
    await this.openFileInObsidianPane(file, "tab");
    new Notice("Exported Zotero note to " + file.path);
    return file;
  }

  async showNoteInLibrary(noteRec) {
    if (!noteRec) return;
    if (this.browserState) {
      if (noteRec.parentItemId) {
        this.browserState.selectedItemId = noteRec.parentItemId;
        this.browserState.selectedSubItemKey = null;
      }
    }
    await this.openCommandCenter("sync");
    this.refreshWorkspaceViews();
  }

  isChildNoteOpenInInspector(ch) {
    if (!ch || ch.subType !== "note") return false;
    const inspLeaf = this.app.workspace.getLeavesOfType(INSPECTOR_VIEW_TYPE)[0] || null;
    const hostLeaf = inspLeaf || (!this.settings.rightCollapsed ? (this.app.workspace.getLeavesOfType(VIEW_TYPE)[0] || null) : null);
    if (!hostLeaf || !hostLeaf.view) return false;
    const st = hostLeaf.view.inspectorState;
    const rn = st && st.readingNote;
    if (rn) {
      if (rn.id && ch.noteId && rn.id === ch.noteId) return true;
      if (rn.key && ch.key && String(rn.key).toUpperCase() === String(ch.key).toUpperCase()) return true;
      return false;
    }
    return Boolean(this.browserState && this.browserState.selectedSubItemKey === ch.id && this.settings.noteFullPaneMode !== false);
  }

  flashInspectorNotePane() {
    const inspLeaf = this.app.workspace.getLeavesOfType(INSPECTOR_VIEW_TYPE)[0] || null;
    const hostLeaf = inspLeaf || (!this.settings.rightCollapsed ? (this.app.workspace.getLeavesOfType(VIEW_TYPE)[0] || null) : null);
    const root = hostLeaf && hostLeaf.view && hostLeaf.view.containerEl;
    if (!root || typeof root.querySelector !== "function") return;
    const pane = root.querySelector(".tzs-note-full-pane");
    if (!pane) return;
    pane.removeClass("is-soft-remind");
    void pane.offsetWidth;
    pane.addClass("is-soft-remind");
    setTimeout(() => {
      if (pane.isConnected) pane.removeClass("is-soft-remind");
    }, 1400);
  }

  openChildNoteInInspector(parentItem, ch) {
    if (!parentItem || !ch || ch.subType !== "note") return;
    this.recordRecentlyRead(parentItem.id);
    if (this.browserState) {
      this.browserState.selectedItemId = parentItem.id;
      this.browserState.selectedSubItemKey = ch.id;
    }
    const clearLeaves = this.app.workspace.getLeavesOfType(INSPECTOR_VIEW_TYPE).concat(this.app.workspace.getLeavesOfType(VIEW_TYPE));
    for (let i = 0; i < clearLeaves.length; i++) {
      const st = clearLeaves[i].view && clearLeaves[i].view.inspectorState;
      if (st && st.readingNote) st.readingNote = null;
    }
    const inspLeaf = this.app.workspace.getLeavesOfType(INSPECTOR_VIEW_TYPE)[0] || null;
    if (inspLeaf) {
      this.app.workspace.revealLeaf(inspLeaf);
    } else if (this.settings.rightPaneCollapsed || this.settings.rightCollapsed) {
      this.settings.rightPaneCollapsed = false;
      this.settings.rightCollapsed = false;
      this.saveSettings().catch(() => {});
    }
    this.refreshWorkspaceViews();
    setTimeout(() => this.flashInspectorNotePane(), 40);
  }

  async createChildNoteForItem(libraryPath, parentKey, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const quiet = Boolean(o.quiet);
    let scope = core.getLibraryScope(libraryPath || "users/0");
    const parentKeyUp = String(parentKey || "").trim().toUpperCase();
    if (!parentKeyUp) return null;
    if (!this.isLibraryScopeEditable(scope.apiPath)) {
      if (!quiet) new Notice("Cannot add child notes in a read-only group library.");
      return null;
    }
    let lib = this.getIndexedLibraries().find((l) => l.apiPath === scope.apiPath) || null;
    let rawParent = lib && Array.isArray(lib.items)
      ? lib.items.find((it) => String((it && it.data && it.data.key) || (it && it.key) || "").toUpperCase() === parentKeyUp)
      : null;
    if (!rawParent) {
      const relocated = this.findKeyAcrossLibraries(parentKeyUp, scope.apiPath);
      if (relocated && relocated.libraryScope) {
        scope = core.getLibraryScope(relocated.libraryScope);
        lib = this.getIndexedLibraries().find((l) => l.apiPath === scope.apiPath) || null;
        rawParent = relocated.item || null;
      }
    }
    if (!lib || !rawParent) {
      if (!quiet) new Notice("Parent item " + parentKeyUp + " not found in indexed Zotero library.");
      return null;
    }
    const parentData = rawParent.data || rawParent;
    if (parentData.itemType === "attachment" || parentData.itemType === "note" || parentData.itemType === "annotation") {
      if (!quiet) new Notice("Child notes can only be attached under top-level library items.");
      return null;
    }
    let initialHtml = "<p></p>";
    if (typeof o.initialHtml === "string" && o.initialHtml.trim()) {
      initialHtml = o.initialHtml;
    } else if ((o.template && typeof o.template === "object") || (typeof o.childTemplateId === "string" && o.childTemplateId !== "blank")) {
      const allLibItems = Array.isArray(lib.items) ? lib.items : [];
      const atts = allLibItems
        .map((x) => (x && x.data) || x)
        .filter((x) => x && x.itemType === "attachment" && String(x.parentItem || "").toUpperCase() === parentKeyUp);
      const primaryPdf = core.pickPrimaryPdfAttachment(atts) || atts[0] || null;
      const attKeys = new Set(atts.map((a) => String(a.key || "").toUpperCase()));
      const zAnns = allLibItems
        .map((x) => (x && x.data) || x)
        .filter((x) => x && x.itemType === "annotation" && attKeys.has(String(x.parentItem || "").toUpperCase()));
      let localAnns = [];
      const mergedOverrides = {};
      const byAtt = (this.localAnnotations && this.localAnnotations.byAttachment) || {};
      const ovByAtt = (this.localAnnotations && this.localAnnotations.overrides) || {};
      attKeys.forEach((ak) => {
        const sk = scope.apiPath + ":" + ak;
        if (Array.isArray(byAtt[sk])) localAnns = localAnns.concat(byAtt[sk]);
        if (ovByAtt[sk] && typeof ovByAtt[sk] === "object") Object.assign(mergedOverrides, ovByAtt[sk]);
      });
      const anns = core.mergeAttachmentAnnotations(zAnns, localAnns, mergedOverrides);
      const tplCfg = this.getImportTemplatesConfig();
      const activeTpl = templateCore.resolveTemplateForItem(parentData, tplCfg);
      initialHtml = templateCore.renderChildNoteHtmlFromTemplate(
        o.template || o.childTemplateId,
        parentData,
        anns,
        { library: scope, attachmentKey: primaryPdf ? primaryPdf.key : "" },
        this.getActivePalette(),
        { activeTemplate: activeTpl }
      );
    }
    const initialTags = Array.isArray(o.tags)
      ? o.tags.map((t) => String((t && t.tag) || t || "").trim()).filter(Boolean)
      : [];
    const nowIso = new Date().toISOString();
    let noteKeyUp = "";
    let noteVersion = 0;
    let syncedRemote = false;

    if (this.settings.enableWriteBackRequests !== false && this.zoteroWriteBridgeOnline) {
      let bRes = await this.callLocalWriteBridge({
        action: "upsert-note",
        libraryScope: scope.apiPath,
        parentKey: parentKeyUp,
        html: initialHtml,
        tags: initialTags.length ? initialTags : undefined,
      });
      if (!bRes.ok && bRes.selfHealable === "relocate_scope") {
        const relocated = this.findKeyAcrossLibraries(parentKeyUp, scope.apiPath);
        if (relocated && relocated.libraryScope && relocated.libraryScope !== scope.apiPath) {
          const retryRes = await this.callLocalWriteBridge({
            action: "upsert-note",
            libraryScope: relocated.libraryScope,
            parentKey: parentKeyUp,
            html: initialHtml,
            tags: initialTags.length ? initialTags : undefined,
          });
          if (retryRes.ok) {
            scope = core.getLibraryScope(relocated.libraryScope);
            lib = this.getIndexedLibraries().find((l) => l.apiPath === scope.apiPath) || lib;
            bRes = retryRes;
          }
        }
      }
      if (bRes && bRes.ok && bRes.key) {
        noteKeyUp = String(bRes.key).trim().toUpperCase();
        noteVersion = Number(bRes.version) || 0;
        syncedRemote = true;
      }
    }
    if (!syncedRemote && this.settings.enableWriteBackRequests !== false && this.getApiKey() && this.resolveWebApiScope(scope.apiPath)) {
      const webScope = this.resolveWebApiScope(scope.apiPath);
      const url = core.buildWebApiUrl(webScope, "items", null);
      const res = await httpRequest({
        url,
        method: "POST",
        headers: core.getWebHeaders(this.getApiKey()),
        contentType: "application/json",
        body: JSON.stringify([{
          itemType: "note",
          parentItem: parentKeyUp,
          note: initialHtml,
          tags: initialTags.map((tag) => ({ tag })),
        }]),
      });
      if (res.status >= 200 && res.status < 300) {
        const succObj = res.json && res.json.successful && res.json.successful["0"];
        const succKey = (succObj && (succObj.key || (succObj.data && succObj.data.key))) || (res.json && res.json.success && res.json.success["0"]) || "";
        if (succKey) {
          noteKeyUp = String(succKey).trim().toUpperCase();
          noteVersion = Number((succObj && succObj.version) || 0);
          syncedRemote = true;
        }
      }
    }

    if (!noteKeyUp) {
      noteKeyUp = "LOCALN" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
    }

    if (!Array.isArray(lib.items)) lib.items = [];
    const existingIdx = lib.items.findIndex(
      (it) => String((it && it.data && it.data.key) || (it && it.key) || "").toUpperCase() === noteKeyUp
    );
    const noteItemRecord = {
      key: noteKeyUp,
      version: noteVersion,
      _localCreated: !syncedRemote,
      data: {
        key: noteKeyUp,
        version: noteVersion,
        itemType: "note",
        parentItem: parentKeyUp,
        note: initialHtml,
        tags: initialTags.map((tag) => ({ tag })),
        relations: {},
        dateAdded: nowIso,
        dateModified: nowIso,
      },
    };
    if (existingIdx >= 0) lib.items[existingIdx] = noteItemRecord;
    else lib.items.push(noteItemRecord);

    const noteId = scope.apiPath + ":note:" + noteKeyUp;
    const parentRowId = scope.apiPath + ":" + parentKeyUp;
    const subItemId = parentRowId + ":note:" + noteKeyUp;
    if (!syncedRemote) {
      if (!this.localAnnotations.noteOverrides || typeof this.localAnnotations.noteOverrides !== "object") {
        this.localAnnotations.noteOverrides = {};
      }
      this.localAnnotations.noteOverrides[noteId] = {
        key: noteKeyUp,
        parentKey: parentKeyUp,
        parentTitle: String(parentData.title || parentData.shortTitle || parentKeyUp),
        libraryScope: scope.apiPath,
        libraryName: String(lib.name || scope.apiPath),
        html: initialHtml,
        tags: initialTags,
        dateAdded: nowIso,
        dateModified: nowIso,
        _pendingSync: true,
        _createNew: true,
      };
      await this.saveLocalAnnotations();
    }

    this._allNotesCache = null;
    this.invalidateMatrixCache();
    this.saveIndexCache().catch(() => {});

    if (this.browserState) {
      if (this.browserState.expandedItemIds) this.browserState.expandedItemIds.add(parentRowId);
      this.browserState.selectedItemId = parentRowId;
      this.browserState.selectedSubItemKey = subItemId;
    }
    this._pendingScrollToSubId = subItemId;
    if (o.focusEditor !== false) {
      this._pendingFocusNoteId = noteId;
    }

    const updatedRows = this.getSyncMatrixRows();
    const parentRow = updatedRows.find((r) => r.id === parentRowId) || { id: parentRowId, key: parentKeyUp, libraryScope: scope.apiPath };
    const childSub = (Array.isArray(parentRow.children) ? parentRow.children : []).find((c) => c.id === subItemId) || {
      id: subItemId,
      noteId,
      key: noteKeyUp,
      subType: "note",
      libraryScope: scope.apiPath,
      parentItemId: parentRowId,
    };

    if (o.openInInspector !== false) {
      this.openChildNoteInInspector(parentRow, childSub);
    } else {
      this.refreshWorkspaceViews();
    }

    if (!quiet) {
      const shortParent = String(parentData.title || parentData.shortTitle || parentKeyUp).slice(0, 56);
      new Notice(
        syncedRemote
          ? ("Created child note under \"" + shortParent + "\".")
          : ("Created local child note under \"" + shortParent + "\" (queued for Zotero sync).")
      );
    }
    return { ok: true, key: noteKeyUp, noteId, subItemId, parentRowId, syncedRemote };
  }

  async openAttachmentOrNoteTarget(target, opts) {
    if (!target) return false;
    const o = opts || {};
    const paneMode = o.paneMode || "tab";

    // 1. Direct Obsidian Vault file (MD, EXCAL, SVG, PDF)
    if (target.vaultPath) {
      const f = this.app.vault.getAbstractFileByPath(target.vaultPath);
      if (f instanceof TFile) {
        const extLow = String(f.extension || "").toLowerCase();
        if (!o.paneMode && (extLow === "svg" || ["png", "jpg", "jpeg", "webp", "gif"].indexOf(extLow) !== -1)) {
          this.openModalInWindow(new MediaLightboxModal(this.app, this, {
            mediaKind: "image",
            vaultPath: f.path,
            title: target.label || f.basename,
            filename: f.name,
            selectUri: target.selectUri || "",
          }), o.sourceEl);
          return true;
        }
        if (!o.paneMode && extLow === "pdf" && this.settings.defaultPdfOpenMode !== "zotero" && !o.preferExternal) {
          if (o.forceLightbox || this.settings.defaultPdfOpenMode === "lightbox") {
            this.openModalInWindow(new MediaLightboxModal(this.app, this, {
              mediaKind: "pdf",
              vaultPath: f.path,
              parentKey: target.parentKey || "",
              title: target.label || f.basename,
              filename: f.name,
              pageLabel: target.pageLabel || "1",
              zoteroUri: target.openUrl && /^zotero:\/\//i.test(target.openUrl) ? target.openUrl : "",
              selectUri: target.selectUri || "",
            }), o.sourceEl);
            return true;
          }
          await this.openPdfInReaderTab({
            vaultPath: f.path,
            parentKey: target.parentKey || "",
            title: target.label || f.basename,
            filename: f.name,
            pageLabel: target.pageLabel || "1",
            annotationKey: target.annotationKey || "",
          }, "tab", o.sourceEl);
          return true;
        }
        await this.openFileInObsidianPane(f, paneMode, o.sourceEl);
        return true;
      }
      return false;
    }

    const openUrl = String(target.openUrl || "").trim();

    // 2. Smart obsidian:// link resolution (open locally if present, graceful cross-vault Notice otherwise)
    if (/^obsidian:\/\/open\?/i.test(openUrl)) {
      const parsed = core.parseObsidianOpenUrl(openUrl);
      if (parsed) {
        const exact = this.app.vault.getAbstractFileByPath(parsed.file)
          || this.app.vault.getAbstractFileByPath(normalizePath(parsed.file));
        if (exact instanceof TFile) {
          await this.openFileInObsidianPane(exact, paneMode, o.sourceEl);
          return true;
        }
        const byName = this.app.vault.getFiles().find((f) => f.name.toLowerCase() === parsed.basename.toLowerCase());
        if (byName instanceof TFile) {
          await this.openFileInObsidianPane(byName, paneMode, o.sourceEl);
          return true;
        }
        if (!o.forceExternal && parsed.vault) {
          new Notice("Linked file lives in vault \"" + parsed.vault + "\" (" + parsed.basename + "). Not found in current vault.");
          return false;
        }
      }
    }

    // 3. In-tab PDF Reader (default) or Lightbox preview for Zotero-stored PDF / images / audio / video
    const badge = target.badge || {};
    const lbKind = badge.canLightbox || null;
    if (lbKind === "pdf" && target.attachmentKey && !o.preferExternal && (o.forceLightbox || this.settings.defaultPdfOpenMode !== "zotero")) {
      if (o.forceLightbox || this.settings.defaultPdfOpenMode === "lightbox") {
        this.openModalInWindow(new MediaLightboxModal(this.app, this, {
          mediaKind: "pdf",
          libraryScope: target.libraryScope || "users/0",
          attachmentKey: target.attachmentKey,
          parentKey: target.parentKey || "",
          filename: target.filename || "",
          contentType: target.contentType || "",
          title: target.label || target.filename || target.attachmentKey,
          pageLabel: target.pageLabel || "1",
          zoteroUri: /^zotero:\/\/open-pdf/i.test(openUrl) ? openUrl : "",
          selectUri: target.selectUri || "",
        }), o.sourceEl);
        return true;
      }
      await this.openPdfInReaderTab({
        libraryScope: target.libraryScope || "users/0",
        attachmentKey: target.attachmentKey,
        parentKey: target.parentKey || "",
        filename: target.filename || "",
        title: target.label || target.filename || target.attachmentKey,
        pageLabel: target.pageLabel || "1",
        annotationKey: target.annotationKey || "",
      }, o.paneMode || "tab", o.sourceEl);
      return true;
    }
    const isMediaLb = lbKind === "image" || lbKind === "audio" || lbKind === "video";
    if (isMediaLb && target.attachmentKey && !o.preferExternal) {
      this.openModalInWindow(new MediaLightboxModal(this.app, this, {
        mediaKind: lbKind,
        libraryScope: target.libraryScope || "users/0",
        attachmentKey: target.attachmentKey,
        filename: target.filename || "",
        contentType: target.contentType || "",
        title: target.label || target.filename || target.attachmentKey,
        pageLabel: target.pageLabel || "1",
        zoteroUri: /^zotero:\/\/open-pdf/i.test(openUrl) ? openUrl : "",
        selectUri: target.selectUri || "",
      }), o.sourceEl);
      return true;
    }

    // 4. External URLs (https://, http://) or explicit Zotero URIs
    if (openUrl && /^(zotero|https?|obsidian):\/\//i.test(openUrl)) {
      const win = typeof activeWindow !== "undefined" ? activeWindow : typeof window !== "undefined" ? window : null;
      if (win && typeof win.open === "function") {
        win.open(openUrl, "_external");
        return true;
      }
    }
    if (target.selectUri) return this.openZoteroTarget(target.selectUri);
    return false;
  }

  shouldInvertPdf(doc) {
    const mode = this.settings.pdfReaderTheme || "auto";
    if (mode === "dark" || mode === "black") return true;
    if (mode === "original" || mode === "snow" || mode === "sepia") return false;
    return this.getEffectiveTheme(doc) === "dark";
  }

  shouldInvertVisualPreview(doc) {
    const pref = this.settings && this.settings.visualPreviewTheme ? this.settings.visualPreviewTheme : "auto";
    if (pref === "dark") return true;
    if (pref === "original") return false;
    return this.getEffectiveTheme(doc) === "dark";
  }

  async openFileInObsidianPane(file, mode, sourceEl) {
    if (!(file instanceof TFile)) return false;
    const ws = this.app.workspace;
    let leaf = this.getTargetTabLeaf(mode, sourceEl);
    if (!leaf) leaf = ws.getLeaf("tab");
    await leaf.openFile(file);
    ws.revealLeaf(leaf);
    return true;
  }

  async openSearchResultInObsidian(hit, paneMode) {
    if (!hit) return false;
    const keyUp = String(hit.parentKey || "").toUpperCase();
    if (keyUp) {
      const noteFile = this.findNoteForZoteroKey(keyUp);
      if (noteFile instanceof TFile) {
        await this.openFileInObsidianPane(noteFile, paneMode || "tab");
        return true;
      }
    }
    if (hit.attachmentKey && this.settings.defaultPdfOpenMode !== "zotero") {
      if (this.settings.defaultPdfOpenMode === "lightbox") {
        this.openModalInWindow(new MediaLightboxModal(this.app, this, {
          mediaKind: "pdf",
          libraryScope: hit.libraryScope || "users/0",
          attachmentKey: hit.attachmentKey,
          parentKey: hit.parentKey || "",
          title: hit.displayLabel || "PDF Preview",
          pageLabel: hit.pageLabel || "1",
          zoteroUri: hit.zoteroUri || "",
          selectUri: hit.selectUri || "",
        }), null);
        return true;
      }
      const pdfPage = core.resolveAnnotationPdfPage(hit);
      await this.openPdfInReaderTab({
        libraryScope: hit.libraryScope || "users/0",
        attachmentKey: hit.attachmentKey,
        parentKey: hit.parentKey || "",
        title: hit.displayLabel || "PDF Reader",
        page: pdfPage,
        pageLabel: hit.pageLabel || String(pdfPage),
        annotationKey: hit.annotationKey || "",
        targetPosition: hit.position || null,
      }, paneMode || "tab");
      return true;
    }
    if (keyUp) {
      this.browserState.selectedItemId = (hit.libraryScope || "users/0") + ":" + keyUp;
      await this.openCommandCenter("sync");
      return true;
    }
    return false;
  }

  openItemContextMenu(ev, item, onRefresh, batchRows) {
    if (typeof Menu !== "function" || !item) return;
    const menu = new Menu();
    if (Array.isArray(batchRows) && batchRows.length > 1) {
      const missingBatch = batchRows.filter((r) => r.status === "missing");
      if (missingBatch.length > 0) {
        menu.addItem((mi) => mi.setTitle("Import Selected Missing (" + missingBatch.length + ")").setIcon("download").onClick(() => {
          this.batchSyncItems(missingBatch, { mode: "import-missing", label: missingBatch.length + " selected", onDone: onRefresh });
        }));
      }
      menu.addItem((mi) => mi.setTitle("Re-Sync All Selected (" + batchRows.length + ")").setIcon("refresh-cw").onClick(() => {
        this.batchSyncItems(batchRows, { mode: "sync-all", label: batchRows.length + " selected", onDone: onRefresh });
      }));
      menu.addSeparator();
    }
    const noteFile = item.notePath ? this.app.vault.getAbstractFileByPath(item.notePath) : null;
    if (noteFile instanceof TFile) {
      menu.addItem((mi) => mi.setTitle("Open Literature Note (New Tab)").setIcon("file-text").onClick(() => this.openFileInObsidianPane(noteFile, "tab")));
      menu.addItem((mi) => mi.setTitle("Open Note — Split Right").setIcon("split-square-horizontal").onClick(() => this.openFileInObsidianPane(noteFile, "split-right")));
      menu.addItem((mi) => mi.setTitle("Open Note — Split Down (Lower Pane)").setIcon("split-square-vertical").onClick(() => this.openFileInObsidianPane(noteFile, "split-down")));
      menu.addItem((mi) => mi.setTitle("Open Note — New Window").setIcon("external-link").onClick(() => this.openFileInObsidianPane(noteFile, "window")));
      menu.addSeparator();
    }
    if (item.hasPdf) {
      const pdfSpec = {
        attachmentKey: item.primaryPdf ? item.primaryPdf.key : "",
        parentKey: item.key,
        libraryScope: item.libraryScope,
        filename: item.primaryPdf ? item.primaryPdf.filename : "",
        title: item.title,
      };
      menu.addItem((mi) => mi.setTitle("Open PDF in Reader Tab").setIcon("book-open").onClick(() => this.openPdfInReaderTab(pdfSpec, "tab")));
      menu.addItem((mi) => mi.setTitle("Open PDF — Split Right").setIcon("split-square-horizontal").onClick(() => this.openPdfInReaderTab(pdfSpec, "split-right")));
      menu.addItem((mi) => mi.setTitle("Open PDF — Split Down").setIcon("split-square-vertical").onClick(() => this.openPdfInReaderTab(pdfSpec, "split-down")));
      menu.addItem((mi) => mi.setTitle("Open PDF — New Window").setIcon("external-link").onClick(() => this.openPdfInReaderTab(pdfSpec, "window")));
      menu.addItem((mi) => mi.setTitle("Quick Lightbox Preview").setIcon("eye").onClick(() => {
        this.openAttachmentOrNoteTarget(Object.assign({}, pdfSpec, {
          label: item.title,
          badge: { kind: "pdf", canLightbox: "pdf" },
          openUrl: item.pdfUri,
          selectUri: item.selectUri,
        }), { forceLightbox: true });
      }));
      menu.addItem((mi) => mi.setTitle("Open PDF in Zotero Reader").setIcon("arrow-up-right").onClick(() => this.openZoteroTarget(item.pdfUri)));
    }
    const effRows = Array.isArray(batchRows) && batchRows.length > 1 ? batchRows : [item];
    const isBatchMenu = effRows.length > 1;
    const isEditableMenu = effRows.every((r) => this.isLibraryScopeEditable(r && r.libraryScope));
    menu.addItem((mi) => mi.setTitle("Reveal in Zotero").setIcon("arrow-up-right").onClick(() => this.openZoteroTarget(item.selectUri)));
    menu.addSeparator();
    if (!isBatchMenu) {
      menu.addItem((mi) => {
        mi.setTitle(isEditableMenu ? "+ Add Child Note" : "+ Add Child Note (Read-only group)").setIcon("sticky-note");
        if (!isEditableMenu) {
          mi.setDisabled(true);
          return;
        }
        mi.onClick(async () => {
          await this.createChildNoteForItem(item.libraryScope, item.key, {
            sourceEl: (ev && ev.currentTarget) || null,
          });
          if (onRefresh) onRefresh();
        });
      });
      if (isEditableMenu) {
        menu.addItem((mi) => {
          mi.setTitle("+ Add Child Note from Template ▸").setIcon("layout-template");
          const populateChildTplMenu = (sub) => {
            const presets = (templateCore.CHILD_NOTE_PRESETS || []).filter((p) => p.id !== "blank");
            for (let pi = 0; pi < presets.length; pi++) {
              const pr = presets[pi];
              sub.addItem((smi) =>
                smi.setTitle("+ " + pr.name).setIcon("sticky-note").onClick(async () => {
                  await this.createChildNoteForItem(item.libraryScope, item.key, {
                    childTemplateId: pr.id,
                    sourceEl: (ev && ev.currentTarget) || null,
                  });
                  if (onRefresh) onRefresh();
                })
              );
            }
          };
          let subOk = false;
          if (typeof mi.setSubmenu === "function") {
            const sub = mi.setSubmenu();
            if (sub && typeof sub.addItem === "function") {
              populateChildTplMenu(sub);
              subOk = true;
            }
          }
          if (!subOk) {
            mi.onClick(() => this.openChildNoteTemplateMenu(ev, item, (ev && ev.currentTarget) || null, onRefresh));
          }
        });
      }
    }
    menu.addItem((mi) => mi.setTitle(item.notePath ? "Re-sync Literature Note" : "Create Literature Note").setIcon(item.notePath ? "refresh-cw" : "file-plus").onClick(async () => {
      await this.syncItem(item.libraryScope, item.key, { revealInDesk: true });
      if (onRefresh) onRefresh();
    }));
    if (!isBatchMenu) {
      menu.addItem((mi) => {
        mi.setTitle((item.notePath ? "Re-sync" : "Create") + " Literature Note with Template ▸").setIcon("layout-template");
        const tplCfg = this.getImportTemplatesConfig();
        const allTpls = templateCore.getAllTemplates(tplCfg);
        const populateLitTplMenu = (sub) => {
          for (let ti = 0; ti < allTpls.length; ti++) {
            const tpl = allTpls[ti];
            sub.addItem((smi) =>
              smi
                .setTitle((tpl.id === tplCfg.activeTemplateId ? "★ " : "") + tpl.name)
                .setIcon("layout-template")
                .onClick(async () => {
                  await this.syncItem(item.libraryScope, item.key, { templateId: tpl.id, revealInDesk: true });
                  if (onRefresh) onRefresh();
                })
            );
          }
          sub.addSeparator();
          sub.addItem((smi) =>
            smi
              .setTitle("Visual Import Template Studio…")
              .setIcon("sliders-horizontal")
              .onClick(() => this.openTemplateStudioModal((ev && ev.currentTarget) || null))
          );
        };
        let subOk = false;
        if (typeof mi.setSubmenu === "function") {
          const sub = mi.setSubmenu();
          if (sub && typeof sub.addItem === "function") {
            populateLitTplMenu(sub);
            subOk = true;
          }
        }
        if (!subOk) {
          mi.onClick(() => this.openLiteratureNoteTemplateMenu(ev, item, (ev && ev.currentTarget) || null, onRefresh));
        }
      });
    }
    if (item.children && item.children.length > 0) {
      const exp = this.browserState.expandedItemIds.has(item.id);
      menu.addItem((mi) => mi.setTitle(exp ? "Collapse Sub-Items" : "Expand Sub-Items (" + item.children.length + ")").setIcon(exp ? "chevron-up" : "chevron-down").onClick(() => {
        if (exp) this.browserState.expandedItemIds.delete(item.id);
        else this.browserState.expandedItemIds.add(item.id);
        if (onRefresh) onRefresh();
      }));
    }
    menu.addSeparator();
    this.appendSuiteItemContextActions(menu, item, batchRows, onRefresh, (ev && ev.currentTarget) || null, {
      isSuiteButton: false,
    });
    menu.addSeparator();
    menu.addItem((mi) =>
      mi
        .setTitle(
          isBatchMenu
            ? `Copy Citekeys (${effRows.length})`
            : "Copy Citekey (@" + item.citekey + ")"
        )
        .setIcon("copy")
        .onClick(async () => {
          const text = isBatchMenu
            ? effRows.map((r) => "@" + (r.citekey || r.key)).join(", ")
            : "@" + item.citekey;
          await copyTextSafe(text, getSafeDoc());
          new Notice(isBatchMenu ? `Copied ${effRows.length} citekeys.` : "Copied @" + item.citekey);
        })
    );
    menu.addItem((mi) =>
      mi
        .setTitle(isBatchMenu ? `Copy Zotero Links (${effRows.length})` : "Copy Zotero Link")
        .setIcon("link")
        .onClick(async () => {
          const text = isBatchMenu
            ? effRows.map((r) => r.selectUri).filter(Boolean).join("\n")
            : item.selectUri;
          await copyTextSafe(text, getSafeDoc());
          new Notice(isBatchMenu ? `Copied ${effRows.length} Zotero links.` : "Copied Zotero link.");
        })
    );
    menu.addSeparator();
    menu.addItem((mi) => {
      const baseLbl = isBatchMenu ? `+ Add Tag to ${effRows.length} Items…` : "+ Add Tag…";
      mi.setTitle(isEditableMenu ? baseLbl : `${baseLbl.replace(/…$/, "")} (Read-only group)`).setIcon("tag");
      if (!isEditableMenu) {
        mi.setDisabled(true);
        return;
      }
      mi.onClick(() =>
        this.promptAddTag(item.libraryScope, item.key, ev && ev.currentTarget, {
          rows: effRows,
          onRefresh,
        })
      );
    });
    menu.addItem((mi) => {
      const baseLbl = isBatchMenu ? `+ Add ${effRows.length} Items to Collection…` : "+ Add to Collection…";
      mi.setTitle(isEditableMenu ? baseLbl : `${baseLbl.replace(/…$/, "")} (Read-only group)`).setIcon("folder-plus");
      if (!isEditableMenu) {
        mi.setDisabled(true);
        return;
      }
      mi.onClick(() =>
        this.promptAddCollection(item.libraryScope, item.key, ev && ev.currentTarget, {
          rows: effRows,
          onRefresh,
        })
      );
    });
    if (!isBatchMenu) {
      menu.addItem((mi) => {
        mi.setTitle(isEditableMenu ? "+ Add Related Item…" : "+ Add Related Item (Read-only group)").setIcon("git-branch");
        if (!isEditableMenu) {
          mi.setDisabled(true);
          return;
        }
        mi.onClick(() => this.promptAddRelation(item.libraryScope, item.key, ev && ev.currentTarget));
      });
    }
    this.showMenu(menu, ev, null);
  }

  isLibraryScopeEditable(libraryScope) {
    const scope = core.getLibraryScope(libraryScope || "users/0");
    if (scope.type !== "group") return true;
    const lib = this.getIndexedLibraries().find((l) => l && l.apiPath === scope.apiPath);
    if (!lib) return true;
    return lib.editable !== false;
  }

  async patchZoteroItemTags(rowOrSpec, patch) {
    const p = patch && typeof patch === "object" ? patch : {};
    const scope = core.getLibraryScope((rowOrSpec && rowOrSpec.libraryScope) || "users/0").apiPath;
    const keyUp = String((rowOrSpec && (rowOrSpec.key || rowOrSpec.itemKey)) || "").trim().toUpperCase();
    if (!keyUp || !this.isLibraryScopeEditable(scope)) return false;
    const addList = (Array.isArray(p.add) ? p.add : []).map((t) => String(t || "").trim()).filter(Boolean);
    const removeSet = new Set(
      (Array.isArray(p.remove) ? p.remove : []).map((t) => String(t || "").trim().toLowerCase()).filter(Boolean)
    );
    const applyTagsToArray = (rawTags) => {
      const cur = (Array.isArray(rawTags) ? rawTags : [])
        .map((t) => (typeof t === "string" ? t.trim() : String((t && t.tag) || "").trim()))
        .filter(Boolean);
      const kept = cur.filter((t) => !removeSet.has(t.toLowerCase()));
      const seen = new Set(kept.map((t) => t.toLowerCase()));
      for (const a of addList) {
        if (!seen.has(a.toLowerCase())) {
          seen.add(a.toLowerCase());
          kept.push(a);
        }
      }
      return kept;
    };

    const rowObj = (rowOrSpec && Array.isArray(rowOrSpec.tags)) ? rowOrSpec : this.getItemByKey(keyUp, scope);
    if (rowObj) {
      rowObj.tags = applyTagsToArray(rowObj.tags);
    }

    if (this.hasWritableTransport(scope)) {
      const ok = await this.writeBackItemPatch(
        scope,
        keyUp,
        (d) => ({ tags: applyTagsToArray(d && d.tags).map((tag) => ({ tag })) }),
        ""
      );
      if (ok) return true;
    }

    const { id, entry } = this.getItemOverrideEntry(scope, keyUp);
    const prevAdd = Array.isArray(entry.tagsAdd) ? entry.tagsAdd : [];
    const prevRem = Array.isArray(entry.tagsRemove) ? entry.tagsRemove : [];
    entry.tagsAdd = prevAdd
      .filter((t) => !removeSet.has(String(t || "").trim().toLowerCase()))
      .concat(addList.filter((a) => !prevAdd.some((x) => String(x || "").trim().toLowerCase() === a.toLowerCase())));
    entry.tagsRemove = prevRem
      .filter((t) => !addList.some((a) => a.toLowerCase() === String(t || "").trim().toLowerCase()))
      .concat([...removeSet].filter((r) => !prevRem.some((x) => String(x || "").trim().toLowerCase() === r)));
    entry.dateModified = new Date().toISOString();
    this.cleanupItemOverrideEntry(id);
    await this.saveLocalAnnotations();
    return true;
  }

  async applyReadingTierToRows(rows, tierLabel, tierTag, onRefresh) {
    const targets = Array.isArray(rows) && rows.length ? rows.filter(Boolean) : [];
    if (!targets.length) return;
    const tierTags = ["triage-full-read", "triage-skim", "triage-parked", "#triage-tier-1", "#triage-tier-2", "#triage-tier-3", "triage-tier-1", "triage-tier-2", "triage-tier-3"];
    const zotNumTag = tierTag === "triage-full-read" ? "#triage-tier-1" : tierTag === "triage-skim" ? "#triage-tier-2" : tierTag === "triage-parked" ? "#triage-tier-3" : "";
    const addTags = [tierTag, zotNumTag].filter(Boolean);
    let updated = 0;
    for (const row of targets) {
      try {
        if (row.notePath) {
          const nf = this.app.vault.getAbstractFileByPath(row.notePath);
          if (nf instanceof TFile && this.app.fileManager && typeof this.app.fileManager.processFrontMatter === "function") {
            await this.app.fileManager.processFrontMatter(nf, (fm) => {
              if (tierLabel) fm.tpt_reading_tier = tierLabel;
              else delete fm.tpt_reading_tier;
            });
          }
        }
        if (typeof this.patchZoteroItemTags === "function") {
          await this.patchZoteroItemTags(row, {
            add: addTags,
            remove: tierTags.filter((t) => !addTags.includes(t)),
          });
        } else {
          const curTags = Array.isArray(row.tags)
            ? row.tags.filter((t) => !tierTags.includes(String(t).toLowerCase()))
            : [];
          for (const at of addTags) curTags.push(at);
          row.tags = curTags;
        }
        row.suiteSignals = core.extractRowSuiteSignals({
          frontmatter: Object.assign({}, row.frontmatter || {}, { tpt_reading_tier: tierLabel || "" }),
          tags: row.tags || [],
          attachments: row.children || [],
          hasExcalidraw: Boolean(row.excalPath),
          hasSvg: Boolean(row.svgPath),
        });
        row.suiteRank = row.suiteSignals.suiteRank;
        updated++;
      } catch (_err) {}
    }
    this.showNotice(
      tierLabel
        ? `Designated Reading Tier "${tierLabel}" on ${updated} item${updated === 1 ? "" : "s"}.`
        : `Cleared Reading Tier on ${updated} item${updated === 1 ? "" : "s"}.`
    );
    if (typeof onRefresh === "function") onRefresh();
    else if (typeof this.refreshWorkspaceViews === "function") this.refreshWorkspaceViews();
  }

  async launchTriageForRows(rows, opts) {
    const o = opts || {};
    const installed = (this.app.plugins && this.app.plugins.plugins) || {};
    const tpt = installed["taxonomy-pdf-triage"];
    if (!tpt) {
      this.showNotice("Install or enable Taxonomy Triage to analyze PDFs and Literature Notes.", 3500, o.sourceEl || null);
      return;
    }
    const list = (Array.isArray(rows) ? rows : []).filter(Boolean);
    if (!list.length) return;
    if (typeof tpt.openZoteroDeskTriageWorkspace === "function") {
      await tpt.openZoteroDeskTriageWorkspace(list, {
        title: o.title || "",
        modeHint: o.modeHint || "",
        skipTriagedDefault: o.skipTriagedDefault !== false,
        sourceEl: o.sourceEl || null,
      });
      return;
    }
    if (list.length === 1 && list[0].hasPdf && typeof tpt.analyzeZoteroPdf === "function") {
      await tpt.analyzeZoteroPdf({
        key: list[0].key,
        title: list[0].title,
        libraryScope: list[0].libraryScope,
      });
      return;
    }
    const noteFiles = list
      .map((r) => (r.notePath ? this.app.vault.getAbstractFileByPath(r.notePath) : null))
      .filter((f) => f instanceof TFile);
    if (noteFiles.length && typeof tpt.openBatchTriageModal === "function") {
      await tpt.openBatchTriageModal(noteFiles, o.title || `Taxonomy Triage (${noteFiles.length} Notes)`);
      return;
    }
    this.showNotice("Attach PDFs in Zotero or create Literature Notes first to run Taxonomy Triage.", 3500, o.sourceEl || null);
  }

  appendSuiteItemContextActions(menu, item, batchRows, onRefresh, sourceEl, opts) {
    if (!menu || !item) return;
    const o = opts || {};
    const installed = (this.app.plugins && this.app.plugins.plugins) || {};
    const tpt = installed["taxonomy-pdf-triage"];
    const tnt = installed["taxonomy-notetaker"];
    const qs = installed["qualitative-studio"];
    const con = installed["taxonomy-constellation"];
    const el = installed["evidence-loom"];
    const cpa = installed["citation-provenance"];
    const ao = installed["atelier-organon"];

    const rows = Array.isArray(batchRows) && batchRows.length > 1 ? batchRows : [item];
    const isBatch = rows.length > 1;
    const pdfRows = rows.filter((r) => r && r.hasPdf);
    const noteRows = rows.filter((r) => r && r.notePath);
    const triageableRows = rows.filter((r) => r && (r.hasPdf || r.notePath));
    const isEditable = rows.every((r) => this.isLibraryScopeEditable(r && r.libraryScope));
    const sig = item.suiteSignals || null;

    if (tpt) {
      const canTriageAny = triageableRows.length > 0;
      const triageTitle = isBatch
        ? `Taxonomy Triage: Batch Analyze ${rows.length} Selected Items…`
        : item.hasPdf
        ? "Taxonomy Triage: Analyze PDF…"
        : item.notePath
        ? "Taxonomy Triage: AI Semantic-Highlight Note…"
        : "Taxonomy Triage: Analyze Item (No PDF or Note)";
      menu.addItem((mi) => {
        mi.setTitle(triageTitle).setIcon("sparkles");
        if (!canTriageAny) {
          mi.setDisabled(true);
          return;
        }
        mi.onClick(() => {
          void this.launchTriageForRows(triageableRows, {
            title: isBatch ? `Taxonomy Triage (${triageableRows.length} Zotero Items)` : "Taxonomy Triage",
            sourceEl,
          });
        });
      });

      menu.addItem((mi) =>
        mi
          .setTitle("Inspect in Research Radar")
          .setIcon("radar")
          .onClick(() => {
            this.openSuiteCompanion("research-radar", item, sourceEl);
          })
      );

      if (!isBatch && sig && sig.hasVisualBook) {
        menu.addItem((mi) =>
          mi
            .setTitle("Open Visual Book")
            .setIcon("image")
            .onClick(() => {
              const vbChild = (item.children || []).find((c) => c.badge && c.badge.isVisualBook);
              if (vbChild) this.openAttachmentOrNoteTarget(vbChild, { sourceEl });
              else if (item.excalPath) {
                const ef = this.app.vault.getAbstractFileByPath(item.excalPath);
                if (ef instanceof TFile) this.openFileInObsidianPane(ef, "tab", sourceEl);
              } else if (item.svgPath) {
                const sf = this.app.vault.getAbstractFileByPath(item.svgPath);
                if (sf instanceof TFile) this.openFileInObsidianPane(sf, "tab", sourceEl);
              }
            })
        );
      }

      if (pdfRows.length > 0) {
        menu.addItem((mi) =>
          mi
            .setTitle(
              isBatch
                ? `Build Offline Visual Books (${pdfRows.length} PDFs · $0.00)…`
                : "Build Offline Visual Book ($0.00 — From Annotations)"
            )
            .setIcon("layout-dashboard")
            .onClick(async () => {
              if (typeof tpt.buildOfflineVisualBookForZoteroPdf === "function") {
                if (isBatch) {
                  await tpt.buildOfflineVisualBookForZoteroPdf({
                    rows: pdfRows,
                    sourceEl,
                  });
                } else {
                  await tpt.buildOfflineVisualBookForZoteroPdf({
                    key: item.key,
                    attachmentKey: item.primaryPdf ? item.primaryPdf.key : "",
                    title: item.title,
                    libraryScope: item.libraryScope,
                    notePath: item.notePath,
                    sourceEl,
                  });
                }
              } else {
                await this.launchTriageForRows(pdfRows, {
                  title: isBatch
                    ? `Offline Visual Books (${pdfRows.length} PDFs)`
                    : "Offline Visual Book",
                  modeHint: "offline-visuals",
                  skipTriagedDefault: false,
                  sourceEl,
                });
              }
            })
        );
      }
    }

    // Reading Tier Designation (Submenu when supported, flat fallback otherwise — matches Zotero Desktop)
    const curTier = String((sig && sig.triageTier) || "").toLowerCase();
    const populateTierMenu = (targetMenu) => {
      const tiers = [
        ["Full Read", "triage-full-read", "check-circle-2", "Full Read (#triage-tier-1)", curTier.includes("full")],
        ["Targeted Skim", "triage-skim", "eye", "Targeted Skim (#triage-tier-2)", curTier.includes("skim")],
        ["Parked", "triage-parked", "archive", "Parked (#triage-tier-3)", curTier.includes("park")],
      ];
      for (const [tLabel, tTag, ic, disp, isCur] of tiers) {
        targetMenu.addItem((tmi) => {
          tmi.setTitle((!isBatch && isCur ? "✓ " : "") + disp).setIcon(ic);
          tmi.onClick(() => void this.applyReadingTierToRows(rows, tLabel, tTag, onRefresh));
        });
      }
      if (isBatch || (sig && sig.triageLabel)) {
        targetMenu.addItem((tmi) =>
          tmi
            .setTitle("Clear Reading Tier")
            .setIcon("x")
            .onClick(() => void this.applyReadingTierToRows(rows, "", "", onRefresh))
        );
      }
    };
    if (!isEditable) {
      menu.addItem((mi) => {
        mi.setTitle(
          (isBatch ? `Designate Reading Tier (${rows.length})` : "Designate Reading Tier") + " (Read-only group)"
        )
          .setIcon("lock")
          .setDisabled(true);
      });
    } else {
      let tierSubOk = false;
      menu.addItem((mi) => {
        mi.setTitle(isBatch ? `Designate Reading Tier (${rows.length})` : "Designate Reading Tier").setIcon("bookmark");
        if (typeof mi.setSubmenu === "function") {
          populateTierMenu(mi.setSubmenu());
          tierSubOk = true;
        }
      });
      if (!tierSubOk) populateTierMenu(menu);
    }

    // Cascading Aporia Atelier Suite submenu (mirrors Zotero Desktop's "Aporia Atelier ▸" right-click submenu)
    const populateSuiteMenu = (sub) => {
      if (tpt) {
        sub.addItem((smi) =>
          smi.setTitle("Aporia Atelier Command Center").setIcon("sliders-horizontal").onClick(() => {
            this.openSuiteCompanion("command-center", item, sourceEl);
          })
        );
        if (typeof tpt.compileZoteroCollectionNotebookLMPacket === "function" && (noteRows.length > 0 || pdfRows.length > 0)) {
          sub.addItem((smi) =>
            smi
              .setTitle(isBatch ? `Compile NotebookLM Packet (${rows.length} Items)` : "Compile NotebookLM Packet")
              .setIcon("book-marked")
              .onClick(() => {
                void tpt.compileZoteroCollectionNotebookLMPacket(
                  rows,
                  isBatch ? `Selected Items (${rows.length})` : (item.title || item.citekey || item.key)
                );
              })
          );
        }
      }
      if (tnt && !isBatch && item.notePath) {
        sub.addItem((smi) =>
          smi.setTitle("Taxonomy Note-Taker: Open Literature Note").setIcon("highlighter").onClick(async () => {
            const nf = this.app.vault.getAbstractFileByPath(item.notePath);
            if (nf instanceof TFile) await this.openFileInObsidianPane(nf, "tab", sourceEl);
          })
        );
      }
      if (qs) {
        sub.addItem((smi) =>
          smi.setTitle("Open in Qualitative Studio").setIcon("tags").onClick(() => {
            this.openSuiteCompanion("qualitative-studio", item, sourceEl);
          })
        );
      }
      if (con) {
        sub.addItem((smi) =>
          smi.setTitle("Explore in Taxonomy Constellation").setIcon("network").onClick(() => {
            this.openSuiteCompanion("taxonomy-constellation", item, sourceEl);
          })
        );
      }
      if (el) {
        sub.addItem((smi) =>
          smi.setTitle("Open in Evidence Loom").setIcon("layers").onClick(() => {
            this.openSuiteCompanion("evidence-loom", item, sourceEl);
          })
        );
      }
      if (cpa) {
        sub.addItem((smi) =>
          smi
            .setTitle(isBatch ? `Audit Citation Provenance (${noteRows.length || rows.length})` : "Audit Citation Provenance")
            .setIcon("shield-check")
            .onClick(async () => {
              if (!isBatch && item.notePath) {
                const nf = this.app.vault.getAbstractFileByPath(item.notePath);
                if (nf instanceof TFile && typeof cpa.runAudit === "function") {
                  await cpa.runAudit(nf);
                  return;
                }
              }
              this.openSuiteCompanion("citation-provenance", item, sourceEl);
            })
        );
      }
      sub.addItem((smi) =>
        smi.setTitle("Library Sentinel: Open Hygiene & APA 7 Auditor").setIcon("shield-alert").onClick(() => {
          this.browserState.selectedItemId = item.id;
          void this.openCommandCenter("hygiene");
        })
      );
      if (ao) {
        sub.addItem((smi) =>
          smi.setTitle("Atelier Organon: Ask / Explain Paper").setIcon("compass").onClick(() => {
            this.browserState.selectedItemId = item.id;
            this.openSuiteCompanion("atelier-organon", item, sourceEl);
          })
        );
      }
      const hasAnyTriageAssets = rows.some((r) =>
        Boolean(
          r &&
            (r.notePath ||
              r.excalPath ||
              r.svgPath ||
              (r.suiteSignals && (r.suiteSignals.triageLabel || r.suiteSignals.hasVisualBook)))
        )
      );
      if (tpt && hasAnyTriageAssets) {
        sub.addSeparator();
        sub.addItem((smi) => {
          const baseUndo = isBatch ? `Undo / Clear [AI] Triage Assets (${rows.length})…` : "Undo / Clear [AI] Triage Assets…";
          smi.setTitle(isEditable ? baseUndo : `${baseUndo.replace(/…$/, "")} (Read-only group)`).setIcon("trash-2");
          if (!isEditable) {
            smi.setDisabled(true);
            return;
          }
          if (typeof smi.setWarning === "function") smi.setWarning(true);
          smi.onClick(async () => {
            if (typeof tpt.clearZoteroItemsTriageAssets === "function") {
              await tpt.clearZoteroItemsTriageAssets(
                rows,
                isBatch ? `${rows.length} selected Zotero items` : (item.title || item.key)
              );
              if (typeof onRefresh === "function") onRefresh();
            }
          });
        });
      }
    };

    if (o.isSuiteButton) {
      menu.addSeparator();
      populateSuiteMenu(menu);
    } else {
      let suiteSubOk = false;
      menu.addItem((mi) => {
        mi.setTitle("Aporia Atelier Suite").setIcon("sparkles");
        if (typeof mi.setSubmenu === "function") {
          populateSuiteMenu(mi.setSubmenu());
          suiteSubOk = true;
        }
      });
      if (!suiteSubOk) populateSuiteMenu(menu);
    }
  }

  openSubItemContextMenu(ev, parentItem, ch) {
    if (typeof Menu !== "function" || !ch) return;
    const srcEl = (ev && (ev.currentTarget || ev.target)) || null;
    const menu = new Menu();
    const tptSub = (this.app.plugins && this.app.plugins.plugins && this.app.plugins.plugins["taxonomy-pdf-triage"]) || null;
    if (ch.subType === "note") {
      menu.addItem((mi) => mi.setTitle("Read Note in Inspector").setIcon("book-open").onClick(() => {
        if (parentItem) this.openChildNoteInInspector(parentItem, ch);
      }));
      menu.addItem((mi) => mi.setTitle("Open Note in New Tab").setIcon("file-plus").onClick(() => {
        const noteRec = this.getAllZoteroNotes().find((n) => n.id === ch.noteId || n.key === ch.key) || {
          id: ch.noteId || ((parentItem ? parentItem.libraryScope : "users/0") + ":note:" + (ch.key || "")),
          key: ch.key || "",
          libraryScope: (parentItem && parentItem.libraryScope) || "users/0",
          parentItemId: parentItem ? parentItem.id : "",
          title: ch.label || "Zotero Note",
          rawHtml: ch.rawHtml || "",
          fullText: ch.fullText || "",
          selectUri: ch.selectUri || "",
        };
        this.openZoteroNoteInPane(noteRec, "tab", srcEl);
      }));
      if (parentItem) {
        const canAddSibling = this.isLibraryScopeEditable(parentItem.libraryScope);
        menu.addItem((mi) => {
          mi.setTitle(canAddSibling ? "+ Add Another Child Note" : "+ Add Child Note (Read-only group)").setIcon("sticky-note");
          if (!canAddSibling) {
            mi.setDisabled(true);
            return;
          }
          mi.onClick(() => this.createChildNoteForItem(parentItem.libraryScope, parentItem.key, { sourceEl: srcEl }));
        });
      }
      menu.addItem((mi) => mi.setTitle("Copy Note Text").setIcon("copy").onClick(async () => {
        await copyTextSafe(ch.fullText || "", getSafeDoc(srcEl));
        new Notice("Copied Zotero note text.");
      }));
      menu.addItem((mi) => mi.setTitle("Open in Zotero").setIcon("arrow-up-right").onClick(() => this.openZoteroTarget(ch.selectUri)));
      if (tptSub && String(ch.fullText || "").trim().length > 0) {
        menu.addSeparator();
        menu.addItem((mi) =>
          mi.setTitle("Taxonomy Triage: AI Semantic-Highlight Note…").setIcon("sparkles").onClick(async () => {
            const noteRec = this.getAllZoteroNotes().find((n) => n.id === ch.id || n.key === ch.key) || {
              id: ch.id,
              key: ch.key || "",
              libraryScope: (parentItem && parentItem.libraryScope) || "users/0",
              parentItemId: parentItem ? parentItem.id : "",
              title: ch.label || (parentItem && parentItem.title) || "Zotero Note",
              rawHtml: ch.rawHtml || "",
              fullText: ch.fullText || "",
              selectUri: ch.selectUri || "",
            };
            const mdFile = await this.exportZoteroNoteToVaultMd(noteRec, noteRec.rawHtml);
            if (mdFile && typeof tptSub.openBatchTriageModal === "function") {
              await tptSub.openBatchTriageModal([mdFile], "Taxonomy Triage", srcEl);
            }
          })
        );
      }
      if (parentItem) {
        menu.addSeparator();
        this.appendSuiteItemContextActions(menu, parentItem, [parentItem], () => this.refreshWorkspaceViews(), srcEl, {
          isSuiteButton: false,
        });
      }
      this.showMenu(menu, ev, null);
      return;
    }
    if (ch.vaultPath) {
      const f = this.app.vault.getAbstractFileByPath(ch.vaultPath);
      if (f instanceof TFile) {
        menu.addItem((mi) => mi.setTitle("Open in New Tab").setIcon("file-text").onClick(() => this.openFileInObsidianPane(f, "tab", srcEl)));
        menu.addItem((mi) => mi.setTitle("Split Right").setIcon("split-square-horizontal").onClick(() => this.openFileInObsidianPane(f, "split-right", srcEl)));
        menu.addItem((mi) => mi.setTitle("Split Down (Lower Pane)").setIcon("split-square-vertical").onClick(() => this.openFileInObsidianPane(f, "split-down", srcEl)));
        menu.addItem((mi) => mi.setTitle("New Window").setIcon("external-link").onClick(() => this.openFileInObsidianPane(f, "window", srcEl)));
        menu.addSeparator();
      }
    }
    if (ch.badge && ch.badge.kind === "pdf" && ch.attachmentKey) {
      const pdfSpec = {
        libraryScope: ch.libraryScope || (parentItem && parentItem.libraryScope) || "users/0",
        attachmentKey: ch.attachmentKey,
        parentKey: ch.parentKey || (parentItem && parentItem.key) || "",
        filename: ch.filename || "",
        title: (parentItem && parentItem.title) || ch.label,
      };
      menu.addItem((mi) => mi.setTitle("Open PDF in Reader Tab").setIcon("book-open").onClick(() => this.openPdfInReaderTab(pdfSpec, "tab", srcEl)));
      menu.addItem((mi) => mi.setTitle("Open PDF — Split Right").setIcon("split-square-horizontal").onClick(() => this.openPdfInReaderTab(pdfSpec, "split-right", srcEl)));
      menu.addItem((mi) => mi.setTitle("Open PDF — Split Down").setIcon("split-square-vertical").onClick(() => this.openPdfInReaderTab(pdfSpec, "split-down", srcEl)));
      menu.addItem((mi) => mi.setTitle("Open PDF — New Window").setIcon("external-link").onClick(() => this.openPdfInReaderTab(pdfSpec, "window", srcEl)));
      menu.addItem((mi) => mi.setTitle("Quick Lightbox Preview").setIcon("eye").onClick(() => this.openAttachmentOrNoteTarget(ch, { forceLightbox: true, sourceEl: srcEl })));
    } else if (ch.badge && ch.badge.canLightbox) {
      menu.addItem((mi) => mi.setTitle("Preview in Lightbox").setIcon("eye").onClick(() => this.openAttachmentOrNoteTarget(ch, { forceLightbox: true, sourceEl: srcEl })));
    }
    if (ch.openUrl && /^https?:\/\//i.test(ch.openUrl)) {
      menu.addItem((mi) => mi.setTitle("Open URL in Browser").setIcon("globe").onClick(() => this.openAttachmentOrNoteTarget(ch, { preferExternal: true, sourceEl: srcEl })));
    } else if (ch.openUrl && /^obsidian:\/\//i.test(ch.openUrl)) {
      if (ch.crossVaultName) {
        menu.addItem((mi) => mi.setTitle('Open in "' + ch.crossVaultName + '" Vault').setIcon("external-link").onClick(() => this.openAttachmentOrNoteTarget(ch, { forceExternal: true, sourceEl: srcEl })));
      }
      menu.addItem((mi) => mi.setTitle("Open in Obsidian (Resolve Vault)").setIcon("file-text").onClick(() => this.openAttachmentOrNoteTarget(ch, { sourceEl: srcEl })));
      menu.addItem((mi) => mi.setTitle("Launch External obsidian:// URI").setIcon("external-link").onClick(() => this.openAttachmentOrNoteTarget(ch, { forceExternal: true, sourceEl: srcEl })));
    }
    if (ch.selectUri) {
      menu.addItem((mi) => mi.setTitle("Open / Reveal in Zotero").setIcon("arrow-up-right").onClick(() => this.openZoteroTarget(ch.badge && ch.badge.kind === "pdf" ? ch.openUrl : ch.selectUri)));
    }
    if (tptSub && ch.vaultPath) {
      const vf = this.app.vault.getAbstractFileByPath(ch.vaultPath);
      if (vf instanceof TFile && (vf.extension === "pdf" || vf.extension === "md") && !/\.excalidraw\.md$/i.test(vf.path)) {
        menu.addSeparator();
        menu.addItem((mi) =>
          mi
            .setTitle(vf.extension === "md" ? "Taxonomy Triage: AI Semantic-Highlight Note…" : "Taxonomy Triage: Analyze PDF…")
            .setIcon("sparkles")
            .onClick(() => {
              if (typeof tptSub.openBatchTriageModal === "function") {
                void tptSub.openBatchTriageModal([vf], "Taxonomy Triage", srcEl);
              }
            })
        );
      }
    }
    if (parentItem) {
      menu.addSeparator();
      const canAddChild = this.isLibraryScopeEditable(parentItem.libraryScope);
      menu.addItem((mi) => {
        mi.setTitle(canAddChild ? "+ Add Child Note" : "+ Add Child Note (Read-only group)").setIcon("sticky-note");
        if (!canAddChild) {
          mi.setDisabled(true);
          return;
        }
        mi.onClick(() => this.createChildNoteForItem(parentItem.libraryScope, parentItem.key, { sourceEl: srcEl }));
      });
      menu.addSeparator();
      this.appendSuiteItemContextActions(menu, parentItem, [parentItem], () => this.refreshWorkspaceViews(), srcEl, {
        isSuiteButton: false,
      });
    }
    menu.addSeparator();
    menu.addItem((mi) => mi.setTitle("Copy Path / Link").setIcon("copy").onClick(async () => {
      await copyTextSafe(ch.vaultPath || ch.openUrl || ch.selectUri || "", getSafeDoc(srcEl));
      new Notice("Copied.");
    }));
    this.showMenu(menu, ev, null);
  }

  focusAnnotationInInspector(parentItem, ann, opts) {
    if (!parentItem || !ann) return;
    const o = opts && typeof opts === "object" ? opts : {};
    const pKey = ann.annotationKey || ann.id;
    if (this.browserState) {
      this.browserState.selectedItemId = parentItem.id;
      this.browserState.selectedSubItemKey = "ann:" + pKey;
    }
    const leaves = this.app.workspace
      .getLeavesOfType(INSPECTOR_VIEW_TYPE)
      .concat(this.app.workspace.getLeavesOfType(VIEW_TYPE));
    for (let i = 0; i < leaves.length; i++) {
      const st = leaves[i].view && leaves[i].view.inspectorState;
      if (!st) continue;
      st.readingNote = null;
      if (st.collapsedSections) st.collapsedSections.annotations = false;
      st.activeSection = "annotations";
      st.pendingScrollToSection = "annotations";
      if (st.slotFilter && st.slotFilter !== "all" && ann.slotId && st.slotFilter !== ann.slotId) {
        st.slotFilter = "all";
      }
      if (o.openLoupe && st.previewOpenAnnKeys && typeof st.previewOpenAnnKeys.add === "function") {
        st.previewOpenAnnKeys.add(pKey);
      }
    }
    this.refreshInspectorViews();
  }

  openAnnotationTargetInPdf(parentItem, ann, pdfChild, opts) {
    if (!ann) return Promise.resolve(false);
    const attKey = ann.attachmentKey
      || (pdfChild && pdfChild.attachmentKey)
      || (parentItem && parentItem.primaryPdf && parentItem.primaryPdf.key)
      || "";
    const pageStr = ann.pageLabel || String(core.resolveAnnotationPdfPage(ann) || 1);
    return this.openAttachmentOrNoteTarget({
      attachmentKey: attKey,
      parentKey: (parentItem && parentItem.key) || ann.parentKey || "",
      libraryScope: ann.libraryScope || (parentItem && parentItem.libraryScope) || "users/0",
      filename: (pdfChild && pdfChild.filename) || (parentItem && parentItem.primaryPdf && parentItem.primaryPdf.filename) || "",
      label: (parentItem && parentItem.title) || ann.sourceTitle || (pdfChild && pdfChild.label) || "PDF",
      pageLabel: pageStr,
      annotationKey: ann.annotationKey || "",
      badge: { kind: "pdf", canLightbox: "pdf" },
      openUrl: ann.zoteroUri || (pdfChild && pdfChild.openUrl) || (parentItem && parentItem.pdfUri) || "",
      selectUri: ann.selectUri || (parentItem && parentItem.selectUri) || "",
    }, opts);
  }

  openAnnotationSubrowContextMenu(ev, parentItem, ann, pdfChild) {
    if (typeof Menu !== "function" || !ann) return;
    const srcEl = (ev && (ev.currentTarget || ev.target)) || null;
    const menu = new Menu();
    const pageStr = ann.pageLabel || String(core.resolveAnnotationPdfPage(ann) || 1);
    menu.addItem((mi) =>
      mi.setTitle("Open PDF at Page " + pageStr).setIcon("book-open").onClick(() => {
        void this.openAnnotationTargetInPdf(parentItem, ann, pdfChild, { sourceEl: srcEl });
      })
    );
    menu.addItem((mi) =>
      mi.setTitle("Open PDF at Page " + pageStr + " — Split Right").setIcon("split-square-horizontal").onClick(() => {
        void this.openAnnotationTargetInPdf(parentItem, ann, pdfChild, { paneMode: "split-right", sourceEl: srcEl });
      })
    );
    menu.addItem((mi) =>
      mi.setTitle("Preview Region Loupe in Inspector").setIcon("search").onClick(() => {
        this.focusAnnotationInInspector(parentItem, ann, { openLoupe: true });
      })
    );
    menu.addSeparator();
    menu.addItem((mi) =>
      mi.setTitle("Insert Quote & Citation into Active Note").setIcon("quote").onClick(() => {
        this.insertAnnotationQuote(ann);
      })
    );
    menu.addItem((mi) =>
      mi.setTitle("Copy Formatted Quote & Citation").setIcon("copy").onClick(async () => {
        const formatted = core.formatAnnotationWithHighlight(ann, this.getActivePalette(), {
          highlightMode: this.getActiveHighlightMode(),
        });
        await copyTextSafe(formatted, getSafeDoc(srcEl));
        new Notice("Copied highlight & citation.");
      })
    );
    if (ann.zoteroUri) {
      menu.addItem((mi) =>
        mi.setTitle("Copy Zotero Deep Link (zotero://open-pdf)").setIcon("link-2").onClick(async () => {
          await copyTextSafe(ann.zoteroUri, getSafeDoc(srcEl));
          new Notice("Copied Z-Link.");
        })
      );
      menu.addItem((mi) =>
        mi.setTitle("Open Highlight in Zotero Desktop").setIcon("arrow-up-right").onClick(() => {
          this.openZoteroTarget(ann.zoteroUri);
        })
      );
    }
    this.showMenu(menu, ev, null);
  }

  appendCollectionSuiteMenuItems(menu, colLabel, colRows, libApiPath, colKey, onRefresh, srcEl, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const scopeNoun = o.isLibraryRoot ? "Library" : "Collection";
    const installed = (this.app.plugins && this.app.plugins.plugins) || {};
    const tpt = installed["taxonomy-pdf-triage"];
    const qs = installed["qualitative-studio"];
    const con = installed["taxonomy-constellation"];
    const el = installed["evidence-loom"];
    const cpa = installed["citation-provenance"];
    const ao = installed["atelier-organon"];
    const isEditable = this.isLibraryScopeEditable(libApiPath);
    const pdfRows = colRows.filter((r) => r && r.hasPdf);
    const triageableRows = colRows.filter((r) => r && (r.hasPdf || r.notePath));

    menu.addSeparator();
    if (tpt) {
      menu.addItem((mi) =>
        mi
          .setTitle(
            `Taxonomy Triage: Batch Analyze "${colLabel}" (${triageableRows.length || colRows.length})…`
          )
          .setIcon("sparkles")
          .setDisabled(triageableRows.length === 0)
          .onClick(() => {
            void this.launchTriageForRows(triageableRows, {
              title: `Taxonomy Triage (${triageableRows.length} ${scopeNoun} Items)`,
              sourceEl: srcEl,
            });
          })
      );
      if (pdfRows.length > 0) {
        menu.addItem((mi) =>
          mi
            .setTitle(`Build Offline Visual Books for "${colLabel}" (${pdfRows.length} · $0.00)…`)
            .setIcon("layout-dashboard")
            .onClick(async () => {
              if (typeof tpt.buildOfflineVisualBookForZoteroPdf === "function") {
                await tpt.buildOfflineVisualBookForZoteroPdf({
                  rows: pdfRows,
                  sourceEl: srcEl,
                });
              } else {
                await this.launchTriageForRows(pdfRows, {
                  title: `Offline Visual Books — ${colLabel} (${pdfRows.length} PDFs)`,
                  modeHint: "offline-visuals",
                  skipTriagedDefault: false,
                  sourceEl: srcEl,
                });
              }
            })
        );
      }
      menu.addItem((mi) =>
        mi.setTitle(`Open ${scopeNoun} in Command Center`).setIcon("sliders-horizontal").onClick(() => {
          this.browserState.libraryFilter = libApiPath;
          this.browserState.activeCollectionKey = colKey || null;
          this.browserState.activeVirtualScope = null;
          if (onRefresh) onRefresh();
          this.openSuiteCompanion("command-center", colRows[0] || null, srcEl);
        })
      );
      if (typeof tpt.compileZoteroCollectionNotebookLMPacket === "function" && triageableRows.length > 0) {
        menu.addItem((mi) =>
          mi.setTitle(`Compile ${scopeNoun} NotebookLM Packet`).setIcon("book-marked").onClick(() => {
            void tpt.compileZoteroCollectionNotebookLMPacket(triageableRows, colLabel);
          })
        );
      }
    }

    const populateColSuiteSub = (sub) => {
      sub.addItem((smi) =>
        smi.setTitle(`Library Sentinel: Audit Hygiene in "${colLabel}"`).setIcon("shield-alert").onClick(() => {
          this.browserState.libraryFilter = libApiPath;
          this.browserState.activeCollectionKey = colKey || null;
          this.browserState.activeVirtualScope = null;
          if (onRefresh) onRefresh();
          void this.openCommandCenter("hygiene");
        })
      );
      if (qs) {
        sub.addItem((smi) =>
          smi.setTitle(`Open ${scopeNoun} in Qualitative Studio`).setIcon("tags").onClick(() => {
            this.openSuiteCompanion("qualitative-studio", colRows[0] || null, srcEl);
          })
        );
      }
      if (con) {
        sub.addItem((smi) =>
          smi.setTitle(`Explore ${scopeNoun} in Taxonomy Constellation`).setIcon("network").onClick(() => {
            this.openSuiteCompanion("taxonomy-constellation", colRows[0] || null, srcEl);
          })
        );
      }
      if (el) {
        sub.addItem((smi) =>
          smi.setTitle(`Open ${scopeNoun} in Evidence Loom`).setIcon("layers").onClick(() => {
            this.openSuiteCompanion("evidence-loom", colRows[0] || null, srcEl);
          })
        );
      }
      if (cpa) {
        sub.addItem((smi) =>
          smi.setTitle(`Audit ${scopeNoun} Notes for Citation Provenance`).setIcon("shield-check").onClick(async () => {
            const firstNote = colRows
              .map((r) => (r.notePath ? this.app.vault.getAbstractFileByPath(r.notePath) : null))
              .find((f) => f instanceof TFile);
            if (firstNote && typeof cpa.runAudit === "function") {
              await cpa.runAudit(firstNote);
              return;
            }
            this.openSuiteCompanion("citation-provenance", colRows[0] || null, srcEl);
          })
        );
      }
      if (ao) {
        sub.addItem((smi) =>
          smi.setTitle(`Atelier Organon: Open Workbench on ${scopeNoun}`).setIcon("compass").onClick(() => {
            this.browserState.libraryFilter = libApiPath;
            this.browserState.activeCollectionKey = colKey || null;
            if (onRefresh) onRefresh();
            this.openSuiteCompanion("atelier-organon", colRows[0] || null, srcEl);
          })
        );
      }
      if (tpt && typeof tpt.clearZoteroItemsTriageAssets === "function" && colRows.length > 0) {
        sub.addSeparator();
        sub.addItem((smi) => {
          const baseClear = `Undo / Clear All [AI] Triage Assets in "${colLabel}"…`;
          smi.setTitle(isEditable ? baseClear : `${baseClear.replace(/…$/, "")} (Read-only group)`).setIcon("trash-2");
          if (!isEditable) {
            smi.setDisabled(true);
            return;
          }
          if (typeof smi.setWarning === "function") smi.setWarning(true);
          smi.onClick(async () => {
            await tpt.clearZoteroItemsTriageAssets(colRows, `${scopeNoun.toLowerCase()} "${colLabel}"`);
            if (onRefresh) onRefresh();
          });
        });
      }
    };

    let colSubOk = false;
    menu.addItem((mi) => {
      mi.setTitle("Aporia Atelier Suite").setIcon("sparkles");
      if (typeof mi.setSubmenu === "function") {
        populateColSuiteSub(mi.setSubmenu());
        colSubOk = true;
      }
    });
    if (!colSubOk) populateColSuiteSub(menu);
  }

  openLibraryRootContextMenu(ev, lib, libRows, onRefresh) {
    if (typeof Menu !== "function" || !lib) return;
    const menu = new Menu();
    const bs = this.browserState;
    const rows = Array.isArray(libRows) ? libRows : [];
    const missing = rows.filter((r) => r.status === "missing");
    const srcEl = (ev && (ev.currentTarget || ev.target)) || null;
    menu.addItem((mi) =>
      mi.setTitle(`Show All in "${lib.name}" (${rows.length})`).setIcon("library").onClick(() => {
        bs.libraryFilter = lib.apiPath;
        bs.activeCollectionKey = null;
        bs.activeVirtualScope = null;
        bs.activeSavedSearchKey = null;
        if (onRefresh) onRefresh();
      })
    );
    if (rows.length > 0) {
      menu.addSeparator();
      if (missing.length > 0) {
        menu.addItem((mi) =>
          mi.setTitle(`Import Missing Notes in "${lib.name}" (${missing.length})`).setIcon("download").onClick(() => {
            this.batchSyncItems(missing, { mode: "import-missing", label: lib.name, onDone: onRefresh });
          })
        );
      }
      menu.addItem((mi) =>
        mi.setTitle(`Sync / Update All in "${lib.name}" (${rows.length})`).setIcon("refresh-cw").onClick(() => {
          this.batchSyncItems(rows, { mode: "sync-all", label: lib.name, onDone: onRefresh });
        })
      );
    }
    this.appendCollectionSuiteMenuItems(menu, lib.name, rows, lib.apiPath, null, onRefresh, srcEl, {
      isLibraryRoot: true,
    });
    this.showMenu(menu, ev, null);
  }

  openCollectionContextMenu(ev, node, libApiPath, onRefresh) {
    if (typeof Menu !== "function" || !node) return;
    const menu = new Menu();
    const bs = this.browserState;
    menu.addItem((mi) => mi.setTitle("Filter to \"" + node.name + "\"").setIcon("filter").onClick(() => {
      bs.libraryFilter = libApiPath;
      bs.activeCollectionKey = node.key;
      bs.activeVirtualScope = null;
      bs.userSortedInRecent = false;
      bs.tableDisplayLimit = 200;
      if (onRefresh) onRefresh();
    }));
    if (node.children && node.children.length > 0) {
      const nodeKey = libApiPath + ":" + node.key;
      const isExp = bs.expandedCollections.has(nodeKey);
      menu.addItem((mi) => mi.setTitle(isExp ? "Collapse Subcollections" : "Expand Subcollections").setIcon(isExp ? "chevron-up" : "chevron-down").onClick(() => {
        if (isExp) bs.expandedCollections.delete(nodeKey);
        else bs.expandedCollections.add(nodeKey);
        if (onRefresh) onRefresh();
      }));
    }
    menu.addItem((mi) => mi.setTitle("Copy Collection Path").setIcon("copy").onClick(async () => {
      await copyTextSafe(node.fullPath || node.name, getSafeDoc());
      new Notice("Copied collection path.");
    }));
    const descKeys = core.collectCollectionDescendantKeys(node);
    const colRows = this.getSyncMatrixRows().filter(
      (r) => r.libraryScope === libApiPath && Array.isArray(r.collectionKeys) && r.collectionKeys.some((ck) => descKeys.has(ck))
    );
    const colMissing = colRows.filter((r) => r.status === "missing");
    if (colRows.length > 0) {
      menu.addSeparator();
      if (colMissing.length > 0) {
        menu.addItem((mi) => mi.setTitle("Import Missing Notes in \"" + node.name + "\" (" + colMissing.length + ")").setIcon("download").onClick(() => {
          this.batchSyncItems(colMissing, { mode: "import-missing", label: node.name, onDone: onRefresh });
        }));
      }
      menu.addItem((mi) => mi.setTitle("Sync / Update All in \"" + node.name + "\" (" + colRows.length + ")").setIcon("refresh-cw").onClick(() => {
        this.batchSyncItems(colRows, { mode: "sync-all", label: node.name, onDone: onRefresh });
      }));
    }
    this.appendCollectionSuiteMenuItems(
      menu,
      node.name,
      colRows,
      libApiPath,
      node.key,
      onRefresh,
      (ev && (ev.currentTarget || ev.target)) || null
    );
    this.showMenu(menu, ev, null);
  }

  async batchSyncItems(rows, opts) {
    const o = opts || {};
    const mode = o.mode === "sync-all" ? "sync-all" : "import-missing";
    const targets = (Array.isArray(rows) ? rows : []).filter((r) => r && r.key && (mode === "sync-all" || r.status === "missing"));
    if (!targets.length) {
      new Notice("No items to " + (mode === "sync-all" ? "sync." : "import."));
      return { done: 0, total: 0, cancelled: false };
    }
    if (this._batchSyncState && this._batchSyncState.running) {
      new Notice("A batch import/sync is already running.");
      return { done: 0, total: targets.length, cancelled: false };
    }
    if (targets.length > 25 && !o.skipConfirm && typeof Modal === "function") {
      const ok = await new Promise((resolve) => {
        const m = new Modal(this.app);
        let settled = false;
        const done = (v) => { if (!settled) { settled = true; resolve(v); } };
        m.onOpen = () => {
          m.contentEl.empty();
          renderTzsModalHeader(m, (mode === "sync-all" ? "Sync / Update " : "Import ") + targets.length + " Literature Notes?");
          m.contentEl.createDiv({
            cls: "tzs-muted",
            text: "Scope: " + (o.label || "Current selection") + ". Existing prose, AI summaries, and ^block-ids are preserved. You can cancel anytime from the progress bar.",
          });
          const row = m.contentEl.createDiv({ cls: "tzs-btn-row tzs-mt-sm" });
          const cancelBtn = row.createEl("button", { type: "button", cls: "tzs-btn", text: "Cancel" });
          cancelBtn.addEventListener("click", () => { done(false); m.close(); });
          const goBtn = row.createEl("button", { type: "button", cls: "tzs-btn is-primary", text: (mode === "sync-all" ? "Sync " : "Import ") + targets.length + " Notes" });
          goBtn.addEventListener("click", () => { done(true); m.close(); });
        };
        m.onClose = () => done(false);
        this.openModalInWindow(m, null);
      });
      if (!ok) return { done: 0, total: targets.length, cancelled: true };
    }

    const st = { running: true, done: 0, total: targets.length, label: o.label || "", cancelled: false };
    this._batchSyncState = st;
    if (typeof this.refreshWorkspaceViews === "function") this.refreshWorkspaceViews();
    let succeeded = 0;
    try {
      for (let i = 0; i < targets.length; i++) {
        if (st.cancelled) break;
        const f = await this.syncItem(targets[i].libraryScope, targets[i].key, { quiet: true, skipRefresh: true, batch: true });
        if (f) succeeded++;
        st.done = i + 1;
        if (i % 2 === 0 || i === targets.length - 1) {
          if (typeof this.refreshWorkspaceViews === "function") this.refreshWorkspaceViews();
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      new Notice(
        st.cancelled
          ? "Cancelled after " + succeeded + " of " + targets.length + " note(s)."
          : (mode === "sync-all" ? "Batch synced " : "Imported ") + succeeded + " of " + targets.length + " note(s)."
      );
      return { done: succeeded, total: targets.length, cancelled: st.cancelled };
    } finally {
      st.running = false;
      this._batchSyncState = null;
      if (typeof this.refreshWorkspaceViews === "function") this.refreshWorkspaceViews();
      if (typeof o.onDone === "function") o.onDone();
    }
  }

  openSearchHitContextMenu(ev, hit, onDone) {
    if (typeof Menu !== "function" || !hit) return;
    const menu = new Menu();
    const keyUp = String(hit.parentKey || "").toUpperCase();
    const noteFile = keyUp ? this.findNoteForZoteroKey(keyUp) : null;
    if (noteFile instanceof TFile) {
      menu.addItem((mi) => mi.setTitle("Open Literature Note (New Tab)").setIcon("file-text").onClick(async () => { await this.openFileInObsidianPane(noteFile, "tab"); if (onDone) onDone(); }));
      menu.addItem((mi) => mi.setTitle("Split Right").setIcon("split-square-horizontal").onClick(async () => { await this.openFileInObsidianPane(noteFile, "split-right"); if (onDone) onDone(); }));
      menu.addItem((mi) => mi.setTitle("Split Down (Lower Pane)").setIcon("split-square-vertical").onClick(async () => { await this.openFileInObsidianPane(noteFile, "split-down"); if (onDone) onDone(); }));
      menu.addItem((mi) => mi.setTitle("New Window").setIcon("external-link").onClick(async () => { await this.openFileInObsidianPane(noteFile, "window"); if (onDone) onDone(); }));
      menu.addSeparator();
    }
    if (hit.attachmentKey) {
      const pdfPage = core.resolveAnnotationPdfPage(hit);
      const pdfSpec = {
        libraryScope: hit.libraryScope || "users/0",
        attachmentKey: hit.attachmentKey,
        parentKey: hit.parentKey || "",
        title: hit.displayLabel,
        page: pdfPage,
        pageLabel: hit.pageLabel || String(pdfPage),
        annotationKey: hit.annotationKey || "",
        targetPosition: hit.position || null,
      };
      menu.addItem((mi) => mi.setTitle("Open PDF Page " + (hit.pageLabel || "1") + " in Reader Tab").setIcon("book-open").onClick(async () => { await this.openPdfInReaderTab(pdfSpec, "tab"); if (onDone) onDone(); }));
      menu.addItem((mi) => mi.setTitle("Open PDF — Split Right").setIcon("split-square-horizontal").onClick(async () => { await this.openPdfInReaderTab(pdfSpec, "split-right"); if (onDone) onDone(); }));
      menu.addItem((mi) => mi.setTitle("Quick Lightbox Preview").setIcon("eye").onClick(() => {
        this.openModalInWindow(new MediaLightboxModal(this.app, this, {
          mediaKind: "pdf",
          libraryScope: hit.libraryScope || "users/0",
          attachmentKey: hit.attachmentKey,
          parentKey: hit.parentKey || "",
          title: hit.displayLabel,
          pageLabel: hit.pageLabel || "1",
          zoteroUri: hit.zoteroUri || "",
          selectUri: hit.selectUri || "",
        }), ev && ev.currentTarget);
        if (onDone) onDone();
      }));
    }
    menu.addItem((mi) => mi.setTitle("Insert Quote into Active Note").setIcon("quote").onClick(() => {
      this.insertAnnotationQuote(hit);
      if (onDone) onDone();
    }));
    menu.addItem((mi) => mi.setTitle("Copy with Highlight").setIcon("highlighter").onClick(async () => {
      const formatted = core.formatAnnotationWithHighlight(hit, this.getActivePalette(), {
        highlightMode: this.getActiveHighlightMode(),
      });
      await copyTextSafe(formatted, getSafeDoc(ev && ev.target));
      this.showNotice("Copied highlight & citation.", 2200, ev && ev.target);
      if (onDone) onDone();
    }));
    if (hit.zoteroUri) {
      menu.addItem((mi) => mi.setTitle("Open PDF in Zotero Reader").setIcon("arrow-up-right").onClick(() => { this.openZoteroTarget(hit.zoteroUri); if (onDone) onDone(); }));
      menu.addItem((mi) => mi.setTitle("Copy Z-Link").setIcon("copy").onClick(async () => { await copyTextSafe(hit.zoteroUri, getSafeDoc(ev && ev.target)); this.showNotice("Copied Z-Link.", 2200, ev && ev.target); }));
    }
    this.showMenu(menu, ev, null);
  }

  // ── PDF Binary Resolution & Live Hover-Crop Loupe (loadPdfJs) ──────────

  getDualPdfSourceOptions() {
    const opts = [];
    const vaultPdfs = this.app.vault.getFiles().filter((f) => f.extension.toLowerCase() === "pdf");
    const nonVisualByFolder = new Set();
    for (let i = 0; i < vaultPdfs.length; i++) {
      const f = vaultPdfs[i];
      if (!core.isVisualBookAttachment({ filename: f.name, path: f.path, title: f.basename })) {
        nonVisualByFolder.add(f.parent ? f.parent.path : "");
      }
    }
    for (let i = 0; i < vaultPdfs.length; i++) {
      const f = vaultPdfs[i];
      const folderKey = f.parent ? f.parent.path : "";
      if (core.isVisualBookAttachment({ filename: f.name, path: f.path, title: f.basename }) && nonVisualByFolder.has(folderKey)) {
        continue;
      }
      opts.push({
        id: "vault:" + f.path,
        kind: "vault",
        vaultPath: f.path,
        folderPath: folderKey,
        label: "[Vault] " + f.basename,
        authorYear: f.basename,
        author: f.basename,
        year: "",
      });
    }
    const libs = this.getIndexedLibraries();
    for (let i = 0; i < libs.length; i++) {
      const lib = libs[i];
      const byKey = new Map();
      const parentHasRegularPdf = new Set();
      for (let j = 0; j < (lib.items || []).length; j++) {
        const d = (lib.items[j] && lib.items[j].data) || lib.items[j] || {};
        if (d.key && d.itemType !== "attachment" && d.itemType !== "annotation") byKey.set(String(d.key).toUpperCase(), d);
        if (d.itemType === "attachment" && String(d.contentType || "").includes("pdf") && d.parentItem && !core.isVisualBookAttachment(d)) {
          parentHasRegularPdf.add(String(d.parentItem).toUpperCase());
        }
      }
      const parentPdfCounts = new Map();
      for (let j = 0; j < (lib.items || []).length; j++) {
        const d = (lib.items[j] && lib.items[j].data) || lib.items[j] || {};
        if (d.itemType === "attachment" && String(d.contentType || "").includes("pdf") && d.key) {
          const parentKey = d.parentItem ? String(d.parentItem).toUpperCase() : "";
          if (parentKey && parentHasRegularPdf.has(parentKey) && core.isVisualBookAttachment(d)) {
            continue;
          }
          if (parentKey) parentPdfCounts.set(parentKey, (parentPdfCounts.get(parentKey) || 0) + 1);
        }
      }
      for (let j = 0; j < (lib.items || []).length; j++) {
        const d = (lib.items[j] && lib.items[j].data) || lib.items[j] || {};
        if (d.itemType === "attachment" && String(d.contentType || "").includes("pdf") && d.key) {
          const parentKey = d.parentItem ? String(d.parentItem).toUpperCase() : "";
          if (parentKey && parentHasRegularPdf.has(parentKey) && core.isVisualBookAttachment(d)) {
            continue;
          }
          const parent = parentKey ? byKey.get(parentKey) : null;
          opts.push({
            id: "zot:" + lib.apiPath + ":" + d.key,
            kind: "zotero",
            libraryScope: lib.apiPath,
            itemKey: parent ? String(parent.key).toUpperCase() : "",
            attachmentKey: String(d.key).toUpperCase(),
            collectionKeys: parent && Array.isArray(parent.collections) ? parent.collections.map((c) => String(c || "").toUpperCase()) : [],
            label: core.formatDualPdfLabel(parent, d, parentKey ? (parentPdfCounts.get(parentKey) || 1) : 1),
            authorYear: parent ? core.formatAuthorYear(parent) : (d.filename || d.key),
            author: parent ? core.formatCreatorsShort(parent.creators) : (d.filename || d.key),
            year: parent ? core.extractYear(parent.date) : "",
          });
        }
      }
    }
    return opts;
  }

  async resolvePdfArrayBuffer(ref) {
    return this.resolveAttachmentBinary(ref);
  }

  async resolveAttachmentBinary(ref) {
    if (!ref) return null;
    if (ref.vaultPath) {
      const f = this.app.vault.getAbstractFileByPath(ref.vaultPath);
      if (f instanceof TFile) return this.app.vault.readBinary(f);
    }
    const attKey = String(ref.attachmentKey || "").toUpperCase();
    if (!attKey) return null;

    // Desktop direct Zotero storage read (auto-discovered or configured)
    const node = tryGetDesktopNode();
    if (node) {
      if (!this.settings.zoteroStoragePath && this._discoveredStoragePath === undefined) {
        this._discoveredStoragePath = discoverZoteroStoragePath();
      }
      const storageRoot = this.settings.zoteroStoragePath || this._discoveredStoragePath || "";
      if (storageRoot) {
        const dir = node.path.join(storageRoot, attKey);
        try {
          if (node.fs.existsSync(dir)) {
            const entries = node.fs.readdirSync(dir).filter((n) => !n.startsWith(".zotero"));
            const wantName = String(ref.filename || "").trim().toLowerCase();
            let chosen = wantName ? entries.find((n) => n.toLowerCase() === wantName) : null;
            if (!chosen && ref.contentType) {
              const ctLow = String(ref.contentType).toLowerCase();
              const extMap = { "application/pdf": ".pdf", "image/svg+xml": ".svg", "image/png": ".png", "image/jpeg": ".jpg", "audio/wav": ".wav", "audio/mp4": ".m4a", "video/mp4": ".mp4" };
              const wantExt = extMap[ctLow] || "";
              if (wantExt) chosen = entries.find((n) => n.toLowerCase().endsWith(wantExt));
            }
            if (!chosen) chosen = entries.find((n) => n.toLowerCase().endsWith(".pdf")) || entries[0];
            if (chosen) {
              const buf = node.fs.readFileSync(node.path.join(dir, chosen));
              return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
            }
          }
        } catch (_err) {
          // Fall through to Local API /file.
        }
      }
    }

    // Local API /items/<attKey>/file
    if (this.settings.useLocalApi) {
      try {
        const url = core.buildLocalApiUrl(ref.libraryScope || "users/0", "items/" + attKey + "/file", null, { port: this.settings.localPort });
        const res = await httpRequest({ url, headers: core.getLocalHeaders() });
        if (res.status === 200 && res.arrayBuffer) return res.arrayBuffer;
      } catch (_err) {
        // Optional Web API fallback below.
      }
    }

    // Optional Web API v3 /items/<attKey>/file
    if (this.settings.useWebApiFallback && this.getApiKey()) {
      const webScope = this.resolveWebApiScope(ref.libraryScope);
      if (webScope) {
        try {
          const url = core.buildWebApiUrl(webScope, "items/" + attKey + "/file", null);
          const res = await httpRequest({ url, headers: core.getWebHeaders(this.getApiKey()) });
          if (res.status === 200 && res.arrayBuffer) return res.arrayBuffer;
        } catch (_err) {
          // Unavailable.
        }
      }
    }
    return null;
  }

  async getOrLoadPdfDoc(cacheKey, arrayBuffer) {
    if (this.pdfDocCache.has(cacheKey)) {
      const hit = this.pdfDocCache.get(cacheKey);
      this.pdfDocCache.delete(cacheKey);
      this.pdfDocCache.set(cacheKey, hit);
      return hit;
    }
    if (!arrayBuffer) return null;
    const pdfjs = await loadPdfJs();
    const doc = await pdfjs.getDocument({ data: arrayBuffer }).promise;
    this.pdfDocCache.set(cacheKey, doc);
    while (this.pdfDocCache.size > PDF_CACHE_MAX) {
      const oldestKey = this.pdfDocCache.keys().next().value;
      const oldDoc = this.pdfDocCache.get(oldestKey);
      this.pdfDocCache.delete(oldestKey);
      if (oldDoc && typeof oldDoc.destroy === "function") {
        try { oldDoc.destroy(); } catch (_err) {}
      }
    }
    return doc;
  }

  clearPdfCache() {
    this.pdfDocCache.forEach((doc) => {
      if (doc && typeof doc.destroy === "function") {
        try { doc.destroy(); } catch (_err) {}
      }
    });
    this.pdfDocCache.clear();
  }

  async renderPdfCropInto(host, ref) {
    const doc = getSafeDoc(host);
    if (!doc) return;
    const token = String(++this._pdfRenderSeq);
    host.dataset.tzsRenderToken = token;
    const isStale = () => !host.isConnected || host.dataset.tzsRenderToken !== token;
    let page = null;
    try {
      const cacheKey = ref.vaultPath || ((ref.libraryScope || "users/0") + ":" + ref.attachmentKey);
      let pdfDoc = this.pdfDocCache.has(cacheKey) ? await this.getOrLoadPdfDoc(cacheKey, null) : null;
      if (!pdfDoc) {
        const buf = await this.resolvePdfArrayBuffer(ref);
        if (isStale()) return;
        if (!buf) {
          host.empty();
          host.createDiv({ cls: "tzs-empty", text: "PDF unavailable locally. Ensure Zotero is running or configure Zotero storage path." });
          return;
        }
        pdfDoc = await this.getOrLoadPdfDoc(cacheKey, buf);
      }
      if (isStale() || !pdfDoc) return;
      let posObj = ref.position;
      if (typeof posObj === "string") {
        try { posObj = JSON.parse(posObj); } catch (_err) { posObj = null; }
      }
      const pageNum = posObj && Number.isInteger(posObj.pageIndex)
        ? Math.max(1, Math.min(pdfDoc.numPages, posObj.pageIndex + 1))
        : Math.max(1, Math.min(pdfDoc.numPages, parseInt(ref.pageLabel, 10) || 1));

      page = await pdfDoc.getPage(pageNum);
      if (isStale()) return;
      const viewport = page.getViewport({ scale: 1.5 });
      const canvas = doc.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext("2d");
      await page.render({ canvasContext: ctx, viewport }).promise;
      if (isStale()) return;

      let outputEl = canvas;
      if (posObj && Array.isArray(posObj.rects) && posObj.rects.length) {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        const hlRects = [];
        for (let ri = 0; ri < posObj.rects.length; ri++) {
          const r = posObj.rects[ri];
          if (!Array.isArray(r) || r.length < 4) continue;
          const pt1 = viewport.convertToViewportPoint(r[0], r[1]);
          const pt2 = viewport.convertToViewportPoint(r[2], r[3]);
          const rx1 = Math.min(pt1[0], pt2[0]);
          const ry1 = Math.min(pt1[1], pt2[1]);
          const rx2 = Math.max(pt1[0], pt2[0]);
          const ry2 = Math.max(pt1[1], pt2[1]);
          hlRects.push([rx1, ry1, rx2 - rx1, ry2 - ry1]);
          if (rx1 < minX) minX = rx1;
          if (ry1 < minY) minY = ry1;
          if (rx2 > maxX) maxX = rx2;
          if (ry2 > maxY) maxY = ry2;
        }
        if (hlRects.length > 0 && Number.isFinite(minX)) {
          ctx.save();
          ctx.fillStyle = core.normalizeHex(ref.color, "#FFD400");
          ctx.globalAlpha = 0.22;
          for (let ri = 0; ri < hlRects.length; ri++) {
            const h = hlRects[ri];
            ctx.fillRect(h[0], h[1], h[2], h[3]);
          }
          ctx.restore();

          const padX = 56;
          const padY = 48;
          const rawSx = minX - padX;
          const sx = minX < canvas.width * 0.25 ? 0 : Math.max(0, rawSx);
          const sy = Math.max(0, minY - padY);
          const sw = Math.min(canvas.width - sx, (maxX + padX) - sx);
          const sh = Math.min(canvas.height - sy, (maxY + padY) - sy);
          if (sw > 10 && sh > 10) {
            const crop = doc.createElement("canvas");
            crop.width = Math.round(sw);
            crop.height = Math.round(sh);
            crop.getContext("2d").drawImage(canvas, sx, sy, sw, sh, 0, 0, crop.width, crop.height);
            outputEl = crop;
          }
        }
      }
      outputEl.addClass("tzs-loupe-canvas");
      if (this.shouldInvertVisualPreview(doc)) outputEl.addClass("is-dark-pdf");
      host.empty();
      host.appendChild(outputEl);
    } catch (_err) {
      if (!isStale()) {
        host.empty();
        host.createDiv({ cls: "tzs-empty", text: "Could not render PDF crop preview." });
      }
    } finally {
      if (page && typeof page.cleanup === "function") {
        try { page.cleanup(); } catch (_err) {}
      }
    }
  }

  async renderFullPdfPageInto(host, ref, pageNum) {
    const doc = getSafeDoc(host);
    if (!doc) return;
    const token = String(++this._pdfRenderSeq);
    host.dataset.tzsRenderToken = token;
    const isStale = () => !host.isConnected || host.dataset.tzsRenderToken !== token;
    host.empty();
    host.createDiv({ cls: "tzs-muted", text: "Loading page " + pageNum + "…" });
    let page = null;
    try {
      const cacheKey = ref.vaultPath || ((ref.libraryScope || "users/0") + ":" + ref.attachmentKey);
      let pdfDoc = this.pdfDocCache.has(cacheKey) ? await this.getOrLoadPdfDoc(cacheKey, null) : null;
      if (!pdfDoc) {
        const buf = await this.resolvePdfArrayBuffer(ref);
        if (isStale()) return;
        if (!buf) {
          host.empty();
          host.createDiv({ cls: "tzs-empty", text: "PDF binary not reachable." });
          return;
        }
        pdfDoc = await this.getOrLoadPdfDoc(cacheKey, buf);
      }
      if (isStale() || !pdfDoc) return;
      const clamped = Math.max(1, Math.min(pdfDoc.numPages, Number(pageNum) || 1));
      page = await pdfDoc.getPage(clamped);
      if (isStale()) return;
      const viewport = page.getViewport({ scale: 1.05 });
      const canvas = doc.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
      if (isStale()) return;
      canvas.addClass("tzs-dual-canvas");
      if (this.shouldInvertPdf(doc)) canvas.addClass("is-dark-pdf");
      host.empty();
      host.createDiv({ cls: "tzs-muted tzs-dual-page-meta", text: "Page " + clamped + " / " + pdfDoc.numPages });
      host.appendChild(canvas);
    } catch (_err) {
      if (!isStale()) {
        host.empty();
        host.createDiv({ cls: "tzs-empty", text: "Failed to render PDF page." });
      }
    } finally {
      if (page && typeof page.cleanup === "function") {
        try { page.cleanup(); } catch (_err) {}
      }
    }
  }

  setupHoverLoupeListeners() {
    if (typeof document !== "undefined") this.bindHoverLoupeOnDoc(document);
    if (this.app && this.app.workspace && typeof this.app.workspace.iterateAllLeaves === "function") {
      this.app.workspace.iterateAllLeaves((leaf) => {
        const doc = leaf && leaf.view && leaf.view.containerEl && leaf.view.containerEl.ownerDocument;
        if (doc) this.bindHoverLoupeOnDoc(doc);
      });
    }
  }

  findZoteroPdfHoverTarget(node) {
    if (!node || typeof node.closest !== "function") return null;
    const anchor = node.closest('a[href^="zotero://open-pdf/"]');
    if (anchor) return { el: anchor, href: anchor.getAttribute("href") || "" };
    const cm = node.closest(".cm-url, .cm-link, .cm-string");
    if (cm) {
      const m = /zotero:\/\/open-pdf\/[^\s)\]"'<>]+/i.exec(cm.textContent || "");
      if (m) return { el: cm, href: m[0] };
    }
    return null;
  }

  async openZoteroPdfUriInReader(uri, sourceEl) {
    const parsed = core.parseZoteroUri(uri);
    if (!parsed || parsed.action !== "open-pdf" || !parsed.itemKey) return false;
    const attKey = String(parsed.itemKey).toUpperCase();
    const scope = parsed.libraryScope || "users/0";
    const pageNum = Math.max(1, parseInt(parsed.page, 10) || 1);
    const annKey = parsed.annotation ? String(parsed.annotation).toUpperCase() : "";
    const hit = annKey && this._searchIndexByAnnKey ? this._searchIndexByAnnKey.get(annKey) : null;
    let parentKey = hit ? String(hit.parentKey || "").toUpperCase() : "";
    let title = hit ? String(hit.itemTitle || hit.displayLabel || "") : "";
    let filename = hit ? String(hit.filename || "") : "";
    if (!parentKey || !title) {
      const rows = this.getSyncMatrixRows();
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (r.primaryPdf && r.primaryPdf.key === attKey && (!parsed.libraryScope || r.libraryScope === scope)) {
          parentKey = r.key;
          title = r.title;
          filename = r.primaryPdf.filename || filename;
          break;
        }
        const ch = (r.children || []).find((c) => c && c.attachmentKey === attKey);
        if (ch) {
          parentKey = r.key;
          title = r.title;
          filename = ch.filename || filename;
          break;
        }
      }
    }
    const targetPosition = parsed.rect
      ? { pageIndex: pageNum - 1, rects: [parsed.rect] }
      : (hit && hit.position ? hit.position : null);
    return this.openPdfInReaderTab({
      libraryScope: scope,
      attachmentKey: attKey,
      parentKey,
      filename,
      title: title || filename || attKey,
      page: pageNum,
      annotationKey: annKey,
      targetPosition,
    }, "tab", sourceEl || null);
  }

  bindHoverLoupeOnDoc(doc) {
    if (!doc || (this._boundLoupeDocs && this._boundLoupeDocs.has(doc))) return;
    doc._tzsLoupeBound = true;
    if (this._boundLoupeDocs) this._boundLoupeDocs.add(doc);
    this.registerDomEvent(doc, "click", (ev) => {
      if (ev.button !== 0 || ev.shiftKey) return;
      if ((this.settings.defaultPdfOpenMode || "tab") === "zotero") return;
      const target = ev.target;
      if (!target || typeof target.closest !== "function") return;
      const anchor = target.closest('a[href^="zotero://open-pdf/"]');
      if (!anchor) return;
      // Only intercept inside Markdown reading/editor panes (leave explicit external-open buttons intact)
      if (!anchor.closest(".markdown-preview-view, .markdown-reading-view, .cm-editor, .markdown-rendered")) return;
      const href = anchor.getAttribute("href") || "";
      if (!href) return;
      ev.preventDefault();
      ev.stopPropagation();
      this.hideLoupe();
      this.openZoteroPdfUriInReader(href, anchor).catch(() => {});
    }, true);
    this.registerDomEvent(doc, "mouseover", (ev) => {
      if (!this.settings.enableHoverLoupe) return;
      if (ev.target && typeof ev.target.closest === "function" && ev.target.closest(".tzs-hover-loupe")) {
        clearTimeout(this._loupeHideTimer);
        return;
      }
      const hit = this.findZoteroPdfHoverTarget(ev.target);
      if (!hit) return;
      clearTimeout(this._loupeHideTimer);
      if (this._loupeEl && this._loupeEl.dataset.tzsUri === hit.href) return;
      const parsed = core.parseZoteroUri(hit.href);
      if (!parsed) return;
      clearTimeout(this._loupeTimer);
      this._loupeTimer = setTimeout(() => this.showLoupe(hit.el, parsed), 280);
    });
    this.registerDomEvent(doc, "mouseout", (ev) => {
      const hit = this.findZoteroPdfHoverTarget(ev.target);
      if (!hit) return;
      const rel = ev.relatedTarget;
      if (rel && (hit.el.contains(rel) || (typeof rel.closest === "function" && rel.closest(".tzs-hover-loupe")))) {
        return;
      }
      clearTimeout(this._loupeTimer);
      clearTimeout(this._loupeHideTimer);
      this._loupeHideTimer = setTimeout(() => this.hideLoupe(), 220);
    });
  }

  showLoupe(anchorEl, parsedUri) {
    if (this._unloaded || !anchorEl || !anchorEl.isConnected) return;
    const doc = getSafeDoc(anchorEl);
    if (!doc || !doc.body || !doc.defaultView) return;
    this.hideLoupe();
    const loupe = doc.createElement("div");
    loupe.addClass("tzs-hover-loupe");
    loupe.dataset.tzsUri = parsedUri.raw || "";
    loupe.addEventListener("mouseenter", () => { clearTimeout(this._loupeHideTimer); });
    loupe.addEventListener("mouseleave", () => {
      clearTimeout(this._loupeHideTimer);
      this._loupeHideTimer = setTimeout(() => this.hideLoupe(), 220);
    });
    const head = loupe.createDiv({ cls: "tzs-loupe-head" });
    head.createSpan({ text: "PDF Loupe · p. " + (parsedUri.page || "1") });
    setObsTip(head, parsedUri.raw);
    const body = loupe.createDiv({ cls: "tzs-loupe-body" });
    body.createDiv({ cls: "tzs-muted", text: "Rendering region…" });

    const rect = anchorEl.getBoundingClientRect();
    loupe.style.left = Math.max(12, Math.min(doc.defaultView.innerWidth - 440, rect.left)) + "px";
    loupe.style.top = (rect.bottom + 8 + 320 > doc.defaultView.innerHeight ? Math.max(12, rect.top - 320) : rect.bottom + 8) + "px";
    doc.body.appendChild(loupe);
    this._loupeEl = loupe;

    const hit = parsedUri.annotation
      ? (this._searchIndexByAnnKey ? this._searchIndexByAnnKey.get(String(parsedUri.annotation).toUpperCase()) : this.searchIndex.find((r) => r.annotationKey === parsedUri.annotation))
      : null;
    this.renderPdfCropInto(body, {
      libraryScope: parsedUri.libraryScope,
      attachmentKey: parsedUri.itemKey,
      pageLabel: parsedUri.page || "1",
      position: parsedUri.rect ? { pageIndex: Math.max(0, (parseInt(parsedUri.page, 10) || 1) - 1), rects: [parsedUri.rect] } : (hit ? hit.position : null),
      color: hit ? hit.color : "#FFD400",
    });
  }

  hideLoupe() {
    clearTimeout(this._loupeTimer);
    clearTimeout(this._loupeHideTimer);
    if (this._loupeEl) {
      this._loupeEl.remove();
      this._loupeEl = null;
    }
  }

  // ── Organizational Write-Back Action Bar on Literature Notes ───────────

  removeAllWriteBackBars() {
    const docs = new Set();
    const mainDoc = getSafeDoc();
    if (mainDoc) docs.add(mainDoc);
    if (this.app && this.app.workspace && typeof this.app.workspace.iterateAllLeaves === "function") {
      this.app.workspace.iterateAllLeaves((leaf) => {
        const d = leaf && leaf.view && leaf.view.containerEl && leaf.view.containerEl.ownerDocument;
        if (d) docs.add(d);
      });
    }
    docs.forEach((d) => {
      const bars = d.querySelectorAll(".tzs-writeback-bar");
      for (let i = 0; i < bars.length; i++) bars[i].remove();
    });
  }

  refreshWriteBackBar() {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view || !view.file || !view.containerEl) return;
    const existing = view.containerEl.querySelector(".tzs-writeback-bar");
    if (!this.settings.enableWriteBackBar) {
      if (existing) existing.remove();
      return;
    }
    const fm = this.app.metadataCache.getFileCache(view.file)?.frontmatter;
    const zKey = fm && (fm["zotero-key"] || fm.zotero_key || fm.zoteroKey);
    if (!zKey) {
      if (existing) existing.remove();
      return;
    }
    if (existing) existing.remove();
    const libPath = String(fm["zotero-library"] || (fm["zotero-group-id"] ? "groups/" + fm["zotero-group-id"] : "users/0"));
    const header = view.containerEl.querySelector(".view-header");
    if (!header || !header.parentElement) return;

    const bar = header.parentElement.createDiv({ cls: "tzs-writeback-bar" });
    header.parentElement.insertBefore(bar, header.nextSibling);
    bar.createSpan({ cls: "tzs-wb-label", text: "Zotero · " + String(zKey).toUpperCase() });
    const selectUri = core.buildZoteroUri("select", libPath, zKey);
    const addWbIcon = (iconName, fallback, toneCls, tip, onClick) => {
      const btn = bar.createEl("button", {
        type: "button",
        cls: "tzs-btn tzs-info-icon-btn" + (toneCls ? " " + toneCls : ""),
      });
      applyIcon(btn, iconName, fallback);
      setObsTip(btn, tip);
      btn.addEventListener("click", onClick);
      return btn;
    };
    addWbIcon(
      "refresh-cw",
      "↻",
      "",
      "Re-Sync Literature Note — Refresh metadata & highlights while keeping your notes and quote links intact",
      () => this.syncItem(libPath, zKey)
    );
    addWbIcon(
      "book-open",
      "P",
      "is-tone-pdf",
      "Open PDF — Opens this paper's primary PDF in Zotero Desk's in-tab PDF Reader (split right)",
      () => this.openPdfForActiveNote()
    );
    addWbIcon(
      "external-link",
      "Z",
      "",
      "Open in Zotero — Jump directly to this item inside Zotero Desktop",
      () => this.openZoteroTarget(selectUri)
    );
    addWbIcon(
      "link-2",
      "L",
      "is-tone-md",
      "Copy Z-Link — Copy APA Markdown Zotero link (uses cursor highlight's exact page/annotation if on a quote line, else item link)",
      async () => {
        const row = this.getItemByKey(zKey, libPath);
        let apaLabel = "";
        if (row && row.creators) {
          apaLabel = row.creators + ", " + (row.year || "n.d.");
        } else {
          const rawAuthors = Array.isArray(fm.authors) ? fm.authors : (fm.author ? [fm.author] : []);
          const lastNames = rawAuthors
            .map((a) => {
              const s = String(a || "").trim();
              if (!s) return "";
              if (s.includes(",")) return s.split(",")[0].trim();
              const parts = s.split(/\s+/);
              return parts[parts.length - 1];
            })
            .filter(Boolean);
          const yrM = /(?:18|19|20|21)\d{2}/.exec(String(fm.year || fm.date || ""));
          const yr = yrM ? yrM[0] : "n.d.";
          if (lastNames.length === 1) apaLabel = lastNames[0] + ", " + yr;
          else if (lastNames.length === 2) apaLabel = lastNames[0] + " & " + lastNames[1] + ", " + yr;
          else if (lastNames.length >= 3) apaLabel = lastNames[0] + " et al., " + yr;
          else apaLabel = String(fm.title || view.file.basename || zKey).slice(0, 45) + ", " + yr;
        }
        let mdLink = "[" + apaLabel + "](" + selectUri + ")";
        const ed = view.editor;
        if (ed && typeof ed.getCursor === "function" && typeof ed.getLine === "function") {
          const cur = ed.getCursor();
          const lineText = cur ? String(ed.getLine(cur.line) || "") : "";
          const uriMatch = /(zotero:\/\/open-pdf\/[^\s)\]]+)/i.exec(lineText);
          if (uriMatch) {
            const parsed = core.parseZoteroUri(uriMatch[1]);
            const pgPart = parsed && parsed.page ? ", p. " + parsed.page : "";
            mdLink = "[" + apaLabel + pgPart + "](" + uriMatch[1] + ")";
          }
        }
        await copyTextSafe(mdLink, getSafeDoc(bar));
        this.showNotice("Copied Z-Link: " + mdLink, 2600, bar);
      }
    );
    addWbIcon("tag", "#", "", "Add Tag — Add a tag to this Zotero item", () => this.promptAddTag(libPath, zKey));
    addWbIcon("folder-plus", "F", "", "Add to Collection — File this item into a Zotero collection", () => this.promptAddCollection(libPath, zKey));
    addWbIcon("git-branch", "R", "", "Link Related Item — Add a bidirectional link to another Zotero item", () => this.promptAddRelation(libPath, zKey));
    const wbAa = bar.createSpan({ cls: "tzs-aa-mark is-icon-only is-pushed-right" });
    setObsTip(wbAa, "Aporia Atelier · Scholarly Research Suite — Zotero Desk");
    const wbTheme = this.getEffectiveTheme(getSafeDoc(bar));
    bento.mountSvg(wbAa, bento.renderAporiaAtelierEmblemSVG(wbTheme, 15));
    bindTzsAporiaClick(wbAa, this.app, "Aporia Atelier · Zotero Desk");
  }

  async writeBackItemPatch(libraryScope, itemKey, buildPatchFn, successLabel, opts) {
    this._lastWriteBackError = null;
    if (this.settings.enableWriteBackRequests === false) {
      new Notice("Enable 'Enable Zotero 2-way write-back' in Zotero Desk settings.");
      return false;
    }
    const keyUp = String(itemKey || "").toUpperCase();
    const targetScope = core.getLibraryScope(libraryScope || "users/0").apiPath;

    // 1. Prefer Local Write Bridge (zero API key needed, instant live SQLite write via Zotero Desktop!)
    if (this.zoteroWriteBridgeOnline) {
      let existingData = {};
      const libs = this.snapshot && Array.isArray(this.snapshot.libraries) ? this.snapshot.libraries : [];
      for (let i = 0; i < libs.length; i++) {
        if (libs[i].apiPath !== targetScope) continue;
        const hit = (libs[i].items || []).find((it) => String((it.data && it.data.key) || it.key || "").toUpperCase() === keyUp);
        if (hit) { existingData = hit.data || hit; break; }
      }
      const rawPatch = buildPatchFn(existingData);
      const isAnn = Boolean((opts && opts.itemType === "annotation") || existingData.itemType === "annotation" || rawPatch.annotationColor || rawPatch.annotationType || rawPatch.annotationComment !== undefined);
      const patch = isAnn ? core.normalizeAnnotationPayloadForZotero(rawPatch) : rawPatch;
      const actionName = isAnn ? "update-annotation" : "patch-item";
      let activeScope = targetScope;
      let wbRes = await this.callLocalWriteBridge({
        action: actionName,
        libraryScope: activeScope,
        itemKey: keyUp,
        patch,
      });
      if (!wbRes.ok && wbRes.selfHealable === "relocate_scope") {
        const relocated = this.findKeyAcrossLibraries(keyUp, activeScope);
        if (relocated && relocated.libraryScope && relocated.libraryScope !== activeScope) {
          const retryRes = await this.callLocalWriteBridge({
            action: actionName,
            libraryScope: relocated.libraryScope,
            itemKey: keyUp,
            patch,
          });
          if (retryRes.ok) {
            activeScope = relocated.libraryScope;
            wbRes = retryRes;
          }
        }
      }
      if (!wbRes.ok && isAnn && wbRes.selfHealable === "normalize_annotation") {
        const healedPatch = core.normalizeAnnotationPayloadForZotero(patch);
        const retryRes = await this.callLocalWriteBridge({
          action: actionName,
          libraryScope: activeScope,
          itemKey: keyUp,
          patch: healedPatch,
        });
        wbRes = retryRes;
      }
      if (wbRes.ok) {
        for (let i = 0; i < libs.length; i++) {
          if (libs[i].apiPath !== activeScope) continue;
          const items = libs[i].items || [];
          for (let j = 0; j < items.length; j++) {
            const it = items[j];
            const ik = String((it.data && it.data.key) || it.key || "").toUpperCase();
            if (ik === keyUp) {
              if (it.data && typeof it.data === "object") Object.assign(it.data, patch);
              else Object.assign(it, patch);
              if (wbRes.version != null) {
                it.version = wbRes.version;
                if (it.data) it.data.version = wbRes.version;
              }
              break;
            }
          }
        }
        this.rebuildSearchIndex();
        await this.saveIndexCache();
        this.refreshWorkspaceViews();
        if (successLabel) new Notice(successLabel);
        return true;
      }
      this._lastWriteBackError = Object.assign({ action: actionName }, wbRes);
    }

    // 2. Fallback to Zotero Web API v3 when configured (with 412 version-conflict self-heal retry!)
    const webScope = this.resolveWebApiScope(libraryScope);
    const canWeb = Boolean(this.getApiKey()) && Boolean(webScope);
    if (!canWeb) {
      if (successLabel) {
        new Notice("Saved locally. Restart Zotero with Aporia Atelier plugins (or configure a Web API key) to push directly to Zotero.");
      }
      return false;
    }
    const headers = core.getWebHeaders(this.getApiKey());
    const url = core.buildWebApiUrl(webScope, "items/" + keyUp, null);

    let res = null;
    let appliedPatch = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const cur = await httpRequest({ url, headers });
      if (cur.status !== 200 || !cur.json) {
        this._lastWriteBackError = Object.assign({ action: "web-patch-item" }, core.classifySyncWriteOutcome(cur));
        if (successLabel) new Notice("Could not fetch item " + keyUp + " before write-back (HTTP " + cur.status + ").");
        return false;
      }
      const data = cur.json.data || cur.json;
      const rawPatch = buildPatchFn(data);
      const isAnn = Boolean((opts && opts.itemType === "annotation") || data.itemType === "annotation" || rawPatch.annotationColor || rawPatch.annotationType || rawPatch.annotationComment !== undefined);
      appliedPatch = isAnn ? core.normalizeAnnotationPayloadForZotero(rawPatch) : rawPatch;
      const patchHeaders = Object.assign({}, headers, { "If-Unmodified-Since-Version": String(cur.json.version || data.version || 0) });
      res = await httpRequest({
        url,
        method: "PATCH",
        headers: patchHeaders,
        contentType: "application/json",
        body: JSON.stringify(appliedPatch),
      });
      if (res.status === 412 && attempt === 0) {
        // Smart Self-Heal: refetch fresh item version on 412 Precondition Failed and retry once
        continue;
      }
      break;
    }
    if (res && res.status >= 200 && res.status < 300) {
      const patch = appliedPatch || {};
      this._lastWriteBackError = null;
      const libs = this.snapshot && Array.isArray(this.snapshot.libraries) ? this.snapshot.libraries : [];
      const resMeta = core.parseApiResponseMeta(res.headers);
      for (let i = 0; i < libs.length; i++) {
        if (libs[i].apiPath !== targetScope && libs[i].apiPath !== webScope) continue;
        const items = libs[i].items || [];
        for (let j = 0; j < items.length; j++) {
          const it = items[j];
          const ik = String((it.data && it.data.key) || it.key || "").toUpperCase();
          if (ik === keyUp) {
            if (it.data && typeof it.data === "object") {
              Object.assign(it.data, patch);
              if (resMeta.lastModifiedVersion != null) it.data.version = resMeta.lastModifiedVersion;
            } else {
              Object.assign(it, patch);
            }
            if (resMeta.lastModifiedVersion != null) it.version = resMeta.lastModifiedVersion;
            break;
          }
        }
      }
      this.rebuildSearchIndex();
      await this.saveIndexCache();
      this.refreshWorkspaceViews();
      if (successLabel) new Notice(successLabel);
      return true;
    }
    if (res) {
      this._lastWriteBackError = Object.assign({ action: "web-patch-item" }, core.classifySyncWriteOutcome(res));
    }
    if (!canWeb && res && (res.status === 405 || res.status === 403 || res.status === 501)) {
      if (successLabel) new Notice("Zotero Local API is read-only. Configure a Zotero Web API key and User ID in Zotero Desk settings for write-back.");
      return false;
    }
    if (successLabel) {
      new Notice("Zotero write-back rejected (HTTP " + (res ? res.status : 0) + "). Ensure Web API key has write permission.");
    }
    return false;
  }

  promptAddTag(libraryScope, itemKey, sourceEl, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const batchRows = Array.isArray(o.rows) && o.rows.length > 1 ? o.rows : null;
    this.openModalInWindow(new TextPromptModal(this.app, {
      heading: batchRows ? `Add Zotero Tag to ${batchRows.length} Items` : "Add Zotero Tag",
      desc: batchRows
        ? `Adds a tag across ${batchRows.length} selected items (opt-in write-back).`
        : "Adds a tag to " + itemKey + " in " + libraryScope + " (opt-in write-back).",
      placeholder: "e.g. core-reading",
      confirmLabel: "Add Tag",
      icon: "tag",
      accent: "blue",
      suggestions: this.getUniqueLibraryTags(60),
      onSubmit: async (tag) => {
        if (batchRows) {
          let okCount = 0;
          for (const r of batchRows) {
            if (!r || !r.key) continue;
            const ok = await this.patchZoteroItemTags(r, { add: [tag], remove: [] });
            if (ok) okCount++;
          }
          new Notice(`Added tag '${tag}' to ${okCount} item(s).`);
          if (typeof o.onRefresh === "function") o.onRefresh();
          else this.refreshWorkspaceViews();
          return okCount > 0;
        }
        const ok = await this.patchZoteroItemTags({ libraryScope, key: itemKey }, { add: [tag], remove: [] });
        if (ok) new Notice("Added tag '" + tag + "' to " + itemKey);
        if (typeof o.onRefresh === "function") o.onRefresh();
        return ok;
      },
    }), sourceEl);
  }

  promptCreateCollection(sourceEl) {
    const bs = this.browserState || {};
    const libs = this.getIndexedLibraries();
    if (!libs.length) {
      new Notice("No Zotero libraries indexed yet. Run Sync Now first.");
      return;
    }
    const targetLib = (bs.libraryFilter && bs.libraryFilter !== "all"
      ? libs.find((l) => l.apiPath === bs.libraryFilter)
      : null)
      || libs.find((l) => l.apiPath === "users/0")
      || libs[0];
    const parentKey = (bs.libraryFilter === targetLib.apiPath && bs.activeCollectionKey)
      ? String(bs.activeCollectionKey).toUpperCase()
      : "";
    let parentName = "";
    if (parentKey && Array.isArray(targetLib.collections)) {
      const hit = targetLib.collections.find((c) => String((c.data && c.data.key) || c.key || "").toUpperCase() === parentKey);
      if (hit) parentName = String((hit.data && hit.data.name) || hit.name || parentKey);
    }
    const desc = parentName
      ? 'Create a subcollection under "' + parentName + '" in ' + targetLib.name + "."
      : "Create a top-level collection in " + targetLib.name + ".";
    this.openModalInWindow(new TextPromptModal(this.app, {
      heading: parentName ? "New Subcollection" : "New Zotero Collection",
      desc,
      placeholder: "Collection name",
      confirmLabel: "Create",
      icon: "folder-plus",
      accent: "blue",
      onSubmit: (name) => this.createZoteroCollection(targetLib.apiPath, name, parentKey || null),
    }), sourceEl);
  }

  async createZoteroCollection(libraryScope, name, parentKey) {
    const cleanName = String(name || "").trim();
    if (!cleanName) return false;
    if (!this.settings.enableWriteBackRequests) {
      new Notice("Zotero Local API is read-only — enable 'Enable Zotero write-back requests' and add a Web API key in Settings to create collections.");
      return false;
    }
    const webScope = this.resolveWebApiScope(libraryScope);
    if (!this.getApiKey() || !webScope) {
      new Notice("Configure a Zotero Web API key and User ID in Zotero Desk Settings to create collections.");
      return false;
    }
    const url = core.buildWebApiUrl(webScope, "collections", null);
    const payload = [{ name: cleanName, parentCollection: parentKey || false }];
    const res = await httpRequest({
      url,
      method: "POST",
      headers: core.getWebHeaders(this.getApiKey()),
      contentType: "application/json",
      body: JSON.stringify(payload),
    });
    if (res.status < 200 || res.status >= 300 || !res.json || !res.json.successful || !res.json.successful["0"]) {
      new Notice("Zotero rejected collection creation (HTTP " + res.status + ").");
      return false;
    }
    const created = res.json.successful["0"];
    const cKey = String((created.data && created.data.key) || created.key || "").toUpperCase();
    const lib = this.getIndexedLibraries().find((l) => l.apiPath === libraryScope || l.apiPath === webScope);
    if (lib) {
      if (!Array.isArray(lib.collections)) lib.collections = [];
      lib.collections.push(created);
      if (parentKey && this.browserState) {
        this.browserState.expandedCollections.add(lib.apiPath + ":" + String(parentKey).toUpperCase());
      }
      if (cKey && this.browserState) {
        this.browserState.libraryFilter = lib.apiPath;
        this.browserState.activeCollectionKey = cKey;
        this.browserState.activeVirtualScope = null;
      }
    }
    await this.saveIndexCache();
    this.refreshWorkspaceViews();
    new Notice('Created collection "' + cleanName + '".');
    return true;
  }

  getItemOverrideEntry(libraryScope, itemKey) {
    if (!this.localAnnotations.itemOverrides || typeof this.localAnnotations.itemOverrides !== "object") {
      this.localAnnotations.itemOverrides = {};
    }
    const scope = core.getLibraryScope(libraryScope || "users/0").apiPath;
    const keyUp = String(itemKey || "").toUpperCase();
    const id = scope + ":" + keyUp;
    if (!this.localAnnotations.itemOverrides[id]) {
      this.localAnnotations.itemOverrides[id] = {
        libraryScope: scope,
        key: keyUp,
        collectionsAdd: [],
        collectionsRemove: [],
        relationsAdd: [],
        relationsRemove: [],
        tagsAdd: [],
        tagsRemove: [],
        dateModified: new Date().toISOString(),
      };
    }
    return { id, entry: this.localAnnotations.itemOverrides[id] };
  }

  cleanupItemOverrideEntry(id) {
    const ov = this.localAnnotations.itemOverrides && this.localAnnotations.itemOverrides[id];
    if (!ov) return;
    const empty = (!ov.collectionsAdd || !ov.collectionsAdd.length)
      && (!ov.collectionsRemove || !ov.collectionsRemove.length)
      && (!ov.relationsAdd || !ov.relationsAdd.length)
      && (!ov.relationsRemove || !ov.relationsRemove.length)
      && (!ov.tagsAdd || !ov.tagsAdd.length)
      && (!ov.tagsRemove || !ov.tagsRemove.length);
    if (empty) {
      delete this.localAnnotations.itemOverrides[id];
      if (!Object.keys(this.localAnnotations.itemOverrides).length) {
        delete this.localAnnotations.itemOverrides;
      }
    }
  }

  async toggleItemCollectionMembership(libraryScope, itemKey, colObj, action) {
    const keyUp = String(itemKey || "").toUpperCase();
    const colKeyUp = String((colObj && colObj.key) || "").toUpperCase();
    const colName = (colObj && colObj.name) || colKeyUp;
    if (!keyUp || !colKeyUp) return { ok: false };
    const canRemote = Boolean(this.settings.enableWriteBackRequests && this.getApiKey() && this.resolveWebApiScope(libraryScope));
    if (canRemote) {
      const ok = await this.writeBackItemPatch(
        libraryScope,
        keyUp,
        (d) => core.buildCollectionPatchPayload(d.collections, action === "add" ? colKeyUp : null, action === "remove" ? colKeyUp : null),
        action === "add" ? ('Added to "' + colName + '"') : ('Removed from "' + colName + '"')
      );
      return { ok, mode: "zotero" };
    }

    const { id, entry } = this.getItemOverrideEntry(libraryScope, keyUp);
    const scope = core.getLibraryScope(libraryScope || "users/0").apiPath;
    const lib = this.getIndexedLibraries().find((l) => l.apiPath === scope);
    const rawItem = lib && Array.isArray(lib.items)
      ? lib.items.find((it) => String((it.data && it.data.key) || it.key || "").toUpperCase() === keyUp)
      : null;
    const rawCols = new Set(
      (rawItem && Array.isArray((rawItem.data && rawItem.data.collections) || rawItem.collections)
        ? ((rawItem.data && rawItem.data.collections) || rawItem.collections)
        : []
      ).map((c) => String(c).toUpperCase())
    );
    entry.collectionsAdd = (entry.collectionsAdd || []).filter((k) => String(k).toUpperCase() !== colKeyUp);
    entry.collectionsRemove = (entry.collectionsRemove || []).filter((k) => String(k).toUpperCase() !== colKeyUp);
    if (action === "add" && !rawCols.has(colKeyUp)) entry.collectionsAdd.push(colKeyUp);
    if (action === "remove" && rawCols.has(colKeyUp)) entry.collectionsRemove.push(colKeyUp);
    entry.dateModified = new Date().toISOString();
    this.cleanupItemOverrideEntry(id);
    await this.saveLocalAnnotations();
    this.refreshWorkspaceViews();
    new Notice((action === "add" ? 'Added to "' : 'Removed from "') + colName + '" (saved locally in Zotero Desk)');
    return { ok: true, mode: "local" };
  }

  promptAddCollection(libraryScope, itemKey, sourceEl, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const batchRows = Array.isArray(o.rows) && o.rows.length > 1
      ? o.rows.filter((r) => r && r.libraryScope === libraryScope)
      : null;
    const keyUp = String(itemKey || "").toUpperCase();
    const lib = this.getIndexedLibraries().find((l) => l.apiPath === libraryScope) || null;
    const cols = this.getAllIndexedCollections().filter((c) => c.libraryScope === libraryScope);
    const allRows = this.getSyncMatrixRows();
    const treeNodes = lib ? core.buildCollectionTree(lib.collections || [], allRows, lib.apiPath) : [];
    const targetRow = allRows.find((r) => r.libraryScope === libraryScope && r.key === keyUp) || null;
    const existingKeys = new Set(targetRow && Array.isArray(targetRow.collectionKeys) ? targetRow.collectionKeys.map((k) => String(k).toUpperCase()) : []);
    const hasKey = Boolean(this.getApiKey() && this.resolveWebApiScope(libraryScope));
    const wbOn = Boolean(this.settings.enableWriteBackRequests);
    const localModeText = !wbOn && hasKey
      ? "Local mode — changes save in Zotero Desk until write-back is enabled."
      : (!hasKey && !this.zoteroWriteBridgeOnline ? "Zotero Local API is read-only — changes save locally in Zotero Desk (restart Zotero with Taxonomy Triage or add a Web API key in Settings to sync back to Zotero)." : "");
    this.openModalInWindow(new CollectionPickerModal(this.app, {
      plugin: this,
      treeNodes,
      collections: cols,
      libraryName: lib ? lib.name : libraryScope,
      libraryType: lib ? lib.type : "user",
      itemTitle: batchRows ? `${batchRows.length} Selected Items` : (targetRow ? targetRow.title : keyUp),
      existingKeys,
      folderIconStyle: this.settings.folderIconStyle || "zotero-blue",
      localModeText,
      canEnableWriteBack: Boolean(!wbOn && hasKey),
    }, async (col) => {
      if (batchRows) {
        let lastRes = { ok: false };
        for (const r of batchRows) {
          lastRes = await this.toggleItemCollectionMembership(libraryScope, r.key, col, col.action || "add");
        }
        if (typeof o.onRefresh === "function") o.onRefresh();
        return lastRes;
      }
      const res = await this.toggleItemCollectionMembership(libraryScope, keyUp, col, col.action || "add");
      if (typeof o.onRefresh === "function") o.onRefresh();
      return res;
    }), sourceEl);
  }

  async toggleRelatedItems(sourceRow, targetRows, action) {
    const targets = Array.isArray(targetRows) ? targetRows.filter((t) => t && t.key) : [];
    if (!sourceRow || !sourceRow.key || !targets.length) return false;
    const canRemote = Boolean(this.settings.enableWriteBackRequests && this.getApiKey() && this.resolveWebApiScope(sourceRow.libraryScope));
    if (canRemote) {
      let okCount = 0;
      for (let i = 0; i < targets.length; i++) {
        const tgt = targets[i];
        const uriSrc = core.buildZoteroItemUri(sourceRow.libraryScope, sourceRow.key);
        const uriTgt = core.buildZoteroItemUri(tgt.libraryScope, tgt.key);
        const ok1 = await this.writeBackItemPatch(
          sourceRow.libraryScope,
          sourceRow.key,
          (d) => (action === "remove" ? core.buildDcRelationRemovePayload(d.relations, uriTgt) : core.buildDcRelationPatchPayload(d.relations, uriTgt)),
          ""
        );
        const ok2 = await this.writeBackItemPatch(
          tgt.libraryScope,
          tgt.key,
          (d) => (action === "remove" ? core.buildDcRelationRemovePayload(d.relations, uriSrc) : core.buildDcRelationPatchPayload(d.relations, uriSrc)),
          ""
        );
        if (ok1 && ok2) okCount++;
      }
      if (okCount > 0) {
        new Notice((action === "remove" ? "Unlinked " : "Linked ") + okCount + " related item(s).");
      }
      return okCount === targets.length;
    }

    for (let i = 0; i < targets.length; i++) {
      const tgt = targets[i];
      const uriSrc = core.buildZoteroItemUri(sourceRow.libraryScope, sourceRow.key);
      const uriTgt = core.buildZoteroItemUri(tgt.libraryScope, tgt.key);
      const applySide = (scope, key, uri) => {
        const scopeNorm = core.getLibraryScope(scope || "users/0").apiPath;
        const keyNorm = String(key || "").toUpperCase();
        const lib = this.getIndexedLibraries().find((l) => l.apiPath === scopeNorm);
        const rawItem = lib && Array.isArray(lib.items)
          ? lib.items.find((it) => String((it.data && it.data.key) || it.key || "").toUpperCase() === keyNorm)
          : null;
        const rawRelRaw = rawItem && ((rawItem.data && rawItem.data.relations && rawItem.data.relations["dc:relation"]) || (rawItem.relations && rawItem.relations["dc:relation"]));
        const rawRelSet = new Set(Array.isArray(rawRelRaw) ? rawRelRaw.map((u) => String(u || "").trim()) : (rawRelRaw ? [String(rawRelRaw).trim()] : []));
        const hasRawRel = rawRelSet.has(String(uri || "").trim());

        const { id, entry } = this.getItemOverrideEntry(scopeNorm, keyNorm);
        entry.relationsAdd = (entry.relationsAdd || []).filter((u) => u !== uri);
        entry.relationsRemove = (entry.relationsRemove || []).filter((u) => u !== uri);
        if (action === "remove" && hasRawRel) entry.relationsRemove.push(uri);
        else if (action !== "remove" && !hasRawRel) entry.relationsAdd.push(uri);
        entry.dateModified = new Date().toISOString();
        this.cleanupItemOverrideEntry(id);
      };
      applySide(sourceRow.libraryScope, sourceRow.key, uriTgt);
      applySide(tgt.libraryScope, tgt.key, uriSrc);
    }
    await this.saveLocalAnnotations();
    this.refreshWorkspaceViews();
    const label = targets.length === 1 ? (targets[0].title || targets[0].displayLabel) : (targets.length + " items");
    new Notice((action === "remove" ? "Unlinked " : "Linked related item: ") + label + " (saved locally in Zotero Desk)");
    return true;
  }

  promptAddRelation(libraryScope, itemKey, sourceEl) {
    const keyUp = String(itemKey || "").toUpperCase();
    const allRows = this.getSyncMatrixRows();
    const sourceItem = allRows.find((r) => r.libraryScope === libraryScope && r.key === keyUp)
      || allRows.find((r) => r.key === keyUp)
      || null;
    if (!sourceItem) {
      new Notice("Select an indexed Zotero item first.");
      return;
    }
    const libs = this.getIndexedLibraries();
    const { libTrees } = buildLibraryTrees(libs, allRows);
    const existingIds = new Set(core.resolveRelatedItems(sourceItem, allRows).map((r) => r.id));
    const canRemote = Boolean(this.settings.enableWriteBackRequests && this.getApiKey() && this.resolveWebApiScope(libraryScope));
    const localModeText = canRemote ? "" : "Local mode — links save in Zotero Desk (enable Write-Back + Web API key in Settings to sync to Zotero).";
    this.openModalInWindow(new RelatedItemPickerModal(this.app, {
      plugin: this,
      sourceItem,
      allRows,
      libs,
      libTrees,
      existingIds,
      folderIconStyle: this.settings.folderIconStyle || "zotero-blue",
      localModeText,
    }, (chosenRows) => this.toggleRelatedItems(sourceItem, chosenRows, "add")), sourceEl);
  }

  async linkBidirectionalDcRelation(refA, refB) {
    const uriA = core.buildZoteroItemUri(refA.libraryScope, refA.itemKey);
    const uriB = core.buildZoteroItemUri(refB.libraryScope, refB.itemKey);
    const ok1 = await this.writeBackItemPatch(
      refA.libraryScope,
      refA.itemKey,
      (d) => core.buildDcRelationPatchPayload(d.relations, uriB),
      "Linked related item: " + refB.itemKey
    );
    const ok2 = await this.writeBackItemPatch(
      refB.libraryScope,
      refB.itemKey,
      (d) => core.buildDcRelationPatchPayload(d.relations, uriA),
      "Linked related item: " + refA.itemKey
    );
    return ok1 && ok2;
  }

  // ── Tablet / E-Ink PDF /Annots Normalizer ──────────────────────────────

  async extractPdfAnnotsFromVaultFile(pdfFile, palette) {
    const buf = await this.app.vault.readBinary(pdfFile);
    const pdfjs = await loadPdfJs();
    const doc = await pdfjs.getDocument({ data: buf }).promise;
    const collected = [];
    try {
      let labels = null;
      try { labels = await doc.getPageLabels(); } catch (_err) { labels = null; }
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const annots = await page.getAnnotations();
        if (!annots || !annots.length) continue;
        const textItems = (await page.getTextContent()).items || [];
        const pLabel = labels && labels[i - 1] ? String(labels[i - 1]) : String(i);
        for (let a = 0; a < annots.length; a++) {
          const rec = core.normalizePdfAnnotToRecord(annots[a], i, pLabel, palette, textItems);
          if (rec) collected.push(rec);
        }
      }
    } finally {
      if (doc && typeof doc.destroy === "function") {
        try { await doc.destroy(); } catch (_err) {}
      }
    }
    return collected;
  }

  async writeEinkLiteratureNote(einkState) {
    const file = this.app.vault.getAbstractFileByPath(einkState.pdfFilePath);
    if (!(file instanceof TFile)) return null;
    const palette = this.getActivePalette();
    const normalized = core.applyColorOverrides(einkState.annots, einkState.overrides, palette);
    const syntheticItem = {
      key: "EINK" + file.basename.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 6),
      itemType: "document",
      creators: [{ name: "E-Ink Import" }],
      date: String(new Date().getFullYear()),
      extra: "Citation Key: " + core.sanitizeFilename(file.basename, 32).toLowerCase().replace(/[^a-z0-9]/g, ""),
    };
    syntheticItem["title"] = file.basename;
    const folder = normalizePath(this.settings.literatureFolder || "_Literature_Notes");
    await this.ensureFolder(folder);
    const outPath = normalizePath(folder + "/" + core.sanitizeFilename(file.basename + " (E-Ink)", 95) + ".md");
    const existingFile = this.app.vault.getAbstractFileByPath(outPath);
    const existingText = existingFile instanceof TFile ? await this.app.vault.read(existingFile) : "";
    const merged = core.mergeLiteratureNote(existingText, syntheticItem, normalized, {
      library: "users/0",
      attachmentKey: "",
      vaultPdfPath: file.path,
    }, palette, {
      isStandaloneEink: true,
      vaultPdfPath: file.path,
      device: einkState.device || "auto",
      showSemanticLabels: this.settings.showSemanticLabels,
    });
    let outFile = null;
    if (existingFile instanceof TFile) {
      await this.app.vault.modify(existingFile, merged);
      outFile = existingFile;
    } else {
      outFile = await this.app.vault.create(outPath, merged);
    }

    if (einkState.pushToZotero) {
      const wantName = String(file.name || "").toLowerCase();
      let matchedLib = null;
      let matchedAttKey = "";
      const libs = this.getIndexedLibraries();
      for (let i = 0; i < libs.length && !matchedAttKey; i++) {
        const items = libs[i].items || [];
        for (let j = 0; j < items.length; j++) {
          const d = (items[j] && items[j].data) || items[j] || {};
          if (d.itemType === "attachment" && d.key && String(d.filename || "").toLowerCase() === wantName) {
            matchedLib = libs[i];
            matchedAttKey = String(d.key).toUpperCase();
            break;
          }
        }
      }
      if (!this.settings.enableWriteBackRequests) {
        new Notice("Skipped Zotero push: enable 'Enable Zotero write-back requests' in Zotero Desk settings.");
      } else if (!matchedLib || !matchedAttKey) {
        new Notice("Skipped Zotero push: no indexed Zotero attachment matches filename \"" + file.name + "\".");
      } else {
        const webScope = this.resolveWebApiScope(matchedLib.apiPath);
        if (!this.getApiKey() || !webScope) {
          new Notice("Skipped Zotero push: configure a Zotero Web API key and User ID in Zotero Desk settings.");
        } else {
          const payloads = normalized.map((ann, idx) => core.buildZoteroAnnotationWritePayload(ann, matchedAttKey, idx));
          const url = core.buildWebApiUrl(webScope, "items", null);
          let pushed = 0;
          for (let offset = 0; offset < payloads.length; offset += 50) {
            const chunk = payloads.slice(offset, offset + 50);
            const res = await httpRequest({
              url,
              method: "POST",
              headers: core.getWebHeaders(this.getApiKey()),
              contentType: "application/json",
              body: JSON.stringify(chunk),
            });
            if (res.status >= 200 && res.status < 300) {
              const suc = res.json && res.json.successful ? Object.keys(res.json.successful).length : chunk.length;
              pushed += suc;
            } else {
              new Notice("Zotero E-Ink push failed (HTTP " + res.status + ") after " + pushed + " annotation(s).");
              break;
            }
          }
          if (pushed > 0) new Notice("Pushed " + pushed + " E-Ink annotation(s) to Zotero attachment " + matchedAttKey + ".");
        }
      }
    }
    return outFile;
  }

  // ── Passive ZotLit + ZotFlow Migration Helpers (Zero Live Coupling) ────

  detectLegacySettingsReadOnly() {
    const plugins = (this.app && this.app.plugins && this.app.plugins.plugins) || {};
    const zf = plugins["zotflow"] && plugins["zotflow"].settings ? plugins["zotflow"].settings : null;
    const zl = plugins["zotlit"] && plugins["zotlit"].settings ? plugins["zotlit"].settings : null;
    const br = plugins["obsidian-zotlit-zotflow-bridge"] && plugins["obsidian-zotlit-zotflow-bridge"].settings
      ? plugins["obsidian-zotlit-zotflow-bridge"].settings
      : null;
    return core.importLegacyPluginSettings(zf, zl, br);
  }

  async detectLegacySettingsReadOnlyAsync() {
    const plugins = (this.app && this.app.plugins && this.app.plugins.plugins) || {};
    const cfgDir = (this.app && this.app.vault && this.app.vault.configDir) || ".obsidian";
    const adapter = this.app && this.app.vault && this.app.vault.adapter;
    const readDiskJson = async (pluginId) => {
      if (!adapter || typeof adapter.exists !== "function" || typeof adapter.read !== "function") return null;
      const rel = `${cfgDir}/plugins/${pluginId}/data.json`;
      try {
        if (!(await adapter.exists(rel))) return null;
        const raw = await adapter.read(rel);
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === "object" ? parsed : null;
      } catch (_) {
        return null;
      }
    };
    const zfMem = plugins["zotflow"] && plugins["zotflow"].settings ? plugins["zotflow"].settings : null;
    const zlMem = plugins["zotlit"] && plugins["zotlit"].settings ? plugins["zotlit"].settings : null;
    const brMem = plugins["obsidian-zotlit-zotflow-bridge"] && plugins["obsidian-zotlit-zotflow-bridge"].settings
      ? plugins["obsidian-zotlit-zotflow-bridge"].settings
      : null;
    const [zfDisk, zlDisk, brDisk] = await Promise.all([
      zfMem ? Promise.resolve(null) : readDiskJson("zotflow"),
      zlMem ? Promise.resolve(null) : readDiskJson("zotlit"),
      brMem ? Promise.resolve(null) : readDiskJson("obsidian-zotlit-zotflow-bridge"),
    ]);
    return core.importLegacyPluginSettings(zfMem || zfDisk, zlMem || zlDisk, brMem || brDisk);
  }

  async scanLegacyLiteratureNotes() {
    const out = [];
    const files = this.app.vault.getMarkdownFiles();
    for (let i = 0; i < files.length; i++) {
      const text = await this.app.vault.cachedRead(files[i]);
      const info = core.detectLegacyNoteMarkers(text);
      if (info.isLegacy) {
        out.push({ path: files[i].path, file: files[i], alreadyMigrated: info.alreadyMigrated, info });
      }
    }
    return out;
  }

  async applyImportedLegacySettings(imp) {
    if (!imp) return;
    if (imp.zoteroStoragePath) this.settings.zoteroStoragePath = imp.zoteroStoragePath;
    if (imp.literatureFolder) this.settings.literatureFolder = imp.literatureFolder;
    if (imp.annotationImageFolder) this.settings.attachmentFolder = imp.annotationImageFolder;
    await this.saveSettings();
    new Notice("Imported legacy settings into Zotero Desk.");
  }

  async wrapLegacyNotes(legacyNotes) {
    let wrapped = 0;
    for (let i = 0; i < (legacyNotes || []).length; i++) {
      const entry = legacyNotes[i];
      if (!entry || entry.alreadyMigrated || !(entry.file instanceof TFile)) continue;
      const raw = await this.app.vault.read(entry.file);
      const res = core.migrateLegacyNoteNonDestructive(raw);
      if (res.modified) {
        await this.app.vault.modify(entry.file, res.markdown);
        wrapped++;
      }
    }
    return wrapped;
  }
}

module.exports = TaxonomyZoteroSyncPlugin;
