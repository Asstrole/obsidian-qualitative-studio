# Contributing to Qualitative Studio

Thank you for contributing to **Qualitative Studio** (Layer 1.5 · Plain-Markdown CAQDAS Workbench of the **Aporia Atelier** Scholarly Research Suite).

## Reporting Bugs & Feature Suggestions

- **Recommended (1-Click Scrubbed Diagnostics):** Press **`F4`** (or click the emerald Stethoscope **Suite Doctor** / **`BETA`** header button) inside Obsidian or Zotero to run `$0.00` offline diagnostics, optionally attach `160+`/`110+`-selector privacy-blurred screenshots via **Capture Cart 2.0** (pasted/attached images display an explicit **`⚠️ Unredacted`** badge until scrubbed in 1 click via batch **`✨ Smart Black-out (N)`**), and click **`↗ Open Pre-Filled on GitHub`**. Suite Doctor automatically strips API keys, filesystem paths, emails, library IDs, and note prose.
- **Manual GitHub Issue:** Include your OS, Obsidian or Zotero version, plugin version, and minimal anonymized steps to reproduce (never paste API keys, real participant names, or private manuscript prose).

## Local Development & Verification

```bash
git clone https://github.com/Asstrole/obsidian-qualitative-studio.git
cd obsidian-qualitative-studio
npm install
npm run check
npm run build
npm test
```

## Architecture & Quality Guidelines

- Keep `src/core/qda-core.js`, `src/core/qdpx-core.js`, and shared `src/core/irb-shield-core.js` (`5`-way `cmp -s`) pure JavaScript (`isDesktopOnly: false`, zero Node built-ins, zero regex lookbehinds).
- Always enforce dry-run diff confirmation and live vault re-reads before executing Rename, Merge, or Split codebook refactorings, strictly skipping YAML frontmatter (outside `qs_codes`), fenced code blocks, and inline code.
- Keep `_IRB_Key_Local_Only/pseudonyms.json` fail-closed across all `.qdpx`, `.qdc`, `.csv`, and Triangulation exports.
- **Shared Module Byte-Parity (`cmp -s`):** Shared pure-JS cores and cross-app `pipeline-guide-*` modules across the 16-repository Aporia Atelier suite must remain byte-identical across every consuming repository and pass all unit tests + Zero-PII checks before opening a pull request.

## Pull Requests

1. Fork the repository and create a focused branch from `main`.
2. Add or update unit tests using synthetic, zero-PII fixtures for any behavioral change.
3. Verify all build, test, and privacy checks above pass with zero errors before submitting your pull request.
