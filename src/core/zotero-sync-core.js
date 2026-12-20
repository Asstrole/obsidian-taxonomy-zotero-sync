/* Zotero Desk — Pure-JS Core Engine (Layer 0)
 * Zero DOM, zero Node built-ins, zero network globals, zero regex lookbehinds (iOS < 16.4 safe).
 * Exports module.exports (for node --test / bundling) and globalThis.TaxonomyZoteroSyncCore.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.TaxonomyZoteroSyncCore = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this, function () {
  "use strict";

  const PLUGIN_ID = "taxonomy-zotero-sync";
  const PLUGIN_NAME = "Zotero Desk";
  const PLUGIN_VERSION = "1.3.0";
  const ZOTERO_LOCAL_HOST = "localhost";
  const ZOTERO_LOCAL_DEFAULT_PORT = 23119;
  const ZOTERO_LOCAL_BASE = "http://localhost:23119/api";
  const ZOTERO_WEB_BASE = "https://api.zotero.org";

  const META_START = "<!-- TNT_META_START -->";
  const META_END = "<!-- TNT_META_END -->";
  const SYNC_START = "<!-- TNT_SYNC_START -->";
  const SYNC_END = "<!-- TNT_SYNC_END -->";
  const AI_SUMMARY_START = "<!-- TNT_AI_SUMMARY_START -->";
  const AI_SUMMARY_END = "<!-- TNT_AI_SUMMARY_END -->";

  const DEFAULT_SLOTS = [
    { num: "1", id: "yellow",  emoji: "●", hex: "#FFD400", name: "Yellow",         label: "Noteworthy, Emphasis, Important, Directives",                mark: "hl-yellow",  enabled: true },
    { num: "2", id: "orange",  emoji: "●", hex: "#F19837", name: "Orange",         label: "Questions, Ethics, Conflict, Doubt, Ambiguity, Speculation", mark: "hl-orange",  enabled: true },
    { num: "3", id: "red",     emoji: "●", hex: "#FF6666", name: "Red",            label: "Reserved, Consequential Emphasis, Imperatives",              mark: "hl-red",     enabled: true },
    { num: "4", id: "green",   emoji: "●", hex: "#5FB236", name: "Green",          label: "Results, Findings, Assertions, Outcomes, Effects",           mark: "hl-green",   enabled: true },
    { num: "5", id: "blue",    emoji: "●", hex: "#2EA8E5", name: "Blue",           label: "Framework, Theories, Concepts, Variables, Terms",            mark: "hl-blue",    enabled: true },
    { num: "6", id: "violet",  emoji: "●", hex: "#9956BE", name: "Deep Violet",    label: "Purpose, Methods, Procedures, Research Questions, Hypotheses", mark: "hl-violet", enabled: true },
    { num: "7", id: "magenta", emoji: "●", hex: "#E56EEE", name: "Bright Magenta", label: "Knowledge Gaps, Further Research",                           mark: "hl-magenta", enabled: true },
    { num: "8", id: "gray",    emoji: "●", hex: "#7E8386", name: "Slate Gray",     label: "Literature Abstracts, Archival Context, Notes",              mark: "hl-gray",    enabled: true },
    { num: "9", id: "white",   emoji: "●", hex: "#FFFFFF", name: "Pure White",     label: "Crisp White Standout Emphasis",                              mark: "hl-white",   enabled: true },
  ];

  const DEFAULT_SOFT_SLOT = {
    num: "soft",
    id: "soft",
    emoji: "●",
    hex: "#B0B4BC",
    name: "Default Soft Gray",
    label: "Explicit Soft Gray",
    mark: "hl-default",
    enabled: true,
  };

  // Zotero built-in annotation colors mapped smoothly when exact palette differs.
  const ZOTERO_COLOR_ALIASES = {
    "#FFD400": "yellow",
    "#FF6666": "red",
    "#5FB236": "green",
    "#2EA8E5": "blue",
    "#A28AE5": "violet",
    "#E56EEE": "magenta",
    "#F19837": "orange",
    "#AAAAAA": "gray",
    "#7E8386": "gray",
    "#FFFFFF": "white",
  };

  const DIALECTICAL_RELATIONS = [
    { id: "Supports", label: "Supports", badge: "Support", accent: "#34d399" },
    { id: "Contradicts", label: "Contradicts", badge: "Tension", accent: "#cc2936" },
    { id: "Extends", label: "Extends", badge: "Extension", accent: "#38bdf8" },
    { id: "Methodological Critique", label: "Methodological Critique", badge: "Methods", accent: "#a78bfa" },
  ];

  const EINK_DEVICE_PRESETS = [
    { id: "auto", label: "Auto-detect PDF /Annots" },
    { id: "ipad", label: "iPad (Apple Pencil / PDF Expert / GoodNotes)" },
    { id: "boox", label: "Onyx Boox (NeoReader)" },
    { id: "remarkable", label: "reMarkable (Exported Annotated PDF)" },
    { id: "scribe", label: "Kindle Scribe (Share Annotated PDF)" },
  ];

  // ── String & Safety Helpers ──────────────────────────────────────────────

  function clampByte(n) {
    const v = Math.round(Number(n) || 0);
    return v < 0 ? 0 : v > 255 ? 255 : v;
  }

  function toHex2(n) {
    const h = clampByte(n).toString(16).toUpperCase();
    return h.length === 1 ? "0" + h : h;
  }

  function escapeRegExp(s) {
    return String(s || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function sanitizeFilename(name, maxLen) {
    const lim = Number(maxLen) > 20 ? Number(maxLen) : 110;
    const cleaned = String(name || "Untitled")
      .replace(/[\\/:*?"<>|#^\[\]]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/\.+$/, "");
    if (!cleaned) return "Untitled";
    return cleaned.length > lim ? cleaned.slice(0, lim).trim() : cleaned;
  }

  function normalizeDotEmoji(rawEmoji) {
    const s = String(rawEmoji || "").trim();
    if (!s || s === "\uD83C\uDF38") return "●";
    return s;
  }

  // ── Color Normalization, Lab Distance & 9-Slot Snapping ──────────────────

  function normalizeHex(rawColor, fallback) {
    const fb = typeof fallback === "string" && /^#[0-9A-Fa-f]{6}$/.test(fallback.trim())
      ? fallback.trim().toUpperCase()
      : "#FFD400";
    if (rawColor == null) return fb;

    if (Array.isArray(rawColor) && rawColor.length >= 3) {
      const r0 = Number(rawColor[0]);
      const g0 = Number(rawColor[1]);
      const b0 = Number(rawColor[2]);
      if (Number.isFinite(r0) && Number.isFinite(g0) && Number.isFinite(b0)) {
        const isUnit = r0 >= 0 && r0 <= 1 && g0 >= 0 && g0 <= 1 && b0 >= 0 && b0 <= 1;
        const mult = isUnit ? 255 : 1;
        return "#" + toHex2(r0 * mult) + toHex2(g0 * mult) + toHex2(b0 * mult);
      }
    }

    const s = String(rawColor).trim();
    if (!s) return fb;

    const hex6 = /^#?([0-9A-Fa-f]{6})$/.exec(s);
    if (hex6) return "#" + hex6[1].toUpperCase();

    const hex3 = /^#?([0-9A-Fa-f]{3})$/.exec(s);
    if (hex3) {
      const h = hex3[1].toUpperCase();
      return "#" + h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    }

    const rgbM = /^rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)/i.exec(s);
    if (rgbM) {
      return "#" + toHex2(rgbM[1]) + toHex2(rgbM[2]) + toHex2(rgbM[3]);
    }

    return fb;
  }

  function hexToRgb(hex) {
    const norm = normalizeHex(hex, "#888888");
    return [
      parseInt(norm.slice(1, 3), 16),
      parseInt(norm.slice(3, 5), 16),
      parseInt(norm.slice(5, 7), 16),
    ];
  }

  function rgbChannelToLinear(c) {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }

  function rgbToLab(rgb) {
    const r = rgbChannelToLinear(rgb[0]);
    const g = rgbChannelToLinear(rgb[1]);
    const b = rgbChannelToLinear(rgb[2]);
    let x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
    let y = (r * 0.2126 + g * 0.7152 + b * 0.0722) / 1.00000;
    let z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
    const f = (t) => (t > 0.008856 ? Math.pow(t, 1 / 3) : 7.787 * t + 16 / 116);
    x = f(x);
    y = f(y);
    z = f(z);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  }

  function colorDistanceLab(hexA, hexB) {
    const a = rgbToLab(hexToRgb(hexA));
    const b = rgbToLab(hexToRgb(hexB));
    const dl = a[0] - b[0];
    const da = a[1] - b[1];
    const db = a[2] - b[2];
    return Math.sqrt(dl * dl + da * da + db * db);
  }

  function isNearWhiteHex(hex) {
    const rgb = hexToRgb(hex);
    return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255 > 0.88;
  }

  function formatSlotDotHtml(hex, opts) {
    const norm = normalizeHex(hex, "#7E8386");
    const cls = isNearWhiteHex(norm) ? "tzs-dot is-white-dot" : "tzs-dot";
    const includeClass = !opts || opts.includeClass !== false;
    if (includeClass) {
      return '<span class="' + cls + '" style="color: ' + norm + ';">●</span>';
    }
    return '<span style="color: ' + norm + ';">●</span>';
  }

  function cloneDefaultSlots() {
    return DEFAULT_SLOTS.map((s) => Object.assign({}, s));
  }

  function normalizePaletteSlots(externalPayload) {
    const raw = externalPayload && Array.isArray(externalPayload.slots)
      ? externalPayload.slots
      : Array.isArray(externalPayload)
        ? externalPayload
        : externalPayload && typeof externalPayload === "object" && externalPayload.slots && typeof externalPayload.slots === "object"
          ? Object.values(externalPayload.slots)
          : null;

    if (!raw || !raw.length) return cloneDefaultSlots();

    const out = [];
    for (let i = 0; i < DEFAULT_SLOTS.length; i++) {
      const def = DEFAULT_SLOTS[i];
      const match = raw.find((item) => item && (String(item.id || "").toLowerCase() === def.id || String(item.num || "") === def.num)) || raw[i];
      if (!match || typeof match !== "object") {
        out.push(Object.assign({}, def));
        continue;
      }
      out.push({
        num: String(match.num || def.num),
        id: String(match.id || def.id).toLowerCase(),
        emoji: normalizeDotEmoji(match.emoji),
        hex: normalizeHex(match.hex, def.hex),
        name: String(match.name || def.name).trim() || def.name,
        label: String(match.label || def.label).trim() || def.label,
        mark: String(match.mark || def.mark),
        enabled: match.enabled !== false,
      });
    }
    return out;
  }

  function snapColorToSlot(rawColor, slots) {
    const list = Array.isArray(slots) && slots.length ? slots : DEFAULT_SLOTS;
    const enabled = list.filter((s) => s && s.enabled !== false);
    const pool = enabled.length ? enabled : list;
    const sourceHex = normalizeHex(rawColor, "#FFD400");

    // 1. Exact hex match against active palette
    for (let i = 0; i < pool.length; i++) {
      if (normalizeHex(pool[i].hex) === sourceHex) {
        return {
          slot: pool[i],
          hex: normalizeHex(pool[i].hex),
          sourceHex,
          distance: 0,
          exact: true,
        };
      }
    }

    // 2. Zotero default color alias (e.g. #A28AE5 → Slot 6 Deep Violet)
    const aliasId = ZOTERO_COLOR_ALIASES[sourceHex];
    if (aliasId) {
      const aliased = pool.find((s) => s.id === aliasId);
      if (aliased) {
        return {
          slot: aliased,
          hex: normalizeHex(aliased.hex),
          sourceHex,
          distance: Number(colorDistanceLab(sourceHex, aliased.hex).toFixed(2)),
          exact: true,
        };
      }
    }

    // 3. Nearest perceptual CIE76 Lab color in enabled 9-slot palette
    let best = pool[0];
    let bestDist = Infinity;
    for (let i = 0; i < pool.length; i++) {
      const d = colorDistanceLab(sourceHex, pool[i].hex);
      if (d < bestDist) {
        bestDist = d;
        best = pool[i];
      }
    }
    return {
      slot: best,
      hex: normalizeHex(best.hex),
      sourceHex,
      distance: Number(bestDist.toFixed(2)),
      exact: false,
    };
  }

  // ── Zotero Local HTTP API & Web API v3 Transport Helpers ─────────────────

  function sanitizeLocalHost(host) {
    const cleaned = String(host || "").trim().toLowerCase();
    // Strictly enforce "localhost" for Zotero 7/8/10 Local HTTP API compatibility.
    if (!cleaned || cleaned !== ZOTERO_LOCAL_HOST) {
      return ZOTERO_LOCAL_HOST;
    }
    return ZOTERO_LOCAL_HOST;
  }

  function sanitizeLocalPort(port) {
    const n = Number(port);
    if (!Number.isInteger(n) || n < 1 || n > 65535) return ZOTERO_LOCAL_DEFAULT_PORT;
    return n;
  }

  function getLocalHeaders(extra) {
    return Object.assign(
      {
        "Zotero-Allowed-Request": "1",
        "Zotero-API-Version": "3",
      },
      extra || {}
    );
  }

  function getWebHeaders(apiKey, extra) {
    const h = { "Zotero-API-Version": "3" };
    const key = String(apiKey || "").trim();
    if (key) h["Zotero-API-Key"] = key;
    return Object.assign(h, extra || {});
  }

  function getLibraryScope(lib) {
    if (!lib || typeof lib === "string") {
      const raw = String(lib || "users/0").replace(/^\/+|\/+$/g, "");
      if (raw === "groups") {
        return { type: "root", id: "0", apiPath: "", uriScope: "library", name: "Groups Root" };
      }
      const gm = /^groups\/(\d+)$/i.exec(raw);
      if (gm) {
        return { type: "group", id: gm[1], apiPath: "groups/" + gm[1], uriScope: "groups/" + gm[1], name: "Group " + gm[1] };
      }
      const um = /^users\/(\d+)$/i.exec(raw);
      if (um) {
        return { type: "user", id: um[1], apiPath: "users/" + um[1], uriScope: "library", name: "My Library" };
      }
      if (/^\d+$/.test(raw) && raw !== "0") {
        return { type: "group", id: raw, apiPath: "groups/" + raw, uriScope: "groups/" + raw, name: "Group " + raw };
      }
      return { type: "user", id: "0", apiPath: "users/0", uriScope: "library", name: "My Library" };
    }
    const isGroup = lib.type === "group" || lib.type === "groups" || lib.isGroup === true || (lib.groupID != null && String(lib.groupID).trim() !== "");
    if (isGroup) {
      const gid = String(lib.groupID != null ? lib.groupID : lib.id || "").trim();
      return {
        type: "group",
        id: gid,
        apiPath: "groups/" + gid,
        uriScope: "groups/" + gid,
        name: String(lib.name || ("Group " + gid)),
      };
    }
    const uid = String(lib.userID != null ? lib.userID : lib.id != null ? lib.id : "0").trim() || "0";
    return {
      type: "user",
      id: uid,
      apiPath: "users/" + uid,
      uriScope: "library",
      name: String(lib.name || "My Library"),
    };
  }

  function encodeQueryParams(params) {
    if (!params || typeof params !== "object") return "";
    const parts = [];
    const keys = Object.keys(params);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const v = params[k];
      if (v === undefined || v === null || v === "") continue;
      parts.push(encodeURIComponent(k) + "=" + encodeURIComponent(String(v)));
    }
    return parts.join("&");
  }

  function buildLocalApiUrl(library, resourcePath, params, opts) {
    const port = sanitizeLocalPort(opts && opts.port);
    const base = "http://" + sanitizeLocalHost(opts && opts.host) + ":" + port + "/api";
    const cleanRes = String(resourcePath || "").replace(/^\/+/, "");
    const q = encodeQueryParams(params);
    if (!library || library === "root" || library === "api") {
      return base + (cleanRes ? "/" + cleanRes : "") + (q ? "?" + q : "");
    }
    const scope = getLibraryScope(library);
    const full = scope.apiPath
      ? base + "/" + scope.apiPath + (cleanRes ? "/" + cleanRes : "")
      : base + (cleanRes ? "/" + cleanRes : "");
    return full + (q ? "?" + q : "");
  }

  function buildWebApiUrl(library, resourcePath, params) {
    const cleanRes = String(resourcePath || "").replace(/^\/+/, "");
    const q = encodeQueryParams(params);
    if (!library || library === "root") {
      return ZOTERO_WEB_BASE + (cleanRes ? "/" + cleanRes : "") + (q ? "?" + q : "");
    }
    const scope = getLibraryScope(library);
    return ZOTERO_WEB_BASE + "/" + scope.apiPath + (cleanRes ? "/" + cleanRes : "") + (q ? "?" + q : "");
  }

  function getHeaderCaseInsensitive(headers, name) {
    if (!headers || typeof headers !== "object") return null;
    const target = String(name).toLowerCase();
    const keys = Object.keys(headers);
    for (let i = 0; i < keys.length; i++) {
      if (keys[i].toLowerCase() === target) return headers[keys[i]];
    }
    return null;
  }

  function parseLinkHeaderNext(linkHeader) {
    if (!linkHeader || typeof linkHeader !== "string") return null;
    const parts = linkHeader.split(",");
    for (let i = 0; i < parts.length; i++) {
      const seg = parts[i].trim();
      if (/;\s*rel\s*=\s*"?next"?/i.test(seg)) {
        const m = /<([^>]+)>/.exec(seg);
        if (m) return m[1];
      }
    }
    return null;
  }

  function parseApiResponseMeta(headers) {
    const verRaw = getHeaderCaseInsensitive(headers, "last-modified-version");
    const totalRaw = getHeaderCaseInsensitive(headers, "total-results");
    const backoffRaw = getHeaderCaseInsensitive(headers, "backoff");
    const retryRaw = getHeaderCaseInsensitive(headers, "retry-after");
    const linkRaw = getHeaderCaseInsensitive(headers, "link");
    const verNum = verRaw != null && /^\d+$/.test(String(verRaw).trim()) ? Number(verRaw) : null;
    const totalNum = totalRaw != null && /^\d+$/.test(String(totalRaw).trim()) ? Number(totalRaw) : null;
    return {
      lastModifiedVersion: verNum,
      totalResults: totalNum,
      nextLink: parseLinkHeaderNext(linkRaw),
      backoffSeconds: backoffRaw != null && Number.isFinite(Number(backoffRaw)) ? Number(backoffRaw) : null,
      retryAfterSeconds: retryRaw != null && Number.isFinite(Number(retryRaw)) ? Number(retryRaw) : null,
    };
  }

  function computeNextDeltaCursor(prevVersion, responseVersion, items) {
    let best = Number.isFinite(Number(prevVersion)) && Number(prevVersion) >= 0 ? Number(prevVersion) : 0;
    if (Number.isFinite(Number(responseVersion)) && Number(responseVersion) > best) {
      best = Number(responseVersion);
    }
    if (Array.isArray(items)) {
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const v = Number((it && it.version) != null ? it.version : (it && it.data && it.data.version));
        if (Number.isFinite(v) && v > best) best = v;
      }
    }
    return best;
  }

  async function loadAllPaginated(requestFn, buildPageUrlFn, opts) {
    const options = opts || {};
    const limit = Math.max(1, Math.min(100, Number(options.limit) || 100));
    const maxPages = Math.max(1, Number(options.maxPages) || 250);
    const items = [];
    let start = Math.max(0, Number(options.start) || 0);
    let pages = 0;
    let totalResults = null;
    let maxVersion = 0;

    while (pages < maxPages) {
      const url = buildPageUrlFn(start, limit);
      const res = await requestFn(url, { start, limit, page: pages });
      if (!res || res.status === 304) {
        const meta304 = parseApiResponseMeta(res && res.headers);
        if (meta304.lastModifiedVersion != null && meta304.lastModifiedVersion > maxVersion) {
          maxVersion = meta304.lastModifiedVersion;
        }
        return { ok: true, notModified: true, items, totalResults: totalResults != null ? totalResults : 0, lastModifiedVersion: maxVersion, pages };
      }
      if (res.status < 200 || res.status >= 300) {
        return { ok: false, status: res.status, items, totalResults, lastModifiedVersion: maxVersion, pages, error: res.error || ("HTTP " + res.status) };
      }
      const meta = parseApiResponseMeta(res.headers);
      if (meta.totalResults != null) totalResults = meta.totalResults;
      if (meta.lastModifiedVersion != null && meta.lastModifiedVersion > maxVersion) {
        maxVersion = meta.lastModifiedVersion;
      }
      const batch = Array.isArray(res.json) ? res.json : [];
      for (let i = 0; i < batch.length; i++) {
        items.push(batch[i]);
        const v = Number((batch[i] && batch[i].version) != null ? batch[i].version : (batch[i] && batch[i].data && batch[i].data.version));
        if (Number.isFinite(v) && v > maxVersion) maxVersion = v;
      }
      pages++;
      if (typeof options.onProgress === "function") {
        options.onProgress({ fetched: items.length, total: totalResults, page: pages });
      }
      if (batch.length === 0) break;
      if (totalResults != null && start + batch.length >= totalResults) break;
      if (batch.length < limit && !meta.nextLink) break;
      start += batch.length;
    }

    return {
      ok: true,
      notModified: false,
      items,
      totalResults: totalResults != null ? totalResults : items.length,
      lastModifiedVersion: maxVersion,
      pages,
    };
  }

  function buildZoteroUri(kind, library, itemKey, opts) {
    const scope = getLibraryScope(library);
    const key = String(itemKey || "").trim().toUpperCase();
    if (!key) return "";
    const action = kind === "select" ? "select" : "open-pdf";
    let uri = "zotero://" + action + "/" + scope.uriScope + "/items/" + encodeURIComponent(key);
    if (action === "open-pdf" && opts) {
      const q = [];
      if (opts.page != null && String(opts.page).trim() !== "") {
        q.push("page=" + encodeURIComponent(String(opts.page).trim()));
      }
      if (opts.annotation) {
        q.push("annotation=" + encodeURIComponent(String(opts.annotation).trim().toUpperCase()));
      }
      if (q.length) uri += "?" + q.join("&");
    }
    return uri;
  }

  function parseZoteroUri(uri) {
    const raw = String(uri || "").trim();
    if (!/^zotero:\/\//i.test(raw)) return null;
    const m = /^zotero:\/\/(open-pdf|select)\/(library|groups\/(\d+))\/items\/([A-Za-z0-9]+)(?:\?([^#]*))?/i.exec(raw);
    if (!m) return null;
    const queryStr = m[5] || "";
    let page = null;
    let annotation = null;
    if (queryStr) {
      const pairs = queryStr.split("&");
      for (let i = 0; i < pairs.length; i++) {
        const idx = pairs[i].indexOf("=");
        if (idx === -1) continue;
        const k = decodeURIComponent(pairs[i].slice(0, idx)).toLowerCase();
        const v = decodeURIComponent(pairs[i].slice(idx + 1));
        if (k === "page") page = v;
        if (k === "annotation") annotation = v.toUpperCase();
      }
    }
    const isGroup = Boolean(m[3]);
    return {
      action: m[1].toLowerCase(),
      libraryScope: isGroup ? "groups/" + m[3] : "users/0",
      uriScope: m[2].toLowerCase(),
      libraryType: isGroup ? "group" : "user",
      groupId: isGroup ? m[3] : null,
      itemKey: m[4].toUpperCase(),
      page,
      annotation,
      raw,
    };
  }

  function parseObsidianProtocolParams(params) {
    const p = params && typeof params === "object" ? params : {};
    const action = String(p.action || "open").trim().toLowerCase();
    return {
      action,
      library: p.library || p.groupId || p.group || "users/0",
      itemKey: p.itemKey || p.item || p.key || "",
      annotationKey: p.annotation || p.annotationKey || "",
      page: p.page || "",
      query: p.q || p.query || "",
      tab: p.tab || "",
    };
  }

  // ── Bibliographic Metadata & Citation Key Resolution ─────────────────────

  function unwrapItemData(item) {
    if (!item || typeof item !== "object") return {};
    return item.data && typeof item.data === "object" ? item.data : item;
  }

  function extractYear(dateStr) {
    const m = /(1[5-9]\d{2}|20\d{2}|21\d{2})/.exec(String(dateStr || ""));
    return m ? m[1] : "";
  }

  function extractDoi(item) {
    const d = unwrapItemData(item);
    const direct = String(d.DOI || d.doi || "").trim();
    if (direct) return direct.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
    const extra = String(d.extra || "");
    const m = /^DOI:\s*(.+)$/im.exec(extra);
    return m ? m[1].trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "") : "";
  }

  function getFirstCreatorSurname(item) {
    const d = unwrapItemData(item);
    const creators = Array.isArray(d.creators) ? d.creators : [];
    for (let i = 0; i < creators.length; i++) {
      const c = creators[i];
      if (!c) continue;
      if (c.lastName) return String(c.lastName).trim();
      if (c.name) return String(c.name).trim();
    }
    return "";
  }

  function formatCreatorsList(creators) {
    if (!Array.isArray(creators)) return [];
    const out = [];
    for (let i = 0; i < creators.length; i++) {
      const c = creators[i];
      if (!c) continue;
      if (c.lastName) {
        out.push(c.firstName ? String(c.lastName).trim() + ", " + String(c.firstName).trim() : String(c.lastName).trim());
      } else if (c.name) {
        out.push(String(c.name).trim());
      }
    }
    return out;
  }

  function formatCreatorsShort(creators) {
    const list = Array.isArray(creators) ? creators : [];
    const names = [];
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (!c) continue;
      if (c.lastName) names.push(String(c.lastName).trim());
      else if (c.name) names.push(String(c.name).trim());
    }
    if (!names.length) return "Unknown";
    if (names.length === 1) return names[0];
    if (names.length === 2) return names[0] + " & " + names[1];
    return names[0] + " et al.";
  }

  function resolveCitationKey(item) {
    const d = unwrapItemData(item);
    const native = String(d.citationKey || (item && item.citationKey) || "").trim();
    if (native) return native;

    const extra = String(d.extra || "");
    const extraMatch = /^Citation Key:\s*([^\r\n]+)/im.exec(extra);
    if (extraMatch && extraMatch[1].trim()) return extraMatch[1].trim();

    const surname = getFirstCreatorSurname(d).toLowerCase().replace(/[^a-z0-9]/g, "");
    const year = extractYear(d.date);
    if (surname && year) return surname + year;
    if (surname) return surname;
    const key = String(d.key || (item && item.key) || "item").toLowerCase();
    return "zot_" + key;
  }

  function formatAuthorYear(item) {
    const d = unwrapItemData(item);
    const authors = formatCreatorsShort(d.creators);
    const year = extractYear(d.date) || "n.d.";
    return authors + " (" + year + ")";
  }

  function formatDisplayLabel(item) {
    const d = unwrapItemData(item);
    const ay = formatAuthorYear(d);
    const heading = String(d.title || d.shortTitle || d.filename || "Untitled Source").replace(/\s+/g, " ").trim();
    const shortHeading = heading.length > 96 ? heading.slice(0, 93).trim() + "..." : heading;
    return ay + " — " + shortHeading;
  }

  function buildCollectionPaths(collections) {
    const byKey = new Map();
    const list = Array.isArray(collections) ? collections : [];
    for (let i = 0; i < list.length; i++) {
      const d = unwrapItemData(list[i]);
      if (d.key) byKey.set(String(d.key).toUpperCase(), d);
    }
    const result = new Map();
    byKey.forEach((col, key) => {
      const segs = [];
      const seen = new Set();
      let cur = col;
      while (cur && cur.key && !seen.has(String(cur.key).toUpperCase())) {
        const ck = String(cur.key).toUpperCase();
        seen.add(ck);
        segs.unshift(sanitizeFilename(cur.name || ck, 48));
        const pKey = cur.parentCollection ? String(cur.parentCollection).toUpperCase() : "";
        cur = pKey ? byKey.get(pKey) : null;
      }
      result.set(key, segs.join("/"));
    });
    return result;
  }

  // ── In-Memory <50ms Search Index & Filtering ─────────────────────────────

  function detectAnnotationOrigin(annData, parentTags) {
    const comment = String(annData.annotationComment || annData.comment || "").toLowerCase();
    const tags = Array.isArray(annData.tags) ? annData.tags.map((t) => String((t && t.tag) || t || "").toLowerCase()) : [];
    const pTags = Array.isArray(parentTags) ? parentTags.map((t) => String((t && t.tag) || t || "").toLowerCase()) : [];
    if (
      comment.includes("#ai-first-pass") ||
      comment.includes("[ai-first-pass]") ||
      tags.includes("ai-first-pass") ||
      tags.includes("#ai-first-pass") ||
      pTags.includes("ai-first-pass")
    ) {
      return "ai-first-pass";
    }
    if (
      comment.includes("#e-ink") ||
      tags.includes("e-ink") ||
      tags.includes("tablet-import") ||
      annData.origin === "e-ink"
    ) {
      return "e-ink";
    }
    return "manual";
  }

  function buildSearchIndex(snapshot, slots) {
    const palette = normalizePaletteSlots(slots);
    const itemsByKey = new Map();
    const attsByKey = new Map();
    const colNameByKey = new Map();
    const records = [];
    const libs = snapshot && Array.isArray(snapshot.libraries) ? snapshot.libraries : [];

    for (let li = 0; li < libs.length; li++) {
      const lib = libs[li];
      const scope = getLibraryScope(lib);
      const libItems = Array.isArray(lib.items) ? lib.items : [];
      const libCols = Array.isArray(lib.collections) ? lib.collections : [];
      for (let ci = 0; ci < libCols.length; ci++) {
        const cd = unwrapItemData(libCols[ci]);
        if (cd.key) colNameByKey.set(scope.apiPath + ":" + cd.key.toUpperCase(), String(cd.name || cd.key));
      }
      for (let ii = 0; ii < libItems.length; ii++) {
        const d = unwrapItemData(libItems[ii]);
        if (!d.key) continue;
        const up = String(d.key).toUpperCase();
        if (d.itemType === "attachment") {
          attsByKey.set(scope.apiPath + ":" + up, d);
        } else if (d.itemType !== "annotation" && d.itemType !== "note") {
          itemsByKey.set(scope.apiPath + ":" + up, d);
        }
      }
    }

    for (let li = 0; li < libs.length; li++) {
      const lib = libs[li];
      const scope = getLibraryScope(lib);
      const libItems = Array.isArray(lib.items) ? lib.items : [];
      for (let ii = 0; ii < libItems.length; ii++) {
        const d = unwrapItemData(libItems[ii]);
        if (d.itemType !== "annotation" || !d.key) continue;
        const annKey = String(d.key).toUpperCase();
        const attKey = d.parentItem ? String(d.parentItem).toUpperCase() : "";
        const att = attKey ? attsByKey.get(scope.apiPath + ":" + attKey) : null;
        const parentKey = att && att.parentItem ? String(att.parentItem).toUpperCase() : "";
        const parent = parentKey ? itemsByKey.get(scope.apiPath + ":" + parentKey) : null;

        const citekey = parent ? resolveCitationKey(parent) : (att ? resolveCitationKey(att) : "");
        const displayLabel = parent ? formatDisplayLabel(parent) : (att ? formatDisplayLabel(att) : "Unlinked Attachment Annotation");
        const authorYear = parent ? formatAuthorYear(parent) : (att ? formatAuthorYear(att) : "Unknown (n.d.)");
        const snap = snapColorToSlot(d.annotationColor || d.color || "#FFD400", palette);
        const colKeys = parent && Array.isArray(parent.collections) ? parent.collections.map((c) => String(c).toUpperCase()) : [];
        const colNames = colKeys.map((k) => colNameByKey.get(scope.apiPath + ":" + k) || k);
        const tagList = []
          .concat(Array.isArray(d.tags) ? d.tags.map((t) => String((t && t.tag) || t)) : [])
          .concat(parent && Array.isArray(parent.tags) ? parent.tags.map((t) => String((t && t.tag) || t)) : []);
        const text = cleanAnnotationText(d.annotationText || d.text || "");
        const comment = cleanAnnotationText(d.annotationComment || d.comment || "");
        const pageLabel = String(d.annotationPageLabel || d.pageLabel || "").trim();
        const annType = String(d.annotationType || d.type || "highlight").toLowerCase();
        const attType = att && att.contentType
          ? (att.contentType.includes("pdf") ? "pdf" : att.contentType.includes("epub") ? "epub" : "other")
          : "pdf";
        const origin = detectAnnotationOrigin(d, parent && parent.tags);
        const zoteroUri = attKey ? buildZoteroUri("open-pdf", scope, attKey, { page: pageLabel || "1", annotation: annKey }) : "";
        const selectUri = parentKey ? buildZoteroUri("select", scope, parentKey) : "";

        records.push({
          id: scope.apiPath + ":" + annKey,
          annotationKey: annKey,
          attachmentKey: attKey,
          parentKey,
          libraryScope: scope.apiPath,
          libraryName: scope.name,
          libraryType: scope.type,
          groupId: scope.type === "group" ? scope.id : null,
          citekey,
          authorYear,
          displayLabel,
          sourceTitle: parent ? String(parent.title || "") : (att ? String(att.filename || att.title || "") : ""),
          text,
          comment,
          pageLabel,
          position: d.annotationPosition || null,
          color: snap.hex,
          sourceColor: snap.sourceHex,
          slotId: snap.slot.id,
          slotNum: snap.slot.num,
          slotName: snap.slot.name,
          slotLabel: snap.slot.label,
          annotationType: annType,
          attachmentType: attType,
          origin,
          collectionKeys: colKeys,
          collectionNames: colNames,
          tags: Array.from(new Set(tagList.filter(Boolean))),
          zoteroUri,
          selectUri,
          _searchBlob: [displayLabel, citekey, text, comment, pageLabel, snap.slot.name, snap.slot.label, colNames.join(" "), tagList.join(" "), scope.name].join(" ").toLowerCase(),
        });
      }
    }
    return records;
  }

  function searchIndexRecords(records, query, filters) {
    const list = Array.isArray(records) ? records : [];
    const f = filters || {};
    const tokens = String(query || "").toLowerCase().trim().split(/\s+/).filter(Boolean);
    const out = [];

    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      if (f.slotId && f.slotId !== "all" && r.slotId !== f.slotId) continue;
      if (f.libraryScope && f.libraryScope !== "all" && r.libraryScope !== f.libraryScope) continue;
      if (f.collectionKey && f.collectionKey !== "all" && r.collectionKeys.indexOf(String(f.collectionKey).toUpperCase()) === -1) continue;
      if (f.origin && f.origin !== "all" && r.origin !== f.origin) continue;
      if (f.annotationType && f.annotationType !== "all" && r.annotationType !== f.annotationType) continue;
      if (f.attachmentType && f.attachmentType !== "all" && r.attachmentType !== f.attachmentType) continue;

      let score = 0;
      if (tokens.length) {
        let matched = true;
        for (let ti = 0; ti < tokens.length; ti++) {
          const tok = tokens[ti];
          if (r._searchBlob.indexOf(tok) === -1) {
            matched = false;
            break;
          }
          if (r.displayLabel.toLowerCase().indexOf(tok) !== -1) score += 6;
          if (r.citekey.toLowerCase().indexOf(tok) !== -1) score += 5;
          if (r.text.toLowerCase().indexOf(tok) !== -1) score += 3;
          if (r.comment.toLowerCase().indexOf(tok) !== -1) score += 2;
        }
        if (!matched) continue;
      }
      out.push({ record: r, score });
    }

    if (tokens.length) {
      out.sort((a, b) => b.score - a.score || (a.record.pageLabel || "").localeCompare(b.record.pageLabel || "", undefined, { numeric: true }));
    }
    const max = Number(f.limit) > 0 ? Number(f.limit) : 150;
    return out.slice(0, max).map((x) => x.record);
  }

  // ── Surgical Anti-Overwrite Literature Note Generator & Merger ───────────

  function parseFrontmatterSplit(markdown) {
    const raw = String(markdown || "");
    const m = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(raw);
    if (!m) return { hasFm: false, fmText: "", body: raw };
    return { hasFm: true, fmText: m[1], body: raw.slice(m[0].length) };
  }

  function yamlQuote(value) {
    const s = String(value == null ? "" : value).replace(/\r?\n/g, " ").trim();
    if (!s) return '""';
    return '"' + s.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
  }

  function parseYamlScalarMap(fmText) {
    const lines = String(fmText || "").split(/\r?\n/);
    const entries = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      const km = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
      if (!km) {
        entries.push({ key: null, rawLines: [line] });
        i++;
        continue;
      }
      const key = km[1];
      const rawLines = [line];
      i++;
      while (i < lines.length && (/^\s+-\s/.test(lines[i]) || /^\s{2,}/.test(lines[i]))) {
        rawLines.push(lines[i]);
        i++;
      }
      entries.push({ key, rawLines });
    }
    return entries;
  }

  function formatYamlEntry(key, val) {
    if (Array.isArray(val)) {
      if (!val.length) return [key + ": []"];
      return [key + ":"].concat(val.map((v) => "  - " + yamlQuote(v)));
    }
    if (typeof val === "number" || typeof val === "boolean") {
      return [key + ": " + String(val)];
    }
    return [key + ": " + yamlQuote(val)];
  }

  function buildLiteratureFrontmatter(item, opts) {
    const d = unwrapItemData(item);
    const o = opts || {};
    const scope = getLibraryScope(o.library || "users/0");
    const citekey = resolveCitationKey(d);
    const itemKey = String(d.key || "").toUpperCase();
    const authors = formatCreatorsList(d.creators);
    const year = extractYear(d.date);
    const doi = extractDoi(d);
    const fm = {
      itemHeading: undefined, // never written
      citationKey: citekey,
      "zotero-key": itemKey,
      "zotero-library": scope.apiPath,
      "zotero-uri": buildZoteroUri("select", scope, itemKey),
      itemType: String(d.itemType || "journalArticle"),
      year: year || "",
      authors,
      publication: String(d.publicationTitle || d.bookTitle || d.proceedingsTitle || d.websiteTitle || ""),
      doi: doi || "",
      collections: Array.isArray(o.collectionNames) ? o.collectionNames : [],
      tzs_synced_at: o.syncedAtIso || new Date().toISOString(),
      tzs_version: PLUGIN_VERSION,
    };
    const out = { heading: String(d.title || "Untitled Source") };
    // Preserve standard "title" key without ever writing an element property.
    const result = {};
    result["title"] = out.heading;
    const keys = Object.keys(fm);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (k === "itemHeading") continue;
      result[k] = fm[k];
    }
    if (scope.type === "group") result["zotero-group-id"] = scope.id;
    return result;
  }

  function mergeFrontmatterNonDestructive(existingFmText, managedMap) {
    const entries = parseYamlScalarMap(existingFmText);
    const written = new Set();
    const outLines = [];

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (entry.key && Object.prototype.hasOwnProperty.call(managedMap, entry.key)) {
        const formatted = formatYamlEntry(entry.key, managedMap[entry.key]);
        for (let j = 0; j < formatted.length; j++) outLines.push(formatted[j]);
        written.add(entry.key);
      } else {
        for (let j = 0; j < entry.rawLines.length; j++) outLines.push(entry.rawLines[j]);
      }
    }

    const managedKeys = Object.keys(managedMap);
    for (let i = 0; i < managedKeys.length; i++) {
      const k = managedKeys[i];
      if (written.has(k)) continue;
      const formatted = formatYamlEntry(k, managedMap[k]);
      for (let j = 0; j < formatted.length; j++) outLines.push(formatted[j]);
    }
    return "---\n" + outLines.join("\n") + "\n---";
  }

  function extractExistingBlockIds(markdown) {
    const map = new Map();
    const lines = String(markdown || "").split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const blockM = /\s+\^([A-Za-z0-9_-]{3,})\s*$/.exec(line);
      if (!blockM) continue;
      const blockId = blockM[1];

      const annParam = /[?&]annotation=([A-Za-z0-9]{6,12})/i.exec(line);
      if (annParam) {
        map.set(annParam[1].toUpperCase(), blockId);
        continue;
      }
      const markerParam = /tzs:ann=([A-Za-z0-9]{6,12})/i.exec(line);
      if (markerParam) {
        map.set(markerParam[1].toUpperCase(), blockId);
        continue;
      }
      const dataAnno = /data-annotation="([^"]+)"/i.exec(line);
      if (dataAnno) {
        try {
          const decoded = JSON.parse(decodeURIComponent(dataAnno[1]));
          const key = decoded && (decoded.annotationKey || decoded.id || decoded.key);
          if (key) map.set(String(key).toUpperCase(), blockId);
        } catch (_err) {
          // Ignore malformed legacy annotation JSON.
        }
      }
    }
    return map;
  }

  function replaceMarkerSection(body, startMarker, endMarker, innerContent, insertAt) {
    const text = String(body || "");
    const startIdx = text.indexOf(startMarker);
    const endIdx = text.indexOf(endMarker);
    const block = startMarker + "\n" + innerContent + "\n" + endMarker;

    if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
      return text.slice(0, startIdx) + block + text.slice(endIdx + endMarker.length);
    }
    if (insertAt === "top") {
      return block + (text.trim() ? "\n\n" + text.replace(/^\r?\n+/, "") : "\n");
    }
    return (text.trim() ? text.replace(/\s+$/, "") + "\n\n" : "") + block + "\n";
  }

  function renderMetaBlock(item, opts) {
    const d = unwrapItemData(item);
    const o = opts || {};
    const scope = getLibraryScope(o.library || "users/0");
    const citekey = resolveCitationKey(d);
    const itemKey = String(d.key || "").toUpperCase();
    const authorYear = formatAuthorYear(d);
    const authors = formatCreatorsList(d.creators).join("; ") || "Unknown";
    const doi = extractDoi(d);
    const pub = String(d.publicationTitle || d.bookTitle || d.proceedingsTitle || "").trim();
    const selectUri = buildZoteroUri("select", scope, itemKey);
    const lines = [
      "> [!info] " + authorYear + " — " + String(d.title || "Untitled Source"),
      "> - **Citekey:** `" + citekey + "` · **Library:** `" + scope.name + "` (`" + scope.apiPath + "`)",
      "> - **Authors:** " + authors,
    ];
    if (pub) lines.push("> - **Publication:** " + pub);
    if (doi) lines.push("> - **DOI:** `" + doi + "`");
    const links = ["[Open in Zotero](" + selectUri + ")"];
    if (o.primaryPdfKey) {
      links.push("[Open PDF](" + buildZoteroUri("open-pdf", scope, o.primaryPdfKey, { page: 1 }) + ")");
    }
    lines.push("> - **Links:** " + links.join(" · "));
    return lines.join("\n");
  }

  function renderSyncBlock(annotations, ctx, slots, existingBlockIds, opts) {
    const palette = normalizePaletteSlots(slots);
    const blockMap = existingBlockIds instanceof Map ? existingBlockIds : new Map();
    const scope = getLibraryScope((ctx && ctx.library) || "users/0");
    const list = Array.isArray(annotations) ? annotations : [];
    const o = opts || {};
    const showSemanticLabels = o.showSemanticLabels !== false;

    if (!list.length) {
      return "*(No Zotero annotations synced yet.)*";
    }

    const lines = [];
    for (let i = 0; i < list.length; i++) {
      const d = unwrapItemData(list[i]);
      const annKey = String(d.key || d.annotationKey || ("ANN" + i)).toUpperCase();
      const attKey = String(d.parentItem || (ctx && ctx.attachmentKey) || "").toUpperCase();
      const pageLabel = String(d.annotationPageLabel || d.pageLabel || "").trim();
      const snap = snapColorToSlot(d.annotationColor || d.color || "#FFD400", palette);
      const dot = formatSlotDotHtml(snap.hex);
      const annType = String(d.annotationType || d.type || "highlight").toLowerCase();
      const bodyText = String(d.annotationText || d.text || "").trim();
      const comment = String(d.annotationComment || d.comment || "").trim();
      const blockId = blockMap.get(annKey) || ("ann-" + annKey.toLowerCase().replace(/[^a-z0-9]/g, ""));
      const linkUri = attKey ? buildZoteroUri("open-pdf", scope, attKey, { page: pageLabel || "1", annotation: annKey }) : "";
      const pageAnchor = linkUri
        ? "[p. " + (pageLabel || "?") + "](" + linkUri + ")"
        : ("p. " + (pageLabel || "?"));
      const slotTag = showSemanticLabels ? " **" + snap.slot.name + "**" : "";

      if (annType === "image" || annType === "ink") {
        const imgPath = d.resolvedImagePath || "";
        const desc = imgPath ? "![[" + imgPath + "]] " : "";
        const cap = comment ? comment : (annType === "ink" ? "[Ink Annotation]" : "[Area Crop]");
        lines.push("- " + dot + slotTag + " " + desc + cap + " — " + pageAnchor + " ^" + blockId);
      } else if (annType === "note") {
        lines.push("- " + dot + slotTag + " 📝 " + (comment || bodyText || "[Sticky Note]") + " — " + pageAnchor + " ^" + blockId);
      } else {
        const q = bodyText ? "“" + bodyText.replace(/\r?\n/g, " ") + "”" : "[Highlight]";
        const tail = comment ? " — *" + comment.replace(/\r?\n/g, " ") + "*" : "";
        lines.push("- " + dot + slotTag + " " + q + " (" + pageAnchor + ")" + tail + " ^" + blockId);
      }
    }
    return lines.join("\n");
  }

  function mergeLiteratureNote(existingContent, item, annotations, ctx, slots, opts) {
    const o = opts || {};
    const d = unwrapItemData(item);
    const managedFm = buildLiteratureFrontmatter(d, {
      library: ctx && ctx.library,
      collectionNames: o.collectionNames,
      syncedAtIso: o.syncedAtIso,
    });
    const metaBlock = renderMetaBlock(d, {
      library: ctx && ctx.library,
      primaryPdfKey: ctx && ctx.attachmentKey,
    });

    if (!existingContent || !String(existingContent).trim()) {
      const syncBlock = renderSyncBlock(annotations, ctx, slots, new Map(), o);
      const fm = mergeFrontmatterNonDestructive("", managedFm);
      return [
        fm,
        "",
        META_START,
        metaBlock,
        META_END,
        "",
        "## Synthesis & Notes",
        "",
        "",
        "## Zotero Annotations",
        "",
        SYNC_START,
        syncBlock,
        SYNC_END,
        "",
      ].join("\n");
    }

    const split = parseFrontmatterSplit(existingContent);
    const mergedFm = mergeFrontmatterNonDestructive(split.fmText, managedFm);
    const existingBlockIds = extractExistingBlockIds(split.body);
    const syncBlock = renderSyncBlock(annotations, ctx, slots, existingBlockIds, o);

    let nextBody = replaceMarkerSection(split.body, META_START, META_END, metaBlock, "top");
    nextBody = replaceMarkerSection(nextBody, SYNC_START, SYNC_END, syncBlock, "bottom");

    return mergedFm + "\n" + nextBody.replace(/^\r?\n/, "");
  }

  // ── Passive One-Time ZotFlow / ZotLit Migration Helpers ──────────────────

  function detectLegacyNoteMarkers(markdown) {
    const text = String(markdown || "");
    const hasTntSync = text.indexOf(SYNC_START) !== -1 && text.indexOf(SYNC_END) !== -1;
    const zfNoteBegCount = (text.match(/<!--\s*ZF_NOTE_BEG_[A-Z0-9]{6,12}\s*-->/gi) || []).length;
    const zfCalloutCount = (text.match(/\[!zotflow-[a-z0-9-]+\]/gi) || []).length;
    const dataAnnoCount = (text.match(/data-annotation="/gi) || []).length;
    return {
      isLegacy: zfNoteBegCount > 0 || zfCalloutCount > 0 || dataAnnoCount > 0,
      alreadyMigrated: hasTntSync,
      zfNoteBegCount,
      zfCalloutCount,
      dataAnnoCount,
    };
  }

  function migrateLegacyNoteNonDestructive(markdown) {
    const raw = String(markdown || "");
    const info = detectLegacyNoteMarkers(raw);
    if (!info.isLegacy || info.alreadyMigrated) {
      return { modified: false, alreadyMigrated: info.alreadyMigrated, markdown: raw, wrappedBlocks: 0, info };
    }

    const split = parseFrontmatterSplit(raw);
    const lines = split.body.split(/\r?\n/);
    const legacyLineMask = new Array(lines.length).fill(false);

    // 1. Mark <!-- ZF_NOTE_BEG_... --> ... <!-- ZF_NOTE_END_... --> spans
    let insideZfNote = false;
    for (let i = 0; i < lines.length; i++) {
      if (/<!--\s*ZF_NOTE_BEG_[A-Z0-9]{6,12}\s*-->/i.test(lines[i])) insideZfNote = true;
      if (insideZfNote) legacyLineMask[i] = true;
      if (/<!--\s*ZF_NOTE_END_[A-Z0-9]{6,12}\s*-->/i.test(lines[i])) insideZfNote = false;
    }

    // 2. Mark [!zotflow-*] callout blocks
    let insideCallout = false;
    for (let i = 0; i < lines.length; i++) {
      if (/^\s*>\s*\[!zotflow-[a-z0-9-]+\]/i.test(lines[i])) {
        insideCallout = true;
        legacyLineMask[i] = true;
      } else if (insideCallout) {
        if (/^\s*>/.test(lines[i])) legacyLineMask[i] = true;
        else insideCallout = false;
      }
    }

    // 3. Mark standalone data-annotation lines (preserving surrounding user prose)
    for (let i = 0; i < lines.length; i++) {
      if (/data-annotation="/i.test(lines[i])) legacyLineMask[i] = true;
    }

    let firstIdx = -1;
    let lastIdx = -1;
    let wrappedBlocks = 0;
    for (let i = 0; i < legacyLineMask.length; i++) {
      if (legacyLineMask[i]) {
        if (firstIdx === -1) firstIdx = i;
        lastIdx = i;
        if (i === 0 || !legacyLineMask[i - 1]) wrappedBlocks++;
      }
    }

    if (firstIdx === -1) {
      return { modified: false, alreadyMigrated: false, markdown: raw, wrappedBlocks: 0, info };
    }

    const updated = lines.slice();
    updated.splice(lastIdx + 1, 0, SYNC_END);
    updated.splice(firstIdx, 0, SYNC_START);
    const rebuilt = (split.hasFm ? "---\n" + split.fmText + "\n---\n" : "") + updated.join("\n");
    return { modified: true, alreadyMigrated: false, markdown: rebuilt, wrappedBlocks, info };
  }

  function importLegacyPluginSettings(zotflowSettings, zotlitSettings, bridgeSettings) {
    const zf = zotflowSettings && typeof zotflowSettings === "object" ? zotflowSettings : {};
    const zl = zotlitSettings && typeof zotlitSettings === "object" ? zotlitSettings : {};
    const br = bridgeSettings && typeof bridgeSettings === "object" ? bridgeSettings : {};

    const libraries = [];
    const cfg = zf.librariesConfig && typeof zf.librariesConfig === "object" ? zf.librariesConfig : {};
    const cfgKeys = Object.keys(cfg);
    for (let i = 0; i < cfgKeys.length; i++) {
      const id = cfgKeys[i];
      const entry = cfg[id] || {};
      const isGroup = entry.libraryType === "group" || entry.type === "group" || entry.isGroup === true;
      libraries.push({
        type: isGroup ? "group" : "user",
        id: isGroup ? String(id) : "0",
        name: String(entry.name || (isGroup ? "Group " + id : "My Library")),
        enabled: entry.sync !== false,
      });
    }
    if (!libraries.length) {
      libraries.push({ type: "user", id: "0", name: "My Library", enabled: true });
    }

    return {
      zoteroStoragePath: String(zf.zoteroStoragePath || br.zoteroStoragePath || "").trim(),
      literatureFolder: String(zf.sourceNoteFolder || zl.literatureNoteFolder || "_Literature_Notes").replace(/^\/+|\/+$/g, "") || "_Literature_Notes",
      annotationImageFolder: String(zf.annotationImageFolder || br.annotationImageFolder || "_Attachments").replace(/^\/+|\/+$/g, "") || "_Attachments",
      libraries,
      detectedSources: {
        zotflow: Object.keys(zf).length > 0,
        zotlit: Object.keys(zl).length > 0,
        bridge: Object.keys(br).length > 0,
      },
    };
  }

  // ── Dual-PDF Dialectical Pair Formatter (Layer 4 Provenance-Compatible) ──

  function formatDialecticalPairCallout(payload) {
    const p = payload || {};
    const rel = String(p.relation || "Supports").trim();
    const a = p.passageA || {};
    const b = p.passageB || {};
    const labelA = String(a.authorYear || a.label || "Source A").trim();
    const labelB = String(b.authorYear || b.label || "Source B").trim();
    const quoteA = String(a.quote || "").replace(/\s+/g, " ").trim();
    const quoteB = String(b.quote || "").replace(/\s+/g, " ").trim();
    const slotA = a.slot || DEFAULT_SLOTS[0];
    const slotB = b.slot || DEFAULT_SLOTS[1];
    const dotA = formatSlotDotHtml(a.hex || slotA.hex);
    const dotB = formatSlotDotHtml(b.hex || slotB.hex);
    const pageA = a.pageLabel != null && String(a.pageLabel).trim() ? String(a.pageLabel).trim() : "";
    const pageB = b.pageLabel != null && String(b.pageLabel).trim() ? String(b.pageLabel).trim() : "";
    const citeA = a.citation || (pageA ? "(" + (a.author || labelA) + (a.year ? ", " + a.year : "") + ", p. " + pageA + ")" : "(" + labelA + ")");
    const citeB = b.citation || (pageB ? "(" + (b.author || labelB) + (b.year ? ", " + b.year : "") + ", p. " + pageB + ")" : "(" + labelB + ")");

    const linkA = a.zoteroUri ? " · [Open PDF](" + a.zoteroUri + ")" : "";
    const linkB = b.zoteroUri ? " · [Open PDF](" + b.zoteroUri + ")" : "";
    const lines = [
      "> [!quote] " + rel + " — " + labelA + " ↔ " + labelB,
    ];
    if (p.synthesisNote && String(p.synthesisNote).trim()) {
      lines.push("> *" + String(p.synthesisNote).replace(/\r?\n/g, " ").trim() + "*");
    }
    lines.push("> - " + dotA + " **" + labelA + "** (" + (slotA.name || "Slot") + (pageA ? ", p. " + pageA : "") + "): \"" + quoteA + "\" — " + citeA + linkA);
    lines.push("> - " + dotB + " **" + labelB + "** (" + (slotB.name || "Slot") + (pageB ? ", p. " + pageB : "") + "): \"" + quoteB + "\" — " + citeB + linkB);
    return lines.join("\n") + "\n";
  }

  // ── Tablet / E-Ink PDF /Annots Normalizer ────────────────────────────────

  function extractTextUnderRect(textItems, rect, quadPoints) {
    if (!Array.isArray(textItems) || !textItems.length) return "";
    const boxes = [];
    if (Array.isArray(quadPoints) && quadPoints.length >= 8) {
      for (let i = 0; i + 7 < quadPoints.length; i += 8) {
        const xs = [quadPoints[i], quadPoints[i + 2], quadPoints[i + 4], quadPoints[i + 6]];
        const ys = [quadPoints[i + 1], quadPoints[i + 3], quadPoints[i + 5], quadPoints[i + 7]];
        boxes.push([
          Math.min.apply(null, xs) - 2,
          Math.min.apply(null, ys) - 2,
          Math.max.apply(null, xs) + 2,
          Math.max.apply(null, ys) + 2,
        ]);
      }
    } else if (Array.isArray(rect) && rect.length >= 4) {
      boxes.push([
        Math.min(rect[0], rect[2]) - 2,
        Math.min(rect[1], rect[3]) - 2,
        Math.max(rect[0], rect[2]) + 2,
        Math.max(rect[1], rect[3]) + 2,
      ]);
    }
    if (!boxes.length) return "";

    const matched = [];
    for (let i = 0; i < textItems.length; i++) {
      const it = textItems[i];
      if (!it || !it.str || !Array.isArray(it.transform) || it.transform.length < 6) continue;
      const x = it.transform[4];
      const y = it.transform[5];
      const w = Number(it.width) || 0;
      const h = Number(it.height) || Math.abs(it.transform[3]) || 10;
      const cx = x + w * 0.5;
      const cy = y + h * 0.4;
      for (let b = 0; b < boxes.length; b++) {
        const bx = boxes[b];
        if (cx >= bx[0] && cx <= bx[2] && cy >= bx[1] && cy <= bx[3]) {
          matched.push({ x, y, str: String(it.str) });
          break;
        }
      }
    }
    matched.sort((a, b) => (Math.abs(b.y - a.y) > 4 ? b.y - a.y : a.x - b.x));
    return matched.map((m) => m.str).join(" ").replace(/\s+/g, " ").trim();
  }

  function normalizePdfAnnotToRecord(pdfAnnot, pageNumber, pageLabel, slots, textItems) {
    if (!pdfAnnot || typeof pdfAnnot !== "object") return null;
    const subtype = String(pdfAnnot.subtype || "").toLowerCase();
    const supported = { highlight: "highlight", underline: "underline", squiggly: "underline", strikeout: "highlight", ink: "ink", text: "note", freetext: "note" };
    const mappedType = supported[subtype];
    if (!mappedType) return null;

    const rawColor = pdfAnnot.color || [1, 0.83, 0];
    const sourceHex = normalizeHex(rawColor, "#FFD400");
    const snap = snapColorToSlot(sourceHex, slots);
    const extracted = (subtype === "highlight" || subtype === "underline" || subtype === "squiggly" || subtype === "strikeout")
      ? extractTextUnderRect(textItems, pdfAnnot.rect, pdfAnnot.quadPoints)
      : "";
    const comment = String(pdfAnnot.contents || (pdfAnnot.contentsObj && pdfAnnot.contentsObj.str) || "").trim();
    const cleanId = String(pdfAnnot.id || ("EINK" + pageNumber + "X" + sourceHex.slice(1))).replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 12);

    return {
      key: cleanId || ("EINK" + pageNumber),
      annotationType: mappedType,
      subtype,
      annotationText: extracted,
      annotationComment: comment,
      annotationPageLabel: String(pageLabel || pageNumber),
      pageIndex: Number(pageNumber) || 1,
      rect: Array.isArray(pdfAnnot.rect) ? pdfAnnot.rect.slice(0, 4) : null,
      sourceHex,
      snappedHex: snap.hex,
      slotId: snap.slot.id,
      slotName: snap.slot.name,
      distanceLab: snap.distance,
      origin: "e-ink",
    };
  }

  function groupUniqueRawColors(annots, slots) {
    const map = new Map();
    const list = Array.isArray(annots) ? annots : [];
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a) continue;
      const src = normalizeHex(a.sourceHex, "#FFD400");
      if (!map.has(src)) {
        const snap = snapColorToSlot(src, slots);
        map.set(src, {
          sourceHex: src,
          count: 0,
          slotId: snap.slot.id,
          slotName: snap.slot.name,
          snappedHex: snap.hex,
          distanceLab: snap.distance,
        });
      }
      map.get(src).count++;
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }

  function applyColorOverrides(annots, overrideMap, slots) {
    const palette = normalizePaletteSlots(slots);
    const byId = new Map(palette.map((s) => [s.id, s]));
    const ov = overrideMap && typeof overrideMap === "object" ? overrideMap : {};
    return (Array.isArray(annots) ? annots : []).map((a) => {
      const targetId = ov[a.sourceHex];
      if (targetId && byId.has(targetId)) {
        const slot = byId.get(targetId);
        return Object.assign({}, a, {
          slotId: slot.id,
          slotName: slot.name,
          snappedHex: normalizeHex(slot.hex),
          annotationColor: normalizeHex(slot.hex),
        });
      }
      return Object.assign({}, a, { annotationColor: normalizeHex(a.snappedHex) });
    });
  }

  function buildZoteroAnnotationWritePayload(ann, parentAttKey) {
    const sortIndex = String(Math.max(0, (Number(ann.pageIndex) || 1) - 1)).padStart(5, "0") + "|000000|00000";
    return {
      itemType: "annotation",
      parentItem: String(parentAttKey || "").toUpperCase(),
      annotationType: ann.annotationType === "ink" ? "ink" : ann.annotationType === "note" ? "note" : ann.annotationType === "underline" ? "underline" : "highlight",
      annotationText: String(ann.annotationText || ""),
      annotationComment: String(ann.annotationComment || ""),
      annotationColor: normalizeHex(ann.annotationColor || ann.snappedHex, "#FFD400"),
      annotationPageLabel: String(ann.annotationPageLabel || ann.pageIndex || "1"),
      annotationSortIndex: sortIndex,
      annotationPosition: JSON.stringify({
        pageIndex: Math.max(0, (Number(ann.pageIndex) || 1) - 1),
        rects: ann.rect ? [ann.rect] : [],
      }),
      tags: [{ tag: "e-ink" }],
    };
  }

  // ── Organizational Write-Back Payload Helpers ────────────────────────────

  function buildZoteroItemUri(library, itemKey) {
    const scope = getLibraryScope(library);
    const key = String(itemKey || "").trim().toUpperCase();
    if (!key) return "";
    if (scope.type === "group") {
      return "http://zotero.org/groups/" + scope.id + "/items/" + key;
    }
    return "http://zotero.org/users/local/0/items/" + key;
  }

  function buildTagPatchPayload(existingTags, tagsToAdd, tagsToRemove) {
    const removeSet = new Set((Array.isArray(tagsToRemove) ? tagsToRemove : []).map((t) => String(t).trim().toLowerCase()));
    const kept = [];
    const seen = new Set();
    const cur = Array.isArray(existingTags) ? existingTags : [];
    for (let i = 0; i < cur.length; i++) {
      const tagStr = String((cur[i] && cur[i].tag) || cur[i] || "").trim();
      if (!tagStr) continue;
      const low = tagStr.toLowerCase();
      if (removeSet.has(low) || seen.has(low)) continue;
      seen.add(low);
      kept.push(typeof cur[i] === "object" && cur[i] ? Object.assign({}, cur[i], { tag: tagStr }) : { tag: tagStr });
    }
    const adds = Array.isArray(tagsToAdd) ? tagsToAdd : [];
    for (let i = 0; i < adds.length; i++) {
      const tagStr = String(adds[i] || "").trim();
      if (!tagStr) continue;
      const low = tagStr.toLowerCase();
      if (seen.has(low)) continue;
      seen.add(low);
      kept.push({ tag: tagStr });
    }
    return { tags: kept };
  }

  function buildCollectionPatchPayload(existingCollections, addKey, removeKey) {
    const set = new Set((Array.isArray(existingCollections) ? existingCollections : []).map((c) => String(c).toUpperCase()).filter(Boolean));
    if (addKey) set.add(String(addKey).toUpperCase());
    if (removeKey) set.delete(String(removeKey).toUpperCase());
    return { collections: Array.from(set) };
  }

  function buildDcRelationPatchPayload(existingRelations, targetUri) {
    const rel = existingRelations && typeof existingRelations === "object" ? Object.assign({}, existingRelations) : {};
    const curRaw = rel["dc:relation"];
    const curList = Array.isArray(curRaw) ? curRaw.slice() : curRaw ? [String(curRaw)] : [];
    const target = String(targetUri || "").trim();
    if (target && curList.indexOf(target) === -1) curList.push(target);
    rel["dc:relation"] = curList.length === 1 ? curList[0] : curList;
    return { relations: rel };
  }

  function isVisualBookAttachment(att) {
    if (!att || typeof att !== "object") return false;
    const data = att.data && typeof att.data === "object" ? att.data : att;
    const fields = [
      att.filename,
      att.title,
      att.path,
      data.filename,
      data.title,
      data.path,
    ];
    for (let i = 0; i < fields.length; i++) {
      const val = String(fields[i] || "");
      if (val && /visual\s*book|taxonomy\s*visual|visual\s*board/i.test(val)) {
        return true;
      }
    }
    const rawTags = Array.isArray(att.tags) ? att.tags : Array.isArray(data.tags) ? data.tags : [];
    for (let i = 0; i < rawTags.length; i++) {
      const tagStr = typeof rawTags[i] === "string"
        ? rawTags[i]
        : rawTags[i] && typeof rawTags[i].tag === "string"
          ? rawTags[i].tag
          : "";
      const norm = tagStr.trim().toLowerCase().replace(/^#+/, "");
      if (norm === "visual-book") return true;
    }
    return false;
  }

  function isPdfAttachmentData(att) {
    if (!att || typeof att !== "object") return false;
    const data = att.data && typeof att.data === "object" ? att.data : att;
    const ct = String(att.contentType || data.contentType || "");
    if (/application\/pdf/i.test(ct)) return true;
    const fn = String(att.filename || data.filename || att.path || data.path || att.title || data.title || "");
    return /\.pdf$/i.test(fn.trim());
  }

  function pickPrimaryPdfAttachment(attachments) {
    if (!Array.isArray(attachments) || !attachments.length) return null;
    const pdfs = attachments.filter((a) => isPdfAttachmentData(a));
    if (!pdfs.length) return null;
    const nonVisual = pdfs.find((a) => !isVisualBookAttachment(a));
    return nonVisual || pdfs[0];
  }

  function formatDualPdfLabel(parent, att, siblingPdfCount) {
    const base = parent
      ? formatDisplayLabel(parent)
      : ((att && (att.filename || att.title || att.key)) || "Untitled PDF");
    if (parent && Number(siblingPdfCount) > 1) {
      const attTag = String((att && (att.title || att.filename)) || "")
        .replace(/\.pdf$/i, "")
        .trim();
      const parentTitle = String(parent.title || "").trim().toLowerCase();
      if (attTag && attTag.toLowerCase() !== parentTitle) {
        const shortTag = attTag.length > 36 ? attTag.slice(0, 35).trim() + "…" : attTag;
        return "[Zotero] [" + shortTag + "] " + base;
      }
      const keyUp = String((att && att.key) || "").trim().toUpperCase();
      if (keyUp) {
        return "[Zotero] [" + keyUp + "] " + base;
      }
    }
    return "[Zotero] " + base;
  }

  const ITEM_TYPE_META = {
    journalArticle: { icon: "📄", label: "Article" },
    book: { icon: "📘", label: "Book" },
    bookSection: { icon: "📑", label: "Chapter" },
    conferencePaper: { icon: "🎤", label: "Paper" },
    thesis: { icon: "🎓", label: "Thesis" },
    webpage: { icon: "🌐", label: "Web" },
    magazineArticle: { icon: "📰", label: "Press" },
    newspaperArticle: { icon: "📰", label: "Press" },
    preprint: { icon: "🧪", label: "Preprint" },
    report: { icon: "📝", label: "Report" },
    manuscript: { icon: "📝", label: "Report" },
  };

  function getItemTypeMeta(itemType) {
    const key = String(itemType || "").trim();
    return ITEM_TYPE_META[key] || { icon: "📎", label: "Item" };
  }

  function buildCollectionTree(collections, rows, libraryScope) {
    const colList = Array.isArray(collections) ? collections : [];
    const rowList = Array.isArray(rows) ? rows : [];
    const byKey = new Map();
    const scope = String(libraryScope || "users/0");

    for (let i = 0; i < colList.length; i++) {
      const raw = (colList[i] && colList[i].data) || colList[i] || {};
      const key = String(raw.key || "").trim().toUpperCase();
      if (!key) continue;
      const parentKey = raw.parentCollection ? String(raw.parentCollection).trim().toUpperCase() : null;
      byKey.set(key, {
        key,
        name: String(raw.name || key),
        fullPath: "",
        libraryScope: scope,
        parentKey: parentKey && parentKey !== key ? parentKey : null,
        directCount: 0,
        totalCount: 0,
        children: [],
        _directIds: new Set(),
      });
    }

    // Populate direct item membership within this library scope.
    for (let i = 0; i < rowList.length; i++) {
      const r = rowList[i];
      if (!r || (r.libraryScope && r.libraryScope !== scope)) continue;
      const cKeys = Array.isArray(r.collectionKeys) ? r.collectionKeys : [];
      const rowId = r.id || (scope + ":" + String(r.key || i));
      for (let j = 0; j < cKeys.length; j++) {
        const node = byKey.get(String(cKeys[j] || "").trim().toUpperCase());
        if (node) node._directIds.add(rowId);
      }
    }

    // Link children to parents (cycle-safe check before linking).
    const wouldCycle = (nodeKey, candParentKey) => {
      let cur = candParentKey;
      const seen = new Set([nodeKey]);
      while (cur) {
        if (seen.has(cur)) return true;
        seen.add(cur);
        const p = byKey.get(cur);
        cur = p ? p.parentKey : null;
      }
      return false;
    };

    const roots = [];
    for (const node of byKey.values()) {
      if (node.parentKey && byKey.has(node.parentKey) && !wouldCycle(node.key, node.parentKey)) {
        byKey.get(node.parentKey).children.push(node);
      } else {
        node.parentKey = null;
        roots.push(node);
      }
    }

    const finalize = (node, parentPath, visited) => {
      if (visited.has(node.key)) return new Set();
      visited.add(node.key);
      node.fullPath = parentPath ? parentPath + "/" + node.name : node.name;
      node.children.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
      const union = new Set(node._directIds);
      for (let i = 0; i < node.children.length; i++) {
        const childSet = finalize(node.children[i], node.fullPath, visited);
        for (const id of childSet) union.add(id);
      }
      node.directCount = node._directIds.size;
      node.totalCount = union.size;
      delete node._directIds;
      return union;
    };

    roots.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
    const visited = new Set();
    for (let i = 0; i < roots.length; i++) {
      finalize(roots[i], "", visited);
    }
    return roots;
  }

  function collectDescendantCollectionKeys(nodes, targetKey) {
    const out = new Set();
    const target = String(targetKey || "").trim().toUpperCase();
    if (!target) return out;
    const collectSub = (node, seen) => {
      if (!node || !node.key || seen.has(node.key)) return;
      seen.add(node.key);
      out.add(node.key);
      const kids = Array.isArray(node.children) ? node.children : [];
      for (let i = 0; i < kids.length; i++) collectSub(kids[i], seen);
    };
    const find = (list, seen) => {
      const arr = Array.isArray(list) ? list : [];
      for (let i = 0; i < arr.length; i++) {
        const n = arr[i];
        if (!n || seen.has(n.key)) continue;
        seen.add(n.key);
        if (String(n.key).toUpperCase() === target) {
          collectSub(n, new Set());
          return true;
        }
        if (find(n.children, seen)) return true;
      }
      return false;
    };
    if (!find(nodes, new Set())) out.add(target);
    return out;
  }

  function filterLibraryRows(rows, filters) {
    const list = Array.isArray(rows) ? rows : [];
    const f = filters && typeof filters === "object" ? filters : {};
    const libScope = f.libraryScope || "all";
    const colKey = f.collectionKey ? String(f.collectionKey).trim().toUpperCase() : null;
    const colSet = f.collectionKeySet instanceof Set ? f.collectionKeySet : null;
    const vScope = f.virtualScope || null;
    const tagLower = f.tag ? String(f.tag).trim().toLowerCase() : null;
    const q = f.query ? String(f.query).trim().toLowerCase() : "";

    return list.filter((r) => {
      if (!r) return false;
      if (libScope !== "all" && r.libraryScope !== libScope) return false;
      if (colKey || colSet) {
        const rCols = Array.isArray(r.collectionKeys) ? r.collectionKeys.map((c) => String(c || "").trim().toUpperCase()) : [];
        let hit = false;
        for (let i = 0; i < rCols.length; i++) {
          if ((colSet && colSet.has(rCols[i])) || (colKey && rCols[i] === colKey)) {
            hit = true;
            break;
          }
        }
        if (!hit) return false;
      }
      if (vScope === "unfiled") {
        if (Array.isArray(r.collectionKeys) && r.collectionKeys.length > 0) return false;
      } else if (vScope === "with-pdf") {
        if (!r.hasPdf) return false;
      } else if (vScope === "synced") {
        if (r.status !== "synced") return false;
      } else if (vScope === "pending") {
        if (r.status !== "pending") return false;
      } else if (vScope === "unimported") {
        if (r.status !== "missing") return false;
      }
      if (tagLower) {
        const rTags = Array.isArray(r.tags) ? r.tags : [];
        if (!rTags.some((t) => String(t || "").trim().toLowerCase() === tagLower)) return false;
      }
      if (q) {
        const tagText = Array.isArray(r.tags) ? r.tags.join(" ") : "";
        const hay = [
          r.title || "",
          r.displayLabel || "",
          r.creators || "",
          r.year || "",
          r.citekey || "",
          r.doi || "",
          r.publicationTitle || "",
          r.collectionLabel || "",
          tagText,
          r.libraryName || "",
        ].join(" ").toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  const STATUS_SORT_RANK = { pending: 3, missing: 2, synced: 1 };

  function sortLibraryRows(rows, sortBy, sortDir) {
    const out = Array.isArray(rows) ? rows.slice() : [];
    const col = sortBy || "dateModified";
    const dir = sortDir === "asc" ? 1 : -1;

    out.sort((a, b) => {
      let cmp = 0;
      if (col === "year") {
        const ya = parseInt(String((a && a.year) || ""), 10) || 0;
        const yb = parseInt(String((b && b.year) || ""), 10) || 0;
        cmp = ya - yb;
      } else if (col === "annotationCount") {
        cmp = (Number(a && a.annotationCount) || 0) - (Number(b && b.annotationCount) || 0);
      } else if (col === "attachmentCount") {
        cmp = (Number(a && a.attachmentCount) || 0) - (Number(b && b.attachmentCount) || 0);
      } else if (col === "noteCount") {
        cmp = (Number(a && a.noteCount) || 0) - (Number(b && b.noteCount) || 0);
      } else if (col === "status") {
        cmp = (STATUS_SORT_RANK[a && a.status] || 0) - (STATUS_SORT_RANK[b && b.status] || 0);
      } else if (col === "dateModified") {
        const ta = a && a.dateModified ? Date.parse(String(a.dateModified)) || 0 : 0;
        const tb = b && b.dateModified ? Date.parse(String(b.dateModified)) || 0 : 0;
        cmp = ta - tb;
      } else if (col === "dateAdded") {
        const ta = a && a.dateAdded ? Date.parse(String(a.dateAdded)) || 0 : 0;
        const tb = b && b.dateAdded ? Date.parse(String(b.dateAdded)) || 0 : 0;
        cmp = ta - tb;
      } else if (col === "creators") {
        cmp = String((a && a.creators) || "").localeCompare(String((b && b.creators) || ""), undefined, { sensitivity: "base" });
      } else if (col === "publisher") {
        cmp = String((a && a.publisher) || "").localeCompare(String((b && b.publisher) || ""), undefined, { sensitivity: "base" });
      } else if (col === "publicationTitle") {
        cmp = String((a && a.publicationTitle) || "").localeCompare(String((b && b.publicationTitle) || ""), undefined, { sensitivity: "base" });
      } else if (col === "extra") {
        cmp = String((a && a.extra) || "").localeCompare(String((b && b.extra) || ""), undefined, { sensitivity: "base" });
      } else if (col === "doi") {
        cmp = String((a && a.doi) || "").localeCompare(String((b && b.doi) || ""), undefined, { sensitivity: "base" });
      } else if (col === "itemType") {
        cmp = String((a && a.itemType) || "").localeCompare(String((b && b.itemType) || ""), undefined, { sensitivity: "base" });
      } else if (col === "citekey") {
        cmp = String((a && a.citekey) || "").localeCompare(String((b && b.citekey) || ""), undefined, { sensitivity: "base" });
      } else {
        cmp = String((a && (a.title || a.displayLabel)) || "").localeCompare(String((b && (b.title || b.displayLabel)) || ""), undefined, { sensitivity: "base" });
      }
      if (cmp !== 0) return cmp * dir;
      return String((a && (a.title || a.displayLabel)) || "").localeCompare(String((b && (b.title || b.displayLabel)) || ""), undefined, { sensitivity: "base" });
    });
    return out;
  }

  function decodeBasicEntities(str) {
    return String(str || "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&#(\d+);/g, (_m, n) => {
        const code = Number(n);
        return Number.isFinite(code) && code >= 32 && code <= 1114111 ? String.fromCodePoint(code) : "";
      });
  }

  function stripNoteHtmlToText(htmlNote) {
    const raw = String(htmlNote || "");
    if (!raw) return "";
    const withBreaks = raw
      .replace(/<\s*br\s*\/?>/gi, "\n")
      .replace(/<\s*\/\s*(p|div|li|tr|h[1-6]|blockquote)\s*>/gi, "\n")
      .replace(/<\s*li\b[^>]*>/gi, "• ");
    const noTags = withBreaks.replace(/<[^>]+>/g, "");
    const decoded = decodeBasicEntities(noTags);
    return decoded
      .replace(/\r\n?/g, "\n")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function cleanAnnotationText(raw) {
    const s = String(raw || "");
    if (!s) return "";
    if (s.indexOf("<") === -1 && s.indexOf("&") === -1) {
      return s.replace(/[ \t]{2,}/g, " ").trim();
    }
    const stripped = s
      .replace(/<\s*br\s*\/?>/gi, " ")
      .replace(/<\s*\/\s*(p|div|li|h[1-6]|blockquote)\s*>/gi, " ")
      .replace(/<\/?(?:b|i|u|em|strong|span|mark|sub|sup|code|small|a|p|div|li|ul|ol|h[1-6]|blockquote|font|s|strike|del|ins)\b[^>]*>/gi, "");
    return decodeBasicEntities(stripped)
      .replace(/\r\n?/g, " ")
      .replace(/[ \t\n]{2,}/g, " ")
      .trim();
  }

  function parseObsidianOpenUrl(url) {
    const raw = String(url || "").trim();
    if (!/^obsidian:\/\/open\?/i.test(raw)) return null;
    const qIdx = raw.indexOf("?");
    if (qIdx === -1) return null;
    const query = raw.slice(qIdx + 1);
    const params = {};
    const parts = query.split("&");
    for (let i = 0; i < parts.length; i++) {
      const eq = parts[i].indexOf("=");
      if (eq === -1) continue;
      const k = parts[i].slice(0, eq).toLowerCase();
      let v = parts[i].slice(eq + 1).replace(/\+/g, " ");
      try { v = decodeURIComponent(v); } catch (_err) {}
      params[k] = v;
    }
    const file = String(params.file || "").trim();
    const vault = String(params.vault || "").trim();
    if (!file) return null;
    const cleanFile = file.replace(/\\/g, "/").replace(/^\/+/, "");
    const segs = cleanFile.split("/");
    const basename = segs[segs.length - 1] || cleanFile;
    return { vault, file: cleanFile, basename };
  }

  function extractNoteTitleSnippet(htmlNote, maxLen) {
    const limit = Math.max(16, Number(maxLen) || 96);
    const plain = stripNoteHtmlToText(htmlNote);
    if (!plain) return "";
    const single = plain.replace(/\s+/g, " ").trim();
    if (single.length <= limit) return single;
    return single.slice(0, limit - 1).trimEnd() + "…";
  }

  function classifyAttachmentBadge(att) {
    const a = att && typeof att === "object" ? att : {};
    const ct = String(a.contentType || "").toLowerCase();
    const fname = String(a.filename || "").toLowerCase();
    const title = String(a.title || "").toLowerCase();
    const url = String(a.url || "").toLowerCase();
    const linkMode = String(a.linkMode || "").toLowerCase();
    const combined = fname + " " + title + " " + url;
    const extMatch = /\.([a-z0-9]{1,8})(?:[?#]|$)/i.exec(fname || url.split("?")[0]);
    const extLow = extMatch ? extMatch[1].toLowerCase() : "";
    const extUp = extLow ? extLow.toUpperCase().slice(0, 6) : "";

    if (linkMode === "linked_url") {
      if (combined.indexOf("excalidraw") !== -1) {
        return { kind: "excal", label: "EXCAL", cls: "is-type-excal", isVisualBook: true, isExternalUrl: true, canLightbox: null };
      }
      return { kind: "url", label: "URL", cls: "is-type-html", isVisualBook: false, isExternalUrl: true, canLightbox: null };
    }
    if (combined.indexOf("excalidraw") !== -1) {
      return { kind: "excal", label: "EXCAL", cls: "is-type-excal", isVisualBook: true, isExternalUrl: false, canLightbox: null };
    }
    if (ct === "image/svg+xml" || extLow === "svg") {
      return { kind: "svg", label: "SVG", cls: "is-type-svg", isVisualBook: isVisualBookAttachment(a), isExternalUrl: false, canLightbox: "image" };
    }
    if (/^image\/(png|jpeg|jpg|webp|gif)/.test(ct) || ["png", "jpg", "jpeg", "webp", "gif"].indexOf(extLow) !== -1) {
      const imgLbl = extLow === "jpeg" ? "JPG" : (extUp || "IMG");
      return { kind: "image", label: imgLbl, cls: "is-type-svg", isVisualBook: false, isExternalUrl: false, canLightbox: "image" };
    }
    if (ct === "application/pdf" || extLow === "pdf") {
      return { kind: "pdf", label: "PDF", cls: "is-type-pdf", isVisualBook: isVisualBookAttachment(a), isExternalUrl: false, canLightbox: "pdf" };
    }
    if (/^audio\//.test(ct) || ["wav", "m4a", "mp3", "ogg", "flac"].indexOf(extLow) !== -1) {
      return { kind: "audio", label: extUp || "AUDIO", cls: "is-type-archive", isVisualBook: false, isExternalUrl: false, canLightbox: "audio" };
    }
    if (/^video\//.test(ct) || ["mp4", "webm", "mov"].indexOf(extLow) !== -1) {
      return { kind: "video", label: extUp || "VIDEO", cls: "is-type-archive", isVisualBook: false, isExternalUrl: false, canLightbox: "video" };
    }
    if (ct === "text/html" || extLow === "html" || extLow === "htm") {
      return { kind: "html", label: "HTML", cls: "is-type-html", isVisualBook: false, isExternalUrl: false, canLightbox: null };
    }
    if (ct === "text/markdown" || extLow === "md" || extLow === "markdown") {
      return { kind: "md", label: "MD", cls: "is-type-md", isVisualBook: false, isExternalUrl: false, canLightbox: null };
    }
    if (["csv", "tsv", "docx", "doc", "xlsx", "xls", "pptx", "ppt"].indexOf(extLow) !== -1) {
      return { kind: "csv", label: extUp, cls: "is-type-csv", isVisualBook: false, isExternalUrl: false, canLightbox: null };
    }
    if (["zip", "epub", "mobi", "qdpx", "qdc", "json"].indexOf(extLow) !== -1) {
      return { kind: "archive", label: extUp, cls: "is-type-archive", isVisualBook: false, isExternalUrl: false, canLightbox: null };
    }
    return { kind: "other", label: extUp || "FILE", cls: "is-type-other", isVisualBook: false, isExternalUrl: false, canLightbox: null };
  }

  return {
    PLUGIN_ID,
    PLUGIN_NAME,
    PLUGIN_VERSION,
    ZOTERO_LOCAL_HOST,
    ZOTERO_LOCAL_DEFAULT_PORT,
    ZOTERO_LOCAL_BASE,
    ZOTERO_WEB_BASE,
    META_START,
    META_END,
    SYNC_START,
    SYNC_END,
    AI_SUMMARY_START,
    AI_SUMMARY_END,
    DEFAULT_SLOTS,
    DEFAULT_SOFT_SLOT,
    DIALECTICAL_RELATIONS,
    EINK_DEVICE_PRESETS,
    sanitizeFilename,
    normalizeHex,
    hexToRgb,
    rgbToLab,
    colorDistanceLab,
    isNearWhiteHex,
    formatSlotDotHtml,
    cloneDefaultSlots,
    normalizePaletteSlots,
    snapColorToSlot,
    sanitizeLocalHost,
    sanitizeLocalPort,
    getLocalHeaders,
    getWebHeaders,
    getLibraryScope,
    buildLocalApiUrl,
    buildWebApiUrl,
    parseApiResponseMeta,
    computeNextDeltaCursor,
    loadAllPaginated,
    buildZoteroUri,
    parseZoteroUri,
    parseObsidianProtocolParams,
    extractYear,
    extractDoi,
    formatCreatorsList,
    formatCreatorsShort,
    resolveCitationKey,
    formatAuthorYear,
    formatDisplayLabel,
    buildCollectionPaths,
    detectAnnotationOrigin,
    buildSearchIndex,
    searchIndexRecords,
    parseFrontmatterSplit,
    buildLiteratureFrontmatter,
    mergeFrontmatterNonDestructive,
    extractExistingBlockIds,
    renderMetaBlock,
    renderSyncBlock,
    mergeLiteratureNote,
    detectLegacyNoteMarkers,
    migrateLegacyNoteNonDestructive,
    importLegacyPluginSettings,
    formatDialecticalPairCallout,
    extractTextUnderRect,
    normalizePdfAnnotToRecord,
    groupUniqueRawColors,
    applyColorOverrides,
    buildZoteroAnnotationWritePayload,
    buildZoteroItemUri,
    buildTagPatchPayload,
    buildCollectionPatchPayload,
    buildDcRelationPatchPayload,
    isVisualBookAttachment,
    pickPrimaryPdfAttachment,
    formatDualPdfLabel,
    getItemTypeMeta,
    buildCollectionTree,
    collectDescendantCollectionKeys,
    filterLibraryRows,
    sortLibraryRows,
    stripNoteHtmlToText,
    cleanAnnotationText,
    parseObsidianOpenUrl,
    extractNoteTitleSnippet,
    classifyAttachmentBadge,
  };
});
