# Contributing to Taxonomy Zotero Sync

Thanks for helping improve **Taxonomy Zotero Sync** (Layer 0 of the Asstrole Researcher Suite).

## Local Development

```bash
npm install
npm run check
npm run build
npm test
```

## Architecture & Store Hygiene

- Keep `src/core/zotero-sync-core.js` strictly pure JS: zero DOM calls, zero Node built-ins, zero network globals, and zero regex lookbehinds (iOS Safari `< 16.4` safe).
- Route all HTTP requests through Obsidian `requestUrl`.
- Keep all DOM mounting safe (zero raw HTML string injection) and pop-out safe via `ownerDocument` / `activeDocument`.
- Mount all inline SVGs via `DOMParser` and `ownerDocument.importNode`.
- Keep `styles.css` free of `!` overrides and adhere to the Asstrole Suite Bento Design System.
- Use `Asstrole` privacy conventions: never commit local paths, API keys, or personal metadata. Run `npm run pii` before submitting a pull request.
