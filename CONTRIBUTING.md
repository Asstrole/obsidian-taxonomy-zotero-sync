# Contributing to Zotero Desk

Thank you for contributing to **Zotero Desk** (Layer 0 · Library & 2-Way Sync of the **Aporia Atelier** Scholarly Research Suite).

## Reporting Bugs & Feature Suggestions

- **Recommended (1-Click Scrubbed Diagnostics):** Press **`F4`** (or click the emerald Stethoscope **Suite Doctor** / **`BETA`** header button) inside Obsidian or Zotero to run `$0.00` offline diagnostics, optionally attach `160+`/`110+`-selector privacy-blurred screenshots via **Capture Cart 2.0** (pasted/attached images display an explicit **`⚠️ Unredacted`** badge until scrubbed in 1 click via batch **`✨ Smart Black-out (N)`**), and click **`↗ Open Pre-Filled on GitHub`**. Suite Doctor automatically strips API keys, filesystem paths, emails, library IDs, and note prose.
- **Manual GitHub Issue:** Include your OS, Obsidian or Zotero version, plugin version, and minimal anonymized steps to reproduce (never paste API keys, real participant names, or private manuscript prose).

## Local Development & Verification

```bash
git clone https://github.com/Asstrole/obsidian-taxonomy-zotero-sync.git
cd obsidian-taxonomy-zotero-sync
npm install
npm run check
npm run build
npm test
npm run pii
```

## Architecture & Quality Guidelines

- Keep `src/core/zotero-sync-core.js` and `src/core/sentinel-core.js` (`cmp -s` with `zotero-library-sentinel`) & `src/core/template-core.js` (`cmp -s` with `zotero-taxonomy-notetaker`) strictly pure JavaScript: zero DOM calls, zero Node built-ins, zero network globals, and zero regex lookbehinds (iOS Safari `< 16.4` safe).
- Route all HTTP requests through Obsidian `requestUrl` (never bare `fetch()`).
- Keep all DOM mounting XSS-safe (zero raw `innerHTML`) and multi-window popout-safe via `ownerDocument` / `openModalInHostDoc`.
- Preserve the internal plugin ID `taxonomy-zotero-sync` while displaying **Zotero Desk** across user-facing headings and menus.
- **Shared Module Byte-Parity (`cmp -s`):** Shared pure-JS cores and cross-app `pipeline-guide-*` modules across the 18-repository Aporia Atelier suite must remain byte-identical across every consuming repository and pass all unit tests + Zero-PII checks before opening a pull request.

## Pull Requests

1. Fork the repository and create a focused branch from `main`.
2. Add or update unit tests using synthetic, zero-PII fixtures for any behavioral change.
3. Verify all build, test, and privacy checks above pass with zero errors before submitting your pull request.
