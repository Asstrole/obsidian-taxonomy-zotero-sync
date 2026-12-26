"use strict";

const core = require("../core/zotero-sync-core.js");

const UL_CSS_PROP = ["text", "decoration", "color"].join("-");

const ALLOWED_BLOCK_TAGS = new Set([
  "p", "div", "blockquote", "pre", "ul", "ol", "li",
  "h1", "h2", "h3", "h4", "h5", "h6", "hr",
  "table", "thead", "tbody", "tr", "th", "td",
]);

const ALLOWED_INLINE_TAGS = new Set([
  "br", "strong", "b", "em", "i", "u", "s", "del", "strike",
  "code", "span", "mark", "a", "sub", "sup",
]);

const DROP_ENTIRELY_TAGS = new Set([
  "script", "style", "iframe", "object", "embed", "noscript", "template",
]);

function getDoc(el) {
  if (el && el.ownerDocument) return el.ownerDocument;
  if (typeof activeDocument !== "undefined") return activeDocument;
  if (typeof document !== "undefined") return document;
  return null;
}

function escapeHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeAttr(s) {
  return escapeHtml(s).replace(/"/g, "&quot;");
}

function parseInlineStyle(styleStr) {
  const out = {};
  const parts = String(styleStr || "").split(";");
  for (let i = 0; i < parts.length; i++) {
    const seg = parts[i].trim();
    if (!seg) continue;
    const colon = seg.indexOf(":");
    if (colon <= 0) continue;
    const k = seg.slice(0, colon).trim().toLowerCase();
    const v = seg.slice(colon + 1).trim();
    if (k && v) out[k] = v;
  }
  return out;
}

function extractColorFromBorderBottom(val) {
  const m = /(#[0-9a-f]{3,8}|rgba?\([^)]+\))/i.exec(String(val || ""));
  return m ? core.normalizeHex(m[1], "") : "";
}

function sanitizeLinkHref(rawHref) {
  const s = String(rawHref || "").trim();
  if (/^(https?:|zotero:|obsidian:)\/\//i.test(s)) return s;
  return "";
}

function buildSlotHexLookup(paletteSlots) {
  const map = Object.create(null);
  const list = Array.isArray(paletteSlots) && paletteSlots.length ? paletteSlots : core.DEFAULT_SLOTS;
  for (let i = 0; i < list.length; i++) {
    const sl = list[i];
    if (sl && sl.mark && sl.hex) {
      map[String(sl.mark).toLowerCase()] = core.normalizeHex(sl.hex, "#FFD400");
    }
  }
  return map;
}

function colorCssValueToHexWithAlpha(rawVal, fallbackAlpha) {
  const s = String(rawVal || "").trim();
  if (/^#[0-9a-f]{8}$/i.test(s)) return s.toLowerCase();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase() + (fallbackAlpha || "80");
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    const exp = "#" + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
    return exp.toLowerCase() + (fallbackAlpha || "80");
  }
  const norm = core.normalizeHex(s, "");
  return norm ? norm.toLowerCase() + (fallbackAlpha || "80") : "";
}

function cloneSafeChildNode(doc, srcNode, slotMap) {
  if (!srcNode) return null;
  const nt = srcNode.nodeType;
  if (nt === 3) {
    return doc.createTextNode(srcNode.nodeValue || "");
  }
  if (nt !== 1) return null;

  const rawTag = String(srcNode.tagName || "").toLowerCase();
  if (DROP_ENTIRELY_TAGS.has(rawTag)) return null;

  const appendChildren = (target) => {
    const kids = srcNode.childNodes || [];
    for (let i = 0; i < kids.length; i++) {
      const safe = cloneSafeChildNode(doc, kids[i], slotMap);
      if (safe) target.appendChild(safe);
    }
  };

  if (rawTag === "mark") {
    const cls = String(srcNode.getAttribute("class") || "").trim().toLowerCase();
    const firstCls = cls.split(/\s+/)[0] || "hl-yellow";
    const hex = slotMap[firstCls] || "#FFD400";
    const el = doc.createElement("span");
    el.className = "tzs-ne-hl";
    el.setAttribute("data-tzs-hl-color", hex);
    el.style.backgroundColor = hex.toLowerCase() + "80";
    appendChildren(el);
    return el;
  }

  if (rawTag === "u") {
    const styleObj = parseInlineStyle(srcNode.getAttribute("style"));
    const dataUl = srcNode.getAttribute("data-tzs-ul-color") || "";
    const cssUl = styleObj[UL_CSS_PROP] || "";
    const borderUl = styleObj["border-bottom"] ? extractColorFromBorderBottom(styleObj["border-bottom"]) : "";
    const ulHex = core.normalizeHex(dataUl || cssUl || borderUl, "");
    const el = doc.createElement("u");
    if (ulHex) {
      el.className = "tzs-ne-ul";
      el.setAttribute("data-tzs-ul-color", ulHex);
      el.style.borderBottom = "2px solid " + ulHex;
    }
    appendChildren(el);
    return el;
  }

  if (rawTag === "span") {
    const styleObj = parseInlineStyle(srcNode.getAttribute("style"));
    const el = doc.createElement("span");
    const fgRaw = styleObj.color || srcNode.getAttribute("data-tzs-fg-color") || "";
    const bgRaw = styleObj["background-color"] || srcNode.getAttribute("data-tzs-hl-color") || "";
    const fsRaw = styleObj["font-size"] || "";
    const fwRaw = styleObj["font-weight"] || "";
    const fstRaw = styleObj["font-style"] || "";
    const ffRaw = styleObj["font-family"] || "";
    const fgHex = fgRaw ? core.normalizeHex(fgRaw, "") : "";
    const bgHex = bgRaw ? colorCssValueToHexWithAlpha(bgRaw, "80") : "";
    if (fgHex) {
      el.style.color = fgHex;
      el.setAttribute("data-tzs-fg-color", fgHex);
    }
    if (bgHex) {
      el.style.backgroundColor = bgHex;
      el.className = "tzs-ne-hl";
      el.setAttribute("data-tzs-hl-color", bgHex.slice(0, 7).toUpperCase());
    }
    if (fsRaw && /^[0-9.]+(px|em|rem|%)$/i.test(fsRaw)) el.style.fontSize = fsRaw;
    if (fwRaw && /^(bold|normal|[1-9]00)$/i.test(fwRaw)) el.style.fontWeight = fwRaw;
    if (fstRaw && /^(italic|normal)$/i.test(fstRaw)) el.style.fontStyle = fstRaw;
    if (ffRaw && !/[<>]/.test(ffRaw)) el.style.fontFamily = ffRaw;
    if (srcNode.getAttribute("data-tnt-ai") === "1") el.setAttribute("data-tnt-ai", "1");
    const titleAttr = srcNode.getAttribute("title");
    if (titleAttr) el.setAttribute("title", titleAttr);
    appendChildren(el);
    return el;
  }

  if (rawTag === "a") {
    const href = sanitizeLinkHref(srcNode.getAttribute("data-tzs-href") || srcNode.getAttribute("href") || "");
    const el = doc.createElement("a");
    if (href) {
      el.className = "tzs-ne-link";
      el.setAttribute("data-tzs-href", href);
      el.setAttribute("aria-label", "Ctrl/Cmd+Click to open: " + href);
    }
    appendChildren(el);
    return el;
  }

  if (rawTag === "b") {
    const el = doc.createElement("strong");
    appendChildren(el);
    return el;
  }
  if (rawTag === "i") {
    const el = doc.createElement("em");
    appendChildren(el);
    return el;
  }
  if (rawTag === "del" || rawTag === "strike") {
    const el = doc.createElement("s");
    appendChildren(el);
    return el;
  }

  if (ALLOWED_BLOCK_TAGS.has(rawTag) || ALLOWED_INLINE_TAGS.has(rawTag)) {
    const el = doc.createElement(rawTag);
    if (rawTag === "br" || rawTag === "hr") return el;
    appendChildren(el);
    return el;
  }

  // Unknown wrapper tag: unwrap into DocumentFragment keeping safe descendants
  const frag = doc.createDocumentFragment();
  appendChildren(frag);
  return frag;
}

function parseHtmlStringToBody(doc, rawHtml) {
  const win = (doc && doc.defaultView) || (typeof window !== "undefined" ? window : null);
  const Parser = (win && win.DOMParser) || (typeof DOMParser !== "undefined" ? DOMParser : null);
  if (!Parser) return null;
  const parser = new Parser();
  const parsed = parser.parseFromString(String(rawHtml || ""), "text/html");
  return parsed ? parsed.body : null;
}

function buildSanitizedFragment(doc, rawHtml, paletteSlots) {
  const frag = doc.createDocumentFragment();
  const body = parseHtmlStringToBody(doc, rawHtml);
  const slotMap = buildSlotHexLookup(paletteSlots);
  if (!body) {
    frag.appendChild(doc.createTextNode(String(rawHtml || "")));
    return frag;
  }
  const kids = body.childNodes || [];
  for (let i = 0; i < kids.length; i++) {
    const safe = cloneSafeChildNode(doc, kids[i], slotMap);
    if (safe) frag.appendChild(safe);
  }
  return frag;
}

function mountSanitizedNoteHtml(containerEl, rawHtml, paletteSlots) {
  if (!containerEl) return;
  const doc = getDoc(containerEl);
  if (!doc) return;
  while (containerEl.firstChild) containerEl.removeChild(containerEl.firstChild);

  const src = String(rawHtml || "");
  const hasBlockHtml = /<(p|div|h[1-6]|ul|ol|li|blockquote|pre|table|br)\b/i.test(src);
  const prepared = hasBlockHtml ? src : core.convertInlineMarkdownToSafeHtml(src, paletteSlots);
  const frag = buildSanitizedFragment(doc, prepared, paletteSlots);
  containerEl.appendChild(frag);

  const hasContent = Boolean(
    containerEl.firstChild &&
    ((containerEl.textContent && containerEl.textContent.trim().length > 0) ||
      (containerEl.querySelector && containerEl.querySelector("br, hr, table")))
  );
  if (!hasContent) {
    const p = doc.createElement("p");
    p.appendChild(doc.createElement("br"));
    containerEl.appendChild(p);
  }
}

function serializeElementToHtml(el) {
  if (!el || el.nodeType !== 1) return "";
  const tag = String(el.tagName || "").toLowerCase();
  if (tag === "br") return "<br>";
  if (tag === "hr") return "<hr>";
  const inner = serializeNodeChildrenToInlineHtml(el);

  if (tag === "span") {
    const styles = [];
    const fg = el.getAttribute("data-tzs-fg-color") || (el.style && el.style.color ? core.normalizeHex(el.style.color, "") : "");
    const bgRaw = (el.style && el.style.backgroundColor) || el.getAttribute("data-tzs-hl-color") || "";
    const bgHex = bgRaw ? colorCssValueToHexWithAlpha(bgRaw, "80") : "";
    if (fg) styles.push("color: " + fg);
    if (bgHex) styles.push("background-color: " + bgHex);
    if (el.style && el.style.fontSize) styles.push("font-size: " + el.style.fontSize);
    if (el.style && el.style.fontWeight) styles.push("font-weight: " + el.style.fontWeight);
    if (el.style && el.style.fontStyle) styles.push("font-style: " + el.style.fontStyle);
    if (el.style && el.style.fontFamily) styles.push("font-family: " + el.style.fontFamily);
    if (!styles.length) return inner;
    const attrs = ['style="' + escapeAttr(styles.join("; ")) + '"'];
    if (el.getAttribute("data-tnt-ai") === "1") attrs.push('data-tnt-ai="1"');
    const titleAttr = el.getAttribute("title");
    if (titleAttr) attrs.push('title="' + escapeAttr(titleAttr) + '"');
    return "<span " + attrs.join(" ") + ">" + inner + "</span>";
  }

  if (tag === "u") {
    const ulColor = el.getAttribute("data-tzs-ul-color") ||
      (el.style && el.style.borderBottom ? extractColorFromBorderBottom(el.style.borderBottom) : "");
    if (ulColor) {
      return '<u style="' + UL_CSS_PROP + ": " + escapeAttr(ulColor) + '">' + inner + "</u>";
    }
    return "<u>" + inner + "</u>";
  }

  if (tag === "a") {
    const href = sanitizeLinkHref(el.getAttribute("data-tzs-href") || el.getAttribute("href") || "");
    if (!href) return inner;
    return '<a href="' + escapeAttr(href) + '">' + inner + "</a>";
  }

  if (tag === "mark") {
    const cls = el.getAttribute("class") || "";
    const color = el.getAttribute("data-tzs-hl-color") || "#FFD400";
    if (cls) return '<span style="background-color: ' + colorCssValueToHexWithAlpha(color, "80") + '">' + inner + "</span>";
    return "<mark>" + inner + "</mark>";
  }

  if (ALLOWED_BLOCK_TAGS.has(tag) || ALLOWED_INLINE_TAGS.has(tag)) {
    const mapped = tag === "b" ? "strong" : tag === "i" ? "em" : (tag === "del" || tag === "strike") ? "s" : tag;
    return "<" + mapped + ">" + inner + "</" + mapped + ">";
  }
  return inner;
}

function serializeNodeChildrenToInlineHtml(node) {
  if (!node || !node.childNodes) return "";
  let out = "";
  for (let i = 0; i < node.childNodes.length; i++) {
    const ch = node.childNodes[i];
    if (ch.nodeType === 3) out += escapeHtml(ch.nodeValue || "");
    else if (ch.nodeType === 1) out += serializeElementToHtml(ch);
  }
  return out;
}

function serializeEditorDomToHtml(containerEl) {
  if (!containerEl) return "";
  const kids = containerEl.childNodes || [];
  let hasBlock = false;
  for (let i = 0; i < kids.length; i++) {
    if (kids[i].nodeType === 1 && ALLOWED_BLOCK_TAGS.has(String(kids[i].tagName || "").toLowerCase())) {
      hasBlock = true;
      break;
    }
  }
  const raw = serializeNodeChildrenToInlineHtml(containerEl);
  if (!hasBlock && raw.trim()) return "<p>" + raw + "</p>";
  return raw;
}

function isWrapperStyleTag(el) {
  if (!el || el.nodeType !== 1) return false;
  const tag = String(el.tagName || "").toLowerCase();
  if (tag === "u" && (el.getAttribute("data-tzs-ul-color") || (el.style && el.style.borderBottom))) return true;
  if (tag === "span" && (el.getAttribute("data-tzs-fg-color") || el.getAttribute("data-tzs-hl-color") || (el.style && (el.style.color || el.style.backgroundColor)))) return true;
  return false;
}

function openWrapTag(el) {
  const tag = String(el.tagName || "").toLowerCase();
  if (tag === "u") {
    const ulColor = el.getAttribute("data-tzs-ul-color") ||
      (el.style && el.style.borderBottom ? extractColorFromBorderBottom(el.style.borderBottom) : "");
    return {
      open: ulColor ? '<u data-tzs-ul-color="' + escapeAttr(ulColor) + '" style="border-bottom: 2px solid ' + escapeAttr(ulColor) + '">' : "<u>",
      close: "</u>",
    };
  }
  if (tag === "span") {
    const styles = [];
    const fg = el.getAttribute("data-tzs-fg-color") || (el.style && el.style.color ? core.normalizeHex(el.style.color, "") : "");
    const bgRaw = (el.style && el.style.backgroundColor) || el.getAttribute("data-tzs-hl-color") || "";
    const bgHex = bgRaw ? colorCssValueToHexWithAlpha(bgRaw, "80") : "";
    if (fg) styles.push("color: " + fg);
    if (bgHex) styles.push("background-color: " + bgHex);
    if (styles.length) {
      return { open: '<span style="' + escapeAttr(styles.join("; ")) + '">', close: "</span>" };
    }
  }
  return null;
}

class RichNoteEditorAdapter {
  constructor(editorEl, options) {
    this.el = editorEl;
    this.isZoteroHtmlNote = true;
    this.cm = { dom: editorEl };
    this._opts = options || {};
    this._paletteSlots = Array.isArray(this._opts.paletteSlots) ? this._opts.paletteSlots : core.DEFAULT_SLOTS;
    this._savedRange = null;
    this._doc = getDoc(editorEl);
    this._destroyed = false;

    this._onSelectionChange = () => this.captureRangeIfInside();
    this._onInput = () => {
      this.captureRangeIfInside();
      if (typeof this._opts.onDirty === "function") this._opts.onDirty(this.getValue());
    };
    this._onClick = (ev) => {
      const link = ev.target && ev.target.closest ? ev.target.closest(".tzs-ne-link") : null;
      if (link && (ev.ctrlKey || ev.metaKey)) {
        const href = link.getAttribute("data-tzs-href") || "";
        if (href && typeof this._opts.onOpenLink === "function") {
          ev.preventDefault();
          ev.stopPropagation();
          this._opts.onOpenLink(href);
        }
      }
    };
    this._onKeyDown = (ev) => {
      if ((ev.ctrlKey || ev.metaKey) && String(ev.key || "").toLowerCase() === "s") {
        ev.preventDefault();
        ev.stopPropagation();
        if (typeof this._opts.onSave === "function") this._opts.onSave(this.getValue());
      }
    };
    this._onPaste = (ev) => {
      if (!ev.clipboardData) return;
      const html = ev.clipboardData.getData("text/html");
      const plain = ev.clipboardData.getData("text/plain");
      if (html) {
        ev.preventDefault();
        this.replaceSelection(html);
      } else if (plain) {
        ev.preventDefault();
        this.replaceSelection(escapeHtml(plain).replace(/\n/g, "<br>"));
      }
    };

    if (this._doc) {
      this._doc.addEventListener("selectionchange", this._onSelectionChange);
    }
    this.el.addEventListener("input", this._onInput);
    this.el.addEventListener("mouseup", this._onSelectionChange);
    this.el.addEventListener("keyup", this._onSelectionChange);
    this.el.addEventListener("click", this._onClick);
    this.el.addEventListener("keydown", this._onKeyDown);
    this.el.addEventListener("paste", this._onPaste);
  }

  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    if (this._doc) {
      this._doc.removeEventListener("selectionchange", this._onSelectionChange);
    }
    if (this.el) {
      this.el.removeEventListener("input", this._onInput);
      this.el.removeEventListener("mouseup", this._onSelectionChange);
      this.el.removeEventListener("keyup", this._onSelectionChange);
      this.el.removeEventListener("click", this._onClick);
      this.el.removeEventListener("keydown", this._onKeyDown);
      this.el.removeEventListener("paste", this._onPaste);
    }
    this._savedRange = null;
  }

  captureRangeIfInside() {
    if (!this._doc || !this.el || !this.el.isConnected) return null;
    const sel = this._doc.getSelection ? this._doc.getSelection() : null;
    if (!sel || sel.rangeCount === 0) return null;
    const r = sel.getRangeAt(0);
    if (!this.el.contains(r.commonAncestorContainer)) return null;
    this._savedRange = r.cloneRange();
    return this._savedRange;
  }

  _getActiveRange() {
    if (this._doc && this._doc.getSelection) {
      const sel = this._doc.getSelection();
      if (sel && sel.rangeCount > 0) {
        const r = sel.getRangeAt(0);
        if (this.el.contains(r.commonAncestorContainer) && (!r.collapsed || !this._savedRange || this._savedRange.collapsed)) {
          this._savedRange = r.cloneRange();
          return r;
        }
      }
    }
    return this._savedRange ? this._savedRange.cloneRange() : null;
  }

  _getSingleWrappersAroundRange(range) {
    const wrappers = [];
    if (!range) return wrappers;
    let node = range.commonAncestorContainer;
    if (node && node.nodeType === 3) node = node.parentNode;
    const selectedText = range.toString().trim();
    while (node && node !== this.el) {
      if (isWrapperStyleTag(node) && node.textContent.trim() === selectedText && selectedText.length > 0) {
        wrappers.push(node);
      }
      node = node.parentNode;
    }
    return wrappers;
  }

  focus() {
    if (this.el && typeof this.el.focus === "function") this.el.focus();
  }

  getValue() {
    return serializeEditorDomToHtml(this.el);
  }

  setValue(htmlOrText) {
    mountSanitizedNoteHtml(this.el, htmlOrText, this._paletteSlots);
    this._savedRange = null;
  }

  getSelection() {
    const r = this._getActiveRange();
    if (!r || r.collapsed) return "";
    const temp = this._doc.createElement("div");
    temp.appendChild(r.cloneContents());
    let html = serializeNodeChildrenToInlineHtml(temp);
    const wrappers = this._getSingleWrappersAroundRange(r);
    for (let i = 0; i < wrappers.length; i++) {
      const pair = openWrapTag(wrappers[i]);
      if (pair) html = pair.open + html + pair.close;
    }
    return html;
  }

  replaceSelection(markup) {
    const doc = this._doc;
    if (!doc || !this.el) return;
    let range = this._getActiveRange();
    if (!range) {
      this.focus();
      range = doc.createRange();
      range.selectNodeContents(this.el);
      range.collapse(false);
    }

    const wrappers = this._getSingleWrappersAroundRange(range);
    if (wrappers.length > 0) {
      const outermost = wrappers[wrappers.length - 1];
      range = doc.createRange();
      range.selectNode(outermost);
    }

    const frag = buildSanitizedFragment(doc, markup, this._paletteSlots);
    const firstInserted = frag.firstChild;
    const lastInserted = frag.lastChild;
    range.deleteContents();
    range.insertNode(frag);

    if (firstInserted && lastInserted && doc.getSelection) {
      const nextRange = doc.createRange();
      nextRange.setStartBefore(firstInserted);
      nextRange.setEndAfter(lastInserted);
      const sel = doc.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(nextRange);
      }
      this._savedRange = nextRange.cloneRange();
    } else {
      this._savedRange = null;
    }
    if (typeof this._opts.onDirty === "function") this._opts.onDirty(this.getValue());
  }

  _getBlockElements() {
    const out = [];
    const kids = this.el ? this.el.childNodes : [];
    for (let i = 0; i < kids.length; i++) {
      const ch = kids[i];
      if (ch.nodeType === 1 && ALLOWED_BLOCK_TAGS.has(String(ch.tagName || "").toLowerCase())) {
        out.push(ch);
      }
    }
    return out;
  }

  _getTextBeforeRangePoint(container, offset) {
    if (!this._doc || !this.el) return 0;
    const pre = this._doc.createRange();
    pre.selectNodeContents(this.el);
    try {
      pre.setEnd(container, offset);
      return pre.toString().length;
    } catch (_err) {
      return 0;
    }
  }

  getCursor(which) {
    const r = this._getActiveRange();
    if (!r) return { line: 0, ch: 0 };
    const useEnd = which === "to" || which === "head";
    const off = this._getTextBeforeRangePoint(
      useEnd ? r.endContainer : r.startContainer,
      useEnd ? r.endOffset : r.startOffset
    );
    return this.offsetToPos(off);
  }

  offsetToPos(offset) {
    const text = String(this.el ? (this.el.textContent || "") : "");
    const clamped = Math.max(0, Math.min(text.length, Number(offset) || 0));
    const blocks = this._getBlockElements();
    if (!blocks.length) return { line: 0, ch: clamped };
    let acc = 0;
    for (let i = 0; i < blocks.length; i++) {
      const len = String(blocks[i].textContent || "").length;
      if (clamped <= acc + len || i === blocks.length - 1) {
        return { line: i, ch: Math.max(0, clamped - acc) };
      }
      acc += len;
    }
    return { line: 0, ch: 0 };
  }

  posToOffset(pos) {
    const line = Math.max(0, Number(pos && pos.line) || 0);
    const ch = Math.max(0, Number(pos && pos.ch) || 0);
    const blocks = this._getBlockElements();
    if (!blocks.length) return ch;
    let acc = 0;
    for (let i = 0; i < Math.min(line, blocks.length); i++) {
      acc += String(blocks[i].textContent || "").length;
    }
    return acc + ch;
  }

  setCursor(pos) {
    const doc = this._doc;
    if (!doc || !this.el) return;
    const blocks = this._getBlockElements();
    const targetBlock = blocks[Math.max(0, Math.min(blocks.length - 1, Number(pos && pos.line) || 0))] || this.el;
    let remain = Math.max(0, Number(pos && pos.ch) || 0);
    const walker = doc.createTreeWalker(targetBlock, 4 /* NodeFilter.SHOW_TEXT */);
    let node = walker.nextNode();
    let lastText = null;
    while (node) {
      lastText = node;
      const len = (node.nodeValue || "").length;
      if (remain <= len) {
        const r = doc.createRange();
        r.setStart(node, remain);
        r.collapse(true);
        const sel = doc.getSelection ? doc.getSelection() : null;
        if (sel) { sel.removeAllRanges(); sel.addRange(r); }
        this._savedRange = r.cloneRange();
        return;
      }
      remain -= len;
      node = walker.nextNode();
    }
    const r = doc.createRange();
    if (lastText) {
      r.setStart(lastText, (lastText.nodeValue || "").length);
    } else {
      r.selectNodeContents(targetBlock);
    }
    r.collapse(true);
    const sel = doc.getSelection ? doc.getSelection() : null;
    if (sel) { sel.removeAllRanges(); sel.addRange(r); }
    this._savedRange = r.cloneRange();
  }

  getLine(lineNum) {
    const blocks = this._getBlockElements();
    const idx = Number(lineNum) || 0;
    if (!blocks.length) return idx === 0 ? String(this.el.textContent || "") : "";
    const b = blocks[idx];
    return b ? String(b.textContent || "") : "";
  }

  setLine(lineNum, text) {
    const doc = this._doc;
    const blocks = this._getBlockElements();
    const idx = Number(lineNum) || 0;
    const raw = String(text || "");
    const hm = /^(#{1,6})\s+(.*)$/.exec(raw);
    const qm = /^>\s?(.*)$/.exec(raw);
    let desiredTag = "p";
    let inner = raw;
    if (hm) {
      desiredTag = "h" + hm[1].length;
      inner = hm[2];
    } else if (qm) {
      desiredTag = "blockquote";
      inner = "<p>" + escapeHtml(qm[1]) + "</p>";
    }
    const nextEl = doc.createElement(desiredTag);
    nextEl.appendChild(buildSanitizedFragment(doc, inner, this._paletteSlots));
    if (blocks[idx]) {
      blocks[idx].replaceWith(nextEl);
    } else {
      this.el.appendChild(nextEl);
    }
    if (typeof this._opts.onDirty === "function") this._opts.onDirty(this.getValue());
  }

  replaceRange(replacement, from, to) {
    if (!to || (from && to && from.line === to.line && from.ch === to.ch)) {
      if (from) this.setCursor(from);
      this.replaceSelection(replacement);
      return;
    }
    const blocks = this._getBlockElements();
    if (!blocks.length) {
      this.replaceSelection(replacement);
      return;
    }
    const resolvePoint = (pt) => {
      const b = blocks[Math.max(0, Math.min(blocks.length - 1, Number(pt.line) || 0))];
      let remain = Math.max(0, Number(pt.ch) || 0);
      const walker = this._doc.createTreeWalker(b, 4);
      let n = walker.nextNode();
      let last = null;
      while (n) {
        last = n;
        const len = (n.nodeValue || "").length;
        if (remain <= len) return { node: n, offset: remain };
        remain -= len;
        n = walker.nextNode();
      }
      return last ? { node: last, offset: (last.nodeValue || "").length } : { node: b, offset: 0 };
    };
    const p1 = resolvePoint(from);
    const p2 = resolvePoint(to);
    const r = this._doc.createRange();
    r.setStart(p1.node, p1.offset);
    r.setEnd(p2.node, p2.offset);
    this._savedRange = r.cloneRange();
    if (this._doc.getSelection) {
      const sel = this._doc.getSelection();
      if (sel) { sel.removeAllRanges(); sel.addRange(r); }
    }
    this.replaceSelection(replacement);
  }

  scrollIntoView() {
    if (this.el && typeof this.el.scrollIntoView === "function") {
      this.el.scrollIntoView({ block: "nearest" });
    }
  }
}

module.exports = {
  mountSanitizedNoteHtml,
  serializeEditorDomToHtml,
  serializeNodeChildrenToInlineHtml,
  buildSanitizedFragment,
  RichNoteEditorAdapter,
};
