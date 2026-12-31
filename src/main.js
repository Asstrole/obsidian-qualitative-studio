"use strict";

const obsidian = require("obsidian");
const qdaCore = require("./core/qda-core.js");
const txCore = require("./core/transcript-core.js");
const qdpxCore = require("./core/qdpx-core.js");
const irbCore = require("./core/irb-shield-core.js");
const {
  STUDIO_TAB_BANNERS,
  appendSafeSvg,
  renderStudioLogoBentoSVG,
  renderStudioTabBentoSVG,
  appendAporiaAtelierMark,
} = require("./ui/bento-svg.js");
const {
  appendPipelineStagePill,
  appendSuiteDoctorButton,
  appendBetaBadge,
  mountGuideQuestionIcon,
  openModalInHostDoc,
  copyTextInHostWindow,
  showWindowAwareNotice,
  recordWorkspaceNavState,
  bindWorkspaceNavButtons,
  openWorkspaceMoreMenu,
  showTrackedWorkspaceMenu,
  dismissActiveWorkspaceMenu,
  teardownFloatingSuiteDocks,
  teardownSuiteWorkspaceHistoryIfEmpty,
  installSuiteMultiWindowMenuGuard,
  teardownSuiteMultiWindowMenuGuard,
  createAvionicsSelect,
  replaceSettingDropdownWithAvionicsSelect,
  bindObsidianShareKitToggle,
  stageUniversalShareKitAssets,
  openAporiaChartLightbox,
  enhanceAporiaChartStage,
  renderUnifiedHeader,
  pipeCore,
} = require("./ui/pipeline-guide-ui.js");
const {
  CodeRenameMergeModal,
  CodeSplitModal,
  NewMemoModal,
  QuickCodeSelectionModal,
  QdpxImportPreviewModal,
  QualitativeStudioQuickGuideModal,
  IrbShieldModal,
} = require("./ui/modals.js");

const {
  Plugin,
  ItemView,
  Notice,
  Setting,
  PluginSettingTab,
  MarkdownView,
  TFile,
  normalizePath,
  setIcon,
} = obsidian;

const VIEW_TYPE_QUALITATIVE_STUDIO = "qualitative-studio-workspace";

const DEFAULT_SETTINGS = {
  includeFolders: "",
  excludeFolders: "_QDA_Exports, _QDA_Imports",
  memosFolder: "_QDA_Memos",
  exportsFolder: "_QDA_Exports",
  importsFolder: "_QDA_Imports",
  saturationWindow: 3,
  cooccurrenceScope: "segment",
  cooccurrenceTopN: 16,
  ingestNotetakerMarks: true,
  showWaveformCueBands: true,
  codeDefs: {},
  activeTab: "codebook",
  analyticsLayout: "bento",
  analyticsCardOrder: ["heatmap", "saturation", "sankey"],
  analyticsSplitPct: 50,
  analyticsHeatmapSplitPct: 54,
  analyticsSatSplitPct: 56,
  analyticsCardHeights: {},
  analyticsHeatmapTopPx: 0,
  analyticsSatTopPx: 0,
  codebookSplitPct: 31,
  triangulationSplitPct: 45,
};

const AUDIO_EXTS = new Set(["mp3", "m4a", "wav", "ogg", "oga", "flac", "webm", "aac", "opus"]);
const VIDEO_EXTS = new Set(["mp4", "mkv", "mov", "webm", "ogv"]);
const TRANSCRIPT_EXTS = new Set(["vtt", "srt", "json"]);

function parseCsvFolders(raw) {
  return String(raw || "")
    .split(",")
    .map((p) => normalizePath(p.trim()).replace(/^\/+|\/+$/g, ""))
    .filter(Boolean);
}

function sanitizeSlug(name) {
  return (
    String(name || "item")
      .replace(/[\\/:*?"<>|#^\[\]]+/g, "-")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 64) || "item"
  );
}

function getTheme(el) {
  const doc = el && el.ownerDocument ? el.ownerDocument : typeof document !== "undefined" ? document : null;
  return doc && doc.body && doc.body.classList.contains("theme-light") ? "light" : "dark";
}

function setTip(el, text, pos) {
  if (!el || !text) return;
  el.setAttribute("aria-label", String(text));
  el.setAttribute("data-tooltip-position", pos || "top");
}

function openModalInWindow(modal, sourceEl) {
  return openModalInHostDoc(modal, sourceEl);
}

function ensureSuiteRegistry() {
  const g = typeof window !== "undefined" ? window : globalThis;
  if (!g.__researcherSuiteRegistry || typeof g.__researcherSuiteRegistry.registerPlugin !== "function") {
    const plugins = new Map();
    g.__researcherSuiteRegistry = {
      plugins,
      registerPlugin(spec) {
        if (spec && spec.id) plugins.set(String(spec.id), spec);
        return spec;
      },
      unregisterPlugin(id) {
        plugins.delete(String(id));
      },
      getPlugin(id) {
        return plugins.get(String(id)) || null;
      },
      listPlugins() {
        return Array.from(plugins.values());
      },
    };
  }
  return g.__researcherSuiteRegistry;
}

class QualitativeStudioView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.activeTab = plugin.settings.activeTab || "codebook";
    this.selectedCodePath = "";
    this.collapsedCodes = new Set();
    this.codebookCollapsed = false;
    this.searchQuery = "";
    this.memoSearch = "";
    this.memoKindFilter = "all";
    this.selectedMediaPath = "";
    this.selectedTranscriptPath = "";
    this.waveformPeaks = null;
    this.mediaDurationSec = 60;
    this.mediaCurrentTimeSec = 0;
    this.mediaRate = 1;
    this.mediaEl = null;
    this.activePairFilter = null;
    this.audioCtx = null;
    this.dragSourceCode = "";
  }

  getViewType() {
    return VIEW_TYPE_QUALITATIVE_STUDIO;
  }

  getDisplayText() {
    return "Qualitative Studio";
  }

  getIcon() {
    return "microscope";
  }

  async onOpen() {
    await this.plugin.ensureIndexFresh();
    this.registerEvent(this.app.workspace.on("css-change", () => this.render()));
    this.render();
  }

  stopDemoSpeech() {
    this.demoTtsPlaying = false;
    this.demoTtsSeq = (this.demoTtsSeq || 0) + 1;
    try {
      const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
      if (synth && typeof synth.cancel === "function") synth.cancel();
    } catch (_) {}
  }

  speakDemoCues(cues) {
    const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
    const Utter = typeof window !== "undefined" ? window.SpeechSynthesisUtterance : null;
    if (!synth || !Utter) {
      new Notice("Browser speech synthesis is unavailable in this environment.");
      return;
    }
    if (!Array.isArray(cues) || cues.length === 0) return;
    if (this.mediaEl && typeof this.mediaEl.pause === "function") {
      try { this.mediaEl.pause(); } catch (_) {}
    }
    this.stopDemoSpeech();
    this.demoTtsPlaying = true;
    const seq = this.demoTtsSeq;
    this.render();

    const speakNext = (idx) => {
      if (!this.demoTtsPlaying || this.demoTtsSeq !== seq) return;
      if (idx >= cues.length) {
        this.demoTtsPlaying = false;
        this.render();
        return;
      }
      const c = cues[idx];
      this.mediaCurrentTimeSec = Number(c.startSec || 0);
      if (this.mediaEl && Number.isFinite(c.startSec)) {
        try { this.mediaEl.currentTime = c.startSec; } catch (_) {}
      }
      this.highlightActiveCue(this.mediaCurrentTimeSec);
      const rawText = String(c.text || "").replace(/^(?:Interviewer|Participant\s+P\d+):?\s*/i, "").trim();
      const isInt = /^interviewer/i.test(String(c.speaker || c.text || ""));
      const utt = new Utter(rawText || String(c.text || ""));
      utt.rate = Math.max(0.75, Math.min(2.0, Number(this.mediaRate) || 1.0));
      utt.pitch = isInt ? 1.08 : 0.9;
      utt.onend = () => speakNext(idx + 1);
      utt.onerror = () => {
        if (this.demoTtsSeq === seq) {
          this.demoTtsPlaying = false;
          this.render();
        }
      };
      try { synth.speak(utt); } catch (_) {
        this.demoTtsPlaying = false;
        this.render();
      }
    };
    speakNext(0);
  }

  cleanupActiveSplitter() {
    if (typeof this._activeSplitterCleanup === "function") {
      try {
        this._activeSplitterCleanup();
      } catch (_err) {}
      this._activeSplitterCleanup = null;
    }
  }

  async onClose() {
    this.cleanupActiveSplitter();
    this.stopDemoSpeech();
    this.disposeAudioContext();
    this.mediaEl = null;
    this.contentEl.empty();
  }

  disposeAudioContext() {
    if (this.audioCtx && typeof this.audioCtx.close === "function") {
      try {
        void this.audioCtx.close();
      } catch (_err) {}
    }
    this.audioCtx = null;
  }

  setActiveTab(tabId) {
    if (STUDIO_TAB_BANNERS[tabId]) {
      this.activeTab = tabId;
      this.plugin.settings.activeTab = tabId;
      void this.plugin.saveSettings();
      this.render();
    }
  }

  renderDualOpenCluster(host, spec) {
    const o = spec && typeof spec === "object" ? spec : {};
    const filePath = String(o.filePath || "").trim();
    const lineNumber = Math.max(1, Number(o.lineNumber) || 1);
    const kind = o.kind === "jump" ? "jump" : "note";
    const labelText = String(o.label || (kind === "jump" ? "Jump" : "Open Note"));
    const prefixText = o.prefixText ? String(o.prefixText) : "";
    const tabTip =
      o.tabTip ||
      (kind === "jump"
        ? `Open ${filePath} at line ${lineNumber} in a new tab (same window)`
        : `Open ${filePath}${lineNumber > 1 ? ` at line ${lineNumber}` : ""} in a new tab (same window)`);
    const winTip =
      o.winTip ||
      `Open ${filePath}${lineNumber > 1 ? ` at line ${lineNumber}` : ""} in a floating pop-out window (keeps Qualitative Studio in view)`;

    const cluster = host.createDiv({ cls: `qs-open-cluster is-${kind}` });
    const mainBtn = cluster.createEl("button", {
      type: "button",
      cls: `qs-btn qs-open-main-btn is-${kind}`,
    });
    if (kind === "jump") {
      if (prefixText) {
        mainBtn.createSpan({ cls: "qs-open-ts-prefix", text: prefixText });
      }
      mainBtn.createSpan({ cls: "qs-type-pill is-jump", text: "JUMP" });
      if (labelText && labelText.toUpperCase() !== "JUMP") {
        mainBtn.createSpan({ cls: "qs-open-lbl", text: labelText });
      }
    } else {
      mainBtn.createSpan({ cls: "qs-type-pill is-note", text: "NOTE" });
      mainBtn.createSpan({ cls: "qs-open-lbl", text: labelText });
    }
    setTip(mainBtn, tabTip, "top");
    mainBtn.addEventListener("click", () => {
      if (typeof o.onNormalOpen === "function") {
        o.onNormalOpen(mainBtn);
      } else if (filePath) {
        void this.plugin.openNoteAtLine(filePath, lineNumber, { newWindow: false, sourceEl: mainBtn });
      }
    });

    const popBtn = cluster.createEl("button", {
      type: "button",
      cls: `qs-btn qs-popout-win-btn is-${kind}`,
      attr: { "aria-label": winTip },
    });
    if (typeof setIcon === "function") {
      setIcon(popBtn, "external-link");
      if (!popBtn.querySelector("svg")) popBtn.textContent = "⧉";
    } else {
      popBtn.textContent = "⧉";
    }
    setTip(popBtn, winTip, "top");
    popBtn.addEventListener("click", () => {
      if (typeof o.onNewWindowOpen === "function") {
        o.onNewWindowOpen(popBtn);
      } else if (filePath) {
        void this.plugin.openNoteAtLine(filePath, lineNumber, { newWindow: true, sourceEl: popBtn });
      }
    });
    return cluster;
  }

  attachPaneSplitter(resizerEl, splitEl, cssVarName, minPct, maxPct, defaultPct, settingKey) {
    resizerEl.addEventListener("dblclick", () => {
      splitEl.style.setProperty(cssVarName, `${defaultPct}%`);
      this.plugin.settings[settingKey] = defaultPct;
      void this.plugin.saveSettings();
    });
    resizerEl.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      this.cleanupActiveSplitter();
      const doc = resizerEl.ownerDocument;
      if (!doc) return;
      const win = doc.defaultView;
      resizerEl.addClass("is-dragging");
      const rect = splitEl.getBoundingClientRect();
      let latest = this.plugin.settings[settingKey] || defaultPct;
      let finished = false;
      const onMove = (mEv) => {
        const raw = ((mEv.clientX - rect.left) / Math.max(1, rect.width)) * 100;
        latest = Math.max(minPct, Math.min(maxPct, Math.round(raw)));
        splitEl.style.setProperty(cssVarName, `${latest}%`);
      };
      const teardown = (commit) => {
        if (finished) return;
        finished = true;
        resizerEl.removeClass("is-dragging");
        doc.removeEventListener("pointermove", onMove);
        doc.removeEventListener("pointerup", onUp);
        doc.removeEventListener("pointercancel", onCancel);
        if (win) win.removeEventListener("blur", onCancel);
        if (this._activeSplitterCleanup === forceAbort) {
          this._activeSplitterCleanup = null;
        }
        if (commit) {
          this.plugin.settings[settingKey] = latest;
          void this.plugin.saveSettings();
        }
      };
      const onUp = () => teardown(true);
      const onCancel = () => teardown(true);
      const forceAbort = () => teardown(false);
      this._activeSplitterCleanup = forceAbort;
      doc.addEventListener("pointermove", onMove);
      doc.addEventListener("pointerup", onUp);
      doc.addEventListener("pointercancel", onCancel);
      if (win) win.addEventListener("blur", onCancel);
    });
  }

  render() {
    this.cleanupActiveSplitter();
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("qs-root");
    const theme = getTheme(contentEl);
    const idx = this.plugin.index;

    if (typeof recordWorkspaceNavState === "function") {
      const curTab = this.activeTab || "codebook";
      recordWorkspaceNavState(this, `tab:${curTab}`, () => {
        this.activeTab = curTab;
        this.plugin.settings.activeTab = curTab;
        void this.plugin.saveSettings();
        this.render();
      });
    }

    // Unified Header (76x46 Bento + L1.5 CAQDAS micro-pill under Bento + ALL-CAPS Fuchsia Title + [<-][->] [Path Chip] beneath title)
    const qsIncFolders = parseCsvFolders(this.plugin.settings.includeFolders);
    const qsActiveFolder = normalizePath(
      this.activeTab === "memos"
        ? this.plugin.settings.memosFolder || "_QDA_Memos"
        : this.activeTab === "refiqda"
        ? this.plugin.settings.exportsFolder || "_QDA_Exports"
        : qsIncFolders[0] || this.plugin.settings.exportsFolder || "_QDA_Exports"
    );
    const header = contentEl.createDiv({ cls: "qs-header" });
    const uhead = renderUnifiedHeader(header, this.app, {
      variant: "workspace",
      logoClass: "qs-logo-host",
      rightClass: "qs-header-actions",
      dockClass: "qs-suite-dock",
      tone: "qual",
      stageId: "l15",
      selfTarget: "qualitative-studio",
      bentoSvg: renderStudioLogoBentoSVG(theme),
      title: "Qualitative Studio",
      pathChip: { path: qsActiveFolder, label: qsActiveFolder + "/", icon: "folder" },
      navView: this,
    });

    const acts = uhead.rightEl;
    const statPill = acts.createDiv({ cls: "qs-badge is-accent qs-stat-pill-2line" });
    const statLine1 = statPill.createDiv({ cls: "qs-stat-line" });
    statLine1.createEl("strong", { text: String(idx.flatCodes.length) });
    statLine1.createSpan({ cls: "qs-stat-lbl", text: ` ${idx.flatCodes.length === 1 ? "code" : "codes"}` });
    const statLine2 = statPill.createDiv({ cls: "qs-stat-line" });
    statLine2.createEl("strong", { text: String(idx.segments.length) });
    statLine2.createSpan({ cls: "qs-stat-lbl", text: ` ${idx.segments.length === 1 ? "segment" : "segments"}` });
    setTip(
      statPill,
      `${idx.flatCodes.length} codes · ${idx.segments.length} coded segments · ${idx.memos.length} analytical memos`,
      "bottom"
    );
    const strip = acts.createDiv({ cls: "qs-studio-control-strip" });
    const irbBtn = strip.createEl("button", { type: "button", cls: "qs-btn qs-strip-btn", text: "IRB Shield" });
    setTip(irbBtn, "Configure local-only IRB Pseudonymization Shield & Reading-View Real-Name Peek", "bottom");
    irbBtn.addEventListener("click", () => {
      openModalInWindow(new IrbShieldModal(this.app, this.plugin, irbCore), irbBtn);
    });
    const rescanBtn = strip.createEl("button", { type: "button", cls: "qs-btn qs-strip-btn", text: "Rescan vault" });
    setTip(rescanBtn, "Re-read vault Markdown notes, transcripts, and analytical memos", "bottom");
    rescanBtn.addEventListener("click", () => {
      void (async () => {
        await this.plugin.rebuildIndex();
        this.render();
        new Notice("Qualitative Studio: Vault index refreshed.");
      })();
    });
    if (typeof appendBetaBadge === "function") {
      appendBetaBadge(acts, this.app, {
        sourcePluginId: "qualitative-studio",
        sourcePluginName: "Qualitative Studio",
      });
    }
    appendSuiteDoctorButton(acts, this.app, {
      sourcePluginId: "qualitative-studio",
      sourcePluginName: "Qualitative Studio",
      getContext: () => ({ activeTab: this.activeTab || "codebook" }),
    });
    const guideBtn = acts.createEl("button", { type: "button", cls: "aa-guide-icon-btn" });
    guideBtn.setAttribute("aria-label", "Open 60-Second Qualitative Studio CAQDAS & REFI-QDA Guide");
    mountGuideQuestionIcon(guideBtn, 14);
    setTip(guideBtn, "Open 60-Second Qualitative Studio CAQDAS & REFI-QDA Guide", "bottom");
    guideBtn.addEventListener("click", () => {
      openModalInWindow(new QualitativeStudioQuickGuideModal(this.app, this.plugin, this.activeTab || "codebook"), guideBtn);
    });
    appendAporiaAtelierMark(acts, "Qualitative Studio", theme, { iconOnly: true });

    const moreBtn = acts.createEl("button", { type: "button", cls: "qs-header-more-btn aa-ws-nav-btn" });
    moreBtn.setAttribute("aria-label", "More options");
    if (typeof setIcon === "function") setIcon(moreBtn, "more-vertical"); else moreBtn.textContent = "⋮";
    setTip(moreBtn, "More options (view & pane actions)", "bottom");
    moreBtn.addEventListener("click", (ev) => {
      if (typeof openWorkspaceMoreMenu === "function") {
        openWorkspaceMoreMenu(this.app, this, ev, {
          anchorEl: moreBtn,
          sourcePluginId: "qualitative-studio",
          sourcePluginName: "Qualitative Studio",
          activeTab: this.activeTab || "codebook",
          onOpenGuide: () => openModalInWindow(new QualitativeStudioQuickGuideModal(this.app, this.plugin, this.activeTab || "codebook"), moreBtn),
          items: [
            {
              title: "Rescan vault index",
              icon: "refresh-cw",
              onClick: async () => {
                await this.plugin.rebuildIndex();
                this.render();
              },
            },
            {
              title: "Open IRB Pseudonymization Shield",
              icon: "shield",
              onClick: () => openModalInWindow(new IrbShieldModal(this.app, this.plugin, irbCore), moreBtn),
            },
            {
              title: "Export REFI-QDA project (.qdpx)",
              icon: "package",
              onClick: () => void this.plugin.exportQdpxToVault(),
            },
            {
              title: "Export inductive codebook (.qdc) + stage in Share Kit",
              icon: "gift",
              onClick: async () => {
                const p = await this.plugin.exportQdcToVault();
                if (p) await this.plugin.stagePathsInShareKit([p]);
              },
            },
          ],
        });
        return;
      }
      if (typeof obsidian.Menu !== "function") return;
      const menu = new obsidian.Menu();
      if (typeof this.onPaneMenu === "function") this.onPaneMenu(menu, "more-options");
      if (typeof showTrackedWorkspaceMenu === "function") {
        showTrackedWorkspaceMenu(this.app, menu, moreBtn, ev, { useEventPosition: true });
      } else {
        menu.showAtMouseEvent(ev);
      }
    });

    // Tabs
    const tabsEl = contentEl.createDiv({ cls: "qs-tabs" });
    for (const tabId of Object.keys(STUDIO_TAB_BANNERS)) {
      const meta = STUDIO_TAB_BANNERS[tabId];
      const btn = tabsEl.createEl("button", {
        type: "button",
        cls: `qs-tab-btn${this.activeTab === tabId ? " is-active" : ""}`,
        text: meta.label,
      });
      btn.addEventListener("click", () => this.setActiveTab(tabId));
    }

    // Banner
    const meta = STUDIO_TAB_BANNERS[this.activeTab] || STUDIO_TAB_BANNERS.codebook;
    const banner = contentEl.createDiv({ cls: "qs-banner" });
    const gHost = banner.createDiv({ cls: "qs-banner-graphic" });
    appendSafeSvg(gHost, renderStudioTabBentoSVG(this.activeTab, theme));
    const bCopy = banner.createDiv({ cls: "qs-banner-copy" });
    bCopy.createSpan({ cls: "qs-banner-kicker", text: meta.kicker });
    bCopy.createEl("h3", { cls: "qs-banner-title", text: meta.title });
    bCopy.createDiv({ cls: "qs-banner-desc", text: meta.description });

    // Body
    const body = contentEl.createDiv({ cls: "qs-body" });
    if (this.activeTab === "codebook") this.renderCodebookTab(body);
    else if (this.activeTab === "memos") this.renderMemosTab(body);
    else if (this.activeTab === "media") this.renderMediaTab(body, theme);
    else if (this.activeTab === "analytics") this.renderAnalyticsTab(body, theme);
    else if (this.activeTab === "triangulation") this.renderTriangulationTab(body);
    else this.renderQdpxTab(body);
  }

  renderTriangulationTab(container) {
    const idx = this.plugin.index;
    const flatCodes = idx.flatCodes || [];
    const activeCode = this.selectedCodePath || (flatCodes[0] ? flatCodes[0].path : "");
    const tri = qdaCore.buildTriangulationMatrix(activeCode, idx.segments || [], idx.litRecords || []);
    const bucketFilter = this.triBucketFilter || "all";

    const bar = container.createDiv({ cls: "aa-edge-track is-fuchsia qs-tri-bar" });
    const trackItems = bar.createDiv({ cls: "aa-edge-track-items qs-tri-bar-items" });

    const themeOpts = [
      { value: "", label: `All coded themes (${idx.segments.length} segments)` },
      ...flatCodes.map((c) => ({
        value: c.path,
        label: `#${c.path} (${c.subtreeCount || c.directCount})`,
        swatchHex:
          (this.plugin.settings.codeDefs &&
            this.plugin.settings.codeDefs[c.path] &&
            this.plugin.settings.codeDefs[c.path].color) ||
          qdaCore.deterministicColor(c.path),
      })),
    ];
    createAvionicsSelect(trackItems, {
      app: this.app,
      cls: "qs-tri-theme-select",
      kicker: "THEME",
      heading: "Select Theme for Triangulation",
      ariaLabel: "Select theme for triangulation",
      value: activeCode,
      options: themeOpts,
      searchable: flatCodes.length > 6,
      onChange: (val) => {
        this.selectedCodePath = val;
        this.render();
      },
    });

    const pills = trackItems.createDiv({ cls: "qs-chip-row qs-tri-filter-group" });
    for (const [id, lbl, tip] of [
      ["all", `All (${tri.allMatches.length})`, "Show all triangulated literature notes across every epistemic stance"],
      ["confirming", `Confirming (${tri.confirming.length})`, "Filter to Confirming / corroborating literature notes"],
      ["extending", `Extending (${tri.extending.length})`, "Filter to Extending / elaborating literature notes"],
      ["discrepant", `Discrepant (${tri.discrepant.length})`, "Filter to Discrepant / contrasting counter-evidence notes"],
    ]) {
      const isAct = bucketFilter === id;
      const b = pills.createEl("button", {
        type: "button",
        cls: `qs-btn qs-tri-filter-btn is-${id}${isAct ? " is-active" : ""}`,
        text: lbl,
        attr: { "aria-pressed": isAct ? "true" : "false" },
      });
      setTip(b, tip, "bottom");
      b.addEventListener("click", () => {
        this.triBucketFilter = id;
        this.render();
      });
    }

    const actions = trackItems.createDiv({ cls: "qs-header-actions qs-tri-bar-actions" });
    const copyBtn = actions.createEl("button", { type: "button", cls: "qs-btn", text: "Copy Triangulated Block" });
    setTip(copyBtn, "Copy IRB-scrubbed Empirical × Literature Markdown synthesis block to clipboard", "bottom");
    copyBtn.addEventListener("click", async () => {
      let irbSt;
      try {
        irbSt = await this.plugin.loadIrbStore({ failClosed: true });
      } catch (err) {
        showWindowAwareNotice(copyBtn.ownerDocument, `⛔ ${(err && err.message) || err}`, 6500);
        return;
      }
      let md = qdaCore.buildTriangulatedBlockMarkdown(tri);
      if (irbSt && irbSt.enabled && irbSt.entries.length) md = irbCore.scrubTextWithShield(md, irbSt).text;
      const copied = await copyTextInHostWindow(copyBtn, md);
      showWindowAwareNotice(
        copyBtn.ownerDocument,
        copied ? `Copied triangulated synthesis block for #${tri.codePath}.` : "Clipboard unavailable."
      );
    });
    const sendBtn = actions.createEl("button", { type: "button", cls: "qs-btn mod-cta", text: "Send to Evidence Loom" });
    setTip(sendBtn, "Save synthesis block to _QDA_Exports/Triangulation/ and open Evidence Loom", "bottom");
    sendBtn.addEventListener("click", async () => {
      await this.plugin.sendTriangulationToLoom(tri);
    });
    const cartTriBtn = actions.createEl("button", { type: "button", cls: "qs-btn", text: "🎁 + Share Kit" });
    const triSlug = sanitizeSlug(tri.codePath || "triangulation");
    const triFileName = `Triangulation-${triSlug}.md`;
    bindObsidianShareKitToggle(cartTriBtn, this.app, {
      fileName: triFileName,
      labelIdle: "🎁 + Share Kit",
      labelLoaded: "✓ Share Kit",
      tipIdle: "Save IRB-scrubbed triangulated synthesis to _QDA_Exports/Triangulation/ and stage directly in the Share Kit Cart",
      tipLoaded: "Triangulated synthesis staged in Share Kit — click to remove",
      sourcePluginId: "qualitative-studio",
      sourcePluginName: "Qualitative Studio",
      stageId: "l1.5",
      buildAssets: async () => {
        const p = await this.plugin.sendTriangulationToLoom(tri, { openLoom: false });
        return p ? [p] : [];
      },
    });
    setTip(cartTriBtn, cartTriBtn.getAttribute("aria-label") || "Stage triangulated synthesis in Share Kit", "bottom");
    bar.createSpan({ cls: "aa-edge-track-kicker", text: "TRIANGULATION" });

    const split = container.createDiv({ cls: "qs-split qs-tri-split qs-resizable-split" });
    const triPct = Number(this.plugin.settings.triangulationSplitPct) || 45;
    split.style.setProperty("--qs-pane-left", `${triPct}%`);

    // Left: Empirical Participant Quotes
    const left = split.createDiv({ cls: "qs-panel" });
    const lHead = left.createDiv({ cls: "qs-panel-head" });
    lHead.createSpan({ cls: "qs-panel-title", text: `Empirical Participant Quotes (${tri.empiricalCount})` });
    const empList = left.createDiv({ cls: "qs-seg-list" });
    if (!tri.empiricalSegments.length) {
      empList.createDiv({ cls: "qs-muted", text: "No empirical segments coded under this theme yet." });
    } else {
      for (const s of tri.empiricalSegments.slice(0, 80)) {
        const card = empList.createDiv({ cls: "qs-seg-card qs-emp-quote-card" });
        const accentHex = (s.codes && s.codes[0] && qdaCore.deterministicColor(s.codes[0])) || "#e879f9";
        card.style.setProperty("--qs-seg-accent", accentHex);
        const topRow = card.createDiv({ cls: "qs-seg-meta" });
        if (s.speaker) topRow.createSpan({ cls: "qs-tri-speaker-lcd aa-lcd-readout", text: s.speaker });
        else topRow.createSpan({ cls: "qs-muted", text: s.docTitle });
        if (s.timestampStartSec != null) {
          const tsSec = Math.floor(s.timestampStartSec);
          const mm = String(Math.floor(tsSec / 60)).padStart(2, "0");
          const ss = String(tsSec % 60).padStart(2, "0");
          this.renderDualOpenCluster(topRow, {
            kind: "jump",
            prefixText: `[${mm}:${ss}]`,
            label: "JUMP",
            filePath: s.docPath,
            lineNumber: s.lineNumber,
            tabTip: `Jump to [${mm}:${ss}] in ${s.docPath} (line ${s.lineNumber}) in a new tab`,
            winTip: `Pop out ${s.docPath} at [${mm}:${ss}] (line ${s.lineNumber}) in a new window so Triangulation stays in view`,
          });
        }
        card.createDiv({ cls: "qs-seg-text", text: s.text });
        const foot = card.createDiv({ cls: "qs-seg-meta" });
        this.renderDualOpenCluster(foot, {
          kind: "note",
          label: `${s.docTitle}:${s.lineNumber}`,
          filePath: s.docPath,
          lineNumber: s.lineNumber,
          tabTip: `Open ${s.docPath} at line ${s.lineNumber} in a new tab (same window)`,
          winTip: `Open ${s.docPath} at line ${s.lineNumber} in a floating pop-out window (keeps Triangulation in view)`,
        });
      }
    }

    const resizer = split.createDiv({ cls: "qs-v-resizer" });
    setTip(resizer, "Drag to resize Empirical Quotes / Triangulated Literature panes (double-click to reset)", "top");
    this.attachPaneSplitter(resizer, split, "--qs-pane-left", 26, 70, 45, "triangulationSplitPct");

    // Right: Ranked Literature Notes (Confirming / Extending / Discrepant)
    const right = split.createDiv({ cls: "qs-panel" });
    const rHead = right.createDiv({ cls: "qs-panel-head" });
    rHead.createSpan({
      cls: "qs-panel-title",
      text: `Triangulated Literature (${tri.allMatches.length} matched across ${(idx.litRecords || []).length} notes)`,
    });
    const litList = right.createDiv({ cls: "qs-seg-list" });
    const visibleMatches = bucketFilter === "all" ? tri.allMatches : tri.allMatches.filter((m) => m.bucket === bucketFilter);
    if (!visibleMatches.length) {
      litList.createDiv({
        cls: "qs-muted",
        text: (idx.litRecords || []).length
          ? "No literature notes matched this theme/bucket yet. Broaden the theme or switch bucket filter to All."
          : "No Literature Notes with citekey/DOI/[!tnt-1..9] found in vault yet.",
      });
    } else {
      for (const m of visibleMatches.slice(0, 60)) {
        const card = litList.createDiv({ cls: `qs-seg-card qs-tri-card is-bucket-${m.bucket}` });
        const headRow = card.createDiv({ cls: "qs-tri-card-head" });
        headRow.createSpan({ cls: `qs-tri-pill is-${m.bucket}`, text: m.bucket.toUpperCase() });
        const citeSpan = headRow.createSpan({
          cls: `qs-tri-citekey is-${m.bucket}`,
          text: `@${m.citekey}${m.year ? ` (${m.year})` : ""}`,
        });
        setTip(citeSpan, `${m.title} — ${m.bucket} stance (${m.docPath})`, "top");

        const scoreBadge = headRow.createSpan({ cls: `qs-tri-score-badge aa-lcd-readout is-${m.bucket}` });
        scoreBadge.createSpan({ cls: "qs-tri-score-lbl", text: "Score:" });
        scoreBadge.createSpan({ cls: "qs-tri-score-val", text: String(m.score) });
        setTip(
          scoreBadge,
          `Triangulation relevance score: ${m.score} (matched terms: ${(m.matchedTerms || []).join(", ") || "theme overlap"})`,
          "top"
        );

        card.createDiv({ cls: "qs-tri-doc-title", text: m.title });
        const cleanExcerpt = String(m.excerpt || "")
          .replace(/<!--[\s\S]*?-->/g, " ")
          .replace(/<!--[^>]*$/g, " ")
          .replace(/<!--\s*TNT_META_START\s*--[^>]*?(?=[A-Z@])/g, " ")
          .replace(/<\/?[a-z][a-z0-9-]*\b[^>]*>/gi, " ")
          .replace(/<\/?[a-z][^>]*$/i, " ")
          .replace(/\[![a-z0-9_-]+\][+-]?\s*/gi, "")
          .replace(/\s+/g, " ")
          .trim()
          .replace(/^["'“”‘’]+|["'“”‘’]+$/g, "")
          .trim();
        card.createDiv({ cls: "qs-seg-text", text: `"${cleanExcerpt}"` });
        const foot = card.createDiv({ cls: "qs-seg-meta" });
        const terms = foot.createDiv({ cls: "qs-chip-row" });
        const seenTerms = new Set();
        for (const rawTerm of m.matchedTerms || []) {
          const cleanTerm = String(rawTerm || "").trim().replace(/^#+/, "");
          if (!cleanTerm) continue;
          const lowKey = cleanTerm.toLowerCase();
          if (seenTerms.has(lowKey)) continue;
          seenTerms.add(lowKey);
          terms.createSpan({ cls: "qs-code-chip", text: `#${cleanTerm}` });
        }
        this.renderDualOpenCluster(foot, {
          kind: "note",
          label: "Open Source Note",
          filePath: m.docPath,
          lineNumber: 1,
          tabTip: `Open Literature Note ${m.docPath} in a new tab (same window)`,
          winTip: `Open Literature Note ${m.docPath} in a floating pop-out window (keeps Triangulation in view)`,
        });
      }
    }
  }

  renderCodebookTab(container) {
    const idx = this.plugin.index;
    const isCollapsed = Boolean(this.codebookCollapsed);
    const split = container.createDiv({
      cls: `qs-split qs-codebook-split${isCollapsed ? " is-drawer-collapsed" : " qs-resizable-split"}`,
    });
    const cbPct = Number(this.plugin.settings.codebookSplitPct) || 31;
    split.style.setProperty("--qs-pane-left", `${cbPct}%`);

    // Left panel: Hierarchical Tree Drawer
    const left = split.createDiv({ cls: "qs-panel qs-codebook-drawer" });
    const leftHead = left.createDiv({ cls: "qs-panel-head" });
    const leftTitleGroup = leftHead.createDiv({ cls: "qs-card-title-group" });
    const toggleDrawerBtn = leftTitleGroup.createEl("button", {
      type: "button",
      cls: "qs-btn qs-drawer-toggle-btn",
      text: isCollapsed ? "◨" : "◧",
    });
    setTip(toggleDrawerBtn, isCollapsed ? "Expand Codebook Tree drawer" : "Collapse Codebook Tree drawer to maximize segment reading area");
    toggleDrawerBtn.addEventListener("click", () => {
      this.codebookCollapsed = !this.codebookCollapsed;
      this.render();
    });

    if (!isCollapsed) {
      leftTitleGroup.createSpan({ cls: "qs-panel-title", text: `Codebook tree (${idx.flatCodes.length})` });
      const leftActs = leftHead.createDiv({ cls: "qs-chip-row" });
      const shareQdcBtn = leftActs.createEl("button", {
        type: "button",
        cls: "qs-btn",
        text: "🎁 + Share Kit (.qdc)",
      });
      const todayQdcFile = `codebook-${new Date().toISOString().slice(0, 10)}.qdc`;
      bindObsidianShareKitToggle(shareQdcBtn, this.app, {
        fileName: todayQdcFile,
        labelIdle: "🎁 + Share Kit (.qdc)",
        labelLoaded: "✓ Share Kit (.qdc)",
        tipIdle: "Export REFI-QDA 1.0 inductive codebook (.qdc) to _QDA_Exports/ and stage directly into the Colleague Share Kit (/01_Codebook/)",
        tipLoaded: "Codebook (.qdc) staged in Share Kit — click to remove",
        sourcePluginId: "qualitative-studio",
        sourcePluginName: "Qualitative Studio",
        stageId: "l1.5",
        buildAssets: async () => {
          const outPath = await this.plugin.exportQdcToVault();
          return outPath ? [outPath] : [];
        },
      });
      setTip(shareQdcBtn, shareQdcBtn.getAttribute("aria-label") || "Stage REFI-QDA codebook (.qdc) in Share Kit", "bottom");

      const addCodeBtn = leftActs.createEl("button", { type: "button", cls: "qs-btn mod-cta", text: "+ New code" });
      addCodeBtn.addEventListener("click", () => {
        openModalInWindow(
          new QuickCodeSelectionModal(this.app, {
            title: "Register code in codebook",
            existingCodes: idx.flatCodes.map((c) => c.path),
            onPick: async (codePath) => {
              this.plugin.settings.codeDefs[codePath] = this.plugin.settings.codeDefs[codePath] || {
                color: qdaCore.deterministicColor(codePath),
                description: "",
              };
              await this.plugin.saveSettings();
              await this.plugin.rebuildIndex();
              this.selectedCodePath = codePath;
              this.render();
            },
          }),
          addCodeBtn
        );
      });

      const maxCodeCount = Math.max(1, ...idx.flatCodes.map((n) => n.subtreeCount || n.directCount || 0));
      const treeWrap = left.createDiv({ cls: "qs-tree" });
      if (idx.codeTree.length === 0) {
        treeWrap.createDiv({
          cls: "qs-muted",
          text: "No codes found yet. Highlight text in any note with ==excerpt== #code/subcode or click + New code.",
        });
      } else {
        const allRow = treeWrap.createDiv({
          cls: `qs-tree-row${!this.selectedCodePath ? " is-selected" : ""}`,
        });
        allRow.createSpan({ cls: "qs-tree-name", text: "All coded segments" });
        allRow.createSpan({ cls: "qs-tree-count", text: String(idx.segments.length) });
        allRow.addEventListener("click", () => {
          this.selectedCodePath = "";
          this.render();
        });

        const renderNodes = (nodes) => {
          for (const node of nodes) {
            const countVal = node.subtreeCount || node.directCount || 0;
            const sparkPct = Math.round((countVal / maxCodeCount) * 100);
            const row = treeWrap.createDiv({
              cls: `qs-tree-row has-spark${node.depth > 0 ? " is-nested" : ""}${this.selectedCodePath === node.path ? " is-selected" : ""}`,
            });
            row.style.setProperty("padding-left", `${8 + node.depth * 15}px`);
            row.style.setProperty("--qs-spark-w", `${sparkPct}%`);
            row.style.setProperty("--qs-dot-color", node.color || "#e879f9");
            row.setAttribute("draggable", "true");
            row.dataset.codePath = node.path;
            setTip(row, `Drag onto another code to preview merge/rename (#${node.path})`, "right");

            if (node.children.length > 0) {
              const collapsed = this.collapsedCodes.has(node.key);
              const chev = row.createSpan({ cls: "qs-muted qs-tree-chev", text: collapsed ? "▸" : "▾" });
              chev.addEventListener("click", (ev) => {
                ev.stopPropagation();
                if (collapsed) this.collapsedCodes.delete(node.key);
                else this.collapsedCodes.add(node.key);
                this.render();
              });
            }

            const dot = row.createSpan({ cls: "qs-dot" });
            dot.style.setProperty("--qs-dot-color", node.color || "#e879f9");
            row.createSpan({ cls: "qs-tree-name", text: node.name });
            row.createSpan({
              cls: "qs-tree-count",
              text: node.children.length > 0 ? `${node.directCount} (${node.subtreeCount})` : String(node.directCount),
            });

            row.addEventListener("click", () => {
              this.selectedCodePath = node.path;
              this.render();
            });
            row.addEventListener("dragstart", (ev) => {
              this.dragSourceCode = node.path;
              if (ev.dataTransfer) ev.dataTransfer.setData("text/plain", node.path);
            });
            row.addEventListener("dragover", (ev) => {
              if (this.dragSourceCode && this.dragSourceCode !== node.path) {
                ev.preventDefault();
                row.addClass("is-drop-target");
              }
            });
            row.addEventListener("dragleave", () => row.removeClass("is-drop-target"));
            row.addEventListener("drop", (ev) => {
              ev.preventDefault();
              row.removeClass("is-drop-target");
              const src = this.dragSourceCode || (ev.dataTransfer && ev.dataTransfer.getData("text/plain")) || "";
              this.dragSourceCode = "";
              if (src && src !== node.path) {
                this.openRenameMergeModal(src, node.path);
              }
            });

            if (node.children.length > 0 && !this.collapsedCodes.has(node.key)) {
              renderNodes(node.children);
            }
          }
        };
        renderNodes(idx.codeTree);
      }
    } else {
      const rail = left.createDiv({ cls: "qs-collapsed-rail-label", text: `${idx.flatCodes.length} codes` });
      rail.addEventListener("click", () => {
        this.codebookCollapsed = false;
        this.render();
      });
    }

    if (!isCollapsed) {
      const resizer = split.createDiv({ cls: "qs-v-resizer" });
      setTip(resizer, "Drag to resize Codebook Tree / Coded Segments panes (double-click to reset)");
      this.attachPaneSplitter(resizer, split, "--qs-pane-left", 20, 52, 31, "codebookSplitPct");
    }

    // Right panel: Filtered segments + actions
    const right = split.createDiv({ cls: "qs-panel" });
    const rightHead = right.createDiv({ cls: "qs-panel-head" });
    rightHead.createSpan({
      cls: "qs-panel-title",
      text: this.selectedCodePath ? `#${this.selectedCodePath}` : "All coded segments",
    });

    const actBtns = rightHead.createDiv({ cls: "qs-header-actions" });
    if (this.selectedCodePath) {
      const rmBtn = actBtns.createEl("button", { type: "button", cls: "qs-btn", text: "Rename / Merge…" });
      rmBtn.addEventListener("click", () => this.openRenameMergeModal(this.selectedCodePath, "", rmBtn));

      const spBtn = actBtns.createEl("button", { type: "button", cls: "qs-btn", text: "Split…" });
      spBtn.addEventListener("click", () => this.openSplitModal(this.selectedCodePath, spBtn));

      const memoBtn = actBtns.createEl("button", { type: "button", cls: "qs-btn mod-cta", text: "+ Memo" });
      memoBtn.addEventListener("click", () => {
        openModalInWindow(
          new NewMemoModal(this.app, {
            initialCodes: [this.selectedCodePath],
            onCreate: async (payload) => {
              await this.plugin.createAnalyticalMemo(payload);
              this.render();
            },
          }),
          memoBtn
        );
      });
    } else {
      const rmHintBtn = actBtns.createEl("button", { type: "button", cls: "qs-btn", text: "Rename / Merge…" });
      rmHintBtn.disabled = idx.flatCodes.length === 0;
      rmHintBtn.addEventListener("click", () => {
        if (idx.flatCodes.length > 0) {
          this.openRenameMergeModal(idx.flatCodes[0].path, "", rmHintBtn);
        }
      });
    }

    const filterTrack = right.createDiv({ cls: "aa-edge-track is-fuchsia qs-seg-filter-track" });
    const filterItems = filterTrack.createDiv({ cls: "aa-edge-track-items" });
    const searchInp = filterItems.createEl("input", {
      type: "search",
      cls: "qs-input qs-track-search",
      placeholder: "Filter segments by excerpt, document, or code…",
    });
    searchInp.setAttribute("aria-label", "Filter coded segments");
    searchInp.value = this.searchQuery;
    filterTrack.createSpan({ cls: "aa-edge-track-kicker", text: "CODED SEGMENTS" });
    searchInp.addEventListener("input", () => {
      this.searchQuery = searchInp.value;
      renderSegments();
    });

    const segList = right.createDiv({ cls: "qs-seg-list" });
    const renderSegments = () => {
      segList.empty();
      const q = this.searchQuery.trim().toLowerCase();
      const filtered = idx.segments.filter((s) => {
        if (this.selectedCodePath && !s.codes.some((c) => qdaCore.isDescendantOrSelf(c, this.selectedCodePath))) {
          return false;
        }
        if (q) {
          const hay = `${s.text} ${s.docTitle} ${s.docPath} ${s.codes.join(" ")}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      if (filtered.length === 0) {
        if (idx.segments.length === 0) {
          const emptyBox = segList.createDiv({ cls: "qs-empty-segments" });
          emptyBox.createDiv({
            cls: "qs-muted",
            text: "No coded segments in vault yet. Code notes with ==excerpt== #code, use Taxonomy Note-Taker (Alt+1..9 / #subcode), or load the interactive 24-second interview demo:",
          });
          const demoBtn = emptyBox.createEl("button", {
            type: "button",
            cls: "qs-btn mod-cta",
            text: "🧪 Try Media & Transcript Demo",
          });
          demoBtn.addEventListener("click", () => {
            void this.plugin.loadDemoInterview();
          });
        } else {
          segList.createDiv({ cls: "qs-muted", text: "No coded segments match this filter." });
        }
        return;
      }
      for (const s of filtered.slice(0, 120)) {
        const card = segList.createDiv({ cls: "qs-seg-card qs-accented-seg" });
        const leadCode = s.codes && s.codes[0] ? s.codes[0] : "";
        const leadDef = leadCode && (this.plugin.settings.codeDefs[leadCode] || null);
        card.style.setProperty(
          "--qs-seg-accent",
          (leadDef && leadDef.color) || (leadCode ? qdaCore.deterministicColor(leadCode) : "#e879f9")
        );
        card.createDiv({ cls: "qs-seg-text", text: s.text });
        const metaRow = card.createDiv({ cls: "qs-seg-meta" });
        const chips = metaRow.createDiv({ cls: "qs-chip-row" });
        for (const c of s.codes) {
          const chip = chips.createEl("button", { type: "button", cls: "qs-code-chip", text: `#${c}` });
          setTip(chip, `Filter by #${c}`);
          chip.addEventListener("click", () => {
            this.selectedCodePath = c;
            this.render();
          });
        }
        const actions = metaRow.createDiv({ cls: "qs-chip-row" });
        this.renderDualOpenCluster(actions, {
          kind: "note",
          label: `${s.docTitle}:${s.lineNumber}`,
          filePath: s.docPath,
          lineNumber: s.lineNumber,
          tabTip: `Open ${s.docPath} at line ${s.lineNumber} in a new tab`,
          winTip: `Open ${s.docPath} at line ${s.lineNumber} in a pop-out window (keeps Codebook in view)`,
        });
        const copyBtn = actions.createEl("button", { type: "button", cls: "qs-btn", text: "Copy" });
        setTip(copyBtn, "Copy verbatim excerpt to clipboard");
        copyBtn.addEventListener("click", async () => {
          const copied = await copyTextInHostWindow(copyBtn, s.text);
          showWindowAwareNotice(copyBtn.ownerDocument, copied ? "Excerpt copied." : "Clipboard unavailable.");
        });
      }
      if (filtered.length > 120) {
        segList.createDiv({ cls: "qs-muted", text: `Showing first 120 of ${filtered.length} segments.` });
      }
    };
    renderSegments();
  }

  async openRenameMergeModal(sourceCode, initialTarget, sourceEl) {
    await this.plugin.refreshDirtyDocsIfNeeded();
    openModalInWindow(
      new CodeRenameMergeModal(this.app, {
        sourceCode,
        initialTarget,
        documents: this.plugin.index.documents,
        existingCodes: (this.plugin.index.flatCodes || []).map((c) => c.path),
        onOpenNote: (filePath, lineNumber, newWin, btnEl) => {
          void this.plugin.openNoteAtLine(filePath, lineNumber, { newWindow: Boolean(newWin), sourceEl: btnEl });
        },
        onApply: async (plan) => {
          await this.plugin.applyFileDiffs(plan.fileDiffs, `${plan.mode} #${plan.sourceCode} → #${plan.targetCode}`, {
            renameSpec: {
              sourceCode: plan.sourceCode,
              targetCode: plan.targetCode,
              cascade: Boolean(plan.cascade),
            },
          });
          this.selectedCodePath = plan.targetCode;
          this.render();
        },
      }),
      sourceEl || this.contentEl
    );
  }

  async openSplitModal(sourceCode, sourceEl) {
    await this.plugin.refreshDirtyDocsIfNeeded();
    const directSegs = this.plugin.index.segments.filter((s) =>
      s.codes.some((c) => c.toLowerCase() === sourceCode.toLowerCase())
    );
    const subtreeSegs = this.plugin.index.segments.filter((s) =>
      s.codes.some((c) => qdaCore.isDescendantOrSelf(c, sourceCode))
    );
    openModalInWindow(
      new CodeSplitModal(this.app, {
        sourceCode,
        segments: directSegs,
        subtreeSegments: subtreeSegs,
        documents: this.plugin.index.documents,
        onOpenNote: (filePath, lineNumber, newWin, btnEl) => {
          void this.plugin.openNoteAtLine(filePath, lineNumber, { newWindow: Boolean(newWin), sourceEl: btnEl });
        },
        onApply: async (plan) => {
          await this.plugin.applyFileDiffs(plan.fileDiffs, `split #${sourceCode}`, { isSplit: true });
          this.render();
        },
      }),
      sourceEl || this.contentEl
    );
  }

  renderMemosTab(container) {
    const idx = this.plugin.index;
    const standaloneCount = idx.memos.filter((m) => m.kind === "standalone").length;
    const inlineCount = idx.memos.length - standaloneCount;
    const kindFilter = this.memoKindFilter || "all";

    const bar = container.createDiv({ cls: "aa-edge-track is-violet qs-memo-track" });
    const items = bar.createDiv({ cls: "aa-edge-track-items" });

    const kindGroup = items.createDiv({ cls: "qs-chip-row" });
    for (const [id, lbl] of [
      ["all", `All (${idx.memos.length})`],
      ["standalone", `Memo notes (${standaloneCount})`],
      ["inline", `Inline [!memo] (${inlineCount})`],
    ]) {
      const b = kindGroup.createEl("button", {
        type: "button",
        cls: `qs-btn${kindFilter === id ? " is-active-mode" : ""}`,
        text: lbl,
      });
      b.addEventListener("click", () => {
        this.memoKindFilter = id;
        this.render();
      });
    }

    const search = items.createEl("input", {
      type: "search",
      cls: "qs-input qs-track-search",
      placeholder: "Filter analytical memos by title, code, or text…",
    });
    search.setAttribute("aria-label", "Filter analytical memos");
    search.value = this.memoSearch;

    const newBtn = items.createEl("button", { type: "button", cls: "qs-btn mod-cta", text: "+ New analytical memo" });
    newBtn.addEventListener("click", () => {
      openModalInWindow(
        new NewMemoModal(this.app, {
          initialCodes: this.selectedCodePath ? [this.selectedCodePath] : [],
          onCreate: async (payload) => {
            await this.plugin.createAnalyticalMemo(payload);
            this.render();
          },
        }),
        newBtn
      );
    });
    bar.createSpan({ cls: "aa-edge-track-kicker", text: "MEMO STUDIO" });

    const grid = container.createDiv({ cls: "qs-memo-grid" });
    const draw = () => {
      grid.empty();
      const q = this.memoSearch.trim().toLowerCase();
      const list = idx.memos.filter((m) => {
        if (kindFilter === "standalone" && m.kind !== "standalone") return false;
        if (kindFilter === "inline" && m.kind === "standalone") return false;
        if (!q) return true;
        return `${m.title} ${m.body} ${m.codes.join(" ")} ${m.filePath}`.toLowerCase().includes(q);
      });
      if (list.length === 0) {
        grid.createDiv({
          cls: "qs-muted",
          text: "No analytical memos match. Create one above or add a > [!memo] callout in any note.",
        });
        return;
      }
      for (const m of list) {
        const card = grid.createDiv({
          cls: `qs-memo-card ${m.kind === "standalone" ? "is-standalone" : "is-inline-callout"}`,
        });
        const head = card.createDiv({ cls: "qs-panel-head qs-memo-card-head" });
        const titleEl = head.createSpan({ cls: "qs-memo-title", text: m.title });
        setTip(titleEl, m.title);
        head.createSpan({
          cls: `qs-badge qs-memo-kind-badge ${m.kind === "standalone" ? "is-accent" : "is-ok"}`,
          text: m.kind === "standalone" ? "Memo note" : "Inline callout",
        });
        let cleanMemoExcerpt = String(m.excerpt || "")
          .replace(/^#+\s+/, "")
          .replace(/\s+#{1,6}\s+/g, " · ")
          .trim();
        if (m.title && cleanMemoExcerpt.toLowerCase().startsWith(String(m.title).trim().toLowerCase())) {
          const rest = cleanMemoExcerpt.slice(String(m.title).trim().length).replace(/^[\s·:—–-]+/, "").trim();
          if (rest) cleanMemoExcerpt = rest;
        }
        card.createDiv({ cls: "qs-seg-text qs-memo-excerpt", text: cleanMemoExcerpt || "(empty)" });
        if (m.codes.length > 0) {
          const chips = card.createDiv({ cls: "qs-chip-row qs-memo-chips" });
          for (const c of m.codes) {
            const ch = chips.createSpan({ cls: "qs-code-chip", text: `#${c}` });
            setTip(ch, `#${c}`);
          }
        }
        const foot = card.createDiv({ cls: "qs-seg-meta qs-memo-foot" });
        const shortFile = String(m.filePath || "").split("/").pop() || m.filePath;
        const pathSpan = foot.createSpan({ cls: "qs-muted qs-memo-path", text: `${shortFile}:${m.lineNumber}` });
        setTip(pathSpan, `${m.filePath}:${m.lineNumber}`);
        this.renderDualOpenCluster(foot, {
          kind: "note",
          label: "Open",
          filePath: m.filePath,
          lineNumber: m.lineNumber,
          tabTip: `Open ${m.filePath} at line ${m.lineNumber} in a new tab (same window)`,
          winTip: `Open ${m.filePath} at line ${m.lineNumber} in a floating pop-out window (keeps Analytical Memos in view)`,
        });
      }
    };
    search.addEventListener("input", () => {
      this.memoSearch = search.value;
      draw();
    });
    draw();
  }

  renderMediaTab(container, theme) {
    const mediaFiles = this.app.vault.getFiles().filter((f) => {
      const ext = (f.extension || "").toLowerCase();
      return AUDIO_EXTS.has(ext) || VIDEO_EXTS.has(ext);
    });
    const transcriptFiles = this.app.vault.getFiles().filter((f) => {
      const ext = (f.extension || "").toLowerCase();
      return TRANSCRIPT_EXTS.has(ext);
    });
    const mdTranscriptFiles = [];
    const seenTx = new Set();
    const looksLikeTranscript = (content) =>
      /^qs_type:\s*transcript\b/m.test(content) || /\[\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?\s*[-–—]/.test(content);
    for (const d of this.plugin.index.documents) {
      if (looksLikeTranscript(d.content)) {
        mdTranscriptFiles.push(d);
        seenTx.add(d.path);
      }
    }
    // Also surface converted transcripts inside importsFolder or _QDA_Demo even if excluded from main codebook scan
    for (const extra of this.plugin.extraTranscriptDocs || []) {
      if (extra && extra.path && !seenTx.has(extra.path) && looksLikeTranscript(extra.content)) {
        mdTranscriptFiles.push(extra);
        seenTx.add(extra.path);
      }
    }

    const ctrlPanel = container.createDiv({ cls: "qs-panel" });
    const barWrap = ctrlPanel.createDiv({ cls: "aa-edge-track is-cyan qs-media-track" });
    const bar = barWrap.createDiv({ cls: "aa-edge-track-items" });

    const mediaOpts = [
      { value: "", label: mediaFiles.length ? "Select media file…" : "No audio/video files in vault" },
      ...mediaFiles.map((f) => ({
        value: f.path,
        label: f.name || f.path,
        desc: f.path && f.path !== f.name ? f.path : "",
      })),
    ];
    createAvionicsSelect(bar, {
      app: this.app,
      cls: "qs-media-avio-sel",
      kicker: "MEDIA",
      heading: "Select Vault Audio or Video",
      ariaLabel: "Select vault audio or video file",
      value: this.selectedMediaPath || "",
      options: mediaOpts,
      searchable: mediaFiles.length > 6,
      onChange: (val) => {
        this.selectedMediaPath = val;
        this.waveformPeaks = null;
        this.mediaCurrentTimeSec = 0;
        void this.decodeSelectedMediaPeaks().then(() => this.render());
        this.render();
      },
    });

    const txOpts = [
      { value: "", label: mdTranscriptFiles.length ? "Select transcript note…" : "No timestamped Markdown notes" },
      ...mdTranscriptFiles.map((d) => ({
        value: d.path,
        label: d.title || d.path,
        desc: d.path,
      })),
    ];
    createAvionicsSelect(bar, {
      app: this.app,
      cls: "qs-media-avio-sel",
      kicker: "TRANSCRIPT",
      heading: "Select Markdown Transcript",
      ariaLabel: "Select Markdown transcript note",
      value: this.selectedTranscriptPath || "",
      options: txOpts,
      searchable: mdTranscriptFiles.length > 6,
      onChange: (val) => {
        this.selectedTranscriptPath = val;
        this.render();
      },
    });

    const rateStrip = bar.createDiv({
      cls: "qs-segmented-strip qs-speed-strip",
      attr: { role: "group", "aria-label": "Playback speed" },
    });
    for (const r of [0.75, 1, 1.25, 1.5, 2]) {
      const rBtn = rateStrip.createEl("button", {
        type: "button",
        cls: `qs-seg-btn${Number(this.mediaRate) === r ? " is-active" : ""}`,
        text: `${r}×`,
        attr: { "aria-pressed": Number(this.mediaRate) === r ? "true" : "false" },
      });
      setTip(rBtn, `Playback speed ${r}×`);
      rBtn.addEventListener("click", () => {
        this.mediaRate = r;
        if (this.mediaEl) this.mediaEl.playbackRate = r;
        this.render();
      });
    }

    // Convert .vtt/.srt/Whisper .json with live progress bar
    if (transcriptFiles.length > 0) {
      const impSel = createAvionicsSelect(bar, {
        app: this.app,
        cls: "qs-media-avio-sel",
        kicker: "IMPORT",
        heading: "Convert .vtt / .srt / Whisper .json",
        ariaLabel: "Select .vtt, .srt, or Whisper .json file to convert",
        disabled: Boolean(this.importProgress && !this.importProgress.done),
        value: "",
        options: [
          { value: "", label: "Import .vtt / .srt / .json…" },
          ...transcriptFiles.map((tf) => ({
            value: tf.path,
            label: tf.name || tf.path,
            desc: tf.path,
          })),
        ],
        searchable: transcriptFiles.length > 6,
        onChange: (chosen) => {
          if (!chosen) return;
          impSel.value = "";
          void (async () => {
            const updateProg = (pct, label, done) => {
              this.importProgress = { pct, label, done: Boolean(done) };
              this.render();
            };
            updateProg(18, `Step 1/3 · Reading & parsing ${chosen}…`, false);
            await new Promise((r) => window.setTimeout(r, 20));
            const outPath = await this.plugin.convertTranscriptToMarkdown(chosen, this.selectedMediaPath, updateProg);
            if (outPath) {
              this.selectedTranscriptPath = outPath;
              updateProg(100, `Converted & loaded ${outPath}`, true);
              window.setTimeout(() => {
                if (this.importProgress && this.importProgress.done) {
                  this.importProgress = null;
                  this.render();
                }
              }, 2200);
            } else {
              this.importProgress = null;
              this.render();
            }
          })();
        },
      });
    }

    // 1-Click Interactive Audio + Transcript Demo Sandbox
    const isDemoActive =
      String(this.selectedMediaPath || "").startsWith("_QDA_Demo/") ||
      String(this.selectedTranscriptPath || "").startsWith("_QDA_Demo/");
    const demoBtn = bar.createEl("button", {
      type: "button",
      cls: `qs-btn${!this.selectedMediaPath && !this.selectedTranscriptPath ? " mod-cta" : ""}`,
      text: isDemoActive ? "Reload Demo" : "Load Demo Interview",
    });
    setTip(demoBtn, "Generate a playable 24s synthetic audio clip + 6 synced transcript cues inside _QDA_Demo/ to test playback & cue coding");
    demoBtn.addEventListener("click", () => {
      void this.plugin.loadDemoInterview();
    });
    barWrap.createSpan({ cls: "aa-edge-track-kicker", text: "STUDIO TRANSPORT" });

    if (isDemoActive) {
      const demoBanner = ctrlPanel.createDiv({ cls: "qs-demo-banner" });
      demoBanner.createSpan({
        cls: "qs-demo-banner-txt",
        text: "🧪 Offline Demo Track — Uses gentle synthesized acoustic turn chimes (zero external audio downloads). Click Speak Demo to hear all 6 interview turns read aloud, or pick your own .mp3/.wav + .vtt/.srt.",
      });
      const demoActs = demoBanner.createDiv({ cls: "qs-demo-banner-acts" });
      const speakBtn = demoActs.createEl("button", {
        type: "button",
        cls: `qs-btn${this.demoTtsPlaying ? " is-active" : ""}`,
        text: this.demoTtsPlaying ? "⏹ Stop Speaking" : "🔊 Speak Demo (TTS)",
      });
      setTip(speakBtn, "Read the 6 demo interview turns aloud with distinct Interviewer & Participant voices synced to the waveform");
      speakBtn.addEventListener("click", () => {
        if (this.demoTtsPlaying) {
          this.stopDemoSpeech();
          this.render();
        } else {
          this.speakDemoCues(coloredCues);
        }
      });
      const clearDemoBtn = demoActs.createEl("button", {
        type: "button",
        cls: "qs-btn",
        text: "Clear Demo",
      });
      setTip(clearDemoBtn, "Remove _QDA_Demo/ files and exit Demo Interview mode");
      clearDemoBtn.addEventListener("click", () => {
        this.stopDemoSpeech();
        void this.plugin.clearDemoInterview();
      });
    }

    // Live Import Progress Bar (visible during .vtt/.srt/.json conversion)
    if (this.importProgress) {
      const progWrap = ctrlPanel.createDiv({ cls: `qs-progress-wrap${this.importProgress.done ? " is-done" : ""}` });
      const progTop = progWrap.createDiv({ cls: "qs-progress-head" });
      progTop.createSpan({ cls: "qs-progress-label", text: this.importProgress.label });
      progTop.createSpan({ cls: "qs-progress-pct", text: `${Math.round(this.importProgress.pct)}%` });
      const track = progWrap.createDiv({ cls: "qs-progress-track" });
      const fill = track.createDiv({ cls: "qs-progress-fill" });
      fill.style.setProperty("--qs-prog-pct", `${Math.max(4, Math.min(100, this.importProgress.pct))}%`);
    }

    // Current Markdown transcript cues
    const txDoc = mdTranscriptFiles.find((d) => d.path === this.selectedTranscriptPath) || null;
    const cues = txDoc ? txCore.parseMarkdownTranscriptCues(txDoc.content) : [];
    const coloredCues = cues.map((c) => ({
      ...c,
      color: c.codes.length > 0 ? qdaCore.deterministicColor(c.codes[0]) : "#e879f9",
    }));

    // HTML5 Media Element
    if (this.selectedMediaPath) {
      const af = this.app.vault.getAbstractFileByPath(this.selectedMediaPath);
      if (af instanceof TFile) {
        const isVideo = VIDEO_EXTS.has((af.extension || "").toLowerCase());
        const mediaEl = ctrlPanel.createEl(isVideo ? "video" : "audio", {
          cls: "qs-media-player",
          attr: { controls: "true", preload: "metadata" },
        });
        mediaEl.src = this.app.vault.getResourcePath(af);
        mediaEl.playbackRate = this.mediaRate;
        this.mediaEl = mediaEl;
        mediaEl.addEventListener("loadedmetadata", () => {
          if (Number.isFinite(mediaEl.duration) && mediaEl.duration > 0) {
            this.mediaDurationSec = mediaEl.duration;
            drawWave();
          }
        });
        mediaEl.addEventListener("timeupdate", () => {
          this.mediaCurrentTimeSec = mediaEl.currentTime || 0;
          updatePlayheadOnly();
          highlightActiveCue();
        });
      }
    }

    // Interactive Waveform SVG
    const waveHost = ctrlPanel.createDiv({ cls: "qs-waveform-host" });
    setTip(waveHost, "Click anywhere on the waveform to seek playback");
    const maxCueEnd = cues.length > 0 ? Math.max(...cues.map((c) => c.endSec)) : 60;
    const effDuration = this.mediaEl && Number.isFinite(this.mediaEl.duration) && this.mediaEl.duration > 0
      ? this.mediaEl.duration
      : Math.max(60, maxCueEnd);
    this.mediaDurationSec = effDuration;

    const drawWave = () => {
      waveHost.empty();
      appendSafeSvg(
        waveHost,
        txCore.renderWaveformSVG(this.waveformPeaks || txCore.downsampleAudioPeaks(null, 120), {
          theme,
          durationSec: this.mediaDurationSec,
          currentTimeSec: this.mediaCurrentTimeSec,
          cues: coloredCues,
          showCueBands: this.plugin.settings.showWaveformCueBands !== false,
        })
      );
    };
    const updatePlayheadOnly = () => {
      const svg = waveHost.querySelector("svg");
      const line = svg && svg.querySelector(".qs-wf-playhead");
      const dot = svg && svg.querySelector(".qs-wf-playhead-dot");
      const curTxt = svg && svg.querySelector(".qs-wf-time-cur");
      if (!line || !dot) {
        drawWave();
        return;
      }
      const dur = Number.isFinite(this.mediaDurationSec) && this.mediaDurationSec > 0 ? this.mediaDurationSec : 60;
      const cur = Math.max(0, Math.min(dur, Number(this.mediaCurrentTimeSec) || 0));
      const playX = (12 + (cur / dur) * (640 - 24)).toFixed(1);
      line.setAttribute("x1", playX);
      line.setAttribute("x2", playX);
      dot.setAttribute("cx", playX);
      if (curTxt) curTxt.textContent = txCore.formatSecondsToTimestamp(cur, false);
    };
    drawWave();

    waveHost.addEventListener("click", (ev) => {
      const rect = waveHost.getBoundingClientRect();
      if (rect.width <= 0) return;
      const frac = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
      const seekSec = frac * this.mediaDurationSec;
      this.mediaCurrentTimeSec = seekSec;
      if (this.mediaEl) this.mediaEl.currentTime = seekSec;
      drawWave();
      highlightActiveCue();
    });

    // Cue list
    const cuePanel = container.createDiv({ cls: "qs-panel" });
    cuePanel.style.setProperty("margin-top", "10px");
    const cueHead = cuePanel.createDiv({ cls: "qs-panel-head" });
    cueHead.createSpan({ cls: "qs-panel-title", text: `Transcript cues (${cues.length})` });
    if (txDoc && txDoc.path) {
      this.renderDualOpenCluster(cueHead, {
        kind: "note",
        label: txDoc.title || txDoc.path.split("/").pop() || "Open Transcript",
        filePath: txDoc.path,
        lineNumber: 1,
        tabTip: `Open transcript ${txDoc.path} in a new tab (same window)`,
        winTip: `Open transcript ${txDoc.path} in a floating pop-out window (keeps Media & Transcript in view)`,
      });
    }
    const cueList = cuePanel.createDiv({ cls: "qs-cue-list" });
    const cueEls = [];

    const highlightActiveCue = () => {
      const activeIdx = txCore.findActiveCueIndex(cues, this.mediaCurrentTimeSec);
      for (let i = 0; i < cueEls.length; i++) {
        if (i === activeIdx) cueEls[i].addClass("is-active");
        else cueEls[i].removeClass("is-active");
      }
    };

    if (cues.length === 0) {
      cueList.createDiv({
        cls: "qs-muted",
        text: "Select a timestamped Markdown transcript above (or convert a .vtt/.srt file) to view and code synced cues.",
      });
    } else {
      for (const c of cues) {
        const row = cueList.createDiv({ cls: `qs-cue-row${c.codes.length > 0 ? " qs-accented-seg" : ""}` });
        if (c.codes.length > 0) {
          row.style.setProperty("--qs-seg-accent", qdaCore.deterministicColor(c.codes[0]));
        }
        cueEls.push(row);
        const tsBtn = row.createEl("button", {
          type: "button",
          cls: "qs-btn qs-cue-ts",
          text: txCore.formatSecondsToTimestamp(c.startSec, false),
        });
        setTip(tsBtn, "Seek media playback to this cue timestamp");
        tsBtn.addEventListener("click", () => {
          this.mediaCurrentTimeSec = c.startSec;
          if (this.mediaEl) this.mediaEl.currentTime = c.startSec;
          drawWave();
          highlightActiveCue();
        });
        const body = row.createDiv({ cls: "qs-cue-body" });
        body.createDiv({
          cls: "qs-seg-text",
          text: c.speaker ? `${c.speaker}: ${c.text}` : c.text,
        });
        const metaRow = body.createDiv({ cls: "qs-seg-meta" });
        const chipRow = metaRow.createDiv({ cls: "qs-chip-row" });
        for (const code of c.codes) {
          const ch = chipRow.createSpan({ cls: "qs-code-chip", text: `#${code}` });
          setTip(ch, `#${code}`);
        }
        const addBtn = chipRow.createEl("button", { type: "button", cls: "qs-btn qs-code-add-btn", text: "+ Code cue" });
        addBtn.addEventListener("click", () => {
          openModalInWindow(
            new QuickCodeSelectionModal(this.app, {
              title: `Code cue @ ${txCore.formatSecondsToTimestamp(c.startSec, false)}`,
              existingCodes: this.plugin.index.flatCodes.map((n) => n.path),
              onPick: async (codePath) => {
                await this.plugin.codeTranscriptCue(txDoc.path, c.lineNumber, codePath);
                this.render();
              },
            }),
            addBtn
          );
        });
        if (txDoc && txDoc.path) {
          this.renderDualOpenCluster(metaRow, {
            kind: "note",
            label: `Line ${c.lineNumber || 1}`,
            filePath: txDoc.path,
            lineNumber: c.lineNumber || 1,
            tabTip: `Open ${txDoc.path} at line ${c.lineNumber || 1} in a new tab`,
            winTip: `Pop out ${txDoc.path} at line ${c.lineNumber || 1} in a floating window (keeps audio waveform in view)`,
          });
        }
      }
    }
  }

  async decodeSelectedMediaPeaks() {
    if (!this.selectedMediaPath) return;
    const af = this.app.vault.getAbstractFileByPath(this.selectedMediaPath);
    if (!(af instanceof TFile)) return;
    try {
      const buf = await this.app.vault.readBinary(af);
      const AudioCtx = (typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext)) || null;
      if (!AudioCtx) return;
      this.disposeAudioContext();
      this.audioCtx = new AudioCtx();
      const decoded = await this.audioCtx.decodeAudioData(buf.slice(0));
      this.mediaDurationSec = decoded.duration || this.mediaDurationSec;
      this.waveformPeaks = txCore.downsampleAudioPeaks(decoded.getChannelData(0), 140);
    } catch (_err) {
      this.waveformPeaks = txCore.downsampleAudioPeaks(null, 140);
    }
  }

  renderAnalyticsTab(container, theme) {
    const idx = this.plugin.index;
    const trackRow = container.createDiv({ cls: "qs-analytics-tracks" });

    const paramTrack = trackRow.createDiv({ cls: "aa-edge-track is-emerald" });
    const paramItems = paramTrack.createDiv({ cls: "aa-edge-track-items" });

    const scopeStrip = paramItems.createDiv({ cls: "qs-segmented-strip", attr: { role: "group", "aria-label": "Co-occurrence scope" } });
    for (const opt of [
      { id: "segment", label: "Same segment", tip: "Count code pairs sharing the same highlighted segment" },
      { id: "document", label: "Same document", tip: "Count code pairs co-occurring within the same vault note" },
    ]) {
      const b = scopeStrip.createEl("button", {
        type: "button",
        cls: `qs-seg-btn${this.plugin.settings.cooccurrenceScope === opt.id ? " is-active" : ""}`,
        text: opt.label,
      });
      setTip(b, opt.tip);
      b.addEventListener("click", () => {
        this.plugin.settings.cooccurrenceScope = opt.id;
        void this.plugin.saveSettings();
        this.render();
      });
    }

    const topNStrip = paramItems.createDiv({ cls: "qs-segmented-strip", attr: { role: "group", "aria-label": "Max codes in heatmap" } });
    for (const n of [8, 12, 16, 24]) {
      const b = topNStrip.createEl("button", {
        type: "button",
        cls: `qs-seg-btn${Number(this.plugin.settings.cooccurrenceTopN) === n ? " is-active" : ""}`,
        text: `Top ${n}`,
      });
      setTip(b, `Include top ${n} most frequent codes in the co-occurrence matrix`);
      b.addEventListener("click", () => {
        this.plugin.settings.cooccurrenceTopN = n;
        void this.plugin.saveSettings();
        this.render();
      });
    }

    const winStrip = paramItems.createDiv({ cls: "qs-segmented-strip", attr: { role: "group", "aria-label": "Saturation plateau window" } });
    for (const w of [2, 3, 4, 5, 6]) {
      const b = winStrip.createEl("button", {
        type: "button",
        cls: `qs-seg-btn${Number(this.plugin.settings.saturationWindow) === w ? " is-active" : ""}`,
        text: `${w}d`,
      });
      setTip(b, `Flag theoretical saturation plateau after ${w} consecutive documents with 0 new codes`);
      b.addEventListener("click", () => {
        this.plugin.settings.saturationWindow = w;
        void this.plugin.saveSettings();
        this.render();
      });
    }

    const csvBtn = paramItems.createEl("button", { type: "button", cls: "qs-btn mod-cta", text: "Export excerpts (.csv)" });
    setTip(csvBtn, "Export RFC-4180 coded excerpts CSV to _QDA_Exports/");
    csvBtn.addEventListener("click", () => void this.plugin.exportCsvToVault());
    paramTrack.createSpan({ cls: "aa-edge-track-kicker", text: "MATRIX & SATURATION" });

    // Layout Mode Switcher Track (Bento Split | 2-Column | Stacked) + Reset
    const layoutTrack = trackRow.createDiv({ cls: "aa-edge-track is-cyan" });
    const layoutItems = layoutTrack.createDiv({ cls: "aa-edge-track-items" });
    const layoutStrip = layoutItems.createDiv({ cls: "qs-segmented-strip" });
    const curLayout = this.plugin.settings.analyticsLayout || "bento";
    for (const mode of [
      { id: "bento", label: "Bento Split", tip: "Full-width cards with resizable side-by-side chart + inspector/table splits" },
      { id: "two-col", label: "2-Column", tip: "Two cards side-by-side with draggable vertical divider + full-width bottom card" },
      { id: "stacked", label: "Stacked", tip: "Vertical stack with resizable card heights" },
    ]) {
      const b = layoutStrip.createEl("button", {
        type: "button",
        cls: `qs-seg-btn${curLayout === mode.id ? " is-active" : ""}`,
        text: mode.label,
      });
      setTip(b, mode.tip);
      b.addEventListener("click", () => {
        this.plugin.settings.analyticsLayout = mode.id;
        void this.plugin.saveSettings();
        this.render();
      });
    }
    const resetLayoutBtn = layoutItems.createEl("button", { type: "button", cls: "qs-btn", text: "Reset layout" });
    setTip(resetLayoutBtn, "Restore default card order, 50/50 column splits, and auto card heights");
    resetLayoutBtn.addEventListener("click", () => {
      this.plugin.settings.analyticsLayout = "bento";
      this.plugin.settings.analyticsCardOrder = ["heatmap", "saturation", "sankey"];
      this.plugin.settings.analyticsSplitPct = 50;
      this.plugin.settings.analyticsHeatmapSplitPct = 54;
      this.plugin.settings.analyticsSatSplitPct = 56;
      this.plugin.settings.analyticsCardHeights = {};
      this.plugin.settings.analyticsHeatmapTopPx = 0;
      this.plugin.settings.analyticsSatTopPx = 0;
      void this.plugin.saveSettings();
      this.render();
    });
    layoutTrack.createSpan({ cls: "aa-edge-track-kicker", text: "STUDIO LAYOUT" });

    // Helper: attach pointer-draggable vertical splitter between left & right panes
    const attachVerticalSplitter = (resizerEl, splitEl, cssVarName, minPct, maxPct, defaultPct, settingKey) => {
      resizerEl.addEventListener("dblclick", () => {
        splitEl.style.setProperty(cssVarName, `${defaultPct}%`);
        this.plugin.settings[settingKey] = defaultPct;
        void this.plugin.saveSettings();
      });
      resizerEl.addEventListener("pointerdown", (ev) => {
        ev.preventDefault();
        this.cleanupActiveSplitter();
        const doc = resizerEl.ownerDocument;
        if (!doc) return;
        const win = doc.defaultView;
        resizerEl.addClass("is-dragging");
        const rect = splitEl.getBoundingClientRect();
        let latest = this.plugin.settings[settingKey] || defaultPct;
        let finished = false;
        const onMove = (mEv) => {
          const raw = ((mEv.clientX - rect.left) / Math.max(1, rect.width)) * 100;
          latest = Math.max(minPct, Math.min(maxPct, Math.round(raw)));
          splitEl.style.setProperty(cssVarName, `${latest}%`);
        };
        const teardown = (commit) => {
          if (finished) return;
          finished = true;
          resizerEl.removeClass("is-dragging");
          doc.removeEventListener("pointermove", onMove);
          doc.removeEventListener("pointerup", onUp);
          doc.removeEventListener("pointercancel", onCancel);
          if (win) win.removeEventListener("blur", onCancel);
          if (this._activeSplitterCleanup === forceAbort) {
            this._activeSplitterCleanup = null;
          }
          if (commit) {
            this.plugin.settings[settingKey] = latest;
            void this.plugin.saveSettings();
          }
        };
        const onUp = () => teardown(true);
        const onCancel = () => teardown(true);
        const forceAbort = () => teardown(false);
        this._activeSplitterCleanup = forceAbort;
        doc.addEventListener("pointermove", onMove);
        doc.addEventListener("pointerup", onUp);
        doc.addEventListener("pointercancel", onCancel);
        if (win) win.addEventListener("blur", onCancel);
      });
    };

    // Helper: attach pointer-draggable horizontal splitter for card & inner pane heights
    const applySavedHeight = (targetEl, savedPx) => {
      const n = Number(savedPx) || 0;
      if (n >= 140) {
        targetEl.style.setProperty("--qs-custom-h", `${Math.round(n)}px`);
        targetEl.addClass("has-custom-h");
      } else {
        targetEl.style.removeProperty("--qs-custom-h");
        targetEl.removeClass("has-custom-h");
      }
    };

    const attachHorizontalSplitter = (resizerEl, targetEl, minPx, maxPx, getSavedFn, setSavedFn) => {
      applySavedHeight(targetEl, getSavedFn());
      resizerEl.addEventListener("dblclick", () => {
        applySavedHeight(targetEl, 0);
        setSavedFn(0);
        void this.plugin.saveSettings();
      });
      resizerEl.addEventListener("pointerdown", (ev) => {
        ev.preventDefault();
        this.cleanupActiveSplitter();
        const doc = resizerEl.ownerDocument;
        if (!doc) return;
        const win = doc.defaultView;
        resizerEl.addClass("is-dragging");
        const startY = ev.clientY;
        const startH = Math.max(minPx, Math.round(targetEl.getBoundingClientRect().height));
        const effMaxPx = Math.max(maxPx, startH + 450);
        let latest = startH;
        let finished = false;
        const onMove = (mEv) => {
          latest = Math.max(minPx, Math.min(effMaxPx, Math.round(startH + (mEv.clientY - startY))));
          applySavedHeight(targetEl, latest);
        };
        const teardown = (commit) => {
          if (finished) return;
          finished = true;
          resizerEl.removeClass("is-dragging");
          doc.removeEventListener("pointermove", onMove);
          doc.removeEventListener("pointerup", onUp);
          doc.removeEventListener("pointercancel", onCancel);
          if (win) win.removeEventListener("blur", onCancel);
          if (this._activeSplitterCleanup === forceAbort) {
            this._activeSplitterCleanup = null;
          }
          if (commit) {
            setSavedFn(latest);
            void this.plugin.saveSettings();
          }
        };
        const onUp = () => teardown(true);
        const onCancel = () => teardown(true);
        const forceAbort = () => teardown(false);
        this._activeSplitterCleanup = forceAbort;
        doc.addEventListener("pointermove", onMove);
        doc.addEventListener("pointerup", onUp);
        doc.addEventListener("pointercancel", onCancel);
        if (win) win.addEventListener("blur", onCancel);
      });
    };

    const validIds = ["heatmap", "saturation", "sankey"];
    const savedOrder = Array.isArray(this.plugin.settings.analyticsCardOrder)
      ? this.plugin.settings.analyticsCardOrder.filter((x) => validIds.includes(x))
      : [];
    const cardOrder = [...new Set([...savedOrder, ...validIds])];

    const wireCardDrag = (panelEl, cardId, gripEl) => {
      gripEl.setAttribute("draggable", "true");
      setTip(gripEl, "Drag card onto another analytics card to reorder");
      gripEl.addEventListener("dragstart", (ev) => {
        this.dragAnalyticsCard = cardId;
        panelEl.addClass("is-dragging-card");
        if (ev.dataTransfer) {
          ev.dataTransfer.effectAllowed = "move";
          ev.dataTransfer.setData("text/plain", cardId);
        }
      });
      gripEl.addEventListener("dragend", () => {
        this.dragAnalyticsCard = "";
        panelEl.removeClass("is-dragging-card");
      });
      panelEl.addEventListener("dragover", (ev) => {
        if (this.dragAnalyticsCard && this.dragAnalyticsCard !== cardId) {
          ev.preventDefault();
          panelEl.addClass("is-drag-over");
        }
      });
      panelEl.addEventListener("dragleave", () => panelEl.removeClass("is-drag-over"));
      panelEl.addEventListener("drop", (ev) => {
        ev.preventDefault();
        panelEl.removeClass("is-drag-over");
        const srcId = this.dragAnalyticsCard || (ev.dataTransfer && ev.dataTransfer.getData("text/plain")) || "";
        this.dragAnalyticsCard = "";
        if (!srcId || srcId === cardId || !validIds.includes(srcId)) return;
        const next = cardOrder.filter((id) => id !== srcId);
        const dstIdx = next.indexOf(cardId);
        next.splice(dstIdx >= 0 ? dstIdx : next.length, 0, srcId);
        this.plugin.settings.analyticsCardOrder = next;
        void this.plugin.saveSettings();
        this.render();
      });
    };

    // Precompute models once
    const matrix = qdaCore.computeCodeCooccurrence(idx.segments, {
      scope: this.plugin.settings.cooccurrenceScope,
      topN: this.plugin.settings.cooccurrenceTopN,
    });
    const curve = qdaCore.computeSaturationCurve(
      idx.segments,
      idx.documents.map((d) => d.path),
      { plateauWindow: this.plugin.settings.saturationWindow }
    );
    const sankeyModel = qdaCore.buildCodebookEvolutionSankeyModel(this.plugin.auditTrailEntries || [], idx.codeTree);
    const sankeySvg = qdaCore.renderCodebookEvolutionSankeySVG(sankeyModel, { theme });

    const saveChartSvgToExports = async (baseSlug, svgContent, label) => {
      await this.plugin.ensureFolder(this.plugin.settings.exportsFolder);
      const dateISO = new Date().toISOString().slice(0, 10);
      const outPath = normalizePath(`${this.plugin.settings.exportsFolder}/${baseSlug}-${dateISO}.svg`);
      const scrubbed = typeof this.plugin.scrubExportText === "function"
        ? await this.plugin.scrubExportText(svgContent)
        : svgContent;
      const existing = this.app.vault.getAbstractFileByPath(outPath);
      if (existing instanceof TFile) await this.app.vault.modify(existing, scrubbed);
      else await this.app.vault.create(outPath, scrubbed);
      showWindowAwareNotice(container.ownerDocument, `💾 Exported ${label} to ${outPath}`, 3000);
    };

    const appendChartHeaderControls = (hostRow, chartSpec, getStageEl) => {
      const lbBtn = hostRow.createEl("button", { type: "button", cls: "qs-btn qs-chart-act-btn", text: "⤢ Lightbox" });
      setTip(lbBtn, `Pop out ${chartSpec.title} in interactive full-screen Lightbox (zoom, pan, Slate/Paper, 2× PNG)`);
      lbBtn.addEventListener("click", () => {
        openAporiaChartLightbox(this.app, {
          title: chartSpec.title,
          fileNameBase: chartSpec.fileNameBase,
          stageId: "l15",
          collection: "Qualitative Studio",
          getSvgForTheme: chartSpec.getSvgForTheme,
          sourceEl: getStageEl() || lbBtn,
          targetDoc: container.ownerDocument,
        });
      });

      const svgBtn = hostRow.createEl("button", {
        type: "button",
        cls: chartSpec.ctaExport ? "qs-btn mod-cta" : "qs-btn qs-chart-act-btn",
        text: chartSpec.exportLabel || "💾 .svg",
      });
      setTip(svgBtn, `Save IRB-scrubbed ${chartSpec.title} (.svg) to ${this.plugin.settings.exportsFolder}/`);
      svgBtn.addEventListener("click", () => {
        const curSvg = chartSpec.getSvgForTheme(getTheme(container), { fullLabels: true });
        void saveChartSvgToExports(chartSpec.fileNameBase, curSvg, chartSpec.title);
      });

      const kitBtn = hostRow.createEl("button", { type: "button", cls: "qs-btn qs-chart-act-btn is-share-kit", text: "🎁 + Share Kit" });
      const chartItemKey = `qs-chart::${chartSpec.fileNameBase}`;
      bindObsidianShareKitToggle(kitBtn, this.app, {
        itemKey: chartItemKey,
        fileName: `${chartSpec.fileNameBase}.svg`,
        labelIdle: "🎁 + Share Kit",
        labelLoaded: "✓ Share Kit",
        tipIdle: `Stage ${chartSpec.title} (.svg) in the Universal Share Kit Cart`,
        tipLoaded: `${chartSpec.title} (.svg) staged — click to remove from Share Kit`,
        sourcePluginId: "qualitative-studio",
        sourcePluginName: "Qualitative Studio",
        stageId: "l1.5",
        buildAssets: async () => {
          const rawSvg = chartSpec.getSvgForTheme(getTheme(container), { fullLabels: true });
          const curSvg = typeof this.plugin.scrubExportText === "function"
            ? await this.plugin.scrubExportText(rawSvg)
            : rawSvg;
          return [
            {
              id: chartItemKey,
              key: chartItemKey,
              title: chartSpec.title,
              fileName: `${chartSpec.fileNameBase}.svg`,
              ext: ".svg",
              stageId: "l1.5",
              collection: "Qualitative Studio",
              content: curSvg,
            },
          ];
        },
      });
      setTip(kitBtn, kitBtn.getAttribute("aria-label") || `Stage ${chartSpec.title} (.svg) in Share Kit`);
    };

    const getCardHeightMap = () => {
      if (!this.plugin.settings.analyticsCardHeights || typeof this.plugin.settings.analyticsCardHeights !== "object") {
        this.plugin.settings.analyticsCardHeights = {};
      }
      return this.plugin.settings.analyticsCardHeights;
    };

    const buildCard = (host, cardId) => {
      const panel = host.createDiv({ cls: "qs-panel qs-analytics-card" });
      panel.dataset.analyticsCard = cardId;

      if (cardId === "heatmap") {
        const hmSpec = {
          title: "Code Co-Occurrence Heatmap",
          fileNameBase: "code-cooccurrence-heatmap",
          stageId: "l15",
          collection: "Qualitative Studio",
          getSvgForTheme: (th, o) =>
            qdaCore.renderCooccurrenceHeatmapSVG(matrix, {
              theme: th,
              fullLabels: Boolean(o && o.fullLabels),
            }),
        };
        let hmHost = null;
        const head = panel.createDiv({ cls: "qs-panel-head" });
        const titleRow = head.createDiv({ cls: "qs-card-title-group" });
        const grip = titleRow.createSpan({ cls: "qs-drag-grip", text: "⋮⋮" });
        titleRow.createSpan({ cls: "qs-panel-title", text: "Code co-occurrence heatmap" });
        titleRow.createSpan({ cls: "qs-badge", text: `${matrix.codes.length} codes · max ${matrix.maxCount || 0}` });
        const headActs = head.createDiv({ cls: "qs-chip-row" });
        appendChartHeaderControls(headActs, hmSpec, () => hmHost);
        wireCardDrag(panel, cardId, grip);

        const useSplit = curLayout === "bento";
        if (useSplit) {
          const split = panel.createDiv({ cls: "qs-analytics-split" });
          const hmPct = Number(this.plugin.settings.analyticsHeatmapSplitPct) || 54;
          split.style.setProperty("--qs-split-left", `${hmPct}%`);
          const leftPane = split.createDiv({ cls: "qs-analytics-pane" });
          hmHost = leftPane.createDiv({ cls: "qs-svg-wrap qs-svg-fluid" });
          appendSafeSvg(hmHost, qdaCore.renderCooccurrenceHeatmapSVG(matrix, { theme }));
          enhanceAporiaChartStage(this.app, hmHost, hmSpec);

          const resizer = split.createDiv({ cls: "qs-v-resizer" });
          setTip(resizer, "Drag to resize Heatmap / Pair Inspector (double-click to reset)");
          attachVerticalSplitter(resizer, split, "--qs-split-left", 32, 72, 54, "analyticsHeatmapSplitPct");

          const rightPane = split.createDiv({ cls: "qs-analytics-pane qs-inspector-pane" });
          this.renderHeatmapInspector(rightPane, hmHost, matrix, idx);
        } else {
          hmHost = panel.createDiv({ cls: "qs-svg-wrap qs-svg-fluid qs-inner-resizable" });
          appendSafeSvg(hmHost, qdaCore.renderCooccurrenceHeatmapSVG(matrix, { theme }));
          enhanceAporiaChartStage(this.app, hmHost, hmSpec);

          const innerResizer = panel.createDiv({ cls: "qs-h-resizer is-inner" });
          setTip(innerResizer, "Drag to adjust Heatmap height above Pair Inspector (double-click to reset)");
          attachHorizontalSplitter(
            innerResizer,
            hmHost,
            180,
            1100,
            () => Number(this.plugin.settings.analyticsHeatmapTopPx) || 0,
            (val) => {
              this.plugin.settings.analyticsHeatmapTopPx = val;
            }
          );

          const insp = panel.createDiv({ cls: "qs-inspector-pane" });
          this.renderHeatmapInspector(insp, hmHost, matrix, idx);
        }
        return panel;
      }

      if (cardId === "saturation") {
        const satSpec = {
          title: "Theoretical Saturation Curve",
          fileNameBase: "theoretical-saturation-curve",
          stageId: "l15",
          collection: "Qualitative Studio",
          getSvgForTheme: (th) => qdaCore.renderSaturationCurveSVG(curve, { theme: th }),
        };
        let satHost = null;
        const head = panel.createDiv({ cls: "qs-panel-head" });
        const titleRow = head.createDiv({ cls: "qs-card-title-group" });
        const grip = titleRow.createSpan({ cls: "qs-drag-grip", text: "⋮⋮" });
        titleRow.createSpan({ cls: "qs-panel-title", text: "Theoretical saturation curve" });
        titleRow.createSpan({
          cls: `qs-badge ${curve.plateauReached ? "is-ok" : "is-warn"}`,
          text: curve.plateauReached
            ? `Plateau reached @ doc #${curve.plateauAtDocIndex}`
            : `Active discovery (${curve.totalUniqueCodes} codes · ${curve.totalDocuments} docs)`,
        });
        const headActs = head.createDiv({ cls: "qs-chip-row" });
        appendChartHeaderControls(headActs, satSpec, () => satHost);
        wireCardDrag(panel, cardId, grip);

        const renderSatTable = (target) => {
          if (!curve.points.length) {
            target.createDiv({ cls: "qs-muted", text: "Code excerpts across documents to populate per-document novelty metrics." });
            return;
          }
          const tblWrap = target.createDiv({ cls: "qs-table-wrap qs-sat-table-wrap" });
          const tbl = tblWrap.createEl("table", { cls: "qs-table" });
          const trH = tbl.createEl("thead").createEl("tr");
          ["#", "Document", "New", "Cum.", "Novelty"].forEach((h) => trH.createEl("th", { text: h }));
          const tb = tbl.createEl("tbody");
          for (const p of curve.points.slice(0, 60)) {
            const tr = tb.createEl("tr");
            tr.createEl("td", { text: String(p.docIndex) });
            const docTd = tr.createEl("td", { cls: "qs-sat-doc-cell" });
            if (p.docPath) {
              this.renderDualOpenCluster(docTd, {
                kind: "note",
                label: p.docTitle,
                filePath: p.docPath,
                lineNumber: 1,
                tabTip: `Open ${p.docPath} in a new tab`,
                winTip: `Open ${p.docPath} in a pop-out window (keeps Saturation Curve in view)`,
              });
            } else {
              docTd.setText(p.docTitle);
            }
            tr.createEl("td", { text: String(p.newCodesCount) });
            tr.createEl("td", { text: String(p.cumulativeUniqueCodes) });
            tr.createEl("td", { text: `${Math.round(p.noveltyRate * 100)}%` });
          }
        };

        if (curLayout === "bento") {
          const split = panel.createDiv({ cls: "qs-analytics-split" });
          const satPct = Number(this.plugin.settings.analyticsSatSplitPct) || 56;
          split.style.setProperty("--qs-split-left", `${satPct}%`);
          const leftPane = split.createDiv({ cls: "qs-analytics-pane" });
          satHost = leftPane.createDiv({ cls: "qs-svg-wrap qs-svg-fluid" });
          appendSafeSvg(satHost, qdaCore.renderSaturationCurveSVG(curve, { theme }));
          enhanceAporiaChartStage(this.app, satHost, satSpec);

          const resizer = split.createDiv({ cls: "qs-v-resizer" });
          setTip(resizer, "Drag to resize Saturation Curve / Novelty Table (double-click to reset)");
          attachVerticalSplitter(resizer, split, "--qs-split-left", 35, 72, 56, "analyticsSatSplitPct");

          const rightPane = split.createDiv({ cls: "qs-analytics-pane" });
          renderSatTable(rightPane);
        } else {
          satHost = panel.createDiv({ cls: "qs-svg-wrap qs-svg-fluid qs-inner-resizable" });
          appendSafeSvg(satHost, qdaCore.renderSaturationCurveSVG(curve, { theme }));
          enhanceAporiaChartStage(this.app, satHost, satSpec);

          const innerResizer = panel.createDiv({ cls: "qs-h-resizer is-inner" });
          setTip(innerResizer, "Drag to adjust Saturation Curve height above Novelty Table (double-click to reset)");
          attachHorizontalSplitter(
            innerResizer,
            satHost,
            160,
            900,
            () => Number(this.plugin.settings.analyticsSatTopPx) || 0,
            (val) => {
              this.plugin.settings.analyticsSatTopPx = val;
            }
          );

          renderSatTable(panel);
        }
        return panel;
      }

      // Sankey & Lincoln & Guba Audit Trail Card
      const sankeySpec = {
        title: "Codebook Evolution Sankey — Lincoln & Guba Dependability Audit Trail",
        fileNameBase: "codebook-evolution-sankey",
        stageId: "l15",
        collection: "Qualitative Studio",
        exportLabel: "Export Sankey (.svg)",
        ctaExport: true,
        getSvgForTheme: (th) => qdaCore.renderCodebookEvolutionSankeySVG(sankeyModel, { theme: th }),
      };
      let sankeyHost = null;
      const head = panel.createDiv({ cls: "qs-panel-head" });
      const titleRow = head.createDiv({ cls: "qs-card-title-group" });
      const grip = titleRow.createSpan({ cls: "qs-drag-grip", text: "⋮⋮" });
      titleRow.createSpan({ cls: "qs-panel-title", text: "Lincoln & Guba Reflexive Audit Trail & Codebook Evolution Sankey" });
      wireCardDrag(panel, cardId, grip);

      const trailBtns = head.createDiv({ cls: "qs-chip-row" });
      this.renderDualOpenCluster(trailBtns, {
        kind: "note",
        label: "Audit Trail (.md)",
        onNormalOpen: async (btn) => {
          await this.plugin.ensureAuditTrailFile();
          await this.plugin.openNoteAtLine(qdaCore.AUDIT_TRAIL_FILE, 1, { newWindow: false, sourceEl: btn });
        },
        onNewWindowOpen: async (btn) => {
          await this.plugin.ensureAuditTrailFile();
          await this.plugin.openNoteAtLine(qdaCore.AUDIT_TRAIL_FILE, 1, { newWindow: true, sourceEl: btn });
        },
        tabTip: "Open Qualitative_Audit_Trail.md in a new tab (same window)",
        winTip: "Open Qualitative_Audit_Trail.md in a floating pop-out window (keeps Matrix & Saturation in view)",
      });
      appendChartHeaderControls(trailBtns, sankeySpec, () => sankeyHost);

      sankeyHost = panel.createDiv({ cls: "qs-svg-wrap qs-svg-fluid" });
      appendSafeSvg(sankeyHost, sankeySvg);
      enhanceAporiaChartStage(this.app, sankeyHost, sankeySpec);

      const entries = this.plugin.auditTrailEntries || [];
      if (entries.length > 0) {
        const logStrip = panel.createDiv({ cls: "qs-chip-row qs-audit-strip" });
        logStrip.createSpan({ cls: "qs-muted", text: `Recent audit transitions (${entries.length}):` });
        for (const e of entries.slice(-4).reverse()) {
          const trans = e.before && e.after ? `${e.action}: #${e.before} -> #${e.after}` : `${e.action}: ${e.after || e.before || "milestone"}`;
          logStrip.createSpan({ cls: "qs-code-chip", text: trans });
        }
      }
      return panel;
    };

    const deck = container.createDiv({ cls: `qs-analytics-deck is-layout-${curLayout}` });
    const mountCardWithHResizer = (host, cid) => {
      const cardEl = buildCard(host, cid);
      const hRes = host.createDiv({ cls: "qs-h-resizer" });
      setTip(hRes, "Drag to resize card height vertically (double-click to restore auto height)");
      attachHorizontalSplitter(
        hRes,
        cardEl,
        220,
        1400,
        () => Number(getCardHeightMap()[cid]) || 0,
        (val) => {
          const m = getCardHeightMap();
          if (val > 0) m[cid] = val;
          else delete m[cid];
        }
      );
      return cardEl;
    };

    if (curLayout === "two-col") {
      const topRow = deck.createDiv({ cls: "qs-analytics-split qs-two-col-row" });
      const pct = Number(this.plugin.settings.analyticsSplitPct) || 50;
      topRow.style.setProperty("--qs-split-left", `${pct}%`);
      const colL = topRow.createDiv({ cls: "qs-analytics-col" });
      buildCard(colL, cardOrder[0]);
      const resizer = topRow.createDiv({ cls: "qs-v-resizer" });
      setTip(resizer, "Drag to adjust column widths (double-click to reset 50/50)");
      attachVerticalSplitter(resizer, topRow, "--qs-split-left", 28, 72, 50, "analyticsSplitPct");
      const colR = topRow.createDiv({ cls: "qs-analytics-col" });
      buildCard(colR, cardOrder[1]);

      const rowHRes = deck.createDiv({ cls: "qs-h-resizer" });
      setTip(rowHRes, "Drag to resize top two-column row height (double-click to restore auto height)");
      attachHorizontalSplitter(
        rowHRes,
        topRow,
        240,
        1400,
        () => Number(getCardHeightMap().topRow) || 0,
        (val) => {
          const m = getCardHeightMap();
          if (val > 0) m.topRow = val;
          else delete m.topRow;
        }
      );

      if (cardOrder[2]) mountCardWithHResizer(deck, cardOrder[2]);
    } else {
      for (const cid of cardOrder) mountCardWithHResizer(deck, cid);
    }
  }

  renderHeatmapInspector(target, hmHost, matrix, idx) {
    if (!Array.isArray(this.inspectorTabs)) this.inspectorTabs = [];
    if (typeof this.activeInspectorKey !== "string") this.activeInspectorKey = "";
    const resolveCodeColor = (codePath) => {
      const defs = (this.plugin && this.plugin.settings && this.plugin.settings.codeDefs) || {};
      const custom = defs[codePath] && defs[codePath].color;
      return qdaCore.normalizeHexColor(custom) || qdaCore.deterministicColor(codePath);
    };

    // Migrate any legacy activePairFilter into the tabbed sub-view state
    if (Array.isArray(this.activePairFilter) && this.activePairFilter[0]) {
      const up = qdaCore.upsertInspectorDetailTab(
        this.inspectorTabs,
        { codeA: this.activePairFilter[0], codeB: this.activePairFilter[1] || this.activePairFilter[0] },
        { resolveColor: resolveCodeColor }
      );
      this.inspectorTabs = up.tabs;
      this.activeInspectorKey = up.activeKey;
      this.activePairFilter = null;
    }

    const openPairSubTab = (codeA, codeB, countHint) => {
      if (!codeA) return;
      const up = qdaCore.upsertInspectorDetailTab(
        this.inspectorTabs,
        { codeA, codeB: codeB || codeA, count: countHint },
        { resolveColor: resolveCodeColor, maxTabs: 6 }
      );
      this.inspectorTabs = up.tabs;
      this.activeInspectorKey = up.activeKey;
      draw();
    };

    const mountReticleIcon = (host) => {
      appendSafeSvg(
        host,
        [
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18" width="15" height="15" aria-hidden="true" data-aa-no-chart-hud="true">',
          '<rect x="1.5" y="1.5" width="6" height="6" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.4"/>',
          '<rect x="10.5" y="1.5" width="6" height="6" rx="1.6" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.4"/>',
          '<rect x="1.5" y="10.5" width="6" height="6" rx="1.6" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.4"/>',
          '<rect x="10.5" y="10.5" width="6" height="6" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.4"/>',
          "</svg>",
        ].join("")
      );
    };

    const draw = () => {
      target.empty();
      const summary = qdaCore.summarizeMatrixInspectorModel(matrix, {
        limitPairs: 12,
        limitFreqs: 10,
        resolveColor: resolveCodeColor,
      });
      const activeTab = this.activeInspectorKey
        ? this.inspectorTabs.find((t) => t.key === this.activeInspectorKey) || null
        : null;
      if (!activeTab && this.activeInspectorKey) {
        this.activeInspectorKey = "";
      }

      // 1. Painted Avionics Masthead
      const mast = target.createDiv({ cls: "qs-insp-masthead" });
      const brand = mast.createDiv({ cls: "qs-insp-brand" });
      const iconBox = brand.createSpan({ cls: "qs-insp-icon" });
      mountReticleIcon(iconBox);
      brand.createSpan({ cls: "qs-insp-title", text: "Live Cell & Pair Inspector" });
      mast.createSpan({
        cls: "qs-insp-hint-chip",
        text: activeTab ? "Inspecting drill-down excerpts" : "Click any cell or tile to drill in",
      });

      // 2. Always-Visible Tab Bar with Emphasized Overview Summary Master Tab + Dynamic Sub-Tabs
      const tabBar = target.createDiv({ cls: "qs-insp-tabbar", attr: { role: "tablist", "aria-label": "Pair Inspector views" } });
      const masterBtn = tabBar.createEl("button", {
        type: "button",
        cls: `qs-insp-tab is-summary-master${!activeTab ? " is-active" : ""}`,
      });
      masterBtn.createSpan({ cls: "qs-insp-tab-glyph", text: "⊞" });
      masterBtn.createSpan({ text: "Overview Summary" });
      setTip(masterBtn, "Return to Top Co-Occurring Pairs & Highest-Frequency Codes overview");
      masterBtn.addEventListener("click", () => {
        this.activeInspectorKey = "";
        draw();
      });

      if (this.inspectorTabs.length > 0) {
        tabBar.createSpan({ cls: "qs-insp-tab-divider" });
        for (const t of this.inspectorTabs) {
          const isAct = Boolean(activeTab && activeTab.key === t.key);
          const subWrap = tabBar.createDiv({ cls: `qs-insp-subtab${isAct ? " is-active" : ""}` });
          const pickBtn = subWrap.createEl("button", { type: "button", cls: "qs-insp-subtab-main" });
          const swWrap = pickBtn.createSpan({ cls: "qs-dual-swatches" });
          const dA = swWrap.createSpan({ cls: "qs-sw-dot" });
          dA.style.setProperty("--qs-dot-c", t.colorA);
          if (!t.isSelf) {
            const dB = swWrap.createSpan({ cls: "qs-sw-dot" });
            dB.style.setProperty("--qs-dot-c", t.colorB);
          }
          pickBtn.createSpan({ cls: "qs-insp-subtab-lbl", text: t.label });
          if (t.count != null) {
            pickBtn.createSpan({ cls: "qs-insp-subtab-cnt", text: String(t.count) });
          }
          setTip(pickBtn, t.isSelf ? `#${t.codeA}` : `#${t.codeA} × #${t.codeB}`);
          pickBtn.addEventListener("click", () => {
            this.activeInspectorKey = t.key;
            draw();
          });

          const xBtn = subWrap.createEl("button", { type: "button", cls: "qs-insp-subtab-close", text: "×" });
          setTip(xBtn, "Close sub-tab");
          xBtn.addEventListener("click", (ev) => {
            ev.stopPropagation();
            const res = qdaCore.removeInspectorDetailTab(this.inspectorTabs, this.activeInspectorKey, t.key);
            this.inspectorTabs = res.tabs;
            this.activeInspectorKey = res.activeKey;
            draw();
          });
        }
        if (this.inspectorTabs.length >= 2) {
          const clrAll = tabBar.createEl("button", { type: "button", cls: "qs-insp-clear-tabs", text: "Clear" });
          setTip(clrAll, "Close all pinned detail sub-tabs and return to Overview Summary");
          clrAll.addEventListener("click", () => {
            this.inspectorTabs = [];
            this.activeInspectorKey = "";
            draw();
          });
        }
      }

      // 3A. Active Detail Sub-Tab View
      if (activeTab) {
        const a = activeTab.codeA;
        const b = activeTab.codeB;
        const isSelf = activeTab.isSelf;
        const scope = (matrix && matrix.scope) || this.plugin.settings.cooccurrenceScope || "segment";
        const matches = qdaCore.matchCooccurringSegments(idx.segments, a, b, { scope });
        const docCount = new Set(matches.map((s) => s.docPath)).size;

        const hero = target.createDiv({ cls: "qs-insp-detail-hero" });
        const heroTop = hero.createDiv({ cls: "qs-insp-detail-top" });
        const pairTokens = heroTop.createDiv({ cls: "qs-insp-pair-tokens" });

        const tokA = pairTokens.createSpan({ cls: "qs-insp-code-token" });
        tokA.style.setProperty("--qs-tok-c", activeTab.colorA);
        const tokADot = tokA.createSpan({ cls: "qs-sw-dot" });
        tokADot.style.setProperty("--qs-dot-c", activeTab.colorA);
        tokA.createSpan({ text: `#${a}` });

        if (!isSelf) {
          pairTokens.createSpan({ cls: "qs-insp-cross-sym", text: "×" });
          const tokB = pairTokens.createSpan({ cls: "qs-insp-code-token" });
          tokB.style.setProperty("--qs-tok-c", activeTab.colorB);
          const tokBDot = tokB.createSpan({ cls: "qs-sw-dot" });
          tokBDot.style.setProperty("--qs-dot-c", activeTab.colorB);
          tokB.createSpan({ text: `#${b}` });
        }

        const backBtn = heroTop.createEl("button", { type: "button", cls: "qs-btn qs-insp-back-btn", text: "← Overview" });
        setTip(backBtn, "Switch back to Overview Summary (keeps this sub-tab pinned above)");
        backBtn.addEventListener("click", () => {
          this.activeInspectorKey = "";
          draw();
        });

        const telRow = hero.createDiv({ cls: "qs-insp-telemetry-row" });
        telRow.createSpan({
          cls: "qs-insp-tel-chip is-primary",
          text: `${matches.length} CODED SEGMENT${matches.length === 1 ? "" : "S"}`,
        });
        telRow.createSpan({
          cls: "qs-insp-tel-chip",
          text: `${docCount} ${!isSelf && scope === "document" ? "CO-OCCURRING " : ""}DOC${docCount === 1 ? "" : "S"}`,
        });
        telRow.createSpan({
          cls: "qs-insp-tel-chip",
          text: `SCOPE: ${scope.toUpperCase()}`,
        });

        if (matches.length === 0) {
          target.createDiv({
            cls: "qs-muted",
            text: "No matching excerpts in this scope. Switch Scope to 'Same document' above to inspect document-wide co-occurrences.",
          });
          return;
        }

        const list = target.createDiv({ cls: "qs-seg-list qs-inspector-list" });
        for (const s of matches.slice(0, 60)) {
          const primaryCode = (Array.isArray(s.codes) && s.codes[0]) || a;
          const card = list.createDiv({ cls: "qs-seg-card qs-accented-seg" });
          card.style.setProperty("--qs-seg-accent", resolveCodeColor(primaryCode));
          card.createDiv({ cls: "qs-seg-text", text: s.text.length > 280 ? `${s.text.slice(0, 277)}…` : s.text });
          const foot = card.createDiv({ cls: "qs-seg-meta" });
          const chips = foot.createDiv({ cls: "qs-chip-row" });
          for (const c of (s.codes || []).slice(0, 4)) {
            const ch = chips.createSpan({ cls: "qs-code-chip qs-code-chip-swatched" });
            const cDot = ch.createSpan({ cls: "qs-sw-dot" });
            cDot.style.setProperty("--qs-dot-c", resolveCodeColor(c));
            ch.createSpan({ text: `#${c}` });
            setTip(ch, `#${c}`);
          }
          this.renderDualOpenCluster(foot, {
            kind: "note",
            label: `${s.docTitle}:${s.lineNumber}`,
            filePath: s.docPath,
            lineNumber: s.lineNumber,
            tabTip: `Open ${s.docPath} at line ${s.lineNumber} in a new tab (same window)`,
            winTip: `Open ${s.docPath} at line ${s.lineNumber} in a pop-out window (keeps Matrix & Saturation in view)`,
          });
        }
        return;
      }

      // 3B. Overview Summary Master View (Dual-Swatch Pair Tile Grid + Varnished Frequency Bars)
      const pairSec = target.createDiv({ cls: "qs-insp-section" });
      const pairHead = pairSec.createDiv({ cls: "qs-insp-sec-head" });
      pairHead.createSpan({ cls: "qs-insp-sec-kicker", text: "TOP CO-OCCURRING PAIRS" });
      pairHead.createSpan({ cls: "qs-insp-sec-count", text: `${summary.totalPairs} PAIRS` });
      pairHead.createSpan({ cls: "qs-insp-sec-rule" });

      if (summary.topPairs.length > 0) {
        const pairGrid = pairSec.createDiv({ cls: "qs-pair-grid" });
        for (const p of summary.topPairs) {
          const tile = pairGrid.createEl("button", { type: "button", cls: "qs-pair-tile" });
          tile.style.setProperty("--qs-sw-a", p.colorA);
          tile.style.setProperty("--qs-sw-b", p.colorB);
          tile.style.setProperty("--qs-pair-pct", `${p.intensityPct}%`);
          setTip(tile, `Inspect ${p.count} co-occurrence(s): #${p.codeA} × #${p.codeB}`);

          const topLine = tile.createDiv({ cls: "qs-pair-tile-main" });
          const swPair = topLine.createSpan({ cls: "qs-dual-swatches" });
          const sA = swPair.createSpan({ cls: "qs-sw-dot" });
          sA.style.setProperty("--qs-dot-c", p.colorA);
          const sB = swPair.createSpan({ cls: "qs-sw-dot" });
          sB.style.setProperty("--qs-dot-c", p.colorB);

          const names = topLine.createSpan({
            cls: "qs-pair-tile-names",
            text: `#${qdaCore.formatHeatmapCodeLabel(p.codeA, 16)} × #${qdaCore.formatHeatmapCodeLabel(p.codeB, 16)}`,
          });
          names.setAttribute("data-full-pair", `#${p.codeA} × #${p.codeB}`);

          const rightMeta = topLine.createSpan({ cls: "qs-pair-tile-right" });
          rightMeta.createSpan({ cls: "qs-pair-tile-cnt", text: String(p.count) });
          rightMeta.createSpan({ cls: "qs-pair-tile-chev", text: "▸" });

          const meter = tile.createDiv({ cls: "qs-pair-tile-meter" });
          meter.createDiv({ cls: "qs-pair-tile-meter-fill" });

          tile.addEventListener("click", () => openPairSubTab(p.codeA, p.codeB, p.count));
        }
      } else {
        pairSec.createDiv({
          cls: "qs-muted",
          text: "No multi-code co-occurrences in this scope yet. Switch Scope to 'Same document' or click any frequency row below.",
        });
      }

      if (summary.topFreqs.length > 0) {
        const freqSec = target.createDiv({ cls: "qs-insp-section" });
        const freqHead = freqSec.createDiv({ cls: "qs-insp-sec-head" });
        freqHead.createSpan({ cls: "qs-insp-sec-kicker", text: "HIGHEST-FREQUENCY CODES" });
        freqHead.createSpan({ cls: "qs-insp-sec-count", text: `${summary.totalCodes} CODES` });
        freqHead.createSpan({ cls: "qs-insp-sec-rule" });

        const codeBox = freqSec.createDiv({ cls: "qs-inspector-bars" });
        for (const item of summary.topFreqs) {
          const row = codeBox.createEl("button", { type: "button", cls: "qs-inspector-bar-row" });
          setTip(row, `Inspect all ${item.count} coded segment(s) tagged #${item.code}`);
          const lblWrap = row.createSpan({ cls: "qs-inspector-bar-lbl-wrap" });
          const dot = lblWrap.createSpan({ cls: "qs-sw-dot" });
          dot.style.setProperty("--qs-dot-c", item.color);
          lblWrap.createSpan({ cls: "qs-inspector-bar-lbl", text: `#${item.code}` });

          const track = row.createDiv({ cls: "qs-inspector-bar-track" });
          const fill = track.createDiv({ cls: "qs-inspector-bar-fill" });
          fill.style.setProperty("--qs-bar-w", `${item.pct}%`);
          fill.style.setProperty("--qs-bar-c", item.color);

          row.createSpan({ cls: "qs-inspector-bar-val", text: String(item.count) });
          row.createSpan({ cls: "qs-inspector-bar-chev", text: "▸" });
          row.addEventListener("click", () => openPairSubTab(item.code, item.code, item.count));
        }
      }
    };

    hmHost.querySelectorAll(".qs-hm-cell").forEach((cell) => {
      cell.addEventListener("click", () => {
        const a = cell.getAttribute("data-code-a") || "";
        const b = cell.getAttribute("data-code-b") || "";
        const cnt = Number(cell.getAttribute("data-count")) || 0;
        if (a && b) openPairSubTab(a, b, cnt);
      });
    });
    draw();
  }

  renderQdpxTab(container) {
    const idx = this.plugin.index;
    const irbCache = this.plugin._irbStoreCache;
    const irbActive = Boolean(irbCache && irbCache.enabled && Array.isArray(irbCache.entries) && irbCache.entries.length > 0);

    const statusTrack = container.createDiv({ cls: "aa-edge-track is-fuchsia qs-qdpx-status-track" });
    const statusItems = statusTrack.createDiv({ cls: "aa-edge-track-items" });
    statusItems.createSpan({
      cls: "qs-badge is-accent",
      text: `${idx.flatCodes.length} code(s) · ${idx.segments.length} segment(s) · ${idx.memos.length} memo(s)`,
    });
    statusItems.createSpan({
      cls: `qs-badge ${irbActive ? "is-ok" : ""}`,
      text: irbActive ? `🛡️ IRB Shield Armed (${irbCache.entries.length} rule(s))` : "🛡️ IRB Shield Ready",
    });
    statusItems.createSpan({
      cls: "qs-muted",
      text: `Vault folders: ${this.plugin.settings.exportsFolder}/ (outbound) · ${this.plugin.settings.importsFolder}/ (inbound)`,
    });
    statusTrack.createSpan({ cls: "aa-edge-track-kicker", text: "REFI-QDA 1.0 EXCHANGE" });

    const deck = container.createDiv({ cls: "qs-qdpx-deck" });

    // Left Column: Outbound Export Format Cards
    const expPanel = deck.createDiv({ cls: "qs-panel qs-qdpx-col" });
    const expHead = expPanel.createDiv({ cls: "qs-panel-head" });
    expHead.createSpan({ cls: "qs-panel-title", text: "Outbound Export — NVivo · ATLAS.ti · MAXQDA · Taguette" });

    const cardsWrap = expPanel.createDiv({ cls: "qs-format-cards" });

    // Format Card 1: Full .qdpx Project Archive
    const qdpxCard = cardsWrap.createDiv({ cls: "qs-format-card is-qdpx" });
    const qdpxTop = qdpxCard.createDiv({ cls: "qs-format-card-head" });
    qdpxTop.createSpan({ cls: "qs-type-pill is-qdpx", text: ".QDPX" });
    qdpxTop.createSpan({ cls: "qs-format-card-title", text: "Full REFI-QDA Project Archive" });
    qdpxCard.createDiv({
      cls: "qs-muted",
      text: `Packages project.qde + plain-text sources, ${idx.segments.length} character-offset coding selections, and ${idx.memos.length} analytical memos (IRB-scrubbed when armed).`,
    });
    const qdpxActs = qdpxCard.createDiv({ cls: "qs-chip-row" });
    const qdpxBtn = qdpxActs.createEl("button", { type: "button", cls: "qs-btn mod-cta", text: "Export project (.qdpx)" });
    qdpxBtn.addEventListener("click", async () => {
      await this.plugin.exportQdpxToVault();
      this.render();
    });
    const qdpxCartBtn = qdpxActs.createEl("button", { type: "button", cls: "qs-btn", text: "🎁 + Share Kit (.qdpx)" });
    bindObsidianShareKitToggle(qdpxCartBtn, this.app, {
      matchItem: (it) => Boolean(it && /\.qdpx$/i.test(String(it.fileName || it.path || it.id || ""))),
      labelIdle: "🎁 + Share Kit (.qdpx)",
      labelLoaded: "✓ Share Kit (.qdpx)",
      tipIdle: "Export IRB-scrubbed REFI-QDA .qdpx project and stage it directly into the Command Center Share Kit Cart",
      tipLoaded: "REFI-QDA .qdpx project staged in Share Kit — click to remove",
      sourcePluginId: "qualitative-studio",
      sourcePluginName: "Qualitative Studio",
      stageId: "l1.5",
      buildAssets: async () => {
        const outPath = await this.plugin.exportQdpxToVault();
        return outPath ? [outPath] : [];
      },
      onToggled: () => this.render(),
    });
    setTip(qdpxCartBtn, qdpxCartBtn.getAttribute("aria-label") || "Stage REFI-QDA .qdpx in Share Kit", "bottom");

    // Format Card 2: Inductive Codebook XML (.qdc)
    const qdcCard = cardsWrap.createDiv({ cls: "qs-format-card is-qdc" });
    const qdcTop = qdcCard.createDiv({ cls: "qs-format-card-head" });
    qdcTop.createSpan({ cls: "qs-type-pill is-qdc", text: ".QDC" });
    qdcTop.createSpan({ cls: "qs-format-card-title", text: "Inductive Hierarchical Codebook XML" });
    qdcCard.createDiv({
      cls: "qs-muted",
      text: `Exports ${idx.flatCodes.length} hierarchical code(s), hex swatches, and descriptions without source transcripts — ideal for co-author codebook alignment & Colleague Share Kits.`,
    });
    const qdcActs = qdcCard.createDiv({ cls: "qs-chip-row" });
    const qdcBtn = qdcActs.createEl("button", { type: "button", cls: "qs-btn", text: "Export codebook (.qdc)" });
    qdcBtn.addEventListener("click", async () => {
      await this.plugin.exportQdcToVault();
      this.render();
    });
    const qdcCartBtn = qdcActs.createEl("button", { type: "button", cls: "qs-btn", text: "🎁 + Share Kit (.qdc)" });
    const qdcTodayFile = `codebook-${new Date().toISOString().slice(0, 10)}.qdc`;
    bindObsidianShareKitToggle(qdcCartBtn, this.app, {
      fileName: qdcTodayFile,
      labelIdle: "🎁 + Share Kit (.qdc)",
      labelLoaded: "✓ Share Kit (.qdc)",
      tipIdle: "Export REFI-QDA .qdc codebook XML and stage it directly into the Command Center Share Kit Cart",
      tipLoaded: "REFI-QDA .qdc codebook staged in Share Kit — click to remove",
      sourcePluginId: "qualitative-studio",
      sourcePluginName: "Qualitative Studio",
      stageId: "l1.5",
      buildAssets: async () => {
        const outPath = await this.plugin.exportQdcToVault();
        return outPath ? [outPath] : [];
      },
      onToggled: () => this.render(),
    });
    setTip(qdcCartBtn, qdcCartBtn.getAttribute("aria-label") || "Stage REFI-QDA .qdc in Share Kit", "bottom");

    const exportsPrefix = `${normalizePath(this.plugin.settings.exportsFolder || "_QDA_Exports")}/`.toLowerCase();
    const existingExports = this.app.vault
      .getFiles()
      .filter((f) => String(f.path || "").toLowerCase().startsWith(exportsPrefix) && !/\/_archive\//i.test(f.path));
    if (existingExports.length > 0) {
      const stageBar = expPanel.createDiv({ cls: "qs-seg-meta" });
      stageBar.createSpan({ cls: "qs-muted", text: `${existingExports.length} exported QDA artifact(s) in ${this.plugin.settings.exportsFolder}/` });
      const stageAllBtn = stageBar.createEl("button", {
        type: "button",
        cls: "qs-btn",
        text: `🎁 + Share Kit (${existingExports.length})`,
      });
      const expPathSet = new Set(existingExports.map((f) => f.path));
      const expNameSet = new Set(existingExports.map((f) => f.name));
      bindObsidianShareKitToggle(stageAllBtn, this.app, {
        matchItem: (it) =>
          Boolean(
            it &&
              (expPathSet.has(it.path) ||
                expPathSet.has(it.id) ||
                expPathSet.has(it.relPath) ||
                expNameSet.has(it.fileName))
          ),
        labelIdle: `🎁 + Share Kit (${existingExports.length})`,
        labelLoaded: `✓ Share Kit (${existingExports.length})`,
        tipIdle: `Stage all ${existingExports.length} file(s) from ${this.plugin.settings.exportsFolder}/ into the Share Kit Cart`,
        tipLoaded: "Exported QDA artifacts staged in Share Kit — click to remove",
        sourcePluginId: "qualitative-studio",
        sourcePluginName: "Qualitative Studio",
        stageId: "l1.5",
        buildAssets: () => existingExports.map((f) => f.path),
      });
      setTip(stageAllBtn, stageAllBtn.getAttribute("aria-label") || "Stage QDA exports in Share Kit", "bottom");
      const mdExports = existingExports.filter((f) => String(f.extension || "").toLowerCase() === "md");
      if (mdExports.length > 0) {
        const mdRow = expPanel.createDiv({ cls: "qs-chip-row" });
        for (const ef of mdExports.slice(0, 6)) {
          this.renderDualOpenCluster(mdRow, {
            kind: "note",
            label: ef.basename,
            filePath: ef.path,
            lineNumber: 1,
            tabTip: `Open exported Markdown note ${ef.path} in a new tab`,
            winTip: `Open exported Markdown note ${ef.path} in a floating pop-out window`,
          });
        }
      }
    }

    // Right Column: Inbound Import Dropzone & Vault Quick-Pick
    const impPanel = deck.createDiv({ cls: "qs-panel qs-qdpx-col" });
    impPanel.createDiv({ cls: "qs-panel-title", text: "Inbound Import — Preview-First (.qdpx / .qdc / .qde)" });
    impPanel.createDiv({
      cls: "qs-muted",
      text: `Inspect incoming codes, sources, and memos before merging Codebook Only or reconstructing coded Markdown inside ${this.plugin.settings.importsFolder}/.`,
    });

    const fileInput = impPanel.createEl("input", {
      type: "file",
      cls: "qs-hidden-file-input",
      attr: { accept: ".qdpx,.qdc,.qde,.xml", "aria-label": "Choose REFI-QDA file from disk" },
    });
    const handlePickedFile = (file) => {
      if (!file) return;
      void (async () => {
        try {
          const buf = await file.arrayBuffer();
          this.plugin.openImportPreview(file.name, new Uint8Array(buf));
        } catch (err) {
          this.plugin._lastImportWarning = err instanceof Error ? err.message : String(err);
          new Notice(`Qualitative Studio: ${this.plugin._lastImportWarning}`, 7000);
          this.render();
        } finally {
          fileInput.value = "";
        }
      })();
    };
    fileInput.addEventListener("change", () => handlePickedFile(fileInput.files && fileInput.files[0]));

    const dropzone = impPanel.createDiv({
      cls: "qs-import-dropzone",
      attr: { role: "button", tabindex: "0", "aria-label": "Drop REFI-QDA .qdpx or .qdc file here or click to browse disk" },
    });
    dropzone.createDiv({ cls: "qs-dropzone-title", text: "📥 Drop .qdpx / .qdc / .qde Archive Here" });
    dropzone.createDiv({ cls: "qs-muted", text: "or click to browse disk (NVivo, ATLAS.ti, MAXQDA, Taguette, Qualitative Studio)" });
    const browseBtn = dropzone.createEl("button", { type: "button", cls: "qs-btn mod-cta", text: "Browse Disk (.qdpx / .qdc)…" });
    browseBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      fileInput.click();
    });
    dropzone.addEventListener("click", () => fileInput.click());
    dropzone.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        fileInput.click();
      }
    });
    dropzone.addEventListener("dragover", (ev) => {
      ev.preventDefault();
      dropzone.addClass("is-dragover");
    });
    dropzone.addEventListener("dragleave", () => dropzone.removeClass("is-dragover"));
    dropzone.addEventListener("drop", (ev) => {
      ev.preventDefault();
      dropzone.removeClass("is-dragover");
      const f = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
      if (f) handlePickedFile(f);
    });

    const vaultQdaFiles = this.app.vault.getFiles().filter((f) => /^(qdpx|qdc|qde)$/i.test(f.extension || ""));
    if (vaultQdaFiles.length > 0) {
      const vSec = impPanel.createDiv({ cls: "qs-vault-qda-box" });
      vSec.createDiv({ cls: "qs-field-label", text: `Vault REFI-QDA Files (${vaultQdaFiles.length})` });
      const vChips = vSec.createDiv({ cls: "qs-chip-row qs-vault-qda-chips" });
      for (const vf of vaultQdaFiles.slice(0, 12)) {
        const vb = vChips.createEl("button", { type: "button", cls: "qs-btn qs-vault-qda-btn" });
        vb.createSpan({ cls: "qs-vault-qda-btn-lbl", text: `📄 ${vf.name}` });
        setTip(vb, `Preview & import ${vf.path}`);
        vb.addEventListener("click", () => void this.plugin.previewImportFromVault(vf.path));
      }
    }

    if (this.plugin._lastImportWarning) {
      const warnBox = impPanel.createDiv({ cls: "qs-callout is-warn" });
      warnBox.createDiv({ text: `⚠️ ${this.plugin._lastImportWarning}` });
      const disBtn = warnBox.createEl("button", { type: "button", cls: "qs-btn qs-mt-8", text: "Dismiss" });
      disBtn.addEventListener("click", () => {
        this.plugin._lastImportWarning = "";
        this.render();
      });
    }
  }
}

class QualitativeStudioSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  // Mandatory Obsidian 1.15.1+ Settings Tab override
  renderTab() {
    this.display();
  }

  getElementForDefinition(def) {
    if (!this.containerEl) return null;
    const defId = String((def && def.id) || "").trim();
    if (defId) {
      const byId = this.containerEl.querySelector(`.setting-item[data-setting-id="${defId.replace(/"/g, "")}"]`);
      if (byId) return byId;
    }
    const want = String((def && def.name) || "").trim().toLowerCase();
    if (!want) return null;
    const items = Array.from(this.containerEl.querySelectorAll(".setting-item"));
    for (const item of items) {
      const nameEl = item.querySelector(".setting-item-name");
      const txt = String((nameEl && nameEl.textContent) || "").trim().toLowerCase();
      if (txt === want || (txt && txt.includes(want))) return item;
    }
    return null;
  }

  getSettingDefinitions() {
    return [
      { id: "open", name: "Qualitative Studio workspace" },
      { id: "includeFolders", name: "Include folders" },
      { id: "excludeFolders", name: "Exclude folders" },
      { id: "memosFolder", name: "Analytical memos folder" },
      { id: "exportsFolder", name: "Exports folder" },
      { id: "importsFolder", name: "Imports folder" },
      { id: "saturationWindow", name: "Saturation plateau window" },
      { id: "cooccurrenceScope", name: "Default co-occurrence scope" },
      { id: "ingestNotetakerMarks", name: "Index Note-Taker mark spans" },
      { id: "showWaveformCueBands", name: "Show coded cue bands on waveform" },
    ];
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();
    const theme = getTheme(containerEl);

    const uhead = renderUnifiedHeader(containerEl, this.app, {
      variant: "modal",
      extraClass: "qs-settings-brand",
      tone: "qual",
      stageId: "l15",
      bentoSvg: renderStudioLogoBentoSVG(theme),
      title: "Qualitative Studio",
      subtitle: "Plain-Markdown CAQDAS codebook, synced transcripts, IRB Shield & REFI-QDA (.qdpx).",
    });
    const mastCluster = uhead.rightEl;
    if (typeof appendBetaBadge === "function") {
      appendBetaBadge(mastCluster, this.app, {
        sourcePluginId: "qualitative-studio",
        sourcePluginName: "Qualitative Studio Settings",
      });
    }
    appendSuiteDoctorButton(mastCluster, this.app, {
      compact: true,
      sourcePluginId: "qualitative-studio",
      sourcePluginName: "Qualitative Studio Settings",
    });
    const setGuideBtn = mastCluster.createEl("button", { type: "button", cls: "aa-guide-icon-btn is-compact" });
    setGuideBtn.setAttribute("aria-label", "Open 60-Second Qualitative Studio CAQDAS & REFI-QDA Guide");
    mountGuideQuestionIcon(setGuideBtn, 13);
    setTip(setGuideBtn, "Open 60-Second Qualitative Studio CAQDAS & REFI-QDA Guide", "bottom");
    setGuideBtn.addEventListener("click", () => {
      this.plugin.openQuickGuideModal(setGuideBtn);
    });
    appendAporiaAtelierMark(mastCluster, "Qualitative Studio Settings", theme, { iconOnly: true });

    const tagSet = (setting, id) => {
      if (setting && setting.settingEl && id) setting.settingEl.dataset.settingId = id;
      return setting;
    };

    tagSet(new Setting(containerEl), "open")
      .setName("Qualitative Studio workspace")
      .setDesc("Open the plain-Markdown CAQDAS workbench (codebook tree, memos, media waveform, heatmap, and REFI-QDA exchange).")
      .addButton((btn) => {
        btn.buttonEl.addClass("qs-settings-cta");
        btn.setButtonText("Open studio").setCta().onClick(async () => {
          await this.plugin.activateView();
        });
      });

    tagSet(new Setting(containerEl), "includeFolders")
      .setName("Include folders")
      .setDesc("Comma-separated folder prefixes to scan (leave blank to scan the entire vault except excluded folders).")
      .addText((t) =>
        t.setPlaceholder("Interviews, Field_Notes").setValue(this.plugin.settings.includeFolders).onChange(async (v) => {
          this.plugin.settings.includeFolders = v;
          await this.plugin.saveSettings();
        })
      );

    tagSet(new Setting(containerEl), "excludeFolders")
      .setName("Exclude folders")
      .setDesc("Comma-separated folder prefixes skipped during indexing and refactoring.")
      .addText((t) =>
        t.setValue(this.plugin.settings.excludeFolders).onChange(async (v) => {
          this.plugin.settings.excludeFolders = v;
          await this.plugin.saveSettings();
        })
      );

    tagSet(new Setting(containerEl), "memosFolder")
      .setName("Analytical memos folder")
      .setDesc("Destination folder for newly created standalone YAML analytical memos.")
      .addText((t) =>
        t.setValue(this.plugin.settings.memosFolder).onChange(async (v) => {
          this.plugin.settings.memosFolder = v.trim() || "_QDA_Memos";
          await this.plugin.saveSettings();
        })
      );

    tagSet(new Setting(containerEl), "exportsFolder")
      .setName("Exports folder")
      .setDesc("Destination folder for .qdpx, .qdc, Sankey .svg, Triangulation .md, and coded-excerpt .csv exports (automatically indexed by Command Center Assets & the Colleague Share Kit Cart).")
      .addText((t) =>
        t.setValue(this.plugin.settings.exportsFolder).onChange(async (v) => {
          this.plugin.settings.exportsFolder = v.trim() || "_QDA_Exports";
          await this.plugin.saveSettings();
        })
      );

    tagSet(new Setting(containerEl), "importsFolder")
      .setName("Imports folder")
      .setDesc("Destination folder for imported REFI-QDA sources and converted transcripts.")
      .addText((t) =>
        t.setValue(this.plugin.settings.importsFolder).onChange(async (v) => {
          this.plugin.settings.importsFolder = v.trim() || "_QDA_Imports";
          await this.plugin.saveSettings();
        })
      );

    replaceSettingDropdownWithAvionicsSelect(
      tagSet(new Setting(containerEl), "saturationWindow")
        .setName("Saturation plateau window")
        .setDesc("Consecutive documents with zero new codes required to flag a theoretical saturation plateau (2–6)."),
      (dd) => {
        for (const w of [2, 3, 4, 5, 6]) dd.addOption(String(w), `${w} documents`);
        dd.setValue(String(this.plugin.settings.saturationWindow)).onChange(async (v) => {
          this.plugin.settings.saturationWindow = parseInt(v, 10) || 3;
          await this.plugin.saveSettings();
        });
      },
      { app: this.app }
    );

    replaceSettingDropdownWithAvionicsSelect(
      tagSet(new Setting(containerEl), "cooccurrenceScope")
        .setName("Default co-occurrence scope")
        .setDesc("Count code pairs sharing the same segment or the same document."),
      (dd) =>
        dd
          .addOption("segment", "Same segment")
          .addOption("document", "Same document")
          .setValue(this.plugin.settings.cooccurrenceScope)
          .onChange(async (v) => {
            this.plugin.settings.cooccurrenceScope = v;
            await this.plugin.saveSettings();
          }),
      { app: this.app }
    );

    tagSet(new Setting(containerEl), "ingestNotetakerMarks")
      .setName("Index Note-Taker mark spans")
      .setDesc("Automatically include Taxonomy Note-Taker <mark> highlights and #subcode chips in the codebook.")
      .addToggle((t) =>
        t.setValue(this.plugin.settings.ingestNotetakerMarks !== false).onChange(async (v) => {
          this.plugin.settings.ingestNotetakerMarks = v;
          await this.plugin.saveSettings();
        })
      );

    tagSet(new Setting(containerEl), "showWaveformCueBands")
      .setName("Show coded cue bands on waveform")
      .setDesc("Overlay translucent color bands across the audio/video waveform where transcript cues are coded.")
      .addToggle((t) =>
        t.setValue(this.plugin.settings.showWaveformCueBands !== false).onChange(async (v) => {
          this.plugin.settings.showWaveformCueBands = v;
          await this.plugin.saveSettings();
        })
      );
  }
}

class QualitativeStudioPlugin extends Plugin {
  async onload() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, (await this.loadData()) || {});
    this.index = { documents: [], segments: [], memos: [], codeTree: [], flatCodes: [] };
    this.indexBuilt = false;

    this.registerView(VIEW_TYPE_QUALITATIVE_STUDIO, (leaf) => new QualitativeStudioView(leaf, this));
    this.addRibbonIcon("microscope", "Open Qualitative Studio", () => void this.activateView());

    this.addCommand({
      id: "open-qualitative-studio",
      name: "Open workspace",
      callback: () => void this.activateView(),
    });

    this.addCommand({
      id: "code-active-selection",
      name: "Code active selection",
      editorCallback: (editor) => {
        const sel = editor.getSelection();
        if (!sel) {
          new Notice("Select text in the editor first.");
          return;
        }
        openModalInHostDoc(
          new QuickCodeSelectionModal(this.app, {
            title: "Code active selection",
            existingCodes: this.index.flatCodes.map((c) => c.path),
            onPick: (codePath) => {
              editor.replaceSelection(`==${sel}== #${codePath}`);
              new Notice(`Applied #${codePath}.`);
            },
          }),
          null
        );
      },
    });

    this.addCommand({
      id: "create-analytical-memo",
      name: "Create analytical memo",
      callback: () => {
        const activeFile = this.app.workspace.getActiveFile();
        openModalInHostDoc(
          new NewMemoModal(this.app, {
            initialSource: activeFile ? activeFile.path : "",
            onCreate: async (payload) => {
              await this.createAnalyticalMemo(payload);
            },
          }),
          null
        );
      },
    });

    this.addCommand({
      id: "export-refi-qda-qdpx",
      name: "Export REFI-QDA project (.qdpx)",
      callback: () => void this.exportQdpxToVault(),
    });

    this.addCommand({
      id: "import-transcript-vtt-srt",
      name: "Import .vtt, .srt, or Whisper .json transcript",
      callback: () => void this.activateView("media"),
    });
    this.addCommand({
      id: "open-quick-guide",
      name: "Open quick guide",
      callback: () => this.openQuickGuideModal(),
    });
    this.addCommand({
      id: "open-irb-shield",
      name: "Open IRB pseudonymization and redaction shield",
      callback: () => this.openIrbShieldModal(),
    });
    this.addCommand({
      id: "toggle-irb-local-peek",
      name: "Toggle local reading-view real-name peek (IRB shield)",
      callback: async () => {
        const st = await this.loadIrbStore();
        st.peekRealNamesLocally = !st.peekRealNamesLocally;
        await this.saveIrbStore(st);
        new Notice(`IRB Shield Local Reading-View Peek: ${st.peekRealNamesLocally ? "ON (local only)" : "OFF"}.`);
      },
    });
    this.addCommand({
      id: "open-triangulation-matrix",
      name: "Open empirical and literature triangulation split matrix",
      callback: () => void this.activateView("triangulation"),
    });

    // Local-only Reading View Peek post-processor (never mutates disk files)
    this.registerMarkdownPostProcessor((el) => {
      const st = this._irbStoreCache;
      if (!st || !st.peekRealNamesLocally || !st.entries || !st.entries.length) return;
      const doc = el.ownerDocument;
      if (!doc || typeof doc.createTreeWalker !== "function") return;
      const walker = doc.createTreeWalker(el, 4 /* NodeFilter.SHOW_TEXT */);
      let node;
      while ((node = walker.nextNode())) {
        const orig = node.nodeValue || "";
        if (orig.indexOf("[") === -1) continue;
        const peeked = irbCore.unscrubTextForLocalPeek(orig, st);
        if (peeked !== orig) node.nodeValue = peeked;
      }
    });
    this._dirtyDocPaths = new Set();
    const onVaultChange = (af, oldPath) => {
      const p = af && af.path ? String(af.path) : "";
      const op = typeof oldPath === "string" ? oldPath : "";
      if (p === irbCore.IRB_KEY_PATH || op === irbCore.IRB_KEY_PATH) {
        this.loadIrbStore().catch(() => {});
        return;
      }
      if (p && /\.md$/i.test(p)) this._dirtyDocPaths.add(p);
      if (op && /\.md$/i.test(op)) this._dirtyDocPaths.add(op);
    };
    if (this.app.vault && typeof this.app.vault.on === "function") {
      this.registerEvent(this.app.vault.on("modify", (af) => onVaultChange(af)));
      this.registerEvent(this.app.vault.on("create", (af) => onVaultChange(af)));
      this.registerEvent(this.app.vault.on("delete", (af) => onVaultChange(af)));
      this.registerEvent(this.app.vault.on("rename", (af, oldPath) => onVaultChange(af, oldPath)));
    }
    this.loadIrbStore().catch(() => {});
    if (this.app.workspace && typeof this.app.workspace.onLayoutReady === "function") {
      this.app.workspace.onLayoutReady(() => {
        void this.ensureIndexFresh();
      });
    }

    this.addSettingTab(new QualitativeStudioSettingTab(this.app, this));
    if (typeof installSuiteMultiWindowMenuGuard === "function") {
      installSuiteMultiWindowMenuGuard(this.app, (this.manifest && this.manifest.id) || "qualitative-studio");
    }
    this.registerWithSuiteRegistry();
  }

  onunload() {
    if (typeof dismissActiveWorkspaceMenu === "function") {
      try { dismissActiveWorkspaceMenu(null, this.app); } catch (_) {}
    }
    if (typeof teardownFloatingSuiteDocks === "function") {
      try { teardownFloatingSuiteDocks(this.app); } catch (_) {}
    }
    if (typeof teardownSuiteWorkspaceHistoryIfEmpty === "function") {
      try { teardownSuiteWorkspaceHistoryIfEmpty(this.app); } catch (_) {}
    }
    if (typeof teardownSuiteMultiWindowMenuGuard === "function") {
      try { teardownSuiteMultiWindowMenuGuard(this.app, (this.manifest && this.manifest.id) || "qualitative-studio"); } catch (_) {}
    }
    this.unregisterFromSuiteRegistry();
  }

  openQuickGuideModal(sourceEl) {
    return openModalInHostDoc(new QualitativeStudioQuickGuideModal(this.app, this), sourceEl || null);
  }

  openIrbShieldModal(sourceEl) {
    return openModalInHostDoc(new IrbShieldModal(this.app, this, irbCore), sourceEl || null);
  }

  getChronicleLevelReport() {
    const computed = qdaCore.computeQualitativeChronicleMetrics(this.index, this.settings, this._irbStoreCache);
    const { codebookEntries, codedSegments, analyticalMemos, irbShieldRules } = computed.metrics;
    return pipeCore.normalizeChronicleLevelReport({
      levelCode: "L1.5",
      hasRun: computed.hasRun,
      runAt: computed.hasRun ? new Date().toISOString() : "",
      pluginId: "qualitative-studio",
      pluginName: "Qualitative Studio",
      platform: "obsidian",
      headline: computed.hasRun
        ? `${codebookEntries} qualitative codes · ${codedSegments} coded segments · ${analyticalMemos} memos · IRB Shield ${computed.irbArmed ? `armed (${irbShieldRules} rules)` : "ready"}`
        : "No qualitative coding runs recorded yet",
      metrics: {
        codebookEntries,
        codedSegments,
        analyticalMemos,
        irbShieldRules,
      },
    }, "L1.5");
  }

  getQualitativeCodebookPayload() {
    if (this._irbStoreCorruptError) {
      throw new Error(
        `IRB Shield key file (${irbCore.IRB_KEY_PATH}) is corrupt or unreadable — refusing codebook export to protect participant privacy.`
      );
    }
    if (!this._irbStoreCache && this.app?.vault?.getAbstractFileByPath?.(irbCore.IRB_KEY_PATH)) {
      throw new Error(
        `IRB Shield key file (${irbCore.IRB_KEY_PATH}) has not finished loading — refusing codebook export until verified.`
      );
    }
    const idx = this.index || { codeTree: [], flatCodes: [], segments: [], memos: [] };
    const flat = Array.isArray(idx.flatCodes) ? idx.flatCodes : [];
    const irbStore = this._irbStoreCache;
    const scrub = (txt) =>
      irbStore && irbStore.enabled && Array.isArray(irbStore.entries) && irbStore.entries.length
        ? irbCore.scrubTextWithShield(String(txt == null ? "" : txt), irbStore).text
        : String(txt == null ? "" : txt);
    const scrubTree = (nodes) =>
      (Array.isArray(nodes) ? nodes : []).map((n) =>
        Object.assign({}, n, {
          name: scrub(n.name || ""),
          path: scrub(n.path || ""),
          description: scrub(n.description || ""),
          children: scrubTree(n.children || []),
        })
      );
    const cleanTree = scrubTree(idx.codeTree || []);
    const qdcXml = flat.length > 0 ? qdpxCore.exportQdcCodebookXml(cleanTree, { origin: "Qualitative Studio (Aporia Atelier)" }) : "";
    const mdLines = [
      "# Qualitative Studio — Inductive Hierarchical Codebook",
      "",
      `> **Codes:** ${flat.length} · **Coded Segments:** ${(idx.segments || []).length} · **Analytical Memos:** ${(idx.memos || []).length}`,
      "",
      "| Code Path | Color | Direct | Subtree | Description |",
      "| :--- | :---: | :---: | :---: | :--- |",
      ...flat.map((c) => `| \`#${scrub(c.path || "").replace(/\|/g, "\\|")}\` | \`${c.color || "#E879F9"}\` | ${c.directCount || 0} | ${c.subtreeCount || c.directCount || 0} | ${scrub(c.description || "—").replace(/\|/g, "\\|").replace(/\r?\n/g, " ")} |`),
      "",
    ];
    return {
      hasCodes: flat.length > 0,
      codeCount: flat.length,
      segmentCount: (idx.segments || []).length,
      memoCount: (idx.memos || []).length,
      qdcXml,
      markdownIndex: flat.length > 0 ? mdLines.join("\n") : "",
    };
  }

  async importQualitativeCodebookXml(xmlText) {
    const parsed = qdpxCore.parseRefiQdaXml(String(xmlText || ""));
    const codes = Array.isArray(parsed.codes) ? parsed.codes : [];
    const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
    for (const c of codes) {
      if (!c || !c.path) continue;
      const key = String(c.path);
      if (FORBIDDEN_KEYS.has(key) || key.split("/").some((seg) => FORBIDDEN_KEYS.has(seg))) continue;
      this.settings.codeDefs[key] = {
        color: c.color || qdaCore.deterministicColor(key),
        description: c.description || (this.settings.codeDefs[key] && this.settings.codeDefs[key].description) || "",
      };
    }
    await this.saveSettings();
    await this.rebuildIndex();
    this.refreshViews();
    return {
      importedCount: codes.length,
      projectName: parsed.projectName || "Qualitative Codebook",
    };
  }

  refreshViews() {
    if (!this.app || !this.app.workspace || typeof this.app.workspace.getLeavesOfType !== "function") return;
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_QUALITATIVE_STUDIO) || []) {
      if (leaf && leaf.view && typeof leaf.view.render === "function") {
        leaf.view.render();
      }
    }
  }

  registerWithSuiteRegistry() {
    const reg = ensureSuiteRegistry();
    reg.scrubIrbText = (text) => {
      if (this._irbStoreCorruptError) {
        throw new Error(`IRB Shield fail-closed: ${irbCore.IRB_KEY_PATH} is corrupt or unreadable.`);
      }
      if (!this._irbStoreCache && this.app?.vault?.getAbstractFileByPath?.(irbCore.IRB_KEY_PATH)) {
        throw new Error(`IRB Shield fail-closed: ${irbCore.IRB_KEY_PATH} exists on disk but has not loaded yet.`);
      }
      if (!this._irbStoreCache || !this._irbStoreCache.enabled) return { text: String(text == null ? "" : text), scrubbed: false, replacements: 0 };
      return irbCore.scrubTextWithShield(text, this._irbStoreCache);
    };
    reg.openIrbShield = (sourceEl) => this.openIrbShieldModal(sourceEl);
    reg.registerPlugin({
      id: "qualitative-studio",
      name: "Qualitative Studio",
      layer: "1.5",
      version: this.manifest.version,
      getHealth: () => ({
        id: "qualitative-studio",
        active: true,
        version: this.manifest.version,
        codes: this.index.flatCodes.length,
        segments: this.index.segments.length,
        memos: this.index.memos.length,
      }),
      getChronicleLevelReport: (opts) => this.getChronicleLevelReport(opts),
      getQualitativeCodebookPayload: () => this.getQualitativeCodebookPayload(),
      importQualitativeCodebookXml: (xmlText) => this.importQualitativeCodebookXml(xmlText),
      getAssetFolders: () => [this.settings.exportsFolder || "_QDA_Exports"],
      getActions: () => [
        { label: "Open Qualitative Studio", run: () => void this.activateView() },
        { label: "Export REFI-QDA (.qdpx)", run: () => void this.exportQdpxToVault() },
      ],
    });
  }

  unregisterFromSuiteRegistry() {
    const g = typeof window !== "undefined" ? window : globalThis;
    if (g.__researcherSuiteRegistry && typeof g.__researcherSuiteRegistry.unregisterPlugin === "function") {
      g.__researcherSuiteRegistry.unregisterPlugin("qualitative-studio");
    }
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }

  async refreshDirtyDocsIfNeeded() {
    if (!this.indexBuilt || (this._dirtyDocPaths && this._dirtyDocPaths.size > 0)) {
      await this.rebuildIndex();
    }
  }

  async ensureIndexFresh() {
    if (!this.indexBuilt || (this._dirtyDocPaths && this._dirtyDocPaths.size > 0)) {
      await this.rebuildIndex();
    }
  }

  async rebuildIndex() {
    const includes = parseCsvFolders(this.settings.includeFolders);
    const excludes = parseCsvFolders(this.settings.excludeFolders);
    const files = this.app.vault
      .getMarkdownFiles()
      .filter((f) => {
        if (excludes.some((ex) => f.path === ex || f.path.startsWith(`${ex}/`))) return false;
        if (includes.length > 0 && !includes.some((inc) => f.path === inc || f.path.startsWith(`${inc}/`))) return false;
        return true;
      })
      .sort((a, b) => a.path.localeCompare(b.path));

    const documents = [];
    const segments = [];
    const memos = [];
    const litRecords = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      let content = "";
      try {
        content = await this.app.vault.cachedRead(f);
      } catch (_err) {
        continue;
      }
      documents.push({ path: f.path, title: f.basename, content, mtime: (f.stat && f.stat.mtime) || 0 });
      const segs = qdaCore.extractCodedSegmentsFromMarkdown(content, {
        docPath: f.path,
        docTitle: f.basename,
        docOrder: i,
        ingestNotetakerMarks: this.settings.ingestNotetakerMarks !== false,
      });
      for (const s of segs) segments.push(s);
      const parsedMemos = qdaCore.parseAnalyticalMemo(content, f.path);
      for (const m of parsedMemos) memos.push(m);
      const litRec = qdaCore.extractLiteratureRecordsFromMarkdown(content, { docPath: f.path, docTitle: f.basename });
      if (litRec) litRecords.push(litRec);
    }

    const codeTree = qdaCore.buildCodebookTree(segments, this.settings.codeDefs || {});
    const flatCodes = qdaCore.flattenCodebookTree(codeTree);
    this.index = { documents, segments, memos, litRecords, codeTree, flatCodes };

    // Always index converted transcripts in importsFolder and _QDA_Demo so Media tab sees them even across reloads
    const impPrefix = normalizePath(this.settings.importsFolder || "_QDA_Imports") + "/";
    const demoPrefix = "_QDA_Demo/";
    const extraTx = [];
    for (const mf of this.app.vault.getMarkdownFiles()) {
      if (mf.path.startsWith(impPrefix) || mf.path.startsWith(demoPrefix)) {
        try {
          const content = await this.app.vault.cachedRead(mf);
          if (/^qs_type:\s*transcript\b/m.test(content)) {
            extraTx.push({ path: mf.path, title: mf.basename, content });
          }
        } catch (_err) {}
      }
    }
    this.extraTranscriptDocs = extraTx;
    if (this._dirtyDocPaths) this._dirtyDocPaths.clear();
    this.indexBuilt = true;
  }

  async stagePathsInShareKit(paths, { openShareStudio = false } = {}) {
    const clean = (Array.isArray(paths) ? paths : [paths]).map((p) => normalizePath(String(p || "").trim())).filter(Boolean);
    if (!clean.length) return false;
    const g = typeof window !== "undefined" ? window : globalThis;
    const reg = g && g.__researcherSuiteRegistry;
    const stager =
      (reg && typeof reg.stageAssetsInShareKit === "function" && reg.stageAssetsInShareKit) ||
      (reg && typeof reg.getPlugin === "function" && reg.getPlugin("taxonomy-pdf-triage")?.stageAssetsInShareKit) ||
      null;
    if (typeof stager === "function") {
      await stager(clean, { openShareStudio, sourceLabel: "Qualitative Studio" });
      return true;
    }
    if (typeof stageUniversalShareKitAssets === "function") {
      const uRes = await stageUniversalShareKitAssets(this.app, clean, {
        openDrawer: openShareStudio,
        sourceLabel: "Qualitative Studio",
        stageId: "l1.5",
      });
      return Boolean(uRes && uRes.ok);
    }
    new Notice(`Saved to ${clean[0]} and ready for Colleague Share Kit staging.`);
    return false;
  }

  async sendTriangulationToLoom(triResult, { openLoom = true } = {}) {
    let irbSt;
    try {
      irbSt = await this.loadIrbStore({ failClosed: true });
    } catch (err) {
      new Notice(`⛔ ${(err && err.message) || err}`, 6500);
      return null;
    }
    let md = qdaCore.buildTriangulatedBlockMarkdown(triResult);
    let irbCount = 0;
    if (irbSt && irbSt.enabled && irbSt.entries.length) {
      const sc = irbCore.scrubTextWithShield(md, irbSt);
      md = sc.text;
      irbCount = sc.replacements;
    }
    const folder = normalizePath(`${this.settings.exportsFolder || "_QDA_Exports"}/Triangulation`);
    await this.ensureFolder(folder);
    const slug = sanitizeSlug(triResult.codePath || "triangulation");
    const outPath = normalizePath(`${folder}/Triangulation-${slug}.md`);
    const existing = this.app.vault.getAbstractFileByPath(outPath);
    if (existing instanceof TFile) await this.app.vault.modify(existing, md);
    else await this.app.vault.create(outPath, md);
    new Notice(`Saved triangulated synthesis to ${outPath}${irbCount ? ` (${irbCount} IRB-scrubbed)` : ""}. Ready for Evidence Loom.`);
    if (openLoom && this.app.commands && this.app.commands.commands && this.app.commands.commands["evidence-loom:open-evidence-loom"]) {
      this.app.commands.executeCommandById("evidence-loom:open-evidence-loom");
    }
    return outPath;
  }

  focusRevealedLeaf(leaf, sourceEl, label) {
    if (!leaf) return;
    const targetDoc =
      (leaf.view && leaf.view.containerEl && leaf.view.containerEl.ownerDocument) ||
      (leaf.containerEl && leaf.containerEl.ownerDocument) ||
      null;
    const targetWin = targetDoc && targetDoc.defaultView ? targetDoc.defaultView : null;
    if (targetWin && typeof targetWin.focus === "function") {
      try { targetWin.focus(); } catch (_) {}
    }
    const sourceDoc = sourceEl && sourceEl.ownerDocument ? sourceEl.ownerDocument : null;
    if (sourceDoc && targetDoc && sourceDoc !== targetDoc && typeof showWindowAwareNotice === "function") {
      showWindowAwareNotice(`${label || "View"} focused in its open window.`, sourceEl, 2400);
    }
  }

  async activateView(initialTab, sourceEl) {
    const { workspace } = this.app;
    const existing = workspace.getLeavesOfType(VIEW_TYPE_QUALITATIVE_STUDIO);
    if (existing.length > 0) {
      await workspace.revealLeaf(existing[0]);
      this.focusRevealedLeaf(existing[0], sourceEl, "Qualitative Studio");
      if (initialTab && existing[0].view instanceof QualitativeStudioView) {
        existing[0].view.setActiveTab(initialTab);
      }
      return;
    }
    const leaf = workspace.getLeaf("tab");
    await leaf.setViewState({ type: VIEW_TYPE_QUALITATIVE_STUDIO, active: true });
    await workspace.revealLeaf(leaf);
    this.focusRevealedLeaf(leaf, sourceEl, "Qualitative Studio");
    if (initialTab && leaf.view instanceof QualitativeStudioView) {
      leaf.view.setActiveTab(initialTab);
    }
  }

  async ensureFolder(folderPath) {
    const clean = normalizePath(folderPath);
    if (!clean) return;
    if (!this.app.vault.getAbstractFileByPath(clean)) {
      await this.app.vault.createFolder(clean);
    }
  }

  async openNoteAtLine(filePath, lineNumber, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    const newWin = Boolean(o.newWindow);
    const af = this.app.vault.getAbstractFileByPath(filePath);
    if (!(af instanceof TFile)) return;
    let leaf = null;
    let fellBackToTab = false;
    if (newWin) {
      if (obsidian.Platform && obsidian.Platform.isMobileApp) {
        fellBackToTab = true;
      } else {
        try {
          leaf = this.app.workspace.getLeaf("window");
        } catch (_) {}
        if (!leaf && typeof this.app.workspace.openPopoutLeaf === "function") {
          try {
            leaf = this.app.workspace.openPopoutLeaf();
          } catch (_) {}
        }
        if (!leaf) fellBackToTab = true;
      }
    }
    if (!leaf) leaf = this.app.workspace.getLeaf("tab");
    await leaf.openFile(af);
    const view = leaf.view;
    if (view instanceof MarkdownView && view.editor && lineNumber > 0) {
      const target = Math.max(0, lineNumber - 1);
      view.editor.setCursor({ line: target, ch: 0 });
      view.editor.scrollIntoView({ from: { line: target, ch: 0 }, to: { line: target, ch: 0 } }, true);
    }
    if (fellBackToTab) {
      new Notice("Pop-out windows are unavailable on Mobile — opened in a new tab instead.");
    } else if (newWin) {
      this.focusRevealedLeaf(leaf, o.sourceEl || null, af.basename);
    }
  }

  async ensureAuditTrailFile() {
    const af = this.app.vault.getAbstractFileByPath(qdaCore.AUDIT_TRAIL_FILE);
    if (af instanceof TFile) return af;
    const header = [
      "---",
      "qs_type: audit-trail",
      "schema: qs-ledger-v1",
      "---",
      "# Qualitative Codebook Reflexive Audit Trail (Lincoln & Guba)",
      "",
      "Immutable dependability ledger recording every codebook rename, merge, split, analytical memo, and thematic saturation milestone.",
      "",
    ].join("\n");
    return await this.app.vault.create(qdaCore.AUDIT_TRAIL_FILE, header);
  }

  async loadAuditTrailEntries() {
    const af = this.app.vault.getAbstractFileByPath(qdaCore.AUDIT_TRAIL_FILE);
    if (!(af instanceof TFile)) {
      this.auditTrailEntries = [];
      return [];
    }
    try {
      const raw = await this.app.vault.cachedRead(af);
      this.auditTrailEntries = qdaCore.parseAuditTrailMarkdown(raw);
    } catch (_) {
      this.auditTrailEntries = [];
    }
    return this.auditTrailEntries;
  }

  async appendAuditTrailEntry(entrySpec) {
    const af = await this.ensureAuditTrailFile();
    const block = qdaCore.formatAuditTrailEntryMarkdown(entrySpec);
    const cur = await this.app.vault.read(af);
    await this.app.vault.modify(af, cur.replace(/\s*$/, "\n\n") + block);
    await this.loadAuditTrailEntries();
  }

  async applyFileDiffs(fileDiffs, label, auditMeta) {
    const meta = auditMeta && typeof auditMeta === "object" ? auditMeta : {};
    const renameSpec = meta.renameSpec || null;
    const docByPath = new Map((this.index?.documents || []).map((d) => [d.path, d]));
    let updated = 0;
    let skippedStale = 0;
    let totalSegments = 0;
    for (const diff of fileDiffs) {
      const af = this.app.vault.getAbstractFileByPath(diff.path);
      if (!(af instanceof TFile)) continue;
      const snapDoc = docByPath.get(diff.path);
      const applyAtomic = async () => {
        let didChange = false;
        let reps = Number(diff.count || diff.replacements || 0);
        if (typeof this.app.vault.process === "function") {
          await this.app.vault.process(af, (liveText) => {
            if (renameSpec && renameSpec.sourceCode && renameSpec.targetCode) {
              const livePlan = qdaCore.planCodeRenameOrMerge(
                [{ path: af.path, title: af.basename, content: liveText }],
                renameSpec.sourceCode,
                renameSpec.targetCode,
                { cascade: Boolean(renameSpec.cascade) }
              );
              const liveDiff = livePlan && livePlan.fileDiffs && livePlan.fileDiffs[0];
              if (!liveDiff || liveDiff.nextContent === liveText) return liveText;
              didChange = true;
              reps = Number(liveDiff.count || liveDiff.replacements || 0);
              return liveDiff.nextContent;
            }
            if (snapDoc && typeof snapDoc.content === "string" && liveText !== snapDoc.content) {
              skippedStale++;
              return liveText;
            }
            didChange = liveText !== diff.nextContent;
            return diff.nextContent;
          });
        } else {
          const liveText = await this.app.vault.read(af);
          if (snapDoc && typeof snapDoc.content === "string" && liveText !== snapDoc.content) {
            skippedStale++;
            return;
          }
          await this.app.vault.modify(af, diff.nextContent);
          didChange = true;
        }
        if (didChange) {
          updated++;
          totalSegments += reps;
        }
      };
      await applyAtomic();
    }
    if (updated > 0) {
      const lbl = String(label || "refactor");
      const m = /#([^\s]+)\s*(?:->|→)\s*#([^\s]+)/.exec(lbl);
      await this.appendAuditTrailEntry(
        Object.assign(
          {
            action: /split/i.test(lbl) ? "split" : /merge/i.test(lbl) ? "merge" : "rename",
            before: m ? m[1] : lbl,
            after: m ? m[2] : "",
            affectedFiles: updated,
            affectedSegments: totalSegments,
            rationale: `Applied ${lbl} across ${updated} vault note(s).`,
          },
          meta
        )
      ).catch(() => {});
    }
    await this.rebuildIndex();
    const staleNote = skippedStale > 0 ? ` (${skippedStale} modified note(s) skipped to protect concurrent edits — re-run split to update)` : "";
    new Notice(`Qualitative Studio: Applied ${label} across ${updated} file(s).${staleNote}`);
  }

  async createAnalyticalMemo(payload) {
    await this.ensureFolder(this.settings.memosFolder);
    const slug = sanitizeSlug(payload.title);
    const target = normalizePath(`${this.settings.memosFolder}/${slug}.md`);
    let finalPath = target;
    let counter = 2;
    while (this.app.vault.getAbstractFileByPath(finalPath)) {
      finalPath = normalizePath(`${this.settings.memosFolder}/${slug}-${counter}.md`);
      counter++;
    }
    const md = qdaCore.buildAnalyticalMemoMarkdown(payload);
    const created = await this.app.vault.create(finalPath, md);
    await this.appendAuditTrailEntry({
      action: "memo",
      cycle: 3,
      before: "",
      after: Array.isArray(payload.codes) && payload.codes.length ? payload.codes.join(", ") : payload.title,
      affectedFiles: 1,
      affectedSegments: 1,
      rationale: `Created analytical memo "${payload.title}".`,
    }).catch(() => {});
    await this.rebuildIndex();
    const leaf = this.app.workspace.getLeaf("tab");
    await leaf.openFile(created);
    new Notice(`Qualitative Studio: Created memo "${payload.title}".`);
  }

  async convertTranscriptToMarkdown(sourcePath, mediaPath, onProgress) {
    const af = this.app.vault.getAbstractFileByPath(sourcePath);
    if (!(af instanceof TFile)) return null;
    if (typeof onProgress === "function") onProgress(28, `Step 1/3 · Parsing ${af.name}…`, false);
    const raw = await this.app.vault.read(af);
    const cues = txCore.parseTranscriptAuto(raw, af.extension);
    if (cues.length === 0) {
      new Notice("Qualitative Studio: No transcript cues found in that file.");
      return null;
    }
    if (typeof onProgress === "function") onProgress(62, `Step 2/3 · Writing ${cues.length} cue(s) to Markdown…`, false);
    await this.ensureFolder(this.settings.importsFolder);
    const outPath = normalizePath(`${this.settings.importsFolder}/${sanitizeSlug(af.basename)}.md`);
    const md = txCore.transcriptCuesToMarkdown(cues, {
      title: af.basename,
      mediaPath: mediaPath || "",
      sourcePath,
    });
    const existing = this.app.vault.getAbstractFileByPath(outPath);
    if (existing instanceof TFile) await this.app.vault.modify(existing, md);
    else await this.app.vault.create(outPath, md);

    if (typeof onProgress === "function") onProgress(88, `Step 3/3 · Indexing ${af.basename}.md…`, false);
    this.upsertDocumentInIndex(outPath, af.basename, md);
    new Notice(`Qualitative Studio: Converted ${cues.length} cue(s) to ${outPath}.`);
    return outPath;
  }

  upsertDocumentInIndex(docPath, docTitle, content) {
    const cleanPath = normalizePath(docPath);
    if (!this.extraTranscriptDocs) this.extraTranscriptDocs = [];
    const exIdx = this.extraTranscriptDocs.findIndex((d) => d.path === cleanPath);
    const rec = { path: cleanPath, title: docTitle, content };
    if (exIdx >= 0) this.extraTranscriptDocs[exIdx] = rec;
    else this.extraTranscriptDocs.push(rec);

    if (!this.index || !Array.isArray(this.index.documents)) return;
    const dIdx = this.index.documents.findIndex((d) => d.path === cleanPath);
    if (dIdx >= 0) this.index.documents[dIdx] = rec;
    else this.index.documents.push(rec);

    // Refresh segments for this single document cleanly without re-reading the entire vault
    const keptSegs = (this.index.segments || []).filter((s) => s.docPath !== cleanPath);
    const newSegs = qdaCore.extractCodedSegmentsFromMarkdown(content, {
      docPath: cleanPath,
      docTitle,
      docOrder: dIdx >= 0 ? dIdx : this.index.documents.length - 1,
      ingestNotetakerMarks: this.settings.ingestNotetakerMarks !== false,
    });
    this.index.segments = [...keptSegs, ...newSegs];
    this.index.codeTree = qdaCore.buildCodebookTree(this.index.segments, this.settings.codeDefs || {});
    this.index.flatCodes = qdaCore.flattenCodebookTree(this.index.codeTree);
  }

  async loadDemoInterview() {
    const bundle = txCore.buildDemoInterviewBundle();
    await this.ensureFolder(bundle.folder);
    const audioPath = normalizePath(bundle.audioPath);
    const txPath = normalizePath(bundle.transcriptPath);
    const ab = bundle.wavBytes.buffer.slice(bundle.wavBytes.byteOffset, bundle.wavBytes.byteOffset + bundle.wavBytes.byteLength);
    const existingAudio = this.app.vault.getAbstractFileByPath(audioPath);
    if (existingAudio instanceof TFile) await this.app.vault.modifyBinary(existingAudio, ab);
    else await this.app.vault.createBinary(audioPath, ab);

    const existingTx = this.app.vault.getAbstractFileByPath(txPath);
    if (existingTx instanceof TFile) await this.app.vault.modify(existingTx, bundle.transcriptMarkdown);
    else await this.app.vault.create(txPath, bundle.transcriptMarkdown);

    this.upsertDocumentInIndex(txPath, "Demo_Interview_Curatorial_Trust", bundle.transcriptMarkdown);
    await this.activateView("media");
    const leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE_QUALITATIVE_STUDIO)[0];
    if (leaf && leaf.view instanceof QualitativeStudioView) {
      leaf.view.selectedMediaPath = audioPath;
      leaf.view.selectedTranscriptPath = txPath;
      leaf.view.mediaCurrentTimeSec = 0;
      leaf.view.waveformPeaks = null;
      await leaf.view.decodeSelectedMediaPeaks();
      leaf.view.render();
    }
    new Notice(`Loaded interactive 24s Demo Interview (${bundle.cueCount} synced cues) in ${bundle.folder}/`);
  }

  async clearDemoInterview() {
    const bundle = txCore.buildDemoInterviewBundle();
    const paths = [normalizePath(bundle.audioPath), normalizePath(bundle.transcriptPath)];
    for (const p of paths) {
      const af = this.app.vault.getAbstractFileByPath(p);
      if (af instanceof TFile) {
        try { await this.app.fileManager.trashFile(af); } catch (_) {}
      }
    }
    const dir = this.app.vault.getAbstractFileByPath(bundle.folder);
    if (dir && Array.isArray(dir.children) && dir.children.length === 0) {
      try { await this.app.fileManager.trashFile(dir); } catch (_) {}
    }
    if (Array.isArray(this.extraTranscriptDocs)) {
      this.extraTranscriptDocs = this.extraTranscriptDocs.filter((d) => d && !String(d.path || "").startsWith(`${bundle.folder}/`));
    }
    await this.rebuildIndex(false);
    const leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE_QUALITATIVE_STUDIO)[0];
    if (leaf && leaf.view instanceof QualitativeStudioView) {
      if (String(leaf.view.selectedMediaPath || "").startsWith(`${bundle.folder}/`)) leaf.view.selectedMediaPath = "";
      if (String(leaf.view.selectedTranscriptPath || "").startsWith(`${bundle.folder}/`)) leaf.view.selectedTranscriptPath = "";
      leaf.view.waveformPeaks = null;
      leaf.view.mediaCurrentTimeSec = 0;
      leaf.view.render();
    }
    new Notice(`Cleared Demo Interview files (${bundle.folder}/).`);
  }

  async codeTranscriptCue(filePath, lineNumber, codePath) {
    const af = this.app.vault.getAbstractFileByPath(filePath);
    if (!(af instanceof TFile)) return;
    const raw = await this.app.vault.read(af);
    const next = txCore.appendCodeToTranscriptLine(raw, lineNumber, codePath);
    if (next !== raw) {
      await this.app.vault.modify(af, next);
      this.upsertDocumentInIndex(af.path, af.basename, next);
      new Notice(`Applied #${codePath} to cue.`);
    }
  }

  async exportCsvToVault() {
    await this.ensureIndexFresh();
    await this.ensureFolder(this.settings.exportsFolder);
    const irbStore = await this.loadIrbStore({ failClosed: true });
    let irbTotal = 0;
    const scrubVal = (txt) => {
      const str = String(txt == null ? "" : txt);
      let out = str;
      if (irbStore && irbStore.enabled && Array.isArray(irbStore.entries) && irbStore.entries.length) {
        const res = irbCore.scrubTextWithShield(str, irbStore);
        irbTotal += res.replacements || 0;
        out = res.text;
      }
      // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
      if (/^[=+\-@\t\r]/.test(out)) out = "'" + out;
      return out;
    };
    const safeSegments = (this.index.segments || []).map((seg) =>
      Object.assign({}, seg, {
        docTitle: scrubVal(seg.docTitle || ""),
        docPath: scrubVal(seg.docPath || ""),
        text: scrubVal(seg.text || ""),
        excerpt: scrubVal(seg.excerpt || ""),
        codes: Array.isArray(seg.codes) ? seg.codes.map((c) => scrubVal(c)) : seg.codes,
      })
    );
    const dateISO = new Date().toISOString().slice(0, 10);
    const csv = qdaCore.exportCodedSegmentsCsv(safeSegments);
    const outPath = normalizePath(`${this.settings.exportsFolder}/coded-excerpts-${dateISO}.csv`);
    const existing = this.app.vault.getAbstractFileByPath(outPath);
    if (existing instanceof TFile) await this.app.vault.modify(existing, csv);
    else await this.app.vault.create(outPath, csv);
    new Notice(`Qualitative Studio: Exported ${safeSegments.length} excerpts to ${outPath}${irbTotal > 0 ? ` (IRB Shield scrubbed ${irbTotal} match(es))` : ""}.`);
  }

  async loadIrbStore({ failClosed = false } = {}) {
    const af = this.app.vault.getAbstractFileByPath(irbCore.IRB_KEY_PATH);
    let rawText = null;
    let parsed = null;
    this._irbStoreCorruptError = null;
    try {
      if (af instanceof TFile) {
        rawText = await this.app.vault.read(af);
      } else if (
        this.app.vault.adapter &&
        typeof this.app.vault.adapter.exists === "function" &&
        (await this.app.vault.adapter.exists(irbCore.IRB_KEY_PATH))
      ) {
        rawText = await this.app.vault.adapter.read(irbCore.IRB_KEY_PATH);
      }
      if (rawText != null) {
        parsed = JSON.parse(rawText);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new Error("pseudonyms.json must be a JSON object");
        }
        if (parsed.entries !== undefined && !Array.isArray(parsed.entries)) {
          throw new Error("pseudonyms.json 'entries' must be an array");
        }
      }
    } catch (err) {
      this._irbStoreCorruptError = err || new Error("Corrupt IRB pseudonym store");
      this._irbStoreCache = null;
      if (failClosed) {
        throw new Error(
          `IRB Shield key file (${irbCore.IRB_KEY_PATH}) is corrupt or unreadable — refusing export to protect participant privacy.`
        );
      }
      return null;
    }
    this._irbStoreCache = irbCore.normalizePseudonymStore(parsed);
    return this._irbStoreCache;
  }

  async saveIrbStore(store) {
    const norm = irbCore.normalizePseudonymStore(store);
    this._irbStoreCache = norm;
    await this.ensureFolder(irbCore.IRB_KEY_FOLDER);
    const json = JSON.stringify(norm, null, 2) + "\n";
    const af = this.app.vault.getAbstractFileByPath(irbCore.IRB_KEY_PATH);
    if (af instanceof TFile) await this.app.vault.modify(af, json);
    else await this.app.vault.create(irbCore.IRB_KEY_PATH, json);
    return norm;
  }

  async scanVaultForIrbCandidates(store) {
    const mdFiles = this.app.vault.getMarkdownFiles().filter((f) => !irbCore.isIrbKeyPath(f.path)).slice(0, 80);
    const allText = [];
    for (const f of mdFiles) {
      try {
        allText.push(await this.app.vault.cachedRead(f));
      } catch (_) {}
    }
    return irbCore.detectCandidateEntities(allText.join("\n"), store);
  }

  async exportQdpxToVault() {
    await this.ensureIndexFresh();
    await this.ensureFolder(this.settings.exportsFolder);
    const irbStore = await this.loadIrbStore({ failClosed: true });
    const scrub = (s) => (irbStore.enabled && irbStore.entries.length ? irbCore.scrubTextWithShield(s, irbStore).text : s);
    let irbTotal = 0;
    const countScrub = (s) => {
      if (!irbStore.enabled || !irbStore.entries.length) return s;
      const r = irbCore.scrubTextWithShield(s, irbStore);
      irbTotal += r.replacements;
      return r.text;
    };
    const scrubCodeTree = (nodes) =>
      (Array.isArray(nodes) ? nodes : []).map((n) =>
        Object.assign({}, n, {
          name: countScrub(n.name || ""),
          path: countScrub(n.path || ""),
          description: countScrub(n.description || ""),
          children: scrubCodeTree(n.children || []),
        })
      );
    const cleanCodeTree = scrubCodeTree(this.index.codeTree || []);
    const segments = this.index.segments.map((seg) =>
      Object.assign({}, seg, {
        docTitle: countScrub(seg.docTitle || ""),
        docPath: countScrub(seg.docPath || ""),
        codes: Array.isArray(seg.codes) ? seg.codes.map((c) => countScrub(c)) : seg.codes,
        text: countScrub(seg.text || ""),
        excerpt: countScrub(seg.excerpt || ""),
      })
    );
    const documents = (this.index.documents || []).map((doc) =>
      Object.assign({}, doc, {
        title: scrub(doc.title || ""),
        path: scrub(doc.path || ""),
        text: scrub(doc.text || ""),
        content: scrub(doc.content || ""),
      })
    );
    const memos = (this.index.memos || []).map((m) =>
      Object.assign({}, m, {
        title: scrub(m.title || ""),
        body: countScrub(m.body || ""),
      })
    );
    const archived = qdpxCore.exportQdpxArchive({
      projectName: scrub(this.app.vault.getName() || "Qualitative Studio Project"),
      codeTree: cleanCodeTree,
      segments,
      documents,
      memos,
    });
    const outPath = normalizePath(`${this.settings.exportsFolder}/${archived.fileName}`);
    const existing = this.app.vault.getAbstractFileByPath(outPath);
    const ab = archived.bytes.buffer.slice(archived.bytes.byteOffset, archived.bytes.byteOffset + archived.bytes.byteLength);
    if (existing instanceof TFile) await this.app.vault.modifyBinary(existing, ab);
    else await this.app.vault.createBinary(outPath, ab);
    new Notice(
      `Qualitative Studio: Exported ${archived.fileName} (${archived.stats.codeCount} codes, ${archived.stats.selectionCount} selections${irbTotal > 0 ? ` · IRB Shield scrubbed ${irbTotal} match(es)` : ""}).`
    );
    return outPath;
  }

  async exportQdcToVault() {
    await this.ensureIndexFresh();
    await this.ensureFolder(this.settings.exportsFolder);
    const irbStore = await this.loadIrbStore({ failClosed: true });
    let irbTotal = 0;
    const scrubDesc = (txt) => {
      const str = String(txt == null ? "" : txt);
      if (!irbStore.enabled || !Array.isArray(irbStore.entries) || !irbStore.entries.length) return str;
      const res = irbCore.scrubTextWithShield(str, irbStore);
      irbTotal += res.replacements;
      return res.text;
    };
    const scrubCodeTree = (nodes) =>
      (Array.isArray(nodes) ? nodes : []).map((n) =>
        Object.assign({}, n, {
          name: scrubDesc(n.name || ""),
          path: scrubDesc(n.path || ""),
          description: scrubDesc(n.description || ""),
          children: scrubCodeTree(n.children || []),
        })
      );
    const cleanTree = scrubCodeTree(this.index.codeTree || []);
    const dateISO = new Date().toISOString().slice(0, 10);
    const xml = qdpxCore.exportQdcCodebookXml(cleanTree, { origin: "Qualitative Studio (Aporia Atelier)" });
    const outPath = normalizePath(`${this.settings.exportsFolder}/codebook-${dateISO}.qdc`);
    const existing = this.app.vault.getAbstractFileByPath(outPath);
    if (existing instanceof TFile) await this.app.vault.modify(existing, xml);
    else await this.app.vault.create(outPath, xml);
    new Notice(
      `Qualitative Studio: Exported codebook to ${outPath}${irbTotal > 0 ? ` (IRB Shield scrubbed ${irbTotal} match(es))` : ""}.`
    );
    return outPath;
  }

  async previewImportFromVault(vaultPath) {
    const af = this.app.vault.getAbstractFileByPath(vaultPath);
    if (!(af instanceof TFile)) return;
    try {
      this._lastImportWarning = "";
      const bin = await this.app.vault.readBinary(af);
      this.openImportPreview(af.name, new Uint8Array(bin));
    } catch (err) {
      this._lastImportWarning = err instanceof Error ? err.message : String(err);
      new Notice(`Qualitative Studio: ${this._lastImportWarning}`, 7000);
      this.refreshViews();
    }
  }

  openImportPreview(fileName, rawBytes) {
    this._lastImportWarning = "";
    const safeName = String(fileName || "file");
    const bytes =
      rawBytes instanceof Uint8Array
        ? rawBytes
        : rawBytes && typeof rawBytes.byteLength === "number"
        ? new Uint8Array(
            rawBytes.buffer
              ? rawBytes.buffer.slice(rawBytes.byteOffset || 0, (rawBytes.byteOffset || 0) + rawBytes.byteLength)
              : rawBytes
          )
        : null;
    if (!bytes || !bytes.length) {
      throw new Error(`"${safeName}" is empty. Choose a valid REFI-QDA (.qdpx / .qdc / .qde) file.`);
    }
    const lower = safeName.toLowerCase();
    if (lower.endsWith(".docx")) {
      throw new Error(`"${safeName}" is a Word (.docx) manuscript, not a REFI-QDA project. Import advisor Word comments in Evidence Loom instead.`);
    }
    if (lower.endsWith(".pdf")) {
      throw new Error(`"${safeName}" is a PDF, not a REFI-QDA (.qdpx / .qdc) export.`);
    }
    const headTxt = new TextDecoder("utf-8", { fatal: false }).decode(bytes.slice(0, 4096));
    if (lower.endsWith(".md") || lower.endsWith(".txt") || (!lower.endsWith(".qdpx") && !lower.endsWith(".zip") && /^\s*---\r?\n/.test(headTxt))) {
      if (/AA_CHRONICLE_|aa_chronicle_schema:/i.test(headTxt)) {
        throw new Error(`"${safeName}" is a Study Chronicle (.md), not a REFI-QDA file. Open it in Command Center → Study Chronicle.`);
      }
      if (/tpt-methodology-pack-v1|tpt-study-pack-v1/i.test(headTxt)) {
        throw new Error(`"${safeName}" is a Methodology Pack (.md). Import it in Command Center → Share & Diff (Co-Author Diff).`);
      }
      throw new Error(
        `"${safeName}" is a Markdown/text note, not a REFI-QDA (.qdpx / .qdc / .qde) archive. Qualitative Studio already indexes vault Markdown notes automatically — click Rescan vault instead.`
      );
    }

    const isXml = /\.(qdc|qde|xml)$/i.test(safeName);
    let parsed;
    if (isXml) {
      const xmlStr = new TextDecoder("utf-8").decode(bytes);
      if (!/<(?:CodeBook|Project)\b/i.test(xmlStr)) {
        throw new Error(`"${safeName}" does not contain a valid REFI-QDA <CodeBook> or <Project> XML root.`);
      }
      parsed = qdpxCore.parseRefiQdaXml(xmlStr);
    } else {
      if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
        throw new Error(`"${safeName}" is not a valid REFI-QDA .qdpx archive (missing ZIP header).`);
      }
      const zipAscii = new TextDecoder("latin1", { fatal: false }).decode(bytes);
      const looksLikeShareKitZip =
        /(?:^|\/)00_START_HERE\.md\b/.test(zipAscii) ||
        /(?:^|\/)01_Codebook\/Methodology_Pack\.md\b/.test(zipAscii) ||
        /(?:^|\/)Methodology_Pack\.md\b/.test(zipAscii);
      if (looksLikeShareKitZip && !/(?:^|\/)project\.qde\b/i.test(zipAscii)) {
        throw new Error(
          `"${safeName}" is a Colleague Share Kit (.zip), not a standalone REFI-QDA (.qdpx) project archive. Import Colleague Share Kit .zip bundles in Command Center → Share & Diff (Co-Author Diff) to diff and merge its bundled Qualitative_Studio_Codebook.qdc.`
        );
      }
      try {
        parsed = qdpxCore.importQdpxArchive(bytes);
      } catch (zipErr) {
        const msg = zipErr instanceof Error ? zipErr.message : String(zipErr);
        if (/project\.qde/i.test(msg)) {
          throw new Error(
            `"${safeName}" is a ZIP archive without a REFI-QDA project.qde file (it may be a Colleague Share Kit .zip or .docx). Load Share Kit .zip files in Command Center → Share & Diff.`
          );
        }
        throw new Error(`Could not read REFI-QDA archive "${safeName}": ${msg}`);
      }
    }
    const totalItems = (parsed?.codes?.length || 0) + (parsed?.sources?.length || 0) + (parsed?.memos?.length || 0);
    if (totalItems === 0) {
      throw new Error(`"${safeName}" contained 0 REFI-QDA codes, sources, or memos. Verify you chose a valid .qdpx or .qdc export.`);
    }
    const activeStudioLeaf = this.app.workspace.getLeavesOfType(VIEW_TYPE_QUALITATIVE_STUDIO)[0];
    const hostSourceEl = activeStudioLeaf && activeStudioLeaf.view ? activeStudioLeaf.view.contentEl : null;
    openModalInHostDoc(
      new QdpxImportPreviewModal(this.app, {
        parsed,
        onImport: async (data, mode) => {
          const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
          for (const c of data.codes || []) {
            if (!c || !c.path) continue;
            const key = String(c.path);
            if (FORBIDDEN_KEYS.has(key) || key.split("/").some((seg) => FORBIDDEN_KEYS.has(seg))) continue;
            this.settings.codeDefs[key] = {
              color: c.color || qdaCore.deterministicColor(key),
              description: c.description || "",
            };
          }
          await this.saveSettings();
          if (mode === "full") {
            await this.ensureFolder(this.settings.importsFolder);
            for (const src of data.sources || []) {
              const md = qdpxCore.reconstructCodedMarkdown(src);
              const p = normalizePath(`${this.settings.importsFolder}/${sanitizeSlug(src.name)}.md`);
              const ex = this.app.vault.getAbstractFileByPath(p);
              if (ex instanceof TFile) await this.app.vault.modify(ex, md);
              else await this.app.vault.create(p, md);
            }
            for (const m of data.memos || []) {
              const md = qdaCore.buildAnalyticalMemoMarkdown({ title: m.title, body: m.body });
              const p = normalizePath(`${this.settings.memosFolder}/${sanitizeSlug(m.title)}.md`);
              await this.ensureFolder(this.settings.memosFolder);
              if (!this.app.vault.getAbstractFileByPath(p)) await this.app.vault.create(p, md);
            }
          }
          await this.rebuildIndex();
          this.refreshViews();
          new Notice(
            `Qualitative Studio: Imported ${data.stats.codeCount} code(s)${mode === "full" ? ` and ${data.stats.sourceCount} source(s)` : ""}.`
          );
        },
      }),
      hostSourceEl
    );
  }
}

module.exports = QualitativeStudioPlugin;
