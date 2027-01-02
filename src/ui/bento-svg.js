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
      if (typeof svgRoot.removeAttribute === "function") svgRoot.removeAttribute("aria-label");
      const docUrlBase = String((doc && doc.URL) || "").split("#")[0];
      const baseUriBase = String((doc && doc.baseURI) || "").split("#")[0];
      if (
        docUrlBase &&
        baseUriBase &&
        docUrlBase !== baseUriBase &&
        doc &&
        typeof doc.createElementNS === "function" &&
        typeof XMLSerializer === "function" &&
        String(svgMarkup).indexOf("url(#") !== -1
      ) {
        const ns = "http://www.w3.org/2000/svg";
        const wrap = doc.createElementNS(ns, "svg");
        for (const a of ["viewBox", "width", "height", "role", "aria-label", "aria-hidden", "class"]) {
          if (svgRoot.hasAttribute(a)) wrap.setAttribute(a, svgRoot.getAttribute(a));
        }
        const vbRaw = String(svgRoot.getAttribute("viewBox") || "").trim();
        const vb = vbRaw ? vbRaw.split(/[\s,]+/) : ["0", "0", svgRoot.getAttribute("width") || "76", svgRoot.getAttribute("height") || "46"];
        const img = doc.createElementNS(ns, "image");
        img.setAttribute("x", vb[0] || "0");
        img.setAttribute("y", vb[1] || "0");
        img.setAttribute("width", vb[2] || "100%");
        img.setAttribute("height", vb[3] || "100%");
        img.setAttribute("href", "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(svgRoot)));
        wrap.appendChild(img);
        host.appendChild(wrap);
        return;
      }
      host.appendChild(doc.importNode(svgRoot, true));
    }
  } catch (_err) {
    // Graceful fallback if SVG parsing fails in constrained environments.
  }
}

/**
 * Canonical 76x46 Zotero Brand Crimson Red Bento SVG logo (#cc2936 -> #991b1b)
 * matching 00_ASSTROLE_SUITE_BENTO_UI_DESIGN_SYSTEM.md.
 */
let _svgUid = 0;

function renderSyncLogoBentoSVG(theme) {
  const isLight = theme === "light";
  const bg = isLight ? "#f8fafc" : "#0b101b";
  const cell = isLight ? "#ffffff" : "#111827";
  const stroke = isLight ? "#cbd5e1" : "#24324a";
  const muted = isLight ? "#64748b" : "#94a3b8";
  const acc = isLight ? "#b91c1c" : "#cc2936";
  const ok = isLight ? "#059669" : "#34d399";
  const sky = isLight ? "#0284c7" : "#38bdf8";
  const uid = ++_svgUid;
  const gradId = "tzs-logo-hub-" + (isLight ? "light" : "dark") + "-" + uid;

  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 76 46" width="76" height="46" role="img" aria-label="Zotero Desk logo">',
    '<defs><linearGradient id="' + gradId + '" x1="0" y1="0" x2="1" y2="1">',
    '<stop offset="0" stop-color="#cc2936"/><stop offset="1" stop-color="#991b1b"/>',
    "</linearGradient></defs>",
    '<rect x="0.5" y="0.5" width="75" height="45" rx="10" fill="' + bg + '" stroke="' + stroke + '" stroke-width="1"/>',
    '<rect x="5" y="5" width="28" height="36" rx="7" fill="url(#' + gradId + ')"/>',
    // Crisp translucent Z glyph centered inside hub tile
    '<path d="M12.5 15.5 H25.5 L12.5 30.5 H25.5" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
    '<circle cx="12.5" cy="15.5" r="1.8" fill="#ffffff" opacity="0.9"/>',
    '<circle cx="25.5" cy="30.5" r="1.8" fill="#ffffff" opacity="0.9"/>',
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
    "</svg>",
  ].join("");
}

/**
 * Pure-vector 144x56 accented tab illustrations matching active dark/light theme.
 */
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
  const uid = ++_svgUid;
  const gId = "tzs-bn-" + String(tabId || "sync") + "-" + (isLight ? "l" : "d") + "-" + uid;

  const defs = '<defs><linearGradient id="' + gId + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#cc2936"/><stop offset="1" stop-color="#991b1b"/></linearGradient></defs>';
  const frame = '<rect x="0.5" y="0.5" width="143" height="55" rx="9" fill="' + bg + '" stroke="' + stroke + '"/>';

  if (tabId === "search") {
    return [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 56" width="144" height="56" role="img" aria-label="Search and PDF loupe banner">',
      defs, frame,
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
      "</svg>",
    ].join("");
  }

  if (tabId === "dual-pdf") {
    return [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 56" width="144" height="56" role="img" aria-label="Dual-PDF dialectical split banner">',
      defs, frame,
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
      "</svg>",
    ].join("");
  }

  if (tabId === "eink") {
    return [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 56" width="144" height="56" role="img" aria-label="E-Ink tablet import banner">',
      defs, frame,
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
      "</svg>",
    ].join("");
  }

  if (tabId === "hygiene") {
    const teal = isLight ? "#0d9488" : "#14b8a6";
    return [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 56" width="144" height="56" role="img" aria-label="Library Sentinel hygiene audit banner">',
      defs, frame,
      '<path d="M28 10 L44 16 V28 C44 37.5 36.8 43.2 28 46.5 C19.2 43.2 12 37.5 12 28 V16 Z" fill="' + card + '" stroke="' + teal + '" stroke-width="1.6"/>',
      '<path d="M21 28.5 L26 33.5 L35.5 22.5" fill="none" stroke="' + ok + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
      '<rect x="54" y="10" width="80" height="10" rx="3.5" fill="' + card + '" stroke="' + teal + '" stroke-opacity="0.58"/>',
      '<rect x="60" y="13.7" width="44" height="2.6" rx="1.3" fill="' + muted + '" opacity="0.78"/>',
      '<circle cx="125" cy="15" r="2.4" fill="' + ok + '"/>',
      '<rect x="54" y="23" width="80" height="10" rx="3.5" fill="' + card + '" stroke="' + amber + '" stroke-opacity="0.58"/>',
      '<rect x="60" y="26.7" width="38" height="2.6" rx="1.3" fill="' + amber + '" opacity="0.78"/>',
      '<circle cx="125" cy="28" r="2.4" fill="' + amber + '"/>',
      '<rect x="54" y="36" width="80" height="10" rx="3.5" fill="' + card + '" stroke="' + sky + '" stroke-opacity="0.58"/>',
      '<rect x="60" y="39.7" width="50" height="2.6" rx="1.3" fill="' + sky + '" opacity="0.75"/>',
      '<circle cx="125" cy="41" r="2.4" fill="' + teal + '"/>',
      "</svg>",
    ].join("");
  }

  if (tabId === "frontier" || tabId === "discovery" || tabId === "openalex") {
    const teal = isLight ? "#0f766e" : "#2dd4bf";
    return [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 56" width="144" height="56" role="img" aria-label="OpenAlex discovery and citation snowballing banner">',
      defs, frame,
      '<circle cx="28" cy="28" r="17" fill="' + card + '" stroke="' + teal + '" stroke-width="1.5"/>',
      '<circle cx="28" cy="28" r="10.5" fill="none" stroke="' + teal + '" stroke-opacity="0.35" stroke-dasharray="2.5 2"/>',
      '<path d="M28 28 L39.5 17.5 A16 16 0 0 1 44 28 Z" fill="' + teal + '" fill-opacity="0.22"/>',
      '<line x1="28" y1="28" x2="39.5" y2="17.5" stroke="' + ok + '" stroke-width="1.7" stroke-linecap="round"/>',
      '<circle cx="28" cy="28" r="2.3" fill="' + teal + '"/>',
      '<circle cx="35.5" cy="21" r="2.1" fill="' + ok + '"/>',
      '<circle cx="21.5" cy="22.5" r="1.8" fill="' + sky + '"/>',
      '<circle cx="32.5" cy="34.5" r="1.8" fill="' + violet + '"/>',
      '<path d="M46 21 C52 21 53 15 59 15 M46 28 L59 28 M46 35 C52 35 53 41 59 41" fill="none" stroke="' + teal + '" stroke-width="1.35" stroke-linecap="round"/>',
      '<rect x="60" y="9.5" width="74" height="10.5" rx="3.5" fill="' + card + '" stroke="' + ok + '" stroke-opacity="0.62"/>',
      '<rect x="66" y="13.5" width="42" height="2.5" rx="1.25" fill="' + ok + '" opacity="0.82"/>',
      '<circle cx="125.5" cy="14.75" r="2.3" fill="' + ok + '"/>',
      '<rect x="60" y="22.75" width="74" height="10.5" rx="3.5" fill="' + card + '" stroke="' + sky + '" stroke-opacity="0.62"/>',
      '<rect x="66" y="26.75" width="48" height="2.5" rx="1.25" fill="' + sky + '" opacity="0.78"/>',
      '<circle cx="125.5" cy="28" r="2.3" fill="' + sky + '"/>',
      '<rect x="60" y="36" width="74" height="10.5" rx="3.5" fill="' + card + '" stroke="' + violet + '" stroke-opacity="0.62"/>',
      '<rect x="66" y="40" width="36" height="2.5" rx="1.25" fill="' + violet + '" opacity="0.78"/>',
      '<circle cx="125.5" cy="41.25" r="2.3" fill="' + teal + '"/>',
      "</svg>",
    ].join("");
  }

  if (tabId === "chaser" || tabId === "citation-chaser") {
    const teal = isLight ? "#0d9488" : "#14b8a6";
    return [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 56" width="144" height="56" role="img" aria-label="Citation and bibliography chaser banner">',
      defs, frame,
      // Left source manuscript / PDF bibliography page
      '<rect x="10" y="8.5" width="33" height="39" rx="5" fill="' + card + '" stroke="' + violet + '" stroke-width="1.4"/>',
      '<rect x="14.5" y="13.5" width="16" height="2.8" rx="1.4" fill="' + violet + '" opacity="0.88"/>',
      '<rect x="14.5" y="19.5" width="24" height="2.3" rx="1.15" fill="' + muted + '" opacity="0.72"/>',
      '<rect x="14.5" y="24" width="21" height="2.3" rx="1.15" fill="' + sky + '" opacity="0.82"/>',
      '<rect x="14.5" y="28.5" width="23" height="2.3" rx="1.15" fill="' + muted + '" opacity="0.68"/>',
      '<rect x="14.5" y="33" width="19" height="2.3" rx="1.15" fill="' + ok + '" opacity="0.82"/>',
      '<circle cx="35.5" cy="40.5" r="4.2" fill="' + bg + '" stroke="' + teal + '" stroke-width="1.35"/>',
      '<line x1="38.5" y1="43.5" x2="41.2" y2="46.2" stroke="' + teal + '" stroke-width="1.45" stroke-linecap="round"/>',
      // Center offline matcher + verification conduits
      '<path d="M43 21 C50.5 21 51.5 14.75 59 14.75 M43 28 L59 28 M43 35 C50.5 35 51.5 41.25 59 41.25" fill="none" stroke="' + teal + '" stroke-width="1.35" stroke-linecap="round"/>',
      '<circle cx="51" cy="28" r="2.2" fill="' + teal + '"/>',
      // Right 3 parsed & matched bibliography cards
      '<rect x="60" y="9.5" width="74" height="10.5" rx="3.5" fill="' + card + '" stroke="' + ok + '" stroke-opacity="0.66"/>',
      '<path d="M65.2 14.8 L67.1 16.7 L70.4 13.1" fill="none" stroke="' + ok + '" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>',
      '<rect x="74" y="13.5" width="39" height="2.5" rx="1.25" fill="' + ok + '" opacity="0.84"/>',
      '<circle cx="125.5" cy="14.75" r="2.3" fill="' + ok + '"/>',
      '<rect x="60" y="22.75" width="74" height="10.5" rx="3.5" fill="' + card + '" stroke="' + sky + '" stroke-opacity="0.62"/>',
      '<rect x="66" y="26.75" width="47" height="2.5" rx="1.25" fill="' + sky + '" opacity="0.8"/>',
      '<circle cx="125.5" cy="28" r="2.3" fill="' + sky + '"/>',
      '<rect x="60" y="36" width="74" height="10.5" rx="3.5" fill="' + card + '" stroke="' + violet + '" stroke-opacity="0.62"/>',
      '<rect x="66" y="40" width="41" height="2.5" rx="1.25" fill="' + violet + '" opacity="0.8"/>',
      '<circle cx="125.5" cy="41.25" r="2.3" fill="' + violet + '"/>',
      "</svg>",
    ].join("");
  }

  if (tabId === "migration") {
    return [
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 56" width="144" height="56" role="img" aria-label="Non-destructive legacy migration banner">',
      defs, frame,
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
      "</svg>",
    ].join("");
  }

  // Default: Sync & Libraries banner
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 56" width="144" height="56" role="img" aria-label="Zotero Local API sync banner">',
    defs, frame,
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
    "</svg>",
  ].join("");
}

function renderAporiaAtelierEmblemSVG(theme, size) {
  const isLight = theme === "light";
  const sz = Number(size) || 16;
  const ring = isLight ? "#4F46E5" : "#6366F1";
  const spark = isLight ? "#7C3AED" : "#A78BFA";
  const apex = isLight ? "#6D28D9" : "#8B5CF6";
  const bar = isLight ? "#5B21B6" : "#7C3AED";
  const nodeStroke = isLight ? "#DDD6FE" : "#C4B5FD";
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="' + sz + '" height="' + sz + '" role="img" aria-label="Aporia Atelier">',
    '<path d="M 19.8 4.2 A 11.4 11.4 0 1 0 23.8 8.2" fill="none" stroke="' + ring + '" stroke-width="1.75" stroke-linecap="round"/>',
    '<circle cx="22.3" cy="5.7" r="1.5" fill="' + spark + '"/>',
    '<path d="M 8.6 20.4 L 14 7.0 L 19.4 20.4" fill="none" stroke="' + apex + '" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"/>',
    '<line x1="10.6" y1="15.8" x2="17.4" y2="15.8" stroke="' + bar + '" stroke-width="1.45" stroke-linecap="round"/>',
    '<circle cx="14" cy="15.8" r="1.75" fill="' + bar + '" stroke="' + nodeStroke + '" stroke-width="0.9"/>',
    "</svg>",
  ].join("");
}

function renderSentinelLogoBentoSVG(theme) {
  const isLight = theme === "light";
  const bg = isLight ? "#f8fafc" : "#0b101b";
  const cell = isLight ? "#ffffff" : "#111827";
  const stroke = isLight ? "#cbd5e1" : "#24324a";
  const muted = isLight ? "#64748b" : "#94a3b8";
  const teal = isLight ? "#0d9488" : "#14b8a6";
  const ok = isLight ? "#059669" : "#34d399";
  const amber = isLight ? "#d97706" : "#fbbf24";
  const sky = isLight ? "#0284c7" : "#38bdf8";
  const uid = ++_svgUid;
  const gradId = "tzs-sent-grad-" + (isLight ? "light" : "dark") + "-" + uid;
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 76 46" width="76" height="46" role="img" aria-label="Library Sentinel logo">',
    '<defs><linearGradient id="' + gradId + '" x1="0" y1="0" x2="1" y2="1">',
    '<stop offset="0" stop-color="#14b8a6"/><stop offset="1" stop-color="#059669"/>',
    "</linearGradient></defs>",
    '<rect x="0.5" y="0.5" width="75" height="45" rx="10" fill="' + bg + '" stroke="' + stroke + '" stroke-width="1"/>',
    '<rect x="5" y="5" width="28" height="36" rx="7" fill="url(#' + gradId + ')"/>',
    '<path d="M19 13 L27.5 16.2 V22.5 C27.5 27.8 23.9 31.4 19 33 C14.1 31.4 10.5 27.8 10.5 22.5 V16.2 Z" fill="none" stroke="#ffffff" stroke-width="1.9" stroke-linejoin="round"/>',
    '<path d="M15 22.8 L17.8 25.6 L23.2 19.8" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    '<path d="M33 15.5 C36.5 15.5 36.5 11.5 40 11.5 M33 23 L40 23 M33 30.5 C36.5 30.5 36.5 34.5 40 34.5" fill="none" stroke="' + teal + '" stroke-width="1.25" stroke-linecap="round" opacity="0.86"/>',
    '<circle cx="36.2" cy="23" r="1.4" fill="' + teal + '"/>',
    '<rect x="40" y="5" width="31" height="10.5" rx="3.5" fill="' + cell + '" stroke="' + teal + '" stroke-opacity="0.58"/>',
    '<rect x="43.5" y="9" width="16.5" height="2.6" rx="1.3" fill="' + muted + '" opacity="0.72"/>',
    '<circle cx="65.8" cy="10.25" r="2.2" fill="' + ok + '"/>',
    '<rect x="40" y="17.75" width="31" height="10.5" rx="3.5" fill="' + cell + '" stroke="' + amber + '" stroke-opacity="0.58"/>',
    '<rect x="43.5" y="21.75" width="14.5" height="2.6" rx="1.3" fill="' + amber + '" opacity="0.8"/>',
    '<circle cx="65.8" cy="23" r="2.2" fill="' + amber + '"/>',
    '<rect x="40" y="30.5" width="31" height="10.5" rx="3.5" fill="' + cell + '" stroke="' + sky + '" stroke-opacity="0.58"/>',
    '<rect x="43.5" y="34.5" width="18" height="2.6" rx="1.3" fill="' + sky + '" opacity="0.75"/>',
    '<circle cx="65.8" cy="35.75" r="2.2" fill="' + teal + '"/>',
    "</svg>",
  ].join("");
}

function renderSyncSettingsBentoSVG(theme, status) {
  const isLight = theme === "light";
  const st = status || {};
  const localOnline = Boolean(st.localOnline);
  const wbOnline = Boolean(st.writeBridgeOnline);
  const autoOn = st.autoSyncOn !== false;
  const litOn = st.litNoteSyncOn !== false;
  const pending = Math.max(0, Number(st.pendingCount) || 0);
  const errorCount = Math.max(0, Number(st.errorCount) || 0);
  const queued = st.queuedCount !== undefined ? Math.max(0, Number(st.queuedCount) || 0) : Math.max(0, pending - errorCount);
  const bg = isLight ? "#f8fafc" : "#0b101b";
  const card = isLight ? "#ffffff" : "#111827";
  const stroke = isLight ? "#cbd5e1" : "#24324a";
  const txt = isLight ? "#0f172a" : "#f8fafc";
  const muted = isLight ? "#475569" : "#94a3b8";
  const ok = isLight ? "#059669" : "#34d399";
  const warn = isLight ? "#d97706" : "#fbbf24";
  const crimson = isLight ? "#b91c1c" : "#f87171";
  const violet = isLight ? "#6d28d9" : "#a78bfa";
  const sky = isLight ? "#0284c7" : "#38bdf8";
  const uid = ++_svgUid;
  const gObs = "tzs-ss-obs-" + uid;
  const gZot = "tzs-ss-zot-" + uid;
  const portNum = Number(st.localPort) || 23119;
  const bridgeCol = wbOnline ? ok : (localOnline ? warn : crimson);
  const bridgeLabel = wbOnline ? ("LOCAL BRIDGE :" + portNum) : (localOnline ? ("READ-ONLY :" + portNum) : "OFFLINE · QUEUED");
  const queueCol = errorCount > 0 ? crimson : (queued > 0 ? warn : ok);
  const queueLabel = errorCount > 0
    ? (errorCount + " ERROR" + (errorCount === 1 ? "" : "S"))
    : (queued > 0 ? (queued + " QUEUED") : "ALL SYNCED");

  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 104" width="100%" height="104" role="img" aria-label="Zotero Desk 2-Way Auto-Sync Architecture">',
    "<defs>",
    '<linearGradient id="' + gObs + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#7c3aed"/><stop offset="100%" stop-color="#4f46e5"/></linearGradient>',
    '<linearGradient id="' + gZot + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#cc2936"/><stop offset="100%" stop-color="#991b1b"/></linearGradient>',
    "</defs>",
    '<rect x="1" y="1" width="638" height="102" rx="11" fill="' + bg + '" stroke="' + stroke + '"/>',
    // Left tile: Obsidian Vault
    '<rect x="14" y="14" width="186" height="76" rx="9" fill="' + card + '" stroke="' + violet + '" stroke-opacity="0.58"/>',
    '<rect x="24" y="24" width="32" height="32" rx="7" fill="url(#' + gObs + ')"/>',
    '<path d="M40 31 L48 39 L40 49 L32 39 Z" fill="none" stroke="#ffffff" stroke-width="1.9" stroke-linejoin="round"/>',
    '<text x="64" y="36" fill="' + txt + '" font-size="12" font-weight="700" font-family="Inter,system-ui,sans-serif">Obsidian Vault</text>',
    '<text x="64" y="51" fill="' + muted + '" font-size="10" font-family="Inter,system-ui,sans-serif">PDF Reader · Notes · Assets</text>',
    '<rect x="24" y="65" width="74" height="16" rx="8" fill="' + (autoOn ? ok : muted) + '" fill-opacity="0.16" stroke="' + (autoOn ? ok : muted) + '" stroke-opacity="0.55"/>',
    '<text x="61" y="76" text-anchor="middle" fill="' + (autoOn ? ok : muted) + '" font-size="8.8" font-weight="700" font-family="ui-monospace,monospace">' + (autoOn ? "AUTO ON" : "MANUAL") + "</text>",
    '<rect x="104" y="65" width="86" height="16" rx="8" fill="' + (litOn ? sky : muted) + '" fill-opacity="0.16" stroke="' + (litOn ? sky : muted) + '" stroke-opacity="0.55"/>',
    '<text x="147" y="76" text-anchor="middle" fill="' + (litOn ? sky : muted) + '" font-size="8.8" font-weight="700" font-family="ui-monospace,monospace">' + (litOn ? "LIT SYNC ON" : "LIT OPT-OUT") + "</text>",
    // Bidirectional conduits left <-> center
    '<path d="M200 40 L234 40 M228 35 L234 40 L228 45" fill="none" stroke="' + sky + '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
    '<path d="M234 64 L200 64 M206 59 L200 64 L206 69" fill="none" stroke="' + ok + '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
    // Center tile: 2-Way Bridge Hub
    '<rect x="236" y="14" width="168" height="76" rx="9" fill="' + card + '" stroke="' + bridgeCol + '" stroke-opacity="0.72"/>',
    '<circle cx="252" cy="31" r="4" fill="' + bridgeCol + '"/>',
    '<text x="262" y="34.5" fill="' + bridgeCol + '" font-size="9.5" font-weight="800" font-family="ui-monospace,monospace">' + bridgeLabel + "</text>",
    '<text x="320" y="53" text-anchor="middle" fill="' + txt + '" font-size="11.5" font-weight="700" font-family="Inter,system-ui,sans-serif">2-Way Sync Engine</text>',
    '<rect x="266" y="63" width="108" height="17" rx="8.5" fill="' + queueCol + '" fill-opacity="0.16" stroke="' + queueCol + '" stroke-opacity="0.6"/>',
    '<text x="320" y="74.5" text-anchor="middle" fill="' + queueCol + '" font-size="9" font-weight="700" font-family="ui-monospace,monospace">' + queueLabel + "</text>",
    // Bidirectional conduits center <-> right
    '<path d="M404 40 L438 40 M432 35 L438 40 L432 45" fill="none" stroke="' + sky + '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
    '<path d="M438 64 L404 64 M410 59 L404 64 L410 69" fill="none" stroke="' + ok + '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
    // Right tile: Zotero 7-11
    '<rect x="440" y="14" width="186" height="76" rx="9" fill="' + card + '" stroke="' + crimson + '" stroke-opacity="0.58"/>',
    '<rect x="450" y="24" width="32" height="32" rx="7" fill="url(#' + gZot + ')"/>',
    '<path d="M459 33 H473 L459 47 H473" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>',
    '<text x="490" y="36" fill="' + txt + '" font-size="12" font-weight="700" font-family="Inter,system-ui,sans-serif">Zotero 7–11 DB</text>',
    '<text x="490" y="51" fill="' + muted + '" font-size="10" font-family="Inter,system-ui,sans-serif">Personal &amp; Group Libraries</text>',
    '<circle cx="458" cy="73" r="3" fill="#FFD400"/>',
    '<circle cx="468" cy="73" r="3" fill="#F19837"/>',
    '<circle cx="478" cy="73" r="3" fill="#FF6666"/>',
    '<circle cx="488" cy="73" r="3" fill="#5FB236"/>',
    '<circle cx="498" cy="73" r="3" fill="#2EA8E5"/>',
    '<circle cx="508" cy="73" r="3" fill="#9956BE"/>',
    '<text x="520" y="76" fill="' + muted + '" font-size="9.2" font-family="ui-monospace,monospace">9-Slot + Sync Zone</text>',
    "</svg>",
  ].join("");
}

module.exports = {
  getUiTheme,
  mountSvg,
  renderSyncLogoBentoSVG,
  renderSentinelLogoBentoSVG,
  renderSyncSettingsBentoSVG,
  renderSyncArchitectureSvg: renderSyncSettingsBentoSVG,
  renderTabBannerSVG,
  renderAporiaAtelierEmblemSVG,
};
