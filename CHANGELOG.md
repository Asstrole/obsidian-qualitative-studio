# Changelog

## [1.3.12] - 2027-01-01

- **Illuminated Fuchsia Avionics Active Workspace Channel Tabs:** Upgraded `.qs-tab-btn.is-active` across all 6 CAQDAS workspace tabs with a `2.5px` glowing Fuchsia bottom rail, stage-tinted top/side rim, vertical gradient illumination, and high-contrast typography.
- **Slim Avionics Sidebar Accordion Sync & Native Top-Tab Click-to-Fold:** Synced the `9`-way single-line sidebar accordion rack, content-aware bounded sidebar height auto-fit, dynamic `.status-bar` bottom clearance, and VS-Code-style click-to-fold on native Obsidian sidebar icon strips.

## [1.3.11] - 2027-01-01

- Synced 17-way Pipeline & Visual Studio Guide catalog (api._rev = 5: L0 Living Frontier/Chaser, L3 5-Lens Synthesis Matrix, L5 41-Module Picker) and updated GitHub README documentation & APA 7 / BibTeX metadata.

## [1.3.10] - 2027-01-01

- 100% Wayland zero-<select> custom Avionics selectors across Codebook, Transcript, Saturation & IRB views, 4-Archetype Avionics de-pilling (5.5px tactile buttons, 4.5px recessed LCD chips, LED rockers), and 41-module in-suite Component Picker parity.

## [1.3.9] - 2026-12-31

- Atomic .tmp/.bak cross-session Atelier Cart persistence with boot self-healing, harmonized Mode-1 6-Bay Studio cards & 2-way latched Share Kit toggles, and upward-flipped Suite Orb menu clearance.

## [1.3.8] - 2026-12-30

- Dynamic horizontal splitter height bounds, recessed 4.5px LCD telemetry badges, letter/digit/camelCase/@citekey IRB Shield boundary scrubbing, 88vh auto-fit Pop-Out Chart Lightbox, and Universal [🛒] Share Kit Cockpit Bridge.

## [1.3.7] - 2026-12-30

- Overhauled Matrix & Saturation Live Cell & Pair Inspector with Overview Summary master tab + dynamic sub-tabs, dual-swatch pair tiles, draggable horizontal splitters, disambiguated hierarchical heatmap labels, full-width Codebook Evolution Sankey, inline chart pan/zoom HUD, and interactive Pop-Out Chart Lightbox (.svg / 2x .png / Share Kit).

## [1.3.6] - 2026-12-29

- Battery 05 fail-closed IRB map normalization, CommonMark multi-backtick guide parser, and cohesive Avionics telemetry bezels.

## [1.3.5] - 2026-12-29

- **Universal 2-Compartment `[🛒]` Atelier Cart Drawer (`🎁 Colleague Share Kit` | `📸 Diagnostic Snaps`):** Upgraded the top-right `[🛒 N]` header cart across all 17 UI plugins into a dual-compartment visual workbench with strict egress isolation, emerald-cyan Share Kit pulse cues, inline SVG/snippet previews, `👁️ Visual Peek` lightbox, pure-JS `.zip` export (`00_SHARE_KIT_MANIFEST.md`), fail-closed `IRB Shield` path & schema blocking, standalone cold-start operation without `Taxonomy Triage`, and bidirectional `Command Center → Share Kit` sync.

## [1.3.4] - 2026-12-29

- Synced 18-repository Pipeline Guide & Suite Doctor catalog with full `zotero-qualitative-studio` (`v1.0.0`) parity metadata, `.mod-top` frameless sidebar window-controls clearance, every-click path-chip Explorer spotlight, and calibrated Aporia Violet scrollbars across codebook and segment panes.

## [1.3.3] - 2026-12-29

- Host-window focus activation when launching Qualitative Studio (`L1.5`) from Zotero Desktop's main menu or `[Orb] Atelier` column.

## [1.3.2] - 2026-12-29

- Direct 1-click Zotero Desktop → Qualitative Studio (`L1.5`) & Empirical × Literature Triangulation deep-link bridge (`obsidian://aporia-atelier?target=qualitative-studio`).

## [1.3.1] - 2026-12-28

- Expanded 8-tab button-complete Qualitative Studio Visual Guide (`0` SVG overflows), `[?]` header buttons & tab routing on Register Code and Rename/Merge modals, zero-`:has()` CSS deduplication, and unified 2-tier Aporia Orb menu.

## [1.3.0] - 2026-12-25

- **Modal Header Parent Guard, IRB Punctuation-Variant Shield & Shared-Core Sync (`2026-12-26`):** Guarded unified header insertion via `aaMark.parentNode.insertBefore`, synced punctuation-variant (`_`, `.`, `-`, apostrophe) IRB pseudonym boundary matching in `irb-shield-core.js`, and synced `pipeline-guide-core.js`, `pipeline-guide-ui.js`, and unified header CSS.
- **Precision-Instrument UIX, Unified `--aa-uh-*` Headers, `Apps ▾` Floating Docks, Multi-Window Menu Guard & Capture Cart v2 (`2026-12-25` Public Beta):** Shipped `IrbShieldModal` unified header alignment, strict fail-closed IRB store validation, opaque sticky matrix headers, and cleaned `Qualitative Studio` 6-tab walkthrough; standardized single-source `--aa-uh-*` headers (`76×46` workspace/modal & `56×34` sidebar Bento graphics, micro `L0–L5` stage pills, `[BETA]` badge, `2px` `:focus-visible` rings, `@media (prefers-reduced-motion: reduce)`, and WCAG AA Light-Mode tokens), `0.00px` right-sidebar tab-switch geometry with accessible `<button>` `Apps ▾` / `Apps ▴` sticky ON/OFF floating companion toggles (`aria-pressed`, off-screen tab auto-hide, `z-index: 45`), proper Obsidian `--layer-modal`/`--layer-notice` overlay stacking (`54` Cart Drawer / `56` `👁️ 1:1` Lightbox), ref-counted multi-window Wayland/Electron right-click menu focus & tab-close dismissal guard, and Capture Cart v2 (`170+`-selector multi-window `body.ao-privacy-veil-active` zero-leak Privacy Veil, reactive ES6 `Proxy` cross-window `[🛒 N]` sync, `⚠️ Unredacted` guard + batch `✨ Smart Black-out (N)`, `⊞ 2-Col` Grid, `▲/▼` step reorder, breakout-neutralized reports, and fail-closed `8`-way `irb-shield-core.js` egress with pre-fold `__proto__`/`constructor`/`prototype` key guards).
- **Wave 2 & Step 10 IRB Shield, Atomic Vault Refactor, Unicode `#code` & Mobile Hardening (`Battery 02`):** Fixed fail-open `reg.scrubIrbText` cache + added vault IRB file watcher, enforced fail-closed IRB scrubbing + CSV formula-injection neutralization across `exportCsvToVault`, `.qdc`, and `.qdpx` (including code/source/project identifiers), closed CJK/underscore/prefix IRB bypasses (`irb-shield-core.js`), refactored `applyFileDiffs` onto atomic `vault.process` with live mtime guards & accurate audit-trail counts, fixed Unicode `#code` extraction, `dedupeAdjacentTagsOnLine`, 4-way `planCodeSplit`, $O(N)$ `computeProtectedRanges`, and `110ms` Split debounce, blocked `__proto__` code keys & YAML breakout in `qdpx-core.js`, stamped Obsidian `1.15.1+` `dataset.settingId` across all 10 settings, fixed `QualitativeStudioQuickGuideModal` & modal `hostDoc` routing, guarded mobile `[⧉]` & `375px` Triangulation overflow, wrapped `.aa-cart-redactor-acts` Capture Cart toolbar cleanly, and synced shared Capture Cart 2.0 (`Public Beta`).
- **Pre-Launch Studio Overhaul, Dual-Open Controls, Share Kit `.qdc` Integration & IRB Hardening (`Battery 01`):** Added paired Dual-Open (`[NOTE]`/`[JUMP]` + `[⧉]` Pop-Out) controls across all tabs and modals, sped up `CodeRenameMergeModal` dry-run scanning `>50×` (`<5ms`) + fixed umbrella sub-code `Split…`, fixed co-occurrence drill-down card layout & wide rotated heatmap headers, wired 1-click `L1.5` Share Kit Cart staging (`🎁 Export .qdpx + Share Kit` + `/01_Codebook/Qualitative_Studio_Codebook.qdc`), hardened NFC/Unicode fail-closed `IRB Shield` scrubbing & ZIP-bomb caps, and upgraded to the 6-tab Dark/Light SVG Visual Studio Guide + Privacy Capture Cart 2.0 (`Public Beta`).
- **Study Chronicle (`L0 → L5`) & Unified Sidebar UX**: Added end-to-end `Study Chronicle` running reporting, pinnable run memory, surgical sync-zone Overall & Single-Level (`Study L0.md`..`L5.md`) Markdown saves, read-only `Inspect` vs. `Make Active` rollback safety, `🟢/🟠/⚫` project status lights with Library Sentinel `auto/on/off` staleness watch, toggleable Cross-App Zotero ↔ Obsidian sync, default-ON per-vault Study Chronicle isolation in Vault Fleet Sync, bold Orb-violet `?` help icons, Stethoscope Suite Doctor icons, and narrow-sidebar wrapping headers.

### Added
- **Draggable & Resizable Bento Analytics Grid (`Matrix & saturation`):** Switch between `Bento Split`, `2-Column`, and `Stacked` layouts with draggable cards, adjustable dividers, and `Reset layout`.
- **Playable 24-Second Speech/Waveform Demo (`Load Demo Interview` / `Clear Demo`):** Synthesizes a local 16kHz playable interview `.wav` paired with 6 pre-coded Markdown cues (`_QDA_Demo/`) and live import progress bar.
- **IRB Shield `?` Interactive Guide & `L1.5 · CAQDAS` Stage Pill:** Added interactive pipeline stage navigation and step-by-step IRB pseudonymization guidance.
- **Zero-Allocation Waveform Playhead, Header Polish & Light Mode Contrast:** Replaced per-`timeupdate` SVG teardown + `DOMParser` with `updatePlayheadOnly()` (`0.02 ms`/tick), placed `Rescan vault` left of `[?] [APORIA ATELIER] [Orb] [⋮]` with `@container` narrow-pane guard, synced pre-compiled `irb-shield-core.js`, verified Light Mode WCAG AA contrast, and added GitHub Actions CI.
- **Binary-Search Line Indexing, HTML `<mark>`/`<u>` Subcode Extraction & `O(K)` IRB Token Allocation (`qda-core.js`, `irb-shield-core.js`):** Replaced `O(M*L)` byte-0 scans with `O(log L)` binary-search line indexing (`buildDocumentLineIndex`), added `data-tnt-subcode` extraction on `<mark>` and `<u>` spans, preserved backticked transcript cue lines, and optimized `IRB Shield` token allocation.


## [1.2.0] - 2026-12-22

### Added
- **IRB-Safe Local Pseudonymization Shield (`irb-shield-core.js`):** Local `_IRB_Key_Local_Only/pseudonyms.json` mapping with Reading-View Peek toggle and automatic egress scrubbing across `.qdpx`, `.docx`, NotebookLM, and Organon prompts.
- **Lincoln & Guba Reflexive Audit Trail (`qs-ledger-v1`) & Codebook Evolution Sankey SVG:** Immutable codebook transition log (`Qualitative_Audit_Trail.md`) and Cycle 1 → 2 → 3 Sankey `.svg` export.
- **Empirical × Literature Triangulation Split Matrix (`Triangulation` tab):** Side-by-side participant cues and ranked vault Literature Notes with 1-click **Send to Evidence Loom**.

## [1.1.0] - 2026-12-21

- **Full-Context `<TextSource>` REFI-QDA `.qdpx` Round-Trip & Unicode Codepoint Offsets:** Exports complete uncoded source documents alongside exact Unicode codepoint `<PlainTextSelection>` offsets (zero surrogate-pair drift) and resolves `[[Wikilink]]` analytical memos into `<NoteRef>` links.
- **OpenAI Whisper `.json` Diarized Transcripts & Heading Timestamp Inheritance:** Added `parseWhisperJsonTranscript` (`segments[]` -> Markdown cues) and automatic `[HH:MM:SS]` timestamp inheritance from Markdown headings onto child highlights.
- **60-Second `? Guide` Modal & Dual Top-Right Corner Seal:** Added `QualitativeStudioQuickGuideModal` and the clickable `28×28` (`24px` vector emblem) top-right corner badge across the Studio workspace, modals, and Settings.

## 1.0.0 — 2026-12-21
- Initial release of **Qualitative Studio** (Layer 1.5 plain-Markdown CAQDAS, `isDesktopOnly: false`).
- Pure-JS engines (`qda-core.js`, `transcript-core.js`, `qdpx-core.js`) with zero external runtime dependencies.
- Hierarchical codebook tree with drag-to-merge/rename dry-run diff preview, split wizard, analytical memos (`qs_type: analytical-memo` + `> [!memo]`), `.vtt`/`.srt` transcript import & HTML5 waveform playback sync, interactive co-occurrence heatmap SVG, theoretical saturation plateau curve SVG, RFC-4180 CSV export, and bidirectional REFI-QDA 1.0 (`.qdpx` / `.qdc`) round-trip.
- Unified Fuchsia-Magenta Bento SVG branding, Suite Companion Icon Dock, clickable Aporia Atelier seal, and Obsidian 1.15.1 `renderTab()` compatibility.
