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
    // Graceful fallback if SVG parsing fails in constrained environments.
  }
}

/**
 * Canonical 76x46 Zotero Brand Crimson Red Bento SVG logo (#cc2936 -> #991b1b)
 * matching 00_ASSTROLE_SUITE_BENTO_UI_DESIGN_SYSTEM.md.
 */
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
  const gId = "tzs-bn-" + String(tabId || "sync") + "-" + (isLight ? "l" : "d");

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

module.exports = {
  getUiTheme,
  mountSvg,
  renderSyncLogoBentoSVG,
  renderTabBannerSVG,
};
