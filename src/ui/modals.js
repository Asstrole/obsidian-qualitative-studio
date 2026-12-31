"use strict";

const { Modal, ButtonComponent, Notice, setIcon } = require("obsidian");
const core = require("../core/qda-core.js");
const { appendAporiaAtelierMark, appendSafeSvg, renderStudioLogoBentoSVG } = require("./bento-svg.js");
const { createAvionicsSelect, createAvionicsRockerSwitch } = require("./pipeline-guide-ui.js");

function getTheme(el) {
  const doc = el && el.ownerDocument ? el.ownerDocument : document;
  return doc && doc.body && doc.body.classList.contains("theme-light") ? "light" : "dark";
}

function renderStudioModalHeader(contentEl, titleText, labelText, theme, opts = {}) {
  const modalEl = contentEl.closest(".modal");
  if (modalEl) {
    const nativeHeader = modalEl.querySelector(".modal-header");
    if (nativeHeader) nativeHeader.style.display = "none";
  }
  const pipeUi = require("./pipeline-guide-ui.js");
  const appRef = (contentEl && contentEl.ownerDocument && contentEl.ownerDocument.defaultView && contentEl.ownerDocument.defaultView.app) || (typeof window !== "undefined" && window.app) || null;
  const uhead = pipeUi.renderUnifiedHeader(contentEl, appRef, {
    variant: "modal",
    inModal: true,
    extraClass: "qs-modal-head",
    rightClass: "qs-modal-brand-cluster",
    tone: "qual",
    stageId: "l15",
    bentoSvg: renderStudioLogoBentoSVG(theme),
    title: titleText,
  });
  const cluster = uhead.rightEl;
  if (pipeUi && typeof pipeUi.appendBetaBadge === "function") {
    pipeUi.appendBetaBadge(cluster, appRef, {
      sourcePluginId: "qualitative-studio",
      sourcePluginName: labelText || titleText,
    });
  }
  if (pipeUi && typeof pipeUi.appendSuiteDoctorButton === "function") {
    pipeUi.appendSuiteDoctorButton(cluster, appRef, {
      compact: true,
      sourcePluginId: "qualitative-studio",
      sourcePluginName: labelText || titleText,
    });
  }
  if (!opts.hideHelp && pipeUi && typeof pipeUi.openStudioGuideModal === "function") {
    const helpBtn = cluster.createEl("button", {
      type: "button",
      cls: "aa-guide-icon-btn is-compact",
      attr: {
        "aria-label": `Open Qualitative Studio Guide (${labelText || titleText})`,
        "data-tooltip-position": "bottom",
      },
    });
    if (typeof pipeUi.mountGuideQuestionIcon === "function") {
      pipeUi.mountGuideQuestionIcon(helpBtn, 13);
    } else {
      helpBtn.textContent = "?";
    }
    helpBtn.addEventListener("click", () => {
      pipeUi.openStudioGuideModal(appRef, "qualitative-studio", {
        initialTab: opts.helpTab || "codebook",
        sourceEl: helpBtn,
      });
    });
  }
  appendAporiaAtelierMark(cluster, labelText || titleText, theme, { iconOnly: true, inModal: true });
  return uhead.rootEl;
}

class CodeRenameMergeModal extends Modal {
  constructor(app, opts) {
    super(app);
    this.opts = opts || {};
    this.targetCode = this.opts.initialTarget || "";
    this.cascade = true;
    this.plan = null;
    this._typingTimer = null;
    this._pulseTimer = null;
    const seedCodes = Array.isArray(this.opts.existingCodes) ? this.opts.existingCodes : null;
    this._existingCodesSet = seedCodes
      ? new Set(seedCodes.map((c) => String(c || "").toLowerCase()).filter(Boolean))
      : null;
    const srcNorm = core.normalizeCodePath(this.opts.sourceCode || "");
    const leadTok = String((srcNorm || "").split(/[\/\-_:]+/)[0] || "").toLowerCase();
    const allDocs = Array.isArray(this.opts.documents) ? this.opts.documents : [];
    this._candidateDocs = leadTok
      ? allDocs.filter((d) => d && typeof d.content === "string" && d.content.toLowerCase().indexOf(leadTok) !== -1)
      : allDocs;
    if (!this._existingCodesSet) {
      const s = new Set();
      for (const d of allDocs) {
        if (!d || typeof d.content !== "string") continue;
        const mRe = /(?:^|[\s,;(])#([\p{L}\p{N}_][\p{L}\p{N}_\-/:]*)/gu;
        let m;
        while ((m = mRe.exec(d.content)) !== null) {
          const n = core.normalizeCodePath(m[1]);
          if (n) s.add(n.toLowerCase());
        }
      }
      this._existingCodesSet = s;
    }
  }

  onOpen() {
    this._closed = false;
    this.modalEl.addClass("qs-modal");
    this.render();
  }

  onClose() {
    this._closed = true;
    const win = (this.contentEl && this.contentEl.ownerDocument && this.contentEl.ownerDocument.defaultView) || (typeof window !== "undefined" ? window : null);
    if (this._typingTimer) {
      clearTimeout(this._typingTimer);
      this._typingTimer = null;
    }
    if (this._pulseTimer) {
      clearTimeout(this._pulseTimer);
      this._pulseTimer = null;
    }
    if (this._rafId && win && typeof win.cancelAnimationFrame === "function") {
      try { win.cancelAnimationFrame(this._rafId); } catch (_) {}
      this._rafId = 0;
    }
    this.contentEl.empty();
  }

  recompute() {
    const clean = core.normalizeCodePath(this.targetCode);
    if (!clean || clean.toLowerCase() === String(this.opts.sourceCode || "").toLowerCase()) {
      this.plan = null;
      return;
    }
    try {
      this.plan = core.planCodeRenameOrMerge(
        this._candidateDocs,
        this.opts.sourceCode,
        clean,
        { cascade: this.cascade, existingCodes: this._existingCodesSet }
      );
    } catch (_err) {
      this.plan = null;
    }
  }

  render() {
    const { contentEl } = this;
    contentEl.empty();
    const theme = getTheme(contentEl);

    renderStudioModalHeader(contentEl, `Rename or merge #${this.opts.sourceCode}`, "Rename or Merge Code", theme, { helpTab: "refactor" });

    contentEl.createDiv({
      cls: "qs-muted",
      text: "Preview-first refactoring across Markdown notes and memo frontmatter. YAML outside qs_codes, fenced code blocks, and inline code remain untouched.",
    });

    const form = contentEl.createDiv({ cls: "qs-modal-form" });
    form.createEl("label", { cls: "qs-field-label", text: "Target code path (parent/child):" });
    const inputWrap = form.createDiv({ cls: "qs-input-progress-wrap" });
    const input = inputWrap.createEl("input", {
      type: "text",
      cls: "qs-input qs-input-with-progress",
      placeholder: "e.g. themes/authenticity",
    });
    input.value = this.targetCode;
    input.setAttribute("aria-label", "Target code path");
    inputWrap.createSpan({ cls: "qs-input-progress-status aa-lcd-readout", text: "Scanning…" });
    const progTrack = inputWrap.createDiv({ cls: "qs-input-progress-track", attr: { "aria-hidden": "true" } });
    progTrack.createDiv({ cls: "qs-input-progress-bar" });

    const cascadeRocker = createAvionicsRockerSwitch(form, {
      label: "Cascade rename/merge to child sub-codes",
      value: this.cascade,
      onLabel: "ON",
      offLabel: "OFF",
      onChange: (val) => {
        this.cascade = Boolean(val);
        schedulePreview();
      },
    });
    void cascadeRocker;

    const previewBox = contentEl.createDiv({ cls: "qs-preview-box" });
    const footer = contentEl.createDiv({ cls: "qs-modal-footer" });
    const cancelBtn = new ButtonComponent(footer).setButtonText("Cancel").onClick(() => this.close());
    void cancelBtn;
    const confirmBtn = new ButtonComponent(footer).setButtonText("Apply refactor").setCta();

    const updatePreview = () => {
      previewBox.empty();
      this.recompute();
      if (!this.plan) {
        confirmBtn.setDisabled(true);
        confirmBtn.setButtonText("Apply refactor");
        previewBox.createDiv({
          cls: "qs-muted",
          text: "Enter a valid target code path different from the source to inspect the dry-run diff.",
        });
        return;
      }
      if (this.plan.mode === "merge") {
        previewBox.createDiv({ cls: "qs-callout is-warn", text: this.plan.collisionWarning });
      }
      previewBox.createDiv({
        cls: "qs-preview-summary",
        text: `${this.plan.mode === "merge" ? "Merge" : "Rename"}: ${this.plan.filesAffected} file(s), ${this.plan.totalReplacements} replacement(s).`,
      });
      if (this.plan.fileDiffs.length === 0) {
        previewBox.createDiv({ cls: "qs-muted", text: "No matching occurrences found in scanned notes." });
        confirmBtn.setDisabled(true);
        confirmBtn.setButtonText("No changes");
        return;
      }
      for (const diff of this.plan.fileDiffs.slice(0, 6)) {
        const card = previewBox.createDiv({ cls: "qs-diff-card" });
        const pathHead = card.createDiv({ cls: "qs-seg-meta" });
        pathHead.createSpan({ cls: "qs-diff-path", text: `${diff.path} (${diff.count})` });
        if (typeof this.opts.onOpenNote === "function") {
          const cl = pathHead.createDiv({ cls: "qs-open-cluster is-note" });
          const openTabBtn = cl.createEl("button", {
            type: "button",
            cls: "qs-btn qs-open-main-btn is-note",
            attr: { "aria-label": `Open ${diff.path} in a new tab` },
          });
          openTabBtn.createSpan({ cls: "qs-type-pill is-note", text: "NOTE" });
          openTabBtn.createSpan({ cls: "qs-open-lbl", text: "Open" });
          openTabBtn.addEventListener("click", () => this.opts.onOpenNote(diff.path, 1, false, openTabBtn));
          const popWinBtn = cl.createEl("button", {
            type: "button",
            cls: "qs-btn qs-popout-win-btn is-note",
            attr: { "aria-label": `Open ${diff.path} in a floating pop-out window` },
          });
          if (typeof setIcon === "function") {
            setIcon(popWinBtn, "external-link");
            if (!popWinBtn.querySelector("svg")) popWinBtn.textContent = "⧉";
          } else {
            popWinBtn.textContent = "⧉";
          }
          popWinBtn.addEventListener("click", () => this.opts.onOpenNote(diff.path, 1, true, popWinBtn));
        }
        for (let i = 0; i < Math.min(2, diff.beforeSnippets.length); i++) {
          card.createDiv({ cls: "qs-diff-line is-del", text: `- ${diff.beforeSnippets[i]}` });
          card.createDiv({ cls: "qs-diff-line is-add", text: `+ ${diff.afterSnippets[i]}` });
        }
      }
      if (this.plan.fileDiffs.length > 6) {
        previewBox.createDiv({ cls: "qs-muted", text: `+ ${this.plan.fileDiffs.length - 6} more file(s)` });
      }
      confirmBtn.setDisabled(false);
      confirmBtn.setButtonText(
        this.plan.mode === "merge"
          ? `Merge into #${this.plan.targetCode}`
          : `Rename to #${this.plan.targetCode}`
      );
    };

    const schedulePreview = () => {
      if (this._typingTimer) clearTimeout(this._typingTimer);
      if (this._pulseTimer) clearTimeout(this._pulseTimer);
      inputWrap.addClass("is-searching");
      const startedAt = Date.now();
      this._typingTimer = setTimeout(() => {
        this._typingTimer = null;
        if (this._closed || !contentEl.isConnected) return;
        const finish = () => {
          this._rafId = 0;
          if (this._closed || !contentEl.isConnected) return;
          updatePreview();
          const elapsed = Date.now() - startedAt;
          const remain = Math.max(0, 180 - elapsed);
          this._pulseTimer = setTimeout(() => {
            this._pulseTimer = null;
            if (!this._closed && inputWrap.isConnected) inputWrap.removeClass("is-searching");
          }, remain);
        };
        const win = (contentEl.ownerDocument && contentEl.ownerDocument.defaultView) || (typeof window !== "undefined" ? window : null);
        if (win && typeof win.requestAnimationFrame === "function") {
          this._rafId = win.requestAnimationFrame(() => finish());
        } else {
          finish();
        }
      }, 110);
    };

    input.addEventListener("input", () => {
      this.targetCode = input.value;
      schedulePreview();
    });
    confirmBtn.onClick(async () => {
      if (this._typingTimer) {
        clearTimeout(this._typingTimer);
        this._typingTimer = null;
        updatePreview();
      }
      if (!this.plan || this.plan.fileDiffs.length === 0) return;
      confirmBtn.setDisabled(true);
      try {
        await this.opts.onApply(this.plan);
        this.close();
      } catch (err) {
        new Notice(`Qualitative Studio: ${err instanceof Error ? err.message : String(err)}`);
        confirmBtn.setDisabled(false);
      }
    });

    updatePreview();
  }
}

class CodeSplitModal extends Modal {
  constructor(app, opts) {
    super(app);
    this.opts = opts || {};
    this.directSegs = Array.isArray(this.opts.segments) ? this.opts.segments : [];
    const rawSubtree = Array.isArray(this.opts.subtreeSegments) ? this.opts.subtreeSegments : [];
    const directIds = new Set(this.directSegs.map((s) => s.id));
    this.childOnlySegs = rawSubtree.filter((s) => s && !directIds.has(s.id));
    this.subtreeSegs = rawSubtree;
    this.hasMixedParent = this.directSegs.length > 0 && this.childOnlySegs.length > 0;
    this.usingSubtreeFallback = this.directSegs.length === 0 && rawSubtree.length > 0;
    this.includeChildSegments = this.usingSubtreeFallback;
    this.activeSegments = this.usingSubtreeFallback ? rawSubtree : this.directSegs;

    const existingChildCodes = [];
    const seedPool = rawSubtree.length > 0 ? rawSubtree : this.directSegs;
    const prefix = String(this.opts.sourceCode || "").toLowerCase() + "/";
    for (const s of seedPool) {
      for (const c of s.codes || []) {
        if (String(c).toLowerCase().startsWith(prefix) && !existingChildCodes.includes(c)) {
          existingChildCodes.push(c);
        }
      }
    }
    this.buckets =
      existingChildCodes.length >= 2
        ? existingChildCodes.slice(0, 8)
        : [
            existingChildCodes[0] || `${this.opts.sourceCode}/part-a`,
            `${this.opts.sourceCode}/part-b`,
          ];
    this.rawBuckets = this.buckets.slice();
    this.assignments = {};
    this.keepParent = false;
    this._syncSegmentAssignments();
  }

  _syncSegmentAssignments() {
    this.activeSegments = this.usingSubtreeFallback
      ? this.subtreeSegs
      : this.includeChildSegments
      ? [...this.directSegs, ...this.childOnlySegs]
      : this.directSegs;
    const validBuckets = this.buckets.filter(Boolean);
    const fallbackBucket = validBuckets[0] || `${this.opts.sourceCode}/part-a`;
    const prefixLow = String(this.opts.sourceCode || "").toLowerCase() + "/";
    for (const s of this.activeSegments) {
      if (this.assignments[s.id] && validBuckets.includes(this.assignments[s.id])) continue;
      const matchChild = (this.usingSubtreeFallback || this.includeChildSegments)
        ? (s.codes || []).find((c) => String(c).toLowerCase().startsWith(prefixLow) && validBuckets.includes(c))
        : "";
      this.assignments[s.id] = matchChild || fallbackBucket;
    }
  }

  _validateBuckets() {
    const normalized = this.rawBuckets.map((r) => core.normalizeCodePath(r || ""));
    const emptyIndices = [];
    const dupIndices = new Set();
    const seen = new Map();
    const srcLow = String(core.normalizeCodePath(this.opts.sourceCode || "")).toLowerCase();
    let allSameAsSource = normalized.length > 0;
    normalized.forEach((n, i) => {
      if (!n) {
        emptyIndices.push(i);
        allSameAsSource = false;
        return;
      }
      const low = n.toLowerCase();
      if (low !== srcLow) allSameAsSource = false;
      if (seen.has(low)) {
        dupIndices.add(seen.get(low));
        dupIndices.add(i);
      } else {
        seen.set(low, i);
      }
    });
    let error = "";
    if (emptyIndices.length > 0) {
      error = "Every sub-code bucket must have a non-empty code path.";
    } else if (dupIndices.size > 0) {
      error = "Duplicate sub-code bucket paths detected — each split target must be distinct.";
    } else if (allSameAsSource) {
      error = `Enter at least one sub-code path distinct from #${this.opts.sourceCode}.`;
    }
    return {
      valid: !error,
      error,
      normalized,
      emptyIndices,
      dupIndices,
    };
  }

  onOpen() {
    this.modalEl.addClass("qs-modal");
    this.modalEl.addClass("qs-modal-wide");
    this.render();
  }

  render() {
    const { contentEl } = this;
    contentEl.empty();
    const theme = getTheme(contentEl);
    this._syncSegmentAssignments();

    renderStudioModalHeader(contentEl, `Split #${this.opts.sourceCode}`, "Split Code", theme, { helpTab: "refactor" });

    if (this.usingSubtreeFallback) {
      contentEl.createDiv({
        cls: "qs-callout is-warn",
        text: `#${this.opts.sourceCode} is an umbrella parent code (0 direct tags · ${this.activeSegments.length} child sub-code segment(s)). Reassign any segment below to re-partition child sub-codes.`,
      });
    } else {
      contentEl.createDiv({
        cls: "qs-muted",
        text: "Assign each coded segment to a child sub-code and inspect the live dry-run diff below before applying.",
      });
    }

    const checksRow = contentEl.createDiv({ cls: "qs-chip-row" });
    const keepWrap = checksRow.createEl("label", { cls: "qs-inline-check" });
    const keepCb = keepWrap.createEl("input", { type: "checkbox" });
    keepCb.checked = this.keepParent;
    keepWrap.createSpan({ text: `Keep parent tag #${this.opts.sourceCode} alongside new sub-code` });

    if (this.hasMixedParent) {
      const childWrap = checksRow.createEl("label", { cls: "qs-inline-check" });
      const childCb = childWrap.createEl("input", { type: "checkbox" });
      childCb.checked = this.includeChildSegments;
      childWrap.createSpan({ text: `Include child sub-code segments (${this.childOnlySegs.length})` });
      childCb.addEventListener("change", () => {
        this.includeChildSegments = childCb.checked;
        this._syncSegmentAssignments();
        this.render();
      });
    }

    const bucketRow = contentEl.createDiv({ cls: "qs-bucket-row" });
    const bucketInputs = [];
    const segSelects = [];
    this.rawBuckets.forEach((b, idx) => {
      const inp = bucketRow.createEl("input", { type: "text", cls: "qs-input qs-bucket-input" });
      inp.value = b;
      inp.setAttribute("aria-label", `Split target ${idx + 1}`);
      bucketInputs.push(inp);
    });
    const addBucketBtn = bucketRow.createEl("button", { type: "button", cls: "qs-btn", text: "+ Sub-code" });
    addBucketBtn.addEventListener("click", () => {
      const nextCode = `${this.opts.sourceCode}/part-${String.fromCharCode(97 + this.buckets.length)}`;
      this.buckets.push(nextCode);
      this.rawBuckets.push(nextCode);
      this.render();
    });

    const validationMsgEl = contentEl.createDiv({ cls: "qs-callout is-warn" });
    validationMsgEl.style.display = "none";

    const list = contentEl.createDiv({ cls: "qs-split-list" });
    const segs = this.activeSegments;
    if (segs.length === 0) {
      list.createDiv({ cls: "qs-muted", text: "No coded segments available under this code yet." });
    } else {
      for (const s of segs) {
        const row = list.createDiv({ cls: "qs-split-row" });
        const meta = row.createDiv({ cls: "qs-split-seg" });
        meta.createDiv({ cls: "qs-seg-text", text: s.text.slice(0, 160) });
        const subMeta = meta.createDiv({ cls: "qs-chip-row" });
        if (typeof this.opts.onOpenNote === "function") {
          const cl = subMeta.createDiv({ cls: "qs-open-cluster is-note" });
          const openTabBtn = cl.createEl("button", {
            type: "button",
            cls: "qs-btn qs-open-main-btn is-note",
            attr: { "aria-label": `Open ${s.docPath} at line ${s.lineNumber} in a new tab` },
          });
          openTabBtn.createSpan({ cls: "qs-type-pill is-note", text: "NOTE" });
          openTabBtn.createSpan({ cls: "qs-open-lbl", text: `${s.docTitle}:${s.lineNumber}` });
          openTabBtn.addEventListener("click", () => this.opts.onOpenNote(s.docPath, s.lineNumber, false, openTabBtn));
          const popWinBtn = cl.createEl("button", {
            type: "button",
            cls: "qs-btn qs-popout-win-btn is-note",
            attr: { "aria-label": `Open ${s.docPath} at line ${s.lineNumber} in a floating pop-out window` },
          });
          if (typeof setIcon === "function") {
            setIcon(popWinBtn, "external-link");
            if (!popWinBtn.querySelector("svg")) popWinBtn.textContent = "⧉";
          } else {
            popWinBtn.textContent = "⧉";
          }
          popWinBtn.addEventListener("click", () => this.opts.onOpenNote(s.docPath, s.lineNumber, true, popWinBtn));
        } else {
          subMeta.createSpan({ cls: "qs-muted", text: `${s.docTitle} · line ${s.lineNumber}` });
        }
        const sel = createAvionicsSelect(row, {
          app: this.app,
          cls: "qs-split-avio-sel",
          kicker: "TARGET",
          heading: `Target Sub-Code (Line ${s.lineNumber})`,
          ariaLabel: `Target code for line ${s.lineNumber}`,
          value: this.assignments[s.id] || this.buckets[0] || "",
          options: this.buckets.filter(Boolean).map((b) => ({
            value: b,
            label: `#${b}`,
            swatchHex: core.deterministicColor(b),
          })),
        });
        segSelects.push({ segId: s.id, sel });
      }
    }

    const previewBox = contentEl.createDiv({ cls: "qs-preview-box qs-diff-preview" });
    const footer = contentEl.createDiv({ cls: "qs-modal-footer" });
    new ButtonComponent(footer).setButtonText("Cancel").onClick(() => this.close());
    const applyBtn = new ButtonComponent(footer).setButtonText("Apply split").setCta();

    const syncSelectOptions = () => {
      const nextOpts = this.buckets.filter(Boolean).map((b) => ({
        value: b,
        label: `#${b}`,
        swatchHex: core.deterministicColor(b),
      }));
      for (const item of segSelects) {
        const curVal = this.assignments[item.segId];
        item.sel.setAvionicsOptions(nextOpts, curVal);
      }
    };

    const updateSplitPreview = () => {
      previewBox.empty();
      const val = this._validateBuckets();
      bucketInputs.forEach((inp, idx) => {
        const hasErr = val.emptyIndices.includes(idx) || val.dupIndices.has(idx);
        inp.toggleClass("is-invalid", hasErr);
      });
      if (!val.valid) {
        validationMsgEl.textContent = val.error;
        validationMsgEl.style.display = "";
        previewBox.createDiv({ cls: "qs-muted", text: val.error });
        applyBtn.setDisabled(true);
        applyBtn.setButtonText("Apply split");
        this.currentPlan = null;
        return;
      }
      validationMsgEl.style.display = "none";
      if (segs.length === 0) {
        previewBox.createDiv({ cls: "qs-muted", text: "No coded segments available to split." });
        applyBtn.setDisabled(true);
        this.currentPlan = null;
        return;
      }
      const activeAssignMap = {};
      for (const s of segs) {
        activeAssignMap[s.id] = this.assignments[s.id] || this.buckets[0];
      }
      const plan = core.planCodeSplit(this.opts.documents || [], this.opts.sourceCode, activeAssignMap, {
        keepParent: this.keepParent,
        includeSubcodes: this.usingSubtreeFallback || this.includeChildSegments,
      });
      this.currentPlan = plan;
      const changedFiles = Array.isArray(plan.fileDiffs) ? plan.fileDiffs.length : 0;
      const totalReps = Number(plan.totalReplacements || changedFiles);
      previewBox.createDiv({
        cls: "qs-preview-summary",
        text: `Dry-run split preview: ${changedFiles} file(s), ${totalReps} segment update(s).`,
      });
      if (changedFiles === 0) {
        previewBox.createDiv({
          cls: "qs-muted",
          text: "No lines differ from current note tags yet — reassign at least one segment or edit a target sub-code path.",
        });
        applyBtn.setDisabled(true);
        applyBtn.setButtonText("No changes");
        return;
      }
      for (const diff of plan.fileDiffs.slice(0, 6)) {
        const card = previewBox.createDiv({ cls: "qs-diff-card" });
        const pathHead = card.createDiv({ cls: "qs-seg-meta" });
        pathHead.createSpan({ cls: "qs-diff-path", text: `${diff.path} (${diff.count || diff.afterSnippets.length})` });
        for (let i = 0; i < Math.min(2, (diff.beforeSnippets || []).length); i++) {
          card.createDiv({ cls: "qs-diff-line is-del", text: `- ${diff.beforeSnippets[i]}` });
          card.createDiv({ cls: "qs-diff-line is-add", text: `+ ${diff.afterSnippets[i]}` });
        }
      }
      if (plan.fileDiffs.length > 6) {
        previewBox.createDiv({ cls: "qs-muted", text: `+ ${plan.fileDiffs.length - 6} more file(s)` });
      }
      applyBtn.setDisabled(false);
      applyBtn.setButtonText(`Apply split (${changedFiles} file${changedFiles === 1 ? "" : "s"})`);
    };

    const scheduleSplitPreview = () => {
      if (this._splitDebounceTimer) clearTimeout(this._splitDebounceTimer);
      this._splitDebounceTimer = setTimeout(() => {
        this._splitDebounceTimer = null;
        if (!contentEl.isConnected) return;
        updateSplitPreview();
      }, 110);
    };

    bucketInputs.forEach((inp, idx) => {
      inp.addEventListener("input", () => {
        const prevNorm = this.buckets[idx];
        this.rawBuckets[idx] = inp.value;
        const nextNorm = core.normalizeCodePath(inp.value);
        this.buckets[idx] = nextNorm;
        if (nextNorm && prevNorm && prevNorm !== nextNorm) {
          for (const k of Object.keys(this.assignments)) {
            if (this.assignments[k] === prevNorm) this.assignments[k] = nextNorm;
          }
        }
        syncSelectOptions();
        scheduleSplitPreview();
      });
      inp.addEventListener("blur", () => {
        const clean = core.normalizeCodePath(inp.value);
        if (clean) inp.value = clean;
      });
    });

    for (const item of segSelects) {
      item.sel.addEventListener("change", () => {
        this.assignments[item.segId] = item.sel.value;
        updateSplitPreview();
      });
    }

    keepCb.addEventListener("change", () => {
      this.keepParent = keepCb.checked;
      updateSplitPreview();
    });

    applyBtn.onClick(async () => {
      if (this._splitDebounceTimer) {
        clearTimeout(this._splitDebounceTimer);
        this._splitDebounceTimer = null;
      }
      updateSplitPreview();
      if (!this.currentPlan || !Array.isArray(this.currentPlan.fileDiffs) || this.currentPlan.fileDiffs.length === 0) {
        return;
      }
      applyBtn.setDisabled(true);
      try {
        await this.opts.onApply(this.currentPlan);
        this.close();
      } catch (err) {
        new Notice(`Qualitative Studio: ${err instanceof Error ? err.message : String(err)}`);
        applyBtn.setDisabled(false);
      }
    });

    updateSplitPreview();
  }

  onClose() {
    if (this._splitDebounceTimer) {
      clearTimeout(this._splitDebounceTimer);
      this._splitDebounceTimer = null;
    }
    this.contentEl.empty();
  }
}

class NewMemoModal extends Modal {
  constructor(app, opts) {
    super(app);
    this.opts = opts || {};
    this.title = "";
    this.codesRaw = (this.opts.initialCodes || []).join(", ");
    this.sourcePath = this.opts.initialSource || "";
    this.body = "";
  }

  onOpen() {
    this.modalEl.addClass("qs-modal");
    const { contentEl } = this;
    contentEl.empty();
    const theme = getTheme(contentEl);

    renderStudioModalHeader(contentEl, "New analytical memo", "New Analytical Memo", theme, { helpTab: "memos" });

    const form = contentEl.createDiv({ cls: "qs-modal-form" });
    form.createEl("label", { cls: "qs-field-label", text: "Memo title" });
    const titleInp = form.createEl("input", { type: "text", cls: "qs-input", placeholder: "e.g. Negative case tension around authenticity" });
    titleInp.addEventListener("input", () => { this.title = titleInp.value; });

    form.createEl("label", { cls: "qs-field-label", text: "Linked codes (comma-separated)" });
    const codesInp = form.createEl("input", { type: "text", cls: "qs-input", placeholder: "e.g. themes/authenticity, methods/triangulation" });
    codesInp.value = this.codesRaw;
    codesInp.addEventListener("input", () => { this.codesRaw = codesInp.value; });

    form.createEl("label", { cls: "qs-field-label", text: "Linked source note (optional)" });
    const srcInp = form.createEl("input", { type: "text", cls: "qs-input", placeholder: "e.g. Interviews/Participant-01.md" });
    srcInp.value = this.sourcePath;
    srcInp.addEventListener("input", () => { this.sourcePath = srcInp.value; });

    form.createEl("label", { cls: "qs-field-label", text: "Analytical reflection" });
    const bodyTa = form.createEl("textarea", { cls: "qs-textarea", placeholder: "Capture theoretical links, surprises, disconfirming evidence..." });
    bodyTa.addEventListener("input", () => { this.body = bodyTa.value; });

    const footer = contentEl.createDiv({ cls: "qs-modal-footer" });
    new ButtonComponent(footer).setButtonText("Cancel").onClick(() => this.close());
    new ButtonComponent(footer)
      .setButtonText("Create memo note")
      .setCta()
      .onClick(async () => {
        const cleanTitle = this.title.trim();
        if (!cleanTitle) {
          new Notice("Please enter a memo title.");
          return;
        }
        const codes = this.codesRaw.split(",").map((c) => core.normalizeCodePath(c)).filter(Boolean);
        const sources = this.sourcePath.trim() ? [this.sourcePath.trim()] : [];
        await this.opts.onCreate({ title: cleanTitle, codes, sources, body: this.body.trim() });
        this.close();
      });
  }

  onClose() {
    this.contentEl.empty();
  }
}

class QuickCodeSelectionModal extends Modal {
  constructor(app, opts) {
    super(app);
    this.opts = opts || {};
    this.value = "";
  }

  onOpen() {
    this.modalEl.addClass("qs-modal");
    const { contentEl } = this;
    contentEl.empty();
    const theme = getTheme(contentEl);

    renderStudioModalHeader(contentEl, this.opts.title || "Apply qualitative code", "Apply Code", theme, { helpTab: "register-code" });

    const form = contentEl.createDiv({ cls: "qs-modal-form" });
    form.createEl("label", { cls: "qs-field-label", text: "Code path (#parent/child)" });
    const inp = form.createEl("input", { type: "text", cls: "qs-input", placeholder: "e.g. themes/trust" });
    inp.addEventListener("input", () => { this.value = inp.value; });

    const existing = this.opts.existingCodes || [];
    if (existing.length > 0) {
      const chips = contentEl.createDiv({ cls: "qs-chip-row" });
      for (const c of existing.slice(0, 18)) {
        const btn = chips.createEl("button", { type: "button", cls: "qs-code-chip", text: `#${c}` });
        btn.addEventListener("click", () => {
          this.value = c;
          inp.value = c;
        });
      }
    }

    const footer = contentEl.createDiv({ cls: "qs-modal-footer" });
    new ButtonComponent(footer).setButtonText("Cancel").onClick(() => this.close());
    new ButtonComponent(footer)
      .setButtonText("Apply code")
      .setCta()
      .onClick(async () => {
        const clean = core.normalizeCodePath(this.value);
        if (!clean) {
          new Notice("Please enter a valid code path.");
          return;
        }
        await this.opts.onPick(clean);
        this.close();
      });
    const hostWin = (contentEl.ownerDocument && contentEl.ownerDocument.defaultView) || (typeof window !== "undefined" ? window : null);
    const sched = hostWin && typeof hostWin.setTimeout === "function" ? hostWin.setTimeout.bind(hostWin) : setTimeout;
    sched(() => {
      try { inp.focus(); } catch (_) {}
    }, 0);
  }

  onClose() {
    this.contentEl.empty();
  }
}

class QdpxImportPreviewModal extends Modal {
  constructor(app, opts) {
    super(app);
    this.opts = opts || {};
  }

  onOpen() {
    this.modalEl.addClass("qs-modal");
    const { contentEl } = this;
    contentEl.empty();
    const theme = getTheme(contentEl);
    const parsed = this.opts.parsed;

    renderStudioModalHeader(contentEl, `Import REFI-QDA: ${parsed.projectName}`, "REFI-QDA Import Preview", theme, { helpTab: "refiqda" });

    const stats = parsed.stats || {};
    const list = contentEl.createDiv({ cls: "qs-preview-box" });
    list.createDiv({ cls: "qs-preview-summary", text: `Format: ${parsed.format === "project" ? "REFI-QDA Project (.qdpx)" : "Codebook (.qdc)"}` });
    list.createDiv({ cls: "qs-muted", text: `Codes: ${stats.codeCount || 0} · Sources: ${stats.sourceCount || 0} · Coded selections: ${stats.selectionCount || 0} · Memos: ${stats.memoCount || 0}` });

    if (parsed.codes && parsed.codes.length > 0) {
      const chipWrap = list.createDiv({ cls: "qs-chip-row" });
      for (const c of parsed.codes.slice(0, 14)) {
        chipWrap.createSpan({ cls: "qs-code-chip", text: `#${c.path}` });
      }
      if (parsed.codes.length > 14) {
        chipWrap.createSpan({ cls: "qs-muted", text: `+${parsed.codes.length - 14} more` });
      }
    }

    const footer = contentEl.createDiv({ cls: "qs-modal-footer" });
    new ButtonComponent(footer).setButtonText("Cancel").onClick(() => this.close());
    new ButtonComponent(footer)
      .setButtonText("Import codebook only")
      .onClick(async () => {
        await this.opts.onImport(parsed, "codebook");
        this.close();
      });
    if (parsed.format === "project" && (stats.sourceCount > 0 || stats.memoCount > 0)) {
      new ButtonComponent(footer)
        .setButtonText("Import full project")
        .setCta()
        .onClick(async () => {
          await this.opts.onImport(parsed, "full");
          this.close();
        });
    }
  }

  onClose() {
    this.contentEl.empty();
  }
}

class QualitativeStudioQuickGuideModal extends Modal {
  constructor(app, plugin, initialTab = "codebook") {
    super(app);
    this.plugin = plugin;
    this.activeTab = initialTab || "codebook";
  }

  open() {
    const pipeUi = require("./pipeline-guide-ui.js");
    if (pipeUi && typeof pipeUi.openStudioGuideModal === "function") {
      const actions = [];
      if (this.plugin && typeof this.plugin.loadDemoInterview === "function") {
        actions.push({
          label: "🎙️ Try Media & Transcript Demo",
          accent: true,
          closeOnClick: true,
          onClick: () => { void this.plugin.loadDemoInterview(); },
        });
      }
      const reg = typeof window !== "undefined" ? window.__researcherSuiteRegistry : null;
      if (reg && typeof reg.createLivingMicroStudy === "function") {
        actions.push({
          label: "Create Living Micro-Study",
          closeOnClick: true,
          onClick: () => { void reg.createLivingMicroStudy(); },
        });
      }
      actions.push({
        label: "↻ Rescan Vault",
        closeOnClick: true,
        onClick: () => {
          if (this.plugin && typeof this.plugin.rebuildIndex === "function") {
            void this.plugin.rebuildIndex();
          }
        },
      });
      return pipeUi.openStudioGuideModal(this.app, "qualitative-studio", {
        initialTab: this.activeTab,
        actions,
        targetDoc: this.hostDoc,
        sourceEl: this.sourceEl,
      });
    }
    return super.open();
  }

  onOpen() {
    this.modalEl.addClass("qs-modal");
    const { contentEl } = this;
    contentEl.empty();
    const theme = getTheme(contentEl);
    renderStudioModalHeader(contentEl, "Qualitative Studio — Plain-Markdown CAQDAS Guide", "Qualitative Studio Guide", theme, { hideHelp: true });

    const tabs = [
      { id: "anatomy", label: "Visual Anatomy" },
      { id: "recipes", label: "Run-Now Recipes" },
      { id: "syntax", label: "Shortcuts & Syntax" },
    ];
    const tabBar = contentEl.createDiv({ cls: "qs-modal-tabs" });
    const stage = contentEl.createDiv({ cls: "qs-guide-stage" });

    const drawDiagram = (host) => {
      const isLight = theme === "light";
      const svg = host.createSvg("svg", { attr: { viewBox: "0 0 640 130", width: "100%", height: "130", role: "img", "aria-label": "Qualitative Studio Workflow Diagram" } });
      svg.createSvg("rect", { attr: { x: "2", y: "2", width: "636", height: "126", rx: "10", fill: isLight ? "#f8fafc" : "#0b101b", stroke: isLight ? "#cbd5e1" : "#24324a" } });
      const steps = [
        { x: 16, c: "#10b981", k: "1 · CODE & MEMO", t: "==quote== #code/sub", s: "Markdown + Note-Taker + Whisper" },
        { x: 224, c: "#38bdf8", k: "2 · AUDIT & TRIANGULATE", t: "Audit Trail + Sankey", s: "IRB Shield + Zotero Triangulation" },
        { x: 432, c: "#a78bfa", k: "3 · EXCHANGE .QDPX", t: "REFI-QDA 1.0 Archive", s: "NVivo · ATLAS.ti · MAXQDA" },
      ];
      for (let i = 0; i < steps.length; i++) {
        const st = steps[i];
        svg.createSvg("rect", { attr: { x: String(st.x), y: "18", width: "192", height: "94", rx: "8", fill: isLight ? "#ffffff" : "#111827", stroke: st.c } });
        const kEl = svg.createSvg("text", { attr: { x: String(st.x + 12), y: "42", fill: st.c, "font-size": "10", "font-weight": "700", "font-family": "ui-monospace, monospace" } });
        kEl.textContent = st.k;
        const tEl = svg.createSvg("text", { attr: { x: String(st.x + 12), y: "68", fill: isLight ? "#0f172a" : "#f8fafc", "font-size": "13", "font-weight": "700", "font-family": "Inter, system-ui, sans-serif" } });
        tEl.textContent = st.t;
        const sEl = svg.createSvg("text", { attr: { x: String(st.x + 12), y: "92", fill: isLight ? "#475569" : "#94a3b8", "font-size": "10.5", "font-family": "Inter, system-ui, sans-serif" } });
        sEl.textContent = st.s;
        if (i < steps.length - 1) {
          const ax = st.x + 196;
          svg.createSvg("line", { attr: { x1: String(ax), y1: "65", x2: String(ax + 10), y2: "65", stroke: st.c, "stroke-width": "2" } });
        }
      }
    };

    const renderBody = () => {
      stage.empty();
      if (this.activeTab === "anatomy") {
        drawDiagram(stage);
        stage.createDiv({
          cls: "qs-muted",
          text: "Layer 1.5 indexes plain-text Markdown, Note-Taker 9-slot <mark> highlights, hierarchical #subcode chips, diarized transcripts (.vtt/.srt/Whisper .json), reflexive memos, IRB Pseudonym Shield, and Zotero Triangulation — 100% offline.",
        });
      } else if (this.activeTab === "recipes") {
        const recipes = [
          ["Recipe 1 · Inductive Codebook, Dry-Run Refactor & 📜 Study Chronicle (L1.5)", "Drag or click Rename/Merge/Split to preview line-by-line diffs and log a Lincoln & Guba rationale into Qualitative_Audit_Trail.md. Live codebook, segment, memo, and IRB Shield counts sync into 📜 Study Chronicle (L1.5)."],
          ["Recipe 2 · IRB Pseudonym Shield & Codebook Evolution Sankey", "Mask participant names locally via _IRB_Key_Local_Only/ while peeking locally in Reading View, and export Cycle 1 -> 2 -> 3 Sankey diagrams (.svg) into _QDA_Exports/."],
          ["Recipe 3 · Playable 24s Waveform Demo & Triangulation → 🎁 + Share Kit", "Click Try Media & Transcript Demo below (or import .vtt/.srt/Whisper .json) to scrub a 24-second audio waveform, code cues in 1 click, pair empirical quotes with Zotero literature, and click Triangulation → 🎁 + Share Kit to stage IRB-scrubbed synthesis directly into the Share Kit Cart."],
          ["Recipe 4 · Heatmap Scopes, REFI-QDA Share Kit & Import Guards", "Inspect segment/line or document-level Jaccard co-occurrences, click 🎁 Export .qdpx + Share Kit, 🎁 Export .qdc + Share Kit, or 🎁 Stage N Exports to Cart to bundle deliverables, and rely on friendly .qdpx/.qdc wrong-file import guards (detecting .docx, .pdf, Study Chronicles, Methodology Packs, and Share Kit .zip files)."],
        ];
        const grid = stage.createDiv({ cls: "qs-guide-grid" });
        for (const [heading, desc] of recipes) {
          const card = grid.createDiv({ cls: "qs-guide-card" });
          card.createDiv({ cls: "qs-guide-card-title", text: heading });
          card.createDiv({ cls: "qs-guide-card-body", text: desc });
        }
      } else {
        const rows = [
          ["Inline Coding", "==verbatim excerpt== #theme/axial/subcode"],
          ["Note-Taker Mark", "<mark class=\"hl-slot-4\" data-tnt-subcode=\"provenance/custody\">...</mark>"],
          ["Analytical Memo", "Frontmatter qs_type: analytical-memo + qs_codes: [...] OR > [!memo] Title"],
          ["Timestamped Cue", "[00:04:12] Speaker_A: ... (or heading ## [00:04:12] inheritance)"],
          ["REFI-QDA & Share Kit", "🎁 Export .qdpx + Share Kit · 🎁 Export .qdc + Share Kit · 🎁 Stage N Exports to Cart · 📜 Study Chronicle (L1.5)"],
        ];
        const list = stage.createDiv({ cls: "qs-guide-syntax-list" });
        for (const [k, v] of rows) {
          const card = list.createDiv({ cls: "qs-guide-card" });
          card.createDiv({ cls: "qs-guide-card-title", text: k });
          card.createEl("code", { cls: "qs-guide-code", text: v });
        }
      }
    };

    const drawTabs = () => {
      tabBar.empty();
      for (const t of tabs) {
        const b = tabBar.createEl("button", { type: "button", cls: "qs-modal-tab-btn" + (this.activeTab === t.id ? " is-active" : ""), text: t.label });
        b.addEventListener("click", () => {
          this.activeTab = t.id;
          drawTabs();
          renderBody();
        });
      }
    };
    drawTabs();
    renderBody();

    const footer = contentEl.createDiv({ cls: "qs-modal-footer" });
    if (this.plugin && typeof this.plugin.loadDemoInterview === "function") {
      new ButtonComponent(footer)
        .setButtonText("Try Media & Transcript Demo")
        .onClick(async () => {
          this.close();
          await this.plugin.loadDemoInterview();
        });
    }
    const reg = typeof window !== "undefined" ? window.__researcherSuiteRegistry : null;
    if (reg && typeof reg.createLivingMicroStudy === "function") {
      new ButtonComponent(footer)
        .setButtonText("Create Living Micro-Study")
        .onClick(async () => {
          this.close();
          await reg.createLivingMicroStudy();
        });
    }
    new ButtonComponent(footer)
      .setButtonText("Rescan Vault")
      .onClick(async () => {
        this.close();
        if (this.plugin && typeof this.plugin.rebuildIndex === "function") {
          await this.plugin.rebuildIndex();
        }
      });
    new ButtonComponent(footer)
      .setButtonText("Got it")
      .setCta()
      .onClick(() => this.close());
  }

  onClose() {
    this.contentEl.empty();
  }
}

class IrbShieldModal extends Modal {
  constructor(app, plugin, irbCore) {
    super(app);
    this.plugin = plugin;
    this.irbCore = irbCore;
    this.candidates = [];
    this.showHelp = false;
  }

  async onOpen() {
    this.modalEl.addClass("qs-modal");
    const { contentEl } = this;
    contentEl.empty();
    const theme = getTheme(contentEl);
    renderStudioModalHeader(contentEl, "IRB Pseudonymization & Redaction Shield", "IRB Shield", theme, { helpTab: "refiqda" });
    const store = await this.plugin.loadIrbStore();
    const renderBody = () => {
      bodyEl.empty();
      if (this.showHelp) {
        const hGrid = bodyEl.createDiv({ cls: "qs-irb-help-grid" });
        for (const [k, t, b] of [
          ["1 · LOCAL KEY", "Never Leaves Your Machine", "Real-name → pseudonym mappings stay strictly inside _IRB_Key_Local_Only/pseudonyms.json and are auto-blocked by MCP, Share Kits, and Vault Fleet Sync."],
          ["2 · AUTO-SCRUB", "Hard-Scrubbed Outbound Exports", "When armed, AI prompts, NotebookLM packets, REFI-QDA .qdpx archives, and Evidence Loom .docx drafts automatically replace real names with pseudonyms."],
          ["3 · LOCAL PEEK", "Optional Reading-View Overlay", "Toggle Local Reading-View Peek to preview real participant names visually in Obsidian while the underlying Markdown stays anonymized on disk."],
        ]) {
          const card = hGrid.createDiv({ cls: "qs-irb-help-card" });
          card.createDiv({ cls: "qs-irb-help-kicker", text: k });
          card.createEl("strong", { text: t });
          card.createDiv({ cls: "qs-muted", text: b });
        }
      }
      bodyEl.createDiv({
        cls: "qs-muted",
        text: "Local-only mappings live in _IRB_Key_Local_Only/pseudonyms.json (auto-blocked by MCP, Share Kits, and Vault Fleet Sync). When armed, cloud LLMs, NotebookLM packets, REFI-QDA .qdpx, and Evidence Loom .docx exports are automatically hard-scrubbed.",
      });

      const toggles = bodyEl.createDiv({ cls: "qs-row qs-irb-toggles-row" });
      createAvionicsRockerSwitch(toggles, {
        label: "Shield Auto-Scrub Egress",
        value: Boolean(store.enabled),
        onLabel: "ARMED",
        offLabel: "PAUSED",
        tip: "When armed, cloud LLMs, NotebookLM packets, REFI-QDA .qdpx, and Evidence Loom .docx exports automatically scrub real names",
        onChange: async (val) => {
          store.enabled = Boolean(val);
          await this.plugin.saveIrbStore(store);
          renderBody();
        },
      });

      createAvionicsRockerSwitch(toggles, {
        label: "Peek Real Names (Local Reading View)",
        value: Boolean(store.peekRealNamesLocally),
        onLabel: "ON",
        offLabel: "OFF",
        tip: "Preview real participant names visually in local Reading View while Markdown stays anonymized on disk",
        onChange: async (val) => {
          store.peekRealNamesLocally = Boolean(val);
          await this.plugin.saveIrbStore(store);
          renderBody();
        },
      });

      const scanBtn = toggles.createEl("button", { type: "button", cls: "qs-btn", text: "Scan Vault for PII Candidates" });
      scanBtn.addEventListener("click", async () => {
        this.candidates = await this.plugin.scanVaultForIrbCandidates(store);
        renderBody();
      });

      // Manual entry row
      const addRow = bodyEl.createDiv({ cls: "qs-row qs-irb-add-row" });
      const realIn = addRow.createEl("input", {
        type: "text",
        cls: "qs-input",
        attr: { placeholder: "Real name / site (e.g. Jordan Rivera, Metro Art Archive)" },
      });
      const pseudoIn = addRow.createEl("input", {
        type: "text",
        cls: "qs-input",
        attr: { placeholder: "Pseudonym (auto e.g. [P01])" },
      });
      const catSel = createAvionicsSelect(addRow, {
        app: this.app,
        cls: "qs-irb-cat-sel",
        kicker: "TYPE",
        heading: "PII Entity Category",
        ariaLabel: "PII Entity Category",
        value: "person",
        options: [
          { value: "person", label: "person" },
          { value: "site", label: "site" },
          { value: "email", label: "email" },
          { value: "phone", label: "phone" },
        ],
      });
      const addBtn = addRow.createEl("button", { type: "button", cls: "qs-btn mod-cta", text: "+ Add Mapping" });
      addBtn.addEventListener("click", async () => {
        if (!realIn.value.trim()) return;
        const next = this.irbCore.upsertMapping(store, realIn.value.trim(), pseudoIn.value.trim(), catSel.value);
        Object.assign(store, next);
        await this.plugin.saveIrbStore(store);
        realIn.value = "";
        pseudoIn.value = "";
        renderBody();
      });

      if (this.candidates.length > 0) {
        bodyEl.createDiv({
          cls: "aa-engraved-section-head qs-irb-sec-head",
          text: `DETECTED PII CANDIDATES (${this.candidates.length})`,
        });
        for (const cand of this.candidates.slice(0, 20)) {
          const card = bodyEl.createDiv({ cls: "qs-diff-card qs-irb-diff-row" });
          card.createDiv({ cls: "qs-diff-path", text: `${cand.real}  ->  ${cand.suggestedPseudonym} (${cand.reason})` });
          const appBtn = card.createEl("button", { type: "button", cls: "qs-btn", text: "Approve" });
          appBtn.addEventListener("click", async () => {
            const next = this.irbCore.upsertMapping(store, cand.real, cand.suggestedPseudonym, cand.category);
            Object.assign(store, next);
            await this.plugin.saveIrbStore(store);
            this.candidates = this.candidates.filter((x) => x.real !== cand.real);
            renderBody();
          });
        }
      }

      bodyEl.createDiv({
        cls: "aa-engraved-section-head qs-irb-sec-head",
        text: `ACTIVE LOCAL PSEUDONYMS (${store.entries.length})`,
      });
      if (!store.entries.length) {
        bodyEl.createDiv({ cls: "qs-muted", text: "No pseudonym mappings stored yet. Scan your vault or add entries above." });
      } else {
        for (const ent of store.entries) {
          const row = bodyEl.createDiv({ cls: "qs-diff-card qs-irb-diff-row" });
          row.createDiv({ cls: "qs-diff-path", text: `${ent.real}  <->  ${ent.pseudonym} [${ent.category}]` });
          const rmBtn = row.createEl("button", { type: "button", cls: "qs-btn", text: "Remove" });
          rmBtn.addEventListener("click", async () => {
            const next = this.irbCore.removeMapping(store, ent.real);
            Object.assign(store, next);
            await this.plugin.saveIrbStore(store);
            renderBody();
          });
        }
      }
    };

    const bodyEl = contentEl.createDiv();
    renderBody();

    const footer = contentEl.createDiv({ cls: "qs-modal-footer" });
    new ButtonComponent(footer).setButtonText("Close").onClick(() => this.close());
  }

  onClose() {
    this.contentEl.empty();
  }
}

module.exports = {
  CodeRenameMergeModal,
  CodeSplitModal,
  NewMemoModal,
  QuickCodeSelectionModal,
  QdpxImportPreviewModal,
  QualitativeStudioQuickGuideModal,
  IrbShieldModal,
};
