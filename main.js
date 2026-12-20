/* Taxonomy Zotero Sync (MIT) - bundled build */
"use strict";
var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
};

// src/core/zotero-sync-core.js
var require_zotero_sync_core = __commonJS({
  "src/core/zotero-sync-core.js"(exports2, module2) {
    (function(root, factory) {
      const api = factory();
      if (typeof module2 === "object" && module2 && module2.exports) {
        module2.exports = api;
      }
      if (root) {
        root.TaxonomyZoteroSyncCore = api;
      }
    })(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : exports2, function() {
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
        { num: "1", id: "yellow", emoji: "\u25CF", hex: "#FFD400", name: "Yellow", label: "Noteworthy, Emphasis, Important, Directives", mark: "hl-yellow", enabled: true },
        { num: "2", id: "orange", emoji: "\u25CF", hex: "#F19837", name: "Orange", label: "Questions, Ethics, Conflict, Doubt, Ambiguity, Speculation", mark: "hl-orange", enabled: true },
        { num: "3", id: "red", emoji: "\u25CF", hex: "#FF6666", name: "Red", label: "Reserved, Consequential Emphasis, Imperatives", mark: "hl-red", enabled: true },
        { num: "4", id: "green", emoji: "\u25CF", hex: "#5FB236", name: "Green", label: "Results, Findings, Assertions, Outcomes, Effects", mark: "hl-green", enabled: true },
        { num: "5", id: "blue", emoji: "\u25CF", hex: "#2EA8E5", name: "Blue", label: "Framework, Theories, Concepts, Variables, Terms", mark: "hl-blue", enabled: true },
        { num: "6", id: "violet", emoji: "\u25CF", hex: "#9956BE", name: "Deep Violet", label: "Purpose, Methods, Procedures, Research Questions, Hypotheses", mark: "hl-violet", enabled: true },
        { num: "7", id: "magenta", emoji: "\u25CF", hex: "#E56EEE", name: "Bright Magenta", label: "Knowledge Gaps, Further Research", mark: "hl-magenta", enabled: true },
        { num: "8", id: "gray", emoji: "\u25CF", hex: "#7E8386", name: "Slate Gray", label: "Literature Abstracts, Archival Context, Notes", mark: "hl-gray", enabled: true },
        { num: "9", id: "white", emoji: "\u25CF", hex: "#FFFFFF", name: "Pure White", label: "Crisp White Standout Emphasis", mark: "hl-white", enabled: true }
      ];
      const DEFAULT_SOFT_SLOT = {
        num: "soft",
        id: "soft",
        emoji: "\u25CF",
        hex: "#B0B4BC",
        name: "Default Soft Gray",
        label: "Explicit Soft Gray",
        mark: "hl-default",
        enabled: true
      };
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
        "#FFFFFF": "white"
      };
      const DIALECTICAL_RELATIONS = [
        { id: "Supports", label: "Supports", badge: "Support", accent: "#34d399" },
        { id: "Contradicts", label: "Contradicts", badge: "Tension", accent: "#cc2936" },
        { id: "Extends", label: "Extends", badge: "Extension", accent: "#38bdf8" },
        { id: "Methodological Critique", label: "Methodological Critique", badge: "Methods", accent: "#a78bfa" }
      ];
      const EINK_DEVICE_PRESETS = [
        { id: "auto", label: "Auto-detect PDF /Annots" },
        { id: "ipad", label: "iPad (Apple Pencil / PDF Expert / GoodNotes)" },
        { id: "boox", label: "Onyx Boox (NeoReader)" },
        { id: "remarkable", label: "reMarkable (Exported Annotated PDF)" },
        { id: "scribe", label: "Kindle Scribe (Share Annotated PDF)" }
      ];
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
        const cleaned = String(name || "Untitled").replace(/[\\/:*?"<>|#^\[\]]+/g, " ").replace(/\s+/g, " ").trim().replace(/\.+$/, "");
        if (!cleaned) return "Untitled";
        return cleaned.length > lim ? cleaned.slice(0, lim).trim() : cleaned;
      }
      function normalizeDotEmoji(rawEmoji) {
        const s = String(rawEmoji || "").trim();
        if (!s || s === "\u{1F338}") return "\u25CF";
        return s;
      }
      function normalizeHex(rawColor, fallback) {
        const fb = typeof fallback === "string" && /^#[0-9A-Fa-f]{6}$/.test(fallback.trim()) ? fallback.trim().toUpperCase() : "#FFD400";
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
          parseInt(norm.slice(5, 7), 16)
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
        let y = (r * 0.2126 + g * 0.7152 + b * 0.0722) / 1;
        let z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
        const f = (t) => t > 8856e-6 ? Math.pow(t, 1 / 3) : 7.787 * t + 16 / 116;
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
          return '<span class="' + cls + '" style="color: ' + norm + ';">\u25CF</span>';
        }
        return '<span style="color: ' + norm + ';">\u25CF</span>';
      }
      function cloneDefaultSlots() {
        return DEFAULT_SLOTS.map((s) => Object.assign({}, s));
      }
      function normalizePaletteSlots(externalPayload) {
        const raw = externalPayload && Array.isArray(externalPayload.slots) ? externalPayload.slots : Array.isArray(externalPayload) ? externalPayload : externalPayload && typeof externalPayload === "object" && externalPayload.slots && typeof externalPayload.slots === "object" ? Object.values(externalPayload.slots) : null;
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
            enabled: match.enabled !== false
          });
        }
        return out;
      }
      function snapColorToSlot(rawColor, slots) {
        const list = Array.isArray(slots) && slots.length ? slots : DEFAULT_SLOTS;
        const enabled = list.filter((s) => s && s.enabled !== false);
        const pool = enabled.length ? enabled : list;
        const sourceHex = normalizeHex(rawColor, "#FFD400");
        for (let i = 0; i < pool.length; i++) {
          if (normalizeHex(pool[i].hex) === sourceHex) {
            return {
              slot: pool[i],
              hex: normalizeHex(pool[i].hex),
              sourceHex,
              distance: 0,
              exact: true
            };
          }
        }
        const aliasId = ZOTERO_COLOR_ALIASES[sourceHex];
        if (aliasId) {
          const aliased = pool.find((s) => s.id === aliasId);
          if (aliased) {
            return {
              slot: aliased,
              hex: normalizeHex(aliased.hex),
              sourceHex,
              distance: Number(colorDistanceLab(sourceHex, aliased.hex).toFixed(2)),
              exact: true
            };
          }
        }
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
          exact: false
        };
      }
      function sanitizeLocalHost(host) {
        const cleaned = String(host || "").trim().toLowerCase();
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
            "Zotero-API-Version": "3"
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
        const isGroup = lib.type === "group" || lib.type === "groups" || lib.isGroup === true || lib.groupID != null && String(lib.groupID).trim() !== "";
        if (isGroup) {
          const gid = String(lib.groupID != null ? lib.groupID : lib.id || "").trim();
          return {
            type: "group",
            id: gid,
            apiPath: "groups/" + gid,
            uriScope: "groups/" + gid,
            name: String(lib.name || "Group " + gid)
          };
        }
        const uid = String(lib.userID != null ? lib.userID : lib.id != null ? lib.id : "0").trim() || "0";
        return {
          type: "user",
          id: uid,
          apiPath: "users/" + uid,
          uriScope: "library",
          name: String(lib.name || "My Library")
        };
      }
      function encodeQueryParams(params) {
        if (!params || typeof params !== "object") return "";
        const parts = [];
        const keys = Object.keys(params);
        for (let i = 0; i < keys.length; i++) {
          const k = keys[i];
          const v = params[k];
          if (v === void 0 || v === null || v === "") continue;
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
        const full = scope.apiPath ? base + "/" + scope.apiPath + (cleanRes ? "/" + cleanRes : "") : base + (cleanRes ? "/" + cleanRes : "");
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
          retryAfterSeconds: retryRaw != null && Number.isFinite(Number(retryRaw)) ? Number(retryRaw) : null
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
            const v = Number((it && it.version) != null ? it.version : it && it.data && it.data.version);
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
            return { ok: false, status: res.status, items, totalResults, lastModifiedVersion: maxVersion, pages, error: res.error || "HTTP " + res.status };
          }
          const meta = parseApiResponseMeta(res.headers);
          if (meta.totalResults != null) totalResults = meta.totalResults;
          if (meta.lastModifiedVersion != null && meta.lastModifiedVersion > maxVersion) {
            maxVersion = meta.lastModifiedVersion;
          }
          const batch = Array.isArray(res.json) ? res.json : [];
          for (let i = 0; i < batch.length; i++) {
            items.push(batch[i]);
            const v = Number((batch[i] && batch[i].version) != null ? batch[i].version : batch[i] && batch[i].data && batch[i].data.version);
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
          pages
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
          raw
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
          tab: p.tab || ""
        };
      }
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
        const native = String(d.citationKey || item && item.citationKey || "").trim();
        if (native) return native;
        const extra = String(d.extra || "");
        const extraMatch = /^Citation Key:\s*([^\r\n]+)/im.exec(extra);
        if (extraMatch && extraMatch[1].trim()) return extraMatch[1].trim();
        const surname = getFirstCreatorSurname(d).toLowerCase().replace(/[^a-z0-9]/g, "");
        const year = extractYear(d.date);
        if (surname && year) return surname + year;
        if (surname) return surname;
        const key = String(d.key || item && item.key || "item").toLowerCase();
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
        return ay + " \u2014 " + shortHeading;
      }
      function buildCollectionPaths(collections) {
        const byKey = /* @__PURE__ */ new Map();
        const list = Array.isArray(collections) ? collections : [];
        for (let i = 0; i < list.length; i++) {
          const d = unwrapItemData(list[i]);
          if (d.key) byKey.set(String(d.key).toUpperCase(), d);
        }
        const result = /* @__PURE__ */ new Map();
        byKey.forEach((col, key) => {
          const segs = [];
          const seen = /* @__PURE__ */ new Set();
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
      function detectAnnotationOrigin(annData, parentTags) {
        const comment = String(annData.annotationComment || annData.comment || "").toLowerCase();
        const tags = Array.isArray(annData.tags) ? annData.tags.map((t) => String(t && t.tag || t || "").toLowerCase()) : [];
        const pTags = Array.isArray(parentTags) ? parentTags.map((t) => String(t && t.tag || t || "").toLowerCase()) : [];
        if (comment.includes("#ai-first-pass") || comment.includes("[ai-first-pass]") || tags.includes("ai-first-pass") || tags.includes("#ai-first-pass") || pTags.includes("ai-first-pass")) {
          return "ai-first-pass";
        }
        if (comment.includes("#e-ink") || tags.includes("e-ink") || tags.includes("tablet-import") || annData.origin === "e-ink") {
          return "e-ink";
        }
        return "manual";
      }
      function buildSearchIndex(snapshot, slots) {
        const palette = normalizePaletteSlots(slots);
        const itemsByKey = /* @__PURE__ */ new Map();
        const attsByKey = /* @__PURE__ */ new Map();
        const colNameByKey = /* @__PURE__ */ new Map();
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
            const citekey = parent ? resolveCitationKey(parent) : att ? resolveCitationKey(att) : "";
            const displayLabel = parent ? formatDisplayLabel(parent) : att ? formatDisplayLabel(att) : "Unlinked Attachment Annotation";
            const authorYear = parent ? formatAuthorYear(parent) : att ? formatAuthorYear(att) : "Unknown (n.d.)";
            const snap = snapColorToSlot(d.annotationColor || d.color || "#FFD400", palette);
            const colKeys = parent && Array.isArray(parent.collections) ? parent.collections.map((c) => String(c).toUpperCase()) : [];
            const colNames = colKeys.map((k) => colNameByKey.get(scope.apiPath + ":" + k) || k);
            const tagList = [].concat(Array.isArray(d.tags) ? d.tags.map((t) => String(t && t.tag || t)) : []).concat(parent && Array.isArray(parent.tags) ? parent.tags.map((t) => String(t && t.tag || t)) : []);
            const text = cleanAnnotationText(d.annotationText || d.text || "");
            const comment = cleanAnnotationText(d.annotationComment || d.comment || "");
            const pageLabel = String(d.annotationPageLabel || d.pageLabel || "").trim();
            const annType = String(d.annotationType || d.type || "highlight").toLowerCase();
            const attType = att && att.contentType ? att.contentType.includes("pdf") ? "pdf" : att.contentType.includes("epub") ? "epub" : "other" : "pdf";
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
              sourceTitle: parent ? String(parent.title || "") : att ? String(att.filename || att.title || "") : "",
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
              _searchBlob: [displayLabel, citekey, text, comment, pageLabel, snap.slot.name, snap.slot.label, colNames.join(" "), tagList.join(" "), scope.name].join(" ").toLowerCase()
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
          out.sort((a, b) => b.score - a.score || (a.record.pageLabel || "").localeCompare(b.record.pageLabel || "", void 0, { numeric: true }));
        }
        const max = Number(f.limit) > 0 ? Number(f.limit) : 150;
        return out.slice(0, max).map((x) => x.record);
      }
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
          itemHeading: void 0,
          // never written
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
          tzs_synced_at: o.syncedAtIso || (/* @__PURE__ */ new Date()).toISOString(),
          tzs_version: PLUGIN_VERSION
        };
        const out = { heading: String(d.title || "Untitled Source") };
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
        const written = /* @__PURE__ */ new Set();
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
        const map = /* @__PURE__ */ new Map();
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
          "> [!info] " + authorYear + " \u2014 " + String(d.title || "Untitled Source"),
          "> - **Citekey:** `" + citekey + "` \xB7 **Library:** `" + scope.name + "` (`" + scope.apiPath + "`)",
          "> - **Authors:** " + authors
        ];
        if (pub) lines.push("> - **Publication:** " + pub);
        if (doi) lines.push("> - **DOI:** `" + doi + "`");
        const links = ["[Open in Zotero](" + selectUri + ")"];
        if (o.primaryPdfKey) {
          links.push("[Open PDF](" + buildZoteroUri("open-pdf", scope, o.primaryPdfKey, { page: 1 }) + ")");
        }
        lines.push("> - **Links:** " + links.join(" \xB7 "));
        return lines.join("\n");
      }
      function renderSyncBlock(annotations, ctx, slots, existingBlockIds, opts) {
        const palette = normalizePaletteSlots(slots);
        const blockMap = existingBlockIds instanceof Map ? existingBlockIds : /* @__PURE__ */ new Map();
        const scope = getLibraryScope(ctx && ctx.library || "users/0");
        const list = Array.isArray(annotations) ? annotations : [];
        const o = opts || {};
        const showSemanticLabels = o.showSemanticLabels !== false;
        if (!list.length) {
          return "*(No Zotero annotations synced yet.)*";
        }
        const lines = [];
        for (let i = 0; i < list.length; i++) {
          const d = unwrapItemData(list[i]);
          const annKey = String(d.key || d.annotationKey || "ANN" + i).toUpperCase();
          const attKey = String(d.parentItem || ctx && ctx.attachmentKey || "").toUpperCase();
          const pageLabel = String(d.annotationPageLabel || d.pageLabel || "").trim();
          const snap = snapColorToSlot(d.annotationColor || d.color || "#FFD400", palette);
          const dot = formatSlotDotHtml(snap.hex);
          const annType = String(d.annotationType || d.type || "highlight").toLowerCase();
          const bodyText = String(d.annotationText || d.text || "").trim();
          const comment = String(d.annotationComment || d.comment || "").trim();
          const blockId = blockMap.get(annKey) || "ann-" + annKey.toLowerCase().replace(/[^a-z0-9]/g, "");
          const linkUri = attKey ? buildZoteroUri("open-pdf", scope, attKey, { page: pageLabel || "1", annotation: annKey }) : "";
          const pageAnchor = linkUri ? "[p. " + (pageLabel || "?") + "](" + linkUri + ")" : "p. " + (pageLabel || "?");
          const slotTag = showSemanticLabels ? " **" + snap.slot.name + "**" : "";
          if (annType === "image" || annType === "ink") {
            const imgPath = d.resolvedImagePath || "";
            const desc = imgPath ? "![[" + imgPath + "]] " : "";
            const cap = comment ? comment : annType === "ink" ? "[Ink Annotation]" : "[Area Crop]";
            lines.push("- " + dot + slotTag + " " + desc + cap + " \u2014 " + pageAnchor + " ^" + blockId);
          } else if (annType === "note") {
            lines.push("- " + dot + slotTag + " \u{1F4DD} " + (comment || bodyText || "[Sticky Note]") + " \u2014 " + pageAnchor + " ^" + blockId);
          } else {
            const q = bodyText ? "\u201C" + bodyText.replace(/\r?\n/g, " ") + "\u201D" : "[Highlight]";
            const tail = comment ? " \u2014 *" + comment.replace(/\r?\n/g, " ") + "*" : "";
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
          syncedAtIso: o.syncedAtIso
        });
        const metaBlock = renderMetaBlock(d, {
          library: ctx && ctx.library,
          primaryPdfKey: ctx && ctx.attachmentKey
        });
        if (!existingContent || !String(existingContent).trim()) {
          const syncBlock2 = renderSyncBlock(annotations, ctx, slots, /* @__PURE__ */ new Map(), o);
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
            syncBlock2,
            SYNC_END,
            ""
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
          dataAnnoCount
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
        let insideZfNote = false;
        for (let i = 0; i < lines.length; i++) {
          if (/<!--\s*ZF_NOTE_BEG_[A-Z0-9]{6,12}\s*-->/i.test(lines[i])) insideZfNote = true;
          if (insideZfNote) legacyLineMask[i] = true;
          if (/<!--\s*ZF_NOTE_END_[A-Z0-9]{6,12}\s*-->/i.test(lines[i])) insideZfNote = false;
        }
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
            enabled: entry.sync !== false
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
            bridge: Object.keys(br).length > 0
          }
        };
      }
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
        const linkA = a.zoteroUri ? " \xB7 [Open PDF](" + a.zoteroUri + ")" : "";
        const linkB = b.zoteroUri ? " \xB7 [Open PDF](" + b.zoteroUri + ")" : "";
        const lines = [
          "> [!quote] " + rel + " \u2014 " + labelA + " \u2194 " + labelB
        ];
        if (p.synthesisNote && String(p.synthesisNote).trim()) {
          lines.push("> *" + String(p.synthesisNote).replace(/\r?\n/g, " ").trim() + "*");
        }
        lines.push("> - " + dotA + " **" + labelA + "** (" + (slotA.name || "Slot") + (pageA ? ", p. " + pageA : "") + '): "' + quoteA + '" \u2014 ' + citeA + linkA);
        lines.push("> - " + dotB + " **" + labelB + "** (" + (slotB.name || "Slot") + (pageB ? ", p. " + pageB : "") + '): "' + quoteB + '" \u2014 ' + citeB + linkB);
        return lines.join("\n") + "\n";
      }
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
              Math.max.apply(null, ys) + 2
            ]);
          }
        } else if (Array.isArray(rect) && rect.length >= 4) {
          boxes.push([
            Math.min(rect[0], rect[2]) - 2,
            Math.min(rect[1], rect[3]) - 2,
            Math.max(rect[0], rect[2]) + 2,
            Math.max(rect[1], rect[3]) + 2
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
        matched.sort((a, b) => Math.abs(b.y - a.y) > 4 ? b.y - a.y : a.x - b.x);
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
        const extracted = subtype === "highlight" || subtype === "underline" || subtype === "squiggly" || subtype === "strikeout" ? extractTextUnderRect(textItems, pdfAnnot.rect, pdfAnnot.quadPoints) : "";
        const comment = String(pdfAnnot.contents || pdfAnnot.contentsObj && pdfAnnot.contentsObj.str || "").trim();
        const cleanId = String(pdfAnnot.id || "EINK" + pageNumber + "X" + sourceHex.slice(1)).replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 12);
        return {
          key: cleanId || "EINK" + pageNumber,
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
          origin: "e-ink"
        };
      }
      function groupUniqueRawColors(annots, slots) {
        const map = /* @__PURE__ */ new Map();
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
              distanceLab: snap.distance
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
              annotationColor: normalizeHex(slot.hex)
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
            rects: ann.rect ? [ann.rect] : []
          }),
          tags: [{ tag: "e-ink" }]
        };
      }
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
        const seen = /* @__PURE__ */ new Set();
        const cur = Array.isArray(existingTags) ? existingTags : [];
        for (let i = 0; i < cur.length; i++) {
          const tagStr = String(cur[i] && cur[i].tag || cur[i] || "").trim();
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
          data.path
        ];
        for (let i = 0; i < fields.length; i++) {
          const val = String(fields[i] || "");
          if (val && /visual\s*book|taxonomy\s*visual|visual\s*board/i.test(val)) {
            return true;
          }
        }
        const rawTags = Array.isArray(att.tags) ? att.tags : Array.isArray(data.tags) ? data.tags : [];
        for (let i = 0; i < rawTags.length; i++) {
          const tagStr = typeof rawTags[i] === "string" ? rawTags[i] : rawTags[i] && typeof rawTags[i].tag === "string" ? rawTags[i].tag : "";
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
        const base = parent ? formatDisplayLabel(parent) : att && (att.filename || att.title || att.key) || "Untitled PDF";
        if (parent && Number(siblingPdfCount) > 1) {
          const attTag = String(att && (att.title || att.filename) || "").replace(/\.pdf$/i, "").trim();
          const parentTitle = String(parent.title || "").trim().toLowerCase();
          if (attTag && attTag.toLowerCase() !== parentTitle) {
            const shortTag = attTag.length > 36 ? attTag.slice(0, 35).trim() + "\u2026" : attTag;
            return "[Zotero] [" + shortTag + "] " + base;
          }
          const keyUp = String(att && att.key || "").trim().toUpperCase();
          if (keyUp) {
            return "[Zotero] [" + keyUp + "] " + base;
          }
        }
        return "[Zotero] " + base;
      }
      const ITEM_TYPE_META = {
        journalArticle: { icon: "\u{1F4C4}", label: "Article" },
        book: { icon: "\u{1F4D8}", label: "Book" },
        bookSection: { icon: "\u{1F4D1}", label: "Chapter" },
        conferencePaper: { icon: "\u{1F3A4}", label: "Paper" },
        thesis: { icon: "\u{1F393}", label: "Thesis" },
        webpage: { icon: "\u{1F310}", label: "Web" },
        magazineArticle: { icon: "\u{1F4F0}", label: "Press" },
        newspaperArticle: { icon: "\u{1F4F0}", label: "Press" },
        preprint: { icon: "\u{1F9EA}", label: "Preprint" },
        report: { icon: "\u{1F4DD}", label: "Report" },
        manuscript: { icon: "\u{1F4DD}", label: "Report" }
      };
      function getItemTypeMeta(itemType) {
        const key = String(itemType || "").trim();
        return ITEM_TYPE_META[key] || { icon: "\u{1F4CE}", label: "Item" };
      }
      function buildCollectionTree(collections, rows, libraryScope) {
        const colList = Array.isArray(collections) ? collections : [];
        const rowList = Array.isArray(rows) ? rows : [];
        const byKey = /* @__PURE__ */ new Map();
        const scope = String(libraryScope || "users/0");
        for (let i = 0; i < colList.length; i++) {
          const raw = colList[i] && colList[i].data || colList[i] || {};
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
            _directIds: /* @__PURE__ */ new Set()
          });
        }
        for (let i = 0; i < rowList.length; i++) {
          const r = rowList[i];
          if (!r || r.libraryScope && r.libraryScope !== scope) continue;
          const cKeys = Array.isArray(r.collectionKeys) ? r.collectionKeys : [];
          const rowId = r.id || scope + ":" + String(r.key || i);
          for (let j = 0; j < cKeys.length; j++) {
            const node = byKey.get(String(cKeys[j] || "").trim().toUpperCase());
            if (node) node._directIds.add(rowId);
          }
        }
        const wouldCycle = (nodeKey, candParentKey) => {
          let cur = candParentKey;
          const seen = /* @__PURE__ */ new Set([nodeKey]);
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
        const finalize = (node, parentPath, visited2) => {
          if (visited2.has(node.key)) return /* @__PURE__ */ new Set();
          visited2.add(node.key);
          node.fullPath = parentPath ? parentPath + "/" + node.name : node.name;
          node.children.sort((a, b) => a.name.localeCompare(b.name, void 0, { sensitivity: "base" }));
          const union = new Set(node._directIds);
          for (let i = 0; i < node.children.length; i++) {
            const childSet = finalize(node.children[i], node.fullPath, visited2);
            for (const id of childSet) union.add(id);
          }
          node.directCount = node._directIds.size;
          node.totalCount = union.size;
          delete node._directIds;
          return union;
        };
        roots.sort((a, b) => a.name.localeCompare(b.name, void 0, { sensitivity: "base" }));
        const visited = /* @__PURE__ */ new Set();
        for (let i = 0; i < roots.length; i++) {
          finalize(roots[i], "", visited);
        }
        return roots;
      }
      function collectDescendantCollectionKeys(nodes, targetKey) {
        const out = /* @__PURE__ */ new Set();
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
              collectSub(n, /* @__PURE__ */ new Set());
              return true;
            }
            if (find(n.children, seen)) return true;
          }
          return false;
        };
        if (!find(nodes, /* @__PURE__ */ new Set())) out.add(target);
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
              if (colSet && colSet.has(rCols[i]) || colKey && rCols[i] === colKey) {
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
              r.libraryName || ""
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
            const ya = parseInt(String(a && a.year || ""), 10) || 0;
            const yb = parseInt(String(b && b.year || ""), 10) || 0;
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
            cmp = String(a && a.creators || "").localeCompare(String(b && b.creators || ""), void 0, { sensitivity: "base" });
          } else if (col === "publisher") {
            cmp = String(a && a.publisher || "").localeCompare(String(b && b.publisher || ""), void 0, { sensitivity: "base" });
          } else if (col === "publicationTitle") {
            cmp = String(a && a.publicationTitle || "").localeCompare(String(b && b.publicationTitle || ""), void 0, { sensitivity: "base" });
          } else if (col === "extra") {
            cmp = String(a && a.extra || "").localeCompare(String(b && b.extra || ""), void 0, { sensitivity: "base" });
          } else if (col === "doi") {
            cmp = String(a && a.doi || "").localeCompare(String(b && b.doi || ""), void 0, { sensitivity: "base" });
          } else if (col === "itemType") {
            cmp = String(a && a.itemType || "").localeCompare(String(b && b.itemType || ""), void 0, { sensitivity: "base" });
          } else if (col === "citekey") {
            cmp = String(a && a.citekey || "").localeCompare(String(b && b.citekey || ""), void 0, { sensitivity: "base" });
          } else {
            cmp = String(a && (a.title || a.displayLabel) || "").localeCompare(String(b && (b.title || b.displayLabel) || ""), void 0, { sensitivity: "base" });
          }
          if (cmp !== 0) return cmp * dir;
          return String(a && (a.title || a.displayLabel) || "").localeCompare(String(b && (b.title || b.displayLabel) || ""), void 0, { sensitivity: "base" });
        });
        return out;
      }
      function decodeBasicEntities(str) {
        return String(str || "").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&#(\d+);/g, (_m, n) => {
          const code = Number(n);
          return Number.isFinite(code) && code >= 32 && code <= 1114111 ? String.fromCodePoint(code) : "";
        });
      }
      function stripNoteHtmlToText(htmlNote) {
        const raw = String(htmlNote || "");
        if (!raw) return "";
        const withBreaks = raw.replace(/<\s*br\s*\/?>/gi, "\n").replace(/<\s*\/\s*(p|div|li|tr|h[1-6]|blockquote)\s*>/gi, "\n").replace(/<\s*li\b[^>]*>/gi, "\u2022 ");
        const noTags = withBreaks.replace(/<[^>]+>/g, "");
        const decoded = decodeBasicEntities(noTags);
        return decoded.replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
      }
      function cleanAnnotationText(raw) {
        const s = String(raw || "");
        if (!s) return "";
        if (s.indexOf("<") === -1 && s.indexOf("&") === -1) {
          return s.replace(/[ \t]{2,}/g, " ").trim();
        }
        const stripped = s.replace(/<\s*br\s*\/?>/gi, " ").replace(/<\s*\/\s*(p|div|li|h[1-6]|blockquote)\s*>/gi, " ").replace(/<\/?(?:b|i|u|em|strong|span|mark|sub|sup|code|small|a|p|div|li|ul|ol|h[1-6]|blockquote|font|s|strike|del|ins)\b[^>]*>/gi, "");
        return decodeBasicEntities(stripped).replace(/\r\n?/g, " ").replace(/[ \t\n]{2,}/g, " ").trim();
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
          try {
            v = decodeURIComponent(v);
          } catch (_err) {
          }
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
        return single.slice(0, limit - 1).trimEnd() + "\u2026";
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
          const imgLbl = extLow === "jpeg" ? "JPG" : extUp || "IMG";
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
        classifyAttachmentBadge
      };
    });
  }
});

// src/ui/bento-svg.js
var require_bento_svg = __commonJS({
  "src/ui/bento-svg.js"(exports2, module2) {
    "use strict";
    function getUiTheme(doc) {
      const d = doc || (typeof activeDocument !== "undefined" ? activeDocument : typeof document !== "undefined" ? document : null);
      return d && d.body && d.body.classList && d.body.classList.contains("theme-light") ? "light" : "dark";
    }
    function mountSvg(host, svgMarkup) {
      if (!host || !svgMarkup || typeof DOMParser !== "function") return;
      try {
        const doc = host.ownerDocument || (typeof activeDocument !== "undefined" ? activeDocument : document);
        const parsed = new DOMParser().parseFromString(svgMarkup, "image/svg+xml");
        const svgRoot = parsed && parsed.documentElement;
        if (svgRoot && svgRoot.nodeName && svgRoot.nodeName.toLowerCase() === "svg") {
          host.appendChild(doc.importNode(svgRoot, true));
        }
      } catch (_err) {
      }
    }
    function renderSyncLogoBentoSVG(theme) {
      const isLight = theme === "light";
      const bg = isLight ? "#f8fafc" : "#0b101b";
      const cell = isLight ? "#ffffff" : "#111827";
      const stroke = isLight ? "#cbd5e1" : "#24324a";
      const muted = isLight ? "#64748b" : "#94a3b8";
      const acc = isLight ? "#b91c1c" : "#cc2936";
      const ok = isLight ? "#059669" : "#34d399";
      const sky = isLight ? "#0284c7" : "#38bdf8";
      const gradId = "tzs-logo-hub-" + (isLight ? "light" : "dark");
      return [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 76 46" width="76" height="46" role="img" aria-label="Zotero Desk logo">',
        '<defs><linearGradient id="' + gradId + '" x1="0" y1="0" x2="1" y2="1">',
        '<stop offset="0" stop-color="#cc2936"/><stop offset="1" stop-color="#991b1b"/>',
        "</linearGradient></defs>",
        '<rect x="0.5" y="0.5" width="75" height="45" rx="10" fill="' + bg + '" stroke="' + stroke + '" stroke-width="1"/>',
        '<rect x="5" y="5" width="28" height="36" rx="7" fill="url(#' + gradId + ')"/>',
        // Crisp translucent Z-sync glyph inside hub tile
        '<path d="M12.5 14.5 H25.5 L12.5 29.5 H25.5" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
        '<circle cx="12.5" cy="14.5" r="1.8" fill="#ffffff" opacity="0.9"/>',
        '<circle cx="25.5" cy="29.5" r="1.8" fill="#ffffff" opacity="0.9"/>',
        '<path d="M19 33.8 H25.2 M23 31.8 L25.4 33.8 L23 35.8" fill="none" stroke="#ffffff" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" opacity="0.72"/>',
        // Bezier signal conduits + midpoint node
        '<path d="M33 15.5 C36.5 15.5 36.5 11.5 40 11.5 M33 23 L40 23 M33 30.5 C36.5 30.5 36.5 34.5 40 34.5" fill="none" stroke="' + acc + '" stroke-width="1.25" stroke-linecap="round" opacity="0.86"/>',
        '<circle cx="36.2" cy="23" r="1.4" fill="' + acc + '"/>',
        // Right 3 stacked Bento cards
        '<rect x="40" y="5" width="31" height="10.5" rx="3.5" fill="' + cell + '" stroke="' + acc + '" stroke-opacity="0.55"/>',
        '<rect x="43.5" y="9" width="16.5" height="2.6" rx="1.3" fill="' + muted + '" opacity="0.72"/>',
        '<circle cx="65.8" cy="10.25" r="2.2" fill="' + ok + '"/>',
        '<rect x="40" y="17.75" width="31" height="10.5" rx="3.5" fill="' + cell + '" stroke="' + sky + '" stroke-opacity="0.55"/>',
        '<rect x="43.5" y="21.75" width="13.5" height="2.6" rx="1.3" fill="' + sky + '" opacity="0.82"/>',
        '<circle cx="65.8" cy="23" r="2.2" fill="' + acc + '"/>',
        '<rect x="40" y="30.5" width="31" height="10.5" rx="3.5" fill="' + cell + '" stroke="' + ok + '" stroke-opacity="0.55"/>',
        '<circle cx="45.2" cy="35.75" r="1.6" fill="#FFD400"/>',
        '<circle cx="50.1" cy="35.75" r="1.6" fill="#5FB236"/>',
        '<circle cx="55" cy="35.75" r="1.6" fill="#2EA8E5"/>',
        '<circle cx="59.9" cy="35.75" r="1.6" fill="#9956BE"/>',
        '<circle cx="65.8" cy="35.75" r="2.2" fill="' + ok + '"/>',
        "</svg>"
      ].join("");
    }
    function renderTabBannerSVG(tabId, theme) {
      const isLight = theme === "light";
      const bg = isLight ? "#f8fafc" : "#0b101b";
      const card = isLight ? "#ffffff" : "#111827";
      const stroke = isLight ? "#cbd5e1" : "#24324a";
      const muted = isLight ? "#64748b" : "#94a3b8";
      const acc = isLight ? "#b91c1c" : "#cc2936";
      const ok = "#34d399";
      const sky = "#38bdf8";
      const violet = "#a78bfa";
      const amber = "#fbbf24";
      const gId = "tzs-bn-" + String(tabId || "sync") + "-" + (isLight ? "l" : "d");
      const defs = '<defs><linearGradient id="' + gId + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#cc2936"/><stop offset="1" stop-color="#991b1b"/></linearGradient></defs>';
      const frame = '<rect x="0.5" y="0.5" width="143" height="55" rx="9" fill="' + bg + '" stroke="' + stroke + '"/>';
      if (tabId === "search") {
        return [
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 56" width="144" height="56" role="img" aria-label="Search and PDF loupe banner">',
          defs,
          frame,
          '<rect x="9" y="10" width="76" height="12" rx="4" fill="' + card + '" stroke="' + sky + '" stroke-opacity="0.55"/>',
          '<circle cx="16.5" cy="16" r="2.6" fill="none" stroke="' + sky + '" stroke-width="1.3"/>',
          '<line x1="18.5" y1="18" x2="20.6" y2="20" stroke="' + sky + '" stroke-width="1.3" stroke-linecap="round"/>',
          '<rect x="25" y="14.7" width="46" height="2.6" rx="1.3" fill="' + muted + '" opacity="0.65"/>',
          '<rect x="9" y="27" width="76" height="8" rx="3" fill="' + card + '" stroke="' + stroke + '"/>',
          '<circle cx="15" cy="31" r="2" fill="#FFD400"/><rect x="21" y="29.8" width="54" height="2.4" rx="1.2" fill="' + muted + '" opacity="0.72"/>',
          '<rect x="9" y="38.5" width="76" height="8" rx="3" fill="' + card + '" stroke="' + stroke + '"/>',
          '<circle cx="15" cy="42.5" r="2" fill="#2EA8E5"/><rect x="21" y="41.3" width="44" height="2.4" rx="1.2" fill="' + muted + '" opacity="0.6"/>',
          '<rect x="93" y="9" width="42" height="38" rx="7" fill="' + card + '" stroke="' + acc + '" stroke-opacity="0.7"/>',
          '<rect x="99" y="15" width="30" height="3" rx="1.5" fill="' + muted + '" opacity="0.55"/>',
          '<rect x="99" y="21" width="28" height="7" rx="2" fill="#FFD400" fill-opacity="0.28" stroke="#FFD400" stroke-opacity="0.7"/>',
          '<rect x="99" y="31" width="24" height="3" rx="1.5" fill="' + muted + '" opacity="0.55"/>',
          '<circle cx="127" cy="40" r="3" fill="url(#' + gId + ')"/>',
          "</svg>"
        ].join("");
      }
      if (tabId === "dual-pdf") {
        return [
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 56" width="144" height="56" role="img" aria-label="Dual-PDF dialectical split banner">',
          defs,
          frame,
          '<rect x="10" y="9" width="49" height="31" rx="5" fill="' + card + '" stroke="' + ok + '" stroke-opacity="0.65"/>',
          '<rect x="16" y="15" width="37" height="3" rx="1.5" fill="' + muted + '" opacity="0.55"/>',
          '<rect x="16" y="21" width="34" height="5" rx="1.5" fill="' + ok + '" fill-opacity="0.28"/>',
          '<rect x="16" y="29" width="29" height="3" rx="1.5" fill="' + muted + '" opacity="0.45"/>',
          '<rect x="85" y="9" width="49" height="31" rx="5" fill="' + card + '" stroke="' + acc + '" stroke-opacity="0.65"/>',
          '<rect x="91" y="15" width="37" height="3" rx="1.5" fill="' + muted + '" opacity="0.55"/>',
          '<rect x="91" y="21" width="31" height="5" rx="1.5" fill="' + acc + '" fill-opacity="0.28"/>',
          '<rect x="91" y="29" width="26" height="3" rx="1.5" fill="' + muted + '" opacity="0.45"/>',
          '<path d="M59 24.5 H85" fill="none" stroke="url(#' + gId + ')" stroke-width="2" stroke-linecap="round"/>',
          '<circle cx="72" cy="24.5" r="4" fill="url(#' + gId + ')"/>',
          '<rect x="26" y="43" width="92" height="7" rx="3.5" fill="' + card + '" stroke="' + violet + '" stroke-opacity="0.6"/>',
          '<circle cx="34" cy="46.5" r="1.8" fill="' + ok + '"/>',
          '<circle cx="41" cy="46.5" r="1.8" fill="' + acc + '"/>',
          '<rect x="48" y="45.3" width="60" height="2.4" rx="1.2" fill="' + muted + '" opacity="0.72"/>',
          "</svg>"
        ].join("");
      }
      if (tabId === "eink") {
        return [
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 56" width="144" height="56" role="img" aria-label="E-Ink tablet import banner">',
          defs,
          frame,
          '<rect x="10" y="9" width="34" height="38" rx="5" fill="' + card + '" stroke="' + stroke + '" stroke-width="1.2"/>',
          '<rect x="14" y="14" width="26" height="28" rx="2" fill="' + bg + '"/>',
          '<rect x="17" y="19" width="19" height="4" rx="1.5" fill="#f59e0b" fill-opacity="0.7"/>',
          '<rect x="17" y="26" width="15" height="4" rx="1.5" fill="#ec4899" fill-opacity="0.7"/>',
          '<rect x="17" y="33" width="18" height="4" rx="1.5" fill="#14b8a6" fill-opacity="0.7"/>',
          '<path d="M46 28 C54 28 54 18 64 18 M46 28 L64 28 M46 28 C54 28 54 38 64 38" fill="none" stroke="' + acc + '" stroke-width="1.3"/>',
          '<circle cx="55" cy="28" r="2" fill="' + acc + '"/>',
          '<rect x="66" y="11" width="68" height="34" rx="7" fill="' + card + '" stroke="' + ok + '" stroke-opacity="0.55"/>',
          '<circle cx="77" cy="20" r="3" fill="#FFD400"/><rect x="85" y="18.7" width="38" height="2.6" rx="1.3" fill="' + muted + '" opacity="0.75"/>',
          '<circle cx="77" cy="28" r="3" fill="#E56EEE"/><rect x="85" y="26.7" width="32" height="2.6" rx="1.3" fill="' + muted + '" opacity="0.7"/>',
          '<circle cx="77" cy="36" r="3" fill="#5FB236"/><rect x="85" y="34.7" width="40" height="2.6" rx="1.3" fill="' + ok + '" opacity="0.8"/>',
          "</svg>"
        ].join("");
      }
      if (tabId === "migration") {
        return [
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 56" width="144" height="56" role="img" aria-label="Non-destructive legacy migration banner">',
          defs,
          frame,
          '<rect x="10" y="10" width="44" height="36" rx="6" fill="' + card + '" stroke="' + amber + '" stroke-opacity="0.65" stroke-dasharray="3 2"/>',
          '<rect x="16" y="17" width="30" height="2.8" rx="1.4" fill="' + amber + '" opacity="0.8"/>',
          '<rect x="16" y="24" width="25" height="2.6" rx="1.3" fill="' + muted + '" opacity="0.6"/>',
          '<rect x="16" y="30" width="29" height="2.6" rx="1.3" fill="' + muted + '" opacity="0.6"/>',
          '<rect x="16" y="36" width="19" height="2.6" rx="1.3" fill="' + violet + '" opacity="0.75"/>',
          '<path d="M58 28 H82 M77 23 L83 28 L77 33" fill="none" stroke="url(#' + gId + ')" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
          '<rect x="88" y="10" width="46" height="36" rx="6" fill="' + card + '" stroke="' + ok + '" stroke-opacity="0.72"/>',
          '<rect x="94" y="15" width="34" height="5" rx="2" fill="' + acc + '" fill-opacity="0.22"/>',
          '<rect x="94" y="23" width="34" height="10" rx="2" fill="' + ok + '" fill-opacity="0.18" stroke="' + ok + '" stroke-opacity="0.55"/>',
          '<rect x="94" y="36" width="22" height="3" rx="1.5" fill="' + violet + '" opacity="0.8"/>',
          '<circle cx="125" cy="37.5" r="2.5" fill="' + ok + '"/>',
          "</svg>"
        ].join("");
      }
      return [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 56" width="144" height="56" role="img" aria-label="Zotero Local API sync banner">',
        defs,
        frame,
        '<rect x="10" y="9" width="36" height="38" rx="8" fill="url(#' + gId + ')"/>',
        '<path d="M19 19 H36 L19 36 H36" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
        '<path d="M46 18 C54 18 54 14 63 14 M46 28 L63 28 M46 38 C54 38 54 42 63 42" fill="none" stroke="' + acc + '" stroke-width="1.5" stroke-linecap="round"/>',
        '<circle cx="54.5" cy="28" r="2.1" fill="' + acc + '"/>',
        '<rect x="64" y="8.5" width="70" height="11" rx="4" fill="' + card + '" stroke="' + ok + '" stroke-opacity="0.58"/>',
        '<rect x="70" y="12.7" width="44" height="2.6" rx="1.3" fill="' + muted + '" opacity="0.72"/>',
        '<circle cx="125.5" cy="14" r="2.5" fill="' + ok + '"/>',
        '<rect x="64" y="22.5" width="70" height="11" rx="4" fill="' + card + '" stroke="' + amber + '" stroke-opacity="0.58"/>',
        '<rect x="70" y="26.7" width="36" height="2.6" rx="1.3" fill="' + amber + '" opacity="0.78"/>',
        '<circle cx="125.5" cy="28" r="2.5" fill="' + amber + '"/>',
        '<rect x="64" y="36.5" width="70" height="11" rx="4" fill="' + card + '" stroke="' + violet + '" stroke-opacity="0.58"/>',
        '<rect x="70" y="40.7" width="30" height="2.6" rx="1.3" fill="' + violet + '" opacity="0.72"/>',
        '<circle cx="125.5" cy="42" r="2.5" fill="' + violet + '"/>',
        "</svg>"
      ].join("");
    }
    module2.exports = {
      getUiTheme,
      mountSvg,
      renderSyncLogoBentoSVG,
      renderTabBannerSVG
    };
  }
});

// src/main.js
var obsidian = require("obsidian");
var core = require_zotero_sync_core();
var bento = require_bento_svg();
var {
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
  setIcon
} = obsidian;
var VIEW_TYPE = "taxonomy-zotero-sync-cc";
var COLLECTIONS_VIEW_TYPE = "taxonomy-zotero-sync-collections";
var INSPECTOR_VIEW_TYPE = "taxonomy-zotero-sync-inspector";
var SECRET_API_KEY_ID = "taxonomy-zotero-sync-api-key";
var INDEX_CACHE_FILE = "sync-index.json";
var PDF_CACHE_MAX = 12;
var DEFAULT_VISIBLE_COLUMNS = {
  creators: true,
  year: true,
  files: true,
  annotationCount: true,
  status: true,
  itemType: false,
  dateAdded: false,
  dateModified: false,
  publisher: false,
  publicationTitle: false,
  attachmentCount: false,
  noteCount: false,
  extra: false,
  citekey: false,
  doi: false
};
var LIBRARY_COLUMNS = [
  { id: "title", label: "Title", sortable: true, required: true, defaultPx: null, minPx: 150, maxPx: 600 },
  { id: "creators", label: "Creator(s)", sortable: true, defaultPx: 116, minPx: 70, maxPx: 320 },
  { id: "year", label: "Year", sortable: true, defaultPx: 54, minPx: 44, maxPx: 110 },
  { id: "files", label: "Type", menuLabel: "Type (PDF / EXCAL / MD)", sortable: false, defaultPx: 62, minPx: 44, maxPx: 150 },
  { id: "annotationCount", label: "Anns", menuLabel: "Annotations (Anns)", sortable: true, defaultPx: 54, minPx: 44, maxPx: 110 },
  { id: "status", label: "Status", sortable: true, defaultPx: 84, minPx: 70, maxPx: 150 },
  { id: "itemType", label: "Kind", menuLabel: "Item Type (Article, Book\u2026)", sortable: true, defaultPx: 86, minPx: 64, maxPx: 160 },
  { id: "dateAdded", label: "Added", menuLabel: "Date Added", sortable: true, defaultPx: 92, minPx: 76, maxPx: 150 },
  { id: "dateModified", label: "Modified", menuLabel: "Date Modified", sortable: true, defaultPx: 92, minPx: 76, maxPx: 150 },
  { id: "publisher", label: "Publisher", sortable: true, defaultPx: 120, minPx: 76, maxPx: 280 },
  { id: "publicationTitle", label: "Publication", sortable: true, defaultPx: 140, minPx: 80, maxPx: 320 },
  { id: "attachmentCount", label: "Atts", menuLabel: "Attachments (count)", sortable: true, defaultPx: 52, minPx: 42, maxPx: 100 },
  { id: "noteCount", label: "Notes", menuLabel: "Notes (count)", sortable: true, defaultPx: 54, minPx: 44, maxPx: 100 },
  { id: "extra", label: "Extra", sortable: true, defaultPx: 130, minPx: 76, maxPx: 320 },
  { id: "citekey", label: "Citekey", sortable: true, defaultPx: 130, minPx: 80, maxPx: 260 },
  { id: "doi", label: "DOI", sortable: true, defaultPx: 140, minPx: 80, maxPx: 300 }
];
var DEFAULT_SETTINGS = {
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
  enableWriteBackBar: true,
  enableWriteBackRequests: false,
  syncGroups: true,
  autoSyncOnLoad: false,
  lastSyncIso: null,
  themeMode: "auto",
  // "auto" | "oled-dark" | "light"
  libraryCursors: {},
  // { "users/0": 123, "groups/412": 88 }
  leftPanePx: 220,
  rightPanePx: 320,
  leftPaneCollapsed: false,
  rightPaneCollapsed: false,
  sortBy: "dateModified",
  sortDir: "desc",
  visibleColumns: Object.assign({}, DEFAULT_VISIBLE_COLUMNS),
  columnWidths: {},
  bannerCollapsed: false,
  compactMode: false,
  defaultPdfOpenMode: "lightbox",
  // "lightbox" | "zotero"
  darkPdfMode: true,
  noteFullPaneMode: true
};
function setObsTip(el, text) {
  if (!el || !text) return;
  el.setAttribute("aria-label", String(text));
  el.setAttribute("data-tooltip-position", "top");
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
    blogPost: { label: "WEB", cls: "is-type-html" }
  };
  const spec = map[key] || { label: String(meta.label || "Item").toUpperCase().slice(0, 7), cls: "is-type-other" };
  return { label: spec.label, cls: spec.cls, fullLabel: meta.label || "Item" };
}
function renderItemTypePills(plugin, parentEl, item, opts) {
  if (!parentEl || !item) return 0;
  const showAll = Boolean(opts && opts.showAll);
  let count = 0;
  const addPill = (label, cls, tip, onClick) => {
    const btn = parentEl.createEl("button", { type: "button", cls: "tzs-type-pill " + cls, text: label });
    setObsTip(btn, tip);
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      onClick();
    });
    count++;
  };
  if (item.hasPdf) {
    addPill("PDF", "is-type-pdf", "Open primary PDF (Lightbox / Zotero per settings)", () => {
      plugin.openAttachmentOrNoteTarget({
        attachmentKey: item.primaryPdf ? item.primaryPdf.key : "",
        libraryScope: item.libraryScope,
        filename: item.primaryPdf ? item.primaryPdf.filename : "",
        label: item.title,
        badge: { kind: "pdf", canLightbox: "pdf" },
        openUrl: item.pdfUri,
        selectUri: item.selectUri
      });
    });
  }
  if (item.excalPath || item.zoteroExcalUrl) {
    addPill("EXCAL", "is-type-excal", item.excalPath ? "Open Excalidraw Visual Book in Obsidian" : "Open linked Excalidraw Visual Book", async () => {
      if (item.excalPath) {
        const f = plugin.app.vault.getAbstractFileByPath(item.excalPath);
        if (f instanceof TFile) {
          await plugin.app.workspace.getLeaf(false).openFile(f);
          return;
        }
      }
      if (item.zoteroExcalUrl) await plugin.openAttachmentOrNoteTarget({ openUrl: item.zoteroExcalUrl });
    });
  }
  if (item.svgPath || item.zoteroSvgUri) {
    addPill("SVG", "is-type-svg", item.svgPath ? "Preview SVG board in Lightbox" : "Preview SVG attachment in Lightbox", () => {
      const svgChild = (item.children || []).find((c) => c.badge && c.badge.kind === "svg");
      if (svgChild) plugin.openAttachmentOrNoteTarget(svgChild);
      else if (item.svgPath) plugin.openAttachmentOrNoteTarget({ vaultPath: item.svgPath, label: item.title, badge: { kind: "svg", canLightbox: "image" } });
      else if (item.zoteroSvgUri) plugin.openZoteroTarget(item.zoteroSvgUri);
    });
  }
  if (item.notePath) {
    addPill("MD", "is-type-md", "Open synced Literature Note in Obsidian", async () => {
      const f = plugin.app.vault.getAbstractFileByPath(item.notePath);
      if (f instanceof TFile) await plugin.app.workspace.getLeaf(false).openFile(f);
    });
  }
  if (item.htmlUri && (!item.hasPdf || showAll)) {
    addPill("HTML", "is-type-html", "Open HTML snapshot in Zotero", () => {
      plugin.openZoteroTarget(item.htmlUri);
    });
  }
  if (item.childNoteCount > 0 && (showAll || count < 4)) {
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
  const span = parent.createSpan({ cls, text: "\u25CF" });
  span.style.color = norm;
  return span;
}
function tryGetDesktopNode() {
  if (!Platform || !Platform.isDesktopApp) return null;
  try {
    const g = typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : null;
    const req = g && typeof g["require"] === "function" ? g["require"] : null;
    if (!req) return null;
    return {
      fs: req("node:fs"),
      path: req("node:path"),
      os: req("node:os")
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
  const profileRoots = [
    path.join(home, ".zotero", "zotero"),
    path.join(home, "Library", "Application Support", "Zotero"),
    path.join(home, "AppData", "Roaming", "Zotero", "Zotero")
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
    }
  }
  candidates.push(path.join(home, "Zotero", "storage"));
  for (let i = 0; i < candidates.length; i++) {
    try {
      if (fs.existsSync(candidates[i])) return candidates[i];
    } catch (_err) {
    }
  }
  return "";
}
async function copyTextSafe(text, doc) {
  const s = String(text || "");
  try {
    const w = doc && doc.defaultView || (typeof window !== "undefined" ? window : null);
    if (w && w.navigator && w.navigator.clipboard && typeof w.navigator.clipboard.writeText === "function") {
      await w.navigator.clipboard.writeText(s);
      return true;
    }
  } catch (_err) {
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
async function httpRequest({ url, method, headers, body, contentType }) {
  const opts = {
    url,
    method: method || "GET",
    headers: headers || {},
    throw: false
  };
  if (body !== void 0) opts.body = body;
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
    }
  };
}
var TextPromptModal = class extends Modal {
  constructor(app, { heading, desc, placeholder, defaultValue, confirmLabel, onSubmit }) {
    super(app);
    this.heading = heading;
    this.desc = desc;
    this.placeholder = placeholder || "";
    this.defaultValue = defaultValue || "";
    this.confirmLabel = confirmLabel || "Apply";
    this.onSubmit = onSubmit;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("tzs-modal-compact");
    contentEl.createEl("h3", { text: this.heading });
    if (this.desc) contentEl.createDiv({ cls: "tzs-muted", text: this.desc });
    const input = contentEl.createEl("input", { cls: "tzs-text-input", type: "text" });
    input.placeholder = this.placeholder;
    input.value = this.defaultValue;
    const bar = contentEl.createDiv({ cls: "tzs-btn-row tzs-mt-sm" });
    const okBtn = bar.createEl("button", { cls: "tzs-btn is-primary", text: this.confirmLabel });
    const cancelBtn = bar.createEl("button", { cls: "tzs-btn", text: "Cancel" });
    const submit = async () => {
      const val = input.value.trim();
      if (!val) return;
      this.close();
      await this.onSubmit(val);
    };
    okBtn.addEventListener("click", submit);
    cancelBtn.addEventListener("click", () => this.close());
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        submit();
      }
    });
    input.focus();
  }
};
var CollectionPickerModal = class extends Modal {
  constructor(app, collections, onPick) {
    super(app);
    this.collections = Array.isArray(collections) ? collections : [];
    this.onPick = onPick;
    this.filterText = "";
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("tzs-modal-compact");
    contentEl.createEl("h3", { text: "Add Item to Zotero Collection" });
    if (!this.collections.length) {
      contentEl.createDiv({ cls: "tzs-muted", text: "No collections indexed yet. Run Sync Now first." });
      return;
    }
    const searchInput = contentEl.createEl("input", {
      cls: "tzs-text-input tzs-picker-search",
      type: "text",
      placeholder: "Filter collections\u2026"
    });
    const list = contentEl.createDiv({ cls: "tzs-picker-list" });
    const renderList = () => {
      list.empty();
      const q = this.filterText.trim().toLowerCase();
      const matches = q ? this.collections.filter((col) => {
        const full = ((col.pathLabel || col.name || col.key || "") + " (" + (col.libraryName || "") + ")").toLowerCase();
        return full.includes(q);
      }) : this.collections;
      if (!matches.length) {
        list.createDiv({ cls: "tzs-empty", text: "No collections match your filter." });
        return;
      }
      for (let i = 0; i < matches.length; i++) {
        const col = matches[i];
        const fullLabel = (col.pathLabel || col.name || col.key) + " (" + col.libraryName + ")";
        const btn = list.createEl("button", {
          cls: "tzs-picker-item",
          text: fullLabel
        });
        btn.setAttribute("title", fullLabel);
        btn.addEventListener("click", async () => {
          this.close();
          await this.onPick(col);
        });
      }
    };
    searchInput.addEventListener("input", () => {
      this.filterText = searchInput.value;
      renderList();
    });
    renderList();
    searchInput.focus();
  }
};
var PdfPickerModal = class extends Modal {
  constructor(app, heading, sources, currentId, onPick) {
    super(app);
    this.heading = heading || "Choose PDF Source";
    this.sources = Array.isArray(sources) ? sources : [];
    this.currentId = currentId || "";
    this.onPick = onPick;
    this.filterText = "";
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("tzs-modal-compact");
    contentEl.createEl("h3", { text: this.heading });
    const searchInput = contentEl.createEl("input", {
      cls: "tzs-text-input tzs-picker-search",
      type: "text",
      placeholder: "Search Vault or Zotero PDFs\u2026"
    });
    const list = contentEl.createDiv({ cls: "tzs-picker-list" });
    const renderList = () => {
      list.empty();
      const q = this.filterText.trim().toLowerCase();
      if (!q && this.currentId) {
        const clearBtn = list.createEl("button", {
          cls: "tzs-picker-item",
          text: "Clear selection"
        });
        clearBtn.addEventListener("click", () => {
          this.close();
          this.onPick(null);
        });
      }
      const matches = q ? this.sources.filter((s) => {
        const hay = ((s.label || "") + " " + (s.vaultPath || "") + " " + (s.authorYear || "")).toLowerCase();
        return hay.includes(q);
      }) : this.sources;
      if (!matches.length) {
        list.createDiv({ cls: "tzs-empty", text: "No PDFs match your filter." });
        return;
      }
      for (let i = 0; i < matches.length; i++) {
        const src = matches[i];
        const btn = list.createEl("button", {
          cls: "tzs-picker-item",
          text: src.label
        });
        btn.setAttribute("title", src.vaultPath || src.label);
        btn.addEventListener("click", () => {
          this.close();
          this.onPick(src);
        });
      }
    };
    searchInput.addEventListener("input", () => {
      this.filterText = searchInput.value;
      renderList();
    });
    renderList();
    searchInput.focus();
  }
};
var MediaLightboxModal = class extends Modal {
  constructor(app, plugin, spec) {
    super(app);
    this.plugin = plugin;
    this.spec = spec || {};
    this.pageNum = Math.max(1, parseInt(this.spec.pageLabel, 10) || 1);
    this.numPages = 1;
    this.zoom = 1;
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
    head.createSpan({ cls: "tzs-studio-title", text: this.spec.title || this.spec.filename || "Preview" });
    this.controlsEl = head.createDiv({ cls: "tzs-btn-row tzs-lightbox-controls" });
    this.stageEl = contentEl.createDiv({ cls: "tzs-lightbox-stage" });
    this.stageEl.createDiv({ cls: "tzs-muted", text: "Loading attachment\u2026" });
    if (kind === "pdf") this.initPdf();
    else if (kind === "image") this.initImage();
    else if (kind === "audio" || kind === "video") this.initMedia(kind);
  }
  onClose() {
    if (this._blobUrl) {
      try {
        URL.revokeObjectURL(this._blobUrl);
      } catch (_err) {
      }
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
    const cacheKey = this.spec.vaultPath || (this.spec.libraryScope || "users/0") + ":" + (this.spec.attachmentKey || "");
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
    const prevBtn = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "\u25C0 Prev" });
    prevBtn.addEventListener("click", () => {
      if (this.pageNum > 1) {
        this.pageNum--;
        this.renderCurrentPdfPage();
      }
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
    const nextBtn = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Next \u25B6" });
    nextBtn.addEventListener("click", () => {
      if (this.pageNum < this.numPages) {
        this.pageNum++;
        this.renderCurrentPdfPage();
      }
    });
    const zmOut = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "\u2212" });
    zmOut.addEventListener("click", () => {
      this.zoom = Math.max(0.5, Number((this.zoom - 0.2).toFixed(2)));
      this.renderCurrentPdfPage();
    });
    const zmFit = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: Math.round(this.zoom * 100) + "%" });
    zmFit.addEventListener("click", () => {
      this.zoom = 1;
      this.renderCurrentPdfPage();
    });
    const zmIn = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "+" });
    zmIn.addEventListener("click", () => {
      this.zoom = Math.min(2.6, Number((this.zoom + 0.2).toFixed(2)));
      this.renderCurrentPdfPage();
    });
    const isDark = Boolean(this.plugin.settings.darkPdfMode);
    const dkBtn = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn" + (isDark ? " is-active-toggle" : ""), text: isDark ? "\u263E Dark PDF" : "\u2600 Original" });
    dkBtn.addEventListener("click", async () => {
      this.plugin.settings.darkPdfMode = !this.plugin.settings.darkPdfMode;
      await this.plugin.saveSettings();
      await this.renderCurrentPdfPage();
    });
    if (this.spec.vaultPath) {
      const tabBtn = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Open in Tab" });
      tabBtn.addEventListener("click", async () => {
        const f = this.app.vault.getAbstractFileByPath(this.spec.vaultPath);
        if (f instanceof TFile) {
          await this.plugin.openFileInObsidianPane(f, "tab");
          this.close();
        }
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
    const zmOut = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "\u2212" });
    zmOut.addEventListener("click", () => {
      this.zoom = Math.max(0.25, Number((this.zoom - 0.25).toFixed(2)));
      this.renderImageStage();
    });
    const fitBtn = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Fit" });
    fitBtn.addEventListener("click", () => {
      this.zoom = 0;
      this.renderImageStage();
    });
    const oneBtn = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "100%" });
    oneBtn.addEventListener("click", () => {
      this.zoom = 1;
      this.renderImageStage();
    });
    const zmIn = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "+" });
    zmIn.addEventListener("click", () => {
      this.zoom = Math.min(4, Number((this.zoom + 0.25).toFixed(2)));
      this.renderImageStage();
    });
    const bgBtn = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: this.darkBackdrop ? "Light BG" : "Dark BG" });
    bgBtn.addEventListener("click", () => {
      this.darkBackdrop = !this.darkBackdrop;
      this.renderImageControls();
      this.renderImageStage();
    });
    if (this.spec.vaultPath) {
      const tabBtn = this.controlsEl.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Open in Tab" });
      tabBtn.addEventListener("click", async () => {
        const f = this.app.vault.getAbstractFileByPath(this.spec.vaultPath);
        if (f instanceof TFile) {
          await this.plugin.openFileInObsidianPane(f, "tab");
          this.close();
        }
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
};
var AnnotationSearchModal = class extends Modal {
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
    const head = contentEl.createDiv({ cls: "tzs-search-head" });
    const logoHost = head.createDiv({ cls: "tzs-logo-graphic" });
    bento.mountSvg(logoHost, bento.renderSyncLogoBentoSVG(this.plugin.getEffectiveTheme(contentEl.ownerDocument)));
    const headText = head.createDiv({ cls: "tzs-search-head-copy" });
    headText.createEl("h3", { cls: "tzs-brand-title", text: "Library & Annotation Search" });
    headText.createDiv({ cls: "tzs-muted", text: "Double-click / Enter: open natively in Obsidian \xB7 Shift+Enter: copy Z-Link \xB7 Ctrl+Enter: open PDF in Zotero" });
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
    mkSel("Library", libs, this.libraryFilter, (v) => {
      this.libraryFilter = v;
    });
    const cols = [{ value: "all", label: "All Collections" }].concat(
      this.plugin.getAllIndexedCollections().map((c) => ({ value: c.key, label: c.pathLabel || c.name }))
    );
    mkSel("Collection", cols, this.collectionFilter, (v) => {
      this.collectionFilter = v;
    });
    mkSel("Origin", [
      { value: "all", label: "All Origins" },
      { value: "manual", label: "Manual" },
      { value: "ai-first-pass", label: "#ai-first-pass" },
      { value: "e-ink", label: "E-Ink Import" }
    ], this.originFilter, (v) => {
      this.originFilter = v;
    });
    mkSel("Type", [
      { value: "all", label: "All Types" },
      { value: "highlight", label: "Highlight" },
      { value: "underline", label: "Underline" },
      { value: "note", label: "Sticky Note" },
      { value: "image", label: "Area Crop" },
      { value: "ink", label: "Ink" }
    ], this.typeFilter, (v) => {
      this.typeFilter = v;
    });
  }
  runSearch() {
    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    this.results = core.searchIndexRecords(this.plugin.searchIndex, this.query, {
      slotId: this.slotFilter,
      libraryScope: this.libraryFilter,
      collectionKey: this.collectionFilter,
      origin: this.originFilter,
      annotationType: this.typeFilter,
      limit: 120
    });
    const elapsed = ((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0).toFixed(1);
    this.statsEl.textContent = this.results.length + " match(es) across " + this.plugin.searchIndex.length + " indexed annotation(s) \xB7 " + elapsed + "ms";
    this.listEl.empty();
    if (!this.results.length) {
      this.listEl.createDiv({
        cls: "tzs-empty",
        text: this.plugin.searchIndex.length ? "No annotations match the active filters." : "Index is empty. Click Sync Now in Zotero Desk to pull your Zotero libraries."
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
      if (hit.text) row.createDiv({ cls: "tzs-hit-quote", text: "\u201C" + hit.text + "\u201D" });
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
};
function buildLibraryTrees(libs, allRows) {
  const libTrees = /* @__PURE__ */ new Map();
  const colLabelByKey = /* @__PURE__ */ new Map();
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
function renderCollectionsTreeBody(plugin, hostEl, allRows, libs, libTrees, onSelectChange) {
  const bs = plugin.browserState;
  const libScopedRows = bs.libraryFilter === "all" ? allRows : allRows.filter((r) => r.libraryScope === bs.libraryFilter);
  const allBtn = hostEl.createDiv({ cls: "tzs-tree-row" });
  if (bs.libraryFilter === "all" && !bs.activeCollectionKey && !bs.activeVirtualScope) {
    allBtn.addClass("is-active");
  }
  allBtn.createSpan({ cls: "tzs-tree-label", text: "\u{1F4DA} All Libraries" });
  allBtn.createSpan({ cls: "tzs-tree-count", text: String(allRows.length) });
  allBtn.addEventListener("click", () => {
    bs.libraryFilter = "all";
    bs.activeCollectionKey = null;
    bs.activeVirtualScope = null;
    bs.tableDisplayLimit = 200;
    onSelectChange();
  });
  const renderColNodes = (nodes, libApiPath, depth) => {
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const nodeKey = libApiPath + ":" + n.key;
      const hasKids = n.children && n.children.length > 0;
      const isExp = bs.expandedCollections.has(nodeKey);
      const row = hostEl.createDiv({ cls: "tzs-tree-row is-collection" });
      row.style.paddingLeft = 12 + depth * 13 + "px";
      if (bs.libraryFilter === libApiPath && bs.activeCollectionKey === n.key) {
        row.addClass("is-active");
      }
      if (hasKids) {
        const tog = row.createSpan({ cls: "tzs-tree-toggle", text: isExp ? "\u25BE" : "\u25B8" });
        tog.addEventListener("click", (ev) => {
          ev.stopPropagation();
          if (bs.expandedCollections.has(nodeKey)) bs.expandedCollections.delete(nodeKey);
          else bs.expandedCollections.add(nodeKey);
          onSelectChange();
        });
      } else {
        row.createSpan({ cls: "tzs-tree-toggle is-spacer", text: "\xB7" });
      }
      const lbl = row.createSpan({ cls: "tzs-tree-label", text: "\u{1F4C1} " + n.name });
      setObsTip(lbl, n.fullPath + " (" + n.totalCount + ")");
      row.createSpan({ cls: "tzs-tree-count", text: String(n.totalCount) });
      row.addEventListener("click", () => {
        bs.libraryFilter = libApiPath;
        bs.activeCollectionKey = n.key;
        bs.activeVirtualScope = null;
        bs.tableDisplayLimit = 200;
        onSelectChange();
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
  for (let i = 0; i < libs.length; i++) {
    const lib = libs[i];
    const lCount = allRows.filter((r) => r.libraryScope === lib.apiPath).length;
    const lRow = hostEl.createDiv({ cls: "tzs-tree-row is-lib-root" });
    if (bs.libraryFilter === lib.apiPath && !bs.activeCollectionKey && !bs.activeVirtualScope) {
      lRow.addClass("is-active");
    }
    const libIcon = lib.type === "group" ? "\u{1F465} " : "\u{1F3DB}\uFE0F ";
    const lLbl = lRow.createSpan({ cls: "tzs-tree-label", text: libIcon + lib.name });
    setObsTip(lLbl, lib.name + " (" + lib.apiPath + ")");
    lRow.createSpan({ cls: "tzs-tree-count", text: String(lCount) });
    lRow.addEventListener("click", () => {
      bs.libraryFilter = lib.apiPath;
      bs.activeCollectionKey = null;
      bs.activeVirtualScope = null;
      bs.tableDisplayLimit = 200;
      onSelectChange();
    });
    const tree = libTrees.get(lib.apiPath) || [];
    renderColNodes(tree, lib.apiPath, 1);
  }
  const qvSec = hostEl.createDiv({ cls: "tzs-tree-section" });
  qvSec.createDiv({ cls: "tzs-section-label", text: "Quick Views" });
  const quickViews = [
    { id: "unfiled", label: "Unfiled", count: libScopedRows.filter((r) => !r.collectionKeys.length).length },
    { id: "with-pdf", label: "With PDFs", count: libScopedRows.filter((r) => r.hasPdf).length },
    { id: "synced", label: "Synced Notes", count: libScopedRows.filter((r) => r.status === "synced").length },
    { id: "pending", label: "Pending Delta", count: libScopedRows.filter((r) => r.status === "pending").length },
    { id: "unimported", label: "Unimported", count: libScopedRows.filter((r) => r.status === "missing").length }
  ];
  for (let i = 0; i < quickViews.length; i++) {
    const qv = quickViews[i];
    const qRow = qvSec.createDiv({ cls: "tzs-tree-row" });
    if (bs.activeVirtualScope === qv.id) qRow.addClass("is-active");
    if (qv.count === 0) qRow.addClass("is-zero");
    qRow.createSpan({ cls: "tzs-tree-label", text: qv.label });
    qRow.createSpan({ cls: "tzs-tree-count", text: String(qv.count) });
    qRow.addEventListener("click", () => {
      bs.activeVirtualScope = bs.activeVirtualScope === qv.id ? null : qv.id;
      bs.activeCollectionKey = null;
      bs.tableDisplayLimit = 200;
      onSelectChange();
    });
  }
  const tagCounts = /* @__PURE__ */ new Map();
  for (let i = 0; i < libScopedRows.length; i++) {
    const ts = libScopedRows[i].tags || [];
    for (let j = 0; j < ts.length; j++) {
      const tk = ts[j];
      tagCounts.set(tk, (tagCounts.get(tk) || 0) + 1);
    }
  }
  const tagSec = hostEl.createDiv({ cls: "tzs-tree-section" });
  const tagHead = tagSec.createDiv({ cls: "tzs-tree-row is-sec-head" });
  tagHead.createSpan({ cls: "tzs-section-label", text: (bs.tagsExpanded ? "\u25BE " : "\u25B8 ") + "Tags (" + tagCounts.size + ")" });
  tagHead.addEventListener("click", () => {
    bs.tagsExpanded = !bs.tagsExpanded;
    onSelectChange();
  });
  let tagSearchEl = null;
  if (bs.tagsExpanded && tagCounts.size > 0) {
    tagSearchEl = tagSec.createEl("input", { cls: "tzs-text-input tzs-tag-search", type: "text" });
    tagSearchEl.placeholder = "Filter tags\u2026";
    tagSearchEl.value = bs.tagQuery;
    tagSearchEl.addEventListener("input", () => {
      bs.tagQuery = tagSearchEl.value;
      const pos = tagSearchEl.selectionStart;
      clearTimeout(plugin._tagTimer);
      plugin._tagTimer = setTimeout(() => {
        plugin._pendingTreeFocus = { role: "tag-search", selStart: pos, selEnd: pos };
        onSelectChange();
      }, 140);
    });
    const tq = bs.tagQuery.trim().toLowerCase();
    const sortedTags = Array.from(tagCounts.entries()).filter(([name]) => !tq || name.toLowerCase().indexOf(tq) !== -1).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 40);
    const chips = tagSec.createDiv({ cls: "tzs-tag-chips" });
    for (let i = 0; i < sortedTags.length; i++) {
      const [tName, tCount] = sortedTags[i];
      const chip = chips.createEl("button", { cls: "tzs-tag-chip", text: tName + " (" + tCount + ")" });
      if (bs.activeTagFilter && bs.activeTagFilter.toLowerCase() === tName.toLowerCase()) {
        chip.addClass("is-active");
      }
      chip.addEventListener("click", () => {
        bs.activeTagFilter = bs.activeTagFilter && bs.activeTagFilter.toLowerCase() === tName.toLowerCase() ? null : tName;
        bs.tableDisplayLimit = 200;
        onSelectChange();
      });
    }
    if (!sortedTags.length) {
      chips.createDiv({ cls: "tzs-muted", text: "No matching tags." });
    }
  }
  if (plugin._pendingTreeFocus && plugin._pendingTreeFocus.role === "tag-search" && tagSearchEl) {
    const pf = plugin._pendingTreeFocus;
    plugin._pendingTreeFocus = null;
    tagSearchEl.focus();
    try {
      tagSearchEl.setSelectionRange(pf.selStart, pf.selEnd);
    } catch (_err) {
    }
  }
}
function renderItemInspectorBody(plugin, hostEl, selectedItem, state, onRefresh) {
  if (!selectedItem) {
    hostEl.createDiv({ cls: "tzs-empty", text: "Select any item row (or open a synced Literature Note) to inspect metadata, annotations, and write-back controls." });
    return;
  }
  const itemAnns = plugin.getAnnotationsForItem(selectedItem.libraryScope, selectedItem.key);
  const childrenList = Array.isArray(selectedItem.children) ? selectedItem.children : [];
  const activeSubKey = plugin.browserState && plugin.browserState.selectedSubItemKey;
  const activeNoteChild = activeSubKey ? childrenList.find((c) => c.id === activeSubKey && c.subType === "note") : null;
  if (activeNoteChild && plugin.settings.noteFullPaneMode !== false) {
    const full = hostEl.createDiv({ cls: "tzs-note-full-pane" });
    const fHead = full.createDiv({ cls: "tzs-note-full-head" });
    const backBtn = fHead.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "\u2190 Back to Item" });
    backBtn.addEventListener("click", () => {
      plugin.browserState.selectedSubItemKey = null;
      plugin.refreshWorkspaceViews();
    });
    fHead.createSpan({ cls: "tzs-type-pill is-type-csv", text: "NOTE" });
    const cardBtn = fHead.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Card View" });
    cardBtn.addEventListener("click", async () => {
      plugin.settings.noteFullPaneMode = false;
      await plugin.saveSettings();
      plugin.refreshWorkspaceViews();
    });
    full.createDiv({ cls: "tzs-note-full-title", text: activeNoteChild.label });
    full.createDiv({ cls: "tzs-note-full-body", text: activeNoteChild.fullText || "(Empty Zotero note)" });
    const npActs = full.createDiv({ cls: "tzs-btn-row tzs-note-full-actions" });
    const openZnBtn = npActs.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Open in Zotero" });
    openZnBtn.addEventListener("click", () => plugin.openAttachmentOrNoteTarget(activeNoteChild));
    const copyZnBtn = npActs.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Copy Note Text" });
    copyZnBtn.addEventListener("click", async () => {
      await copyTextSafe(activeNoteChild.fullText || "", getSafeDoc(copyZnBtn));
      new Notice("Copied Zotero note text.");
    });
    return;
  }
  const metaCard = hostEl.createDiv({ cls: "tzs-inspector-meta" });
  const kindBadge = getItemKindBadge(selectedItem.itemType);
  const badgeRow = metaCard.createDiv({ cls: "tzs-meta-pills" });
  const kindPill = badgeRow.createSpan({ cls: "tzs-type-pill " + kindBadge.cls, text: kindBadge.label });
  setObsTip(kindPill, kindBadge.fullLabel);
  const ckPill = badgeRow.createEl("button", { cls: "tzs-cc-cell-pill is-disabled", text: "@" + selectedItem.citekey });
  setObsTip(ckPill, "Copy citekey @" + selectedItem.citekey);
  ckPill.addEventListener("click", async () => {
    await copyTextSafe("@" + selectedItem.citekey, getSafeDoc(ckPill));
    new Notice("Copied @" + selectedItem.citekey);
  });
  renderItemTypePills(plugin, badgeRow, selectedItem, { showAll: true });
  metaCard.createDiv({ cls: "tzs-inspector-title", text: selectedItem.title || selectedItem.displayLabel });
  const byLine = [selectedItem.creators || "Unknown creator", selectedItem.year || ""].filter(Boolean).join(" \xB7 ");
  metaCard.createDiv({ cls: "tzs-muted", text: byLine });
  if (selectedItem.publicationTitle) metaCard.createDiv({ cls: "tzs-muted", text: selectedItem.publicationTitle });
  if (selectedItem.doi) metaCard.createDiv({ cls: "tzs-muted", text: "DOI: " + selectedItem.doi });
  if (selectedItem.collectionNames && selectedItem.collectionNames.length) {
    const cRow = metaCard.createDiv({ cls: "tzs-meta-pills tzs-mt-sm" });
    for (let i = 0; i < selectedItem.collectionNames.length; i++) {
      cRow.createSpan({ cls: "tzs-tag-chip", text: "\u{1F4C1} " + selectedItem.collectionNames[i] });
    }
  }
  if (selectedItem.tags && selectedItem.tags.length) {
    const tRow = metaCard.createDiv({ cls: "tzs-meta-pills tzs-mt-sm" });
    for (let i = 0; i < selectedItem.tags.length; i++) {
      tRow.createSpan({ cls: "tzs-tag-chip", text: selectedItem.tags[i] });
    }
  }
  const pdfText = selectedItem.primaryPdf ? "\u{1F4C4} " + (selectedItem.primaryPdf.filename || selectedItem.primaryPdf.title || selectedItem.primaryPdf.key) : "No PDF attachment";
  metaCard.createDiv({ cls: "tzs-muted tzs-mt-sm", text: pdfText });
  hostEl.createDiv({
    cls: "tzs-callout-ok tzs-mt-sm tzs-protected-pill",
    text: "\u25CF Protected zones active (TNT_META \xB7 TNT_SYNC \xB7 prose & ^block-id)"
  });
  const bar = hostEl.createDiv({ cls: "tzs-btn-row tzs-mt-sm" });
  const syncOneBtn = bar.createEl("button", { cls: "tzs-btn is-primary tzs-cc-mini-btn", text: "Sync Note" });
  syncOneBtn.addEventListener("click", async () => {
    await plugin.syncItem(selectedItem.libraryScope, selectedItem.key);
    plugin.refreshWorkspaceViews();
  });
  if (selectedItem.notePath) {
    const openNoteBtn = bar.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn", text: "Open Note" });
    openNoteBtn.addEventListener("click", async () => {
      const f = plugin.app.vault.getAbstractFileByPath(selectedItem.notePath);
      if (f instanceof TFile) await plugin.app.workspace.getLeaf(false).openFile(f);
    });
  }
  if (selectedItem.pdfUri) {
    const openPdfBtn = bar.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn", text: "Open PDF" });
    openPdfBtn.addEventListener("click", () => plugin.openAttachmentOrNoteTarget({
      attachmentKey: selectedItem.primaryPdf ? selectedItem.primaryPdf.key : "",
      libraryScope: selectedItem.libraryScope,
      filename: selectedItem.primaryPdf ? selectedItem.primaryPdf.filename : "",
      label: selectedItem.title,
      badge: { kind: "pdf", canLightbox: "pdf" },
      openUrl: selectedItem.pdfUri,
      selectUri: selectedItem.selectUri
    }));
  }
  const openZBtn = bar.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn", text: "Open Zotero" });
  openZBtn.addEventListener("click", () => plugin.openZoteroTarget(selectedItem.selectUri));
  const tagBtn = bar.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn", text: "+ Tag" });
  tagBtn.addEventListener("click", () => plugin.promptAddTag(selectedItem.libraryScope, selectedItem.key));
  const colBtn2 = bar.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn", text: "+ Collection" });
  colBtn2.addEventListener("click", () => plugin.promptAddCollection(selectedItem.libraryScope, selectedItem.key));
  const relBtn = bar.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn", text: "+ dc:relation" });
  relBtn.addEventListener("click", () => plugin.promptAddRelation(selectedItem.libraryScope, selectedItem.key));
  if (activeNoteChild) {
    const npCard = hostEl.createDiv({ cls: "tzs-note-preview-card tzs-mt-sm" });
    const npHead = npCard.createDiv({ cls: "tzs-note-preview-head" });
    npHead.createSpan({ cls: "tzs-type-pill is-type-csv", text: "NOTE" });
    npHead.createSpan({ cls: "tzs-studio-title", text: activeNoteChild.label });
    const fpBtn = npHead.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Full Pane" });
    fpBtn.addEventListener("click", async () => {
      plugin.settings.noteFullPaneMode = true;
      await plugin.saveSettings();
      plugin.refreshWorkspaceViews();
    });
    const closeNp = npHead.createEl("button", { type: "button", cls: "tzs-cc-drawer-expand-btn", text: "\xD7" });
    setObsTip(closeNp, "Close note preview");
    closeNp.addEventListener("click", () => {
      plugin.browserState.selectedSubItemKey = null;
      plugin.refreshWorkspaceViews();
    });
    npCard.createDiv({ cls: "tzs-note-preview-body", text: activeNoteChild.fullText || "(Empty Zotero note)" });
    const npActs = npCard.createDiv({ cls: "tzs-btn-row tzs-mt-sm" });
    const openZnBtn = npActs.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Open in Zotero" });
    openZnBtn.addEventListener("click", () => plugin.openAttachmentOrNoteTarget(activeNoteChild));
    const copyZnBtn = npActs.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn", text: "Copy Note Text" });
    copyZnBtn.addEventListener("click", async () => {
      await copyTextSafe(activeNoteChild.fullText || "", getSafeDoc(copyZnBtn));
      new Notice("Copied Zotero note text.");
    });
  }
  if (childrenList.length > 0) {
    hostEl.createDiv({ cls: "tzs-section-label tzs-mt-sm", text: "Attachments & Notes (" + childrenList.length + ")" });
    const chWrap = hostEl.createDiv({ cls: "tzs-inspector-children" });
    for (let i = 0; i < childrenList.length; i++) {
      const ch = childrenList[i];
      const chRow = chWrap.createDiv({ cls: "tzs-inspector-child-row" });
      if (activeSubKey && activeSubKey === ch.id) chRow.addClass("is-active");
      const badge = ch.badge || { label: "FILE", cls: "is-type-other" };
      chRow.createSpan({ cls: "tzs-type-pill " + badge.cls, text: badge.label });
      const chLbl = chRow.createSpan({ cls: "tzs-inspector-child-label", text: ch.label });
      setObsTip(chLbl, ch.filename || ch.label);
      const actBtn = chRow.createEl("button", {
        type: "button",
        cls: "tzs-btn tzs-cc-mini-btn tzs-sub-open-btn",
        text: ch.subType === "note" ? "Read" : "Open"
      });
      actBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        if (ch.subType === "note") {
          plugin.browserState.selectedSubItemKey = ch.id;
          plugin.refreshWorkspaceViews();
        } else {
          plugin.openAttachmentOrNoteTarget(ch);
        }
      });
      chRow.addEventListener("click", () => {
        plugin.browserState.selectedSubItemKey = ch.id;
        plugin.refreshWorkspaceViews();
      });
      chRow.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        plugin.openSubItemContextMenu(ev, selectedItem, ch);
      });
    }
  }
  const activeSlots = /* @__PURE__ */ new Map();
  for (let i = 0; i < itemAnns.length; i++) {
    const a = itemAnns[i];
    if (!activeSlots.has(a.slotId)) activeSlots.set(a.slotId, { id: a.slotId, name: a.slotName, color: a.color });
  }
  const filteredAnns = itemAnns.filter((a) => {
    if (state.slotFilter !== "all" && a.slotId !== state.slotFilter) return false;
    if (state.originFilter !== "all" && a.origin !== state.originFilter) return false;
    return true;
  });
  hostEl.createDiv({ cls: "tzs-section-label tzs-mt-sm", text: "Annotations (" + filteredAnns.length + "/" + itemAnns.length + ")" });
  if (itemAnns.length > 0) {
    const slotFilterRow = hostEl.createDiv({ cls: "tzs-cc-pill-group tzs-mt-sm" });
    const allSlotBtn = slotFilterRow.createEl("button", { cls: "tzs-cc-pill", text: "All" });
    if (state.slotFilter === "all") allSlotBtn.addClass("is-active");
    allSlotBtn.addEventListener("click", () => {
      state.slotFilter = "all";
      onRefresh();
    });
    for (const sl of activeSlots.values()) {
      const sb = slotFilterRow.createEl("button", { cls: "tzs-cc-pill" });
      makeDotSpan(sb, sl.color);
      setObsTip(sb, sl.name);
      if (state.slotFilter === sl.id) sb.addClass("is-active");
      sb.addEventListener("click", () => {
        state.slotFilter = sl.id;
        onRefresh();
      });
    }
    const origRow = hostEl.createDiv({ cls: "tzs-cc-pill-group tzs-mt-sm" });
    [
      { id: "all", label: "All Origins" },
      { id: "manual", label: "Manual" },
      { id: "ai-first-pass", label: "#ai-first-pass" },
      { id: "e-ink", label: "E-Ink" }
    ].forEach((og) => {
      const ob = origRow.createEl("button", { cls: "tzs-cc-pill", text: og.label });
      if (state.originFilter === og.id) ob.addClass("is-active");
      ob.addEventListener("click", () => {
        state.originFilter = og.id;
        onRefresh();
      });
    });
  }
  if (!filteredAnns.length) {
    hostEl.createDiv({ cls: "tzs-empty", text: itemAnns.length ? "No annotations match the active inspector filters." : "No PDF annotations found on this source yet." });
  } else {
    for (let i = 0; i < filteredAnns.length; i++) {
      const ann = filteredAnns[i];
      const card = hostEl.createDiv({ cls: "tzs-ann-card" });
      card.style.borderLeftColor = ann.color;
      const cTop = card.createDiv({ cls: "tzs-hit-top" });
      makeDotSpan(cTop, ann.color);
      cTop.createSpan({ cls: "tzs-hit-source", text: ann.slotName + " \xB7 p. " + (ann.pageLabel || "?") });
      if (ann.origin === "ai-first-pass") cTop.createSpan({ cls: "tzs-cc-cell-pill is-outdated", text: "#ai-first-pass" });
      if (ann.origin === "e-ink") cTop.createSpan({ cls: "tzs-cc-cell-pill is-ok", text: "E-Ink" });
      if (ann.text) card.createDiv({ cls: "tzs-hit-quote", text: "\u201C" + ann.text + "\u201D" });
      if (ann.comment) card.createDiv({ cls: "tzs-hit-comment", text: ann.comment });
      const actRow = card.createDiv({ cls: "tzs-btn-row tzs-ann-actions" });
      const insBtn = actRow.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn", text: "Insert Quote" });
      insBtn.addEventListener("click", () => plugin.insertAnnotationQuote(ann));
      const zlBtn = actRow.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn", text: "Copy Z-Link" });
      zlBtn.addEventListener("click", async () => {
        await copyTextSafe(ann.zoteroUri, getSafeDoc(zlBtn));
        new Notice("Copied Z-Link.");
      });
      const pKey = ann.annotationKey || ann.id;
      const isPrev = state.previewOpenAnnKeys.has(pKey);
      const pvBtn = actRow.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn", text: isPrev ? "Hide Preview" : "Preview Region" });
      pvBtn.addEventListener("click", () => {
        if (state.previewOpenAnnKeys.has(pKey)) state.previewOpenAnnKeys.delete(pKey);
        else state.previewOpenAnnKeys.add(pKey);
        onRefresh();
      });
      if (isPrev) {
        const pHost = card.createDiv({ cls: "tzs-loupe-preview-host tzs-mt-sm" });
        pHost.createDiv({ cls: "tzs-muted", text: "Rendering PDF region via loadPdfJs()\u2026" });
        plugin.renderPdfCropInto(pHost, {
          libraryScope: ann.libraryScope,
          attachmentKey: ann.attachmentKey,
          pageLabel: ann.pageLabel || "1",
          position: ann.position
        });
      }
    }
  }
}
var TaxonomyZoteroSyncView = class extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.activeTab = "sync";
    this.selectedRowKeys = /* @__PURE__ */ new Set();
    this.inspectorState = {
      slotFilter: "all",
      originFilter: "all",
      previewOpenAnnKeys: /* @__PURE__ */ new Set()
    };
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
      linkDcRelation: false
    };
    this.einkState = {
      device: "auto",
      pdfFilePath: "",
      annots: [],
      colorGroups: [],
      overrides: {},
      statusMsg: "",
      createVisualBook: false,
      pushToZotero: false
    };
    this.migrationState = {
      scanned: false,
      legacyNotes: [],
      importedSettings: null,
      lastResult: ""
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
  setTab(tabId) {
    if (["sync", "search", "dual-pdf", "eink", "migration"].includes(tabId)) {
      this.activeTab = tabId;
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
    }).catch(() => {
    });
  }
  render() {
    const container = this.containerEl.children[1];
    if (!container) return;
    const doc = getSafeDoc(container);
    container.empty();
    const effTheme = this.plugin.getEffectiveTheme(doc);
    const themeMode = this.plugin.settings.themeMode || "auto";
    const root = container.createDiv({ cls: "tzs-cc-root" });
    if (themeMode === "oled-dark") root.dataset.tzsTheme = "oled";
    else if (themeMode === "light") root.dataset.tzsTheme = "light";
    if (this.plugin.settings.compactMode) root.addClass("is-compact-mode");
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
    else if (this.activeTab === "migration") this.renderMigrationTab(body);
  }
  renderHeader(root, effTheme, doc) {
    const head = root.createDiv({ cls: "tzs-cc-header" });
    const brand = head.createDiv({ cls: "tzs-brand-row" });
    const logoHost = brand.createDiv({ cls: "tzs-logo-graphic" });
    bento.mountSvg(logoHost, bento.renderSyncLogoBentoSVG(effTheme));
    const copy = brand.createDiv({ cls: "tzs-brand-copy" });
    const titleRow = copy.createDiv({ cls: "tzs-brand-title-row" });
    titleRow.createEl("h2", { cls: "tzs-brand-title", text: "Zotero Desk" });
    titleRow.createSpan({ cls: "tzs-layer-badge", text: "LAYER 0" });
    copy.createDiv({
      cls: "tzs-brand-sub",
      text: "Direct Zotero 7/8/10 Local HTTP API \xB7 Zero ZotLit/ZotFlow dependencies \xB7 Personal + Group Libraries"
    });
    const right = head.createDiv({ cls: "tzs-cc-header-actions" });
    const health = this.plugin.getHealth();
    const statusPill = right.createSpan({
      cls: "tzs-cc-sat-pill " + (health.zoteroLocalOnline ? "is-ok" : "is-outdated"),
      text: health.zoteroLocalOnline ? "\u25CF Local API Online" : "\u25CF Local API Offline"
    });
    setObsTip(statusPill, "Status of Zotero Desktop Local HTTP API (localhost:" + this.plugin.settings.localPort + ")");
    const syncBtn = right.createEl("button", { cls: "tzs-btn is-primary", text: "\u{1F504} Sync Now" });
    setObsTip(syncBtn, "Run incremental delta sync across Personal and Group libraries");
    syncBtn.addEventListener("click", async () => {
      syncBtn.disabled = true;
      syncBtn.textContent = "Syncing\u2026";
      try {
        await this.plugin.syncNow({ interactive: true });
      } finally {
        this.render();
      }
    });
    const searchBtn = right.createEl("button", { cls: "tzs-btn", text: "\u{1F50D} Quick Search" });
    setObsTip(searchBtn, "Open instant <50ms annotation search modal");
    searchBtn.addEventListener("click", () => this.plugin.openSearchModal());
    const curMode = this.plugin.settings.themeMode || "auto";
    const themeLabel = curMode === "oled-dark" ? "Theme: OLED" : curMode === "light" ? "Theme: Light" : "Theme: Native";
    const nextMode = curMode === "auto" ? "oled-dark" : curMode === "oled-dark" ? "light" : "auto";
    const themeBtn = right.createEl("button", {
      cls: "tzs-btn",
      text: themeLabel
    });
    setObsTip(themeBtn, "Cycle Command Center theme: Native Obsidian \u2192 OLED Dark \u2192 Light");
    themeBtn.addEventListener("click", async () => {
      this.plugin.settings.themeMode = nextMode;
      await this.plugin.saveSettings();
      this.render();
    });
    const isCompact = Boolean(this.plugin.settings.compactMode);
    const compactBtn = right.createEl("button", {
      type: "button",
      cls: "tzs-btn tzs-compact-btn" + (isCompact ? " is-active-toggle" : "")
    });
    applyIcon(compactBtn.createSpan({ cls: "tzs-dock-icon" }), isCompact ? "maximize-2" : "minimize-2", isCompact ? "\u2922" : "\u2921");
    compactBtn.createSpan({ text: isCompact ? " Full" : " Compact" });
    setObsTip(compactBtn, "Toggle Compact mode: shrinks header, hides banner, and tightens rows for small screens");
    compactBtn.addEventListener("click", async () => {
      this.plugin.settings.compactMode = !isCompact;
      await this.plugin.saveSettings();
      this.render();
    });
  }
  renderTabTray(root) {
    const tray = root.createDiv({ cls: "tzs-cc-tabs" });
    const tabs = [
      { id: "sync", label: "Library & Sync" },
      { id: "search", label: "Search & Loupe" },
      { id: "dual-pdf", label: "Dual-PDF Split" },
      { id: "eink", label: "E-Ink Import" },
      { id: "migration", label: "Migration" }
    ];
    for (let i = 0; i < tabs.length; i++) {
      const t = tabs[i];
      const btn = tray.createEl("button", { cls: "tzs-cc-tab-btn", text: t.label });
      if (this.activeTab === t.id) btn.addClass("is-active");
      setObsTip(btn, "Switch to " + t.label + " workspace");
      btn.addEventListener("click", () => {
        this.activeTab = t.id;
        this.render();
      });
    }
  }
  renderTabBanner(root, effTheme) {
    const metaMap = {
      sync: {
        kicker: "INCREMENTAL DELTA SYNC",
        heading: "Personal & Group Libraries with Anti-Overwrite Notes",
        desc: "Zotero 7/8/10 Official Local API (localhost:23119/api) with since=<lastVersion> cursors, native citationKey resolution, and ^block-id preservation.",
        accent: "#cc2936"
      },
      search: {
        kicker: "INSTANT INDEX & HOVER LOUPE",
        heading: "Sub-50ms Annotation Search & PDF Crop Preview",
        desc: "Filter highlights, underlines, notes, and crops by 9-slot color, collection, library, origin, and attachment type with live PDF.js region rendering.",
        accent: "#38bdf8"
      },
      "dual-pdf": {
        kicker: "DIALECTICAL COMPARISON",
        heading: "Side-by-Side Dual-PDF Split & Provenance-Safe Callouts",
        desc: "Pair passages across two PDFs (Supports, Contradicts, Extends, Methodological Critique) and emit Layer 4-compatible [!quote] blocks + optional dc:relation.",
        accent: "#34d399"
      },
      eink: {
        kicker: "TABLET & E-INK NORMALIZER",
        heading: "Import Annotated PDFs (iPad / Onyx Boox / reMarkable / Kindle Scribe)",
        desc: "Read embedded /Annots via built-in PDF.js, snap device highlight colors to your active 9-slot palette with CIE Lab preview, and bypass cloud caps.",
        accent: "#a78bfa"
      },
      migration: {
        kicker: "ONE-TIME NON-DESTRUCTIVE MIGRATION",
        heading: "Migrate from ZotLit + ZotFlow Bridge",
        desc: "Import storage path, libraries, and note folders; wrap legacy ZF_NOTE_BEG / [!zotflow-*] / data-annotation zones into TNT_SYNC_START/END while keeping prose intact.",
        accent: "#fbbf24"
      }
    };
    const meta = metaMap[this.activeTab] || metaMap.sync;
    const isRolled = Boolean(this.plugin.settings.bannerCollapsed);
    if (isRolled) {
      const strip = root.createDiv({ cls: "tzs-page-banner is-rolled-up" });
      strip.style.setProperty("--tzs-banner-accent", meta.accent);
      setObsTip(strip, "Expand graphic banner");
      strip.createSpan({ cls: "tzs-page-banner-kicker", text: meta.kicker });
      strip.createSpan({ cls: "tzs-page-banner-rolled-title", text: meta.heading });
      const expBtn = strip.createEl("button", { type: "button", cls: "tzs-cc-drawer-expand-btn tzs-banner-toggle-btn", text: "\u25BE" });
      setObsTip(expBtn, "Expand graphic banner");
      const expandBanner = async () => {
        this.plugin.settings.bannerCollapsed = false;
        await this.plugin.saveSettings();
        this.render();
      };
      expBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        expandBanner();
      });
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
    const colBtn = banner.createEl("button", { type: "button", cls: "tzs-cc-drawer-expand-btn tzs-banner-toggle-btn", text: "\u25B4" });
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
    let activeCollectionKeySet = null;
    if (bs.activeCollectionKey && bs.libraryFilter !== "all") {
      activeCollectionKeySet = core.collectDescendantCollectionKeys(
        libTrees.get(bs.libraryFilter) || [],
        bs.activeCollectionKey
      );
    }
    const filteredRaw = core.filterLibraryRows(allRows, {
      libraryScope: bs.libraryFilter,
      collectionKey: bs.activeCollectionKey,
      collectionKeySet: activeCollectionKeySet,
      virtualScope: bs.activeVirtualScope,
      tag: bs.activeTagFilter,
      query: this.queryText
    });
    const sortBy = s.sortBy || "dateModified";
    const sortDir = s.sortDir === "asc" ? "asc" : "desc";
    const filtered = core.sortLibraryRows(filteredRaw, sortBy, sortDir);
    const shownCount = Math.min(filtered.length, bs.tableDisplayLimit);
    const visibleRows = filtered.slice(0, shownCount);
    const selectedItem = filtered.find((r) => r.id === bs.selectedItemId) || allRows.find((r) => r.id === bs.selectedItemId) || visibleRows[0] || null;
    if (selectedItem && !bs.selectedItemId) bs.selectedItemId = selectedItem.id;
    const itemAnns = selectedItem ? this.plugin.getAnnotationsForItem(selectedItem.libraryScope, selectedItem.key) : [];
    const leftPx = Math.max(150, Math.min(340, Number(s.leftPanePx) || 220));
    const rightPx = Math.max(230, Math.min(520, Number(s.rightPanePx) || 320));
    const threePane = body.createDiv({ cls: "tzs-3pane" });
    threePane.style.setProperty("--tzs-left-px", leftPx + "px");
    threePane.style.setProperty("--tzs-right-px", rightPx + "px");
    if (!collectionsDocked) {
      if (s.leftPaneCollapsed) {
        const lRail = threePane.createDiv({ cls: "tzs-cc-collapsed-drawer is-left" });
        setObsTip(lRail, "Expand Libraries & Collections tree");
        const expBtn = lRail.createEl("button", { cls: "tzs-cc-drawer-expand-btn", text: "\u203A" });
        setObsTip(expBtn, "Expand Libraries & Collections tree");
        const expandLeft = async () => {
          s.leftPaneCollapsed = false;
          await this.plugin.saveSettings();
          this.render();
        };
        expBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          expandLeft();
        });
        lRail.createDiv({ cls: "tzs-cc-drawer-vlabel", text: "COLLECTIONS" });
        lRail.addEventListener("click", expandLeft);
      } else {
        const treePane = threePane.createDiv({ cls: "tzs-tree-pane" });
        const tHead = treePane.createDiv({ cls: "tzs-tree-head" });
        tHead.createSpan({ cls: "tzs-studio-title", text: "Libraries & Collections" });
        const lActs = tHead.createDiv({ cls: "tzs-head-actions" });
        const dockLBtn = lActs.createEl("button", { cls: "tzs-cc-drawer-expand-btn" });
        applyIcon(dockLBtn, "panel-left", "L");
        setObsTip(dockLBtn, "Dock Collections to Obsidian Left Sidebar");
        dockLBtn.addEventListener("click", () => this.plugin.dockCollectionsToLeftSidebar());
        const colLeftBtn = lActs.createEl("button", { cls: "tzs-cc-drawer-expand-btn", text: "\u2039" });
        setObsTip(colLeftBtn, "Collapse Collections tree to slim rail");
        colLeftBtn.addEventListener("click", async () => {
          s.leftPaneCollapsed = true;
          await this.plugin.saveSettings();
          this.render();
        });
        const tBody = treePane.createDiv({ cls: "tzs-tree-body" });
        renderCollectionsTreeBody(this.plugin, tBody, allRows, libs, libTrees, () => this.plugin.refreshWorkspaceViews());
        const lResizer = threePane.createDiv({ cls: "tzs-cc-resizer" });
        setObsTip(lResizer, "Drag to resize Collections tree \xB7 Double-click to reset");
        this.bindPixelResizer(lResizer, threePane, "--tzs-left-px", 150, 340, 220, false, async (px) => {
          s.leftPanePx = px;
          await this.plugin.saveSettings();
        });
      }
    }
    const centerPane = threePane.createDiv({ cls: "tzs-center-pane" });
    const toolbar = centerPane.createDiv({ cls: "tzs-center-toolbar" });
    const searchInput = toolbar.createEl("input", { cls: "tzs-cc-search-input tzs-center-search", type: "text" });
    searchInput.placeholder = "Search title, author, citekey, tag\u2026";
    searchInput.value = this.queryText;
    const crumbs = toolbar.createDiv({ cls: "tzs-cc-pill-group" });
    const lToggle = crumbs.createEl("button", {
      type: "button",
      cls: "tzs-cc-pill tzs-dock-chip" + (collectionsDocked ? " is-active" : "")
    });
    applyIcon(lToggle.createSpan({ cls: "tzs-dock-icon" }), "panel-left", "L");
    lToggle.createSpan({ text: collectionsDocked ? " Left Sidebar" : " Left Sidebar" });
    setObsTip(lToggle, collectionsDocked ? "Move Collections back inline" : "Dock Collections to Left Sidebar");
    lToggle.addEventListener("click", () => {
      if (collectionsDocked) this.plugin.undockCollectionsToInline();
      else this.plugin.dockCollectionsToLeftSidebar();
    });
    const rToggle = crumbs.createEl("button", {
      type: "button",
      cls: "tzs-cc-pill tzs-dock-chip" + (inspectorDocked ? " is-active" : "")
    });
    applyIcon(rToggle.createSpan({ cls: "tzs-dock-icon" }), "panel-right", "R");
    rToggle.createSpan({ text: inspectorDocked ? " Right Sidebar" : " Right Sidebar" });
    setObsTip(rToggle, inspectorDocked ? "Move Inspector back inline" : "Dock Inspector to Right Sidebar");
    rToggle.addEventListener("click", () => {
      if (inspectorDocked) this.plugin.undockInspectorToInline();
      else this.plugin.dockInspectorToRightSidebar();
    });
    if (bs.activeCollectionKey) {
      const cLabel = colLabelByKey.get(bs.libraryFilter + ":" + bs.activeCollectionKey) || bs.activeCollectionKey;
      const chip = crumbs.createEl("button", { cls: "tzs-cc-pill is-active", text: "Collection: " + cLabel + " \xD7" });
      chip.addEventListener("click", () => {
        bs.activeCollectionKey = null;
        this.plugin.refreshWorkspaceViews();
      });
    }
    if (bs.activeVirtualScope) {
      const vLabels = { unfiled: "Unfiled", "with-pdf": "With PDFs", synced: "Synced Notes", pending: "Pending Delta", unimported: "Unimported" };
      const chip = crumbs.createEl("button", { cls: "tzs-cc-pill is-active", text: "View: " + (vLabels[bs.activeVirtualScope] || bs.activeVirtualScope) + " \xD7" });
      chip.addEventListener("click", () => {
        bs.activeVirtualScope = null;
        this.plugin.refreshWorkspaceViews();
      });
    }
    if (bs.activeTagFilter) {
      const chip = crumbs.createEl("button", { cls: "tzs-cc-pill is-active", text: "Tag: " + bs.activeTagFilter + " \xD7" });
      chip.addEventListener("click", () => {
        bs.activeTagFilter = null;
        this.plugin.refreshWorkspaceViews();
      });
    }
    crumbs.createSpan({ cls: "tzs-cc-cell-pill is-disabled", text: filtered.length + " items" });
    const expandableVisible = visibleRows.filter((r) => r.children && r.children.length > 0);
    if (expandableVisible.length > 0) {
      const anyExpanded = expandableVisible.some((r) => bs.expandedItemIds.has(r.id));
      const expAllBtn = crumbs.createEl("button", {
        type: "button",
        cls: "tzs-btn tzs-cc-mini-btn tzs-exp-all-btn",
        text: anyExpanded ? "\u25BE Collapse" : "\u25B8 Expand"
      });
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
    const colsBtn = crumbs.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn tzs-cols-btn" });
    applyIcon(colsBtn.createSpan({ cls: "tzs-dock-icon" }), "columns-3", "\u229E");
    colsBtn.createSpan({ text: " Columns" });
    setObsTip(colsBtn, "Toggle columns on/off or reset widths (or right-click table header)");
    colsBtn.addEventListener("click", (ev) => this.openColumnMenu(ev, colsBtn));
    if (this.selectedRowKeys.size > 0) {
      const batchBar = centerPane.createDiv({ cls: "tzs-batch-bar" });
      batchBar.createSpan({ cls: "tzs-cc-cell-pill is-ok", text: this.selectedRowKeys.size + " selected" });
      const selectedRows = allRows.filter((r) => this.selectedRowKeys.has(r.id));
      const syncSelBtn = batchBar.createEl("button", { cls: "tzs-btn is-primary tzs-cc-mini-btn", text: "Sync Selected" });
      syncSelBtn.addEventListener("click", async () => {
        syncSelBtn.disabled = true;
        let done = 0;
        for (let i = 0; i < selectedRows.length; i++) {
          const f = await this.plugin.syncItem(selectedRows[i].libraryScope, selectedRows[i].key);
          if (f) done++;
        }
        new Notice("Batch synced " + done + " of " + selectedRows.length + " item(s).");
        this.selectedRowKeys.clear();
        this.render();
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
        this.render();
      });
    }
    const visColsMap = s.visibleColumns || DEFAULT_VISIBLE_COLUMNS;
    const colWidths = s.columnWidths || {};
    const visibleCols = LIBRARY_COLUMNS.filter((c) => c.required || Boolean(visColsMap[c.id]));
    const getColW = (c) => {
      const saved = Number(colWidths[c.id]);
      if (Number.isFinite(saved) && saved > 0) return Math.max(c.minPx, Math.min(c.maxPx, Math.round(saved)));
      return c.defaultPx;
    };
    const fixedSum = visibleCols.filter((c) => c.id !== "title").reduce((acc, c) => acc + (getColW(c) || 80), 0);
    const savedTitleW = Number(colWidths.title);
    const hasTitleW = Number.isFinite(savedTitleW) && savedTitleW > 0;
    const titleW = hasTitleW ? Math.max(150, Math.min(600, Math.round(savedTitleW))) : null;
    const tableWrap = centerPane.createDiv({ cls: "tzs-cc-table-wrap tzs-center-table-wrap" });
    tableWrap.setAttribute("tabindex", "0");
    const table = tableWrap.createEl("table", { cls: "tzs-cc-table" });
    table.style.minWidth = 30 + (titleW || 180) + fixedSum + "px";
    if (titleW) table.style.width = 30 + titleW + fixedSum + "px";
    const thead = table.createEl("thead");
    thead.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      this.openColumnMenu(ev, null);
    });
    const hrow = thead.createEl("tr");
    const thChk = hrow.createEl("th", { cls: "tzs-col-chk" });
    const allChk = thChk.createEl("input", { type: "checkbox" });
    allChk.checked = visibleRows.length > 0 && visibleRows.every((r) => this.selectedRowKeys.has(r.id));
    allChk.addEventListener("change", () => {
      if (allChk.checked) {
        for (let i = 0; i < visibleRows.length; i++) this.selectedRowKeys.add(visibleRows[i].id);
      } else {
        for (let i = 0; i < visibleRows.length; i++) this.selectedRowKeys.delete(visibleRows[i].id);
      }
      this.render();
    });
    for (let i = 0; i < visibleCols.length; i++) {
      const col = visibleCols[i];
      const th = hrow.createEl("th", { cls: "tzs-col-" + col.id });
      const wPx = col.id === "title" ? titleW : getColW(col);
      if (wPx) th.style.width = wPx + "px";
      if (col.sortable) {
        th.addClass("tzs-th-sortable");
        const arrow = sortBy === col.id ? sortDir === "asc" ? " \u25B2" : " \u25BC" : "";
        th.textContent = col.label + arrow;
        if (sortBy === col.id) th.addClass("is-sorted");
        th.addEventListener("click", async () => {
          if (Date.now() < this._suppressSortUntil) return;
          if (s.sortBy === col.id) s.sortDir = s.sortDir === "asc" ? "desc" : "asc";
          else {
            s.sortBy = col.id;
            s.sortDir = col.id === "year" || col.id === "annotationCount" || col.id === "attachmentCount" || col.id === "noteCount" || col.id === "status" || col.id === "dateModified" || col.id === "dateAdded" ? "desc" : "asc";
          }
          await this.plugin.saveSettings();
          this.render();
        });
      } else {
        th.textContent = col.label;
      }
      const rHandle = th.createSpan({ cls: "tzs-col-resize-handle" });
      setObsTip(rHandle, "Drag to resize \xB7 Double-click to reset");
      this.bindColumnResizer(rHandle, th, table, col, visibleCols);
    }
    const tbody = table.createEl("tbody");
    if (!visibleRows.length) {
      const td = tbody.createEl("tr").createEl("td", {
        cls: "tzs-empty",
        text: allRows.length ? "No items match the active filters." : "No Zotero items indexed yet. Start Zotero Desktop (Local API enabled) and click Sync Now."
      });
      td.colSpan = 1 + visibleCols.length;
    } else {
      for (let i = 0; i < visibleRows.length; i++) {
        const item = visibleRows[i];
        const children = Array.isArray(item.children) ? item.children : [];
        const hasKids = children.length > 0;
        const isExpanded = hasKids && bs.expandedItemIds.has(item.id);
        const tr = tbody.createEl("tr");
        tr.dataset.rowId = item.id;
        if (selectedItem && selectedItem.id === item.id && !bs.selectedSubItemKey) tr.addClass("is-selected-row");
        tr.addEventListener("click", () => {
          bs.selectedItemId = item.id;
          bs.selectedSubItemKey = null;
          this.plugin.refreshWorkspaceViews();
        });
        tr.addEventListener("dblclick", async () => {
          if (item.notePath) {
            const f = this.app.vault.getAbstractFileByPath(item.notePath);
            if (f instanceof TFile) {
              await this.plugin.openFileInObsidianPane(f, "tab");
              return;
            }
          }
          const created = await this.plugin.syncItem(item.libraryScope, item.key);
          if (created) await this.plugin.openFileInObsidianPane(created, "tab");
          this.render();
        });
        tr.addEventListener("contextmenu", (ev) => {
          ev.preventDefault();
          this.plugin.openItemContextMenu(ev, item, () => this.render());
        });
        const tdC = tr.createEl("td", { cls: "tzs-col-chk" });
        const chk = tdC.createEl("input", { type: "checkbox" });
        chk.checked = this.selectedRowKeys.has(item.id);
        chk.addEventListener("click", (ev) => ev.stopPropagation());
        chk.addEventListener("change", () => {
          if (chk.checked) this.selectedRowKeys.add(item.id);
          else this.selectedRowKeys.delete(item.id);
          this.render();
        });
        for (let ci = 0; ci < visibleCols.length; ci++) {
          const col = visibleCols[ci];
          if (col.id === "title") {
            const tdTitle = tr.createEl("td", { cls: "tzs-cc-meta-cell" });
            const lead = tdTitle.createDiv({ cls: "tzs-row-lead" });
            if (hasKids) {
              const tw = lead.createEl("button", {
                type: "button",
                cls: "tzs-twisty-btn",
                text: isExpanded ? "\u25BE" : "\u25B8"
              });
              setObsTip(tw, (isExpanded ? "Collapse " : "Expand ") + children.length + " sub-item(s) (\u2192 / \u2190)");
              tw.addEventListener("click", (ev) => {
                ev.stopPropagation();
                if (bs.expandedItemIds.has(item.id)) bs.expandedItemIds.delete(item.id);
                else bs.expandedItemIds.add(item.id);
                this.render();
              });
            } else {
              lead.createSpan({ cls: "tzs-twisty-spacer" });
            }
            const tBodyCell = lead.createDiv({ cls: "tzs-row-lead-body" });
            const meta = core.getItemTypeMeta(item.itemType);
            const top = tBodyCell.createDiv({ cls: "tzs-cc-title-line" });
            const ic = top.createSpan({ cls: "tzs-type-icon", text: meta.icon + " " });
            setObsTip(ic, meta.label);
            top.createSpan({ cls: "tzs-cc-item-name", text: item.title || item.displayLabel });
            const sub = tBodyCell.createDiv({ cls: "tzs-cc-pack-sub" });
            sub.createSpan({ cls: "tzs-cc-item-id", text: item.citekey });
            if (item.collectionLabel) sub.createSpan({ cls: "tzs-muted tzs-col-sub", text: item.collectionLabel });
            if (hasKids && !isExpanded) {
              sub.createSpan({ cls: "tzs-muted tzs-subcount", text: "\xB7 " + children.length + " sub" });
            }
          } else if (col.id === "creators") {
            tr.createEl("td", { cls: "tzs-td-creator", text: item.creators || "\u2014" });
          } else if (col.id === "year") {
            tr.createEl("td", { cls: "tzs-td-year", text: item.year || "\u2014" });
          } else if (col.id === "files") {
            const tdFiles = tr.createEl("td", { cls: "tzs-td-files" });
            const stack = tdFiles.createDiv({ cls: "tzs-type-stack" });
            const nPills = renderItemTypePills(this.plugin, stack, item, { showAll: false });
            if (nPills === 0) stack.createSpan({ cls: "tzs-muted", text: "\u2014" });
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
              await this.plugin.syncItem(item.libraryScope, item.key);
              this.render();
            });
          } else if (col.id === "publicationTitle") {
            const tdPub = tr.createEl("td", { cls: "tzs-td-pub", text: item.publicationTitle || "\u2014" });
            if (item.publicationTitle) setObsTip(tdPub, item.publicationTitle);
          } else if (col.id === "itemType") {
            const tdKind = tr.createEl("td", { cls: "tzs-td-kind" });
            const kb = getItemKindBadge(item.itemType);
            const kp = tdKind.createSpan({ cls: "tzs-type-pill " + kb.cls, text: kb.label });
            setObsTip(kp, kb.fullLabel);
          } else if (col.id === "citekey") {
            const tdCk = tr.createEl("td", { cls: "tzs-td-citekey", text: item.citekey || "\u2014" });
            if (item.citekey) setObsTip(tdCk, "@" + item.citekey);
          } else if (col.id === "dateAdded") {
            const rawAdd = String(item.dateAdded || "");
            const isoA = rawAdd.length >= 10 ? rawAdd.slice(0, 10) : "\u2014";
            const tdAdd = tr.createEl("td", { cls: "tzs-td-modified", text: isoA });
            if (rawAdd) setObsTip(tdAdd, rawAdd);
          } else if (col.id === "dateModified") {
            const rawMod = String(item.dateModified || "");
            const iso = rawMod.length >= 10 ? rawMod.slice(0, 10) : "\u2014";
            const tdMod = tr.createEl("td", { cls: "tzs-td-modified", text: iso });
            if (rawMod) setObsTip(tdMod, rawMod);
          } else if (col.id === "publisher") {
            const tdPubr = tr.createEl("td", { cls: "tzs-td-pub", text: item.publisher || "\u2014" });
            if (item.publisher) setObsTip(tdPubr, item.publisher);
          } else if (col.id === "attachmentCount") {
            tr.createEl("td", { cls: "tzs-td-anns", text: String(item.attachmentCount || 0) });
          } else if (col.id === "noteCount") {
            tr.createEl("td", { cls: "tzs-td-anns", text: String(item.noteCount || 0) });
          } else if (col.id === "extra") {
            const tdEx = tr.createEl("td", { cls: "tzs-td-pub", text: item.extra || "\u2014" });
            if (item.extra) setObsTip(tdEx, item.extra);
          } else if (col.id === "doi") {
            const tdDoi = tr.createEl("td", { cls: "tzs-td-citekey", text: item.doi || "\u2014" });
            if (item.doi) setObsTip(tdDoi, item.doi);
          }
        }
        if (isExpanded) {
          for (let si = 0; si < children.length; si++) {
            const ch = children[si];
            const str = tbody.createEl("tr", { cls: "tzs-subrow" });
            str.dataset.subId = ch.id;
            if (bs.selectedSubItemKey === ch.id) str.addClass("is-selected-row");
            str.addEventListener("click", () => {
              bs.selectedItemId = item.id;
              bs.selectedSubItemKey = ch.id;
              this.plugin.refreshWorkspaceViews();
            });
            str.addEventListener("dblclick", () => {
              if (ch.subType === "note") {
                bs.selectedItemId = item.id;
                bs.selectedSubItemKey = ch.id;
                this.plugin.refreshWorkspaceViews();
              } else {
                this.plugin.openAttachmentOrNoteTarget(ch);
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
                const lbl = sTitle.createDiv({ cls: "tzs-sub-label", text: ch.label });
                setObsTip(lbl, ch.filename || ch.label);
              } else if (col.id === "creators") {
                const role = ch.subType === "vault" ? "Obsidian Vault" : ch.subType === "note" ? "Zotero Note" : ch.badge && ch.badge.isVisualBook ? "Visual Book" : "Attachment";
                str.createEl("td", { cls: "tzs-td-creator tzs-sub-muted", text: role });
              } else if (col.id === "year") {
                str.createEl("td", { cls: "tzs-td-year tzs-sub-muted", text: "" });
              } else if (col.id === "files") {
                const tdF = str.createEl("td", { cls: "tzs-td-files" });
                const badge = ch.badge || { label: "FILE", cls: "is-type-other" };
                const pBtn = tdF.createEl("button", { type: "button", cls: "tzs-type-pill " + badge.cls, text: badge.label });
                setObsTip(pBtn, ch.subType === "note" ? "Preview Zotero note in Inspector" : "Open " + (ch.filename || ch.label));
                pBtn.addEventListener("click", (ev) => {
                  ev.stopPropagation();
                  if (ch.subType === "note") {
                    bs.selectedItemId = item.id;
                    bs.selectedSubItemKey = ch.id;
                    this.plugin.refreshWorkspaceViews();
                  } else {
                    this.plugin.openAttachmentOrNoteTarget(ch);
                  }
                });
              } else if (col.id === "annotationCount") {
                str.createEl("td", { cls: "tzs-td-anns tzs-sub-muted", text: ch.annotationCount > 0 ? String(ch.annotationCount) : "\u2014" });
              } else if (col.id === "status") {
                const tdAct = str.createEl("td", { cls: "tzs-cc-status-cell" });
                const openB = tdAct.createEl("button", {
                  type: "button",
                  cls: "tzs-btn tzs-cc-mini-btn tzs-sub-open-btn",
                  text: ch.subType === "note" ? "Read" : "Open"
                });
                openB.addEventListener("click", (ev) => {
                  ev.stopPropagation();
                  if (ch.subType === "note") {
                    bs.selectedItemId = item.id;
                    bs.selectedSubItemKey = ch.id;
                    this.plugin.refreshWorkspaceViews();
                  } else {
                    this.plugin.openAttachmentOrNoteTarget(ch);
                  }
                });
              } else if (col.id === "dateModified") {
                const rawM = String(ch.dateModified || "");
                str.createEl("td", { cls: "tzs-td-modified tzs-sub-muted", text: rawM.length >= 10 ? rawM.slice(0, 10) : "\u2014" });
              } else {
                str.createEl("td", { cls: "tzs-sub-muted", text: "\u2014" });
              }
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
        this._pendingFocus = { role: "table-nav" };
        this.plugin.refreshWorkspaceViews();
      } else if (ev.key === "ArrowUp") {
        ev.preventDefault();
        const prev = visibleRows[Math.max(0, idx - 1)];
        bs.selectedItemId = prev.id;
        bs.selectedSubItemKey = null;
        this._pendingFocus = { role: "table-nav" };
        this.plugin.refreshWorkspaceViews();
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
            await this.app.workspace.getLeaf(false).openFile(f);
            return;
          }
        }
        const created = await this.plugin.syncItem(selectedItem.libraryScope, selectedItem.key);
        if (created) await this.app.workspace.getLeaf(false).openFile(created);
        this.render();
      }
    });
    if (filtered.length > shownCount) {
      const pager = centerPane.createDiv({ cls: "tzs-pager-bar" });
      pager.createSpan({ cls: "tzs-muted", text: "Showing " + shownCount + " of " + filtered.length + " items" });
      const moreBtn = pager.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn", text: "Load +200" });
      moreBtn.addEventListener("click", () => {
        bs.tableDisplayLimit += 200;
        this.render();
      });
      const allRowBtn = pager.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn", text: "Show all" });
      allRowBtn.addEventListener("click", () => {
        bs.tableDisplayLimit = filtered.length;
        this.render();
      });
    }
    searchInput.addEventListener("input", () => {
      this.queryText = searchInput.value;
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
        try {
          searchInput.setSelectionRange(pf.selStart, pf.selEnd);
        } catch (_err) {
        }
      } else if (pf.role === "table-nav") {
        this._pendingFocus = null;
        tableWrap.focus();
        const selTr = tbody.querySelector("tr.is-selected-row");
        if (selTr && typeof selTr.scrollIntoView === "function") selTr.scrollIntoView({ block: "nearest" });
      }
    }
    if (!inspectorDocked) {
      if (!s.rightPaneCollapsed) {
        const rResizer = threePane.createDiv({ cls: "tzs-cc-resizer" });
        setObsTip(rResizer, "Drag to resize Item Inspector \xB7 Double-click to reset");
        this.bindPixelResizer(rResizer, threePane, "--tzs-right-px", 230, 520, 320, true, async (px) => {
          s.rightPanePx = px;
          await this.plugin.saveSettings();
        });
      }
      if (s.rightPaneCollapsed) {
        const rail = threePane.createDiv({ cls: "tzs-cc-collapsed-drawer" });
        setObsTip(rail, "Expand Item Inspector Drawer");
        const expBtn = rail.createEl("button", { cls: "tzs-cc-drawer-expand-btn", text: "\u2039" });
        setObsTip(expBtn, "Expand Item Inspector Drawer");
        const expandRight = async () => {
          s.rightPaneCollapsed = false;
          await this.plugin.saveSettings();
          this.render();
        };
        expBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          expandRight();
        });
        rail.createDiv({ cls: "tzs-cc-drawer-vlabel", text: "INSPECTOR (" + itemAnns.length + ")" });
        rail.addEventListener("click", expandRight);
      } else {
        const drawer = threePane.createDiv({ cls: "tzs-cc-studio-pane tzs-right-pane" });
        const dHead = drawer.createDiv({ cls: "tzs-cc-studio-head" });
        dHead.createSpan({ cls: "tzs-studio-title", text: selectedItem ? selectedItem.title || selectedItem.displayLabel : "Item Inspector" });
        const rActs = dHead.createDiv({ cls: "tzs-head-actions" });
        const dockRBtn = rActs.createEl("button", { cls: "tzs-cc-drawer-expand-btn" });
        applyIcon(dockRBtn, "panel-right", "R");
        setObsTip(dockRBtn, "Dock Inspector to Obsidian Right Sidebar");
        dockRBtn.addEventListener("click", () => this.plugin.dockInspectorToRightSidebar());
        const colBtn = rActs.createEl("button", { cls: "tzs-cc-drawer-expand-btn", text: "\u203A" });
        setObsTip(colBtn, "Collapse Inspector Drawer to slim rail");
        colBtn.addEventListener("click", async () => {
          s.rightPaneCollapsed = true;
          await this.plugin.saveSettings();
          this.render();
        });
        const dBody = drawer.createDiv({ cls: "tzs-cc-studio-body tzs-cc-body-scroll" });
        renderItemInspectorBody(this.plugin, dBody, selectedItem, this.inspectorState, () => this.render());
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
    for (let i = 0; i < palette.length; i++) mk(palette[i].id, palette[i].num, palette[i].hex);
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
    this.bindVerticalResizer(vRes, split, (pct) => {
      this.splitLeftPct = pct;
    }, 56);
    const right = split.createDiv({ cls: "tzs-cc-studio-pane" });
    const rHead = right.createDiv({ cls: "tzs-cc-studio-head" });
    rHead.createSpan({ cls: "tzs-studio-title", text: "Live PDF Hover-Crop Loupe" });
    const isDkPdf = Boolean(this.plugin.settings.darkPdfMode);
    const dkToggle = rHead.createEl("button", { type: "button", cls: "tzs-btn tzs-cc-mini-btn" + (isDkPdf ? " is-active-toggle" : ""), text: isDkPdf ? "\u263E Dark PDF" : "\u2600 Original" });
    dkToggle.addEventListener("click", async () => {
      this.plugin.settings.darkPdfMode = !this.plugin.settings.darkPdfMode;
      await this.plugin.saveSettings();
      this.render();
    });
    const rBody = right.createDiv({ cls: "tzs-cc-studio-body tzs-cc-body-scroll" });
    const sel = hits.find((h) => h.id === this.selectedHitId) || hits[0] || null;
    if (!sel) {
      rBody.createDiv({ cls: "tzs-empty", text: "Select an annotation to render a live PDF.js region crop preview." });
    } else {
      rBody.createDiv({ cls: "tzs-hit-source", text: sel.displayLabel + " \xB7 p. " + (sel.pageLabel || "?") });
      const canvasHost = rBody.createDiv({ cls: "tzs-loupe-preview-host" });
      canvasHost.createDiv({ cls: "tzs-muted", text: "Rendering PDF region via loadPdfJs()\u2026" });
      this.plugin.renderPdfCropInto(canvasHost, {
        libraryScope: sel.libraryScope,
        attachmentKey: sel.attachmentKey,
        pageLabel: sel.pageLabel || "1",
        position: sel.position,
        color: sel.color
      });
      if (sel.text) rBody.createDiv({ cls: "tzs-hit-quote tzs-mt-sm", text: "\u201C" + sel.text + "\u201D" });
      const act = rBody.createDiv({ cls: "tzs-btn-row tzs-mt-sm" });
      const openBtn = act.createEl("button", { cls: "tzs-btn is-primary tzs-cc-mini-btn", text: "Open in Zotero Reader" });
      openBtn.addEventListener("click", () => this.plugin.openZoteroTarget(sel.zoteroUri));
      const copyBtn = act.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn", text: "Copy Z-Link" });
      copyBtn.addEventListener("click", async () => {
        await copyTextSafe(sel.zoteroUri, getSafeDoc(copyBtn));
        new Notice("Copied Z-Link.");
      });
    }
    sInput.addEventListener("input", () => {
      this.searchQuery = sInput.value;
      clearTimeout(this._sTimer);
      this._sTimer = setTimeout(() => this.render(), 120);
    });
  }
  // ── Tab 3: Side-by-Side Dual-PDF Dialectical Pair Split ────────────────
  renderDualPdfTab(body) {
    const sources = this.plugin.getDualPdfSourceOptions();
    const outer = body.createDiv({ cls: "tzs-dual-outer" });
    const topSplit = outer.createDiv({ cls: "tzs-cc-split has-studio tzs-dual-top" });
    topSplit.style.setProperty("--tzs-cc-split-left", this.dualLeftPct + "%");
    const buildPane = (sideKey, label) => {
      const pane = topSplit.createDiv({ cls: "tzs-dual-pane" });
      const bar = pane.createDiv({ cls: "tzs-dual-bar" });
      bar.createSpan({ cls: "tzs-section-label", text: label });
      const curSrc = this.dualState["source" + sideKey];
      const pickBtn = bar.createEl("button", {
        cls: "tzs-pdf-picker-btn",
        text: curSrc ? curSrc.label : "Choose Vault or Zotero PDF\u2026"
      });
      pickBtn.setAttribute("title", curSrc ? curSrc.vaultPath || curSrc.label : "Choose Vault or Zotero PDF");
      pickBtn.addEventListener("click", () => {
        new PdfPickerModal(
          this.app,
          "Select " + label,
          sources,
          curSrc ? curSrc.id : "",
          (picked) => {
            this.dualState["source" + sideKey] = picked || null;
            this.dualState["page" + sideKey] = 1;
            this.render();
          }
        ).open();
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
      });
      pgInput.addEventListener("change", () => {
        this.dualState["page" + sideKey] = Math.max(1, Number(pgInput.value) || 1);
      });
      loadBtn.addEventListener("click", () => {
        this.dualState["page" + sideKey] = Math.max(1, Number(pgInput.value) || 1);
        this.render();
      });
    };
    buildPane("A", "PDF A");
    const vRes = topSplit.createDiv({ cls: "tzs-cc-resizer" });
    this.bindVerticalResizer(vRes, topSplit, (pct) => {
      this.dualLeftPct = pct;
    }, 50);
    buildPane("B", "PDF B");
    const hRes = outer.createDiv({ cls: "tzs-cc-resizer is-horizontal" });
    setObsTip(hRes, "Drag to resize Dialectical Pair bar \xB7 Double-click to reset");
    const bottom = outer.createDiv({ cls: "tzs-dual-bottom" });
    bottom.style.height = this.dualBottomPx + "px";
    this.bindHorizontalResizer(hRes, bottom, (px) => {
      this.dualBottomPx = px;
    }, 155);
    const row = bottom.createDiv({ cls: "tzs-cc-filter-bar" });
    const relGroup = row.createDiv({ cls: "tzs-cc-pill-group" });
    for (let i = 0; i < core.DIALECTICAL_RELATIONS.length; i++) {
      const rel = core.DIALECTICAL_RELATIONS[i];
      const b = relGroup.createEl("button", { cls: "tzs-cc-pill", text: rel.label });
      if (this.dualState.relation === rel.id) b.addClass("is-active");
      b.addEventListener("click", () => {
        this.dualState.relation = rel.id;
        this.render();
      });
    }
    const synthInput = row.createEl("input", { cls: "tzs-cc-search-input tzs-grow", type: "text" });
    synthInput.placeholder = "Optional one-line synthesis note connecting A and B...";
    synthInput.value = this.dualState.synthesisNote;
    synthInput.addEventListener("input", () => {
      this.dualState.synthesisNote = synthInput.value;
    });
    const dcWrap = bottom.createDiv({ cls: "tzs-btn-row tzs-mt-sm" });
    const dcLbl = dcWrap.createEl("label", { cls: "tzs-checkbox-label" });
    const dcChk = dcLbl.createEl("input", { type: "checkbox" });
    dcChk.checked = this.dualState.linkDcRelation;
    dcLbl.createSpan({ text: " Also persist bidirectional Zotero dc:relation (requires opt-in write-back)" });
    dcChk.addEventListener("change", () => {
      this.dualState.linkDcRelation = dcChk.checked;
    });
    const palette = this.plugin.getActivePalette();
    const emitBtn = dcWrap.createEl("button", { cls: "tzs-btn is-primary", text: "Emit Dialectical Pair [!quote]" });
    emitBtn.addEventListener("click", async () => {
      if (!this.dualState.quoteA.trim() || !this.dualState.quoteB.trim()) {
        new Notice("Enter both Passage A and Passage B before emitting a Dialectical Pair.");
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
          zoteroUri: sA.attachmentKey ? core.buildZoteroUri("open-pdf", sA.libraryScope || "users/0", sA.attachmentKey, { page: this.dualState.pageA || 1 }) : ""
        },
        passageB: {
          authorYear: sB.authorYear || sB.label,
          author: sB.author || sB.label,
          year: sB.year || "",
          pageLabel: String(this.dualState.pageB || 1),
          quote: this.dualState.quoteB,
          slot: slotB,
          hex: slotB.hex,
          zoteroUri: sB.attachmentKey ? core.buildZoteroUri("open-pdf", sB.libraryScope || "users/0", sB.attachmentKey, { page: this.dualState.pageB || 1 }) : ""
        }
      });
      await this.plugin.insertMarkdownInActiveOrCopy(md);
      if (this.dualState.linkDcRelation && sA.itemKey && sB.itemKey) {
        await this.plugin.linkBidirectionalDcRelation(sA, sB);
      }
      new Notice("Emitted Layer 4 Provenance-compatible Dialectical Pair callout.");
    });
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
    devSel.addEventListener("change", () => {
      this.einkState.device = devSel.value;
    });
    const pdfFiles = this.app.vault.getFiles().filter((f) => f.extension.toLowerCase() === "pdf");
    const pdfSel = bar.createEl("select", { cls: "tzs-select tzs-grow" });
    const blank = pdfSel.createEl("option", { text: "Choose an annotated PDF in this vault..." });
    blank.value = "";
    for (let i = 0; i < pdfFiles.length; i++) {
      const o = pdfSel.createEl("option", { text: pdfFiles[i].path });
      o.value = pdfFiles[i].path;
      if (this.einkState.pdfFilePath === pdfFiles[i].path) o.selected = true;
    }
    pdfSel.addEventListener("change", () => {
      this.einkState.pdfFilePath = pdfSel.value;
    });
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
      ["Device Color", "Count", "Auto-Snap Slot", "Lab \u0394E", "Override Mapping"].forEach((h) => hr.createEl("th", { text: h }));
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
      pushChk.addEventListener("change", () => {
        this.einkState.pushToZotero = pushChk.checked;
      });
      const impBtn = optsRow.createEl("button", { cls: "tzs-btn is-primary", text: "Write Synced Literature Note" });
      impBtn.addEventListener("click", async () => {
        const file = await this.plugin.writeEinkLiteratureNote(this.einkState);
        if (file) {
          new Notice("Created/updated E-Ink Literature Note: " + file.path);
          await this.app.workspace.getLeaf(false).openFile(file);
        }
      });
    }
  }
  // ── Tab 5: Passive ZotLit + ZotFlow Migration Wizard ───────────────────
  renderMigrationTab(body) {
    const scroll = body.createDiv({ cls: "tzs-cc-body-scroll" });
    const card = scroll.createDiv({ cls: "tzs-card" });
    card.createEl("h4", { text: "Passive 1-Click Migration from ZotLit + ZotFlow Bridge" });
    card.createDiv({
      cls: "tzs-muted",
      text: "Detects installed legacy plugin settings (storage path, libraries, note folder) and scans vault notes for <!-- ZF_NOTE_BEG_... -->, [!zotflow-*], and data-annotation markers. Zero live coupling to ZotFlow internals."
    });
    const row = card.createDiv({ cls: "tzs-btn-row tzs-mt-sm" });
    const scanBtn = row.createEl("button", { cls: "tzs-btn is-primary", text: "1. Scan Legacy Settings & Notes" });
    scanBtn.addEventListener("click", async () => {
      const imported = this.plugin.detectLegacySettingsReadOnly();
      const legacyNotes = await this.plugin.scanLegacyLiteratureNotes();
      this.migrationState.scanned = true;
      this.migrationState.importedSettings = imported;
      this.migrationState.legacyNotes = legacyNotes;
      this.migrationState.lastResult = "Detected " + legacyNotes.length + " legacy note(s) eligible for non-destructive TNT_SYNC wrapping.";
      this.render();
    });
    const applySettingsBtn = row.createEl("button", { cls: "tzs-btn", text: "2. Import Settings Only" });
    applySettingsBtn.disabled = !this.migrationState.importedSettings;
    applySettingsBtn.addEventListener("click", async () => {
      await this.plugin.applyImportedLegacySettings(this.migrationState.importedSettings);
      this.migrationState.lastResult = "Imported storage path, literature folder, and attachment folder settings.";
      this.render();
    });
    const wrapBtn = row.createEl("button", { cls: "tzs-btn is-primary", text: "3. Wrap Legacy Notes Non-Destructively" });
    wrapBtn.disabled = !this.migrationState.legacyNotes.some((n) => !n.alreadyMigrated);
    wrapBtn.addEventListener("click", async () => {
      const count = await this.plugin.wrapLegacyNotes(this.migrationState.legacyNotes);
      this.migrationState.legacyNotes = await this.plugin.scanLegacyLiteratureNotes();
      this.migrationState.lastResult = "Wrapped " + count + " legacy note(s) in <!-- TNT_SYNC_START/END --> while preserving all prose and ^block-id anchors.";
      this.render();
    });
    if (this.migrationState.lastResult) {
      card.createDiv({ cls: "tzs-callout-ok tzs-mt-sm", text: this.migrationState.lastResult });
    }
    if (this.migrationState.importedSettings) {
      const imp = this.migrationState.importedSettings;
      const box = scroll.createDiv({ cls: "tzs-card tzs-mt-sm" });
      box.createEl("h4", { text: "Detected Legacy Settings" });
      box.createDiv({ cls: "tzs-muted", text: "Literature folder: " + imp.literatureFolder + " \xB7 Attachments: " + imp.annotationImageFolder });
      box.createDiv({ cls: "tzs-muted", text: "Zotero storage: " + (imp.zoteroStoragePath || "(auto-discover)") + " \xB7 Libraries: " + imp.libraries.length });
    }
    if (this.migrationState.scanned) {
      const wrap = scroll.createDiv({ cls: "tzs-cc-table-wrap tzs-mt-sm" });
      const table = wrap.createEl("table", { cls: "tzs-cc-table tzs-mig-table" });
      const hr = table.createEl("thead").createEl("tr");
      const migCols = [
        { label: "Note Path", cls: "tzs-mig-col-path", tip: "Click any note path to open natively in Obsidian" },
        { label: "ZF\xB9", cls: "tzs-mig-col-num", tip: "Legacy <!-- ZF_NOTE_BEG_... --> markers" },
        { label: "Callouts\xB2", cls: "tzs-mig-col-num", tip: "Legacy [!zotflow-*] callout blocks" },
        { label: "Data\xB3", cls: "tzs-mig-col-num", tip: "Legacy data-annotation span attributes" },
        { label: "Status", cls: "tzs-mig-col-status", tip: "Migration wrap status" }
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
            text: n.alreadyMigrated ? "Wrapped" : "Ready"
          });
        }
      }
      scroll.createDiv({
        cls: "tzs-mig-footnotes tzs-muted",
        text: "\xB9 ZF_NOTE_BEG markers   \xB2 [!zotflow-*] callouts   \xB3 data-annotation spans"
      });
    }
  }
  // ── Draggable Split Resizers (Pop-Out Safe via ownerDocument) ──────────
  bindVerticalResizer(handleEl, splitEl, onChange, defaultPct) {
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
        const raw = (mv.clientX - rect.left) / rect.width * 100;
        const pct = Math.max(28, Math.min(74, Math.round(raw)));
        splitEl.style.setProperty("--tzs-cc-split-left", pct + "%");
        onChange(pct);
      };
      const onUp = () => {
        handleEl.removeClass("is-dragging");
        doc.removeEventListener("pointermove", onMove);
        doc.removeEventListener("pointerup", onUp);
      };
      doc.addEventListener("pointermove", onMove);
      doc.addEventListener("pointerup", onUp);
    });
  }
  bindPixelResizer(handleEl, hostEl, cssVar, minPx, maxPx, defaultPx, fromRight, onCommit) {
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
      const onUp = () => {
        handleEl.removeClass("is-dragging");
        doc.removeEventListener("pointermove", onMove);
        doc.removeEventListener("pointerup", onUp);
        onCommit(latest);
      };
      doc.addEventListener("pointermove", onMove);
      doc.addEventListener("pointerup", onUp);
    });
  }
  bindHorizontalResizer(handleEl, targetEl, onChange, defaultPx) {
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
      const onUp = () => {
        handleEl.removeClass("is-dragging");
        doc.removeEventListener("pointermove", onMove);
        doc.removeEventListener("pointerup", onUp);
      };
      doc.addEventListener("pointermove", onMove);
      doc.addEventListener("pointerup", onUp);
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
        item.setTitle(col.menuLabel || col.label).setChecked(isOn).onClick(async () => {
          s.visibleColumns[col.id] = !isOn;
          await this.plugin.saveSettings();
          this.render();
        });
      });
    }
    menu.addSeparator();
    menu.addItem((item) => {
      item.setTitle("Reset Column Widths & Visibility").setIcon("rotate-ccw").onClick(async () => {
        s.columnWidths = {};
        s.visibleColumns = Object.assign({}, DEFAULT_VISIBLE_COLUMNS);
        await this.plugin.saveSettings();
        this.render();
      });
    });
    if (anchorEl && typeof anchorEl.getBoundingClientRect === "function") {
      const r = anchorEl.getBoundingClientRect();
      menu.showAtPosition({ x: r.left, y: r.bottom + 4 });
    } else if (ev) {
      menu.showAtMouseEvent(ev);
    }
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
          const w = Number.isFinite(saved) && saved > 0 ? Math.max(c.minPx, Math.min(c.maxPx, Math.round(saved))) : c.defaultPx || 80;
          sum += w;
        }
        return sum;
      };
      const onMove = (mv) => {
        const nextPx = Math.max(col.minPx, Math.min(col.maxPx, Math.round(startW + (mv.clientX - startX))));
        lastPx = nextPx;
        thEl.style.width = nextPx + "px";
        const otherFixed = calcOtherFixed();
        if (col.id === "title") {
          const total = 30 + nextPx + otherFixed;
          tableEl.style.minWidth = total + "px";
          tableEl.style.width = total + "px";
        } else {
          const savedT = Number(s.columnWidths.title);
          const tMin = Number.isFinite(savedT) && savedT > 0 ? Math.max(150, Math.min(600, Math.round(savedT))) : 180;
          tableEl.style.minWidth = 30 + tMin + otherFixed + nextPx + "px";
          if (Number.isFinite(savedT) && savedT > 0) {
            tableEl.style.width = 30 + tMin + otherFixed + nextPx + "px";
          }
        }
      };
      const onUp = async () => {
        handleEl.removeClass("is-dragging");
        doc.removeEventListener("pointermove", onMove);
        doc.removeEventListener("pointerup", onUp);
        this._suppressSortUntil = Date.now() + 250;
        s.columnWidths[col.id] = lastPx;
        await this.plugin.saveSettings();
      };
      doc.addEventListener("pointermove", onMove);
      doc.addEventListener("pointerup", onUp);
    });
  }
};
var ZoteroCollectionsView = class extends ItemView {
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
    setTimeout(() => this.plugin.refreshSyncViews(), 0);
  }
  render() {
    const container = this.containerEl.children[1];
    if (!container) return;
    container.empty();
    const pane = container.createDiv({ cls: "tzs-sidebar-pane" });
    const head = pane.createDiv({ cls: "tzs-sidebar-head" });
    head.createSpan({ cls: "tzs-studio-title", text: "Zotero Collections" });
    const acts = head.createDiv({ cls: "tzs-head-actions" });
    const inlineBtn = acts.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn" });
    applyIcon(inlineBtn.createSpan({ cls: "tzs-dock-icon" }), "panel-left", "L");
    inlineBtn.createSpan({ text: " Inline" });
    setObsTip(inlineBtn, "Move Collections tree back inside Zotero Desk tab");
    inlineBtn.addEventListener("click", () => this.plugin.undockCollectionsToInline());
    const body = pane.createDiv({ cls: "tzs-sidebar-body" });
    const allRows = this.plugin.getSyncMatrixRows();
    const libs = this.plugin.getIndexedLibraries();
    const { libTrees } = buildLibraryTrees(libs, allRows);
    renderCollectionsTreeBody(this.plugin, body, allRows, libs, libTrees, () => this.plugin.refreshWorkspaceViews());
  }
};
var ZoteroInspectorView = class extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.inspectorState = {
      slotFilter: "all",
      originFilter: "all",
      previewOpenAnnKeys: /* @__PURE__ */ new Set()
    };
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
    setTimeout(() => this.plugin.refreshSyncViews(), 0);
  }
  render() {
    const container = this.containerEl.children[1];
    if (!container) return;
    container.empty();
    const selectedItem = this.plugin.getActiveInspectorItem();
    const pane = container.createDiv({ cls: "tzs-sidebar-pane" });
    const head = pane.createDiv({ cls: "tzs-sidebar-head" });
    head.createSpan({
      cls: "tzs-studio-title",
      text: selectedItem ? selectedItem.title || selectedItem.displayLabel : "Zotero Inspector"
    });
    const acts = head.createDiv({ cls: "tzs-head-actions" });
    const inlineBtn = acts.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn" });
    applyIcon(inlineBtn.createSpan({ cls: "tzs-dock-icon" }), "panel-right", "R");
    inlineBtn.createSpan({ text: " Inline" });
    setObsTip(inlineBtn, "Move Item Inspector back inside Zotero Desk tab");
    inlineBtn.addEventListener("click", () => this.plugin.undockInspectorToInline());
    const body = pane.createDiv({ cls: "tzs-sidebar-body" });
    renderItemInspectorBody(this.plugin, body, selectedItem, this.inspectorState, () => this.render());
  }
};
var TaxonomyZoteroSyncSettingTab = class extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  getSettingDefinitions() {
    return [
      { id: "useLocalApi", name: "Zotero Local HTTP API", desc: "Sync directly with Zotero 7/8/10 at http://localhost:23119/api (recommended).", type: "toggle" },
      { id: "localPort", name: "Local API port", desc: "Default Zotero Local HTTP API port (23119).", type: "text" },
      { id: "syncGroups", name: "Include Group Libraries", desc: "Discover and index Zotero group libraries via /api/groups.", type: "toggle" },
      { id: "useWebApiFallback", name: "Web API v3 fallback (mobile/remote)", desc: "Optional api.zotero.org fallback using SecretStorage API key (disabled by default).", type: "toggle" },
      { id: "webUserId", name: "Zotero Web API user ID", desc: "Numeric user ID for optional api.zotero.org fallback.", type: "text" },
      { id: "literatureFolder", name: "Literature notes folder", desc: "Folder where synced Markdown Literature Notes are stored.", type: "text" },
      { id: "attachmentFolder", name: "Annotation image folder", desc: "Folder for optional cropped image embeds.", type: "text" },
      { id: "mirrorCollectionTree", name: "Mirror Zotero collection tree", desc: "Organize new Literature Notes into subfolders matching Zotero collections.", type: "toggle" },
      { id: "showSemanticLabels", name: "Show semantic slot labels", desc: "Include 9-slot color names next to true-color dots in synced annotations.", type: "toggle" },
      { id: "zoteroStoragePath", name: "Zotero storage directory (desktop)", desc: "Optional local path to Zotero/storage for direct PDF hover-crop loupe reads.", type: "text" },
      { id: "enableHoverLoupe", name: "Live PDF hover-crop loupe", desc: "Show a floating PDF preview when hovering zotero://open-pdf links.", type: "toggle" },
      { id: "enableWriteBackBar", name: "Literature note write-back bar", desc: "Display compact action bar on synced literature notes.", type: "toggle" },
      { id: "enableWriteBackRequests", name: "Enable Zotero write-back requests", desc: "Opt-in: permit adding tags, collections, dc:relation, or E-Ink annotations via API.", type: "toggle" },
      { id: "autoSyncOnLoad", name: "Auto-sync on startup", desc: "Run an incremental delta sync shortly after workspace layout is ready.", type: "toggle" },
      { id: "themeMode", name: "Command Center theme", desc: "Auto, OLED Dark (#05070a), or Light.", type: "dropdown" }
    ];
  }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    const s = this.plugin.settings;
    const save = () => this.plugin.saveSettings();
    const brand = containerEl.createDiv({ cls: "tzs-brand-row tzs-settings-brand" });
    const logoHost = brand.createDiv({ cls: "tzs-logo-graphic" });
    bento.mountSvg(logoHost, bento.renderSyncLogoBentoSVG(this.plugin.getEffectiveTheme(containerEl.ownerDocument)));
    const copy = brand.createDiv({ cls: "tzs-brand-copy" });
    copy.createEl("h2", { cls: "tzs-brand-title", text: "Zotero Desk" });
    copy.createDiv({ cls: "tzs-muted", text: "Layer 0 \xB7 Direct Zotero 7/8/10 Local HTTP API \xB7 Zero ZotLit/ZotFlow dependencies" });
    new Setting(containerEl).setName("Primary transport (Local HTTP API)").setHeading();
    new Setting(containerEl).setName("Use Zotero Local HTTP API").setDesc("Connect to http://localhost:23119/api with Zotero-Allowed-Request: 1 and Zotero-API-Version: 3.").addToggle((t) => t.setValue(s.useLocalApi).onChange(async (v) => {
      s.useLocalApi = v;
      await save();
    }));
    new Setting(containerEl).setName("Local API port").setDesc("Default is 23119. Strictly uses localhost (never raw IP literals).").addText((t) => t.setPlaceholder("23119").setValue(String(s.localPort)).onChange(async (v) => {
      s.localPort = core.sanitizeLocalPort(v);
      await save();
    }));
    new Setting(containerEl).setName("Include Group Libraries").setDesc("Automatically index Zotero group libraries alongside My Library (users/0).").addToggle((t) => t.setValue(s.syncGroups).onChange(async (v) => {
      s.syncGroups = v;
      await save();
    }));
    new Setting(containerEl).setName("Auto-sync on startup").setDesc("Run incremental since=<lastVersion> delta sync when Obsidian finishes loading.").addToggle((t) => t.setValue(s.autoSyncOnLoad).onChange(async (v) => {
      s.autoSyncOnLoad = v;
      await save();
    }));
    new Setting(containerEl).setName("Optional mobile / remote fallback (Web API v3)").setHeading();
    new Setting(containerEl).setName("Enable Web API v3 fallback").setDesc("Disabled by default. Uses https://api.zotero.org when Zotero Desktop is unreachable.").addToggle((t) => t.setValue(s.useWebApiFallback).onChange(async (v) => {
      s.useWebApiFallback = v;
      await save();
    }));
    new Setting(containerEl).setName("Zotero numeric User ID").setDesc("Required only when Web API v3 fallback is enabled.").addText((t) => t.setPlaceholder("1234567").setValue(s.webUserId).onChange(async (v) => {
      s.webUserId = v.trim();
      await save();
    }));
    new Setting(containerEl).setName("Zotero API key (SecretStorage)").setDesc(this.plugin.hasSecretStorage() ? "Stored securely inside Obsidian SecretStorage (" + SECRET_API_KEY_ID + "), never written into vault files." : "Obsidian SecretStorage is unavailable in this app version; update Obsidian to store keys securely.").addText((t) => {
      t.inputEl.type = "password";
      t.setPlaceholder(this.plugin.getApiKey() ? "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022 (stored in SecretStorage)" : "Enter Zotero Web API key");
      t.onChange(async (v) => {
        if (v.trim()) await this.plugin.setApiKey(v.trim());
      });
    });
    new Setting(containerEl).setName("Literature notes & taxonomy").setHeading();
    new Setting(containerEl).setName("Literature notes folder").setDesc("Target vault folder for anti-overwrite Literature Notes (TNT_META / TNT_SYNC zones).").addText((t) => t.setPlaceholder("_Literature_Notes").setValue(s.literatureFolder).onChange(async (v) => {
      s.literatureFolder = normalizePath(v.trim() || "_Literature_Notes");
      await save();
    }));
    new Setting(containerEl).setName("Mirror Zotero collection tree").setDesc("Place newly created Literature Notes in subfolders matching Zotero collections.").addToggle((t) => t.setValue(s.mirrorCollectionTree).onChange(async (v) => {
      s.mirrorCollectionTree = v;
      await save();
    }));
    new Setting(containerEl).setName("Show semantic 9-slot names").setDesc("Render slot label next to true-color circular dot (\u25CF) on synced annotations.").addToggle((t) => t.setValue(s.showSemanticLabels).onChange(async (v) => {
      s.showSemanticLabels = v;
      await save();
    }));
    new Setting(containerEl).setName("PDF loupe, write-back & UI").setHeading();
    new Setting(containerEl).setName("Zotero storage directory (desktop)").setDesc("Optional path to Zotero/storage for direct PDF reads before falling back to Local API /file.").addText((t) => t.setPlaceholder("Auto-discover via profiles.ini / prefs.js").setValue(s.zoteroStoragePath).onChange(async (v) => {
      s.zoteroStoragePath = v.trim();
      await save();
    })).addButton((b) => b.setButtonText("Auto-discover").onClick(async () => {
      const found = discoverZoteroStoragePath();
      if (found) {
        s.zoteroStoragePath = found;
        await save();
        new Notice("Found Zotero storage directory.");
        this.display();
      } else {
        new Notice("Could not locate Zotero storage directory automatically (desktop only).");
      }
    }));
    new Setting(containerEl).setName("Live PDF hover-crop loupe").setDesc("Float a miniature PDF.js crop when hovering zotero://open-pdf links inside notes.").addToggle((t) => t.setValue(s.enableHoverLoupe).onChange(async (v) => {
      s.enableHoverLoupe = v;
      await save();
    }));
    new Setting(containerEl).setName("Show write-back bar on Literature Notes").setDesc("Show compact Sync / Open / +Tag / +Collection / +dc:relation action bar.").addToggle((t) => t.setValue(s.enableWriteBackBar).onChange(async (v) => {
      s.enableWriteBackBar = v;
      await save();
    }));
    new Setting(containerEl).setName("Enable Zotero write-back requests (opt-in)").setDesc("Allow PATCH/POST write-back calls for tags, collections, dc:relation, and E-Ink annotations.").addToggle((t) => t.setValue(s.enableWriteBackRequests).onChange(async (v) => {
      s.enableWriteBackRequests = v;
      await save();
    }));
    new Setting(containerEl).setName("Default PDF open action").setDesc("Open PDFs inside Zotero Desk's built-in Lightbox viewer or launch Zotero Reader externally.").addDropdown((d) => d.addOption("lightbox", "Built-in Lightbox (Obsidian)").addOption("zotero", "Zotero Reader (external)").setValue(s.defaultPdfOpenMode || "lightbox").onChange(async (v) => {
      s.defaultPdfOpenMode = v;
      await save();
    }));
    new Setting(containerEl).setName("Invert PDF pages in dark mode").setDesc("Match Zotero's dark PDF reading surface in the Loupe, Lightbox, and Dual-PDF Split.").addToggle((t) => t.setValue(s.darkPdfMode !== false).onChange(async (v) => {
      s.darkPdfMode = v;
      await save();
    }));
    new Setting(containerEl).setName("Command Center theme").setDesc("Follow Obsidian's native neutral theme by default, or select OLED Dark (#05070a) or Light.").addDropdown((d) => d.addOption("auto", "Follow Obsidian theme").addOption("oled-dark", "OLED Dark (#05070a)").addOption("light", "Light").setValue(s.themeMode).onChange(async (v) => {
      s.themeMode = v;
      await save();
    }));
  }
};
var TaxonomyZoteroSyncPlugin = class extends Plugin {
  async onload() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData() || {});
    this.settings.visibleColumns = Object.assign({}, DEFAULT_VISIBLE_COLUMNS, this.settings.visibleColumns || {});
    this.settings.columnWidths = Object.assign({}, this.settings.columnWidths || {});
    this.snapshot = { libraries: [] };
    this.searchIndex = [];
    this.zoteroLocalOnline = false;
    this.pdfDocCache = /* @__PURE__ */ new Map();
    this._loupeEl = null;
    this._loupeTimer = null;
    this._tagTimer = null;
    this._pendingTreeFocus = null;
    this._refreshingViews = false;
    this.browserState = {
      libraryFilter: "all",
      activeCollectionKey: null,
      activeVirtualScope: null,
      activeTagFilter: null,
      tagQuery: "",
      tagsExpanded: true,
      expandedCollections: /* @__PURE__ */ new Set(),
      expandedItemIds: /* @__PURE__ */ new Set(),
      selectedItemId: null,
      selectedSubItemKey: null,
      tableDisplayLimit: 200
    };
    await this.loadIndexCache();
    this.registerView(VIEW_TYPE, (leaf) => new TaxonomyZoteroSyncView(leaf, this));
    this.registerView(COLLECTIONS_VIEW_TYPE, (leaf) => new ZoteroCollectionsView(leaf, this));
    this.registerView(INSPECTOR_VIEW_TYPE, (leaf) => new ZoteroInspectorView(leaf, this));
    this.addSettingTab(new TaxonomyZoteroSyncSettingTab(this.app, this));
    this.addRibbonIcon("refresh-cw", "Zotero Desk \u2014 Command Center", () => this.openCommandCenter("sync"));
    this.addCommand({
      id: "open-command-center",
      name: "Open Command Center",
      callback: () => this.openCommandCenter("sync")
    });
    this.addCommand({
      id: "sync-zotero-now",
      name: "Sync Zotero Now (incremental delta)",
      callback: () => this.syncNow({ interactive: true })
    });
    this.addCommand({
      id: "search-annotations",
      name: "Library & Annotation Search",
      callback: () => this.openSearchModal()
    });
    this.addCommand({
      id: "open-dual-pdf-split",
      name: "Open Dual-PDF Dialectical Pair Split",
      callback: () => this.openCommandCenter("dual-pdf")
    });
    this.addCommand({
      id: "import-eink-pdf",
      name: "Import Annotated PDF (iPad / Onyx Boox / reMarkable / Kindle Scribe)",
      callback: () => this.openCommandCenter("eink")
    });
    this.addCommand({
      id: "migrate-from-zotlit-zotflow",
      name: "Migrate from ZotLit + ZotFlow Bridge",
      callback: () => this.openCommandCenter("migration")
    });
    this.addCommand({
      id: "open-zotero-collections",
      name: "Dock Zotero Collections to Left Sidebar",
      callback: () => this.dockCollectionsToLeftSidebar()
    });
    this.addCommand({
      id: "open-zotero-inspector",
      name: "Dock Zotero Inspector to Right Sidebar",
      callback: () => this.dockInspectorToRightSidebar()
    });
    this.addCommand({
      id: "toggle-compact-mode",
      name: "Toggle Compact Mode",
      callback: async () => {
        this.settings.compactMode = !this.settings.compactMode;
        await this.saveSettings();
        this.refreshSyncViews();
      }
    });
    this.registerObsidianProtocolHandler("taxonomy-zotero-sync", async (params) => {
      const parsed = core.parseObsidianProtocolParams(params);
      if (parsed.action === "sync") await this.syncNow({ interactive: true });
      else if (parsed.action === "search") this.openSearchModal(parsed.query);
      else if (parsed.action === "dual-pdf") await this.openCommandCenter("dual-pdf");
      else if (parsed.action === "eink") await this.openCommandCenter("eink");
      else if (parsed.action === "migrate") await this.openCommandCenter("migration");
      else await this.openCommandCenter(parsed.tab || "sync");
    });
    this.registerWithSuiteRegistry();
    this.app.workspace.onLayoutReady(() => {
      this.setupHoverLoupeListeners();
      this.refreshWriteBackBar();
      this.registerEvent(this.app.workspace.on("active-leaf-change", () => {
        this.refreshWriteBackBar();
        this.syncActiveItemFromMarkdownLeaf();
      }));
      this.registerEvent(this.app.workspace.on("window-open", (_win, domWin) => {
        if (domWin && domWin.document) this.bindHoverLoupeOnDoc(domWin.document);
      }));
      if (this.settings.autoSyncOnLoad) {
        setTimeout(() => this.syncNow({ interactive: false }), 1500);
      }
    });
  }
  onunload() {
    clearTimeout(this._tagTimer);
    this.unregisterFromSuiteRegistry();
    this.hideLoupe();
    this.clearPdfCache();
    this.removeAllWriteBackBars();
  }
  // ── Suite Registry Contract (Layer 0) ──────────────────────────────────
  getSuiteRegistry() {
    const g = typeof window !== "undefined" ? window : globalThis;
    if (!g) return null;
    if (!g.__researcherSuiteRegistry) {
      const plugins = /* @__PURE__ */ new Map();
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
        }
      };
    }
    return g.__researcherSuiteRegistry;
  }
  registerWithSuiteRegistry() {
    const reg = this.getSuiteRegistry();
    if (!reg || typeof reg.registerPlugin !== "function") return;
    try {
      reg.registerPlugin({
        id: core.PLUGIN_ID,
        name: core.PLUGIN_NAME,
        layer: 0,
        version: this.manifest && this.manifest.version || core.PLUGIN_VERSION,
        getHealth: () => this.getHealth(),
        syncNow: (opts) => this.syncNow(opts),
        syncItem: (libraryPath, itemKey) => this.syncItem(libraryPath, itemKey),
        searchAnnotations: (query, opts) => core.searchIndexRecords(this.searchIndex, query, opts),
        openZoteroTarget: (uriOrRef) => this.openZoteroTarget(uriOrRef),
        getActions: () => [
          { label: "\u{1F504} Sync Zotero Now", run: () => this.syncNow({ interactive: true }) },
          { label: "\u{1F50D} Search Annotations", run: () => this.openSearchModal() },
          { label: "\u{1F4F2} Import E-Ink PDF", run: () => this.openCommandCenter("eink") }
        ]
      });
    } catch (_err) {
    }
  }
  unregisterFromSuiteRegistry() {
    const reg = this.getSuiteRegistry();
    if (!reg || typeof reg.unregisterPlugin !== "function") return;
    try {
      reg.unregisterPlugin(core.PLUGIN_ID);
    } catch (_err) {
    }
  }
  getHealth() {
    return {
      id: core.PLUGIN_ID,
      active: true,
      version: this.manifest && this.manifest.version || core.PLUGIN_VERSION,
      zoteroLocalOnline: Boolean(this.zoteroLocalOnline),
      librariesIndexed: this.snapshot && Array.isArray(this.snapshot.libraries) ? this.snapshot.libraries.length : 0,
      lastSyncIso: this.settings.lastSyncIso || null,
      annotationCount: this.searchIndex.length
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
    }
    return core.cloneDefaultSlots();
  }
  // ── Settings & SecretStorage Helpers ───────────────────────────────────
  async saveSettings() {
    await this.saveData(this.settings);
  }
  getEffectiveTheme(doc) {
    if (this.settings.themeMode === "oled-dark") return "dark";
    if (this.settings.themeMode === "light") return "light";
    return bento.getUiTheme(doc);
  }
  hasSecretStorage() {
    return Boolean(
      this.app.secretStorage && typeof this.app.secretStorage.getSecret === "function" && typeof this.app.secretStorage.setSecret === "function"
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
      new Notice("SecretStorage unavailable \u2014 upgrade Obsidian to store API keys securely.");
      return;
    }
    await this.app.secretStorage.setSecret(SECRET_API_KEY_ID, val);
    try {
      const fleet = this.app && this.app.plugins && this.app.plugins.plugins && this.app.plugins.plugins["vault-fleet-sync"];
      if (fleet && typeof fleet.getSecretRelayStatus === "function" && typeof fleet.pushCurrentVaultSecretsToRelay === "function") {
        const st = fleet.getSecretRelayStatus();
        if (st && st.enabled && st.autoPushOnSave && !st.currentVaultExcluded) {
          fleet.pushCurrentVaultSecretsToRelay([SECRET_API_KEY_ID], { silent: true });
        }
      }
    } catch (_err) {
    }
  }
  // ── Cache Persistence ──────────────────────────────────────────────────
  getIndexCachePath() {
    return normalizePath(this.app.vault.configDir + "/plugins/" + core.PLUGIN_ID + "/" + INDEX_CACHE_FILE);
  }
  async loadIndexCache() {
    try {
      const p = this.getIndexCachePath();
      if (await this.app.vault.adapter.exists(p)) {
        const raw = await this.app.vault.adapter.read(p);
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.libraries)) {
          this.snapshot = parsed;
          this.searchIndex = core.buildSearchIndex(this.snapshot, this.getActivePalette());
        }
      }
    } catch (_err) {
    }
  }
  async saveIndexCache() {
    try {
      await this.app.vault.adapter.write(this.getIndexCachePath(), JSON.stringify(this.snapshot));
    } catch (_err) {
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
          const gd = g && g.data || g || {};
          const gid = gd.id != null ? String(gd.id) : g && g.id != null ? String(g.id) : "";
          if (!gid) continue;
          libs.push({
            type: "group",
            id: gid,
            apiPath: "groups/" + gid,
            uriScope: "groups/" + gid,
            name: String(gd.name || "Group " + gid)
          });
        }
      }
    } catch (_err) {
    }
    return libs;
  }
  async probeLocalApi() {
    if (!this.settings.useLocalApi) {
      this.zoteroLocalOnline = false;
      return false;
    }
    try {
      const url = core.buildLocalApiUrl("users/0", "items", { limit: 1, format: "json" }, { port: this.settings.localPort });
      const res = await httpRequest({ url, headers: core.getLocalHeaders() });
      this.zoteroLocalOnline = res.status >= 200 && res.status < 300;
      return this.zoteroLocalOnline;
    } catch (_err) {
      this.zoteroLocalOnline = false;
      return false;
    }
  }
  async syncNow(opts) {
    const interactive = Boolean(opts && opts.interactive);
    const localOk = await this.probeLocalApi();
    const canWeb = !localOk && this.settings.useWebApiFallback && Boolean(this.getApiKey()) && Boolean(this.settings.webUserId);
    if (!localOk && !canWeb) {
      if (interactive) {
        new Notice("Zotero Local API is offline at localhost:" + this.settings.localPort + ". Start Zotero Desktop with Local API enabled.");
      }
      return { ok: false, reason: "offline", itemsUpdated: 0, annotationsIndexed: this.searchIndex.length };
    }
    const mode = localOk ? "local" : "web";
    const headers = mode === "local" ? core.getLocalHeaders() : core.getWebHeaders(this.getApiKey());
    const libs = mode === "local" ? await this.discoverLibraries() : [{ type: "user", id: this.settings.webUserId, apiPath: "users/" + this.settings.webUserId, uriScope: "library", name: "My Library (Web)" }];
    const prevByScope = new Map((this.snapshot.libraries || []).map((l) => [l.apiPath, l]));
    const nextLibs = [];
    let totalUpdated = 0;
    for (let i = 0; i < libs.length; i++) {
      const lib = libs[i];
      const prevCursor = Number(this.settings.libraryCursors[lib.apiPath] || 0);
      const buildUrl = (resourcePath, params) => mode === "local" ? core.buildLocalApiUrl(lib, resourcePath, params, { port: this.settings.localPort }) : core.buildWebApiUrl(lib, resourcePath, params);
      const itemsRes = await core.loadAllPaginated(
        (u) => httpRequest({ url: u, headers }),
        (start, limit) => buildUrl("items", { format: "json", since: prevCursor > 0 ? prevCursor : void 0, start, limit, includeTrashed: 0 }),
        { limit: 100 }
      );
      const colsRes = await core.loadAllPaginated(
        (u) => httpRequest({ url: u, headers }),
        (start, limit) => buildUrl("collections", { format: "json", start, limit }),
        { limit: 100 }
      );
      const prevLib = prevByScope.get(lib.apiPath) || { items: [], collections: [] };
      const mergedItems = new Map((prevLib.items || []).map((it) => [String(it.data && it.data.key || it.key || "").toUpperCase(), it]));
      if (itemsRes.ok && Array.isArray(itemsRes.items)) {
        totalUpdated += itemsRes.items.length;
        for (let k = 0; k < itemsRes.items.length; k++) {
          const it = itemsRes.items[k];
          const key = String(it.data && it.data.key || it.key || "").toUpperCase();
          if (key) mergedItems.set(key, it);
        }
      }
      const nextCursor = core.computeNextDeltaCursor(prevCursor, itemsRes.lastModifiedVersion, itemsRes.items);
      this.settings.libraryCursors[lib.apiPath] = nextCursor;
      nextLibs.push({
        type: lib.type,
        id: lib.id,
        apiPath: lib.apiPath,
        uriScope: lib.uriScope,
        name: lib.name,
        version: nextCursor,
        items: Array.from(mergedItems.values()),
        collections: colsRes.ok ? colsRes.items : prevLib.collections
      });
    }
    this.snapshot = { libraries: nextLibs };
    this.searchIndex = core.buildSearchIndex(this.snapshot, this.getActivePalette());
    this.settings.lastSyncIso = (/* @__PURE__ */ new Date()).toISOString();
    await this.saveSettings();
    await this.saveIndexCache();
    if (interactive) {
      new Notice("Zotero sync complete (" + mode + "): " + totalUpdated + " delta item(s), " + this.searchIndex.length + " annotation(s) indexed.");
    }
    return {
      ok: true,
      mode,
      librariesIndexed: nextLibs.length,
      itemsUpdated: totalUpdated,
      annotationsIndexed: this.searchIndex.length,
      lastSyncIso: this.settings.lastSyncIso
    };
  }
  // ── Surgical Literature Note Generation & Lookup ───────────────────────
  getIndexedLibraries() {
    return this.snapshot && Array.isArray(this.snapshot.libraries) ? this.snapshot.libraries : [];
  }
  getAllIndexedCollections() {
    const out = [];
    const libs = this.getIndexedLibraries();
    for (let i = 0; i < libs.length; i++) {
      const lib = libs[i];
      const paths = core.buildCollectionPaths(lib.collections || []);
      for (let j = 0; j < (lib.collections || []).length; j++) {
        const d = lib.collections[j] && lib.collections[j].data || lib.collections[j] || {};
        if (!d.key) continue;
        out.push({
          key: String(d.key).toUpperCase(),
          name: String(d.name || d.key),
          pathLabel: paths.get(String(d.key).toUpperCase()) || String(d.name || d.key),
          libraryScope: lib.apiPath,
          libraryName: lib.name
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
    return null;
  }
  buildVaultAssetIndex() {
    const noteByKey = /* @__PURE__ */ new Map();
    const excalByKey = /* @__PURE__ */ new Map();
    const excalByCitekey = /* @__PURE__ */ new Map();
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
      } else if (zk && !noteByKey.has(zk)) {
        noteByKey.set(zk, f);
      }
    }
    const svgFiles = [];
    const allFiles = typeof this.app.vault.getFiles === "function" ? this.app.vault.getFiles() : [];
    for (let i = 0; i < allFiles.length; i++) {
      const f = allFiles[i];
      if (f && f.extension && String(f.extension).toLowerCase() === "svg") {
        svgFiles.push({ file: f, lower: String(f.name || f.path).toLowerCase() });
      }
    }
    return { noteByKey, excalByKey, excalByCitekey, svgFiles };
  }
  getSyncMatrixRows() {
    const rows = [];
    const libs = this.getIndexedLibraries();
    const assets = this.buildVaultAssetIndex();
    for (let i = 0; i < libs.length; i++) {
      const lib = libs[i];
      const colPaths = core.buildCollectionPaths(lib.collections || []);
      const attsByParent = /* @__PURE__ */ new Map();
      const notesByParent = /* @__PURE__ */ new Map();
      const annsByAtt = /* @__PURE__ */ new Map();
      const items = lib.items || [];
      for (let j = 0; j < items.length; j++) {
        const d = items[j] && items[j].data || items[j] || {};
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
        const d = items[j] && items[j].data || items[j] || {};
        if (!d.key || d.itemType === "attachment" || d.itemType === "annotation" || d.itemType === "note") continue;
        const keyUp = String(d.key).toUpperCase();
        const atts = attsByParent.get(keyUp) || [];
        const childNotes = notesByParent.get(keyUp) || [];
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
          for (let sIdx = 0; sIdx < assets.svgFiles.length; sIdx++) {
            if (assets.svgFiles[sIdx].lower.indexOf(ckLow) !== -1) {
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
        const attChildren = atts.filter((a) => a && a.key).map((a) => {
          const ak = String(a.key).toUpperCase();
          const badge = core.classifyAttachmentBadge(a);
          const isPrimary = primaryPdfKey && ak === primaryPdfKey;
          const rawUrl = String(a.url || "").trim();
          const selectUri = core.buildZoteroUri("select", lib, ak);
          const openUrl = badge.kind === "pdf" ? core.buildZoteroUri("open-pdf", lib, ak) : rawUrl && /^(obsidian|https?):\/\//i.test(rawUrl) ? rawUrl : selectUri;
          if (badge.kind === "excal" && !zoteroExcalUrl) zoteroExcalUrl = openUrl;
          if (badge.kind === "svg" && !zoteroSvgUri) zoteroSvgUri = selectUri;
          if (badge.kind === "html" && !htmlUri) htmlUri = selectUri;
          const rank = isPrimary ? 0 : badge.kind === "pdf" && !badge.isVisualBook ? 1 : badge.kind === "pdf" ? 2 : badge.kind === "excal" || badge.kind === "svg" ? 3 : 4;
          return {
            _rank: rank,
            id: lib.apiPath + ":" + keyUp + ":att:" + ak,
            key: ak,
            libraryScope: lib.apiPath,
            attachmentKey: ak,
            contentType: String(a.contentType || ""),
            subType: "attachment",
            label: String(a.title || a.filename || ak).trim(),
            filename: String(a.filename || "").trim(),
            badge,
            annotationCount: (annsByAtt.get(ak) || []).length,
            openUrl,
            selectUri,
            dateModified: a.dateModified || ""
          };
        }).sort((a, b) => a._rank - b._rank || a.label.localeCompare(b.label));
        const children = attChildren.map((c) => {
          const { _rank, ...rest } = c;
          return rest;
        });
        if (noteFile) {
          children.push({
            id: lib.apiPath + ":" + keyUp + ":vault:md",
            key: "VAULT_MD_" + keyUp,
            subType: "vault",
            label: noteFile.basename + ".md",
            filename: noteFile.path,
            badge: { kind: "md", label: "MD", cls: "is-type-md", isVisualBook: false },
            vaultPath: noteFile.path,
            annotationCount: 0,
            dateModified: ""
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
            dateModified: ""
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
            dateModified: ""
          });
        }
        for (let ni = 0; ni < childNotes.length; ni++) {
          const cn = childNotes[ni];
          if (!cn || !cn.key) continue;
          const nk = String(cn.key).toUpperCase();
          const selectUri = core.buildZoteroUri("select", lib, nk);
          children.push({
            id: lib.apiPath + ":" + keyUp + ":note:" + nk,
            key: nk,
            subType: "note",
            label: core.extractNoteTitleSnippet(cn.note, 96) || "Zotero Note",
            fullText: core.stripNoteHtmlToText(cn.note),
            filename: "",
            badge: { kind: "note", label: "NOTE", cls: "is-type-csv", isVisualBook: false },
            selectUri,
            openUrl: selectUri,
            annotationCount: 0,
            dateModified: cn.dateModified || ""
          });
        }
        const colKeys = Array.isArray(d.collections) ? d.collections.map((c) => String(c).toUpperCase()) : [];
        const colNames = colKeys.map((k) => colPaths.get(k) || k);
        const colLabel = colNames.length ? colNames[0] : "";
        const cleanTags = (Array.isArray(d.tags) ? d.tags : []).map((t) => typeof t === "string" ? t.trim() : t && typeof t.tag === "string" ? t.tag.trim() : "").filter(Boolean);
        let status = "missing";
        if (noteFile) {
          const fm = this.app.metadataCache.getFileCache(noteFile)?.frontmatter || {};
          const syncedAt = fm.tzs_synced_at ? Date.parse(fm.tzs_synced_at) : 0;
          const modAt = d.dateModified ? Date.parse(d.dateModified) : 0;
          status = syncedAt && modAt && modAt > syncedAt + 2e3 ? "pending" : "synced";
        }
        rows.push({
          id: lib.apiPath + ":" + keyUp,
          key: keyUp,
          itemType: String(d.itemType || "document"),
          title: String(d.title || d.shortTitle || keyUp),
          creators: core.formatCreatorsShort(d.creators),
          year: core.extractYear(d.date),
          publicationTitle: String(d.publicationTitle || d.bookTitle || d.proceedingsTitle || d.websiteTitle || ""),
          libraryScope: lib.apiPath,
          libraryName: lib.name,
          citekey,
          displayLabel: core.formatDisplayLabel(d),
          collectionKeys: colKeys,
          collectionNames: colNames,
          collectionLabel: colLabel,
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
          extra: String(d.extra || "").trim(),
          dateAdded: String(d.dateAdded || ""),
          attachmentCount: atts.length,
          noteCount: childNotes.length,
          annotationCount: annCount,
          notePath: noteFile ? noteFile.path : null,
          status,
          dateModified: d.dateModified || "",
          selectUri: core.buildZoteroUri("select", lib, keyUp)
        });
      }
    }
    return rows;
  }
  getAnnotationsForItem(libraryScope, itemKey) {
    const keyUp = String(itemKey || "").toUpperCase();
    return this.searchIndex.filter((r) => r.libraryScope === libraryScope && r.parentKey === keyUp);
  }
  async ensureFolder(folderPath) {
    const clean = normalizePath(folderPath);
    if (!clean || clean === ".") return;
    if (await this.app.vault.adapter.exists(clean)) return;
    await this.app.vault.createFolder(clean);
  }
  async syncItem(libraryPath, itemKey) {
    const scope = core.getLibraryScope(libraryPath);
    const keyUp = String(itemKey || "").toUpperCase();
    const lib = this.getIndexedLibraries().find((l) => l.apiPath === scope.apiPath);
    if (!lib) {
      new Notice("Library not indexed yet. Run Sync Now first.");
      return null;
    }
    const items = lib.items || [];
    const rawItem = items.find((it) => String(it.data && it.data.key || it.key || "").toUpperCase() === keyUp);
    if (!rawItem) {
      new Notice("Item " + keyUp + " not found in " + scope.apiPath);
      return null;
    }
    const d = rawItem.data || rawItem;
    const atts = items.map((x) => x.data || x).filter((x) => x.itemType === "attachment" && String(x.parentItem || "").toUpperCase() === keyUp);
    const primaryPdf = core.pickPrimaryPdfAttachment(atts) || atts[0] || null;
    const attKeys = new Set(atts.map((a) => String(a.key || "").toUpperCase()));
    const anns = items.map((x) => x.data || x).filter((x) => x.itemType === "annotation" && attKeys.has(String(x.parentItem || "").toUpperCase()));
    const colPaths = core.buildCollectionPaths(lib.collections || []);
    const colKeys = Array.isArray(d.collections) ? d.collections.map((c) => String(c).toUpperCase()) : [];
    const colNames = colKeys.map((k) => colPaths.get(k) || k);
    const palette = this.getActivePalette();
    let file = this.findNoteForZoteroKey(keyUp);
    const existing = file ? await this.app.vault.read(file) : "";
    const merged = core.mergeLiteratureNote(existing, d, anns, {
      library: scope,
      attachmentKey: primaryPdf ? primaryPdf.key : ""
    }, palette, {
      collectionNames: colNames,
      showSemanticLabels: this.settings.showSemanticLabels
    });
    if (file) {
      await this.app.vault.modify(file, merged);
      new Notice("Surgically updated Literature Note: " + file.basename);
      return file;
    }
    const baseFolder = normalizePath(this.settings.literatureFolder || "_Literature_Notes");
    const subFolder = this.settings.mirrorCollectionTree && colNames.length ? normalizePath(baseFolder + "/" + colNames[0]) : baseFolder;
    await this.ensureFolder(subFolder);
    const fileName = core.sanitizeFilename(core.formatAuthorYear(d) + " - " + (d.title || keyUp), 95) + ".md";
    const fullPath = normalizePath(subFolder + "/" + fileName);
    file = await this.app.vault.create(fullPath, merged);
    new Notice("Created Literature Note: " + file.basename);
    return file;
  }
  // ── UI Launchers & Editor Helpers ──────────────────────────────────────
  async openCommandCenter(tabId) {
    const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
    const leaf = existing || this.app.workspace.getLeaf("tab");
    await leaf.setViewState({ type: VIEW_TYPE, active: true });
    this.app.workspace.revealLeaf(leaf);
    if (tabId && leaf.view && typeof leaf.view.setTab === "function") {
      leaf.view.setTab(tabId);
    }
  }
  isCollectionsDockedInSidebar() {
    return this.app.workspace.getLeavesOfType(COLLECTIONS_VIEW_TYPE).length > 0;
  }
  isInspectorDockedInSidebar() {
    return this.app.workspace.getLeavesOfType(INSPECTOR_VIEW_TYPE).length > 0;
  }
  async dockCollectionsToLeftSidebar() {
    const existing = this.app.workspace.getLeavesOfType(COLLECTIONS_VIEW_TYPE)[0];
    const leaf = existing || this.app.workspace.getLeftLeaf(false);
    if (!leaf) return;
    await leaf.setViewState({ type: COLLECTIONS_VIEW_TYPE, active: true });
    this.app.workspace.revealLeaf(leaf);
    this.refreshSyncViews();
  }
  undockCollectionsToInline() {
    this.app.workspace.detachLeavesOfType(COLLECTIONS_VIEW_TYPE);
    this.settings.leftPaneCollapsed = false;
    this.saveSettings().catch(() => {
    });
    this.refreshSyncViews();
  }
  async dockInspectorToRightSidebar() {
    const existing = this.app.workspace.getLeavesOfType(INSPECTOR_VIEW_TYPE)[0];
    const leaf = existing || this.app.workspace.getRightLeaf(false);
    if (!leaf) return;
    await leaf.setViewState({ type: INSPECTOR_VIEW_TYPE, active: true });
    this.app.workspace.revealLeaf(leaf);
    this.refreshSyncViews();
  }
  undockInspectorToInline() {
    this.app.workspace.detachLeavesOfType(INSPECTOR_VIEW_TYPE);
    this.settings.rightPaneCollapsed = false;
    this.saveSettings().catch(() => {
    });
    this.refreshSyncViews();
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
    const match = allRows.find((r) => r.key === keyUp && (!libPath || r.libraryScope === libPath)) || allRows.find((r) => r.key === keyUp);
    if (match && this.browserState.selectedItemId !== match.id) {
      this.browserState.selectedItemId = match.id;
      this.refreshInspectorViews();
    }
  }
  refreshSyncViews() {
    if (this._refreshingViews) return;
    this._refreshingViews = true;
    try {
      const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE);
      for (let i = 0; i < leaves.length; i++) {
        if (leaves[i].view && typeof leaves[i].view.render === "function") leaves[i].view.render();
      }
    } finally {
      this._refreshingViews = false;
    }
  }
  refreshInspectorViews() {
    if (this._refreshingViews) return;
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
  refreshWorkspaceViews() {
    if (this._refreshingViews) return;
    this._refreshingViews = true;
    try {
      const types = [VIEW_TYPE, COLLECTIONS_VIEW_TYPE, INSPECTOR_VIEW_TYPE];
      for (let t = 0; t < types.length; t++) {
        const leaves = this.app.workspace.getLeavesOfType(types[t]);
        for (let i = 0; i < leaves.length; i++) {
          if (leaves[i].view && typeof leaves[i].view.render === "function") leaves[i].view.render();
        }
      }
    } finally {
      this._refreshingViews = false;
    }
  }
  openSearchModal(initialQuery) {
    new AnnotationSearchModal(this.app, this, initialQuery).open();
  }
  insertAnnotationQuote(hit) {
    const cite = "(" + (hit.authorYear || hit.citekey || "Source") + (hit.pageLabel ? ", p. " + hit.pageLabel : "") + ")";
    const dot = core.formatSlotDotHtml(hit.color);
    const link = hit.zoteroUri ? " [" + (hit.pageLabel ? "p. " + hit.pageLabel : "Open PDF") + "](" + hit.zoteroUri + ")" : "";
    const text = "> " + dot + " \u201C" + (hit.text || hit.comment || "") + "\u201D \u2014 " + cite + link + "\n";
    this.insertMarkdownInActiveOrCopy(text);
  }
  async insertMarkdownInActiveOrCopy(mdText) {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (view && view.editor) {
      view.editor.replaceSelection(mdText);
      return true;
    }
    await copyTextSafe(mdText, getSafeDoc());
    new Notice("No active Markdown editor \u2014 copied snippet to clipboard.");
    return false;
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
  async openAttachmentOrNoteTarget(target, opts) {
    if (!target) return false;
    const o = opts || {};
    const paneMode = o.paneMode || "tab";
    if (target.vaultPath) {
      const f = this.app.vault.getAbstractFileByPath(target.vaultPath);
      if (f instanceof TFile) {
        const extLow = String(f.extension || "").toLowerCase();
        if (!o.paneMode && (extLow === "svg" || ["png", "jpg", "jpeg", "webp", "gif"].indexOf(extLow) !== -1)) {
          new MediaLightboxModal(this.app, this, {
            mediaKind: "image",
            vaultPath: f.path,
            title: target.label || f.basename,
            filename: f.name,
            selectUri: target.selectUri || ""
          }).open();
          return true;
        }
        if (!o.paneMode && extLow === "pdf" && this.settings.defaultPdfOpenMode !== "zotero" && !o.preferExternal) {
          new MediaLightboxModal(this.app, this, {
            mediaKind: "pdf",
            vaultPath: f.path,
            title: target.label || f.basename,
            filename: f.name,
            pageLabel: target.pageLabel || "1",
            zoteroUri: target.openUrl && /^zotero:\/\//i.test(target.openUrl) ? target.openUrl : "",
            selectUri: target.selectUri || ""
          }).open();
          return true;
        }
        await this.openFileInObsidianPane(f, paneMode);
        return true;
      }
      return false;
    }
    const openUrl = String(target.openUrl || "").trim();
    if (/^obsidian:\/\/open\?/i.test(openUrl)) {
      const parsed = core.parseObsidianOpenUrl(openUrl);
      if (parsed) {
        const exact = this.app.vault.getAbstractFileByPath(parsed.file) || this.app.vault.getAbstractFileByPath(normalizePath(parsed.file));
        if (exact instanceof TFile) {
          await this.openFileInObsidianPane(exact, paneMode);
          return true;
        }
        const byName = this.app.vault.getFiles().find((f) => f.name.toLowerCase() === parsed.basename.toLowerCase());
        if (byName instanceof TFile) {
          await this.openFileInObsidianPane(byName, paneMode);
          return true;
        }
        if (!o.forceExternal && parsed.vault) {
          new Notice('Linked file lives in vault "' + parsed.vault + '" (' + parsed.basename + "). Not found in current vault.");
          return false;
        }
      }
    }
    const badge = target.badge || {};
    const lbKind = badge.canLightbox || null;
    const isPdfAllowed = lbKind === "pdf" && (o.forceLightbox || this.settings.defaultPdfOpenMode !== "zotero" && !o.preferExternal);
    const isMediaLb = lbKind === "image" || lbKind === "audio" || lbKind === "video";
    if ((isPdfAllowed || isMediaLb) && target.attachmentKey && !o.preferExternal) {
      new MediaLightboxModal(this.app, this, {
        mediaKind: lbKind,
        libraryScope: target.libraryScope || "users/0",
        attachmentKey: target.attachmentKey,
        filename: target.filename || "",
        contentType: target.contentType || "",
        title: target.label || target.filename || target.attachmentKey,
        pageLabel: target.pageLabel || "1",
        zoteroUri: /^zotero:\/\/open-pdf/i.test(openUrl) ? openUrl : "",
        selectUri: target.selectUri || ""
      }).open();
      return true;
    }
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
    if (this.settings.darkPdfMode === false) return false;
    return this.getEffectiveTheme(doc) === "dark";
  }
  async openFileInObsidianPane(file, mode) {
    if (!(file instanceof TFile)) return false;
    const ws = this.app.workspace;
    let leaf = null;
    if (mode === "split-right") leaf = ws.getLeaf("split", "vertical");
    else if (mode === "split-down") leaf = ws.getLeaf("split", "horizontal");
    else if (mode === "window") leaf = ws.getLeaf("window");
    else if (mode === "tab") leaf = ws.getLeaf("tab");
    else leaf = ws.getLeaf(false);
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
      new MediaLightboxModal(this.app, this, {
        mediaKind: "pdf",
        libraryScope: hit.libraryScope || "users/0",
        attachmentKey: hit.attachmentKey,
        title: hit.displayLabel || "PDF Preview",
        pageLabel: hit.pageLabel || "1",
        zoteroUri: hit.zoteroUri || "",
        selectUri: hit.selectUri || ""
      }).open();
      return true;
    }
    if (keyUp) {
      this.browserState.selectedItemId = (hit.libraryScope || "users/0") + ":" + keyUp;
      await this.openCommandCenter("sync");
      return true;
    }
    return false;
  }
  openItemContextMenu(ev, item, onRefresh) {
    if (typeof Menu !== "function" || !item) return;
    const menu = new Menu();
    const noteFile = item.notePath ? this.app.vault.getAbstractFileByPath(item.notePath) : null;
    if (noteFile instanceof TFile) {
      menu.addItem((mi) => mi.setTitle("Open Literature Note (New Tab)").setIcon("file-text").onClick(() => this.openFileInObsidianPane(noteFile, "tab")));
      menu.addItem((mi) => mi.setTitle("Open Note \u2014 Split Right").setIcon("split-square-horizontal").onClick(() => this.openFileInObsidianPane(noteFile, "split-right")));
      menu.addItem((mi) => mi.setTitle("Open Note \u2014 Split Down (Lower Pane)").setIcon("split-square-vertical").onClick(() => this.openFileInObsidianPane(noteFile, "split-down")));
      menu.addItem((mi) => mi.setTitle("Open Note \u2014 New Window").setIcon("external-link").onClick(() => this.openFileInObsidianPane(noteFile, "window")));
      menu.addSeparator();
    }
    if (item.hasPdf) {
      menu.addItem((mi) => mi.setTitle("Preview PDF in Lightbox").setIcon("eye").onClick(() => {
        this.openAttachmentOrNoteTarget({
          attachmentKey: item.primaryPdf ? item.primaryPdf.key : "",
          libraryScope: item.libraryScope,
          filename: item.primaryPdf ? item.primaryPdf.filename : "",
          label: item.title,
          badge: { kind: "pdf", canLightbox: "pdf" },
          openUrl: item.pdfUri,
          selectUri: item.selectUri
        }, { forceLightbox: true });
      }));
      menu.addItem((mi) => mi.setTitle("Open PDF in Zotero Reader").setIcon("external-link").onClick(() => this.openZoteroTarget(item.pdfUri)));
    }
    menu.addItem((mi) => mi.setTitle("Reveal in Zotero").setIcon("arrow-up-right").onClick(() => this.openZoteroTarget(item.selectUri)));
    menu.addSeparator();
    menu.addItem((mi) => mi.setTitle(item.notePath ? "Re-sync Literature Note" : "Create Literature Note").setIcon("refresh-cw").onClick(async () => {
      await this.syncItem(item.libraryScope, item.key);
      if (onRefresh) onRefresh();
    }));
    if (item.children && item.children.length > 0) {
      const exp = this.browserState.expandedItemIds.has(item.id);
      menu.addItem((mi) => mi.setTitle(exp ? "Collapse Sub-Items" : "Expand Sub-Items (" + item.children.length + ")").setIcon(exp ? "chevron-up" : "chevron-down").onClick(() => {
        if (exp) this.browserState.expandedItemIds.delete(item.id);
        else this.browserState.expandedItemIds.add(item.id);
        if (onRefresh) onRefresh();
      }));
    }
    menu.addSeparator();
    menu.addItem((mi) => mi.setTitle("Copy Citekey (@" + item.citekey + ")").setIcon("copy").onClick(async () => {
      await copyTextSafe("@" + item.citekey, getSafeDoc());
      new Notice("Copied @" + item.citekey);
    }));
    menu.addItem((mi) => mi.setTitle("Copy Zotero Link").setIcon("link").onClick(async () => {
      await copyTextSafe(item.selectUri, getSafeDoc());
      new Notice("Copied Zotero link.");
    }));
    menu.addSeparator();
    menu.addItem((mi) => mi.setTitle("+ Add Tag\u2026").setIcon("tag").onClick(() => this.promptAddTag(item.libraryScope, item.key)));
    menu.addItem((mi) => mi.setTitle("+ Add to Collection\u2026").setIcon("folder-plus").onClick(() => this.promptAddCollection(item.libraryScope, item.key)));
    menu.addItem((mi) => mi.setTitle("+ Add dc:relation\u2026").setIcon("git-branch").onClick(() => this.promptAddRelation(item.libraryScope, item.key)));
    menu.showAtMouseEvent(ev);
  }
  openSubItemContextMenu(ev, parentItem, ch) {
    if (typeof Menu !== "function" || !ch) return;
    const menu = new Menu();
    if (ch.subType === "note") {
      menu.addItem((mi) => mi.setTitle("Read Note in Inspector").setIcon("book-open").onClick(() => {
        this.browserState.selectedItemId = parentItem.id;
        this.browserState.selectedSubItemKey = ch.id;
        this.refreshWorkspaceViews();
      }));
      menu.addItem((mi) => mi.setTitle("Copy Note Text").setIcon("copy").onClick(async () => {
        await copyTextSafe(ch.fullText || "", getSafeDoc());
        new Notice("Copied Zotero note text.");
      }));
      menu.addItem((mi) => mi.setTitle("Open in Zotero").setIcon("arrow-up-right").onClick(() => this.openZoteroTarget(ch.selectUri)));
      menu.showAtMouseEvent(ev);
      return;
    }
    if (ch.vaultPath) {
      const f = this.app.vault.getAbstractFileByPath(ch.vaultPath);
      if (f instanceof TFile) {
        menu.addItem((mi) => mi.setTitle("Open in New Tab").setIcon("file-text").onClick(() => this.openFileInObsidianPane(f, "tab")));
        menu.addItem((mi) => mi.setTitle("Split Right").setIcon("split-square-horizontal").onClick(() => this.openFileInObsidianPane(f, "split-right")));
        menu.addItem((mi) => mi.setTitle("Split Down (Lower Pane)").setIcon("split-square-vertical").onClick(() => this.openFileInObsidianPane(f, "split-down")));
        menu.addItem((mi) => mi.setTitle("New Window").setIcon("external-link").onClick(() => this.openFileInObsidianPane(f, "window")));
        menu.addSeparator();
      }
    }
    if (ch.badge && ch.badge.canLightbox) {
      menu.addItem((mi) => mi.setTitle("Preview in Lightbox").setIcon("eye").onClick(() => this.openAttachmentOrNoteTarget(ch, { forceLightbox: true })));
    }
    if (ch.openUrl && /^https?:\/\//i.test(ch.openUrl)) {
      menu.addItem((mi) => mi.setTitle("Open URL in Browser").setIcon("globe").onClick(() => this.openAttachmentOrNoteTarget(ch, { preferExternal: true })));
    } else if (ch.openUrl && /^obsidian:\/\//i.test(ch.openUrl)) {
      menu.addItem((mi) => mi.setTitle("Open in Obsidian (Resolve Vault)").setIcon("file-text").onClick(() => this.openAttachmentOrNoteTarget(ch)));
      menu.addItem((mi) => mi.setTitle("Launch External obsidian:// URI").setIcon("external-link").onClick(() => this.openAttachmentOrNoteTarget(ch, { forceExternal: true })));
    }
    if (ch.selectUri) {
      menu.addItem((mi) => mi.setTitle("Open / Reveal in Zotero").setIcon("arrow-up-right").onClick(() => this.openZoteroTarget(ch.badge && ch.badge.kind === "pdf" ? ch.openUrl : ch.selectUri)));
    }
    menu.addSeparator();
    menu.addItem((mi) => mi.setTitle("Copy Path / Link").setIcon("copy").onClick(async () => {
      await copyTextSafe(ch.vaultPath || ch.openUrl || ch.selectUri || "", getSafeDoc());
      new Notice("Copied.");
    }));
    menu.showAtMouseEvent(ev);
  }
  openCollectionContextMenu(ev, node, libApiPath, onRefresh) {
    if (typeof Menu !== "function" || !node) return;
    const menu = new Menu();
    const bs = this.browserState;
    menu.addItem((mi) => mi.setTitle('Filter to "' + node.name + '"').setIcon("filter").onClick(() => {
      bs.libraryFilter = libApiPath;
      bs.activeCollectionKey = node.key;
      bs.activeVirtualScope = null;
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
    menu.showAtMouseEvent(ev);
  }
  openSearchHitContextMenu(ev, hit, onDone) {
    if (typeof Menu !== "function" || !hit) return;
    const menu = new Menu();
    const keyUp = String(hit.parentKey || "").toUpperCase();
    const noteFile = keyUp ? this.findNoteForZoteroKey(keyUp) : null;
    if (noteFile instanceof TFile) {
      menu.addItem((mi) => mi.setTitle("Open Literature Note (New Tab)").setIcon("file-text").onClick(async () => {
        await this.openFileInObsidianPane(noteFile, "tab");
        if (onDone) onDone();
      }));
      menu.addItem((mi) => mi.setTitle("Split Right").setIcon("split-square-horizontal").onClick(async () => {
        await this.openFileInObsidianPane(noteFile, "split-right");
        if (onDone) onDone();
      }));
      menu.addItem((mi) => mi.setTitle("Split Down (Lower Pane)").setIcon("split-square-vertical").onClick(async () => {
        await this.openFileInObsidianPane(noteFile, "split-down");
        if (onDone) onDone();
      }));
      menu.addItem((mi) => mi.setTitle("New Window").setIcon("external-link").onClick(async () => {
        await this.openFileInObsidianPane(noteFile, "window");
        if (onDone) onDone();
      }));
      menu.addSeparator();
    }
    if (hit.attachmentKey) {
      menu.addItem((mi) => mi.setTitle("Preview PDF Page " + (hit.pageLabel || "1") + " in Lightbox").setIcon("eye").onClick(() => {
        new MediaLightboxModal(this.app, this, {
          mediaKind: "pdf",
          libraryScope: hit.libraryScope || "users/0",
          attachmentKey: hit.attachmentKey,
          title: hit.displayLabel,
          pageLabel: hit.pageLabel || "1",
          zoteroUri: hit.zoteroUri || "",
          selectUri: hit.selectUri || ""
        }).open();
        if (onDone) onDone();
      }));
    }
    menu.addItem((mi) => mi.setTitle("Insert Quote into Active Note").setIcon("quote").onClick(() => {
      this.insertAnnotationQuote(hit);
      if (onDone) onDone();
    }));
    if (hit.zoteroUri) {
      menu.addItem((mi) => mi.setTitle("Open PDF in Zotero Reader").setIcon("arrow-up-right").onClick(() => {
        this.openZoteroTarget(hit.zoteroUri);
        if (onDone) onDone();
      }));
      menu.addItem((mi) => mi.setTitle("Copy Z-Link").setIcon("copy").onClick(async () => {
        await copyTextSafe(hit.zoteroUri, getSafeDoc());
        new Notice("Copied Z-Link.");
      }));
    }
    menu.showAtMouseEvent(ev);
  }
  // ── PDF Binary Resolution & Live Hover-Crop Loupe (loadPdfJs) ──────────
  getDualPdfSourceOptions() {
    const opts = [];
    const vaultPdfs = this.app.vault.getFiles().filter((f) => f.extension.toLowerCase() === "pdf");
    const nonVisualByFolder = /* @__PURE__ */ new Set();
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
        label: "[Vault] " + f.basename,
        authorYear: f.basename,
        author: f.basename,
        year: ""
      });
    }
    const libs = this.getIndexedLibraries();
    for (let i = 0; i < libs.length; i++) {
      const lib = libs[i];
      const byKey = /* @__PURE__ */ new Map();
      const parentHasRegularPdf = /* @__PURE__ */ new Set();
      for (let j = 0; j < (lib.items || []).length; j++) {
        const d = lib.items[j] && lib.items[j].data || lib.items[j] || {};
        if (d.key && d.itemType !== "attachment" && d.itemType !== "annotation") byKey.set(String(d.key).toUpperCase(), d);
        if (d.itemType === "attachment" && String(d.contentType || "").includes("pdf") && d.parentItem && !core.isVisualBookAttachment(d)) {
          parentHasRegularPdf.add(String(d.parentItem).toUpperCase());
        }
      }
      const parentPdfCounts = /* @__PURE__ */ new Map();
      for (let j = 0; j < (lib.items || []).length; j++) {
        const d = lib.items[j] && lib.items[j].data || lib.items[j] || {};
        if (d.itemType === "attachment" && String(d.contentType || "").includes("pdf") && d.key) {
          const parentKey = d.parentItem ? String(d.parentItem).toUpperCase() : "";
          if (parentKey && parentHasRegularPdf.has(parentKey) && core.isVisualBookAttachment(d)) {
            continue;
          }
          if (parentKey) parentPdfCounts.set(parentKey, (parentPdfCounts.get(parentKey) || 0) + 1);
        }
      }
      for (let j = 0; j < (lib.items || []).length; j++) {
        const d = lib.items[j] && lib.items[j].data || lib.items[j] || {};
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
            label: core.formatDualPdfLabel(parent, d, parentKey ? parentPdfCounts.get(parentKey) || 1 : 1),
            authorYear: parent ? core.formatAuthorYear(parent) : d.filename || d.key,
            author: parent ? core.formatCreatorsShort(parent.creators) : d.filename || d.key,
            year: parent ? core.extractYear(parent.date) : ""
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
    const node = tryGetDesktopNode();
    if (node) {
      const storageRoot = this.settings.zoteroStoragePath || discoverZoteroStoragePath();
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
        }
      }
    }
    if (this.settings.useLocalApi) {
      try {
        const url = core.buildLocalApiUrl(ref.libraryScope || "users/0", "items/" + attKey + "/file", null, { port: this.settings.localPort });
        const res = await httpRequest({ url, headers: core.getLocalHeaders() });
        if (res.status === 200 && res.arrayBuffer) return res.arrayBuffer;
      } catch (_err) {
      }
    }
    if (this.settings.useWebApiFallback && this.getApiKey()) {
      try {
        const url = core.buildWebApiUrl(ref.libraryScope || "users/" + this.settings.webUserId, "items/" + attKey + "/file", null);
        const res = await httpRequest({ url, headers: core.getWebHeaders(this.getApiKey()) });
        if (res.status === 200 && res.arrayBuffer) return res.arrayBuffer;
      } catch (_err) {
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
    const pdfjs = await loadPdfJs();
    const doc = await pdfjs.getDocument({ data: arrayBuffer }).promise;
    this.pdfDocCache.set(cacheKey, doc);
    while (this.pdfDocCache.size > PDF_CACHE_MAX) {
      const oldestKey = this.pdfDocCache.keys().next().value;
      const oldDoc = this.pdfDocCache.get(oldestKey);
      this.pdfDocCache.delete(oldestKey);
      if (oldDoc && typeof oldDoc.destroy === "function") {
        try {
          oldDoc.destroy();
        } catch (_err) {
        }
      }
    }
    return doc;
  }
  clearPdfCache() {
    this.pdfDocCache.forEach((doc) => {
      if (doc && typeof doc.destroy === "function") {
        try {
          doc.destroy();
        } catch (_err) {
        }
      }
    });
    this.pdfDocCache.clear();
  }
  async renderPdfCropInto(host, ref) {
    const doc = getSafeDoc(host);
    if (!doc) return;
    try {
      const buf = await this.resolvePdfArrayBuffer(ref);
      if (!buf) {
        host.empty();
        host.createDiv({ cls: "tzs-empty", text: "PDF unavailable locally. Ensure Zotero is running or configure Zotero storage path." });
        return;
      }
      const cacheKey = ref.vaultPath || ref.libraryScope + ":" + ref.attachmentKey;
      const pdfDoc = await this.getOrLoadPdfDoc(cacheKey, buf);
      let posObj = ref.position;
      if (typeof posObj === "string") {
        try {
          posObj = JSON.parse(posObj);
        } catch (_err) {
          posObj = null;
        }
      }
      const pageNum = posObj && Number.isInteger(posObj.pageIndex) ? Math.max(1, Math.min(pdfDoc.numPages, posObj.pageIndex + 1)) : Math.max(1, Math.min(pdfDoc.numPages, parseInt(ref.pageLabel, 10) || 1));
      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1.5 });
      const canvas = doc.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext("2d");
      await page.render({ canvasContext: ctx, viewport }).promise;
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
          const padX = 40;
          const padY = 48;
          const sx = Math.max(0, minX - padX);
          const sy = Math.max(0, minY - padY);
          const sw = Math.min(canvas.width - sx, maxX - minX + padX * 2);
          const sh = Math.min(canvas.height - sy, maxY - minY + padY * 2);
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
      if (this.shouldInvertPdf(doc)) outputEl.addClass("is-dark-pdf");
      host.empty();
      host.appendChild(outputEl);
    } catch (_err) {
      host.empty();
      host.createDiv({ cls: "tzs-empty", text: "Could not render PDF crop preview." });
    }
  }
  async renderFullPdfPageInto(host, ref, pageNum) {
    const doc = getSafeDoc(host);
    if (!doc) return;
    host.empty();
    host.createDiv({ cls: "tzs-muted", text: "Loading page " + pageNum + "\u2026" });
    try {
      const buf = await this.resolvePdfArrayBuffer(ref);
      if (!buf) {
        host.empty();
        host.createDiv({ cls: "tzs-empty", text: "PDF binary not reachable." });
        return;
      }
      const cacheKey = ref.vaultPath || ref.libraryScope + ":" + ref.attachmentKey;
      const pdfDoc = await this.getOrLoadPdfDoc(cacheKey, buf);
      const clamped = Math.max(1, Math.min(pdfDoc.numPages, Number(pageNum) || 1));
      const page = await pdfDoc.getPage(clamped);
      const viewport = page.getViewport({ scale: 1.05 });
      const canvas = doc.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
      canvas.addClass("tzs-dual-canvas");
      if (this.shouldInvertPdf(doc)) canvas.addClass("is-dark-pdf");
      host.empty();
      host.createDiv({ cls: "tzs-muted tzs-dual-page-meta", text: "Page " + clamped + " / " + pdfDoc.numPages });
      host.appendChild(canvas);
    } catch (_err) {
      host.empty();
      host.createDiv({ cls: "tzs-empty", text: "Failed to render PDF page." });
    }
  }
  setupHoverLoupeListeners() {
    if (typeof document !== "undefined") this.bindHoverLoupeOnDoc(document);
  }
  bindHoverLoupeOnDoc(doc) {
    if (!doc || doc._tzsLoupeBound) return;
    doc._tzsLoupeBound = true;
    this.registerDomEvent(doc, "mouseover", (ev) => {
      if (!this.settings.enableHoverLoupe) return;
      const target = ev.target && typeof ev.target.closest === "function" ? ev.target.closest('a[href^="zotero://open-pdf/"]') : null;
      if (!target) return;
      const parsed = core.parseZoteroUri(target.getAttribute("href") || "");
      if (!parsed) return;
      clearTimeout(this._loupeTimer);
      this._loupeTimer = setTimeout(() => this.showLoupe(target, parsed), 280);
    });
    this.registerDomEvent(doc, "mouseout", (ev) => {
      const target = ev.target && typeof ev.target.closest === "function" ? ev.target.closest('a[href^="zotero://open-pdf/"]') : null;
      if (target) this.hideLoupe();
    });
  }
  showLoupe(anchorEl, parsedUri) {
    const doc = getSafeDoc(anchorEl);
    if (!doc || !doc.body) return;
    this.hideLoupe();
    const loupe = doc.createElement("div");
    loupe.addClass("tzs-hover-loupe");
    const head = loupe.createDiv({ cls: "tzs-loupe-head" });
    head.createSpan({ text: "PDF Loupe \xB7 p. " + (parsedUri.page || "1") });
    setObsTip(head, parsedUri.raw);
    const body = loupe.createDiv({ cls: "tzs-loupe-body" });
    body.createDiv({ cls: "tzs-muted", text: "Rendering region\u2026" });
    const rect = anchorEl.getBoundingClientRect();
    loupe.style.left = Math.max(12, Math.min(doc.defaultView.innerWidth - 440, rect.left)) + "px";
    loupe.style.top = (rect.bottom + 8 + 320 > doc.defaultView.innerHeight ? Math.max(12, rect.top - 320) : rect.bottom + 8) + "px";
    doc.body.appendChild(loupe);
    this._loupeEl = loupe;
    const hit = parsedUri.annotation ? this.searchIndex.find((r) => r.annotationKey === parsedUri.annotation) : null;
    this.renderPdfCropInto(body, {
      libraryScope: parsedUri.libraryScope,
      attachmentKey: parsedUri.itemKey,
      pageLabel: parsedUri.page || "1",
      position: hit ? hit.position : null,
      color: hit ? hit.color : "#FFD400"
    });
  }
  hideLoupe() {
    clearTimeout(this._loupeTimer);
    if (this._loupeEl) {
      this._loupeEl.remove();
      this._loupeEl = null;
    }
  }
  // ── Organizational Write-Back Action Bar on Literature Notes ───────────
  removeAllWriteBackBars() {
    const d = getSafeDoc();
    if (!d) return;
    const bars = d.querySelectorAll(".tzs-writeback-bar");
    for (let i = 0; i < bars.length; i++) bars[i].remove();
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
    bar.createSpan({ cls: "tzs-wb-label", text: "Zotero \xB7 " + String(zKey).toUpperCase() });
    const syncB = bar.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn is-primary", text: "\u{1F504} Sync Note" });
    syncB.addEventListener("click", () => this.syncItem(libPath, zKey));
    const openB = bar.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn", text: "Open Zotero" });
    openB.addEventListener("click", () => this.openZoteroTarget(core.buildZoteroUri("select", libPath, zKey)));
    const tagB = bar.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn", text: "+ Tag" });
    tagB.addEventListener("click", () => this.promptAddTag(libPath, zKey));
    const colB = bar.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn", text: "+ Collection" });
    colB.addEventListener("click", () => this.promptAddCollection(libPath, zKey));
    const relB = bar.createEl("button", { cls: "tzs-btn tzs-cc-mini-btn", text: "+ dc:relation" });
    relB.addEventListener("click", () => this.promptAddRelation(libPath, zKey));
  }
  async writeBackItemPatch(libraryScope, itemKey, buildPatchFn, successLabel) {
    if (!this.settings.enableWriteBackRequests) {
      new Notice("Write-back is opt-in. Enable 'Enable Zotero write-back requests' in Zotero Desk settings.");
      return false;
    }
    const keyUp = String(itemKey || "").toUpperCase();
    const canLocal = await this.probeLocalApi();
    const canWeb = !canLocal && this.settings.useWebApiFallback && Boolean(this.getApiKey());
    if (!canLocal && !canWeb) {
      new Notice("No writable Zotero API endpoint available.");
      return false;
    }
    const headers = canLocal ? core.getLocalHeaders() : core.getWebHeaders(this.getApiKey());
    const url = canLocal ? core.buildLocalApiUrl(libraryScope, "items/" + keyUp, null, { port: this.settings.localPort }) : core.buildWebApiUrl(libraryScope, "items/" + keyUp, null);
    const cur = await httpRequest({ url, headers });
    if (cur.status !== 200 || !cur.json) {
      new Notice("Could not fetch item " + keyUp + " before write-back (HTTP " + cur.status + ").");
      return false;
    }
    const data = cur.json.data || cur.json;
    const patch = buildPatchFn(data);
    const patchHeaders = Object.assign({}, headers, { "If-Unmodified-Since-Version": String(cur.json.version || data.version || 0) });
    const res = await httpRequest({
      url,
      method: "PATCH",
      headers: patchHeaders,
      contentType: "application/json",
      body: JSON.stringify(patch)
    });
    if (res.status >= 200 && res.status < 300) {
      new Notice(successLabel);
      return true;
    }
    new Notice("Zotero write-back rejected (HTTP " + res.status + "). Ensure Local API write authorization or Web API key has write permission.");
    return false;
  }
  promptAddTag(libraryScope, itemKey) {
    new TextPromptModal(this.app, {
      heading: "Add Zotero Tag",
      desc: "Adds a tag to " + itemKey + " in " + libraryScope + " (opt-in write-back).",
      placeholder: "e.g. core-reading",
      confirmLabel: "Add Tag",
      onSubmit: (tag) => this.writeBackItemPatch(
        libraryScope,
        itemKey,
        (d) => core.buildTagPatchPayload(d.tags, [tag], []),
        "Added tag '" + tag + "' to " + itemKey
      )
    }).open();
  }
  promptAddCollection(libraryScope, itemKey) {
    const cols = this.getAllIndexedCollections().filter((c) => c.libraryScope === libraryScope);
    new CollectionPickerModal(this.app, cols, (col) => this.writeBackItemPatch(
      libraryScope,
      itemKey,
      (d) => core.buildCollectionPatchPayload(d.collections, col.key, null),
      "Filed " + itemKey + " into " + col.name
    )).open();
  }
  promptAddRelation(libraryScope, itemKey) {
    new TextPromptModal(this.app, {
      heading: "Add Bidirectional dc:relation",
      desc: "Enter the target Zotero itemKey (8 chars) to link bidirectionally with " + itemKey + ".",
      placeholder: "e.g. ABCD1234",
      confirmLabel: "Link Items",
      onSubmit: async (targetKey) => {
        const up = targetKey.trim().toUpperCase();
        await this.linkBidirectionalDcRelation(
          { libraryScope, itemKey },
          { libraryScope, itemKey: up }
        );
      }
    }).open();
  }
  async linkBidirectionalDcRelation(refA, refB) {
    const uriA = core.buildZoteroItemUri(refA.libraryScope, refA.itemKey);
    const uriB = core.buildZoteroItemUri(refB.libraryScope, refB.itemKey);
    const ok1 = await this.writeBackItemPatch(
      refA.libraryScope,
      refA.itemKey,
      (d) => core.buildDcRelationPatchPayload(d.relations, uriB),
      "Linked dc:relation " + refA.itemKey + " -> " + refB.itemKey
    );
    const ok2 = await this.writeBackItemPatch(
      refB.libraryScope,
      refB.itemKey,
      (d) => core.buildDcRelationPatchPayload(d.relations, uriA),
      "Linked dc:relation " + refB.itemKey + " -> " + refA.itemKey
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
      try {
        labels = await doc.getPageLabels();
      } catch (_err) {
        labels = null;
      }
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
        try {
          await doc.destroy();
        } catch (_err) {
        }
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
      date: String((/* @__PURE__ */ new Date()).getFullYear()),
      extra: "Citation Key: " + core.sanitizeFilename(file.basename, 32).toLowerCase().replace(/[^a-z0-9]/g, "")
    };
    syntheticItem["title"] = file.basename;
    const folder = normalizePath(this.settings.literatureFolder || "_Literature_Notes");
    await this.ensureFolder(folder);
    const outPath = normalizePath(folder + "/" + core.sanitizeFilename(file.basename + " (E-Ink)", 95) + ".md");
    const existingFile = this.app.vault.getAbstractFileByPath(outPath);
    const existingText = existingFile instanceof TFile ? await this.app.vault.read(existingFile) : "";
    const merged = core.mergeLiteratureNote(existingText, syntheticItem, normalized, {
      library: "users/0",
      attachmentKey: ""
    }, palette, {
      showSemanticLabels: this.settings.showSemanticLabels
    });
    if (existingFile instanceof TFile) {
      await this.app.vault.modify(existingFile, merged);
      return existingFile;
    }
    return this.app.vault.create(outPath, merged);
  }
  // ── Passive ZotLit + ZotFlow Migration Helpers (Zero Live Coupling) ────
  detectLegacySettingsReadOnly() {
    const plugins = this.app && this.app.plugins && this.app.plugins.plugins || {};
    const zf = plugins["zotflow"] && plugins["zotflow"].settings ? plugins["zotflow"].settings : null;
    const zl = plugins["zotlit"] && plugins["zotlit"].settings ? plugins["zotlit"].settings : null;
    const br = plugins["obsidian-zotlit-zotflow-bridge"] && plugins["obsidian-zotlit-zotflow-bridge"].settings ? plugins["obsidian-zotlit-zotflow-bridge"].settings : null;
    return core.importLegacyPluginSettings(zf, zl, br);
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
};
module.exports = TaxonomyZoteroSyncPlugin;
