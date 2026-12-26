"use strict";

const STUDIO_TAB_BANNERS = {
  codebook: {
    id: "codebook",
    label: "🌳 Codebook & segments",
    kicker: "LAYER 1.5 · HIERARCHICAL CODING",
    title: "Codebook tree and coded segments",
    description:
      "Inspect nested #parent/child codes and Note-Taker marks, then rename, merge, or split codes with a full dry-run diff preview.",
    accent: "#e879f9",
  },
  memos: {
    id: "memos",
    label: "📝 Analytical memos",
    kicker: "REFLEXIVE INTERPRETATION",
    title: "Analytical memos and callouts",
    description:
      "Browse standalone YAML analytical memos and inline > [!memo] callouts linked directly to codes and source notes.",
    accent: "#c084fc",
  },
  media: {
    id: "media",
    label: "🎙️ Media & transcript",
    kicker: "TIME-ALIGNED AUDIO & VIDEO",
    title: "Waveform and transcript coding",
    description:
      "Convert .vtt/.srt transcripts to plain Markdown, sync playback with HTML5 audio/video, scrub the waveform, and code cues in one click.",
    accent: "#38bdf8",
  },
  analytics: {
    id: "analytics",
    label: "📊 Matrix & saturation",
    kicker: "STRUCTURE & NOVELTY TRACKING",
    title: "Co-occurrence matrix and saturation",
    description:
      "Explore segment- or document-level co-occurrence heatmaps, track theoretical saturation plateaus, and export RFC-4180 coded excerpts.",
    accent: "#34d399",
  },
  triangulation: {
    id: "triangulation",
    label: "⚖️ Triangulation",
    kicker: "EMPIRICAL × LITERATURE SYNTHESIS",
    title: "Empirical × Literature Triangulation Split Matrix",
    description:
      "Place participant quotes and [HH:MM:SS] cues directly beside Confirming, Extending, and Discrepant vault literature, then send triangulated blocks to Evidence Loom.",
    accent: "#38bdf8",
  },
  qdpx: {
    id: "qdpx",
    label: "📦 REFI-QDA (.qdpx)",
    kicker: "INSTITUTIONAL INTEROPERABILITY",
    title: "REFI-QDA project and codebook exchange",
    description:
      "Export and import .qdpx projects or .qdc codebooks compatible with NVivo, ATLAS.ti, MAXQDA, and Taguette — 100% pure JS offline.",
    accent: "#f472b6",
  },
};

function esc(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function getDoc(el) {
  if (el && el.ownerDocument) return el.ownerDocument;
  if (typeof activeDocument !== "undefined" && activeDocument) return activeDocument;
  return typeof document !== "undefined" ? document : null;
}

function appendSafeSvg(host, svgMarkup) {
  if (!host || !svgMarkup || typeof DOMParser !== "function") return;
  try {
    const parser = new DOMParser();
    const parsed = parser.parseFromString(svgMarkup, "image/svg+xml");
    const svgRoot = parsed && parsed.documentElement;
    if (svgRoot && svgRoot.nodeName && svgRoot.nodeName.toLowerCase() === "svg") {
      const doc = getDoc(host);
      if (doc && typeof doc.importNode === "function") {
        host.appendChild(doc.importNode(svgRoot, true));
      }
    }
  } catch (_err) {
    // Graceful skip if SVG parsing fails.
  }
}

function renderStudioLogoBentoSVG(theme) {
  const isLight = theme === "light";
  const bg = isLight ? "#f8fafc" : "#0b101b";
  const border = isLight ? "#cbd5e1" : "#24324a";
  const card = isLight ? "#ffffff" : "#111827";
  const bar = isLight ? "#64748b" : "#94a3b8";
  const gid = `qs-logo-hub-${isLight ? "light" : "dark"}`;
  const stopA = isLight ? "#d946ef" : "#e879f9";
  const stopB = isLight ? "#86198f" : "#a21caf";
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 76 46" width="76" height="46" role="img" aria-label="Qualitative Studio logo">`,
    `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${stopA}"/><stop offset="100%" stop-color="${stopB}"/></linearGradient></defs>`,
    `<rect x="0.5" y="0.5" width="75" height="45" rx="10" fill="${bg}" stroke="${border}" stroke-width="1"/>`,
    `<rect x="5" y="5" width="28" height="36" rx="7" fill="url(#${gid})"/>`,
    `<circle cx="19" cy="16" r="3.4" fill="#ffffff" opacity="0.96"/>`,
    `<circle cx="13" cy="28" r="2.7" fill="#ffffff" opacity="0.9"/>`,
    `<circle cx="25" cy="28" r="2.7" fill="#ffffff" opacity="0.9"/>`,
    `<line x1="19" y1="19.4" x2="13" y2="25.3" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round"/>`,
    `<line x1="19" y1="19.4" x2="25" y2="25.3" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round"/>`,
    `<path d="M 33 14 C 36.5 14, 36.5 10.2, 40 10.2" fill="none" stroke="${stopA}" stroke-opacity="0.7" stroke-width="1.1"/>`,
    `<path d="M 33 23 L 40 23" fill="none" stroke="#38bdf8" stroke-opacity="0.7" stroke-width="1.1"/>`,
    `<path d="M 33 32 C 36.5 32, 36.5 35.8, 40 35.8" fill="none" stroke="#34d399" stroke-opacity="0.7" stroke-width="1.1"/>`,
    `<rect x="40" y="5" width="31" height="10.5" rx="3.5" fill="${card}" stroke="${stopA}" stroke-opacity="0.55" stroke-width="0.9"/>`,
    `<circle cx="45.5" cy="10.25" r="2.1" fill="${stopA}"/>`,
    `<rect x="50" y="8.8" width="17" height="3" rx="1.5" fill="${bar}" opacity="0.68"/>`,
    `<rect x="40" y="17.75" width="31" height="10.5" rx="3.5" fill="${card}" stroke="#38bdf8" stroke-opacity="0.55" stroke-width="0.9"/>`,
    `<circle cx="45.5" cy="23" r="2.1" fill="#38bdf8"/>`,
    `<rect x="50" y="21.5" width="14" height="3" rx="1.5" fill="${bar}" opacity="0.68"/>`,
    `<rect x="40" y="30.5" width="31" height="10.5" rx="3.5" fill="${card}" stroke="#34d399" stroke-opacity="0.55" stroke-width="0.9"/>`,
    `<circle cx="45.5" cy="35.75" r="2.1" fill="#34d399"/>`,
    `<rect x="50" y="34.25" width="16" height="3" rx="1.5" fill="${bar}" opacity="0.68"/>`,
    `</svg>`,
  ].join("");
}

function renderStudioTabBentoSVG(tabId, theme) {
  const isLight = theme === "light";
  const meta = STUDIO_TAB_BANNERS[tabId] || STUDIO_TAB_BANNERS.codebook;
  const bg = isLight ? "#f8fafc" : "#0b101b";
  const cell = isLight ? "#ffffff" : "#111827";
  const stroke = isLight ? "#cbd5e1" : "#24324a";
  const bar = isLight ? "#64748b" : "#94a3b8";
  const acc = meta.accent;

  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 56" width="144" height="56" role="img" aria-label="${esc(meta.title)} graphic">`,
    `<rect x="0.5" y="0.5" width="143" height="55" rx="9" fill="${bg}" stroke="${stroke}" stroke-width="1"/>`,
  ];

  if (tabId === "codebook") {
    parts.push(
      `<line x1="20" y1="15" x2="20" y2="41" stroke="${acc}" stroke-opacity="0.55" stroke-width="1.3"/>`,
      `<line x1="20" y1="28" x2="34" y2="28" stroke="${acc}" stroke-opacity="0.55" stroke-width="1.3"/>`,
      `<line x1="20" y1="41" x2="34" y2="41" stroke="${acc}" stroke-opacity="0.55" stroke-width="1.3"/>`,
      `<rect x="12" y="9" width="60" height="11" rx="3.5" fill="${cell}" stroke="${acc}" stroke-opacity="0.7"/>`,
      `<circle cx="19" cy="14.5" r="2.6" fill="${acc}"/>`,
      `<rect x="25" y="13" width="38" height="3" rx="1.5" fill="${bar}" opacity="0.75"/>`,
      `<rect x="34" y="23" width="54" height="10" rx="3" fill="${cell}" stroke="#38bdf8" stroke-opacity="0.65"/>`,
      `<circle cx="40.5" cy="28" r="2.3" fill="#38bdf8"/>`,
      `<rect x="46" y="26.5" width="34" height="3" rx="1.5" fill="${bar}" opacity="0.65"/>`,
      `<rect x="34" y="36" width="54" height="10" rx="3" fill="${cell}" stroke="#34d399" stroke-opacity="0.65"/>`,
      `<circle cx="40.5" cy="41" r="2.3" fill="#34d399"/>`,
      `<rect x="46" y="39.5" width="28" height="3" rx="1.5" fill="${bar}" opacity="0.65"/>`,
      `<rect x="96" y="9" width="38" height="37" rx="5" fill="${cell}" stroke="${stroke}"/>`,
      `<rect x="102" y="16" width="26" height="4" rx="2" fill="${acc}" opacity="0.35"/>`,
      `<rect x="102" y="24" width="22" height="4" rx="2" fill="#38bdf8" opacity="0.35"/>`,
      `<rect x="102" y="32" width="24" height="4" rx="2" fill="#34d399" opacity="0.35"/>`
    );
  } else if (tabId === "memos") {
    parts.push(
      `<rect x="10" y="8" width="58" height="40" rx="6" fill="${cell}" stroke="${acc}" stroke-opacity="0.65"/>`,
      `<rect x="17" y="15" width="32" height="3.5" rx="1.7" fill="${acc}" opacity="0.8"/>`,
      `<rect x="17" y="23" width="44" height="2.8" rx="1.4" fill="${bar}" opacity="0.55"/>`,
      `<rect x="17" y="30" width="39" height="2.8" rx="1.4" fill="${bar}" opacity="0.45"/>`,
      `<rect x="17" y="37" width="26" height="2.8" rx="1.4" fill="#34d399" opacity="0.6"/>`,
      `<rect x="76" y="10" width="58" height="17" rx="5" fill="${cell}" stroke="#38bdf8" stroke-opacity="0.6"/>`,
      `<circle cx="84" cy="18.5" r="2.6" fill="#38bdf8"/>`,
      `<rect x="91" y="17" width="34" height="3" rx="1.5" fill="${bar}" opacity="0.65"/>`,
      `<rect x="76" y="31" width="58" height="17" rx="5" fill="${cell}" stroke="#34d399" stroke-opacity="0.6"/>`,
      `<circle cx="84" cy="39.5" r="2.6" fill="#34d399"/>`,
      `<rect x="91" y="38" width="28" height="3" rx="1.5" fill="${bar}" opacity="0.65"/>`
    );
  } else if (tabId === "media") {
    const heights = [10, 18, 28, 16, 32, 22, 14, 30, 24, 12, 20, 26, 15, 29, 18, 11];
    parts.push(`<rect x="10" y="9" width="124" height="38" rx="6" fill="${cell}" stroke="${stroke}"/>`);
    parts.push(`<rect x="38" y="11" width="34" height="34" rx="3" fill="#e879f9" opacity="0.18"/>`);
    for (let i = 0; i < heights.length; i++) {
      const h = heights[i];
      const x = 18 + i * 7;
      const y = 28 - h / 2;
      const col = i < 7 ? "#38bdf8" : bar;
      parts.push(`<rect x="${x}" y="${y}" width="3.5" height="${h}" rx="1.5" fill="${col}" opacity="${i < 7 ? "0.9" : "0.45"}"/>`);
    }
    parts.push(`<line x1="65" y1="9" x2="65" y2="47" stroke="${acc}" stroke-width="1.8"/>`);
  } else if (tabId === "analytics") {
    // Mini 3x3 heatmap + saturation curve
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const op = r === c ? 0.65 : (r + c) % 2 === 0 ? 0.38 : 0.16;
        parts.push(
          `<rect x="${12 + c * 14}" y="${10 + r * 12}" width="11" height="9" rx="2" fill="${r === c ? "#a855f7" : "#e879f9"}" opacity="${op}"/>`
        );
      }
    }
    parts.push(
      `<rect x="64" y="9" width="70" height="38" rx="5" fill="${cell}" stroke="${stroke}"/>`,
      `<polyline points="72,41 84,31 96,23 108,19 120,18 128,18" fill="none" stroke="${acc}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
      `<line x1="112" y1="12" x2="112" y2="44" stroke="#34d399" stroke-width="1.4" stroke-dasharray="3 2"/>`,
      `<circle cx="112" cy="19" r="2.6" fill="#34d399"/>`
    );
  } else if (tabId === "triangulation") {
    parts.push(
      `<rect x="10" y="9" width="52" height="38" rx="6" fill="${cell}" stroke="#e879f9" stroke-opacity="0.7"/>`,
      `<rect x="16" y="16" width="28" height="3.5" rx="1.7" fill="#e879f9" opacity="0.85"/>`,
      `<rect x="16" y="24" width="38" height="2.6" rx="1.3" fill="${bar}" opacity="0.65"/>`,
      `<rect x="16" y="31" width="34" height="2.6" rx="1.3" fill="${bar}" opacity="0.5"/>`,
      `<rect x="16" y="38" width="22" height="3" rx="1.5" fill="#38bdf8" opacity="0.75"/>`,
      `<path d="M 64 28 L 78 28" stroke="${acc}" stroke-width="1.8" stroke-linecap="round"/>`,
      `<circle cx="71" cy="28" r="2.6" fill="${acc}"/>`,
      `<rect x="80" y="8" width="54" height="11" rx="4" fill="${cell}" stroke="#34d399" stroke-opacity="0.7"/>`,
      `<circle cx="88" cy="13.5" r="2.4" fill="#34d399"/>`,
      `<rect x="94" y="12" width="32" height="3" rx="1.5" fill="${bar}" opacity="0.7"/>`,
      `<rect x="80" y="22.5" width="54" height="11" rx="4" fill="${cell}" stroke="#38bdf8" stroke-opacity="0.7"/>`,
      `<circle cx="88" cy="28" r="2.4" fill="#38bdf8"/>`,
      `<rect x="94" y="26.5" width="28" height="3" rx="1.5" fill="${bar}" opacity="0.7"/>`,
      `<rect x="80" y="37" width="54" height="11" rx="4" fill="${cell}" stroke="#fb923c" stroke-opacity="0.7"/>`,
      `<circle cx="88" cy="42.5" r="2.4" fill="#fb923c"/>`,
      `<rect x="94" y="41" width="30" height="3" rx="1.5" fill="${bar}" opacity="0.7"/>`
    );
  } else {
    // qdpx archive box + arrows
    parts.push(
      `<rect x="12" y="10" width="44" height="36" rx="6" fill="${cell}" stroke="${acc}" stroke-opacity="0.7"/>`,
      `<rect x="20" y="19" width="28" height="4" rx="2" fill="${acc}" opacity="0.65"/>`,
      `<rect x="20" y="27" width="20" height="3.5" rx="1.7" fill="${bar}" opacity="0.6"/>`,
      `<rect x="20" y="34" width="24" height="3.5" rx="1.7" fill="#34d399" opacity="0.6"/>`,
      `<path d="M 60 22 L 82 22" stroke="${acc}" stroke-width="1.8" stroke-linecap="round"/>`,
      `<path d="M 82 34 L 60 34" stroke="#34d399" stroke-width="1.8" stroke-linecap="round"/>`,
      `<rect x="86" y="10" width="46" height="36" rx="6" fill="${cell}" stroke="#34d399" stroke-opacity="0.7"/>`,
      `<circle cx="96" cy="20" r="2.6" fill="#34d399"/>`,
      `<rect x="102" y="18.5" width="22" height="3" rx="1.5" fill="${bar}" opacity="0.7"/>`,
      `<circle cx="96" cy="29" r="2.6" fill="#38bdf8"/>`,
      `<rect x="102" y="27.5" width="18" height="3" rx="1.5" fill="${bar}" opacity="0.7"/>`,
      `<circle cx="96" cy="38" r="2.6" fill="${acc}"/>`,
      `<rect x="102" y="36.5" width="20" height="3" rx="1.5" fill="${bar}" opacity="0.7"/>`
    );
  }

  parts.push(`</svg>`);
  return parts.join("");
}

function renderAporiaAtelierEmblemSVG(theme, size) {
  const isLight = theme === "light";
  const sz = size || 16;
  const ring = isLight ? "#4F46E5" : "#6366F1";
  const spark = isLight ? "#7C3AED" : "#A78BFA";
  const apex = isLight ? "#6D28D9" : "#8B5CF6";
  const bar = isLight ? "#5B21B6" : "#7C3AED";
  const nodeStroke = isLight ? "#DDD6FE" : "#C4B5FD";
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28" width="${sz}" height="${sz}" role="img" aria-label="Aporia Atelier">`,
    `<path d="M 19.8 4.2 A 11.4 11.4 0 1 0 23.8 8.2" fill="none" stroke="${ring}" stroke-width="1.75" stroke-linecap="round"/>`,
    `<circle cx="22.3" cy="5.7" r="1.5" fill="${spark}"/>`,
    `<path d="M 8.6 20.4 L 14 7.0 L 19.4 20.4" fill="none" stroke="${apex}" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"/>`,
    `<line x1="10.6" y1="15.8" x2="17.4" y2="15.8" stroke="${bar}" stroke-width="1.45" stroke-linecap="round"/>`,
    `<circle cx="14" cy="15.8" r="1.75" fill="${bar}" stroke="${nodeStroke}" stroke-width="0.9"/>`,
    `</svg>`,
  ].join("");
}

function appendAporiaAtelierMark(parent, label, theme, opts) {
  if (!parent) return null;
  const o = opts && typeof opts === "object" ? opts : {};
  const mark = parent.createEl("button", {
    type: "button",
    cls: `qs-aa-mark is-clickable${o.pushedRight ? " is-pushed-right" : ""}${o.iconOnly ? " is-icon-only" : ""}${o.inModal ? " is-in-modal" : ""}`,
  });
  const tipBase = `Aporia Atelier · Scholarly Research Suite — ${label}`;
  mark.setAttribute("data-tooltip-position", "top");
  appendSafeSvg(mark, renderAporiaAtelierEmblemSVG(theme, o.iconOnly ? 16 : 15));
  if (!o.iconOnly) {
    mark.createSpan({ cls: "qs-aa-mark-txt", text: "Aporia Atelier" });
  }
  const win = parent.ownerDocument && parent.ownerDocument.defaultView;
  const appRef = (win && win.app) || (typeof window !== "undefined" && window.app) || null;
  const hasCc = Boolean(appRef && appRef.commands && appRef.commands.commands && appRef.commands.commands["taxonomy-pdf-triage:open-command-center"]);
  const tipFull = hasCc ? `${tipBase} · Click to open Command Center` : `${tipBase} · Click to open Quick Guide`;
  mark.setAttribute("aria-label", tipFull);
  const go = (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    try {
      if (appRef && appRef.commands && appRef.commands.commands && appRef.commands.commands["taxonomy-pdf-triage:open-command-center"]) {
        appRef.commands.executeCommandById("taxonomy-pdf-triage:open-command-center");
      } else if (appRef && appRef.commands && appRef.commands.commands && appRef.commands.commands["qualitative-studio:open-quick-guide"]) {
        appRef.commands.executeCommandById("qualitative-studio:open-quick-guide");
      } else if (appRef && appRef.setting) {
        appRef.setting.open();
        if (typeof appRef.setting.openTabById === "function") appRef.setting.openTabById("qualitative-studio");
      }
    } catch (_err) {}
  };
  mark.addEventListener("click", go);
  if (!o.iconOnly) {
    const seal = parent.createEl("button", {
      type: "button",
      cls: `qs-aa-corner-seal${o.inModal ? " is-in-modal" : ""}`,
    });
    seal.setAttribute("data-tooltip-position", "top");
    seal.setAttribute("aria-label", tipFull);
    appendSafeSvg(seal, renderAporiaAtelierEmblemSVG(theme, 24));
    seal.addEventListener("click", go);
  }
  return mark;
}

module.exports = {
  STUDIO_TAB_BANNERS,
  appendSafeSvg,
  renderStudioLogoBentoSVG,
  renderStudioTabBentoSVG,
  renderAporiaAtelierEmblemSVG,
  appendAporiaAtelierMark,
};
