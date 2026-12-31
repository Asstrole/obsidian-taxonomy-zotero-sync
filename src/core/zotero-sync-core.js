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

  const _AA_FM_FALLBACK_DEFAULTS = {
    citekey: ["citekey", "citationKey", "citation-key", "citation_key", "aporia_citekey"],
    zoteroKey: ["zotero-key", "zotero_key", "aporia_zotero_key"],
    readingTier: ["reading_tier", "aporia_reading_tier", "tpt_reading_tier"],
    thesis: ["thesis", "aporia_thesis", "tpt_thesis"],
    methods: ["methods", "aporia_methods", "tpt_methods"],
    findingsCount: ["findings_count", "aporia_findings_count", "tpt_findings_count"],
    verifiedCount: ["verified_count", "aporia_verified_count", "tpt_verified_count"],
    slotsUsed: ["slots_used", "aporia_slots_used", "tpt_slots_used", "tpt_slots_covered"],
    lensAlignment: ["lens_alignment", "aporia_lens_alignment", "tpt_lens_alignment"],
    openGaps: ["open_gaps", "aporia_open_gaps", "tpt_open_gaps", "tct_open_gaps"],
    visualBook: ["visual_book", "aporia_visual_book", "tpt_visual_book"],
    slideDeck: ["slide_deck", "aporia_slide_deck", "tpt_slide_deck"],
    cluster: ["cluster", "aporia_cluster", "tct_cluster"],
    studyDesign: ["study_design", "aporia_study_design", "tct_design"],
    sampleN: ["sample_n", "aporia_sample_n", "tct_sample_n"],
    maverick: ["maverick", "aporia_maverick", "tct_maverick"],
    stance: ["stance", "aporia_stance", "tct_stance"],
    auditStatus: ["audit_status", "aporia_audit_status", "tct_audit", "tpt_audit_health", "audit_health"],
    auditScore: ["audit_score", "aporia_audit_score", "tct_audit_score"],
    auditDate: ["audit_date", "aporia_audit_date", "tct_audit_date"],
  };

  function _aaResolveFmKey(fieldId, overrideMap) {
    const g = typeof globalThis !== "undefined" ? globalThis : null;
    if (g && g.AporiaPipelineGuideCore && typeof g.AporiaPipelineGuideCore.resolveFrontmatterKey === "function") {
      return g.AporiaPipelineGuideCore.resolveFrontmatterKey(fieldId, overrideMap);
    }
    const mapSrc = overrideMap || (g && g.__aporiaFrontmatterPropertyMap);
    const keysObj = mapSrc && typeof mapSrc === "object" ? (mapSrc.keys && typeof mapSrc.keys === "object" ? mapSrc.keys : mapSrc) : null;
    if (keysObj && typeof keysObj[fieldId] === "string" && keysObj[fieldId].trim()) {
      return keysObj[fieldId].trim();
    }
    const list = _AA_FM_FALLBACK_DEFAULTS[fieldId];
    return (list && list[0]) || fieldId;
  }

  function _aaListFmKeys(fieldId, overrideMap) {
    const g = typeof globalThis !== "undefined" ? globalThis : null;
    if (g && g.AporiaPipelineGuideCore && typeof g.AporiaPipelineGuideCore.listFrontmatterCandidateKeys === "function") {
      return g.AporiaPipelineGuideCore.listFrontmatterCandidateKeys(fieldId, overrideMap);
    }
    const active = _aaResolveFmKey(fieldId, overrideMap);
    const base = _AA_FM_FALLBACK_DEFAULTS[fieldId] || [fieldId];
    const out = [active];
    for (let i = 0; i < base.length; i++) {
      if (out.indexOf(base[i]) === -1) out.push(base[i]);
    }
    return out;
  }

  function _aaReadFm(fmObj, fieldId, overrideMap) {
    if (!fmObj || typeof fmObj !== "object") return undefined;
    const cands = _aaListFmKeys(fieldId, overrideMap);
    for (let i = 0; i < cands.length; i++) {
      const k = cands[i];
      if (Object.prototype.hasOwnProperty.call(fmObj, k)) {
        const v = fmObj[k];
        if (v !== undefined && v !== null && v !== "") return v;
      }
    }
    return undefined;
  }


  const PLUGIN_ID = "taxonomy-zotero-sync";
  const PLUGIN_NAME = "Zotero Desk";
  const PLUGIN_VERSION = "1.18.9";
  const ZOTERO_LOCAL_HOST = "localhost";
  const ZOTERO_LOCAL_DEFAULT_PORT = 23119;
  const ZOTERO_LOCAL_BASE = "http://localhost:23119/api";
  const ZOTERO_WEB_BASE = "https://api.zotero.org";

  const META_START = "<!-- TNT_META_START -->";
  const META_END = "<!-- TNT_META_END -->";
  const SYNC_START = "<!-- TNT_SYNC_START -->";
  const SYNC_END = "<!-- TNT_SYNC_END -->";
  const NOTES_START = "<!-- TNT_NOTES_START -->";
  const NOTES_END = "<!-- TNT_NOTES_END -->";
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
    { id: "auto", label: "Auto-detect PDF / Annots" },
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

    if ((Array.isArray(rawColor) || (ArrayBuffer.isView(rawColor) && !(rawColor instanceof DataView))) && rawColor.length >= 3) {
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
    // Strictly enforce "localhost" for Zotero 7–11 Local HTTP API compatibility.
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
    const maxPages = Math.max(1, Number(options.maxPages) || 1000);
    const items = [];
    let start = Math.max(0, Number(options.start) || 0);
    let pages = 0;
    let lastBatchLen = 0;
    let totalResults = null;
    let maxVersion = 0;

    while (pages < maxPages) {
      const url = buildPageUrlFn(start, limit);
      const res = await requestFn(url, { start, limit, page: pages });
      if (!res) {
        return { ok: false, truncated: false, status: 0, items, totalResults, lastModifiedVersion: maxVersion, pages, error: "Empty HTTP response" };
      }
      if (res.status === 304) {
        const meta304 = parseApiResponseMeta(res.headers);
        if (meta304.lastModifiedVersion != null && meta304.lastModifiedVersion > maxVersion) {
          maxVersion = meta304.lastModifiedVersion;
        }
        return { ok: true, notModified: true, truncated: false, items, totalResults: totalResults != null ? totalResults : 0, lastModifiedVersion: maxVersion, pages };
      }
      if (res.status < 200 || res.status >= 300) {
        return { ok: false, truncated: false, status: res.status, items, totalResults, lastModifiedVersion: maxVersion, pages, error: res.error || ("HTTP " + res.status) };
      }
      const meta = parseApiResponseMeta(res.headers);
      if (meta.totalResults != null) totalResults = meta.totalResults;
      if (meta.lastModifiedVersion != null && meta.lastModifiedVersion > maxVersion) {
        maxVersion = meta.lastModifiedVersion;
      }
      const batch = Array.isArray(res.json) ? res.json : [];
      lastBatchLen = batch.length;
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

    const truncated = pages >= maxPages && lastBatchLen === limit && (totalResults == null || start < totalResults);
    return {
      ok: true,
      notModified: false,
      truncated,
      items,
      totalResults: totalResults != null ? totalResults : items.length,
      lastModifiedVersion: maxVersion,
      pages,
    };
  }

  function formatCompactPdfRect(rect) {
    if (!Array.isArray(rect) || rect.length < 4) return "";
    const nums = rect.slice(0, 4).map((n) => Number(n));
    if (!nums.every((n) => Number.isFinite(n))) return "";
    return nums.map((n) => String(Math.round(n * 10) / 10)).join(",");
  }

  function parseCompactPdfRect(raw) {
    if (!raw || typeof raw !== "string") return null;
    const parts = raw.split(",").map((s) => Number(s.trim()));
    if (parts.length !== 4 || !parts.every((n) => Number.isFinite(n))) return null;
    return parts;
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
      if (opts.rect) {
        const rStr = Array.isArray(opts.rect) ? formatCompactPdfRect(opts.rect) : String(opts.rect).trim();
        if (rStr) q.push("rect=" + (/^-?\d+(?:\.\d+)?(?:,-?\d+(?:\.\d+)?){3}$/.test(rStr) ? rStr : encodeURIComponent(rStr)));
      }
      if (q.length) uri += "?" + q.join("&");
    }
    return uri;
  }

  function buildObsidianPdfUri(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const q = ["action=open-pdf"];
    if (o.vaultPath) q.push("vaultPath=" + encodeURIComponent(String(o.vaultPath).trim()));
    if (o.attachmentKey) q.push("attachment=" + encodeURIComponent(String(o.attachmentKey).trim().toUpperCase()));
    if (o.libraryScope) q.push("library=" + encodeURIComponent(String(o.libraryScope).trim()));
    if (o.page != null && String(o.page).trim() !== "") q.push("page=" + encodeURIComponent(String(o.page).trim()));
    if (o.annotation) q.push("annotation=" + encodeURIComponent(String(o.annotation).trim().toUpperCase()));
    if (o.rect) {
      const rStr = Array.isArray(o.rect) ? formatCompactPdfRect(o.rect) : String(o.rect).trim();
      if (rStr) q.push("rect=" + (/^-?\d+(?:\.\d+)?(?:,-?\d+(?:\.\d+)?){3}$/.test(rStr) ? rStr : encodeURIComponent(rStr)));
    }
    if (q.length <= 1) return "";
    return "obsidian://taxonomy-zotero-sync?" + q.join("&");
  }

  function parseZoteroUri(uri) {
    const raw = String(uri || "").trim();
    if (!/^zotero:\/\//i.test(raw)) return null;
    const m = /^zotero:\/\/(open-pdf|select)\/(library|groups\/(\d+))\/items\/([A-Za-z0-9]+)(?:\?([^#]*))?(?:#(.*))?/i.exec(raw);
    if (!m) return null;
    const queryStr = m[5] || "";
    const hashStr = m[6] || "";
    let page = null;
    let annotation = null;
    let rect = null;
    if (queryStr) {
      const pairs = queryStr.split("&");
      for (let i = 0; i < pairs.length; i++) {
        const idx = pairs[i].indexOf("=");
        if (idx === -1) continue;
        let k = pairs[i].slice(0, idx);
        let v = pairs[i].slice(idx + 1);
        try { k = decodeURIComponent(k); } catch (_err) {}
        try { v = decodeURIComponent(v); } catch (_err) {}
        k = k.toLowerCase();
        if (k === "page") page = v;
        if (k === "annotation") annotation = v.toUpperCase();
        if (k === "rect") rect = parseCompactPdfRect(v);
      }
    }
    if (page == null && hashStr) {
      const hm = /(?:^|&)page=([^&]+)/i.exec(hashStr);
      if (hm && hm[1]) {
        let hv = hm[1];
        try { hv = decodeURIComponent(hv); } catch (_err) {}
        page = hv;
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
      rect,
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
      attachmentKey: p.attachment || p.attachmentKey || "",
      vaultPath: p.vaultPath || p.vaultpath || p.file || "",
      annotationKey: p.annotation || p.annotationKey || "",
      page: p.page || "",
      rect: parseCompactPdfRect(p.rect || ""),
      query: p.q || p.query || "",
      tab: p.tab || "",
    };
  }

  // ── Bibliographic Metadata & Citation Key Resolution ─────────────────────

  function unwrapItemData(item) {
    if (!item || typeof item !== "object") return {};
    return item.data && typeof item.data === "object" ? item.data : item;
  }

  function parseExtendedZoteroDate(dateStr) {
    const raw = String(dateStr == null ? "" : dateStr).trim();
    const empty = {
      raw: "",
      display: "",
      sortYear: 0,
      citekeyToken: "",
      years: [],
      isLiteral: false,
      isBce: false,
      isRange: false,
      isApprox: false,
      hasYear: false,
    };
    if (!raw) return empty;

    // 1. Zotero 11 quoted literal dates ("Spring 1998", “Undated Folio”)
    const qm = /^([\"“'])([\s\S]+?)([\"”'])$/.exec(raw);
    if (qm && ((qm[1] === qm[3]) || (qm[1] === "“" && qm[3] === "”"))) {
      const inner = qm[2].replace(/\s+/g, " ").trim();
      if (!inner) return empty;
      const ym = /\b(\d{3,4})\b/.exec(inner);
      const yr = ym ? parseInt(ym[1], 10) : 0;
      const tok = ym ? ym[1] : inner.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12);
      return {
        raw,
        display: inner,
        sortYear: yr,
        citekeyToken: tok,
        years: ym ? [yr] : [],
        isLiteral: true,
        isBce: false,
        isRange: false,
        isApprox: false,
        hasYear: Boolean(ym),
      };
    }

    // 2. Historical BCE / BC dates ("429 BCE", "ca. 429 BCE", "429–428 BCE", "44 B.C.", "-0429")
    const bceM = /^\s*(ca?\.?|circa|~)?\s*(\d{1,4})(?:\s*[–\-/]\s*(\d{1,4}))?\s*(b\.?\s*c\.?\s*e?\.?)\s*$/i.exec(raw);
    if (bceM) {
      const approxPrefix = bceM[1] ? (bceM[1].trim() === "~" ? "~" : "ca. ") : "";
      const y1 = parseInt(bceM[2], 10);
      const y2 = bceM[3] ? parseInt(bceM[3], 10) : null;
      const era = /e/i.test(bceM[4]) ? "BCE" : "BC";
      return {
        raw,
        display: approxPrefix + String(y1) + (y2 != null ? ("–" + String(y2)) : "") + " " + era,
        sortYear: -y1,
        citekeyToken: String(y1) + era.toLowerCase(),
        years: y2 != null ? [-y1, -y2] : [-y1],
        isLiteral: false,
        isBce: true,
        isRange: y2 != null,
        isApprox: Boolean(bceM[1]),
        hasYear: true,
      };
    }
    const negIsoM = /^\s*-0*(\d{1,4})(?:-\d{2}(?:-\d{2})?)?\s*$/.exec(raw);
    if (negIsoM) {
      const y1 = parseInt(negIsoM[1], 10);
      if (y1 > 0) {
        return {
          raw,
          display: String(y1) + " BCE",
          sortYear: -y1,
          citekeyToken: String(y1) + "bce",
          years: [-y1],
          isLiteral: false,
          isBce: true,
          isRange: false,
          isApprox: false,
          hasYear: true,
        };
      }
    }

    // 3. Year ranges ("1995–1996", "1995-1996", "1995/1996", "1995–96", "ca. 1995–1996")
    const rangeM = /^\s*(ca?\.?|circa|~)?\s*(\d{3,4})\s*([–\-/])\s*(\d{2,4})\s*$/i.exec(raw);
    if (rangeM) {
      const y1Str = rangeM[2];
      const sep = rangeM[3];
      const y2Str = rangeM[4];
      const y1 = parseInt(y1Str, 10);
      let y2Full = null;
      if (y2Str.length === y1Str.length) {
        const cand = parseInt(y2Str, 10);
        if (cand >= y1) y2Full = cand;
      } else if (y1Str.length === 4 && y2Str.length === 2) {
        const shortNum = parseInt(y2Str, 10);
        // Avoid misclassifying ISO YYYY-MM ("2024-05") as a year range unless en-dash or > 12
        if (sep === "–" || shortNum > 12) {
          const cand = parseInt(y1Str.slice(0, 2) + y2Str, 10);
          if (cand >= y1) y2Full = cand;
        }
      }
      if (y2Full != null) {
        const approxPrefix = rangeM[1] ? (rangeM[1].trim() === "~" ? "~" : "ca. ") : "";
        const dispEnd = y2Str.length === 2 && sep === "–" ? y2Str : String(y2Full);
        return {
          raw,
          display: approxPrefix + String(y1) + "–" + dispEnd,
          sortYear: y1,
          citekeyToken: String(y1),
          years: [y1, y2Full],
          isLiteral: false,
          isBce: false,
          isRange: true,
          isApprox: Boolean(rangeM[1]),
          hasYear: true,
        };
      }
    }

    // 4. Approximate / Circa / Uncertain dates ("ca. 1995", "c. 1995", "circa 1850", "~2002", "[1890]", "1995?")
    const approxM = /^\s*(ca?\.?|circa|~)\s*(\d{3,4})(\?)?\s*$/i.exec(raw);
    if (approxM) {
      const yr = parseInt(approxM[2], 10);
      const pref = approxM[1].trim() === "~" ? "~" : "ca. ";
      return {
        raw,
        display: pref + String(yr) + (approxM[3] || ""),
        sortYear: yr,
        citekeyToken: String(yr),
        years: [yr],
        isLiteral: false,
        isBce: false,
        isRange: false,
        isApprox: true,
        hasYear: true,
      };
    }
    const bracketM = /^\s*\[(\d{3,4})(\?)?\]\s*$/.exec(raw);
    if (bracketM) {
      const yr = parseInt(bracketM[1], 10);
      return {
        raw,
        display: "[" + String(yr) + (bracketM[2] || "") + "]",
        sortYear: yr,
        citekeyToken: String(yr),
        years: [yr],
        isLiteral: false,
        isBce: false,
        isRange: false,
        isApprox: true,
        hasYear: true,
      };
    }
    const questM = /^\s*(\d{3,4})\?\s*$/.exec(raw);
    if (questM) {
      const yr = parseInt(questM[1], 10);
      return {
        raw,
        display: String(yr) + "?",
        sortYear: yr,
        citekeyToken: String(yr),
        years: [yr],
        isLiteral: false,
        isBce: false,
        isRange: false,
        isApprox: true,
        hasYear: true,
      };
    }

    // 5. Standard 4-digit CE year anywhere in ISO / freeform date (including pre-1500 like "1215")
    const y4M = /(?:^|\D)(\d{4})(?=\D|$)/.exec(raw);
    if (y4M) {
      const yr = parseInt(y4M[1], 10);
      if (yr >= 100 && yr <= 2999) {
        return {
          raw,
          display: y4M[1],
          sortYear: yr,
          citekeyToken: y4M[1],
          years: [yr],
          isLiteral: false,
          isBce: false,
          isRange: false,
          isApprox: false,
          hasYear: true,
        };
      }
    }

    // 6. Explicit 1-3 digit CE / AD or standalone 3-digit historical year ("79 CE", "800")
    const ceM = /^\s*(\d{1,3})\s*(c\.?\s*e\.?|a\.?\s*d\.?)\s*$/i.exec(raw);
    if (ceM) {
      const yr = parseInt(ceM[1], 10);
      const era = /c/i.test(ceM[2]) ? "CE" : "AD";
      return {
        raw,
        display: String(yr) + " " + era,
        sortYear: yr,
        citekeyToken: String(yr) + era.toLowerCase(),
        years: [yr],
        isLiteral: false,
        isBce: false,
        isRange: false,
        isApprox: false,
        hasYear: true,
      };
    }
    const y3M = /^\s*(\d{3})\s*$/.exec(raw);
    if (y3M) {
      const yr = parseInt(y3M[1], 10);
      return {
        raw,
        display: y3M[1],
        sortYear: yr,
        citekeyToken: y3M[1],
        years: [yr],
        isLiteral: false,
        isBce: false,
        isRange: false,
        isApprox: false,
        hasYear: true,
      };
    }

    return Object.assign({}, empty, { raw });
  }

  function extractYear(dateStr) {
    return parseExtendedZoteroDate(dateStr).display;
  }

  function extractOriginalDate(item) {
    const d = unwrapItemData(item);
    const direct = String(d.originalDate || (item && item.originalDate) || "").trim();
    if (direct) return extractYear(direct) || direct;
    const extra = String(d.extra || (item && item.extra) || "");
    const m = /^\s*(?:Original Date|orig-date)\s*:\s*(.+?)\s*$/im.exec(extra);
    if (!m || !m[1].trim()) return "";
    const rawOrig = m[1].trim();
    return extractYear(rawOrig) || rawOrig;
  }

  function formatCompositePublicationYear(item) {
    const d = unwrapItemData(item);
    const pubYear = String((item && item.year) || d.year || extractYear(d.date) || "").trim();
    const origYear = extractOriginalDate(item);
    if (origYear && pubYear && origYear !== pubYear) {
      return origYear + "/" + pubYear;
    }
    return pubYear || origYear || "";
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
    const yearTok = parseExtendedZoteroDate(d.date).citekeyToken;
    if (surname && yearTok) return surname + yearTok;
    if (surname) return surname;
    const key = String(d.key || (item && item.key) || "item").toLowerCase();
    return "zot_" + key;
  }

  function formatAuthorYear(item) {
    const d = unwrapItemData(item);
    const authors = formatCreatorsShort(d.creators);
    const year = formatCompositePublicationYear(d) || "n.d.";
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
    if (annData._localOnly) return "manual";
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
    const emptyM = /^\uFEFF?---[ \t]*\r?\n---[ \t]*(?:\r?\n|$)/.exec(raw);
    if (emptyM) return { hasFm: true, fmText: "", body: raw.slice(emptyM[0].length) };
    const m = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(raw);
    if (!m) return { hasFm: false, fmText: "", body: raw };
    return { hasFm: true, fmText: m[1], body: raw.slice(m[0].length) };
  }

  function yamlQuote(value) {
    const s = String(value == null ? "" : value).replace(/\r?\n/g, " ").trim();
    if (!s) return '""';
    return '"' + s.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
  }

  function parseYamlScalarMap(fmText) {
    if (!String(fmText || "").trim()) return [];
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
      const hasEmptyInline = km[2].trim() === "";
      const rawLines = [line];
      i++;
      while (
        i < lines.length &&
        (/^\s+-\s/.test(lines[i]) || /^\s{2,}/.test(lines[i]) || (hasEmptyInline && /^-\s/.test(lines[i])))
      ) {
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
    const isStandaloneEink = Boolean(o.isStandaloneEink);
    const fm = {
      itemHeading: undefined, // never written
      citationKey: citekey,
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
    result["citationKey"] = fm.citationKey;
    if (isStandaloneEink) {
      result["eink_source_pdf"] = String(o.vaultPdfPath || "");
      result["eink_device"] = String(o.device || "auto");
    } else {
      result["zotero-key"] = itemKey;
      result["zotero-library"] = scope.apiPath;
      result["zotero-uri"] = buildZoteroUri("select", scope, itemKey);
    }
    const keys = Object.keys(fm);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (k === "itemHeading" || k === "citationKey") continue;
      result[k] = fm[k];
    }
    if (!isStandaloneEink && scope.type === "group") result["zotero-group-id"] = scope.id;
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
    const pub = cleanAnnotationText(d.publicationTitle || d.bookTitle || d.proceedingsTitle || "");
    const cleanTitle = cleanAnnotationText(d.title || "Untitled Source") || "Untitled Source";
    const selectUri = buildZoteroUri("select", scope, itemKey);
    const lines = [
      "> [!info] " + authorYear + " — " + cleanTitle,
      "> - **Citekey:** `" + citekey + "` · **Library:** `" + scope.name + "` (`" + scope.apiPath + "`)",
      "> - **Authors:** " + authors,
    ];
    if (pub) lines.push("> - **Publication:** " + pub);
    if (doi) lines.push("> - **DOI:** `" + doi + "`");
    const links = [];
    if (!o.isStandaloneEink && itemKey) {
      links.push("[Open in Zotero](" + selectUri + ")");
    }
    if (o.primaryPdfKey) {
      links.push("[Open PDF](" + buildZoteroUri("open-pdf", scope, o.primaryPdfKey, { page: 1 }) + ")");
    } else if (o.vaultPdfPath) {
      links.push("[[" + o.vaultPdfPath + "|Open PDF]]");
    }
    if (links.length) lines.push("> - **Links:** " + links.join(" · "));
    return lines.join("\n");
  }

  function renderSyncBlock(annotations, ctx, slots, existingBlockIds, opts) {
    const palette = normalizePaletteSlots(slots);
    const blockMap = existingBlockIds && typeof existingBlockIds.get === "function" ? existingBlockIds : new Map();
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
      const bodyText = cleanAnnotationText(d.annotationText || d.text || "").replace(/\r?\n+/g, " ").trim();
      const comment = cleanAnnotationText(d.annotationComment || d.comment || "").replace(/\r?\n+/g, " ").trim();
      const blockId = blockMap.get(annKey) || ("ann-" + annKey.toLowerCase().replace(/[^a-z0-9]/g, ""));
      const linkUri = attKey ? buildZoteroUri("open-pdf", scope, attKey, { page: pageLabel || "1", annotation: annKey }) : "";
      const pageAnchor = linkUri
        ? "[p. " + (pageLabel || "?") + "](" + linkUri + ")"
        : (ctx && ctx.vaultPdfPath
          ? "[[" + ctx.vaultPdfPath + "#page=" + (pageLabel || "1") + "|p. " + (pageLabel || "1") + "]]"
          : ("p. " + (pageLabel || "?")));
      const slotTag = showSemanticLabels ? " **" + snap.slot.name + "**" : "";

      if (annType === "image" || annType === "ink") {
        const imgPath = d.resolvedImagePath || "";
        const desc = imgPath ? "![[" + imgPath + "]] " : "";
        const cap = comment ? comment : (annType === "ink" ? "[Ink Annotation]" : "[Area Crop]");
        lines.push("- " + dot + slotTag + " " + desc + cap + " — " + pageAnchor + " ^" + blockId);
      } else if (annType === "note") {
        lines.push("- " + dot + slotTag + " 📝 " + (comment || bodyText || "[Sticky Note]") + " — " + pageAnchor + " ^" + blockId);
      } else {
        const q = bodyText ? "“" + bodyText + "”" : "[Highlight]";
        const tail = comment ? " — *" + comment + "*" : "";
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
      isStandaloneEink: Boolean(o.isStandaloneEink),
      vaultPdfPath: o.vaultPdfPath || (ctx && ctx.vaultPdfPath) || "",
      device: o.device || "auto",
    });
    const metaBlock = renderMetaBlock(d, {
      library: ctx && ctx.library,
      primaryPdfKey: ctx && ctx.attachmentKey,
      isStandaloneEink: Boolean(o.isStandaloneEink),
      vaultPdfPath: o.vaultPdfPath || (ctx && ctx.vaultPdfPath) || "",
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
    const zfCalloutCount = (text.match(/\[!zotflow-[a-z0-9#_-]+\]/gi) || []).length;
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

    // 1. Mark <!-- ZF_NOTE_BEG_... --> ... <!-- ZF_NOTE_END... --> spans only when closed;
    //    unclosed begin markers mark ONLY the single marker line so user prose to EOF is never swallowed.
    for (let i = 0; i < lines.length; i++) {
      if (/<!--\s*ZF_NOTE_BEG_[A-Z0-9]{6,12}\s*-->/i.test(lines[i])) {
        let endPos = -1;
        for (let j = i + 1; j < lines.length; j++) {
          if (/<!--\s*ZF_NOTE_END/i.test(lines[j])) {
            endPos = j;
            break;
          }
        }
        if (endPos !== -1) {
          for (let j = i; j <= endPos; j++) legacyLineMask[j] = true;
          i = endPos;
        } else {
          legacyLineMask[i] = true;
        }
      }
    }

    // 2. Mark [!zotflow-*] callout blocks (including hex-color callouts like [!zotflow-highlight-#ffd400]
    //    and any immediately following standalone ^BLOCKID anchor line)
    let insideCallout = false;
    for (let i = 0; i < lines.length; i++) {
      if (/^\s*>\s*\[!zotflow-[a-z0-9#_-]+\]/i.test(lines[i])) {
        insideCallout = true;
        legacyLineMask[i] = true;
      } else if (insideCallout) {
        if (/^\s*>/.test(lines[i])) {
          legacyLineMask[i] = true;
        } else if (/^\s*\^[A-Za-z0-9_-]{3,}\s*$/.test(lines[i])) {
          legacyLineMask[i] = true;
          insideCallout = false;
        } else {
          insideCallout = false;
        }
      }
    }

    // 3. Mark standalone data-annotation lines (preserving surrounding user prose)
    for (let i = 0; i < lines.length; i++) {
      if (/data-annotation="/i.test(lines[i])) legacyLineMask[i] = true;
    }

    // 3b. Keep structural ZotFlow section headings (## Annotations / ### *.pdf) attached to
    //     immediately following legacy callout blocks when they sit between two legacy spans,
    //     so they are never hoisted above ## Notes during wrapping.
    const firstMaskPre = legacyLineMask.indexOf(true);
    if (firstMaskPre !== -1) {
      for (let i = firstMaskPre + 1; i < lines.length; i++) {
        if (!legacyLineMask[i] && /^\s*>\s*\[!zotflow-[a-z0-9#_-]+\]/i.test(lines[i])) continue;
        if (legacyLineMask[i] && /^\s*>\s*\[!zotflow-[a-z0-9#_-]+\]/i.test(lines[i])) {
          let k = i - 1;
          while (k > firstMaskPre) {
            const t = lines[k].trim();
            if (
              t === "" ||
              /^##\s+Annotations\s*$/i.test(t) ||
              /^###\s+.+\.(pdf|epub|html?)\s*$/i.test(t)
            ) {
              if (t !== "") legacyLineMask[k] = true;
              k--;
            } else {
              break;
            }
          }
        }
      }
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

    const beforeLines = lines.slice(0, firstIdx);
    const afterLines = lines.slice(lastIdx + 1);
    const legacyLines = [];
    const interleavedUserLines = [];
    let prevWasLegacy = false;
    for (let k = firstIdx; k <= lastIdx; k++) {
      if (legacyLineMask[k]) {
        if (!prevWasLegacy && legacyLines.length > 0 && legacyLines[legacyLines.length - 1] !== "") {
          legacyLines.push("");
        }
        legacyLines.push(lines[k]);
        prevWasLegacy = true;
      } else {
        interleavedUserLines.push(lines[k]);
        prevWasLegacy = false;
      }
    }
    while (interleavedUserLines.length && !interleavedUserLines[0].trim()) interleavedUserLines.shift();
    while (interleavedUserLines.length && !interleavedUserLines[interleavedUserLines.length - 1].trim()) interleavedUserLines.pop();

    const updated = beforeLines.slice();
    if (interleavedUserLines.length) {
      if (updated.length && updated[updated.length - 1].trim() !== "") updated.push("");
      for (let i = 0; i < interleavedUserLines.length; i++) updated.push(interleavedUserLines[i]);
      updated.push("");
    }
    updated.push(SYNC_START);
    for (let i = 0; i < legacyLines.length; i++) updated.push(legacyLines[i]);
    updated.push(SYNC_END);
    for (let i = 0; i < afterLines.length; i++) updated.push(afterLines[i]);

    const rebuilt = (split.hasFm ? "---\n" + split.fmText + "\n---\n" : "") + updated.join("\n");
    return { modified: true, alreadyMigrated: false, markdown: rebuilt, wrappedBlocks, info };
  }

  function importLegacyPluginSettings(zotflowSettings, zotlitSettings, bridgeSettings) {
    const zfIn = zotflowSettings && typeof zotflowSettings === "object" ? zotflowSettings : {};
    const zf = zfIn.settings && typeof zfIn.settings === "object" ? zfIn.settings : zfIn;
    const zl = zotlitSettings && typeof zotlitSettings === "object" ? zotlitSettings : {};
    const zlBindings =
      zl["note.default-profile"] &&
      typeof zl["note.default-profile"] === "object" &&
      zl["note.default-profile"].bindings &&
      typeof zl["note.default-profile"].bindings === "object"
        ? zl["note.default-profile"].bindings
        : {};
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
        enabled: entry.sync !== false && entry.mode !== "disabled",
      });
    }
    if (!libraries.length) {
      libraries.push({ type: "user", id: "0", name: "My Library", enabled: true });
    }

    const hasZotflow = Object.keys(zf).length > 0;
    const hasZotlit = Boolean(
      zl.literatureNoteFolder ||
        zlBindings["note.literature-folder"] ||
        zl["template.folder"] ||
        zl["library.document"] ||
        Object.keys(zl).some((k) => !k.startsWith("__") && k !== "release.previous-version")
    );
    const hasBridge = Object.keys(br).length > 0;
    return {
      zoteroStoragePath: String(zf.zoteroStoragePath || br.zoteroStoragePath || "").trim(),
      literatureFolder:
        String(
          zf.sourceNoteFolder ||
            zl.literatureNoteFolder ||
            zlBindings["note.literature-folder"] ||
            "_Literature_Notes"
        ).replace(/^\/+|\/+$/g, "") || "_Literature_Notes",
      annotationImageFolder:
        String(zf.annotationImageFolder || br.annotationImageFolder || "_Attachments").replace(/^\/+|\/+$/g, "") ||
        "_Attachments",
      libraries,
      hasDetectedLegacy: Boolean(hasZotflow || hasZotlit || hasBridge),
      detectedSources: {
        zotflow: hasZotflow,
        zotlit: hasZotlit,
        bridge: hasBridge,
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
    const isArrLike = (x) => Array.isArray(x) || (ArrayBuffer.isView(x) && !(x instanceof DataView));
    if (isArrLike(quadPoints) && quadPoints.length > 0) {
      const first = quadPoints[0];
      if (typeof first === "number" && quadPoints.length >= 8) {
        for (let i = 0; i + 7 < quadPoints.length; i += 8) {
          const xs = [Number(quadPoints[i]), Number(quadPoints[i + 2]), Number(quadPoints[i + 4]), Number(quadPoints[i + 6])];
          const ys = [Number(quadPoints[i + 1]), Number(quadPoints[i + 3]), Number(quadPoints[i + 5]), Number(quadPoints[i + 7])];
          boxes.push([
            Math.min.apply(null, xs) - 2,
            Math.min.apply(null, ys) - 2,
            Math.max.apply(null, xs) + 2,
            Math.max.apply(null, ys) + 2,
          ]);
        }
      } else if (first && typeof first === "object" && !isArrLike(first) && quadPoints.length >= 4) {
        for (let i = 0; i + 3 < quadPoints.length; i += 4) {
          const p0 = quadPoints[i], p1 = quadPoints[i + 1], p2 = quadPoints[i + 2], p3 = quadPoints[i + 3];
          if (p0 && p1 && p2 && p3 && p0.x != null && p0.y != null) {
            const xs = [Number(p0.x), Number(p1.x), Number(p2.x), Number(p3.x)];
            const ys = [Number(p0.y), Number(p1.y), Number(p2.y), Number(p3.y)];
            boxes.push([
              Math.min.apply(null, xs) - 2,
              Math.min.apply(null, ys) - 2,
              Math.max.apply(null, xs) + 2,
              Math.max.apply(null, ys) + 2,
            ]);
          }
        }
      } else if (isArrLike(first) && quadPoints.length >= 4) {
        for (let i = 0; i + 3 < quadPoints.length; i += 4) {
          const p0 = quadPoints[i], p1 = quadPoints[i + 1], p2 = quadPoints[i + 2], p3 = quadPoints[i + 3];
          if (isArrLike(p0) && isArrLike(p1) && isArrLike(p2) && isArrLike(p3)) {
            const xs = [Number(p0[0]), Number(p1[0]), Number(p2[0]), Number(p3[0])];
            const ys = [Number(p0[1]), Number(p1[1]), Number(p2[1]), Number(p3[1])];
            boxes.push([
              Math.min.apply(null, xs) - 2,
              Math.min.apply(null, ys) - 2,
              Math.max.apply(null, xs) + 2,
              Math.max.apply(null, ys) + 2,
            ]);
          }
        }
      }
    } else if (isArrLike(rect) && rect.length >= 4) {
      boxes.push([
        Math.min(Number(rect[0]), Number(rect[2])) - 2,
        Math.min(Number(rect[1]), Number(rect[3])) - 2,
        Math.max(Number(rect[0]), Number(rect[2])) + 2,
        Math.max(Number(rect[1]), Number(rect[3])) + 2,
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
    if (scope.id && scope.id !== "0") {
      return "http://zotero.org/users/" + scope.id + "/items/" + key;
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

  function buildDcRelationRemovePayload(existingRelations, targetUri) {
    const rel = existingRelations && typeof existingRelations === "object" ? Object.assign({}, existingRelations) : {};
    const curRaw = rel["dc:relation"];
    const curList = Array.isArray(curRaw) ? curRaw.slice() : curRaw ? [String(curRaw)] : [];
    const target = String(targetUri || "").trim();
    const targetKeyMatch = /\/items\/([A-Za-z0-9]{4,16})(?:[/?#]|$)/i.exec(target);
    const targetKeyUp = targetKeyMatch ? targetKeyMatch[1].toUpperCase() : "";
    const filtered = curList.filter((u) => {
      const s = String(u || "").trim();
      if (!s) return false;
      if (target && s === target) return false;
      if (targetKeyUp) {
        const m = /\/items\/([A-Za-z0-9]{4,16})(?:[/?#]|$)/i.exec(s);
        if (m && m[1].toUpperCase() === targetKeyUp && (!target || s.toLowerCase() === target.toLowerCase())) return false;
      }
      return true;
    });
    if (filtered.length === 0) delete rel["dc:relation"];
    else rel["dc:relation"] = filtered.length === 1 ? filtered[0] : filtered;
    return { relations: rel };
  }

  function buildItemCollectionHierarchy(allCollections, memberKeySet) {
    const cols = Array.isArray(allCollections) ? allCollections : [];
    const memberSet = new Set();
    if (memberKeySet && typeof memberKeySet.forEach === "function" && !Array.isArray(memberKeySet)) {
      memberKeySet.forEach((k) => { if (k) memberSet.add(String(k).trim().toUpperCase()); });
    } else if (Array.isArray(memberKeySet)) {
      for (let i = 0; i < memberKeySet.length; i++) {
        if (memberKeySet[i]) memberSet.add(String(memberKeySet[i]).trim().toUpperCase());
      }
    }
    if (!memberSet.size) return [];

    const byKey = new Map();
    for (let i = 0; i < cols.length; i++) {
      const raw = (cols[i] && cols[i].data) || cols[i] || {};
      const key = String(raw.key || "").trim().toUpperCase();
      if (!key) continue;
      const pRaw = raw.parentCollection ? String(raw.parentCollection).trim().toUpperCase() : null;
      byKey.set(key, {
        key,
        name: String(raw.name || key),
        parentKey: pRaw && pRaw !== key ? pRaw : null,
        isDirectMember: memberSet.has(key),
        fullPath: "",
        children: [],
      });
    }

    // Include fallback nodes for any member key missing from the collection list.
    memberSet.forEach((mk) => {
      if (!byKey.has(mk)) {
        byKey.set(mk, {
          key: mk,
          name: mk,
          parentKey: null,
          isDirectMember: true,
          fullPath: mk,
          children: [],
        });
      }
    });

    // Keep direct members and all of their ancestors (cycle-safe).
    const keepKeys = new Set();
    memberSet.forEach((mk) => {
      let cur = mk;
      const seen = new Set();
      while (cur && !seen.has(cur) && byKey.has(cur)) {
        seen.add(cur);
        keepKeys.add(cur);
        const p = byKey.get(cur).parentKey;
        cur = p && byKey.has(p) ? p : null;
      }
    });

    const roots = [];
    keepKeys.forEach((k) => {
      const node = byKey.get(k);
      if (node.parentKey && keepKeys.has(node.parentKey)) {
        byKey.get(node.parentKey).children.push(node);
      } else {
        node.parentKey = null;
        roots.push(node);
      }
    });

    const finalize = (nodes, prefix, visited) => {
      nodes.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (visited.has(n.key)) {
          n.children = [];
          continue;
        }
        visited.add(n.key);
        n.fullPath = prefix ? (prefix + "/" + n.name) : n.name;
        finalize(n.children, n.fullPath, visited);
        visited.delete(n.key);
      }
    };
    finalize(roots, "", new Set());
    return roots;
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

  const PARENT_ITEM_ICON_SPECS = {
    journalArticle: { glyph: "article", accent: "#3b82f6", label: "Journal Article" },
    book: { glyph: "book", accent: "#2563eb", label: "Book" },
    bookSection: { glyph: "book-section", accent: "#3b82f6", label: "Book Section" },
    dictionaryEntry: { glyph: "book-section", accent: "#3b82f6", label: "Dictionary Entry" },
    encyclopediaArticle: { glyph: "book-section", accent: "#3b82f6", label: "Encyclopedia Article" },
    thesis: { glyph: "thesis", accent: "#8b5cf6", label: "Thesis / Dissertation" },
    conferencePaper: { glyph: "conference", accent: "#0ea5e9", label: "Conference Paper" },
    preprint: { glyph: "preprint", accent: "#a855f7", label: "Preprint" },
    manuscript: { glyph: "preprint", accent: "#a855f7", label: "Manuscript" },
    report: { glyph: "report", accent: "#10b981", label: "Report" },
    standard: { glyph: "report", accent: "#10b981", label: "Standard" },
    document: { glyph: "report", accent: "#64748b", label: "Document" },
    webpage: { glyph: "webpage", accent: "#0284c7", label: "Web Page" },
    blogPost: { glyph: "webpage", accent: "#0284c7", label: "Blog Post" },
    forumPost: { glyph: "webpage", accent: "#0284c7", label: "Forum Post" },
    newspaperArticle: { glyph: "press", accent: "#64748b", label: "Newspaper Article" },
    magazineArticle: { glyph: "press", accent: "#64748b", label: "Magazine Article" },
    videoRecording: { glyph: "video", accent: "#f43f5e", label: "Video Recording" },
    film: { glyph: "video", accent: "#f43f5e", label: "Film" },
    tvBroadcast: { glyph: "video", accent: "#f43f5e", label: "TV Broadcast" },
    presentation: { glyph: "video", accent: "#0ea5e9", label: "Presentation" },
    audioRecording: { glyph: "audio", accent: "#14b8a6", label: "Audio Recording" },
    podcast: { glyph: "audio", accent: "#14b8a6", label: "Podcast" },
    radioBroadcast: { glyph: "audio", accent: "#14b8a6", label: "Radio Broadcast" },
    legalCase: { glyph: "legal", accent: "#d97706", label: "Legal Case" },
    statute: { glyph: "legal", accent: "#d97706", label: "Statute" },
    bill: { glyph: "legal", accent: "#d97706", label: "Bill" },
    patent: { glyph: "legal", accent: "#d97706", label: "Patent" },
    hearing: { glyph: "legal", accent: "#d97706", label: "Hearing" },
    dataset: { glyph: "dataset", accent: "#06b6d4", label: "Dataset" },
    computerProgram: { glyph: "dataset", accent: "#22c55e", label: "Software / Code" },
    artwork: { glyph: "artwork", accent: "#ec4899", label: "Artwork" },
    map: { glyph: "artwork", accent: "#10b981", label: "Map" },
  };

  function resolveZoteroRowIconSpec(target) {
    const t = target && typeof target === "object" ? target : {};
    if (t.rowKind === "annotation" || t.annotationKey || t.annotationType) {
      const color = normalizeHex(t.color || "#FFD400", "#FFD400");
      const nearWhite = isNearWhiteHex(color);
      const annType = String(t.annotationType || "highlight").trim().toLowerCase();
      const glyph = annType === "note"
        ? "ann-note"
        : (annType === "image" || annType === "ink" || annType === "area"
          ? "ann-area"
          : (annType === "underline" ? "ann-underline" : "ann-highlight"));
      const slotDesc = t.slotName ? String(t.slotName) + (t.slotLabel ? " — " + String(t.slotLabel) : "") : "PDF Annotation";
      return {
        category: "annotation",
        glyph,
        annotationType: annType,
        color,
        accent: color,
        isNearWhite: nearWhite,
        label: slotDesc,
      };
    }

    if (t.rowKind === "subitem" || t.subType) {
      if (t.subType === "note") {
        return {
          category: "subitem",
          glyph: "zotero-note",
          accent: "#eab308",
          isVisualBook: false,
          label: "Zotero Child Note",
        };
      }
      const b = t.badge && typeof t.badge === "object" ? t.badge : {};
      const kind = String(b.kind || "").toLowerCase();
      const isVb = Boolean(b.isVisualBook);
      if (kind === "pdf") {
        return {
          category: "subitem",
          glyph: "pdf",
          accent: "#dc2626",
          isVisualBook: isVb,
          label: isVb ? "Visual Book PDF" : "PDF Attachment",
        };
      }
      if (t.subType !== "vault" && (b.isExternalUrl || kind === "url" || kind === "html" || /^(https?|obsidian):\/\//i.test(String(t.openUrl || "")))) {
        return {
          category: "subitem",
          glyph: "web-link",
          accent: "#2563eb",
          isVisualBook: isVb,
          label: kind === "html" ? "Web Snapshot" : (isVb ? "Linked Visual Book" : "Web Link"),
        };
      }
      if (kind === "excal" || kind === "svg") {
        return {
          category: "subitem",
          glyph: "visual-board",
          accent: "#10b981",
          isVisualBook: true,
          label: kind === "svg" ? "SVG Visual Board" : "Excalidraw Visual Book",
        };
      }
      if (kind === "md" || t.isLiteratureNote || t.isExportedNote) {
        return {
          category: "subitem",
          glyph: "vault-md",
          accent: "#8b5cf6",
          isVisualBook: false,
          label: t.isLiteratureNote ? "Obsidian Literature Note" : (t.isExportedNote ? "Exported Zotero Note (.md)" : "Markdown Note"),
        };
      }
      if (kind === "image") {
        return {
          category: "subitem",
          glyph: "image",
          accent: "#0ea5e9",
          isVisualBook: false,
          label: "Image Attachment",
        };
      }
      if (kind === "audio" || kind === "video") {
        return {
          category: "subitem",
          glyph: "media",
          accent: "#ec4899",
          isVisualBook: false,
          label: kind === "audio" ? "Audio Attachment" : "Video Attachment",
        };
      }
      if (kind === "csv") {
        return {
          category: "subitem",
          glyph: "table-doc",
          accent: "#16a34a",
          isVisualBook: false,
          label: "Document / Table Attachment",
        };
      }
      return {
        category: "subitem",
        glyph: "file",
        accent: "#64748b",
        isVisualBook: isVb,
        label: "Attachment",
      };
    }

    const itemKey = String(t.itemType || "").trim();
    const spec = PARENT_ITEM_ICON_SPECS[itemKey];
    if (spec) {
      return {
        category: "parent",
        glyph: spec.glyph,
        accent: spec.accent,
        isVisualBook: false,
        label: spec.label,
      };
    }
    const fb = getItemTypeMeta(itemKey);
    return {
      category: "parent",
      glyph: "article",
      accent: "#64748b",
      isVisualBook: false,
      label: fb.label || "Item",
    };
  }

  function resolveTwirlDisplayColor(rawHex, isLightTheme) {
    const hex = normalizeHex(rawHex || "#FFD400", "#FFD400");
    if (isNearWhiteHex(hex)) {
      return isLightTheme ? "#475569" : "#e2e8f0";
    }
    if (isLightTheme) {
      const rgb = hexToRgb(hex);
      const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
      if (lum > 0.76) return "#b45309";
    }
    return hex;
  }

  function extractAnnSortY(ann) {
    if (!ann || !ann.position) return 0;
    let pos = ann.position;
    if (typeof pos === "string") {
      try { pos = JSON.parse(pos); } catch (_err) { pos = null; }
    }
    if (!pos || typeof pos !== "object") return 0;
    if (typeof pos.sortIndex === "string" && pos.sortIndex) return 0;
    const rects = Array.isArray(pos.rects) ? pos.rects : [];
    if (rects.length && Array.isArray(rects[0]) && rects[0].length >= 4) {
      return Number(rects[0][3]) || Number(rects[0][1]) || 0;
    }
    return 0;
  }

  function organizeItemAnnotationsForDesk(children, annotations) {
    const kids = Array.isArray(children) ? children : [];
    const rawAnns = Array.isArray(annotations) ? annotations.filter(Boolean) : [];
    if (!rawAnns.length) {
      return {
        totalCount: 0,
        dominantColor: "#7E8386",
        colorSummary: "",
        sortedAnnotations: [],
        byAttachmentKey: new Map(),
        unassigned: [],
      };
    }

    const sorted = rawAnns.slice().sort((a, b) => {
      const pa = resolveAnnotationPdfPage(a);
      const pb = resolveAnnotationPdfPage(b);
      if (pa !== pb) return pa - pb;
      const sa = a && a.position && typeof a.position === "object" && a.position.sortIndex ? String(a.position.sortIndex) : "";
      const sb = b && b.position && typeof b.position === "object" && b.position.sortIndex ? String(b.position.sortIndex) : "";
      if (sa && sb && sa !== sb) return sa.localeCompare(sb);
      const ya = extractAnnSortY(a);
      const yb = extractAnnSortY(b);
      if (ya !== yb) return yb - ya;
      return 0;
    });

    const colorCounts = new Map();
    const slotNamesByHex = new Map();
    for (let i = 0; i < sorted.length; i++) {
      const ann = sorted[i];
      const c = normalizeHex(ann.color || "#FFD400", "#FFD400");
      colorCounts.set(c, (colorCounts.get(c) || 0) + 1);
      if (!slotNamesByHex.has(c)) {
        slotNamesByHex.set(c, String(ann.slotName || c));
      }
    }

    let dominantColor = "#FFD400";
    let bestCount = -1;
    colorCounts.forEach((cnt, hex) => {
      if (cnt > bestCount) {
        bestCount = cnt;
        dominantColor = hex;
      }
    });

    const summaryParts = Array.from(colorCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([hex, cnt]) => cnt + " " + (slotNamesByHex.get(hex) || hex));
    if (colorCounts.size > 4) summaryParts.push("+" + (colorCounts.size - 4) + " more");

    const pdfAttKeys = new Set();
    for (let i = 0; i < kids.length; i++) {
      const ch = kids[i];
      if (ch && ch.attachmentKey && ch.badge && ch.badge.kind === "pdf") {
        pdfAttKeys.add(String(ch.attachmentKey).toUpperCase());
      }
    }

    const byAttachmentKey = new Map();
    const unassigned = [];
    for (let i = 0; i < sorted.length; i++) {
      const ann = sorted[i];
      const ak = String(ann.attachmentKey || "").toUpperCase();
      if (ak && pdfAttKeys.has(ak)) {
        if (!byAttachmentKey.has(ak)) byAttachmentKey.set(ak, []);
        byAttachmentKey.get(ak).push(ann);
      } else {
        unassigned.push(ann);
      }
    }

    return {
      totalCount: sorted.length,
      dominantColor,
      colorSummary: summaryParts.join(" · "),
      sortedAnnotations: sorted,
      byAttachmentKey,
      unassigned,
    };
  }

  function buildVisibleDeskSubrows(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const kids = Array.isArray(o.children) ? o.children : [];
    const org = o.organized || organizeItemAnnotationsForDesk(kids, o.annotations || []);
    const mainExp = Boolean(o.mainExpanded);
    const annExp = Boolean(o.annExpanded);
    const maxAnns = Number(o.maxAnnotations) > 0 ? Number(o.maxAnnotations) : 60;
    const collapsedAtts = o.collapsedAttachmentIds && typeof o.collapsedAttachmentIds.has === "function"
      ? o.collapsedAttachmentIds
      : null;

    if (!mainExp && !annExp) return [];

    const primaryPdfChild = kids.find((c) => c && c.badge && c.badge.kind === "pdf") || null;
    const out = [];
    let emittedAnns = 0;
    let hiddenAnns = 0;

    const pushBoundedAnn = (ann, pdfChild) => {
      if (emittedAnns < maxAnns) {
        out.push({
          level: 2,
          kind: "annotation",
          ann,
          pdfChild,
        });
        emittedAnns++;
      } else {
        hiddenAnns++;
      }
    };

    if (mainExp) {
      for (let i = 0; i < kids.length; i++) {
        const ch = kids[i];
        if (!ch) continue;
        const ak = ch.attachmentKey && ch.badge && ch.badge.kind === "pdf"
          ? String(ch.attachmentKey).toUpperCase()
          : "";
        const pdfAnns = ak ? (org.byAttachmentKey.get(ak) || []) : [];
        const attAnnOpen = annExp && pdfAnns.length > 0 && !(collapsedAtts && collapsedAtts.has(ch.id));
        out.push({
          level: 1,
          kind: "child",
          child: ch,
          pdfAnns,
          attAnnOpen,
        });
        if (attAnnOpen) {
          for (let ai = 0; ai < pdfAnns.length; ai++) {
            pushBoundedAnn(pdfAnns[ai], ch);
          }
          if (hiddenAnns > 0) {
            out.push({
              level: 2,
              kind: "annotation-more",
              shownCount: emittedAnns,
              remainingCount: hiddenAnns,
              totalCount: org.totalCount,
            });
            hiddenAnns = 0;
          }
        }
      }
      if (annExp && org.unassigned.length > 0) {
        for (let ui = 0; ui < org.unassigned.length; ui++) {
          pushBoundedAnn(org.unassigned[ui], primaryPdfChild);
        }
        if (hiddenAnns > 0) {
          out.push({
            level: 2,
            kind: "annotation-more",
            shownCount: emittedAnns,
            remainingCount: hiddenAnns,
            totalCount: org.totalCount,
          });
        }
      }
      return out;
    }

    // Independent annotation-only expansion (!mainExp && annExp)
    for (let i = 0; i < kids.length; i++) {
      const ch = kids[i];
      if (!ch || !ch.attachmentKey || !ch.badge || ch.badge.kind !== "pdf") continue;
      const ak = String(ch.attachmentKey).toUpperCase();
      const pdfAnns = org.byAttachmentKey.get(ak) || [];
      for (let ai = 0; ai < pdfAnns.length; ai++) {
        pushBoundedAnn(pdfAnns[ai], ch);
      }
    }
    for (let ui = 0; ui < org.unassigned.length; ui++) {
      pushBoundedAnn(org.unassigned[ui], primaryPdfChild);
    }
    if (hiddenAnns > 0) {
      out.push({
        level: 2,
        kind: "annotation-more",
        shownCount: emittedAnns,
        remainingCount: hiddenAnns,
        totalCount: org.totalCount,
      });
    }
    return out;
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

  function resolveAnnotationPdfPage(annOrHit) {
    if (!annOrHit || typeof annOrHit !== "object") return 1;
    const rawPos = annOrHit.position !== undefined
      ? annOrHit.position
      : (annOrHit.annotationPosition !== undefined
        ? annOrHit.annotationPosition
        : (annOrHit.data && annOrHit.data.annotationPosition !== undefined ? annOrHit.data.annotationPosition : null));
    let posObj = rawPos;
    if (typeof posObj === "string" && posObj.trim()) {
      try { posObj = JSON.parse(posObj); } catch (_err) { posObj = null; }
    }
    if (posObj && typeof posObj === "object" && Number.isInteger(posObj.pageIndex) && posObj.pageIndex >= 0) {
      return posObj.pageIndex + 1;
    }
    const rawLabel = annOrHit.page !== undefined
      ? annOrHit.page
      : (annOrHit.pageLabel !== undefined
        ? annOrHit.pageLabel
        : (annOrHit.annotationPageLabel !== undefined
          ? annOrHit.annotationPageLabel
          : (annOrHit.data && annOrHit.data.annotationPageLabel)));
    const parsed = parseInt(rawLabel, 10);
    return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
  }

  function mapSavedSearchKeysToTopItems(rawKeys, libItems) {
    const keys = Array.isArray(rawKeys)
      ? rawKeys
      : String(rawKeys || "").split(/\r?\n+/);
    const items = Array.isArray(libItems) ? libItems : [];
    const parentByKey = new Map();
    const topKeys = new Set();
    for (let i = 0; i < items.length; i++) {
      const d = unwrapItemData(items[i]);
      if (!d || !d.key) continue;
      const k = String(d.key).trim().toUpperCase();
      if (!k) continue;
      const p = d.parentItem ? String(d.parentItem).trim().toUpperCase() : "";
      if (p) parentByKey.set(k, p);
      if (d.itemType !== "attachment" && d.itemType !== "annotation" && d.itemType !== "note") {
        topKeys.add(k);
      }
    }
    const seen = new Set();
    const out = [];
    for (let i = 0; i < keys.length; i++) {
      let cur = String(keys[i] || "").trim().toUpperCase();
      if (!cur) continue;
      for (let hop = 0; hop < 3; hop++) {
        if (topKeys.has(cur)) break;
        const next = parentByKey.get(cur);
        if (!next || next === cur) break;
        cur = next;
      }
      if (topKeys.has(cur) && !seen.has(cur)) {
        seen.add(cur);
        out.push(cur);
      }
    }
    return out;
  }

  function summarizeSubItemComposition(children) {
    const list = Array.isArray(children) ? children : [];
    let pdf = 0;
    let md = 0;
    let vb = 0;
    let note = 0;
    let other = 0;
    for (let i = 0; i < list.length; i++) {
      const ch = list[i];
      if (!ch || typeof ch !== "object") continue;
      const badge = ch.badge || {};
      if (ch.subType === "note" || badge.kind === "note") {
        note++;
      } else if (badge.isVisualBook || badge.kind === "excal" || badge.kind === "svg") {
        vb++;
      } else if (ch.isLiteratureNote || ch.isExportedNote || badge.kind === "md") {
        md++;
      } else if (badge.kind === "pdf") {
        pdf++;
      } else {
        other++;
      }
    }
    const segments = [];
    if (pdf > 0) segments.push({ kind: "pdf", count: pdf, short: pdf > 1 ? (pdf + " PDF") : "PDF", long: pdf + (pdf === 1 ? " PDF" : " PDFs"), tone: "is-pdf" });
    if (md > 0) segments.push({ kind: "md", count: md, short: md > 1 ? (md + " MD") : "MD", long: md + (md === 1 ? " Vault Note" : " Vault Notes"), tone: "is-md" });
    if (vb > 0) segments.push({ kind: "vb", count: vb, short: vb > 1 ? (vb + " VB") : "VB", long: vb + (vb === 1 ? " Visual Book" : " Visual Books"), tone: "is-vb" });
    if (note > 0) segments.push({ kind: "note", count: note, short: note > 1 ? (note + " Notes") : "Note", long: note + (note === 1 ? " Zotero Note" : " Zotero Notes"), tone: "is-note" });
    if (other > 0) segments.push({ kind: "other", count: other, short: other > 1 ? (other + " Files") : "Link", long: other + (other === 1 ? " Attachment/Link" : " Attachments/Links"), tone: "is-other" });
    return {
      total: list.length,
      counts: { pdf, md, vb, note, other },
      segments,
      summaryText: segments.map((s) => s.long).join(" · "),
    };
  }

  function foldSearchDiacritics(str) {
    const raw = String(str == null ? "" : str);
    if (!raw) return "";
    return raw
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/ß/g, "ss")
      .replace(/ẞ/g, "ss")
      .replace(/[æÆ]/g, "ae")
      .replace(/[œŒ]/g, "oe")
      .replace(/[øØ]/g, "o")
      .replace(/[łŁ]/g, "l")
      .replace(/[đĐ]/g, "d")
      .toLowerCase();
  }

  const Z11_SEARCH_FIELD_ALIASES = {
    by: "creator",
    author: "creator",
    authors: "creator",
    creator: "creator",
    creators: "creator",
    title: "title",
    year: "year",
    date: "year",
    orig: "originalDate",
    origdate: "originalDate",
    originaldate: "originalDate",
    tag: "tag",
    tags: "tag",
    type: "type",
    kind: "type",
    itemtype: "type",
    venue: "venue",
    pub: "venue",
    journal: "venue",
    publisher: "venue",
    doi: "doi",
    citekey: "citekey",
    key: "citekey",
    collection: "collection",
    col: "collection",
    in: "collection",
    added: "added",
    modified: "modified",
    has: "has",
    is: "is",
  };

  function parseZotero11QuickSearch(query) {
    const raw = String(query == null ? "" : query).trim();
    if (!raw) {
      return { raw: "", hasOperators: false, clauses: [] };
    }
    const tokens = [];
    let i = 0;
    const n = raw.length;
    while (i < n) {
      while (i < n && /\s/.test(raw[i])) i++;
      if (i >= n) break;
      let neg = false;
      if (raw[i] === "-" && i + 1 < n && !/\s/.test(raw[i + 1])) {
        neg = true;
        i++;
      }
      if (raw[i] === '"' || raw[i] === "“") {
        const endCh = raw[i] === "“" ? "”" : '"';
        i++;
        const start = i;
        while (i < n && raw[i] !== endCh) i++;
        const phrase = raw.slice(start, i).trim();
        if (i < n && raw[i] === endCh) i++;
        if (phrase) tokens.push({ negated: neg, field: "text", value: phrase, quoted: true });
        continue;
      }
      const start = i;
      let inQuote = false;
      let quoteEnd = '"';
      while (i < n) {
        const ch = raw[i];
        if (!inQuote && /\s/.test(ch)) break;
        if (!inQuote && (ch === '"' || ch === "“")) {
          inQuote = true;
          quoteEnd = ch === "“" ? "”" : '"';
        } else if (inQuote && ch === quoteEnd) {
          inQuote = false;
        }
        i++;
      }
      const piece = raw.slice(start, i);
      if (!piece) continue;
      if (piece[0] === "#" && piece.length > 1) {
        const tv = piece.slice(1).replace(/^["“]|["”]$/g, "").trim();
        if (tv) tokens.push({ negated: neg, field: "tag", value: tv, quoted: false, isOp: true });
        continue;
      }
      if (piece[0] === "@" && piece.length > 1) {
        const cv = piece.slice(1).replace(/^["“]|["”]$/g, "").trim();
        if (cv) tokens.push({ negated: neg, field: "citekey", value: cv, quoted: false, isOp: true });
        continue;
      }
      const colonIdx = piece.indexOf(":");
      if (colonIdx > 0) {
        const prefixLow = piece.slice(0, colonIdx).toLowerCase();
        const mappedField = Z11_SEARCH_FIELD_ALIASES[prefixLow];
        const rawVal = piece.slice(colonIdx + 1).replace(/^["“]|["”]$/g, "").trim();
        if (mappedField && rawVal) {
          tokens.push({ negated: neg, field: mappedField, value: rawVal, quoted: false, isOp: true });
          continue;
        }
      }
      tokens.push({ negated: neg, field: "text", value: piece.replace(/^["“]|["”]$/g, ""), quoted: false, isOp: neg });
    }
    const hasOperators = tokens.some((t) => Boolean(t.isOp || t.quoted));
    return { raw, hasOperators, clauses: tokens };
  }

  function matchZotero11YearClause(row, valRaw) {
    const val = foldSearchDiacritics(valRaw).trim();
    if (!val) return true;
    const parsed = parseExtendedZoteroDate(row.date || row.year || "");
    const dispFold = foldSearchDiacritics(parsed.display || row.year || row.date || "");
    if (val === "bce" || val === "bc") return parsed.isBce;
    if (val === "nd" || val === "n.d.") return !parsed.hasYear && !dispFold;
    const cmpM = /^(>=|<=|>|<)\s*(-?\d{1,4})(bce|bc)?$/.exec(val);
    if (cmpM) {
      if (!parsed.hasYear) return false;
      let target = parseInt(cmpM[2], 10);
      if (cmpM[3] && target > 0) target = -target;
      const sy = parsed.sortYear;
      if (cmpM[1] === ">=") return sy >= target;
      if (cmpM[1] === "<=") return sy <= target;
      if (cmpM[1] === ">") return sy > target;
      if (cmpM[1] === "<") return sy < target;
    }
    const rngM = /^(-?\d{1,4})\s*(?:\.\.|[–\-])\s*(-?\d{1,4})$/.exec(val);
    if (rngM) {
      if (!parsed.hasYear) return false;
      const lo = Math.min(parseInt(rngM[1], 10), parseInt(rngM[2], 10));
      const hi = Math.max(parseInt(rngM[1], 10), parseInt(rngM[2], 10));
      if (parsed.years && parsed.years.length >= 2) {
        return parsed.years[1] >= lo && parsed.years[0] <= hi;
      }
      return parsed.sortYear >= lo && parsed.sortYear <= hi;
    }
    const exactNumM = /^(-?\d{1,4})(bce|bc)?$/.exec(val);
    if (exactNumM) {
      let target = parseInt(exactNumM[1], 10);
      if (exactNumM[2] && target > 0) target = -target;
      if (parsed.hasYear) {
        if (parsed.years && parsed.years.length >= 2) {
          return target >= parsed.years[0] && target <= parsed.years[1];
        }
        if (parsed.sortYear === target) return true;
      }
    }
    return dispFold.indexOf(val) !== -1;
  }

  function matchZotero11SingleClause(row, clause, getHayFolded) {
    const valFold = foldSearchDiacritics(clause.value);
    if (!valFold) return true;
    const field = clause.field;
    if (field === "text") {
      return getHayFolded().indexOf(valFold) !== -1;
    }
    if (field === "creator") {
      const rawCr = Array.isArray(row.rawCreators)
        ? row.rawCreators.map((c) => [c && c.lastName, c && c.firstName, c && c.name].filter(Boolean).join(" ")).join(" ")
        : "";
      return foldSearchDiacritics((row.creators || "") + " " + rawCr).indexOf(valFold) !== -1;
    }
    if (field === "title") {
      return foldSearchDiacritics((row.title || "") + " " + (row.displayLabel || "")).indexOf(valFold) !== -1;
    }
    if (field === "year") {
      return matchZotero11YearClause(row, clause.value);
    }
    if (field === "originalDate") {
      const od = row.originalDate || extractOriginalDate(row);
      return foldSearchDiacritics(od).indexOf(valFold) !== -1;
    }
    if (field === "tag") {
      const tags = Array.isArray(row.tags) ? row.tags : [];
      return tags.some((t) => foldSearchDiacritics(t).indexOf(valFold) !== -1);
    }
    if (field === "type") {
      const it = foldSearchDiacritics(row.itemType || "");
      const meta = getItemTypeMeta(row.itemType);
      const lbl = foldSearchDiacritics((meta && meta.label) || "");
      if (valFold === "article") return it.indexOf("article") !== -1;
      if (valFold === "chapter" || valFold === "section") return it === "booksection" || lbl.indexOf("chapter") !== -1;
      if (valFold === "conf" || valFold === "conference") return it === "conferencepaper";
      return it.indexOf(valFold) !== -1 || lbl.indexOf(valFold) !== -1;
    }
    if (field === "venue") {
      return foldSearchDiacritics([row.publicationTitle, row.journalAbbreviation, row.publisher].filter(Boolean).join(" ")).indexOf(valFold) !== -1;
    }
    if (field === "doi") {
      return foldSearchDiacritics(row.doi || "").indexOf(valFold) !== -1;
    }
    if (field === "citekey") {
      return foldSearchDiacritics((row.citekey || "") + " " + (row.key || "")).indexOf(valFold) !== -1;
    }
    if (field === "collection") {
      const cols = Array.isArray(row.collectionNames) ? row.collectionNames.join(" ") : (row.collectionLabel || "");
      return foldSearchDiacritics(cols).indexOf(valFold) !== -1;
    }
    if (field === "added") {
      return foldSearchDiacritics(row.dateAdded || "").indexOf(valFold) !== -1;
    }
    if (field === "modified") {
      return foldSearchDiacritics(row.dateModified || "").indexOf(valFold) !== -1;
    }
    if (field === "has") {
      if (valFold === "pdf") return Boolean(row.hasPdf);
      if (valFold === "file" || valFold === "files" || valFold === "att" || valFold === "attachment") return (Number(row.attachmentCount) || 0) > 0 || Boolean(row.hasPdf);
      if (valFold === "note" || valFold === "notes") return (Number(row.noteCount || row.childNoteCount) || 0) > 0;
      if (valFold === "litnote" || valFold === "md") return Boolean(row.notePath || row.status === "synced" || row.status === "pending");
      if (valFold === "ann" || valFold === "anns" || valFold === "highlight" || valFold === "highlights" || valFold === "annotations") return (Number(row.annotationCount) || 0) > 0;
      if (valFold === "doi") return Boolean(row.doi && String(row.doi).trim());
      if (valFold === "abstract") return Boolean(row.abstractNote && String(row.abstractNote).trim());
      if (valFold === "vb" || valFold === "visualbook") return Boolean((row.suiteSignals && row.suiteSignals.hasVisualBook) || row.excalPath || row.svgPath);
      if (valFold === "orig" || valFold === "origdate" || valFold === "originaldate") return Boolean(row.originalDate || extractOriginalDate(row));
      return false;
    }
    if (field === "is") {
      if (valFold === "retracted") {
        return Boolean(
          row.retracted ||
          row.isRetracted ||
          /\bretract(?:ed|ion)\b|expression\s+of\s+concern/i.test(String(row.extra || "")) ||
          (Array.isArray(row.tags) && row.tags.some((t) => /retract|expression-of-concern/i.test(String(t || ""))))
        );
      }
      if (valFold === "synced") return row.status === "synced";
      if (valFold === "pending" || valFold === "delta") return row.status === "pending";
      if (valFold === "missing" || valFold === "unimported") return row.status === "missing";
      if (valFold === "unfiled") return !Array.isArray(row.collectionKeys) || row.collectionKeys.length === 0;
      if (valFold === "recent") return Boolean(row.lastReadAt);
      if (valFold === "edited" || valFold === "local") return Boolean(row.hasLocalEdits);
      return false;
    }
    return getHayFolded().indexOf(valFold) !== -1;
  }

  function filterLibraryRows(rows, filters) {
    const list = Array.isArray(rows) ? rows : [];
    const f = filters && typeof filters === "object" ? filters : {};
    const libScope = f.libraryScope || "all";
    const colKey = f.collectionKey ? String(f.collectionKey).trim().toUpperCase() : null;
    const colSet = f.collectionKeySet && typeof f.collectionKeySet.has === "function" ? f.collectionKeySet : null;
    const allowedIds = f.allowedIds && typeof f.allowedIds.has === "function" ? f.allowedIds : null;
    const vScope = f.virtualScope || null;
    const tagLower = f.tag ? String(f.tag).trim().toLowerCase() : null;
    const rawQuery = f.query ? String(f.query).trim() : "";
    const qFolded = rawQuery ? foldSearchDiacritics(rawQuery) : "";
    const parsedQuery = rawQuery ? parseZotero11QuickSearch(rawQuery) : null;

    return list.filter((r) => {
      if (!r) return false;
      if (libScope !== "all" && r.libraryScope !== libScope) return false;
      if (allowedIds && !allowedIds.has(r.id)) return false;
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
      } else if (vScope === "recently-read") {
        if (!r.lastReadAt) return false;
      } else if (vScope === "local-edits") {
        if (!r.hasLocalEdits) return false;
      } else if (vScope === "retracted") {
        const isRet = Boolean(
          r.retracted ||
          r.isRetracted ||
          /\bretract(?:ed|ion)\b|expression\s+of\s+concern/i.test(String(r.extra || "")) ||
          (Array.isArray(r.tags) && r.tags.some((t) => /retract|expression-of-concern/i.test(String(t || ""))))
        );
        if (!isRet) return false;
      } else if (vScope === "saved-search" || vScope === "publications" || vScope === "duplicates") {
        if (!allowedIds) return false;
      }
      if (tagLower) {
        const rTags = Array.isArray(r.tags) ? r.tags : [];
        if (!rTags.some((t) => String(t || "").trim().toLowerCase() === tagLower)) return false;
      }
      if (f.tags) {
        const reqList =
          Array.isArray(f.tags)
            ? f.tags
            : f.tags && typeof f.tags[Symbol.iterator] === "function" && typeof f.tags !== "string"
            ? Array.from(f.tags)
            : [];
        const exactCase = Boolean(f.tagCaseSensitive);
        const cleanReq = reqList
          .map((x) => {
            const s = String(x || "").trim();
            return exactCase ? s : s.toLowerCase();
          })
          .filter(Boolean);
        if (cleanReq.length) {
          const rTagSet = new Set(
            (Array.isArray(r.tags) ? r.tags : [])
              .map((t) => {
                const s = String(t || "").trim();
                return exactCase ? s : s.toLowerCase();
              })
              .filter(Boolean)
          );
          if (f.tagMatchMode === "any") {
            if (!cleanReq.some((need) => rTagSet.has(need))) return false;
          } else {
            for (let ti = 0; ti < cleanReq.length; ti++) {
              if (!rTagSet.has(cleanReq[ti])) return false;
            }
          }
        }
      }
      if (rawQuery) {
        const scopeMode = String(f.searchScope || "fields-tags").toLowerCase();
        let cachedHayFolded = null;
        const getHayFolded = () => {
          if (cachedHayFolded !== null) return cachedHayFolded;
          let hay = "";
          if (scopeMode === "tcy") {
            hay = [
              r.title || "",
              r.displayLabel || "",
              r.creators || "",
              r.year || "",
              r.date || "",
              r.originalDate || "",
              r.citekey || "",
            ].join(" ");
          } else if (scopeMode === "everything") {
            const tagText = Array.isArray(r.tags) ? r.tags.join(" ") : "";
            const childText = Array.isArray(r.children)
              ? r.children.map((c) => [c && c.label, c && c.filename, c && c.fullText].filter(Boolean).join(" ")).join(" ")
              : "";
            const extraFnText = typeof f.extraSearchTextForRow === "function" ? String(f.extraSearchTextForRow(r) || "") : "";
            hay = [
              r.title || "",
              r.displayLabel || "",
              r.creators || "",
              r.year || "",
              r.date || "",
              r.originalDate || "",
              r.citekey || "",
              r.doi || "",
              r.publicationTitle || "",
              r.journalAbbreviation || "",
              r.publisher || "",
              r.collectionLabel || "",
              tagText,
              r.libraryName || "",
              r.abstractNote || "",
              r.extra || "",
              r.url || "",
              childText,
              r._everythingText || "",
              extraFnText,
            ].join(" ");
          } else {
            const tagText = Array.isArray(r.tags) ? r.tags.join(" ") : "";
            hay = [
              r.title || "",
              r.displayLabel || "",
              r.creators || "",
              r.year || "",
              r.date || "",
              r.originalDate || "",
              r.citekey || "",
              r.doi || "",
              r.publicationTitle || "",
              r.journalAbbreviation || "",
              r.publisher || "",
              r.collectionLabel || "",
              tagText,
              r.libraryName || "",
              r.url || "",
            ].join(" ");
          }
          cachedHayFolded = foldSearchDiacritics(hay);
          return cachedHayFolded;
        };

        if (parsedQuery && (parsedQuery.hasOperators || parsedQuery.clauses.length > 1)) {
          for (let ci = 0; ci < parsedQuery.clauses.length; ci++) {
            const cl = parsedQuery.clauses[ci];
            const matched = matchZotero11SingleClause(r, cl, getHayFolded);
            if (cl.negated ? matched : !matched) return false;
          }
        } else if (getHayFolded().indexOf(qFolded) === -1) {
          return false;
        }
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
        const pa = parseExtendedZoteroDate((a && (a.date || a.year)) || "");
        const pb = parseExtendedZoteroDate((b && (b.date || b.year)) || "");
        if (pa.hasYear && pb.hasYear) {
          cmp = pa.sortYear - pb.sortYear;
        } else if (pa.hasYear !== pb.hasYear) {
          cmp = pa.hasYear ? 1 : -1;
        } else {
          cmp = String(pa.display || "").localeCompare(String(pb.display || ""));
        }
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
      } else if (col === "lastRead") {
        const ta = a && a.lastReadAt ? Date.parse(String(a.lastReadAt)) || 0 : 0;
        const tb = b && b.lastReadAt ? Date.parse(String(b.lastReadAt)) || 0 : 0;
        cmp = ta - tb;
      } else if (col === "suite") {
        cmp = (Number(a && a.suiteRank) || 0) - (Number(b && b.suiteRank) || 0);
      } else if (col === "creators") {
        cmp = String((a && a.creators) || "").localeCompare(String((b && b.creators) || ""), undefined, { sensitivity: "base" });
      } else if (col === "publisher") {
        cmp = String((a && a.publisher) || "").localeCompare(String((b && b.publisher) || ""), undefined, { sensitivity: "base" });
      } else if (col === "doi") {
        cmp = String((a && a.doi) || "").localeCompare(String((b && b.doi) || ""), undefined, { sensitivity: "base" });
      } else if (col === "journalAbbreviation") {
        cmp = String((a && a.journalAbbreviation) || "").localeCompare(String((b && b.journalAbbreviation) || ""), undefined, { sensitivity: "base" });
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
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&mdash;/gi, "—")
      .replace(/&ndash;/gi, "–")
      .replace(/&lsquo;/gi, "‘")
      .replace(/&rsquo;/gi, "’")
      .replace(/&ldquo;/gi, "“")
      .replace(/&rdquo;/gi, "”")
      .replace(/&hellip;/gi, "…")
      .replace(/&#x([0-9a-fA-F]+);/g, (_m, h) => {
        const code = parseInt(h, 16);
        return Number.isFinite(code) && code >= 32 && code <= 1114111 ? String.fromCodePoint(code) : "";
      })
      .replace(/&#(\d+);/g, (_m, n) => {
        const code = Number(n);
        return Number.isFinite(code) && code >= 32 && code <= 1114111 ? String.fromCodePoint(code) : "";
      })
      .replace(/&amp;/gi, "&");
  }

  function stripNoteHtmlToText(htmlNote) {
    const raw = String(htmlNote || "");
    if (!raw) return "";
    const withoutBlocks = raw
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
    const withBreaks = withoutBlocks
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

  function normalizePdfTypography(raw) {
    return String(raw || "")
      .replace(/\u00AD/g, "")
      .replace(/\uFB00/g, "ff")
      .replace(/\uFB01/g, "fi")
      .replace(/\uFB02/g, "fl")
      .replace(/\uFB03/g, "ffi")
      .replace(/\uFB04/g, "ffl")
      .replace(/[\uFB05\uFB06]/g, "st")
      .replace(/([A-Za-z]{2,})-\s*\r?\n\s*([a-z])/g, "$1$2");
  }

  function cleanAnnotationText(raw, opts) {
    const collapse = Boolean(opts && opts.collapseNewlines);
    const s = normalizePdfTypography(raw);
    if (!s) return "";
    if (s.indexOf("<") === -1 && s.indexOf("&") === -1) {
      return collapse
        ? s.replace(/\r?\n+/g, " ").replace(/[ \t]{2,}/g, " ").trim()
        : s.replace(/\r\n?/g, "\n").replace(/[ \t]{2,}/g, " ").trim();
    }
    const stripped = s
      .replace(/<\s*br\s*\/?>/gi, collapse ? " " : "\n")
      .replace(/<\s*\/\s*(p|div|li|h[1-6]|blockquote)\s*>/gi, collapse ? " " : "\n")
      .replace(/<\/?(?:b|i|u|em|strong|span|mark|sub|sup|code|small|a|p|div|li|ul|ol|h[1-6]|blockquote|font|s|strike|del|ins)\b[^>]*>/gi, "");
    const decoded = normalizePdfTypography(decodeBasicEntities(stripped));
    return collapse
      ? decoded.replace(/\r?\n+/g, " ").replace(/[ \t]{2,}/g, " ").trim()
      : decoded.replace(/\r\n?/g, "\n").replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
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
    const extMatch = /\.([a-z0-9]{1,8})(?:[?#]|$)/i.exec(fname);
    const extLow = extMatch ? extMatch[1].toLowerCase() : "";
    const extUp = extLow ? extLow.toUpperCase().slice(0, 6) : "";

    if (linkMode === "linked_url") {
      if (combined.indexOf("excalidraw") !== -1) {
        return { kind: "excal", label: "EXCAL", cls: "is-type-excal", isVisualBook: true, isExternalUrl: true, canLightbox: null };
      }
      return { kind: "url", label: "URL", cls: "is-type-html", isVisualBook: isVisualBookAttachment(a), isExternalUrl: true, canLightbox: null };
    }
    if (ct === "application/pdf" || extLow === "pdf") {
      return { kind: "pdf", label: "PDF", cls: "is-type-pdf", isVisualBook: isVisualBookAttachment(a), isExternalUrl: false, canLightbox: "pdf" };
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

  // ── In-Tab PDF Reader & 9-Slot Highlighter Helpers (v1.5.0) ──────────────

  function roundPdf2(n) {
    return Math.round(Number(n) * 100) / 100;
  }

  function mergeClientRectsToPdfRects(domRects, pageBox, convertToPdfPointFn) {
    const list = domRects ? Array.from(domRects) : [];
    if (!list.length || !pageBox || typeof convertToPdfPointFn !== "function") return [];
    const pbLeft = Number(pageBox.left);
    const pbTop = Number(pageBox.top);
    const pbRight = Number(pageBox.right != null ? pageBox.right : (pbLeft + Number(pageBox.width || 0)));
    const pbBottom = Number(pageBox.bottom != null ? pageBox.bottom : (pbTop + Number(pageBox.height || 0)));
    const hasBounds = Number.isFinite(pbRight) && Number.isFinite(pbBottom) && pbRight > pbLeft && pbBottom > pbTop;
    const converted = [];
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      if (!r || Number(r.width) < 1 || Number(r.height) < 1) continue;
      let rLeft = Number(r.left);
      let rTop = Number(r.top);
      let rRight = Number(r.right);
      let rBottom = Number(r.bottom);
      if (hasBounds) {
        if (rRight <= pbLeft + 0.5 || rLeft >= pbRight - 0.5 || rBottom <= pbTop + 0.5 || rTop >= pbBottom - 0.5) {
          continue;
        }
        rLeft = Math.max(pbLeft, rLeft);
        rTop = Math.max(pbTop, rTop);
        rRight = Math.min(pbRight, rRight);
        rBottom = Math.min(pbBottom, rBottom);
        if (rRight - rLeft < 1 || rBottom - rTop < 1) continue;
      }
      const xA = rLeft - pbLeft;
      const yA = rTop - pbTop;
      const xB = rRight - pbLeft;
      const yB = rBottom - pbTop;
      const p1 = convertToPdfPointFn(xA, yA);
      const p2 = convertToPdfPointFn(xB, yB);
      if (!Array.isArray(p1) || !Array.isArray(p2) || p1.length < 2 || p2.length < 2) continue;
      const x1 = Math.min(Number(p1[0]), Number(p2[0]));
      const y1 = Math.min(Number(p1[1]), Number(p2[1]));
      const x2 = Math.max(Number(p1[0]), Number(p2[0]));
      const y2 = Math.max(Number(p1[1]), Number(p2[1]));
      if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) continue;
      if (x2 - x1 < 0.5 || y2 - y1 < 0.5) continue;
      converted.push([x1, y1, x2, y2]);
    }
    if (!converted.length) return [];

    // Sort top-to-bottom (descending PDF y2), then left-to-right (ascending x1).
    converted.sort((a, b) => (Math.abs(b[3] - a[3]) > 2 ? b[3] - a[3] : a[0] - b[0]));

    const merged = [];
    for (let i = 0; i < converted.length; i++) {
      const cur = converted[i];
      let absorbed = false;
      for (let j = merged.length - 1; j >= 0; j--) {
        const prev = merged[j];
        const overlapY = Math.min(prev[3], cur[3]) - Math.max(prev[1], cur[1]);
        const minH = Math.max(0.1, Math.min(prev[3] - prev[1], cur[3] - cur[1]));
        const gapX = Math.max(cur[0] - prev[2], prev[0] - cur[2]);
        if (overlapY >= minH * 0.5 && gapX <= 6) {
          prev[0] = Math.min(prev[0], cur[0]);
          prev[1] = Math.min(prev[1], cur[1]);
          prev[2] = Math.max(prev[2], cur[2]);
          prev[3] = Math.max(prev[3], cur[3]);
          absorbed = true;
          break;
        }
      }
      if (!absorbed) merged.push(cur.slice());
    }

    merged.sort((a, b) => (Math.abs(b[3] - a[3]) > 2 ? b[3] - a[3] : a[0] - b[0]));
    return merged.map((r) => [roundPdf2(r[0]), roundPdf2(r[1]), roundPdf2(r[2]), roundPdf2(r[3])]);
  }

  function formatAnnotationQuoteMarkdown(hit) {
    const h = hit && typeof hit === "object" ? hit : {};
    const label = String(h.authorYear || h.citekey || "Source").trim() || "Source";
    const pageStr = String(h.pageLabel || "").trim();
    const cite = "(" + label + (pageStr ? ", p. " + pageStr : "") + ")";
    const dot = formatSlotDotHtml(h.color || "#FFD400");
    const link = h.zoteroUri ? " [" + (pageStr ? "p. " + pageStr : "Open PDF") + "](" + h.zoteroUri + ")" : "";
    const cleanQuote = cleanAnnotationText(h.text || h.comment || "").replace(/\r?\n+/g, " ").replace(/[ \t]{2,}/g, " ").trim();
    const cleanComment = h.text && h.comment ? cleanAnnotationText(h.comment).replace(/\r?\n+/g, " ").replace(/[ \t]{2,}/g, " ").trim() : "";
    let md = "> " + dot + " “" + cleanQuote + "” — " + cite + link + "\n";
    if (h.includeComment && cleanComment) {
      md += "> *Note:* " + cleanComment + "\n";
    }
    return md;
  }

  // ── Pure-JS 2-Page Interactive Sandbox Demo PDF (PDF 1.4, Selectable Text) ─

  function escapePdfLiteralText(s) {
    return String(s || "")
      .replace(/\\/g, "\\\\")
      .replace(/\(/g, "\\(")
      .replace(/\)/g, "\\)")
      .replace(/[^\x20-\x7E]/g, " ");
  }

  function buildSandboxDemoPdfBytes() {
    const page1Lines = [
      { font: "F2", size: 16, y: 734, text: "Perceptual Verisimilitude & Archival Provenance in Digital Editions" },
      { font: "F1", size: 10, y: 714, text: "Aporia Atelier Interactive PDF Sandbox (CC-BY 4.0)  |  2 Pages  |  Offline Demo" },
      { font: "F2", size: 12, y: 682, text: "1. Core Theoretical Argument" },
      { font: "F1", size: 11, y: 662, text: "Collectors evaluate unfamiliar digital editions through two interacting signals: unbroken" },
      { font: "F1", size: 11, y: 646, text: "custodial provenance records and immediate perceptual verisimilitude in exhibition contexts." },
      { font: "F1", size: 11, y: 630, text: "Cryptographic hashes verify ledger continuity, yet institutional framing still anchors trust." },
      { font: "F2", size: 12, y: 594, text: "2. Empirical Findings from Multi-Site Interviews" },
      { font: "F1", size: 11, y: 574, text: "Across 34 studio and curatorial interviews, participants described an authenticity aporia" },
      { font: "F1", size: 11, y: 558, text: "whenever technical verification appeared detached from documented curatorial stewardship." },
      { font: "F1", size: 11, y: 542, text: "Pairing peer-reviewed curatorial commentary with transparent lineage bridged that gap." },
      { font: "F2", size: 12, y: 506, text: "3. Try Every Zotero Desk PDF Tool Right Here" },
      { font: "F1", size: 11, y: 486, text: "- Drag-select any sentence and press Alt+1..9 to highlight directly in a Taxonomy color slot." },
      { font: "F1", size: 11, y: 470, text: "- Click any existing highlight to recolor, toggle Underline, comment, or drag into a note." },
      { font: "F1", size: 11, y: 454, text: "- Right-click selected text for color menus, press Alt+4 for Area Crop, or Ctrl+F to search." },
      { font: "F1", size: 10, y: 72, text: "Sandbox Demo Page 1 of 2  --  Safe to highlight, annotate, crop, and delete." },
    ];
    const page2Lines = [
      { font: "F2", size: 14, y: 734, text: "4. Methodology, Coding Protocol & Open Questions" },
      { font: "F1", size: 11, y: 706, text: "Transcripts were coded in two iterative passes using a nine-slot semantic taxonomy palette." },
      { font: "F1", size: 11, y: 690, text: "Inter-rater agreement exceeded Cohen kappa 0.84 after harmonizing boundary definitions." },
      { font: "F2", size: 12, y: 654, text: "5. Boundary Conditions & Future Research" },
      { font: "F1", size: 11, y: 634, text: "Longitudinal museum studies tracking visitor trust across multi-year displays remain scarce." },
      { font: "F1", size: 11, y: 618, text: "Future inquiries should test whether participatory provenance cards sustain archival rigor." },
      { font: "F1", size: 10, y: 72, text: "Sandbox Demo Page 2 of 2  --  Click Clear Demo in the top banner to remove." },
    ];

    const buildStream = (lines) => {
      const ops = ["BT"];
      for (let i = 0; i < lines.length; i++) {
        const ln = lines[i];
        ops.push("/" + ln.font + " " + ln.size + " Tf");
        ops.push("1 0 0 1 56 " + ln.y + " Tm");
        ops.push("(" + escapePdfLiteralText(ln.text) + ") Tj");
      }
      ops.push("ET");
      return ops.join("\n") + "\n";
    };

    const s1 = buildStream(page1Lines);
    const s2 = buildStream(page2Lines);
    const objects = [
      "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
      "2 0 obj\n<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>\nendobj\n",
      "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 7 0 R >>\nendobj\n",
      "4 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 8 0 R >>\nendobj\n",
      "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
      "6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n",
      "7 0 obj\n<< /Length " + s1.length + " >>\nstream\n" + s1 + "endstream\nendobj\n",
      "8 0 obj\n<< /Length " + s2.length + " >>\nstream\n" + s2 + "endstream\nendobj\n",
    ];

    let out = "%PDF-1.4\n";
    const offsets = [0];
    for (let i = 0; i < objects.length; i++) {
      offsets.push(out.length);
      out += objects[i];
    }
    const xrefPos = out.length;
    out += "xref\n0 " + (objects.length + 1) + "\n";
    out += "0000000000 65535 f \n";
    for (let i = 1; i <= objects.length; i++) {
      out += String(offsets[i]).padStart(10, "0") + " 00000 n \n";
    }
    out += "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xrefPos + "\n%%EOF\n";

    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
    return bytes;
  }

  function buildSandboxDemoAnnotations(slots) {
    const palette = normalizePaletteSlots(slots);
    const c1 = (palette[0] && palette[0].hex) || "#FFD400";
    const c4 = (palette[3] && palette[3].hex) || "#5FB236";
    const c6 = (palette[5] && palette[5].hex) || "#A28AE5";
    return [
      buildReaderAnnotationRecord({
        key: "DEMOHL01",
        annotationType: "highlight",
        color: c1,
        pageIndex: 0,
        pageLabel: "1",
        pageHeightPdf: 792,
        rects: [[56, 658, 512, 673], [56, 642, 520, 657]],
        text: "Collectors evaluate unfamiliar digital editions through two interacting signals: unbroken custodial provenance records and immediate perceptual verisimilitude in exhibition contexts.",
        comment: "Core claim — click this highlight to try inline recoloring, commenting, or dragging into a note.",
        tags: [{ tag: "demo" }, { tag: "provenance" }],
      }, palette),
      buildReaderAnnotationRecord({
        key: "DEMOHL02",
        annotationType: "highlight",
        color: c4,
        pageIndex: 0,
        pageLabel: "1",
        pageHeightPdf: 792,
        rects: [[56, 570, 504, 585], [56, 554, 496, 569]],
        text: "Across 34 studio and curatorial interviews, participants described an authenticity aporia whenever technical verification appeared detached from documented curatorial stewardship.",
        comment: "Empirical finding — try Alt+1..9 on any new text selection!",
        tags: [{ tag: "demo" }, { tag: "aporia" }],
      }, palette),
      buildReaderAnnotationRecord({
        key: "DEMOHL03",
        annotationType: "underline",
        color: c6,
        pageIndex: 1,
        pageLabel: "2",
        pageHeightPdf: 792,
        rects: [[56, 702, 514, 717], [56, 686, 488, 701]],
        text: "Transcripts were coded in two iterative passes using a nine-slot semantic taxonomy palette. Inter-rater agreement exceeded Cohen kappa 0.84 after harmonizing boundary definitions.",
        comment: "Methods highlight (Underline style) on Page 2.",
        tags: [{ tag: "demo" }, { tag: "methodology" }],
      }, palette),
    ];
  }

  function formatHighlightSortIndex(pageIndex, yTopPdf, pageHeightPdf) {
    const pg = Math.max(0, Math.floor(Number(pageIndex) || 0));
    const pgH = Number(pageHeightPdf) || 792;
    const yTop = Number(yTopPdf);
    const offset = Number.isFinite(yTop) ? Math.max(0, Math.round((pgH - yTop) * 10)) : 0;
    return String(pg).padStart(5, "0") + "|" + String(offset).padStart(6, "0") + "|00000";
  }

  function generateLocalAnnKey() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let out = "LOC";
    for (let i = 0; i < 5; i++) {
      out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return out;
  }

  function buildReaderAnnotationRecord(opts, slots) {
    const o = opts && typeof opts === "object" ? opts : {};
    const palette = normalizePaletteSlots(slots);
    const key = String(o.key || generateLocalAnnKey()).trim().toUpperCase();
    const attKey = String(o.attachmentKey || "").trim().toUpperCase();
    const rawType = String(o.annotationType || "highlight").toLowerCase();
    const annType = rawType === "underline" ? "underline" : rawType === "image" ? "image" : rawType === "note" ? "note" : "highlight";
    const normHex = normalizeHex(o.color || o.annotationColor || "#FFD400", "#FFD400");
    const snap = snapColorToSlot(normHex, palette);
    const pageIndex = Math.max(0, Number.isInteger(o.pageIndex) ? o.pageIndex : (Math.max(1, parseInt(o.pageLabel, 10) || 1) - 1));
    const rects = Array.isArray(o.rects) ? o.rects : [];
    const yTop = rects.length && Array.isArray(rects[0]) ? Number(rects[0][3]) : 0;
    const sortIndex = o.annotationSortIndex || formatHighlightSortIndex(pageIndex, yTop, o.pageHeightPdf || 792);
    const tags = Array.isArray(o.tags) && o.tags.length ? o.tags.slice() : [{ tag: "zotero-desk" }];
    return {
      key,
      itemType: "annotation",
      parentItem: attKey,
      annotationType: annType,
      annotationText: cleanAnnotationText(o.text || o.annotationText || "").replace(/\r?\n+/g, " ").replace(/[ \t]{2,}/g, " ").trim(),
      annotationComment: cleanAnnotationText(o.comment || o.annotationComment || "").replace(/\r?\n+/g, " ").replace(/[ \t]{2,}/g, " ").trim(),
      annotationColor: snap.hex || normHex,
      annotationPageLabel: String(o.pageLabel || (pageIndex + 1)),
      annotationSortIndex: sortIndex,
      annotationPosition: JSON.stringify({ pageIndex, rects }),
      dateModified: o.dateModified || new Date().toISOString(),
      tags,
      _localOnly: o._localOnly !== false,
      _pendingSync: o._pendingSync !== false,
      zoteroKey: String(o.zoteroKey || "").trim().toUpperCase(),
    };
  }

  function parseSortTuple(rec) {
    const d = unwrapItemData(rec);
    const si = String(d.annotationSortIndex || "");
    if (si && /^\d+\|\d+\|\d+/.test(si)) return si;
    let pg = Math.max(0, (parseInt(d.annotationPageLabel || d.pageLabel, 10) || 1) - 1);
    try {
      const pos = typeof d.annotationPosition === "string" ? JSON.parse(d.annotationPosition) : d.annotationPosition;
      if (pos && Number.isInteger(pos.pageIndex)) pg = Math.max(0, pos.pageIndex);
    } catch (_err) {}
    return String(pg).padStart(5, "0") + "|999999|99999";
  }

  function sanitizeAnnotationPatch(patch) {
    const out = {};
    if (!patch || typeof patch !== "object") return out;
    if (patch.annotationType !== undefined) {
      const t = String(patch.annotationType || "").trim().toLowerCase();
      if (t === "highlight" || t === "underline") {
        out.annotationType = t;
      }
    }
    if (patch.annotationColor !== undefined) {
      out.annotationColor = normalizeHex(patch.annotationColor, "#FFD400");
    }
    if (patch.annotationComment !== undefined) {
      out.annotationComment = cleanAnnotationText(patch.annotationComment);
    }
    if (Array.isArray(patch.tags)) {
      const seenTags = new Set();
      const normalizedTags = [];
      for (let i = 0; i < patch.tags.length; i++) {
        const entry = patch.tags[i];
        const rawTag = typeof entry === "string" ? entry.trim() : (entry && typeof entry.tag === "string" ? entry.tag.trim() : "");
        if (!rawTag || seenTags.has(rawTag)) continue;
        seenTags.add(rawTag);
        normalizedTags.push({ tag: rawTag });
      }
      out.tags = normalizedTags;
    }
    if (patch.deleted === true) {
      out.deleted = true;
    }
    return out;
  }

  function applyAnnotationOverrideToItem(item, override) {
    if (!item || !override || typeof override !== "object") return item;
    if (override.deleted === true) return null;
    const hasNestedData = Boolean(item.data && typeof item.data === "object");
    const cloned = Object.assign({}, item);
    const target = hasNestedData ? Object.assign({}, item.data) : cloned;
    if (override.annotationType !== undefined) {
      const t = String(override.annotationType || "").trim().toLowerCase();
      if (t === "highlight" || t === "underline") target.annotationType = t;
    }
    if (override.annotationColor !== undefined) {
      target.annotationColor = normalizeHex(override.annotationColor, target.annotationColor || "#FFD400");
    }
    if (override.annotationComment !== undefined) {
      target.annotationComment = cleanAnnotationText(override.annotationComment);
    }
    if (Array.isArray(override.tags)) {
      const seenTags = new Set();
      const normalizedTags = [];
      for (let i = 0; i < override.tags.length; i++) {
        const entry = override.tags[i];
        const rawTag = typeof entry === "string" ? entry.trim() : (entry && typeof entry.tag === "string" ? entry.tag.trim() : "");
        if (!rawTag || seenTags.has(rawTag)) continue;
        seenTags.add(rawTag);
        normalizedTags.push({ tag: rawTag });
      }
      target.tags = normalizedTags;
    }
    target._localOverride = true;
    target._pendingOverrideSync = override._pendingSync !== false;
    if (hasNestedData) {
      cloned.data = target;
      cloned._localOverride = true;
      cloned._pendingOverrideSync = target._pendingOverrideSync;
    }
    return cloned;
  }

  function mergeAttachmentAnnotations(zoteroAnns, localAnns, overridesMap) {
    const zList = Array.isArray(zoteroAnns) ? zoteroAnns : [];
    const lList = Array.isArray(localAnns) ? localAnns : [];
    const ovMap = overridesMap && typeof overridesMap === "object" ? overridesMap : null;
    const zKeys = new Set();
    const out = [];
    for (let i = 0; i < zList.length; i++) {
      const z = zList[i];
      if (!z) continue;
      const zd = unwrapItemData(z);
      const zk = String(zd.key || z.key || "").trim().toUpperCase();
      if (zk) zKeys.add(zk);
      const ov = ovMap && zk ? ovMap[zk] : null;
      if (ov) {
        const applied = applyAnnotationOverrideToItem(z, ov);
        if (applied !== null) out.push(applied);
      } else {
        out.push(z);
      }
    }
    for (let i = 0; i < lList.length; i++) {
      const l = lList[i];
      if (!l) continue;
      const ld = unwrapItemData(l);
      const lk = String(ld.key || l.key || "").trim().toUpperCase();
      const syncedKey = String(ld.zoteroKey || l.zoteroKey || "").trim().toUpperCase();
      if ((syncedKey && zKeys.has(syncedKey)) || (lk && zKeys.has(lk))) continue;
      out.push(l);
    }
    out.sort((a, b) => parseSortTuple(a).localeCompare(parseSortTuple(b)));
    return out;
  }

  function findPdfTextMatches(pagesText, query) {
    const q = String(query || "").trim().toLowerCase();
    if (!q) return [];
    const pages = Array.isArray(pagesText) ? pagesText : [];
    const matches = [];
    const cap = 500;
    for (let p = 0; p < pages.length && matches.length < cap; p++) {
      const entry = pages[p];
      if (!entry || !entry.text) continue;
      const raw = String(entry.text);
      const low = raw.toLowerCase();
      let from = 0;
      let idxInPage = 0;
      while (matches.length < cap) {
        const hit = low.indexOf(q, from);
        if (hit === -1) break;
        const sStart = Math.max(0, hit - 32);
        const sEnd = Math.min(raw.length, hit + q.length + 40);
        const snippet = (sStart > 0 ? "…" : "") + raw.slice(sStart, sEnd).replace(/\s+/g, " ").trim() + (sEnd < raw.length ? "…" : "");
        matches.push({
          pageNum: Number(entry.pageNum) || (p + 1),
          matchIndex: idxInPage,
          offset: hit,
          snippet,
        });
        idxInPage++;
        from = hit + Math.max(1, q.length);
      }
    }
    return matches;
  }

  function formatCompactDate(isoStr) {
    if (!isoStr) return "";
    const ts = Date.parse(String(isoStr));
    if (!Number.isFinite(ts)) return "";
    const dt = new Date(ts);
    const m = dt.getMonth() + 1;
    const d = dt.getDate();
    const y = String(dt.getFullYear()).slice(-2);
    return m + "/" + d + "/" + y;
  }

  function formatCompactDateTime(isoStr) {
    if (!isoStr) return "";
    const ts = Date.parse(String(isoStr));
    if (!Number.isFinite(ts)) return "";
    const dt = new Date(ts);
    const m = dt.getMonth() + 1;
    const d = dt.getDate();
    const y = String(dt.getFullYear()).slice(-2);
    let hr = dt.getHours();
    const ap = hr >= 12 ? "PM" : "AM";
    hr = hr % 12 || 12;
    const min = String(dt.getMinutes()).padStart(2, "0");
    return m + "/" + d + "/" + y + ", " + hr + ":" + min + " " + ap;
  }

  function extractNotePreviewParts(htmlNote, maxBodyLen) {
    const cap = Number(maxBodyLen) > 20 ? Number(maxBodyLen) : 260;
    const fullText = stripNoteHtmlToText(htmlNote || "");
    const lines = fullText
      .split(/\r?\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!lines.length) {
      return { title: "(Untitled Note)", snippet: "", fullText: "" };
    }
    const rawTitle = lines[0];
    const title = rawTitle.length > 96 ? rawTitle.slice(0, 95).trim() + "…" : rawTitle;
    const bodyLines = lines.slice(1);
    let snippet = bodyLines.join("\n");
    if (snippet.length > cap) snippet = snippet.slice(0, cap - 1).trim() + "…";
    return { title, snippet, fullText };
  }

  function buildAllNotesIndex(snapshot) {
    const libs = snapshot && Array.isArray(snapshot.libraries) ? snapshot.libraries : [];
    const out = [];
    for (let li = 0; li < libs.length; li++) {
      const lib = libs[li];
      if (!lib || !Array.isArray(lib.items)) continue;
      const libPath = String(lib.apiPath || "users/0");
      const libName = String(lib.name || libPath);
      const parentByKey = new Map();
      for (let i = 0; i < lib.items.length; i++) {
        const d = unwrapItemData(lib.items[i]);
        if (!d || !d.key || d.itemType === "attachment" || d.itemType === "annotation" || d.itemType === "note") continue;
        const pk = String(d.key).toUpperCase();
        parentByKey.set(pk, {
          key: pk,
          title: String(d.title || d.shortTitle || pk),
          citekey: resolveCitationKey(d),
        });
      }
      for (let i = 0; i < lib.items.length; i++) {
        const d = unwrapItemData(lib.items[i]);
        if (!d || !d.key || d.itemType !== "note") continue;
        const keyUp = String(d.key).toUpperCase();
        const parentKeyUp = d.parentItem ? String(d.parentItem).toUpperCase() : "";
        const parent = parentKeyUp ? parentByKey.get(parentKeyUp) || null : null;
        const parts = extractNotePreviewParts(d.note || "", 260);
        const cleanTags = (Array.isArray(d.tags) ? d.tags : [])
          .map((t) => (typeof t === "string" ? t.trim() : (t && typeof t.tag === "string" ? t.tag.trim() : "")))
          .filter(Boolean);
        const dateMod = String(d.dateModified || d.dateAdded || "");
        out.push({
          id: libPath + ":note:" + keyUp,
          key: keyUp,
          libraryScope: libPath,
          libraryName: libName,
          parentKey: parentKeyUp,
          parentItemId: parentKeyUp ? (libPath + ":" + parentKeyUp) : "",
          parentTitle: parent ? parent.title : "",
          isStandalone: !parentKeyUp,
          title: parts.title,
          snippet: parts.snippet,
          fullText: parts.fullText,
          rawHtml: String(d.note || ""),
          tags: cleanTags,
          relations: (d.relations && typeof d.relations === "object") ? d.relations : {},
          dateModified: dateMod,
          compactDate: formatCompactDate(dateMod),
          selectUri: buildZoteroUri("select", lib, keyUp),
        });
      }
    }
    out.sort((a, b) => {
      const ta = Date.parse(a.dateModified) || 0;
      const tb = Date.parse(b.dateModified) || 0;
      if (tb !== ta) return tb - ta;
      return String(b.dateModified || "").localeCompare(String(a.dateModified || ""));
    });
    return out;
  }

  function filterNotesList(notes, query) {
    const list = Array.isArray(notes) ? notes : [];
    const q = String(query || "").trim().toLowerCase();
    if (!q) return list;
    return list.filter((n) => {
      if (!n) return false;
      const hay = [
        n.title || "",
        n.snippet || "",
        n.fullText || "",
        n.parentTitle || "",
        Array.isArray(n.tags) ? n.tags.join(" ") : "",
      ].join("\n").toLowerCase();
      return hay.indexOf(q) !== -1;
    });
  }

  function resolveRelatedItems(itemRow, allRows) {
    if (!itemRow || !itemRow.relations || typeof itemRow.relations !== "object") return [];
    const rawRel = itemRow.relations["dc:relation"];
    const relUrls = Array.isArray(rawRel) ? rawRel : (typeof rawRel === "string" ? [rawRel] : []);
    if (!relUrls.length) return [];
    const rows = Array.isArray(allRows) ? allRows : [];
    const byScopeAndKey = new Map();
    const byKey = new Map();
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r || !r.key) continue;
      const rk = String(r.key).toUpperCase();
      byScopeAndKey.set(String(r.libraryScope || "users/0") + ":" + rk, r);
      if (!byKey.has(rk)) byKey.set(rk, r);
    }
    const seen = new Set();
    const out = [];
    const prefScope = String(itemRow.libraryScope || "users/0");
    for (let i = 0; i < relUrls.length; i++) {
      const m = /\/items\/([A-Za-z0-9]{4,16})(?:[/?#]|$)/i.exec(String(relUrls[i] || ""));
      if (!m) continue;
      const k = m[1].toUpperCase();
      if (k === String(itemRow.key || "").toUpperCase()) continue;
      const hit = byScopeAndKey.get(prefScope + ":" + k) || byKey.get(k) || null;
      if (hit && !seen.has(hit.id)) {
        seen.add(hit.id);
        out.push(hit);
      }
    }
    return out;
  }

  function escapeHtmlText(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function escapeHtmlAttr(s) {
    return escapeHtmlText(s).replace(/"/g, "&quot;");
  }

  function convertInlineMarkdownToSafeHtml(rawText, paletteSlots) {
    const src = String(rawText || "").replace(/\r\n/g, "\n");
    if (!src.trim()) return "<p><br></p>";
    const slotHexByMark = Object.create(null);
    const list = Array.isArray(paletteSlots) && paletteSlots.length ? paletteSlots : DEFAULT_SLOTS;
    for (let i = 0; i < list.length; i++) {
      const sl = list[i];
      if (sl && sl.mark && sl.hex) slotHexByMark[String(sl.mark).toLowerCase()] = normalizeHex(sl.hex, "#FFD400");
    }

    const formatInline = (line) => {
      const tokens = [];
      const stash = (html) => {
        const idx = tokens.length;
        tokens.push(html);
        return "\u0000TZS" + idx + "\u0000";
      };
      let s = String(line || "");
      s = s.replace(/<mark\b([^>]*)>([\s\S]*?)<\/mark>/gi, (_full, attrs, inner) => {
        const cm = /\bclass=["']([^"']*)["']/i.exec(attrs || "");
        const markCls = cm ? cm[1].trim().split(/\s+/)[0].toLowerCase() : "hl-yellow";
        const hex = slotHexByMark[markCls] || "#FFD400";
        return stash('<span style="background-color: ' + hex.toLowerCase() + '80">' + formatInline(inner) + "</span>");
      });
      s = s.replace(/<span\b([^>]*)>([\s\S]*?)<\/span>/gi, (_full, attrs, inner) => {
        const sm = /\bstyle=["']([^"']*)["']/i.exec(attrs || "");
        const styleVal = sm ? sm[1] : "";
        const safeParts = [];
        const bgM = /(?:^|;)\s*background-color\s*:\s*([^;]+)/i.exec(styleVal);
        const fgM = /(?:^|;)\s*color\s*:\s*([^;]+)/i.exec(styleVal);
        if (bgM) safeParts.push("background-color: " + escapeHtmlAttr(bgM[1].trim()));
        if (fgM) safeParts.push("color: " + escapeHtmlAttr(fgM[1].trim()));
        if (!safeParts.length) return formatInline(inner);
        return stash('<span style="' + safeParts.join("; ") + '">' + formatInline(inner) + "</span>");
      });
      s = s.replace(/<u\b([^>]*)>([\s\S]*?)<\/u>/gi, (_full, attrs, inner) => {
        const dm = /\bdata-tzs-ul-color=["']([^"']*)["']/i.exec(attrs || "");
        const sm = /\bstyle=["']([^"']*)["']/i.exec(attrs || "");
        const ulProp = ["text", "decoration", "color"].join("-");
        const ulRe = new RegExp("(?:^|;)\\s*" + ulProp + "\\s*:\\s*([^;]+)", "i");
        const bdRe = /(?:^|;)\s*border-bottom\s*:\s*[^;]*?(#[0-9a-f]{3,8})/i;
        const hexRaw = (dm && dm[1]) || (sm && ((ulRe.exec(sm[1]) || [])[1] || (bdRe.exec(sm[1]) || [])[1])) || "";
        const hex = hexRaw ? normalizeHex(hexRaw.trim(), "") : "";
        if (hex) {
          return stash('<u data-tzs-ul-color="' + hex + '" style="border-bottom: 2px solid ' + hex + '">' + formatInline(inner) + "</u>");
        }
        return stash("<u>" + formatInline(inner) + "</u>");
      });
      s = s.replace(/<(strong|b|em|i|code|s|del)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_full, tag, inner) => {
        const t = String(tag).toLowerCase();
        const mapped = t === "b" ? "strong" : t === "i" ? "em" : t === "del" ? "s" : t;
        return stash("<" + mapped + ">" + formatInline(inner) + "</" + mapped + ">");
      });
      s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|zotero:\/\/[^\s)]+|obsidian:\/\/[^\s)]+)\)/gi, (_full, lbl, href) => {
        return stash('<a data-tzs-href="' + escapeHtmlAttr(href) + '" href="' + escapeHtmlAttr(href) + '">' + escapeHtmlText(lbl) + "</a>");
      });
      s = escapeHtmlText(s);
      s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
      s = s.replace(/\*([^*]+)\*/g, "<em>$1</em>");
      s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
      s = s.replace(/\u0000TZS(\d+)\u0000/g, (_m, idx) => tokens[Number(idx)] || "");
      return s;
    };

    const lines = src.split("\n");
    const blocks = [];
    let listItems = [];
    let listTag = "";
    const flushList = () => {
      if (!listItems.length) return;
      blocks.push("<" + listTag + ">" + listItems.join("") + "</" + listTag + ">");
      listItems = [];
      listTag = "";
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();
      if (!trimmed) {
        flushList();
        continue;
      }
      const hm = /^(#{1,6})\s+(.*)$/.exec(trimmed);
      if (hm) {
        flushList();
        const lvl = hm[1].length;
        blocks.push("<h" + lvl + ">" + formatInline(hm[2]) + "</h" + lvl + ">");
        continue;
      }
      const qm = /^>\s?(.*)$/.exec(trimmed);
      if (qm) {
        flushList();
        blocks.push("<blockquote><p>" + formatInline(qm[1]) + "</p></blockquote>");
        continue;
      }
      const ulm = /^[-*]\s+(.*)$/.exec(trimmed);
      if (ulm) {
        if (listTag !== "ul") { flushList(); listTag = "ul"; }
        listItems.push("<li>" + formatInline(ulm[1]) + "</li>");
        continue;
      }
      const olm = /^\d+\.\s+(.*)$/.exec(trimmed);
      if (olm) {
        if (listTag !== "ol") { flushList(); listTag = "ol"; }
        listItems.push("<li>" + formatInline(olm[1]) + "</li>");
        continue;
      }
      flushList();
      blocks.push("<p>" + formatInline(trimmed) + "</p>");
    }
    flushList();
    return blocks.length ? blocks.join("") : "<p><br></p>";
  }

  function collectPendingLocalChildNotes(noteOverridesMap, libraryScope, parentKey) {
    const ovMap = noteOverridesMap && typeof noteOverridesMap === "object" ? noteOverridesMap : null;
    if (!ovMap) return [];
    const scopeStr = String(libraryScope || "users/0").trim() || "users/0";
    const pkUp = String(parentKey || "").trim().toUpperCase();
    if (!pkUp) return [];
    const out = [];
    const keys = Object.keys(ovMap);
    for (let i = 0; i < keys.length; i++) {
      const ov = ovMap[keys[i]];
      if (!ov || typeof ov !== "object" || !ov._createNew) continue;
      const ovScope = String(ov.libraryScope || "users/0").trim() || "users/0";
      const ovParent = String(ov.parentKey || "").trim().toUpperCase();
      const ovKey = String(ov.key || "").trim().toUpperCase();
      if (!ovKey || ovScope !== scopeStr || ovParent !== pkUp) continue;
      out.push({
        key: ovKey,
        version: 0,
        itemType: "note",
        parentItem: pkUp,
        note: typeof ov.html === "string" ? ov.html : "<p></p>",
        tags: Array.isArray(ov.tags) ? ov.tags.slice() : [],
        relations: {},
        dateAdded: String(ov.dateAdded || ov.dateModified || ""),
        dateModified: String(ov.dateModified || ""),
        _localCreated: true,
      });
    }
    return out;
  }

  function mergeNoteOverridesIntoIndex(notes, noteOverridesMap) {
    const list = Array.isArray(notes) ? notes : [];
    const ovMap = noteOverridesMap && typeof noteOverridesMap === "object" ? noteOverridesMap : null;
    if (!ovMap || !Object.keys(ovMap).length) return list;
    const seenIds = new Set();
    const out = list.map((n) => {
      if (!n || !n.id) return n;
      seenIds.add(n.id);
      const ov = ovMap[n.id];
      if (!ov || typeof ov !== "object") return n;
      const hasHtml = typeof ov.html === "string";
      const hasTags = Array.isArray(ov.tags);
      const hasRel = Array.isArray(ov.relatedIds);
      if (!hasHtml && !hasTags && !hasRel) return n;
      const next = Object.assign({}, n, {
        _localEdited: true,
        _pendingSync: ov._pendingSync !== false,
      });
      if (hasHtml) {
        const parts = extractNotePreviewParts(ov.html, 260);
        next.title = parts.title || n.title;
        next.snippet = parts.snippet;
        next.fullText = parts.fullText;
        next.rawHtml = ov.html;
      }
      if (hasTags) next.tags = ov.tags.slice();
      if (hasRel) next.localRelatedIds = ov.relatedIds.slice();
      if (ov.dateModified) {
        const dateMod = String(ov.dateModified);
        next.dateModified = dateMod;
        next.compactDate = formatCompactDate(dateMod) || n.compactDate;
      }
      return next;
    });
    const ovIds = Object.keys(ovMap);
    let appended = false;
    for (let i = 0; i < ovIds.length; i++) {
      const nid = ovIds[i];
      if (seenIds.has(nid)) continue;
      const ov = ovMap[nid];
      if (!ov || typeof ov !== "object" || !ov._createNew || !ov.key) continue;
      const keyUp = String(ov.key).trim().toUpperCase();
      const libPath = String(ov.libraryScope || "users/0").trim() || "users/0";
      const parentKeyUp = ov.parentKey ? String(ov.parentKey).trim().toUpperCase() : "";
      const rawHtml = typeof ov.html === "string" ? ov.html : "<p></p>";
      const parts = extractNotePreviewParts(rawHtml, 260);
      const dateMod = String(ov.dateModified || "");
      const scopeObj = getLibraryScope(libPath);
      out.push({
        id: nid,
        key: keyUp,
        libraryScope: libPath,
        libraryName: String(ov.libraryName || libPath),
        parentKey: parentKeyUp,
        parentItemId: parentKeyUp ? (libPath + ":" + parentKeyUp) : "",
        parentTitle: String(ov.parentTitle || ""),
        isStandalone: !parentKeyUp,
        title: parts.title || "Zotero Note",
        snippet: parts.snippet,
        fullText: parts.fullText,
        rawHtml,
        tags: Array.isArray(ov.tags) ? ov.tags.slice() : [],
        localRelatedIds: Array.isArray(ov.relatedIds) ? ov.relatedIds.slice() : [],
        relations: {},
        dateModified: dateMod,
        compactDate: formatCompactDate(dateMod),
        selectUri: buildZoteroUri("select", scopeObj, keyUp),
        _localEdited: true,
        _pendingSync: ov._pendingSync !== false,
        _createNew: true,
      });
      appended = true;
    }
    if (appended) {
      out.sort((a, b) => {
        const ta = Date.parse(a.dateModified) || 0;
        const tb = Date.parse(b.dateModified) || 0;
        if (tb !== ta) return tb - ta;
        return String(b.dateModified || "").localeCompare(String(a.dateModified || ""));
      });
    }
    return out;
  }

  function parseCssColorToHex(rawVal) {
    const s = String(rawVal || "").trim();
    if (!s || /^(?:transparent|none|inherit|initial|unset|currentcolor)$/i.test(s)) return null;
    const rgbaM = /^rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)(?:\s*[,/]\s*([0-9.]+%?))?\s*\)$/i.exec(s);
    if (rgbaM) {
      let alpha = 1;
      if (rgbaM[4] !== undefined) {
        alpha = rgbaM[4].endsWith("%") ? parseFloat(rgbaM[4]) / 100 : parseFloat(rgbaM[4]);
      }
      if (!Number.isFinite(alpha) || alpha <= 0.02) return null;
      const r = clampByte(Number(rgbaM[1]));
      const g = clampByte(Number(rgbaM[2]));
      const b = clampByte(Number(rgbaM[3]));
      return {
        hex: "#" + toHex2(r) + toHex2(g) + toHex2(b),
        alphaHex: alpha < 0.99 ? toHex2(clampByte(alpha * 255)) : "",
      };
    }
    const hex8M = /^#([0-9a-f]{6})([0-9a-f]{2})$/i.exec(s);
    if (hex8M) {
      const aByte = parseInt(hex8M[2], 16);
      if (aByte <= 5) return null;
      return { hex: "#" + hex8M[1].toUpperCase(), alphaHex: aByte < 252 ? hex8M[2].toLowerCase() : "" };
    }
    const norm = normalizeHex(s, "");
    if (!norm) return null;
    return { hex: norm.toUpperCase(), alphaHex: "" };
  }

  function parseInlineStyleMap(styleStr) {
    const map = Object.create(null);
    const parts = String(styleStr || "").split(";");
    for (let i = 0; i < parts.length; i++) {
      const colon = parts[i].indexOf(":");
      if (colon === -1) continue;
      const k = parts[i].slice(0, colon).trim().toLowerCase();
      const v = parts[i].slice(colon + 1).trim();
      if (k && v) map[k] = v;
    }
    return map;
  }

  function parseHtmlAttributes(attrStr) {
    const attrs = Object.create(null);
    const s = String(attrStr || "");
    let i = 0;
    const len = s.length;
    while (i < len) {
      while (i < len && /\s/.test(s[i])) i++;
      if (i >= len || s[i] === "/") break;
      const nameStart = i;
      while (i < len && !/[\s=/>]/.test(s[i])) i++;
      const name = s.slice(nameStart, i).toLowerCase();
      if (!name) {
        i++;
        continue;
      }
      while (i < len && /\s/.test(s[i])) i++;
      let val = "";
      if (i < len && s[i] === "=") {
        i++;
        while (i < len && /\s/.test(s[i])) i++;
        if (i < len && (s[i] === '"' || s[i] === "'")) {
          const quote = s[i++];
          const vStart = i;
          while (i < len && s[i] !== quote) i++;
          val = s.slice(vStart, i);
          if (i < len && s[i] === quote) i++;
        } else {
          const vStart = i;
          while (i < len && !/[\s>]/.test(s[i])) i++;
          val = s.slice(vStart, i);
        }
      } else {
        val = "true";
      }
      attrs[name] = decodeBasicEntities(val);
    }
    return attrs;
  }

  function parseHtmlTree(rawHtml) {
    const cleaned = String(rawHtml || "")
      .replace(/\r\n/g, "\n")
      .replace(/<script\b[\s\S]*?<\/script>/gi, "")
      .replace(/<style\b[\s\S]*?<\/style>/gi, "");
    const voidTags = new Set(["br", "hr", "img", "wbr", "meta", "link", "input", "source", "area", "base", "col", "embed", "param", "track"]);
    const root = { type: "root", tag: "#root", attrs: Object.create(null), children: [] };
    const stack = [root];
    let pos = 0;
    const len = cleaned.length;

    while (pos < len) {
      const lt = cleaned.indexOf("<", pos);
      if (lt === -1) {
        const tail = cleaned.slice(pos);
        if (tail) stack[stack.length - 1].children.push({ type: "text", text: decodeBasicEntities(tail) });
        break;
      }
      if (lt > pos) {
        stack[stack.length - 1].children.push({ type: "text", text: decodeBasicEntities(cleaned.slice(pos, lt)) });
      }
      if (cleaned.startsWith("<!--", lt)) {
        const endC = cleaned.indexOf("-->", lt + 4);
        pos = endC === -1 ? len : endC + 3;
        continue;
      }
      // Find closing '>' respecting quoted attribute values
      let gt = -1;
      let quote = "";
      for (let j = lt + 1; j < len; j++) {
        const ch = cleaned[j];
        if (quote) {
          if (ch === quote) quote = "";
        } else if (ch === '"' || ch === "'") {
          quote = ch;
        } else if (ch === ">") {
          gt = j;
          break;
        }
      }
      if (gt === -1) {
        stack[stack.length - 1].children.push({ type: "text", text: decodeBasicEntities(cleaned.slice(lt)) });
        break;
      }
      const inside = cleaned.slice(lt + 1, gt).trim();
      pos = gt + 1;
      if (!inside || inside[0] === "!" || inside[0] === "?") continue;

      if (inside[0] === "/") {
        const closeTag = inside.slice(1).trim().split(/\s+/)[0].toLowerCase();
        for (let k = stack.length - 1; k >= 1; k--) {
          if (stack[k].tag === closeTag) {
            stack.length = k;
            break;
          }
        }
        continue;
      }

      const selfClosing = inside.endsWith("/");
      const bodyStr = selfClosing ? inside.slice(0, -1).trim() : inside;
      const spIdx = bodyStr.search(/[\s/]/);
      const tag = (spIdx === -1 ? bodyStr : bodyStr.slice(0, spIdx)).toLowerCase();
      if (!/^[a-z][a-z0-9-]*$/.test(tag)) {
        stack[stack.length - 1].children.push({ type: "text", text: decodeBasicEntities("<" + inside + ">") });
        continue;
      }
      const attrStr = spIdx === -1 ? "" : bodyStr.slice(spIdx);
      const node = { type: "element", tag, attrs: parseHtmlAttributes(attrStr), children: [] };
      stack[stack.length - 1].children.push(node);
      if (!selfClosing && !voidTags.has(tag)) {
        stack.push(node);
      }
    }
    return root;
  }

  function extractDataAnnotationMeta(rawAttr) {
    if (!rawAttr) return null;
    let obj = null;
    try {
      const decoded = String(rawAttr).trim().startsWith("{") ? String(rawAttr) : decodeURIComponent(String(rawAttr));
      obj = JSON.parse(decoded);
    } catch (_err) {
      try {
        obj = JSON.parse(decodeBasicEntities(String(rawAttr)));
      } catch (_err2) {
        return null;
      }
    }
    if (!obj || typeof obj !== "object") return null;
    const attachmentURI = String(obj.attachmentURI || "").trim();
    const annotationKey = String(obj.annotationKey || obj.key || obj.id || "").trim().toUpperCase();
    const pageLabel = String(obj.pageLabel || "").trim();
    const color = obj.color ? String(obj.color).trim() : "";
    const position = obj.position && typeof obj.position === "object" ? obj.position : null;
    let zoteroUri = "";
    let libraryScope = "users/0";
    let attachmentKey = "";
    if (attachmentURI) {
      const gm = /\/groups\/(\d+)\/items\/([A-Za-z0-9]{4,16})/i.exec(attachmentURI);
      const um = /\/users\/(\d+)\/items\/([A-Za-z0-9]{4,16})/i.exec(attachmentURI);
      if (gm) {
        libraryScope = "groups/" + gm[1];
        attachmentKey = gm[2].toUpperCase();
        zoteroUri = buildZoteroUri("open-pdf", libraryScope, attachmentKey, {
          page: pageLabel || undefined,
          annotation: annotationKey || undefined,
        });
      } else if (um) {
        libraryScope = "users/0";
        attachmentKey = um[2].toUpperCase();
        zoteroUri = buildZoteroUri("open-pdf", "users/0", attachmentKey, {
          page: pageLabel || undefined,
          annotation: annotationKey || undefined,
        });
      }
    }
    return {
      color,
      pageLabel,
      attachmentURI,
      attachmentKey,
      annotationKey,
      libraryScope,
      position,
      zoteroUri,
    };
  }

  function resolveHighlightMode(opts) {
    const raw = String((opts && opts.highlightMode) || "notetaker").toLowerCase();
    if (raw === "zotero-html" || raw === "html" || raw === "zotero") return "zotero-html";
    if (raw === "markdown" || raw === "plain" || raw === "obsidian") return "markdown";
    return "notetaker";
  }

  function formatColorWrapper(content, spec, mode, palette) {
    if (!content) return "";
    if (!String(content).trim()) return content;
    const bgRaw = spec && spec.bgColor ? spec.bgColor : "";
    const fgRaw = spec && spec.fgColor ? spec.fgColor : "";
    const ulRaw = spec && spec.ulColor ? spec.ulColor : "";
    const isMarkOnly = Boolean(spec && spec.isMarkTag && !bgRaw);

    if (mode === "markdown") {
      if (bgRaw || isMarkOnly) {
        return "==" + content + "==";
      }
      return content;
    }

    let out = content;
    if (ulRaw) {
      const parsedUl = parseCssColorToHex(ulRaw);
      const ulHex = parsedUl
        ? (mode === "notetaker" ? snapColorToSlot(parsedUl.hex, palette).hex.toUpperCase() : parsedUl.hex.toUpperCase())
        : "";
      if (ulHex) {
        out = '<u data-tzs-ul-color="' + ulHex + '" style="border-bottom: 2px solid ' + ulHex + '">' + out + "</u>";
      } else {
        out = "<u>" + out + "</u>";
      }
    }
    if (fgRaw) {
      const parsedFg = parseCssColorToHex(fgRaw);
      const fgHex = parsedFg
        ? (mode === "notetaker" ? snapColorToSlot(parsedFg.hex, palette).hex.toUpperCase() : parsedFg.hex.toUpperCase())
        : "";
      if (fgHex) {
        out = '<span style="color: ' + fgHex + '">' + out + "</span>";
      }
    }
    if (bgRaw || isMarkOnly) {
      const parsedBg = bgRaw ? parseCssColorToHex(bgRaw) : null;
      if (mode === "notetaker") {
        const markCls = (spec && spec.markClass)
          ? spec.markClass
          : parsedBg
            ? snapColorToSlot(parsedBg.hex, palette).slot.mark
            : "hl-yellow";
        out = '<mark class="' + markCls + '">' + out + "</mark>";
      } else {
        const hex = parsedBg ? parsedBg.hex.toLowerCase() : "#ffd400";
        const alphaHex = parsedBg && parsedBg.alphaHex ? parsedBg.alphaHex : "80";
        out = '<span style="background-color: ' + hex + alphaHex + '">' + out + "</span>";
      }
    }
    return out;
  }

  function coalesceAdjacentHighlights(md) {
    let out = String(md || "");
    if (!out) return "";
    // Merge adjacent identical <mark class="hl-..."> spans (including across spaces or formatting)
    out = out.replace(/<\/mark>([ \t]*)<mark class="(hl-[a-z0-9-]+)">/gi, (full, gap, cls, offset, src) => {
      const before = src.slice(0, offset);
      const openIdx = before.lastIndexOf("<mark class=\"");
      if (openIdx === -1) return full;
      const openTag = before.slice(openIdx, before.indexOf(">", openIdx) + 1);
      if (openTag.toLowerCase() === ('<mark class="' + cls.toLowerCase() + '">')) {
        return gap;
      }
      return full;
    });
    // Merge adjacent identical <span style="background-color: ..."> spans
    out = out.replace(/<\/span>([ \t]*)<span style="(background-color:\s*#[0-9a-f]{6,8})">/gi, (full, gap, styleDecl, offset, src) => {
      const before = src.slice(0, offset);
      const target = '<span style="' + styleDecl + '">';
      if (before.lastIndexOf(target) !== -1 && before.lastIndexOf(target) > before.lastIndexOf("</span>")) {
        return gap;
      }
      return full;
    });
    // Merge adjacent ==...== ==...== highlight runs in plain Markdown mode
    out = out.replace(/==([ \t]*)==/g, "$1");
    return out;
  }

  function convertNoteHtmlToMarkdown(rawHtml, opts) {
    const raw = String(rawHtml || "").replace(/\r\n/g, "\n").trim();
    if (!raw) return "";
    const o = opts && typeof opts === "object" ? opts : {};
    const mode = resolveHighlightMode(o);
    const palette = normalizePaletteSlots(o.paletteSlots);
    const preserveAnnotationLinks = o.preserveAnnotationLinks !== false;
    const ulProp = ["text", "decoration", "color"].join("-");
    const slotByMark = Object.create(null);
    for (let i = 0; i < palette.length; i++) {
      if (palette[i] && palette[i].mark) slotByMark[String(palette[i].mark).toLowerCase()] = palette[i];
    }

    const getStyleSpec = (node) => {
      const attrs = node.attrs || {};
      const st = parseInlineStyleMap(attrs.style || "");
      const cls = String(attrs.class || "").toLowerCase();
      const annMeta = attrs["data-annotation"] ? extractDataAnnotationMeta(attrs["data-annotation"]) : null;
      const isUnderlineAnn = Boolean(annMeta && /\bunderline\b/.test(cls));

      let bgColor = st["background-color"] || attrs["data-tzs-hl-color"] || "";
      let fgColor = st["color"] || attrs["data-tzs-fg-color"] || "";
      let ulColor = attrs["data-tzs-ul-color"] || "";
      let markClass = "";
      let isMarkTag = false;

      if (node.tag === "mark") {
        isMarkTag = true;
        const cm = /\b(hl-[a-z0-9-]+)\b/i.exec(cls);
        if (cm) {
          markClass = cm[1].toLowerCase();
          if (!bgColor && slotByMark[markClass]) bgColor = slotByMark[markClass].hex;
        }
      }
      if (node.tag === "u" && !ulColor) {
        if (st[ulProp]) ulColor = st[ulProp];
        else if (st["border-bottom"]) {
          const bdM = /(#[0-9a-f]{3,8}|rgba?\([^)]+\))/i.exec(st["border-bottom"]);
          if (bdM) ulColor = bdM[1];
        }
      }
      if (annMeta && annMeta.color) {
        if (isUnderlineAnn) {
          if (!ulColor) ulColor = annMeta.color;
        } else {
          if (!bgColor) bgColor = annMeta.color;
        }
      }
      if (!bgColor && !fgColor && !ulColor && /\bhighlight\b/.test(cls) && annMeta) {
        bgColor = annMeta.color || "#FFD400";
      }
      return { bgColor, fgColor, ulColor, markClass, isMarkTag, annMeta, isUnderlineAnn };
    };

    const isPureHighlightNode = (node) => {
      if (!node || node.type !== "element") return false;
      if (node.tag !== "span" && node.tag !== "mark" && node.tag !== "u") return false;
      const sp = getStyleSpec(node);
      return Boolean(sp.bgColor || sp.fgColor || sp.ulColor || sp.isMarkTag);
    };

    const renderInlineChildren = (children) => {
      const list = Array.isArray(children) ? children : [];
      const parts = [];
      let i = 0;
      while (i < list.length) {
        const child = list[i];
        // Coalesce consecutive ProseMirror spans sharing identical background-color across <strong>/<em>
        if (child && child.type === "element" && !child.attrs["data-annotation"]) {
          const sp = getStyleSpec(child);
          const bgKey = sp.bgColor && !sp.fgColor && !sp.ulColor ? (parseCssColorToHex(sp.bgColor) || {}).hex : "";
          if (bgKey && (child.tag === "span" || child.tag === "mark")) {
            let groupInner = renderInlineChildren(child.children);
            let j = i + 1;
            while (j < list.length) {
              const nxt = list[j];
              if (nxt.type === "text" && /^[ \t]+$/.test(nxt.text)) {
                if (j + 1 < list.length) {
                  const peek = list[j + 1];
                  const peekMatch = getUniformBgKey(peek);
                  if (peekMatch === bgKey) {
                    groupInner += nxt.text;
                    j++;
                    continue;
                  }
                }
                break;
              }
              const nxtKey = getUniformBgKey(nxt);
              if (nxtKey === bgKey) {
                groupInner += renderInlineFromNode(nxt, true);
                j++;
                continue;
              }
              break;
            }
            if (j > i + 1) {
              parts.push(formatColorWrapper(groupInner, { bgColor: bgKey, markClass: sp.markClass, isMarkTag: sp.isMarkTag }, mode, palette));
              i = j;
              continue;
            }
          }
        }
        let rendered = renderInlineFromNode(child, false);
        // Append clickable zotero://open-pdf link for data-annotation spans unless next sibling is a citation
        if (preserveAnnotationLinks && child && child.type === "element" && child.attrs && child.attrs["data-annotation"]) {
          const annMeta = extractDataAnnotationMeta(child.attrs["data-annotation"]);
          if (annMeta && annMeta.zoteroUri) {
            let hasAdjacentCitation = false;
            for (let k = i + 1; k < Math.min(list.length, i + 3); k++) {
              const sib = list[k];
              if (sib.type === "text" && !sib.text.trim()) continue;
              if (sib.type === "element" && /\bcitation\b/i.test(sib.attrs.class || "")) hasAdjacentCitation = true;
              break;
            }
            if (!hasAdjacentCitation) {
              const pgLbl = annMeta.pageLabel ? ("p. " + annMeta.pageLabel) : "PDF";
              rendered += " ([" + pgLbl + "](" + annMeta.zoteroUri + "))";
            }
          }
        }
        parts.push(rendered);
        i++;
      }
      return coalesceAdjacentHighlights(parts.join(""));
    };

    const getUniformBgKey = (node) => {
      if (!node || node.type !== "element") return "";
      if (node.attrs && node.attrs["data-annotation"]) return "";
      if (node.tag === "span" || node.tag === "mark") {
        const sp = getStyleSpec(node);
        if (sp.bgColor && !sp.fgColor && !sp.ulColor) {
          const p = parseCssColorToHex(sp.bgColor);
          return p ? p.hex : "";
        }
        return "";
      }
      if (node.tag === "strong" || node.tag === "b" || node.tag === "em" || node.tag === "i" || node.tag === "s" || node.tag === "del" || node.tag === "strike") {
        const nonEmpty = (node.children || []).filter((c) => !(c.type === "text" && !c.text));
        if (!nonEmpty.length) return "";
        let key = "";
        for (let k = 0; k < nonEmpty.length; k++) {
          const ck = getUniformBgKey(nonEmpty[k]);
          if (!ck) return "";
          if (!key) key = ck;
          else if (key !== ck) return "";
        }
        return key;
      }
      return "";
    };

    const renderInlineFromNode = (node, stripBg) => {
      if (!node) return "";
      if (node.type === "text") return node.text;
      if (node.type !== "element") return "";
      const tag = node.tag;
      const attrs = node.attrs || {};

      if (tag === "br") return "\n";
      if (tag === "hr") return "\n\n---\n\n";
      if (tag === "a") {
        const href = String(attrs["data-tzs-href"] || attrs.href || "").trim();
        const label = renderInlineChildren(node.children).trim() || href;
        return href ? ("[" + label + "](" + href + ")") : label;
      }
      if (tag === "code") {
        const codeTxt = node.children.map((c) => (c.type === "text" ? c.text : renderInlineFromNode(c, stripBg))).join("");
        return "`" + codeTxt + "`";
      }
      if (tag === "strong" || tag === "b") {
        const inner = stripBg
          ? node.children.map((c) => renderInlineFromNode(c, true)).join("")
          : renderInlineChildren(node.children);
        if (!inner.trim()) return inner;
        return "**" + inner + "**";
      }
      if (tag === "em" || tag === "i") {
        const inner = stripBg
          ? node.children.map((c) => renderInlineFromNode(c, true)).join("")
          : renderInlineChildren(node.children);
        if (!inner.trim()) return inner;
        return "*" + inner + "*";
      }
      if (tag === "s" || tag === "del" || tag === "strike") {
        const inner = stripBg
          ? node.children.map((c) => renderInlineFromNode(c, true)).join("")
          : renderInlineChildren(node.children);
        if (!inner.trim()) return inner;
        return "~~" + inner + "~~";
      }
      if (tag === "span" || tag === "mark" || tag === "u" || tag === "font") {
        const sp = getStyleSpec(node);
        if (tag === "font" && attrs.color && !sp.fgColor) sp.fgColor = attrs.color;
        if (stripBg) {
          sp.bgColor = "";
          sp.isMarkTag = false;
        }
        const inner = stripBg
          ? node.children.map((c) => renderInlineFromNode(c, true)).join("")
          : renderInlineChildren(node.children);
        if (!inner) return "";
        if (isPureHighlightNode(node) || sp.bgColor || sp.fgColor || sp.ulColor || sp.isMarkTag) {
          return formatColorWrapper(inner, sp, mode, palette);
        }
        return inner;
      }
      if (tag === "img") {
        const alt = String(attrs.alt || "").trim();
        const src = String(attrs.src || "").trim();
        return src ? ("![" + alt + "](" + src + ")") : "";
      }
      return renderInlineChildren(node.children);
    };

    const renderList = (listNode, ordered, depth) => {
      const indent = "  ".repeat(depth);
      const lines = [];
      let num = Number((listNode.attrs && listNode.attrs.start) || 1) || 1;
      for (let i = 0; i < listNode.children.length; i++) {
        const ch = listNode.children[i];
        if (!ch || ch.type !== "element" || ch.tag !== "li") continue;
        const prefix = ordered ? (num++ + ". ") : "- ";
        const inlineBuf = [];
        const nestedLists = [];
        for (let k = 0; k < ch.children.length; k++) {
          const itemChild = ch.children[k];
          if (itemChild.type === "element" && (itemChild.tag === "ul" || itemChild.tag === "ol")) {
            nestedLists.push(renderList(itemChild, itemChild.tag === "ol", depth + 1));
          } else if (itemChild.type === "element" && (itemChild.tag === "p" || itemChild.tag === "div")) {
            const pTxt = renderInlineChildren(itemChild.children).trim();
            if (pTxt) inlineBuf.push((inlineBuf.length ? " " : "") + pTxt);
          } else {
            inlineBuf.push(renderInlineFromNode(itemChild, false));
          }
        }
        const liText = coalesceAdjacentHighlights(inlineBuf.join("").replace(/[ \t]{2,}/g, " ").replace(/[ \t]+\n/g, "\n").trim());
        lines.push(indent + prefix + liText);
        for (let n = 0; n < nestedLists.length; n++) {
          if (nestedLists[n]) lines.push(nestedLists[n]);
        }
      }
      return lines.join("\n");
    };

    const renderTable = (tableNode) => {
      const rows = [];
      const collectRows = (node) => {
        for (let i = 0; i < node.children.length; i++) {
          const c = node.children[i];
          if (c.type !== "element") continue;
          if (c.tag === "tr") rows.push(c);
          else if (c.tag === "thead" || c.tag === "tbody" || c.tag === "tfoot") collectRows(c);
        }
      };
      collectRows(tableNode);
      if (!rows.length) return "";
      const mdRows = rows.map((tr) => {
        const cells = tr.children
          .filter((c) => c.type === "element" && (c.tag === "td" || c.tag === "th"))
          .map((c) => renderInlineChildren(c.children).replace(/\|/g, "\\|").replace(/\n+/g, " ").trim());
        return "| " + cells.join(" | ") + " |";
      });
      const colCount = rows[0].children.filter((c) => c.type === "element" && (c.tag === "td" || c.tag === "th")).length || 1;
      const sep = "| " + Array(colCount).fill("---").join(" | ") + " |";
      if (mdRows.length === 1) return mdRows[0] + "\n" + sep;
      return mdRows[0] + "\n" + sep + "\n" + mdRows.slice(1).join("\n");
    };

    const renderBlocks = (children) => {
      const blocks = [];
      let inlineRun = [];
      const flushInline = () => {
        if (!inlineRun.length) return;
        const txt = coalesceAdjacentHighlights(renderInlineChildren(inlineRun)).trim();
        inlineRun = [];
        if (txt) blocks.push(txt);
      };

      for (let i = 0; i < children.length; i++) {
        const node = children[i];
        if (!node) continue;
        if (node.type === "element") {
          const t = node.tag;
          if (/^h[1-6]$/.test(t)) {
            flushInline();
            const lvl = Number(t[1]);
            const headingTxt = renderInlineChildren(node.children).trim();
            if (headingTxt) blocks.push("#".repeat(lvl) + " " + headingTxt);
            continue;
          }
          if (t === "p") {
            flushInline();
            const pTxt = renderInlineChildren(node.children).trim();
            if (pTxt) blocks.push(pTxt);
            continue;
          }
          if (t === "div" || t === "section" || t === "article" || t === "main") {
            flushInline();
            const inner = renderBlocks(node.children);
            if (inner) blocks.push(inner);
            continue;
          }
          if (t === "blockquote") {
            flushInline();
            const inner = renderBlocks(node.children);
            if (inner) {
              blocks.push(inner.split("\n").map((l) => (l.trim() ? "> " + l : ">")).join("\n"));
            }
            continue;
          }
          if (t === "ul" || t === "ol") {
            flushInline();
            const listMd = renderList(node, t === "ol", 0);
            if (listMd) blocks.push(listMd);
            continue;
          }
          if (t === "pre") {
            flushInline();
            const rawPre = node.children.map((c) => {
              if (c.type === "text") return c.text;
              if (c.type === "element" && c.tag === "code") {
                return c.children.map((cc) => (cc.type === "text" ? cc.text : "")).join("");
              }
              return "";
            }).join("");
            blocks.push("```\n" + rawPre.replace(/\n$/, "") + "\n```");
            continue;
          }
          if (t === "table") {
            flushInline();
            const tbl = renderTable(node);
            if (tbl) blocks.push(tbl);
            continue;
          }
          if (t === "hr") {
            flushInline();
            blocks.push("---");
            continue;
          }
        }
        inlineRun.push(node);
      }
      flushInline();
      return blocks.join("\n\n");
    };

    const tree = parseHtmlTree(raw);
    const result = renderBlocks(tree.children)
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    return result;
  }

  function formatAnnotationWithHighlight(ann, slots, opts) {
    const a = unwrapItemData(ann);
    const o = opts && typeof opts === "object" ? opts : {};
    const mode = resolveHighlightMode(o);
    const palette = normalizePaletteSlots(slots);
    const rawColor = a.annotationColor || a.color || "#FFD400";
    const snap = snapColorToSlot(rawColor, palette);
    const text = cleanAnnotationText(a.annotationText || a.text || "").replace(/\r?\n+/g, " ").trim();
    const comment = cleanAnnotationText(a.annotationComment || a.comment || "").replace(/\r?\n+/g, " ").trim();
    const pageLabel = String(a.annotationPageLabel || a.pageLabel || "").trim();
    const uri = String(a.zoteroUri || "").trim();
    const label = String(a.displayLabel || "").trim();

    let quoted = text ? ("“" + text + "”") : "[Highlight]";
    if (text) {
      if (mode === "notetaker") {
        quoted = '<mark class="' + snap.slot.mark + '">' + quoted + "</mark>";
      } else if (mode === "zotero-html") {
        const parsed = parseCssColorToHex(rawColor);
        const hex = parsed ? parsed.hex.toLowerCase() : snap.hex.toLowerCase();
        quoted = '<span style="background-color: ' + hex + '80">' + quoted + "</span>";
      } else {
        quoted = "==" + quoted + "==";
      }
    }
    const citeParts = [];
    if (label) citeParts.push(label);
    if (pageLabel) citeParts.push("p. " + pageLabel);
    const citeStr = citeParts.join(", ");
    const citeOut = uri && citeStr
      ? (" ([" + citeStr + "](" + uri + "))")
      : (citeStr ? (" (" + citeStr + ")") : "");
    const tail = comment ? (" — *" + comment + "*") : "";
    return quoted + citeOut + tail;
  }

  function extractReflowParagraphsFromTextItems(items) {
    const raw = Array.isArray(items) ? items : [];
    const lineObjs = [];
    let curLine = null;

    for (let i = 0; i < raw.length; i++) {
      const it = raw[i];
      if (!it || typeof it.str !== "string") continue;
      const tr = Array.isArray(it.transform) ? it.transform : [1, 0, 0, 12, 0, 0];
      const y = Number(tr[5]) || 0;
      const h = Math.max(6, Math.abs(Number(tr[3]) || Number(it.height) || 12));
      const str = it.str;
      if (!str && !it.hasEOL) continue;

      if (!curLine || Math.abs(curLine.y - y) > h * 0.45) {
        if (curLine && curLine.text.trim()) lineObjs.push(curLine);
        curLine = { y, h, text: str };
      } else {
        const needSpace = curLine.text && str && !/\s$/.test(curLine.text) && !/^\s/.test(str);
        curLine.text += (needSpace ? " " : "") + str;
        curLine.h = Math.max(curLine.h, h);
      }
      if (it.hasEOL && curLine) {
        if (curLine.text.trim()) lineObjs.push(curLine);
        curLine = null;
      }
    }
    if (curLine && curLine.text.trim()) lineObjs.push(curLine);
    if (!lineObjs.length) return [];

    const heights = lineObjs.map((l) => l.h).sort((a, b) => a - b);
    const medianH = heights[Math.floor(heights.length / 2)] || 12;
    const paragraphs = [];
    let buf = "";
    let prev = null;

    for (let i = 0; i < lineObjs.length; i++) {
      const ln = lineObjs[i];
      const clean = ln.text.replace(/\s+/g, " ").trim();
      if (!clean) continue;
      if (!prev) {
        buf = clean;
        prev = ln;
        continue;
      }
      const gap = Math.abs(prev.y - ln.y);
      const isNewPara = gap > Math.max(medianH, prev.h) * 1.55;
      if (isNewPara) {
        if (buf.trim()) paragraphs.push(buf.trim());
        buf = clean;
      } else if (/-\s*$/.test(buf) && /^[a-z]/.test(clean)) {
        buf = buf.replace(/-\s*$/, "") + clean;
      } else {
        buf += " " + clean;
      }
      prev = ln;
    }
    if (buf.trim()) paragraphs.push(buf.trim());
    return paragraphs;
  }

  function sanitizeObsidianTag(rawTag) {
    let s = String(rawTag == null ? "" : rawTag).trim();
    if (!s) return "";
    s = s.replace(/^#+/, "");
    s = s.replace(/&/g, "_and_");
    s = s.replace(/\s+/g, "_");
    s = s.replace(/[^A-Za-z0-9_/-]/g, "");
    s = s.replace(/_+/g, "_").replace(/-+/g, "-").replace(/\/+/g, "/");
    s = s.replace(/^[_\-/]+|[_\-/]+$/g, "");
    return s;
  }

  function getSyncNoteButtonSpec(item) {
    if (!item || item.status === "missing" || !item.notePath) {
      return {
        text: "+ Import Note",
        icon: "file-plus-2",
        tone: "import",
        isPrimary: true,
        openNoteIsPrimary: false,
        tip: "Import Literature Note — Create this paper's Obsidian Markdown note (.md); future syncs keep your notes intact",
      };
    }
    if (item.status === "pending") {
      return {
        text: "Update Note",
        icon: "refresh-cw",
        tone: "delta",
        isPrimary: true,
        openNoteIsPrimary: false,
        tip: "Update Literature Note — Refresh metadata & highlights while keeping your notes and quote links intact",
      };
    }
    return {
      text: "Re-Sync Note",
      icon: "refresh-cw",
      tone: "neutral",
      isPrimary: false,
      openNoteIsPrimary: true,
      tip: "Re-Sync Literature Note — Already up to date; click to refresh metadata & highlights without overwriting your notes",
    };
  }

  function resolvePublicApiKeyArgs(first, second) {
    const a = String(first == null ? "" : first).trim();
    const b = String(second == null ? "" : second).trim();
    if (!a) return { libraryScope: "", itemKey: "" };
    const colonIdx = a.indexOf(":");
    if (colonIdx !== -1 && a.indexOf("/") !== -1) {
      return {
        libraryScope: a.slice(0, colonIdx).trim(),
        itemKey: a.slice(colonIdx + 1).trim().toUpperCase(),
      };
    }
    if (a.indexOf("/") !== -1) {
      return {
        libraryScope: a,
        itemKey: b.toUpperCase(),
      };
    }
    return {
      libraryScope: b,
      itemKey: a.toUpperCase(),
    };
  }

  function filterCollectionTreeNodes(nodes, query) {
    const list = Array.isArray(nodes) ? nodes : [];
    const qLow = String(query || "").trim().toLowerCase();
    if (!qLow) return list;
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const n = list[i];
      if (!n) continue;
      const selfMatch = String(n.name || "").toLowerCase().indexOf(qLow) !== -1
        || String(n.fullPath || "").toLowerCase().indexOf(qLow) !== -1;
      const kids = Array.isArray(n.children) && n.children.length
        ? filterCollectionTreeNodes(n.children, qLow)
        : [];
      if (selfMatch || kids.length > 0) {
        out.push(Object.assign({}, n, {
          children: kids,
          _autoExpand: kids.length > 0,
        }));
      }
    }
    return out;
  }

  const SUITE_COMPANION_DEFS = [
    { target: "library-sentinel", stage: "L0", pluginId: "taxonomy-zotero-sync", icon: "shield-check", tone: "sentinel", railCls: "is-rail-sentinel", label: "Library Sentinel", tip: "L0 · Library Sentinel — Open Right Sidebar (APA 7, Preprints, Filenames & Hygiene)" },
    { target: "taxonomy-notetaker", stage: "L1", pluginId: "taxonomy-notetaker", icon: "highlighter", tone: "notetaker", railCls: "is-rail-notetaker", label: "Taxonomy Note-Taker", tip: "L1 · Taxonomy Note-Taker — Open 9-Slot Coding Palette & Quick Tools" },
    { target: "qualitative-studio", stage: "L1.5", pluginId: "qualitative-studio", icon: "tags", tone: "qual", railCls: "is-rail-qual", label: "Qualitative Studio", tip: "L1.5 · Qualitative Studio — Open CAQDAS Workspace" },
    { target: "command-center", stage: "L2", pluginId: "taxonomy-pdf-triage", icon: "layout-dashboard", tone: "cc", railCls: "is-rail-cc", label: "Command Center", tip: "Aporia Atelier Command Center" },
    { target: "research-radar", stage: "L2", pluginId: "taxonomy-pdf-triage", icon: "radar", tone: "radar", railCls: "is-rail-radar", label: "Research Radar", tip: "L2 · Research Radar — Open Citation & Saturation Sidebar" },
    { target: "taxonomy-constellation", stage: "L3", pluginId: "taxonomy-constellation", icon: "sparkles", tone: "constellation", railCls: "is-rail-constellation", label: "Taxonomy Constellation", tip: "L3 · Taxonomy Constellation — Open Visual Literature Canvas" },
    { target: "evidence-loom", stage: "L3.5", pluginId: "evidence-loom", icon: "layers", tone: "loom", railCls: "is-rail-loom", label: "Evidence Loom", tip: "L3.5 · Evidence Loom — Open Manuscript Outliner" },
    { target: "citation-provenance", stage: "L4", pluginId: "citation-provenance", icon: "shield-check", tone: "shield", railCls: "is-rail-shield", label: "Citation Provenance Auditor", tip: "L4 · Citation Provenance Auditor — Open Audit Sidebar" },
    { target: "atelier-organon", stage: "L5", pluginId: "atelier-organon", icon: "compass", tone: "organon", railCls: "is-rail-organon", label: "Atelier Organon", tip: "L5 · Atelier Organon — Open AI Workbench" },
    { target: "vault-fleet-sync", stage: "L5", pluginId: "vault-fleet-sync", icon: "folder-sync", tone: "fleet", railCls: "is-rail-fleet", label: "Vault Fleet Sync", tip: "L5 · Vault Fleet Sync — Open Fleet Matrix" },
  ];

  function extractPdfAttachmentsForHygiene(rows) {
    const list = Array.isArray(rows) ? rows : [];
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const row = list[i];
      if (!row || typeof row !== "object") continue;
      const ch = Array.isArray(row.children) ? row.children : null;
      if (ch && ch.length > 0) {
        for (let ci = 0; ci < ch.length; ci++) {
          const kid = ch[ci];
          if (kid && kid.badge && kid.badge.kind === "pdf") {
            out.push({
              id: row.id || kid.id || null,
              key: String(kid.key || row.key || ""),
              parentKey: String(row.key || kid.parentKey || ""),
              filename: String(kid.filename || kid.title || kid.label || ""),
              title: String(row.title || kid.title || ""),
              creators: String(row.creators || ""),
              year: String(row.year || ""),
              citekey: String(row.citekey || ""),
            });
          }
        }
        continue;
      }
      const atts = Array.isArray(row.attachments) ? row.attachments : null;
      if (atts && atts.length > 0) {
        for (let ai = 0; ai < atts.length; ai++) {
          const att = atts[ai];
          if (!att) continue;
          const isPdf = !att.contentType || /pdf/i.test(String(att.contentType)) || /\.pdf$/i.test(String(att.filename || ""));
          if (!isPdf) continue;
          out.push({
            id: row.id || att.id || null,
            key: String(att.key || row.key || ""),
            parentKey: String(att.parentKey || row.key || ""),
            filename: String(att.filename || att.title || ""),
            title: String(att.title || row.title || ""),
            creators: String(att.creators || row.creators || ""),
            year: String(att.year || row.year || ""),
            citekey: String(att.citekey || row.citekey || ""),
          });
        }
        continue;
      }
      if (row.filename && /\.pdf$/i.test(String(row.filename))) {
        out.push({
          id: row.id || null,
          key: String(row.key || ""),
          parentKey: String(row.parentKey || row.key || ""),
          filename: String(row.filename),
          title: String(row.title || ""),
          creators: String(row.creators || ""),
          year: String(row.year || ""),
          citekey: String(row.citekey || ""),
        });
      }
    }
    return out;
  }

  function computeUnifiedHygieneSummary(rows, sentinelApi, opts) {
    const list = Array.isArray(rows) ? rows : [];
    const sApi = sentinelApi || (typeof globalThis !== "undefined" && globalThis.LibrarySentinelCore) || null;
    const pdfAttachments = extractPdfAttachmentsForHygiene(list);
    if (!sApi || typeof sApi.auditLibraryHygiene !== "function") {
      return {
        report: {
          apaIssues: [],
          metadataGaps: [],
          preprints: [],
          missingPdfs: [],
          brokenAttachments: [],
          duplicateDois: [],
          duplicateTitleYears: [],
          summary: {
            totalItems: list.length,
            apaCount: 0,
            metadataGapCount: 0,
            preprintCount: 0,
            missingPdfCount: 0,
            brokenAttachmentCount: 0,
            duplicateGroupCount: 0,
            duplicateItemCount: 0,
            healthScore: 100,
          },
        },
        tagCollisions: [],
        filenameIssues: [],
        pdfAttachments,
        hygieneScore: 100,
        counts: {
          totalItems: list.length,
          apaCount: 0,
          preprintCount: 0,
          missingPdfCount: 0,
          duplicateCount: 0,
          metadataGapCount: 0,
          tagCollisionCount: 0,
          filenameIssueCount: 0,
        },
      };
    }
    const report = sApi.auditLibraryHygiene(list, opts);
    const tagCollisions = typeof sApi.detectTagCaseCollisions === "function" ? sApi.detectTagCaseCollisions(list) : [];
    const onlyOpaqueOpt = opts && typeof opts.onlyOpaque === "boolean" ? opts.onlyOpaque : true;
    const filenameIssues = typeof sApi.lintAttachmentFilenames === "function"
      ? sApi.lintAttachmentFilenames(pdfAttachments, { onlyOpaque: onlyOpaqueOpt })
      : [];
    const summary = (report && report.summary) || {};
    const rawScore = typeof summary.healthScore === "number" && Number.isFinite(summary.healthScore) ? summary.healthScore : 100;
    const hygieneScore = Math.max(0, Math.min(100, Math.round(rawScore)));
    return {
      report,
      tagCollisions,
      filenameIssues,
      pdfAttachments,
      hygieneScore,
      counts: {
        totalItems: Number(summary.totalItems) || list.length,
        apaCount: Number(summary.apaCount) || 0,
        preprintCount: Number(summary.preprintCount) || 0,
        missingPdfCount: Number(summary.missingPdfCount) || 0,
        duplicateCount: Number(summary.duplicateGroupCount) || 0,
        metadataGapCount: Number(summary.metadataGapCount) || 0,
        tagCollisionCount: tagCollisions.length,
        filenameIssueCount: filenameIssues.length,
      },
    };
  }

  function normalizeSentinelCohortItems(rows, sentinelApi) {
    const list = Array.isArray(rows) ? rows : [];
    const sApi = sentinelApi || (typeof globalThis !== "undefined" && globalThis.LibrarySentinelCore) || null;
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const row = list[i];
      if (!row || typeof row !== "object") continue;
      const tags = Array.isArray(row.tags)
        ? row.tags.map((t) => String((t && t.tag) || t || "").trim()).filter(Boolean)
        : [];
      const lowTags = tags.map((t) => t.replace(/^#+/, "").toLowerCase());
      const extraStr = String(row.extra || "");
      const retracted = Boolean(
        row.retracted ||
        row.isRetracted ||
        /\bretract(?:ed|ion)\b|expression\s+of\s+concern/i.test(extraStr) ||
        lowTags.some((t) => t === "retracted" || t === "_retracted" || t === "retraction" || t.indexOf("retract") !== -1 || t === "expression-of-concern")
      );
      const preprintRes = sApi && typeof sApi.detectPreprintSource === "function" ? sApi.detectPreprintSource(row) : null;
      const isPreprint = Boolean(
        row.isPreprint ||
        String(row.itemType || "") === "preprint" ||
        (preprintRes && preprintRes.isPreprint)
      );
      const normDoi = sApi && typeof sApi.normalizeDoi === "function"
        ? sApi.normalizeDoi(row.doi || "")
        : String(row.doi || "").trim();
      out.push({
        key: String(row.key || row.itemKey || "").toUpperCase(),
        citekey: String(row.citekey || row.citationKey || "").trim(),
        doi: normDoi,
        title: String(row.title || "").trim(),
        itemType: String(row.itemType || "document").trim(),
        creators: String(row.creators || row.author || "").trim(),
        year: String(row.year || extractYear(row.date || "") || "").trim(),
        publicationTitle: String(row.publicationTitle || "").trim(),
        publisher: String(row.publisher || "").trim(),
        url: String(row.url || "").trim(),
        extra: extraStr,
        hasPdf: Boolean(row.hasPdf),
        notePath: row.notePath ? String(row.notePath) : null,
        tags,
        dateAdded: String(row.dateAdded || ""),
        dateModified: String(row.dateModified || row.modifiedAt || ""),
        retracted,
        isPreprint,
      });
    }
    return out;
  }

  function pickPdfReaderTabTitle(attTitle, filename, parentTitle, fallbackKey) {
    const clean = (v) => String(v || "").replace(/\s+/g, " ").trim();
    const isGeneric = (v) => !v || /^(?:pdf|full\s*text(?:\s*pdf)?|attachment|snapshot|document|file)$/i.test(v);
    const pTitle = clean(parentTitle);
    if (!isGeneric(pTitle)) return pTitle;
    const aTitle = clean(attTitle);
    if (!isGeneric(aTitle)) return aTitle;
    const fTitle = clean(filename).replace(/\.pdf$/i, "").trim();
    if (!isGeneric(fTitle)) return fTitle;
    return aTitle || clean(fallbackKey) || "Zotero PDF Reader";
  }

  const ZOTERO_SIDEBAR_COMPANION_ORDER = [
    "library-sentinel",
    "atelier-organon",
    "citation-provenance",
    "research-radar",
  ];

  function getInstalledSuiteCompanions(installedPluginsMap) {
    const map = installedPluginsMap && typeof installedPluginsMap === "object" ? installedPluginsMap : {};
    return SUITE_COMPANION_DEFS.filter((def) => Boolean(map[def.pluginId]));
  }

  function partitionInspectorRailCompanions(installedPluginsMapOrList) {
    const list = Array.isArray(installedPluginsMapOrList)
      ? installedPluginsMapOrList.filter((d) => d && typeof d === "object")
      : getInstalledSuiteCompanions(installedPluginsMapOrList);
    const sidebarIndex = new Map(ZOTERO_SIDEBAR_COMPANION_ORDER.map((t, idx) => [t, idx]));
    const apps = [];
    const sidebarCandidates = [];
    for (let i = 0; i < list.length; i++) {
      const def = list[i];
      if (sidebarIndex.has(def.target)) {
        sidebarCandidates.push(def);
      } else {
        apps.push(def);
      }
    }
    sidebarCandidates.sort((a, b) => (sidebarIndex.get(a.target) || 0) - (sidebarIndex.get(b.target) || 0));
    return {
      apps,
      sidebarApps: sidebarCandidates,
    };
  }

  function computeShiftRangeIds(orderedIds, anchorId, targetId) {
    const list = Array.isArray(orderedIds) ? orderedIds : [];
    const t = String(targetId || "");
    if (!t) return [];
    const ti = list.indexOf(t);
    if (ti === -1) return [];
    const a = String(anchorId || "");
    const ai = a ? list.indexOf(a) : -1;
    if (ai === -1) return [t];
    const start = Math.min(ai, ti);
    const end = Math.max(ai, ti);
    return list.slice(start, end + 1);
  }

  function collectCollectionDescendantKeys(node) {
    return collectDescendantCollectionKeys(node ? [node] : [], node && node.key);
  }

  function extractRowSuiteSignals(input) {
    const opts = input || {};
    const fm = opts.frontmatter && typeof opts.frontmatter === "object" ? opts.frontmatter : {};
    const tags = Array.isArray(opts.tags) ? opts.tags : [];
    const attachments = Array.isArray(opts.attachments) ? opts.attachments : [];
    const childNotes = Array.isArray(opts.childNotes) ? opts.childNotes : [];
    const tagLows = tags.map((t) => String(t || "").replace(/^#/, "").trim().toLowerCase()).filter(Boolean);
    const hasTag = (...cands) => cands.some((c) => tagLows.includes(c.toLowerCase()));

    const rawTier = String(_aaReadFm(fm, "readingTier") || "").trim();
    const tierLow = rawTier.toLowerCase();
    const verifiedCount = Number(_aaReadFm(fm, "verifiedCount") || 0) || 0;
    const rawLens = _aaReadFm(fm, "lensAlignment");
    const lensAlignment = rawLens !== undefined && rawLens !== null && rawLens !== ""
      ? String(rawLens).trim()
      : "";
    const noteTextHasRun = childNotes.some((n) => {
      const h = String((n && (n.note || n.rawHtml || n.label)) || "");
      return /AI Taxonomy Summary|tpt-run-v1/i.test(h);
    });

    let triageTier = "";
    let triageLabel = "";
    let triageTone = "";
    if (/full|pillar|tier\s*1|^1[_ ]/i.test(tierLow) || hasTag("triage-full-read", "phd full read", "full read")) {
      triageTier = rawTier || "Full Read";
      triageLabel = "Full";
      triageTone = "is-full";
    } else if (/skim|target|tier\s*2|^2[_ ]/i.test(tierLow) || hasTag("triage-skim", "phd skim")) {
      triageTier = rawTier || "Targeted Skim";
      triageLabel = "Skim";
      triageTone = "is-skim";
    } else if (/park|skip|off[- ]?target|tier\s*3|^3[_ ]/i.test(tierLow) || hasTag("triage-parked")) {
      triageTier = rawTier || "Parked";
      triageLabel = "Park";
      triageTone = "is-park";
    } else if (rawTier) {
      triageTier = rawTier;
      triageLabel = rawTier.length > 8 ? rawTier.slice(0, 7) + "…" : rawTier;
      triageTone = "is-triaged";
    } else if (verifiedCount > 0 || lensAlignment || noteTextHasRun) {
      triageTier = "Triaged";
      triageLabel = "Triaged";
      triageTone = "is-triaged";
    }

    let hasVisualBook = false;
    let visualBookKind = "";
    if (opts.hasExcalidraw) {
      hasVisualBook = true;
      visualBookKind = "excal";
    } else if (opts.hasSvg) {
      hasVisualBook = true;
      visualBookKind = "svg";
    } else if (typeof _aaReadFm(fm, "visualBook") === "string" && String(_aaReadFm(fm, "visualBook")).trim()) {
      const vbVal = String(_aaReadFm(fm, "visualBook"));
      hasVisualBook = true;
      visualBookKind = /\.excalidraw/i.test(vbVal) ? "excal" : (/\.svg/i.test(vbVal) ? "svg" : "pdf");
    } else if (attachments.some((a) => a && a.badge && a.badge.isVisualBook)) {
      const vb = attachments.find((a) => a && a.badge && a.badge.isVisualBook);
      hasVisualBook = true;
      visualBookKind = (vb && vb.badge && vb.badge.kind) || "pdf";
    } else if (hasTag("visual book", "visual-book")) {
      hasVisualBook = true;
      visualBookKind = "tag";
    }

    const rawAudit = String(_aaReadFm(fm, "auditStatus") || "").trim().toLowerCase();
    const rawScoreVal = _aaReadFm(fm, "auditScore");
    const scoreNum = rawScoreVal !== undefined && rawScoreVal !== null && rawScoreVal !== ""
      ? Number(rawScoreVal)
      : null;
    const provenanceScore = scoreNum !== null && Number.isFinite(scoreNum) ? Math.round(scoreNum) : null;
    let provenanceStatus = "";
    let provenanceTone = "";
    if (/retract|fail|error|bad/.test(rawAudit) || hasTag("provenance-retracted", "provenance-fail")) {
      provenanceStatus = rawAudit || "retracted";
      provenanceTone = "is-bad";
    } else if (/warn|partial|check|variance|concern/.test(rawAudit) || hasTag("provenance-warn", "provenance-partial")) {
      provenanceStatus = rawAudit || "warn";
      provenanceTone = "is-warn";
    } else if (/clean|pass|verified|ok/.test(rawAudit) || hasTag("provenance-clean", "provenance-verified") || provenanceScore !== null) {
      provenanceStatus = rawAudit || "clean";
      provenanceTone = provenanceScore !== null && provenanceScore < 60 ? "is-bad" : (provenanceScore !== null && provenanceScore < 90 ? "is-warn" : "is-ok");
    }

    let suiteRank = 0;
    if (provenanceTone === "is-bad") suiteRank = 500;
    else if (triageTone === "is-full") suiteRank = 400;
    else if (triageTone === "is-skim") suiteRank = 300;
    else if (triageTone === "is-triaged") suiteRank = 250;
    else if (triageTone === "is-park") suiteRank = 100;
    if (hasVisualBook) suiteRank += 40;
    if (provenanceStatus && provenanceTone !== "is-bad") suiteRank += 30;
    if (verifiedCount > 0) suiteRank += Math.min(20, verifiedCount);

    const tipLines = [];
    if (triageTier) {
      tipLines.push("Triage: " + triageTier + (verifiedCount > 0 ? " (" + verifiedCount + " verified)" : "") + (lensAlignment ? " · Lens " + lensAlignment : ""));
    } else {
      tipLines.push("Triage: Untriaged");
    }
    if (hasVisualBook) tipLines.push("Visual Book: " + visualBookKind.toUpperCase());
    if (provenanceStatus) {
      tipLines.push("Provenance: " + provenanceStatus + (provenanceScore !== null ? " (" + provenanceScore + "/100)" : ""));
    }

    return {
      triageTier,
      triageLabel,
      triageTone,
      verifiedCount,
      lensAlignment,
      hasVisualBook,
      visualBookKind,
      provenanceStatus,
      provenanceScore,
      provenanceTone,
      suiteRank,
      summaryTip: tipLines.join("\n"),
    };
  }

  function buildLocalWriteBridgeUrl(opts) {
    const port = sanitizeLocalPort(opts && opts.port);
    return "http://localhost:" + port + "/aporia-atelier/sync-write";
  }

  function buildObsidianNoteOpenUrl(vaultName, filePath) {
    const v = String(vaultName || "").trim();
    const f = String(filePath || "").replace(/\\/g, "/").replace(/^\/+/, "").trim();
    if (!f) return "";
    const parts = [];
    if (v) parts.push("vault=" + encodeURIComponent(v));
    parts.push("file=" + encodeURIComponent(f));
    return "obsidian://open?" + parts.join("&");
  }

  function escapeSyncHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function shouldSyncLiteratureNoteToZotero(settings) {
    const s = settings && typeof settings === "object" ? settings : {};
    if (s.enableWriteBackRequests === false) return false;
    if (s.syncLiteratureNotesBackToZotero === false) return false;
    const mode = String(s.syncLiteratureNoteMode || "link-and-note").toLowerCase();
    return mode !== "off";
  }

  const SYNC_LEGACY_MARK_SLOT = {
    "hl-yellow": "1",
    "hl-orange": "2",
    "hl-red": "3",
    "hl-green": "4",
    "hl-blue": "5",
    "hl-violet": "6",
    "hl-purple": "6",
    "hl-magenta": "7",
    "hl-pink": "7",
    "hl-gray": "8",
    "hl-grey": "8",
    "hl-slate": "8",
    "hl-white": "9",
  };

  function buildSyncSlotHexMap(opts) {
    const map = {};
    for (let i = 0; i < DEFAULT_SLOTS.length; i++) {
      map[String(DEFAULT_SLOTS[i].num)] = DEFAULT_SLOTS[i].hex;
    }
    const o = opts && typeof opts === "object" ? opts : {};
    const palSrc = o.palette || o.paletteSlots || o.slots || null;
    if (palSrc) {
      if (Array.isArray(palSrc) || (typeof palSrc === "object" && Array.isArray(palSrc.slots))) {
        const normSlots = normalizePaletteSlots(palSrc);
        for (let i = 0; i < normSlots.length; i++) {
          map[String(normSlots[i].num)] = normSlots[i].hex;
        }
      } else if (typeof palSrc === "object") {
        const keys = Object.keys(palSrc);
        for (let i = 0; i < keys.length; i++) {
          const m = /^(?:slot-?)?([1-9])$/i.exec(keys[i].trim());
          if (!m) continue;
          const v = palSrc[keys[i]];
          const hexVal = typeof v === "string" ? v : (v && typeof v === "object" ? v.hex : "");
          if (hexVal) map[m[1]] = normalizeHex(hexVal, map[m[1]]);
        }
      }
    }
    if (o.slotColors && typeof o.slotColors === "object") {
      const keys = Object.keys(o.slotColors);
      for (let i = 0; i < keys.length; i++) {
        const m = /^(?:slot-?)?([1-9])$/i.exec(keys[i].trim());
        if (m && o.slotColors[keys[i]]) {
          map[m[1]] = normalizeHex(o.slotColors[keys[i]], map[m[1]]);
        }
      }
    }
    return map;
  }

  function resolveMarkColorFromAttrs(attrs, slotHexMap, hlAlpha) {
    const s = String(attrs || "");
    const alpha = /^[0-9a-f]{2}$/i.test(String(hlAlpha || "")) ? String(hlAlpha).toLowerCase() : "80";

    // Identify slot number from data attributes or classes
    let slotNum = "";
    const dataSlotM = /\bdata-(?:taxonomy\s*=\s*["']?slot-|tnt-slot\s*=\s*["']?|slot\s*=\s*["']?)([1-9])["']?/i.exec(s);
    if (dataSlotM) slotNum = dataSlotM[1];
    if (!slotNum) {
      const clsSlotM = /\b(?:hl|hltr|ul)-slot-([1-9])\b|\btnt-s([1-9])\b/i.exec(s);
      if (clsSlotM) slotNum = clsSlotM[1] || clsSlotM[2];
    }
    if (!slotNum) {
      const legM = /\b(hl-(?:yellow|orange|red|green|blue|violet|purple|magenta|pink|gray|grey|slate|white))\b/i.exec(s);
      if (legM) slotNum = SYNC_LEGACY_MARK_SLOT[legM[1].toLowerCase()] || "";
    }

    // Check explicit inline background / background-color style
    const styleM = /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(s);
    if (styleM) {
      const styleVal = styleM[1] !== undefined ? styleM[1] : styleM[2];
      const bgM = /(?:^|;)\s*background(?:-color)?\s*:\s*([^;!]+)/i.exec(styleVal);
      if (bgM) {
        const rawBg = bgM[1].trim();
        const hex8M = /^#([0-9a-f]{6})([0-9a-f]{2})$/i.exec(rawBg);
        if (hex8M) {
          return { bgColor: "#" + hex8M[1].toLowerCase() + hex8M[2].toLowerCase(), slotNum };
        }
        const hex6M = /^#([0-9a-f]{6})$/i.exec(rawBg);
        if (hex6M) {
          return { bgColor: "#" + hex6M[1].toLowerCase() + alpha, slotNum };
        }
        const hex4M = /^#([0-9a-f])([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(rawBg);
        if (hex4M) {
          return {
            bgColor: ("#" + hex4M[1] + hex4M[1] + hex4M[2] + hex4M[2] + hex4M[3] + hex4M[3] + hex4M[4] + hex4M[4]).toLowerCase(),
            slotNum,
          };
        }
        const hex3M = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(rawBg);
        if (hex3M) {
          return {
            bgColor: ("#" + hex3M[1] + hex3M[1] + hex3M[2] + hex3M[2] + hex3M[3] + hex3M[3]).toLowerCase() + alpha,
            slotNum,
          };
        }
        const rgbM = /^rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)(?:\s*,\s*([0-9.]+))?\s*\)$/i.exec(rawBg);
        if (rgbM) {
          const baseHex = normalizeHex([Number(rgbM[1]), Number(rgbM[2]), Number(rgbM[3])], "#FFD400").toLowerCase();
          let aHex = alpha;
          if (rgbM[4] !== undefined && Number.isFinite(Number(rgbM[4]))) {
            const aByte = clampByte(Math.round(Math.max(0, Math.min(1, Number(rgbM[4]))) * 255));
            aHex = toHex2(aByte).toLowerCase();
          }
          return { bgColor: baseHex + aHex, slotNum };
        }
      }
    }

    const slotHex = (slotNum && slotHexMap[slotNum]) || slotHexMap["1"] || "#FFD400";
    return { bgColor: slotHex.toLowerCase() + alpha, slotNum };
  }

  function isMarkdownTableSeparatorLine(line) {
    const s = String(line || "").trim();
    if (!s || s.indexOf("-") === -1) return false;
    return /^\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)+\|?$/.test(s) || /^\|\s*:?-{2,}:?\s*\|$/.test(s);
  }

  function splitMarkdownTableRow(rowLine) {
    let s = String(rowLine || "").trim();
    if (s.startsWith("|")) s = s.slice(1);
    // Strip trailing unescaped pipe without lookbehinds
    if (s.endsWith("|")) {
      let bs = 0;
      for (let k = s.length - 2; k >= 0 && s[k] === "\\"; k--) bs++;
      if (bs % 2 === 0) s = s.slice(0, -1);
    }
    const cells = [];
    let cur = "";
    for (let i = 0; i < s.length; i++) {
      if (s[i] === "\\" && i + 1 < s.length && s[i + 1] === "|") {
        cur += "|";
        i++;
      } else if (s[i] === "|") {
        cells.push(cur.trim());
        cur = "";
      } else {
        cur += s[i];
      }
    }
    cells.push(cur.trim());
    return cells;
  }

  function parseBlockquoteDepth(line) {
    const s = String(line || "");
    let idx = 0;
    let depth = 0;
    const len = s.length;
    while (idx < len) {
      while (idx < len && (s[idx] === " " || s[idx] === "\t")) idx++;
      if (idx < len && s[idx] === ">") {
        depth++;
        idx++;
        if (idx < len && s[idx] === " ") idx++;
      } else {
        break;
      }
    }
    return { depth, content: s.slice(idx) };
  }

  function renderNestedBlockquoteLines(bqLines, inlineFn) {
    let html = "";
    let curDepth = 0;
    let hasParagraph = false;
    for (let k = 0; k < bqLines.length; k++) {
      const parsed = parseBlockquoteDepth(bqLines[k]);
      const targetDepth = Math.min(8, Math.max(1, parsed.depth));
      while (curDepth < targetDepth) {
        html += "<blockquote>";
        curDepth++;
      }
      while (curDepth > targetDepth) {
        html += "</blockquote>";
        curDepth--;
      }
      let txt = parsed.content.trim();
      if (k === 0 && targetDepth === 1) {
        txt = txt.replace(/^\[![^\]]+\][+-]?\s*/, "");
      }
      if (txt) {
        html += "<p>" + inlineFn(txt) + "</p>";
        hasParagraph = true;
      }
    }
    while (curDepth > 0) {
      html += "</blockquote>";
      curDepth--;
    }
    return hasParagraph ? html : "";
  }

  function convertObsidianLitNoteToZoteroSyncHtml(markdown, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const obsidianPath = String(o.obsidianPath || "").trim();
    const openUrl = String(o.openUrl || "").trim();
    const title = String(o.title || "Obsidian Literature Note").trim();
    const slotHexMap = buildSyncSlotHexMap(o);
    const hlAlpha = /^[0-9a-f]{2}$/i.test(String(o.highlightAlpha || "")) ? String(o.highlightAlpha).toLowerCase() : "80";
    const raw = String(markdown || "").replace(/\r\n?/g, "\n");
    // Strip YAML frontmatter safely (including optional UTF-8 BOM)
    const body = raw.replace(/^\uFEFF?---[ \t]*\n[\s\S]*?\n---[ \t]*(?:\n|$)/, "").trim();
    const lines = body.split("\n");
    const htmlParts = [];
    htmlParts.push("<h2>" + escapeSyncHtml(title) + "</h2>");
    if (openUrl && /^obsidian:\/\//i.test(openUrl)) {
      htmlParts.push('<p><a href="' + escapeSyncHtml(openUrl) + '">Open in Obsidian</a>' + (obsidianPath ? " &middot; <code>" + escapeSyncHtml(obsidianPath) + "</code>" : "") + "</p>");
    }
    let inList = false;
    const flushList = () => {
      if (inList) { htmlParts.push("</ul>"); inList = false; }
    };
    const inlineToSafeHtml = (ln) => {
      // Preserve Note-Taker <mark class="hl-..."> / <span style="color:..."> safely via placeholder tokens before escaping
      const tokens = [];
      const tokenize = (htmlFrag) => {
        const idx = tokens.length;
        tokens.push(htmlFrag);
        return "\u0000TOK" + idx + "\u0000";
      };
      let work = String(ln || "");
      // Convert <mark ...>inner</mark> safely while resolving slot/inline colors
      work = work.replace(/<mark\b([^>]*)>([\s\S]*?)<\/mark>/gi, (_m, attrs, inner) => {
        const resolved = resolveMarkColorFromAttrs(attrs, slotHexMap, hlAlpha);
        const slotAttr = resolved.slotNum ? ' data-tnt-slot="' + escapeSyncHtml(resolved.slotNum) + '"' : "";
        return tokenize('<span style="background-color: ' + resolved.bgColor + ';"' + slotAttr + ">" + escapeSyncHtml(inner.replace(/<[^>]+>/g, "")) + "</span>");
      });
      // Convert ==highlight== safely
      const defaultBg = (slotHexMap["1"] || "#FFD400").toLowerCase() + hlAlpha;
      work = work.replace(/==([^=\n]+)==/g, (_m, inner) => {
        return tokenize('<span style="background-color: ' + defaultBg + ';">' + escapeSyncHtml(inner) + "</span>");
      });
      // Convert Markdown links [label](url) safely (only http/https/zotero/obsidian)
      work = work.replace(/\[([^\]]+)\]\(((?:https?|zotero|obsidian):\/\/[^)\s]+)\)/gi, (_m, lbl, href) => {
        return tokenize('<a href="' + escapeSyncHtml(href) + '">' + escapeSyncHtml(lbl) + "</a>");
      });
      // Strip remaining raw HTML comments/tags before escaping
      work = work.replace(/<!--[\s\S]*?-->/g, "").replace(/<\/?[a-z][^>]*>/gi, "");
      work = escapeSyncHtml(work);
      // Basic bold/italic/code
      work = work.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
      work = work.replace(/`([^`\n]+)`/g, "<code>$1</code>");
      work = work.replace(/\u0000TOK(\d+)\u0000/g, (_m, idx) => tokens[Number(idx)] || "");
      return work;
    };
    for (let i = 0; i < lines.length && htmlParts.length < 400; i++) {
      const ln = lines[i].trim();
      if (!ln || /^<!--.*-->$/.test(ln)) { flushList(); continue; }
      const hM = /^(#{1,4})\s+(.*)$/.exec(ln);
      if (hM) {
        flushList();
        const lvl = Math.min(4, Math.max(2, hM[1].length + 1));
        htmlParts.push("<h" + lvl + ">" + inlineToSafeHtml(hM[2]) + "</h" + lvl + ">");
        continue;
      }
      // Markdown pipe table (header row + separator row + 0..N body rows)
      if (ln.indexOf("|") !== -1 && i + 1 < lines.length && isMarkdownTableSeparatorLine(lines[i + 1])) {
        flushList();
        const headerCells = splitMarkdownTableRow(ln);
        const colCount = Math.max(1, headerCells.length);
        const thead = "<thead><tr>" + headerCells.map((c) => "<th>" + inlineToSafeHtml(c) + "</th>").join("") + "</tr></thead>";
        i += 2;
        const bodyRows = [];
        while (i < lines.length) {
          const rowTrim = lines[i].trim();
          if (!rowTrim || rowTrim.indexOf("|") === -1 || /^(?:#{1,6}\s|>|<!--)/.test(rowTrim)) break;
          const cells = splitMarkdownTableRow(rowTrim);
          const padded = [];
          for (let ci = 0; ci < Math.max(colCount, cells.length); ci++) {
            padded.push("<td>" + inlineToSafeHtml(cells[ci] || "") + "</td>");
          }
          bodyRows.push("<tr>" + padded.join("") + "</tr>");
          i++;
        }
        i--;
        htmlParts.push("<table>" + thead + "<tbody>" + bodyRows.join("") + "</tbody></table>");
        continue;
      }
      const liM = /^[-*]\s+(.*)$/.exec(ln);
      if (liM) {
        if (!inList) { htmlParts.push("<ul>"); inList = true; }
        htmlParts.push("<li>" + inlineToSafeHtml(liM[1]) + "</li>");
        continue;
      }
      if (/^>/.test(ln)) {
        flushList();
        const bqLines = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) {
          bqLines.push(lines[i]);
          i++;
        }
        i--;
        const bqHtml = renderNestedBlockquoteLines(bqLines, inlineToSafeHtml);
        if (bqHtml) htmlParts.push(bqHtml);
        continue;
      }
      flushList();
      htmlParts.push("<p>" + inlineToSafeHtml(ln) + "</p>");
    }
    flushList();
    const pathAttr = obsidianPath ? ' data-obsidian-path="' + escapeSyncHtml(obsidianPath) + '"' : "";
    return '<div data-tnt-sync-zone="1"' + pathAttr + ">" + htmlParts.join("") + "</div>";
  }

  function classifySyncableSuiteAsset(filePath) {
    const p = String(filePath || "").replace(/\\/g, "/").trim();
    if (!p) return null;
    const low = p.toLowerCase();
    const base = p.split("/").pop() || p;
    if (low.includes("_visual_books/") || /(?:^|\/)vsa\s*[—–-]/i.test(p) || low.endsWith(".excalidraw.md")) {
      return { kind: "visual-book", prefix: "Visual Book — ", title: "Visual Book — " + base.replace(/\.(?:excalidraw\.md|md|svg|pdf)$/i, ""), tag: "aporia-visual-book" };
    }
    if (/ai taxonomy summary/i.test(base) || low.includes("_summaries/")) {
      return { kind: "ai-summary", prefix: "AI Taxonomy Summary — ", title: "AI Taxonomy Summary — " + base.replace(/\.md$/i, ""), tag: "aporia-ai-summary" };
    }
    if (low.includes("_constellation_exports/")) {
      return { kind: "constellation", prefix: "Constellation — ", title: "Constellation — " + base.replace(/\.(?:excalidraw\.md|md|svg|pdf|html)$/i, ""), tag: "aporia-constellation" };
    }
    return null;
  }

  // ── Smart Self-Heal, Error Classification & 5-State Status Helpers ────────

  function normalizeAnnotationPayloadForZotero(payload) {
    const src = payload && typeof payload === "object" ? payload : {};
    const out = Object.assign({}, src);
    if (out.annotationType !== undefined) {
      const rawType = String(out.annotationType || "highlight").trim().toLowerCase();
      out.annotationType = (rawType === "underline" || rawType === "note" || rawType === "image" || rawType === "ink")
        ? rawType
        : "highlight";
    }
    if (out.annotationColor !== undefined && out.annotationColor !== null && String(out.annotationColor).trim() !== "") {
      out.annotationColor = normalizeHex(out.annotationColor, "#FFD400").toLowerCase();
    }
    if (out.annotationSortIndex !== undefined) {
      const s = String(out.annotationSortIndex || "").trim();
      if (/^\d{5}\|\d{6}\|\d{5}$/.test(s)) {
        out.annotationSortIndex = s;
      } else {
        const parts = s.split("|");
        if (parts.length === 3 && parts.every((p) => /^\d+$/.test(p))) {
          out.annotationSortIndex = parts[0].slice(0, 5).padStart(5, "0") + "|" + parts[1].slice(0, 6).padStart(6, "0") + "|" + parts[2].slice(0, 5).padStart(5, "0");
        } else {
          out.annotationSortIndex = "00000|000000|00000";
        }
      }
    }
    if (out.annotationType && out.annotationType !== "highlight" && out.annotationType !== "underline") {
      if ("annotationText" in out) out.annotationText = "";
    }
    if (out.patch && typeof out.patch === "object") {
      out.patch = normalizeAnnotationPayloadForZotero(out.patch);
    }
    return out;
  }

  function classifySyncWriteOutcome(res) {
    const r = res && typeof res === "object" ? res : {};
    const status = Number(r.status || 0);
    const parsedJson = r.json && typeof r.json === "object"
      ? r.json
      : (!("json" in r) && typeof r.ok === "boolean" ? r : null);
    const hasStructuredJson = Boolean(
      parsedJson && (typeof parsedJson.error === "string" || typeof parsedJson.code === "string" || typeof parsedJson.ok === "boolean")
    );
    const rawCode = String((parsedJson && parsedJson.code) || r.code || "").trim().toUpperCase();
    const rawErr = String((parsedJson && parsedJson.error) || r.error || (status ? ("HTTP " + status) : "Network error")).trim();

    if (status >= 200 && status < 300 && (!parsedJson || parsedJson.ok !== false)) {
      return {
        ok: true,
        status,
        bridgeAlive: true,
        category: "ok",
        code: "OK",
        retryable: false,
        likelyPluginBug: false,
        selfHealable: null,
        error: "",
      };
    }

    if (status === 0 || /ECONNREFUSED|ERR_CONNECTION_REFUSED|network|timeout|aborted|fetch failed/i.test(rawErr)) {
      return {
        ok: false,
        status: status || 0,
        bridgeAlive: false,
        category: "offline",
        code: rawCode || "OFFLINE",
        retryable: true,
        likelyPluginBug: false,
        selfHealable: null,
        error: rawErr || "Zotero Local API unreachable",
      };
    }

    // Bare (non-JSON) 404 or 501 means the /aporia-atelier/sync-write endpoint itself is not registered
    if ((status === 404 || status === 501) && !hasStructuredJson) {
      return {
        ok: false,
        status,
        bridgeAlive: false,
        category: "bridge_unavailable",
        code: "BRIDGE_UNREGISTERED",
        retryable: true,
        likelyPluginBug: false,
        selfHealable: null,
        error: "Write Bridge endpoint not registered in Zotero (restart Zotero Desktop to activate)",
      };
    }

    // Structured JSON response means the Write Bridge IS alive and handled the request!
    if (status === 429 || status === 503) {
      return {
        ok: false,
        status,
        bridgeAlive: true,
        category: "rate_limit",
        code: rawCode || "TRANSIENT_BUSY",
        retryable: true,
        likelyPluginBug: false,
        selfHealable: null,
        error: rawErr,
      };
    }

    if (status === 412 || rawCode === "VERSION_CONFLICT") {
      return {
        ok: false,
        status: status || 412,
        bridgeAlive: true,
        category: "version_conflict",
        code: rawCode || "VERSION_CONFLICT",
        retryable: true,
        likelyPluginBug: false,
        selfHealable: "refetch_version",
        error: rawErr,
      };
    }

    if (status === 403 || rawCode === "READ_ONLY_LIBRARY" || /read-only/i.test(rawErr)) {
      return {
        ok: false,
        status: status || 403,
        bridgeAlive: true,
        category: "read_only",
        code: rawCode || "READ_ONLY_LIBRARY",
        retryable: false,
        likelyPluginBug: false,
        selfHealable: null,
        error: rawErr,
      };
    }

    if (
      status === 404 ||
      /NOT_FOUND/.test(rawCode) ||
      /not found/i.test(rawErr)
    ) {
      return {
        ok: false,
        status: status || 404,
        bridgeAlive: true,
        category: "not_found",
        code: rawCode || "ITEM_NOT_FOUND",
        retryable: false,
        likelyPluginBug: false,
        selfHealable: "relocate_scope",
        error: rawErr,
      };
    }

    const isAnnotationSchemaErr =
      rawCode === "INVALID_DATA" ||
      /Invalid annotation color|ZoteroInvalidDataError|annotationText|sortIndex/i.test(rawErr);

    if (isAnnotationSchemaErr) {
      return {
        ok: false,
        status: status || 400,
        bridgeAlive: true,
        category: "schema_bug",
        code: rawCode || "INVALID_DATA",
        retryable: false,
        likelyPluginBug: true,
        selfHealable: "normalize_annotation",
        error: rawErr,
      };
    }

    if (status >= 400 && status < 500) {
      return {
        ok: false,
        status,
        bridgeAlive: true,
        category: "schema_bug",
        code: rawCode || "BAD_REQUEST",
        retryable: false,
        likelyPluginBug: true,
        selfHealable: null,
        error: rawErr,
      };
    }

    return {
      ok: false,
      status: status || 500,
      bridgeAlive: true,
      category: "server_bug",
      code: rawCode || "INTERNAL_ERROR",
      retryable: false,
      likelyPluginBug: true,
      selfHealable: null,
      error: rawErr,
    };
  }

  function isLibraryDeltaUnchanged(prevLib, prevCursor, itemsRes) {
    const cursor = Number(prevCursor || 0);
    if (!Number.isFinite(cursor) || cursor <= 0) return false;
    if (!prevLib || !Array.isArray(prevLib.items) || !Array.isArray(prevLib.collections)) return false;
    if (!itemsRes || !itemsRes.ok || itemsRes.truncated) return false;
    if (Array.isArray(itemsRes.items) && itemsRes.items.length > 0) return false;
    const lmv = Number(itemsRes.lastModifiedVersion || 0);
    if (!Number.isFinite(lmv) || lmv <= 0) return Boolean(itemsRes.notModified);
    // Strict equality: a lower server version (e.g. Zotero backup restore/profile switch) must trigger a full resync
    return lmv === cursor;
  }

  const SYNC_SAFE_UPPER_WORDS = new Set([
    "CONFLICT", "READONLY", "NOTFOUND", "INTERNAL", "REJECTED", "DISABLED",
    "PROTOCOL", "ENDPOINT", "RESPONSE", "METADATA", "DATABASE", "SETTINGS",
    "LOCATION", "OVERFLOW", "MISMATCH", "BADVALUE", "NOACCESS", "TIMEDOUT",
    "UNLINKED", "REDIRECT", "FINISHED", "ACCEPTED", "MODIFIED", "REQUIRED",
  ]);
  const SYNC_SAFE_QUOTED_RE = /^(?:#[0-9A-Fa-f]{6}|<(?:path|redacted|KEY|SECRET|email|url)>|[a-z0-9._:/-]{1,28})$/;

  function sanitizeSyncErrorMessageForReport(rawMsg) {
    let s = String(rawMsg || "Unknown sync error").trim();
    // Prevent code-fence breakouts and collapse newlines first
    s = s.replace(/`{3,}/g, "'''").replace(/~{3,}/g, "~ ~ ~").replace(/<!--/g, "‹!--").replace(/-->/g, "-- >").replace(/[\r\n]+/g, " ");
    // Strip obsidian://, zotero://, and file:/// URIs
    s = s.replace(/obsidian:\/\/[^\s"'`]+/gi, "obsidian://<redacted>");
    s = s.replace(/zotero:\/\/[^\s"'`]+/gi, "zotero://<redacted>");
    s = s.replace(/file:\/\/\/[^\s"'`]+/gi, "file:///<redacted>");
    // Strip Zotero numeric user/group IDs in URLs or routes
    s = s.replace(/\/(users|groups)\/\d+/gi, "/$1/<id>");
    // Strip URL basic auth credentials and private Tailscale/LAN/RFC1918 URLs
    s = s.replace(/(https?:\/\/)[^/\s@"'`]+@/gi, "$1<SECRET>@");
    s = s.replace(
      /https?:\/\/(?:[^\s/"'`]*\.ts\.net|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3})(?::\d+)?[^\s"'`]*/gi,
      "<url>"
    );
    // Strip emails
    s = s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "<email>");
    // Strip API keys, Bearer/Basic/Zotero-API-Key headers, AWS/GitHub/Google/Groq/xAI/Perplexity/HF tokens, JWTs, query/field secrets
    s = s.replace(/\b(Bearer|Basic|Zotero-API-Key)\s*[:=]?\s*[0-9A-Za-z._~+/=-]{8,}/gi, "$1 <SECRET>");
    s = s.replace(
      /(^|[^A-Za-z0-9])(?:sk-(?:ant-|proj-|or-v1-|live-|test-)?[A-Za-z0-9_-]{8,}|gsk_[0-9A-Za-z_]{16,}|(?:xai|pplx)-[0-9A-Za-z_-]{16,}|hf_[0-9A-Za-z]{16,}|gh[pousr]_[A-Za-z0-9]{12,}|github_pat_[A-Za-z0-9_]{16,}|AIza[0-9A-Za-z_-]{16,}|(?:AKIA|ASIA)[0-9A-Z]{16}|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})(?![A-Za-z0-9])/g,
      "$1<SECRET>"
    );
    s = s.replace(/([?&](?:key|api_key|apikey|token|secret)=)[^&\s"'`]+/gi, "$1<SECRET>");
    s = s.replace(/((?:frontierApiKey|fastApiKey|apiKey|api_key|zoteroApiKey|githubToken)\s*[:=]\s*["']?)[^\s"',;})]+/gi, "$1<SECRET>");
    // Preserve known safe local bridge API routes before generic POSIX path redaction
    const preservedRoutes = [];
    s = s.replace(/\/(?:aporia-atelier|connector|api)\/[A-Za-z0-9/_-]+/g, (route) => {
      const tok = `\u0000ROUTE${preservedRoutes.length}\u0000`;
      preservedRoutes.push(route);
      return tok;
    });
    // Strip UNC network shares, Windows drive paths, home-relative, and POSIX paths
    s = s.replace(
      /\\\\[A-Za-z0-9._-]+\\(?:[^\s"'`:;,)]| (?![A-Za-z]:[\\/]|(?:and|or|vs|while|during|failed|error)\b)(?=[A-Za-z0-9._(-]))+/g,
      "<path>"
    );
    s = s.replace(
      /\b[A-Za-z]:[\\/](?![\\/])(?:[^\s"'`\\/:;,)]+(?: (?![A-Za-z]:[\\/]|(?:and|or|vs|while|during|failed|error)\b)[A-Za-z0-9._()-]+)*[\\/])*[^\s"'`\\/:;,)]+(?: (?![A-Za-z]:[\\/]|(?:and|or|vs|while|during|failed|error)\b)[A-Za-z0-9._()-]+)*/g,
      "<path>"
    );
    s = s.replace(
      /~\/(?:[^\s"'`:;,)]| (?![A-Za-z]:[\\/]|(?:and|or|vs|while|during|failed|error)\b)(?=[A-Za-z0-9._(-]))+/g,
      "<path>"
    );
    s = s.replace(
      /\/(?:home|Users|mnt|var|etc|opt|tmp|media|run|srv|private|Volumes)\/(?:[^\s"'`:;,)]| (?![A-Za-z]:[\\/]|(?:and|or|vs|while|during|failed|error)\b)(?=[A-Za-z0-9._(-]))+/g,
      "<path>"
    );
    s = s.replace(/(?:\/[A-Za-z0-9._-]+){2,}/g, "<path>");
    if (preservedRoutes.length) {
      s = s.replace(/\u0000ROUTE(\d+)\u0000/g, (_, idx) => preservedRoutes[Number(idx)] || "");
    }
    // Redact quoted strings unless matching explicit safe technical literals (hex colors, placeholders, route/action tokens)
    const scrubQuoted = (openQ, inner, closeQ) => {
      if (SYNC_SAFE_QUOTED_RE.test(inner)) return `${openQ}${inner}${closeQ}`;
      return `${openQ}<redacted>${closeQ}`;
    };
    s = s.replace(/"([^"\n]*)"/g, (_, inner) => scrubQuoted('"', inner, '"'));
    s = s.replace(/'([^'\n]*)'/g, (_, inner) => scrubQuoted("'", inner, "'"));
    s = s.replace(/“([^”\n]*)”/g, (_, inner) => scrubQuoted("“", inner, "”"));
    // Strip 8-char uppercase Zotero item keys (preserving known English/HTTP status words)
    s = s.replace(/\b[A-Z0-9]{8}\b/g, (m) => (SYNC_SAFE_UPPER_WORDS.has(m) ? m : "<KEY>"));
    const extScrubber =
      typeof globalThis !== "undefined"
        ? (globalThis.AtelierOrganonCore && typeof globalThis.AtelierOrganonCore.scrubDiagnosticText === "function"
            ? globalThis.AtelierOrganonCore.scrubDiagnosticText
            : globalThis.AporiaPipelineGuideCore && typeof globalThis.AporiaPipelineGuideCore.scrubDiagnosticText === "function"
            ? globalThis.AporiaPipelineGuideCore.scrubDiagnosticText
            : null)
        : null;
    if (extScrubber) {
      const res = extScrubber(s);
      s = typeof res === "string" ? res : res && typeof res.text === "string" ? res.text : s;
    }
    return s.replace(/`{3,}/g, "'''").slice(0, 180);
  }

  function buildScrubbedSyncBugReport(errors, meta) {
    const list = Array.isArray(errors) ? errors : [];
    const m = meta && typeof meta === "object" ? meta : {};
    const safeToken = (val, fallback) => {
      const clean = String(val || "").replace(/[^a-zA-Z0-9._:-]/g, "").slice(0, 48);
      return clean || fallback;
    };
    const bySig = new Map();
    for (let i = 0; i < list.length; i++) {
      const e = list[i] || {};
      const errObj = e.error && typeof e.error === "object" ? e.error : e;
      const status = Number(errObj.status || 0);
      const code = safeToken(String(errObj.code || "ERROR").toUpperCase(), "ERROR");
      const action = safeToken(String(errObj.action || e.bucket || "sync-write"), "sync-write");
      const cleanMsg = sanitizeSyncErrorMessageForReport(errObj.message || errObj.error || "Sync write rejected");
      const sig = `${action}|${status}|${code}|${cleanMsg}`;
      if (!bySig.has(sig)) {
        bySig.set(sig, { action, status, code, message: cleanMsg, count: 1, likelyPluginBug: Boolean(errObj.likelyPluginBug) });
      } else {
        bySig.get(sig).count += 1;
      }
    }
    const groups = Array.from(bySig.values());
    const primary = groups[0] || { action: "sync-write", status: 500, code: "ERROR", message: "Zotero sync write failed", count: 1 };
    const activeIssue = `Zotero Desk sync error (${primary.code}${primary.status ? " HTTP " + primary.status : ""}): ${primary.message}`;
    const lines = [
      "Automated scrubbed diagnostics from Zotero Desk 2-Way Sync:",
      `- Plugin Version: v${String(m.pluginVersion || PLUGIN_VERSION)}`,
      `- Zotero Local API (:${Number(m.localPort) || 23119}): ${m.localOnline ? "Online" : "Offline"}`,
      `- Zotero Write Bridge (/aporia-atelier/sync-write): ${m.writeBridgeOnline ? ("Online" + (m.writeBridgeVersion ? " v" + m.writeBridgeVersion : "")) : "Offline"}`,
      `- Failed Queue Entries: ${list.length} (${groups.length} distinct signature(s))`,
      "",
      "Error Signatures (zero vault paths, note titles, or quotes included):",
    ];
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      lines.push(`- [${g.count}x] action=${g.action} status=${g.status} code=${g.code} msg="${g.message}"`);
    }
    return {
      activeIssue: activeIssue.slice(0, 140),
      promptText: lines.join("\n"),
      fingerprint: groups.map((g) => `${g.action}:${g.status}:${g.code}`).sort().join(";"),
      groups,
    };
  }

  function resolveStatusBarState(opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const port = Number(o.port) || ZOTERO_LOCAL_DEFAULT_PORT;
    const isSyncing = Boolean(o.isSyncing);
    const isQuietSync = Boolean(o.isQuietSync);
    const online = Boolean(o.online);
    const wbOnline = Boolean(o.writeBridgeOnline);
    const queuedCount = Math.max(0, Number(o.queuedCount) || 0);
    const errorCount = Math.max(0, Number(o.errorCount) || 0);
    const bugErrorCount = Math.max(0, Number(o.bugErrorCount) || 0);
    const unmatchedCount = Math.max(0, Number(o.unmatchedCount) || 0);
    const hasWebApiFallback = Boolean(o.hasWebApiFallback);
    const topError = String(o.topError || "").trim();
    const wbVer = String(o.writeBridgeVersion || "").trim();
    const wbTag = wbOnline
      ? ` · Local 2-Way Write Bridge Ready${wbVer ? " (v" + wbVer + ")" : ""}`
      : (hasWebApiFallback ? " · Web API Write-Back Ready" : " · Read-Only");

    if (isSyncing && !isQuietSync) {
      return {
        state: "syncing",
        statusBarClass: "is-syncing",
        dotClass: "is-cyan",
        headerPillClass: "is-syncing",
        headerLabel: "Syncing",
        label: `Zotero :${port} · Syncing…`,
        tooltip: `Zotero Local HTTP API (localhost:${port}) — Syncing…${wbTag} · Left-click: Sync Settings · Right-click: Menu`,
      };
    }

    if (errorCount > 0) {
      const reasonPart = topError ? ` (${topError.slice(0, 96)})` : "";
      const unmatchedPart = unmatchedCount > 0 ? ` · ${unmatchedCount} unmatched` : "";
      const bugHint = bugErrorCount > 0
        ? " · Left-click: Inspect & Report via Suite Doctor"
        : " · Left-click: Inspect & Resolve Queue";
      return {
        state: "error",
        statusBarClass: "is-error",
        dotClass: "is-red",
        headerPillClass: "is-error",
        headerLabel: `Error (${errorCount})`,
        label: `Zotero :${port} · ${errorCount} error${errorCount === 1 ? "" : "s"}`,
        tooltip: `Zotero Sync Error (localhost:${port}) — ${errorCount} edit(s) could not sync${unmatchedPart}${reasonPart}${wbTag}${bugHint} · Right-click: Menu`,
      };
    }

    if (!online) {
      if (queuedCount > 0) {
        return {
          state: "queued",
          statusBarClass: "is-pending",
          dotClass: "is-yellow",
          headerPillClass: "is-outdated",
          headerLabel: `Queued (${queuedCount})`,
          label: `Zotero :${port} · Offline (${queuedCount} queued)`,
          tooltip: `Zotero Local HTTP API Offline (localhost:${port}) — ${queuedCount} local edit(s) safely queued until Zotero opens · Left-click: Sync Settings · Right-click: Sync & Menu`,
        };
      }
      return {
        state: "offline",
        statusBarClass: "is-offline",
        dotClass: "is-offline",
        headerPillClass: "is-offline",
        headerLabel: "Offline",
        label: `Zotero :${port} · Offline`,
        tooltip: `Zotero Local HTTP API Offline (localhost:${port}) — Left-click: Sync Settings · Right-click: Sync & Menu`,
      };
    }

    if (queuedCount > 0) {
      return {
        state: "queued",
        statusBarClass: "is-pending",
        dotClass: "is-yellow",
        headerPillClass: "is-outdated",
        headerLabel: `Sync (${queuedCount})`,
        label: `Zotero :${port} · ${queuedCount} queued`,
        tooltip: `Zotero Local HTTP API (localhost:${port}) — ${queuedCount} local edit(s) queued to push${wbTag} · Left-click: Sync Settings · Right-click: Sync & Menu`,
      };
    }

    return {
      state: "ok",
      statusBarClass: "is-ok",
      dotClass: "is-green",
      headerPillClass: "is-ok",
      headerLabel: "Synced",
      label: `Zotero :${port}${wbOnline ? " · 2-Way" : " · Online"}`,
      tooltip: `Zotero Local HTTP API Online (localhost:${port})${wbTag} · Left-click: Sync Settings · Right-click: Sync & Menu`,
    };
  }

  function parseRowCreatorObjects(row) {
    if (!row || typeof row !== "object") return [];
    const d = unwrapItemData(row);
    const arrSource = Array.isArray(row.rawCreators) && row.rawCreators.length
      ? row.rawCreators
      : (Array.isArray(d.creators) && d.creators.length ? d.creators : null);
    if (arrSource) {
      return arrSource
        .map((c) => {
          if (!c || typeof c !== "object") return null;
          if (c.name && !c.lastName && !c.firstName) return { creatorType: c.creatorType || "author", name: String(c.name).trim() };
          return {
            creatorType: c.creatorType || "author",
            firstName: String(c.firstName || "").trim(),
            lastName: String(c.lastName || "").trim(),
          };
        })
        .filter((c) => c && (c.name || c.lastName || c.firstName));
    }
    const rawStr = String(row.creatorsFull || row.creators || "").trim();
    if (!rawStr) return [];
    const parts = rawStr
      .replace(/\s+et\s+al\.?$/i, "")
      .split(/\s*(?:;|&\s+|\band\b)\s*/i)
      .map((s) => s.trim())
      .filter(Boolean);
    return parts.map((p) => {
      if (p.includes(",")) {
        const segs = p.split(",");
        return { creatorType: "author", lastName: segs[0].trim(), firstName: segs.slice(1).join(",").trim() };
      }
      const ws = p.split(/\s+/);
      if (ws.length >= 2) {
        return { creatorType: "author", firstName: ws.slice(0, -1).join(" "), lastName: ws[ws.length - 1] };
      }
      return { creatorType: "author", name: p };
    });
  }

  function formatInTextCitation(row, style, opts) {
    if (!row) return "";
    const st = String(style || "apa7").toLowerCase();
    const o = opts && typeof opts === "object" ? opts : {};
    const rawLoc = o.pageLabel != null ? String(o.pageLabel).trim() : "";
    const cleanLoc = rawLoc.replace(/^pp?\.\s*/i, "").trim();
    const pPrefix = /[–\-,]/.test(cleanLoc) ? "pp. " : "p. ";

    if (st === "pandoc" || st === "citekey" || st === "markdown") {
      const ck = String(row.citekey || row.key || "item").trim();
      return cleanLoc ? `[@${ck}, ${pPrefix}${cleanLoc}]` : `[@${ck}]`;
    }
    if (st === "ieee") {
      const idx = Number.isFinite(Number(o.indexNum)) && Number(o.indexNum) > 0 ? Number(o.indexNum) : 1;
      return cleanLoc ? `[${idx}, ${pPrefix}${cleanLoc}]` : `[${idx}]`;
    }
    const creators = parseRowCreatorObjects(row);
    const year = formatCompositePublicationYear(row) || "n.d.";
    const leadSurname = creators.length
      ? (creators[0].lastName || creators[0].name || "Unknown")
      : (String(row.creators || "").split(/[,;&]/)[0].trim() || "Unknown");
    let authorStr = leadSurname;
    if (creators.length === 2) {
      const sec = creators[1].lastName || creators[1].name || "";
      authorStr = st === "mla9" || st === "chicago" ? `${leadSurname} and ${sec}` : `${leadSurname} & ${sec}`;
    } else if (creators.length >= 3 || /\bet\s+al\.?/i.test(String(row.creators || ""))) {
      authorStr = `${leadSurname} et al.`;
    }
    if (st === "mla9") {
      return cleanLoc ? `(${authorStr} ${cleanLoc})` : `(${authorStr})`;
    }
    if (st === "chicago") {
      return cleanLoc ? `(${authorStr} ${year}, ${cleanLoc})` : `(${authorStr} ${year})`;
    }
    return cleanLoc ? `(${authorStr}, ${year}, ${pPrefix}${cleanLoc})` : `(${authorStr}, ${year})`;
  }

  function formatBibliographyEntry(row, style, indexNum) {
    if (!row || typeof row !== "object") return "";
    const st = String(style || "apa7").toLowerCase();
    const creators = parseRowCreatorObjects(row);
    const title = String(row.title || row.displayLabel || "Untitled").trim().replace(/\.+$/, "");
    const year = String(row.year || extractYear(row.date || "") || "n.d.").trim() || "n.d.";
    const origYear = extractOriginalDate(row);
    const pub = String(row.publicationTitle || "").trim();
    const publisher = String(row.publisher || "").trim();
    const place = String(row.place || "").trim();
    const vol = String(row.volume || "").trim();
    const iss = String(row.issue || "").trim();
    const pages = String(row.pages || "").trim();
    const doiClean = String(row.doi || "").trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
    const doiUrl = doiClean ? `https://doi.org/${doiClean}` : "";
    const urlStr = doiUrl || String(row.url || "").trim();
    const citekey = String(row.citekey || row.key || "item").trim();

    if (st === "bibtex") {
      const itemType = String(row.itemType || "journalArticle");
      const bibType =
        itemType === "book" ? "book"
        : itemType === "bookSection" ? "incollection"
        : itemType === "conferencePaper" ? "inproceedings"
        : itemType === "thesis" ? "phdthesis"
        : itemType === "report" ? "techreport"
        : "article";
      const authorBib = creators.length
        ? creators.map((c) => (c.lastName && c.firstName ? `${c.lastName}, ${c.firstName}` : (c.lastName || c.name || ""))).filter(Boolean).join(" and ")
        : String(row.creators || "").trim();
      const escBib = (v) => String(v || "").replace(/[{}]/g, "");
      const fields = [];
      if (title) fields.push(`  title = {${escBib(title)}}`);
      if (authorBib) fields.push(`  author = {${escBib(authorBib)}}`);
      if (pub) fields.push(`  ${bibType === "incollection" || bibType === "inproceedings" ? "booktitle" : "journal"} = {${escBib(pub)}}`);
      if (year && year !== "n.d.") fields.push(`  year = {${escBib(year)}}`);
      if (vol) fields.push(`  volume = {${escBib(vol)}}`);
      if (iss) fields.push(`  number = {${escBib(iss)}}`);
      if (pages) fields.push(`  pages = {${escBib(pages)}}`);
      if (publisher) fields.push(`  publisher = {${escBib(publisher)}}`);
      if (place) fields.push(`  address = {${escBib(place)}}`);
      if (doiClean) fields.push(`  doi = {${escBib(doiClean)}}`);
      if (row.isbn) fields.push(`  isbn = {${escBib(row.isbn)}}`);
      if (row.issn) fields.push(`  issn = {${escBib(row.issn)}}`);
      if (row.url && !doiClean) fields.push(`  url = {${escBib(row.url)}}`);
      if (row.abstractNote) fields.push(`  abstract = {${escBib(row.abstractNote)}}`);
      return `@${bibType}{${citekey},\n${fields.join(",\n")}\n}`;
    }

    if (st === "ris") {
      const itemType = String(row.itemType || "journalArticle");
      const risType =
        itemType === "book" ? "BOOK"
        : itemType === "bookSection" ? "CHAP"
        : itemType === "conferencePaper" ? "CONF"
        : itemType === "thesis" ? "THES"
        : itemType === "report" ? "RPRT"
        : "JOUR";
      const lines = [`TY  - ${risType}`];
      if (title) lines.push(`TI  - ${title}`);
      if (creators.length) {
        for (let i = 0; i < creators.length; i++) {
          const c = creators[i];
          lines.push(`AU  - ${c.lastName && c.firstName ? `${c.lastName}, ${c.firstName}` : (c.lastName || c.name || "")}`);
        }
      } else if (row.creators) {
        lines.push(`AU  - ${row.creators}`);
      }
      if (pub) lines.push(`T2  - ${pub}`);
      if (year && year !== "n.d.") lines.push(`PY  - ${year}`);
      if (vol) lines.push(`VL  - ${vol}`);
      if (iss) lines.push(`IS  - ${iss}`);
      if (pages) lines.push(`SP  - ${pages}`);
      if (publisher) lines.push(`PB  - ${publisher}`);
      if (place) lines.push(`CY  - ${place}`);
      if (doiClean) lines.push(`DO  - ${doiClean}`);
      if (urlStr) lines.push(`UR  - ${urlStr}`);
      if (row.abstractNote) lines.push(`AB  - ${String(row.abstractNote).replace(/\r?\n/g, " ")}`);
      if (Array.isArray(row.tags)) {
        for (let ti = 0; ti < row.tags.length; ti++) {
          if (row.tags[ti]) lines.push(`KW  - ${row.tags[ti]}`);
        }
      }
      lines.push("ER  - ");
      return lines.join("\n");
    }

    if (st === "csl-json" || st === "csljson") {
      const itemType = String(row.itemType || "journalArticle");
      const cslType =
        itemType === "book" ? "book"
        : itemType === "bookSection" ? "chapter"
        : itemType === "conferencePaper" ? "paper-conference"
        : itemType === "thesis" ? "thesis"
        : itemType === "report" ? "report"
        : "article-journal";
      const obj = {
        id: citekey,
        type: cslType,
        title,
      };
      if (creators.length) {
        obj.author = creators.map((c) => (c.name ? { literal: c.name } : { family: c.lastName || "", given: c.firstName || "" }));
      } else if (row.creators) {
        obj.author = [{ literal: String(row.creators) }];
      }
      if (year && /^\d{3,4}$/.test(year)) obj.issued = { "date-parts": [[Number(year)]] };
      else if (year && year !== "n.d.") obj.issued = { literal: year };
      if (origYear && origYear !== year) {
        obj["original-date"] = /^\d{3,4}$/.test(origYear)
          ? { "date-parts": [[Number(origYear)]] }
          : { literal: origYear };
      }
      if (pub) obj["container-title"] = pub;
      if (vol) obj.volume = vol;
      if (iss) obj.issue = iss;
      if (pages) obj.page = pages;
      if (publisher) obj.publisher = publisher;
      if (place) obj["publisher-place"] = place;
      if (doiClean) obj.DOI = doiClean;
      if (urlStr) obj.URL = urlStr;
      if (row.abstractNote) obj.abstract = String(row.abstractNote);
      return JSON.stringify(obj, null, 2);
    }

    if (st === "ieee") {
      const idx = Number.isFinite(Number(indexNum)) && Number(indexNum) > 0 ? Number(indexNum) : 1;
      const ieeeAuthors = creators.length
        ? creators.map((c) => {
            if (c.name) return c.name;
            const inits = String(c.firstName || "").split(/[\s.-]+/).filter(Boolean).map((p) => p[0].toUpperCase() + ".").join(" ");
            return [inits, c.lastName].filter(Boolean).join(" ");
          }).join(", ")
        : (String(row.creators || "Unknown author").trim());
      const parts = [`[${idx}] ${ieeeAuthors}, "${title},"`];
      if (pub) parts.push(pub + ",");
      if (vol) parts.push(`vol. ${vol},`);
      if (iss) parts.push(`no. ${iss},`);
      if (pages) parts.push(`pp. ${pages},`);
      if (publisher && !pub) parts.push(publisher + ",");
      parts.push(`${year}.`);
      if (doiClean) parts.push(`doi: ${doiClean}.`);
      return parts.join(" ").replace(/,\s*\./g, ".");
    }

    if (st === "mla9") {
      const mlaAuth = creators.length
        ? (creators.length >= 3
            ? `${creators[0].lastName ? `${creators[0].lastName}, ${creators[0].firstName}`.replace(/,\s*$/, "") : creators[0].name}, et al.`
            : creators.map((c, idx) => (idx === 0 && c.lastName ? `${c.lastName}, ${c.firstName}`.replace(/,\s*$/, "") : [c.firstName, c.lastName || c.name].filter(Boolean).join(" "))).join(", and "))
        : String(row.creators || "Unknown author").trim();
      const tail = [
        pub,
        vol ? `vol. ${vol}` : "",
        iss ? `no. ${iss}` : "",
        year !== "n.d." ? year : "",
        pages ? `pp. ${pages}` : "",
      ].filter(Boolean).join(", ");
      return [
        `${mlaAuth.replace(/\.+$/, "")}.`,
        `"${title}."`,
        tail ? `${tail}.` : (publisher ? `${publisher}, ${year}.` : `${year}.`),
        urlStr ? `${urlStr}.` : "",
      ].filter(Boolean).join(" ");
    }

    if (st === "chicago") {
      const chiAuth = creators.length
        ? creators.map((c, idx) => (idx === 0 && c.lastName ? `${c.lastName}, ${c.firstName}`.replace(/,\s*$/, "") : [c.firstName, c.lastName || c.name].filter(Boolean).join(" "))).join(", ")
        : String(row.creators || "Unknown author").trim();
      const volPart = vol ? `${vol}${iss ? `, no. ${iss}` : ""}` : "";
      const venue = pub
        ? `${pub}${volPart ? " " + volPart : ""} (${year})${pages ? ": " + pages : ""}.`
        : `${[place, publisher].filter(Boolean).join(": ") || ""}${publisher || place ? ", " : ""}${year}.`;
      return [
        `${chiAuth.replace(/\.+$/, "")}.`,
        `"${title}."`,
        venue.trim(),
        urlStr ? `${urlStr}.` : "",
      ].filter(Boolean).join(" ");
    }

    // Default: APA 7
    const apaAuth = creators.length
      ? creators.map((c) => {
          if (c.name) return c.name;
          const inits = String(c.firstName || "").split(/[\s.-]+/).filter(Boolean).map((p) => p[0].toUpperCase() + ".").join(" ");
          return c.lastName ? (inits ? `${c.lastName}, ${inits}` : c.lastName) : inits;
        }).filter(Boolean).join(creators.length === 2 ? ", & " : ", ")
      : String(row.creators || "Unknown author").trim();
    const volIss = vol ? `${vol}${iss ? `(${iss})` : ""}` : "";
    const venueTail = [pub || publisher, volIss, pages].filter(Boolean).join(", ");
    const cleanApaAuth = /\b[A-Z]\.$/.test(apaAuth) ? apaAuth : apaAuth.replace(/\.+$/, "");
    const origNote = origYear && origYear !== year ? `(Original work published ${origYear})` : "";
    return [
      `${cleanApaAuth} (${year}).`,
      `${title}.`,
      venueTail ? `${venueTail}.` : "",
      urlStr,
      origNote,
    ].filter(Boolean).join(" ");
  }

  function formatBibliographyBatch(rows, style) {
    const list = (Array.isArray(rows) ? rows : []).filter((r) => r && typeof r === "object");
    if (!list.length) return "";
    const st = String(style || "apa7").toLowerCase();
    const sorted = list.slice().sort((a, b) => {
      const ca = String(a.creators || "").localeCompare(String(b.creators || ""), undefined, { sensitivity: "base" });
      if (ca !== 0) return ca;
      const ya = String(a.year || "").localeCompare(String(b.year || ""));
      if (ya !== 0) return ya;
      return String(a.title || "").localeCompare(String(b.title || ""), undefined, { sensitivity: "base" });
    });

    if (st === "csl-json" || st === "csljson") {
      const parsed = sorted.map((r) => JSON.parse(formatBibliographyEntry(r, "csl-json")));
      return JSON.stringify(parsed, null, 2);
    }

    if (st === "csv") {
      const escCsv = (val) => {
        const s = String(val == null ? "" : val).replace(/\r?\n/g, " ");
        if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
        return s;
      };
      const cols = ["Key", "Citekey", "ItemType", "Title", "Creators", "Year", "Publication", "Publisher", "Volume", "Issue", "Pages", "DOI", "URL", "Tags", "Collections"];
      const lines = [cols.join(",")];
      for (let i = 0; i < sorted.length; i++) {
        const r = sorted[i];
        lines.push([
          r.key || "",
          r.citekey || "",
          r.itemType || "",
          r.title || r.displayLabel || "",
          r.creators || "",
          r.year || "",
          r.publicationTitle || "",
          r.publisher || "",
          r.volume || "",
          r.issue || "",
          r.pages || "",
          r.doi || "",
          r.url || "",
          Array.isArray(r.tags) ? r.tags.join("; ") : "",
          Array.isArray(r.collectionNames) ? r.collectionNames.join("; ") : (r.collectionLabel || ""),
        ].map(escCsv).join(","));
      }
      return lines.join("\n");
    }

    if (st === "markdown-report" || st === "report") {
      const blocks = [`# Zotero Item Report (${sorted.length} ${sorted.length === 1 ? "Item" : "Items"})`, ""];
      for (let i = 0; i < sorted.length; i++) {
        const r = sorted[i];
        blocks.push(`## ${r.title || r.displayLabel || r.key}`);
        blocks.push(`- **Citekey:** \`@${r.citekey || r.key}\` · **Type:** \`${r.itemType || "item"}\``);
        if (r.creators) blocks.push(`- **Creators:** ${r.creators}`);
        if (r.year || r.date) blocks.push(`- **Date:** ${r.date || r.year}`);
        if (r.publicationTitle) blocks.push(`- **Publication:** ${r.publicationTitle}`);
        if (r.publisher) blocks.push(`- **Publisher:** ${r.publisher}`);
        if (r.doi) blocks.push(`- **DOI:** https://doi.org/${String(r.doi).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "")}`);
        else if (r.url) blocks.push(`- **URL:** ${r.url}`);
        if (Array.isArray(r.tags) && r.tags.length) blocks.push(`- **Tags:** ${r.tags.map((t) => `\`${t}\``).join(", ")}`);
        blocks.push(`- **APA 7 Reference:** ${formatBibliographyEntry(r, "apa7")}`);
        if (r.abstractNote) {
          blocks.push("", "### Abstract", String(r.abstractNote).trim());
        }
        const childNotes = Array.isArray(r.children) ? r.children.filter((c) => c && c.subType === "note" && c.fullText) : [];
        if (childNotes.length) {
          blocks.push("", `### Child Notes (${childNotes.length})`);
          for (let ni = 0; ni < childNotes.length; ni++) {
            blocks.push(`- **${childNotes[ni].label || "Note"}:** ${String(childNotes[ni].fullText).slice(0, 600)}`);
          }
        }
        blocks.push("", "---", "");
      }
      return blocks.join("\n");
    }

    return sorted.map((r, idx) => formatBibliographyEntry(r, st, idx + 1)).join("\n\n");
  }

  function computeLoupeViewportRect(params) {
    const p = params && typeof params === "object" ? params : {};
    const pageW = Math.max(10, Number(p.pageW) || 1000);
    const pageH = Math.max(10, Number(p.pageH) || 1400);
    const baseSw = Math.max(10, Math.min(pageW, Number(p.baseSw) || pageW));
    const baseSh = Math.max(10, Math.min(pageH, Number(p.baseSh) || Math.round(baseSw * 0.45)));
    const aspect = baseSh / baseSw;
    const minZoom = Math.max(0.38, Math.min(0.62, Math.min(baseSw / pageW, baseSh / pageH) * 0.72));
    const maxZoom = 3.6;
    const zoom = Math.max(minZoom, Math.min(maxZoom, Number(p.zoom) || 1));

    const wantH = baseSh / zoom;
    const vh = Math.min(pageH, wantH);
    const vw = vh / aspect;

    let centerX = Number.isFinite(Number(p.centerX)) ? Number(p.centerX) : pageW / 2;
    let centerY = Number.isFinite(Number(p.centerY)) ? Number(p.centerY) : pageH / 2;

    if (vw >= pageW) {
      centerX = pageW / 2;
    } else {
      const halfW = vw / 2;
      centerX = Math.max(halfW, Math.min(pageW - halfW, centerX));
    }
    if (vh >= pageH) {
      centerY = pageH / 2;
    } else {
      const halfH = vh / 2;
      centerY = Math.max(halfH, Math.min(pageH - halfH, centerY));
    }

    const vx = centerX - vw / 2;
    const vy = centerY - vh / 2;

    const sx = Math.max(0, vx);
    const sy = Math.max(0, vy);
    const sx2 = Math.min(pageW, vx + vw);
    const sy2 = Math.min(pageH, vy + vh);
    const sw = Math.max(1, sx2 - sx);
    const sh = Math.max(1, sy2 - sy);

    const dxNorm = (sx - vx) / vw;
    const dyNorm = (sy - vy) / vh;
    const dwNorm = sw / vw;
    const dhNorm = sh / vh;

    return {
      zoom,
      minZoom,
      maxZoom,
      centerX,
      centerY,
      vx,
      vy,
      vw,
      vh,
      sx,
      sy,
      sw,
      sh,
      dxNorm,
      dyNorm,
      dwNorm,
      dhNorm,
    };
  }

  function computeInlineInspectorTriState(currentState, action) {
    const collapsed = Boolean(currentState && currentState.collapsed);
    const expandSide = currentState && currentState.expandSide === "right" ? "right" : "left";
    const splitRight = Boolean(currentState && currentState.splitRight);
    const fullDocked = Boolean(currentState && currentState.fullDocked);
    const act = String(action || "").trim().toLowerCase();

    if (act === "left") {
      if (!collapsed && !splitRight && !fullDocked) {
        return {
          mode: "collapsed",
          collapsed: true,
          expandSide: "left",
          splitRight: false,
          fullDocked: false,
          activeSide: "",
        };
      }
      return {
        mode: "inline-left",
        collapsed: false,
        expandSide: "left",
        splitRight: false,
        fullDocked: false,
        activeSide: "left",
      };
    }

    if (act === "right") {
      if (splitRight && !fullDocked) {
        return {
          mode: "collapsed",
          collapsed: true,
          expandSide: "right",
          splitRight: false,
          fullDocked: false,
          activeSide: "",
        };
      }
      return {
        mode: "split-right",
        collapsed: true,
        expandSide: "right",
        splitRight: true,
        fullDocked: false,
        activeSide: "right",
      };
    }

    if (act === "dock") {
      if (fullDocked) {
        const dockedCollapsed = Boolean(currentState && currentState.dockedCollapsed);
        if (dockedCollapsed) {
          return {
            mode: "full-docked",
            collapsed: true,
            expandSide,
            splitRight: false,
            fullDocked: true,
            dockedCollapsed: false,
            activeSide: "dock",
          };
        }
        return {
          mode: "docked-rail-collapsed",
          collapsed: true,
          expandSide,
          splitRight: false,
          fullDocked: true,
          dockedCollapsed: true,
          activeSide: "",
        };
      }
      return {
        mode: "full-docked",
        collapsed: true,
        expandSide,
        splitRight: false,
        fullDocked: true,
        activeSide: "dock",
      };
    }

    if (act === "expand") {
      if (expandSide === "right") {
        return {
          mode: "split-right",
          collapsed: true,
          expandSide: "right",
          splitRight: true,
          fullDocked: false,
          activeSide: "right",
        };
      }
      return {
        mode: "inline-left",
        collapsed: false,
        expandSide: "left",
        splitRight: false,
        fullDocked: false,
        activeSide: "left",
      };
    }

    if (act === "collapse") {
      return {
        mode: "collapsed",
        collapsed: true,
        expandSide,
        splitRight: false,
        fullDocked: false,
        activeSide: "",
      };
    }

    const activeSide = fullDocked
      ? "dock"
      : splitRight
      ? "right"
      : !collapsed
      ? "left"
      : "";
    const mode = fullDocked
      ? "full-docked"
      : splitRight
      ? "split-right"
      : !collapsed
      ? "inline-left"
      : "collapsed";
    return { mode, collapsed, expandSide, splitRight, fullDocked, activeSide };
  }

  function computeFloatingInspectorRailRect(params) {
    const p = params && typeof params === "object" ? params : {};
    const anchorLeft = Math.round(Number(p.anchorLeft) || 0);
    const anchorTop = Math.round(Number(p.anchorTop) || 0);
    const anchorWidth = Math.max(28, Math.round(Number(p.anchorWidth) || 44));
    const anchorHeight = Math.max(24, Math.round(Number(p.anchorHeight) || 120));
    const naturalHeight = Math.max(anchorHeight, Math.round(Number(p.naturalHeight) || anchorHeight));
    const naturalWidth = Math.max(anchorWidth, Math.round(Number(p.naturalWidth) || anchorWidth));
    const viewportHeight = Math.max(240, Math.round(Number(p.viewportHeight) || 900));
    const viewportWidth = Math.max(320, Math.round(Number(p.viewportWidth) || 1280));
    const topInset = Math.max(4, Math.round(Number(p.topInset) || 8));
    const bottomInset = Math.max(6, Math.round(Number(p.bottomInset) || 34));
    const orientation = p.orientation === "horizontal" ? "horizontal" : "vertical";

    if (orientation === "horizontal") {
      const isClipped = naturalWidth > anchorWidth + 2;
      const maxBottom = Math.max(topInset + 80, viewportHeight - bottomInset);
      const top = Math.max(topInset, Math.min(anchorTop, maxBottom - 72));
      const maxHeight = Math.max(72, maxBottom - top);
      const left = Math.max(6, Math.min(anchorLeft, viewportWidth - anchorWidth - 6));
      return {
        shouldFloat: isClipped,
        orientation,
        left,
        top,
        width: anchorWidth,
        targetHeight: maxHeight,
        maxHeight,
      };
    }

    const isClipped = naturalHeight > anchorHeight + 2;
    const maxBottom = Math.max(topInset + 140, viewportHeight - bottomInset);
    const availHeight = Math.max(140, maxBottom - topInset);
    const targetHeight = Math.min(naturalHeight + 4, availHeight);
    const idealTop = anchorTop + targetHeight <= maxBottom
      ? anchorTop
      : Math.max(topInset, maxBottom - targetHeight);
    const top = Math.min(anchorTop, idealTop);
    const maxHeight = Math.max(anchorHeight, maxBottom - top);
    const left = Math.max(4, Math.min(anchorLeft, viewportWidth - anchorWidth - 2));
    return {
      shouldFloat: isClipped,
      orientation,
      left,
      top,
      width: anchorWidth,
      targetHeight,
      maxHeight,
    };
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
    extractRowSuiteSignals,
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
    buildObsidianPdfUri,
    formatCompactPdfRect,
    parseCompactPdfRect,
    parseZoteroUri,
    parseObsidianProtocolParams,
    parseExtendedZoteroDate,
    extractYear,
    extractOriginalDate,
    formatCompositePublicationYear,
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
    buildDcRelationRemovePayload,
    buildItemCollectionHierarchy,
    isVisualBookAttachment,
    pickPrimaryPdfAttachment,
    formatDualPdfLabel,
    getItemTypeMeta,
    resolveZoteroRowIconSpec,
    resolveTwirlDisplayColor,
    organizeItemAnnotationsForDesk,
    buildVisibleDeskSubrows,
    buildCollectionTree,
    collectDescendantCollectionKeys,
    summarizeSubItemComposition,
    foldSearchDiacritics,
    parseZotero11QuickSearch,
    filterLibraryRows,
    sortLibraryRows,
    stripNoteHtmlToText,
    cleanAnnotationText,
    parseObsidianOpenUrl,
    extractNoteTitleSnippet,
    classifyAttachmentBadge,
    mergeClientRectsToPdfRects,
    formatAnnotationQuoteMarkdown,
    buildSandboxDemoPdfBytes,
    buildSandboxDemoAnnotations,
    formatHighlightSortIndex,
    buildReaderAnnotationRecord,
    sanitizeAnnotationPatch,
    applyAnnotationOverrideToItem,
    mergeAttachmentAnnotations,
    findPdfTextMatches,
    formatCompactDate,
    formatCompactDateTime,
    extractNotePreviewParts,
    buildAllNotesIndex,
    filterNotesList,
    resolveRelatedItems,
    NOTES_START,
    NOTES_END,
    parseHtmlTree,
    extractDataAnnotationMeta,
    formatAnnotationWithHighlight,
    convertInlineMarkdownToSafeHtml,
    convertNoteHtmlToMarkdown,
    collectPendingLocalChildNotes,
    mergeNoteOverridesIntoIndex,
    extractReflowParagraphsFromTextItems,
    sanitizeObsidianTag,
    getSyncNoteButtonSpec,
    resolvePublicApiKeyArgs,
    filterCollectionTreeNodes,
    SUITE_COMPANION_DEFS,
    getInstalledSuiteCompanions,
    partitionInspectorRailCompanions,
    extractPdfAttachmentsForHygiene,
    computeUnifiedHygieneSummary,
    normalizeSentinelCohortItems,
    pickPdfReaderTabTitle,
    computeShiftRangeIds,
    collectCollectionDescendantKeys,
    resolveAnnotationPdfPage,
    mapSavedSearchKeysToTopItems,
    buildLocalWriteBridgeUrl,
    buildObsidianNoteOpenUrl,
    shouldSyncLiteratureNoteToZotero,
    convertObsidianLitNoteToZoteroSyncHtml,
    classifySyncableSuiteAsset,
    normalizeAnnotationPayloadForZotero,
    classifySyncWriteOutcome,
    isLibraryDeltaUnchanged,
    sanitizeSyncErrorMessageForReport,
    buildScrubbedSyncBugReport,
    resolveStatusBarState,
    parseRowCreatorObjects,
    formatInTextCitation,
    formatBibliographyEntry,
    formatBibliographyBatch,
    computeLoupeViewportRect,
    computeInlineInspectorTriState,
    computeFloatingInspectorRailRect,
  };
});
