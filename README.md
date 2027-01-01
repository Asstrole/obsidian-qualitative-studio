<div align="center">

<img src="docs/aporia-atelier-pill.svg" width="308" alt="Aporia Atelier">
<br>
<img src="docs/aporia-atelier-orb.svg" width="140" alt="Aporia Atelier Emblem (Beta)">
<br>
<img src="docs/release-date-badge.svg" height="26" alt="Public Beta · Zotero 7–11 &amp; Obsidian">

<h1>Qualitative Studio</h1>

<img src="docs/layer-badge.svg" height="26" alt="L1.5 · CAQDAS">

<p><strong>Layer 1.5 · CAQDAS Workbench Suite Plugin for Aporia Atelier</strong><br>
<sub>Obsidian (Desktop &amp; Mobile) · <code>v1.3.12</code> · Local-First · Verbatim-Grounded · Companion: <a href="https://github.com/Asstrole/zotero-qualitative-studio">Zotero 7–11 Edition</a></sub></p>

<p><sub><a href="https://github.com/Asstrole/obsidian-taxonomy-zotero-sync">L0 · Zotero Desk</a> · <a href="https://github.com/Asstrole/zotero-library-sentinel">L0 · Sentinel</a> · <a href="https://github.com/Asstrole/obsidian-taxonomy-notetaker">L1 · Note-Taker</a> · <strong>L1.5 · Qualitative</strong> · <a href="https://github.com/Asstrole/obsidian-taxonomy-triage">L2 · Triage</a> · <a href="https://github.com/Asstrole/obsidian-taxonomy-constellation">L3 · Constellation</a> · <a href="https://github.com/Asstrole/obsidian-evidence-loom">L3.5 · Loom</a> · <a href="https://github.com/Asstrole/obsidian-citation-provenance">L4 · Provenance</a> · <a href="https://github.com/Asstrole/obsidian-atelier-organon">L5 · Organon</a> · <a href="https://github.com/Asstrole/obsidian-vault-fleet-sync">Fleet Sync</a> · <a href="https://github.com/Asstrole/aporia-atelier-mcp">MCP</a></sub></p>

<p><sub><strong>Jump to:</strong> <a href="#whats-new-in-v1312">What's New</a> · <a href="#installation">Install</a> · <a href="#interactive-000-playable-media--codebook-demo">60s Demo &amp; Quick Start</a> · <a href="#features">Features</a> · <a href="#privacy--offline-disclosure">Privacy &amp; Security</a> · <a href="TESTING.md">Testing &amp; Status</a> · <a href="#citing-in-academic-work-apa-7th--bibtex">Cite (APA 7)</a> · <a href="CHANGELOG.md">Changelog</a></sub></p>

</div>

<!-- AA_BETA_CALLOUTS_START -->
<table>
  <tr>
    <td width="86" align="center" valign="middle"><img src="docs/bento-beta-alert.svg" width="72" alt="Beta Alert"></td>
    <td valign="middle"><strong>ALERT:</strong> This software is in <strong>Public Beta</strong>. Core workflows are feature-complete and heavily tested, though rough edges may remain: back up your vault and Zotero library first, and press <code>F4</code> (<strong>Organon Suite Doctor</strong>) or use the built-in reporting tools to file PII-scrubbed feedback effortlessly.</td>
  </tr>
  <tr>
    <td width="86" align="center" valign="middle"><img src="docs/bento-suite-install.svg" width="72" alt="Suite Quick Install"></td>
    <td valign="middle"><strong>NOTE:</strong> Bootstrap <strong>Vault Fleet Sync</strong> or <strong>Taxonomy Triage</strong> via <strong>BRAT</strong> (or a GitHub Release <code>.xpi</code> / <code>.zip</code>), then copy companion BRAT slugs in 1 click (or download Zotero <code>.xpi</code> releases) from <strong>Vault Fleet Sync</strong> or <strong>Taxonomy Triage&#39;s Command Center (Cockpit Tab)</strong>. Suggestions and feedback are encouraged for future updates.</td>
  </tr>
</table>
<!-- AA_BETA_CALLOUTS_END -->

**Qualitative Studio** is a standalone, 100% offline, plain-Markdown CAQDAS plugin for Obsidian (`isDesktopOnly: false`). Every code, highlight, memo, and timestamped transcript stays inside readable vault Markdown files — zero proprietary databases, zero cloud lock-in, and full bidirectional **REFI-QDA (`.qdpx` / `.qdc`)** interoperability with NVivo, ATLAS.ti, MAXQDA, and Taguette.

![Playable 24s Waveform Demo, Draggable Bento Co-Occurrence Grid & Lossless REFI-QDA](docs/qualitative-waveform-bento-demo.gif)

![Qualitative Studio Workspace Preview](docs/qualitative-studio-preview.svg)

![Qualitative Studio Architecture](docs/qualitative-studio-architecture.svg)

![IRB Pseudonymization Shield, Lincoln & Guba Reflexive Sankey & Empirical x Literature Triangulation](docs/irb-sankey-triangulation.svg)

### What's New in v1.3.12

- **Illuminated Fuchsia Avionics Active Workspace Channel Tabs:** Upgraded `.qs-tab-btn.is-active` across all 6 CAQDAS workspace tabs with a `2.5px` glowing Fuchsia bottom rail, stage-tinted top/side rim, vertical gradient illumination, and high-contrast typography.
- **Slim Avionics Sidebar Accordion Sync & Native Top-Tab Click-to-Fold:** Synced the `9`-way single-line sidebar accordion rack, content-aware bounded sidebar height auto-fit, dynamic `.status-bar` bottom clearance, and VS-Code-style click-to-fold on native Obsidian sidebar icon strips.

### What's New in v1.3.11

- **`100%` Wayland Zero-`<select>` Avionics Selectors & 4-Archetype De-Pilling Across All 6 CAQDAS Tabs:** Replaced all native HTML `<select>` dropdowns across Codebook, Transcript, Saturation, Triangulation, REFI-QDA, and IRB Shield views with Dark/Light Avionics custom selectors (with Modal `Escape`-key popover isolation), and upgraded controls to `5.5px` tactile buttons, `4.5px` recessed LCD telemetry chips, and `[● Label | ON/OFF]` LED rockers.
- **Hardened Letter↔Digit / `@citekey` IRB Scrubbing, Atomic `.tmp`/`.bak` Atelier Cart Persistence & Upgraded `[?]` Studio Guides:** Hardened shared `irb-shield-core.js` against camelCase and digit-suffixed citekey tokens (`Dillion2026`, `@citekey`), synced atomic `.tmp`/`.bak` cross-session `[🛒]` Atelier Cart persistence with `6-Bay` Studio Cards & 2-way latched `● ✓ Share Kit` toggles, synced the `41`-module in-suite Organon Component Picker, and refreshed in-suite `[?]` Visual Studio Guides.

### What's New in v1.3.0

- **Draggable & Resizable Bento Analytics Grid (`Matrix & saturation` tab):** Rearrange the Code Co-Occurrence Heatmap, Live Cell & Pair Inspector, and Theoretical Saturation Curve across **`Bento Split`**, **`2-Column`**, and **`Stacked`** layouts with drag handles, adjustable dividers, and 1-click **`Reset layout`**.
- **Playable 24-Second Speech/Waveform Demo (`Load Demo Interview` / `Clear Demo`):** Synthesizes a local 16kHz playable interview audio track (`_QDA_Demo/Demo_Interview_Curatorial_Trust.wav`) paired with 6 synced, pre-coded Markdown cues (`[00:00]`–`[00:20]`) and a live import progress bar so new users can scrub, code, and test every CAQDAS tab in 10 seconds with `$0.00` setup.
- **`📜 L1.5 Study Chronicle` Integration, Share Kit Cart Staging & Wrong-File Import Guards:** Automatically records `L1.5 · CAQDAS` codebook, saturation, memo, and REFI-QDA milestones into the suite Study Chronicle, provides 1-click **`+ Share Cart`** staging for `.qdpx`/`.qdc` & Sankey audit artifacts into 6-folder Colleague Share Kits (`/06_Study_Chronicle/`), guards imports against mismatched `.zip`/`.docx`/`.pdf`/Chronicle files, and binds **`F4` Organon Suite Doctor**.
- **IRB Shield `?` Interactive Guide & `L1.5 · CAQDAS` Pipeline Pill:** Click the `L1.5 CAQDAS` header badge to open the full Aporia Atelier Research Pipeline Guide (`L0–L5`), or click **`IRB Shield`** → **`?`** for step-by-step pseudonymization & local-peek safety rules.

### What's New in v1.2.0

- **IRB-Safe Local Pseudonymization & Redaction Shield (`irb-shield-core.js`):** Keeps real participant/site mappings strictly inside `_IRB_Key_Local_Only/pseudonyms.json` (hard-blocked from Vault Fleet Sync, Share Kits, and MCP), offers an opt-in local Reading-View **Peek Real Names** post-processor, and automatically scrubs `.qdpx` exports, Evidence Loom `.docx`, NotebookLM 350k packets, and Atelier Organon cloud prompts.
- **Lincoln & Guba Reflexive Audit Trail (`qs-ledger-v1`) & Codebook Evolution Sankey SVG:** Automatically logs every Rename, Merge, Split, and Analytical Memo transition into `Qualitative_Audit_Trail.md` and renders a publication-ready pure-vector **Cycle 1 Open → Cycle 2 Axial → Cycle 3 Final Themes Sankey SVG** (`Export Sankey .svg`).
- **Empirical × Literature Triangulation Split Matrix (`Triangulation` tab):** Places participant quotes and `[HH:MM:SS]` cues side-by-side with ranked **Confirming**, **Extending**, and **Discrepant** vault Literature Notes, with 1-click **Copy Triangulated Block** and **Send to Evidence Loom**.
- **6-Tab Visual Studio Guide (`?`) & Unified Header Chrome:** Upgraded `QualitativeStudioQuickGuideModal` to a 6-tab Dark/Light SVG Visual Studio Guide with Privacy Capture Cart 2.0 (`[BETA]`), `.aa-edge-track` pill navigation, Dual-Open `[⧉]`, fail-closed `.qdc`/`.qdpx`/CSV IRB scrubbing, and atomic `vault.process` Refactor safety.

### What's New in v1.1.0

- **Full-Context `<TextSource>` REFI-QDA `.qdpx` Round-Trip & Unicode Codepoint Offsets:** Exports complete uncoded source documents alongside exact Unicode codepoint `<PlainTextSelection>` offsets (zero surrogate-pair drift) and resolves `[[Wikilink]]` analytical memos into `<NoteRef>` links.
- **OpenAI Whisper `.json` Diarized Transcripts & Heading Timestamp Inheritance:** Added `parseWhisperJsonTranscript` (`segments[]` -> Markdown cues) and automatic `[HH:MM:SS]` timestamp inheritance from Markdown headings onto child highlights.
- **Visual Studio Guide & Clickable Top-Right Orb:** Added `QualitativeStudioQuickGuideModal` and the clickable `28×28` (`24px` vector emblem) top-right Orb across the Studio workspace, modals, and Settings.

## Quick-Start Qualitative Workflow (60 Seconds)

1. **Code in Plain Markdown:** Highlight excerpts using `==verbatim quote== #themes/authenticity/adjuvant` or apply semantic slots + `#subcode` chips with **Taxonomy Note-Taker** (Layer 1). Every code remains 100% human-readable inside your `.md` files.
2. **Refactor Without Fear (`Tab 1 — Codebook & segments`):** Drag any child code onto a new parent (or click **Rename/Merge…** / **Split…**) to inspect an exact line-by-line dry-run diff before a single character is modified. YAML frontmatter (outside `qs_codes`), fenced code blocks, and inline backticks are mathematically protected.
3. **Write Reflexive Memos (`Tab 2 — Analytical memos`):** Capture emergent theoretical insights via standalone `qs_type: analytical-memo` notes or inline `> [!memo]` callouts linked directly to codes and participant transcripts.
4. **Code Interviews With Live Audio/Video (`Tab 3 — Media & transcript`):** Import `.vtt`, `.srt`, or OpenAI Whisper `.json` diarized transcripts into clean timestamped Markdown (`[HH:MM:SS] Speaker: ...`, with automatic heading timestamp inheritance), pair with local vault audio/video, click colored cue bands on the SVG waveform to scrub playback, and tag cues in one click.
5. **Track Co-Occurrence & Saturation (`Tab 4 — Matrix & saturation`):** Click any Jaccard/count heatmap cell to inspect co-coded passages side-by-side, verify when your interview corpus hits a **theoretical saturation plateau** (configurable `2–6` consecutive zero-novelty documents), and export RFC-4180 CSV tables.
6. **Triangulate Fieldwork & Literature (`Tab 5 — Triangulation`):** Align empirical participant excerpts alongside Confirming, Extending, and Discrepant vault literature notes with 1-click **Copy Triangulated Block**, **Send to Evidence Loom**, and **+ Share Cart** staging.
7. **Exchange With Institutional CAQDAS (`Tab 6 — REFI-QDA .qdpx`):** Export standards-compliant `urn:QDA-XML:project:1.0` `.qdpx` archives or `.qdc` codebooks for colleagues on NVivo, ATLAS.ti, MAXQDA, or Taguette — or import external `.qdpx` projects back into plain Markdown notes.

## Features

- **Hierarchical Codebook Tree & Preview-First Refactoring**: Reads both standalone `==coded excerpt== #code/subcode` highlights and Taxonomy Note-Taker `<mark>` / `#subcode` spans while strictly ignoring YAML frontmatter (outside `qs_codes`), fenced code blocks, and inline code. Drag one code onto another to open a **dry-run Rename / Merge preview** with collision warnings and automatic tag deduplication, or use **Split…** to divide segments into child sub-codes.
- **Analytical Memos**: Creates and indexes standalone YAML analytical memos (`qs_type: analytical-memo`) alongside inline `> [!memo]` callouts across your vault.
- **Synced Audio/Video Waveform & Transcript Coding**: Imports `.vtt`, `.srt`, and OpenAI Whisper `.json` diarized transcripts into clean plain-Markdown timestamped notes, pairs them with vault audio/video files via native HTML5 `<audio>`/`<video>` playback and Web Audio waveform peak extraction, highlights coded cue bands directly on the interactive SVG waveform, and lets you seek or code cues in one click.
- **Co-occurrence Matrix & Theoretical Saturation Curve**: Computes segment- or document-level co-occurrence counts and Jaccard indices rendered as an interactive pure-vector SVG heatmap (click any tile to inspect matching excerpts), tracks cumulative unique codes with configurable plateau detection (`2–6` consecutive documents), and exports RFC-4180 CSV excerpts.
- **Bidirectional REFI-QDA 1.0 (`.qdpx` / `.qdc`) Round-Trip**: Pure-JS IEEE CRC-32 ZIP writer/reader (STORE write, STORE + DEFLATE read) emitting well-formed `urn:QDA-XML:project:1.0` XML with nested `<Code>` hierarchies, verbatim `<TextSource>` offset slicing, and `<Note>` memos — plus dry-run import back into your vault as codebook-only or reconstructed Markdown notes.

## Interactive `$0.00` Playable Media & Codebook Demo

1. Open **Qualitative Studio** → **`Media & transcript`** tab and click **`Load Demo Interview`**.
2. Qualitative Studio creates a self-contained `_QDA_Demo/` sandbox containing a 24-second synthesized interview `.wav` file and 6 synced transcript cues (`Interviewer` & `Participant P01`) tagged with hierarchical codes (`#provenance/custody/ledger`, `#authenticity/perceptual/framing`).
3. Play or scrub the interactive SVG waveform, click **`+ Code cue`** on any line, drag/resize charts in **`Matrix & saturation`**, test **`IRB Shield`** pseudonymization, and export a real **`.qdpx`** archive.
4. When finished exploring, click **`Clear Demo`** to remove `_QDA_Demo/` cleanly with zero residue in your vault.

## Commands

- **Qualitative Studio: Open Qualitative Studio workspace**
- **Qualitative Studio: Code active selection**
- **Qualitative Studio: Create analytical memo**
- **Qualitative Studio: Export REFI-QDA project (.qdpx)**
- **Qualitative Studio: Import .vtt, .srt, or Whisper .json transcript**
- **Qualitative Studio: Open Qualitative Studio Quick Guide**

## Building & Testing

```bash
npm install
npm run check
npm run build
npm test
```

## Installation

### Via BRAT
1. Install **BRAT** from Obsidian Community Plugins.
2. Open **BRAT → Add Beta plugin** and enter `Asstrole/obsidian-qualitative-studio`.
3. Enable **Qualitative Studio** in **Settings → Community plugins**.

### Manual Installation
1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest GitHub Release](https://github.com/Asstrole/obsidian-qualitative-studio/releases).
2. Copy them into `<your-vault>/.obsidian/plugins/qualitative-studio/`.
3. Reload Obsidian and enable **Qualitative Studio**.

## Privacy & Offline Disclosure

Qualitative Studio makes **zero network requests**, sends no telemetry, bundles zero Node built-ins (`isDesktopOnly: false`), and never modifies files unless you explicitly confirm a rename/merge/split, create a memo/transcript, or trigger an export/import.

## Citing in Academic Work (APA 7th & BibTeX)

Machine-readable citation metadata is available in [`CITATION.cff`](CITATION.cff) (used by GitHub's *Cite this repository* sidebar), and offline test scope plus Public Beta limitations are documented in [`TESTING.md`](TESTING.md).

**APA 7th Edition (§10.10 Computer Software):**
> Aporia Atelier. (2026). *Qualitative Studio* (Version 1.3.12) [Computer software]. https://github.com/Asstrole/obsidian-qualitative-studio

**BibTeX:**
```bibtex
@software{aporia_atelier_obsidian_qualitative_studio_2026,
  author  = {{Aporia Atelier}},
  title   = {Qualitative Studio},
  version = {1.3.12},
  year    = {2026},
  url     = {https://github.com/Asstrole/obsidian-qualitative-studio},
  license = {MIT}
}
```

**Sample Methods-Section Transparency Note (adapt as needed):**
> Literature organization and quote-to-source verification were conducted locally using *Qualitative Studio* (Aporia Atelier, 2026). Direct quotations and page locators were verified deterministically against local source documents prior to manuscript compilation. *(If optional LLM features were used, specify the model/provider and note that model outputs were checked against deterministic text-layer matching and researcher review; if offline mode was used, note that zero external LLM or cloud requests were executed.)*

## License

MIT © 2026 Aporia Atelier
