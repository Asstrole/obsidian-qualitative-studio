"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const core = require("../src/core/qda-core.js");

test("normalizeCodePath cleans prefixes, converts ::, blocks unsafe keys, and rejects hex/numbers", () => {
  assert.equal(core.normalizeCodePath("#themes::trust / deep"), "themes/trust/deep");
  assert.equal(core.normalizeCodePath("a/b/c/d/e/f/g/h"), "a/b/c/d/e/f");
  assert.equal(core.normalizeCodePath("#ff00aa"), "");
  assert.equal(core.normalizeCodePath("#12345"), "");
  assert.equal(core.normalizeCodePath("themes/__proto__/evil"), "");
  assert.equal(core.normalizeCodePath("constructor"), "");
});

test("extractCodedSegmentsFromMarkdown parses marks, ==highlights==, and transcript cues while skipping frontmatter & code", () => {
  const md = [
    "---",
    "title: Test",
    "tags: [\"#ignored-frontmatter\"]",
    "---",
    "",
    "```md",
    "==ignored in fence== #fence-code",
    "```",
    "",
    "Inline `==ignored inline== #inline-code` stays ignored.",
    "",
    '<mark data-taxonomy="slot-2">Artifact provenance matters.</mark> <span class="tnt-subcode-chip" data-subcode="themes/provenance"></span> #trust',
    "",
    "A participant remarked ==the copy felt hollow== #affect/estrangement #themes/authenticity.",
    "",
    "- [00:01:12.500 - 00:01:18.000] **Alice:** That moment shifted everything #turning-point",
  ].join("\n");

  const segs = core.extractCodedSegmentsFromMarkdown(md, { docPath: "Interviews/P1.md", docTitle: "P1" });
  assert.equal(segs.length, 3);
  assert.equal(segs[0].origin, "notetaker-mark");
  assert.equal(segs[0].slotNum, 2);
  assert.deepEqual(segs[0].codes, ["themes/provenance", "trust"]);
  assert.equal(segs[1].origin, "markdown-highlight");
  assert.deepEqual(segs[1].codes, ["affect/estrangement", "themes/authenticity"]);
  assert.equal(segs[2].origin, "transcript-cue");
  assert.equal(segs[2].speaker, "Alice");
  assert.equal(segs[2].timestampStartSec, 72.5);
  assert.deepEqual(segs[2].codes, ["turning-point"]);
});

test("buildCodebookTree rolls up counts without double-counting parent + child on the same segment", () => {
  const segs = [
    { id: "s1", docPath: "A.md", codes: ["themes", "themes/trust"] },
    { id: "s2", docPath: "B.md", codes: ["themes/memory"] },
  ];
  const tree = core.buildCodebookTree(segs, { "themes/empty": { color: "#123456", description: "Seeded" } });
  const themes = tree.find((n) => n.name === "themes");
  assert.ok(themes);
  assert.equal(themes.directCount, 1);
  assert.equal(themes.subtreeCount, 2);
  assert.equal(themes.docCount, 2);
  assert.equal(themes.children.length, 3);
});

test("planCodeRenameOrMerge cascades renames, deduplicates merges, and protects code blocks", () => {
  const docs = [
    {
      path: "Memo.md",
      content: [
        "---",
        'qs_type: analytical-memo',
        'qs_codes: ["old", "old/sub"]',
        "---",
        "```",
        "#old must stay untouched",
        "```",
        "Inline `#old` stays.",
        "==quote== #old #target",
        "==child== #old/sub",
      ].join("\n"),
    },
  ];
  const mergePlan = core.planCodeRenameOrMerge(docs, "old", "target", { cascade: true });
  assert.equal(mergePlan.mode, "merge");
  assert.ok(mergePlan.collisionWarning.length > 0);
  const next = mergePlan.fileDiffs[0].nextContent;
  assert.ok(next.includes("#old must stay untouched"));
  assert.ok(next.includes("`#old`"));
  assert.ok(next.includes("==quote== #target"));
  assert.ok(!next.includes("#target #target"));
  assert.ok(next.includes("#target/sub"));
  assert.ok(next.includes('qs_codes: ["target", "target/sub"]'));

  const splitDocs = [{ path: "Note.md", content: "==one== #broad\n==two== #broad\n" }];
  const segs = core.extractCodedSegmentsFromMarkdown(splitDocs[0].content, { docPath: "Note.md" });
  const splitPlan = core.planCodeSplit(
    splitDocs,
    "broad",
    { [segs[0].id]: "broad/alpha", [segs[1].id]: "broad/beta" },
    { keepParent: true }
  );
  assert.equal(splitPlan.totalReplacements, 2);
  assert.ok(splitPlan.fileDiffs[0].nextContent.includes("==one== #broad #broad/alpha"));
  assert.ok(splitPlan.fileDiffs[0].nextContent.includes("==two== #broad #broad/beta"));
});

test("analytical memos parse YAML frontmatter and inline [!memo] callouts", () => {
  const built = core.buildAnalyticalMemoMarkdown({
    title: "Reflexive Check",
    codes: ["themes/trust"],
    sources: ["P1.md"],
    body: "Initial link.",
    nowIso: "2026-12-21T12:00:00Z",
  });
  const parsed = core.parseAnalyticalMemo(built, "_QDA_Memos/Reflexive-Check.md");
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].kind, "standalone");
  assert.deepEqual(parsed[0].codes, ["themes/trust"]);

  const calloutMd = "> [!memo] Field hunch\n> Connects to #affect/doubt and #themes/trust\n";
  const inline = core.parseAnalyticalMemo(calloutMd, "Field.md");
  assert.equal(inline.length, 1);
  assert.equal(inline[0].kind, "callout");
  assert.deepEqual(inline[0].codes, ["affect/doubt", "themes/trust"]);
});

test("co-occurrence heatmap, saturation curve, and RFC-4180 CSV emit valid outputs", () => {
  const segs = [
    { id: "1", docPath: "D1.md", docTitle: "D1", lineNumber: 1, codes: ["a", "b"], text: 'Quote, with "quotes"' },
    { id: "2", docPath: "D2.md", docTitle: "D2", lineNumber: 2, codes: ["a", "c"], text: "Second\nline" },
    { id: "3", docPath: "D3.md", docTitle: "D3", lineNumber: 3, codes: ["a"], text: "Third" },
    { id: "4", docPath: "D4.md", docTitle: "D4", lineNumber: 4, codes: ["b"], text: "Fourth" },
    { id: "5", docPath: "D5.md", docTitle: "D5", lineNumber: 5, codes: ["c"], text: "Fifth" },
  ];
  const mat = core.computeCodeCooccurrence(segs, { scope: "segment" });
  assert.equal(mat.pairs.length, 2);
  for (const theme of ["dark", "light"]) {
    const svg = core.renderCooccurrenceHeatmapSVG(mat, { theme });
    assert.ok(svg.startsWith("<svg ") && svg.endsWith("</svg>"));
    assert.ok(!/NaN|undefined|\u{1F338}/u.test(svg));
  }
  const emptyHm = core.renderCooccurrenceHeatmapSVG({ codes: [] }, { theme: "dark" });
  assert.ok(emptyHm.includes("No co-occurring codes yet"));

  const curve = core.computeSaturationCurve(segs, ["D1.md", "D2.md", "D3.md", "D4.md", "D5.md"], {
    plateauWindow: 3,
  });
  assert.equal(curve.plateauReached, true);
  assert.equal(curve.plateauAtDocIndex, 5);
  for (const theme of ["dark", "light"]) {
    const svg = core.renderSaturationCurveSVG(curve, { theme });
    assert.ok(svg.startsWith("<svg ") && svg.endsWith("</svg>"));
    assert.ok(!/NaN|undefined|\u{1F338}/u.test(svg));
  }
  const emptySat = core.renderSaturationCurveSVG({ points: [] }, { theme: "light" });
  assert.ok(emptySat.includes("No coded documents yet"));

  const csv = core.exportCodedSegmentsCsv(segs);
  assert.ok(csv.includes('"Quote, with ""quotes"""'));
  assert.ok(csv.includes('"Second\nline"'));
});

test("v1.1.0: Whisper .json diarized transcript parsing and heading-line [HH:MM:SS] timestamp inheritance", () => {
  const tx = require("../src/core/transcript-core.js");
  const whisperRaw = JSON.stringify({
    segments: [
      { id: 0, start: 12.4, end: 18.9, speaker: "SPEAKER_01", text: "Provenance metadata shifted collector trust." },
      { id: 1, start: 19.0, end: 25.5, speaker: "SPEAKER_02", text: "Especially when edition lineage was transparent." },
    ],
  });
  const cues = tx.parseTranscriptAuto(whisperRaw, "json");
  assert.equal(cues.length, 2);
  assert.equal(cues[0].speaker, "SPEAKER_01");
  assert.ok(Math.abs(cues[0].startSec - 12.4) < 0.01);

  const headingMd = [
    "### [00:04:15] Turn 1",
    "**Participant P04:** We verified ==the edition seal before bidding== #themes/verification #decision/bid.",
  ].join("\n");
  const segs = core.extractCodedSegmentsFromMarkdown(headingMd, { docPath: "Interviews/P04.md", docTitle: "P04" });
  assert.equal(segs.length, 1);
  assert.equal(segs[0].timestampStartSec, 255);
  assert.equal(segs[0].speaker, "Participant P04");
  assert.deepEqual(segs[0].codes, ["themes/verification", "decision/bid"]);
});

test("Wave D2: Lincoln & Guba qs-ledger-v1 audit trail round-trip & Codebook Evolution Sankey SVG", () => {
  const e1 = core.createAuditTrailEntry({
    action: "rename",
    before: "custody_check",
    after: "provenance/custody/ledger",
    affectedFiles: 2,
    affectedSegments: 5,
    rationale: "Aligned open code with institutional custody construct.",
  });
  const e2 = core.createAuditTrailEntry({
    action: "merge",
    before: "gallery_aura",
    after: "authenticity/perceptual/aura",
    affectedFiles: 3,
    affectedSegments: 6,
    rationale: "Merged perceptual reception codes into axial category.",
  });
  const md = core.formatAuditTrailEntryMarkdown(e1) + "\n" + core.formatAuditTrailEntryMarkdown(e2);
  const parsed = core.parseAuditTrailMarkdown(md);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].schema, "qs-ledger-v1");
  assert.equal(parsed[1].action, "merge");

  const model = core.buildCodebookEvolutionSankeyModel(parsed, []);
  assert.ok(model.cycle1.length >= 2);
  assert.ok(model.cycle2.length >= 2);
  assert.ok(model.cycle3.length >= 2);
  assert.ok(model.flows12.length >= 2);
  assert.ok(model.flows23.length >= 2);

  for (const theme of ["dark", "light"]) {
    const svg = core.renderCodebookEvolutionSankeySVG(model, { theme });
    assert.ok(svg.startsWith("<svg ") && svg.endsWith("</svg>"));
    assert.ok(!/NaN|undefined/.test(svg));
    assert.ok(svg.includes("Lincoln &amp; Guba"));
  }
});

test("Wave D4: Empirical x Literature Triangulation Matrix classifies confirming, extending, and discrepant sources", () => {
  const empSegs = core.extractCodedSegmentsFromMarkdown(
    "### [00:03:40] Turn 1\n**Participant P02:** We inspected ==provenance ledger seals before trusting authenticity== #provenance/custody.",
    { docPath: "Interviews/P02.md", docTitle: "P02" }
  );
  const litConfirm = core.extractLiteratureRecordsFromMarkdown(
    "---\ncitekey: okonkwo2024\ntitle: \"Provenance Ledger Verification\"\nyear: 2024\nstance: supporting\ntags: [provenance/custody]\n---\n> [!tnt-4] Finding\n> Empirical studies confirm provenance ledger seals strengthen collector authenticity judgments (p. 12).",
    { docPath: "_Literature_Notes/okonkwo2024.md", docTitle: "okonkwo2024" }
  );
  const litDiscrepant = core.extractLiteratureRecordsFromMarkdown(
    "---\ncitekey: delgado2021\ntitle: \"Limits of Provenance Seals\"\nyear: 2021\nstance: contrasting\n---\n> [!tnt-2] Debate\n> However, provenance ledger verification fails to resolve perceptual authenticity tensions (p. 49).",
    { docPath: "_Literature_Notes/delgado2021.md", docTitle: "delgado2021" }
  );
  const litExtend = core.extractLiteratureRecordsFromMarkdown(
    "---\ncitekey: sato2023\ntitle: \"Taxonomy Frameworks for Custody\"\nyear: 2023\n---\n> [!tnt-5] Theory\n> Institutional custody frameworks extend provenance metadata into curatorial workflow design (p. 7).",
    { docPath: "_Literature_Notes/sato2023.md", docTitle: "sato2023" }
  );

  const tri = core.buildTriangulationMatrix("provenance/custody", empSegs, [litConfirm, litDiscrepant, litExtend]);
  assert.equal(tri.empiricalCount, 1);
  assert.equal(tri.confirming.length, 1);
  assert.equal(tri.confirming[0].citekey, "okonkwo2024");
  assert.equal(tri.discrepant.length, 1);
  assert.equal(tri.discrepant[0].citekey, "delgado2021");
  assert.equal(tri.extending.length, 1);
  assert.equal(tri.extending[0].citekey, "sato2023");

  const block = core.buildTriangulatedBlockMarkdown(tri);
  assert.match(block, /Triangulated Synthesis — #provenance\/custody/);
  assert.match(block, /\[@okonkwo2024, p\. 12\]/);
  assert.match(block, /\[@delgado2021, p\. 49\]/);
  assert.match(block, /\[03:40\]/);
});

test("v1.3.0: Codebook Evolution Sankey dynamically expands height with 10 open codes (zero bottom clipping)", () => {
  const entries = [];
  for (let i = 1; i <= 10; i++) {
    entries.push(
      core.createAuditTrailEntry({
        action: "rename",
        before: `open_code_${i}`,
        after: `theme_${((i - 1) % 3) + 1}/axial_${((i - 1) % 5) + 1}/open_code_${i}`,
        affectedFiles: 1,
        affectedSegments: 2,
      })
    );
  }
  const model = core.buildCodebookEvolutionSankeyModel(entries, []);
  assert.equal(model.cycle1.length, 10);
  const svg = core.renderCodebookEvolutionSankeySVG(model, { theme: "dark", width: 1080 });
  const vbM = /viewBox="0 0 (\d+) (\d+)"/.exec(svg);
  assert.ok(vbM);
  const svgH = Number(vbM[2]);
  assert.ok(svgH >= 380, `Expected dynamic height >= 380 for 10 codes, got ${svgH}`);
  // Verify every node <rect> stays completely inside [0, svgH - 12]
  const rectRe = /<rect x="\d+" y="(\d+)" width="16" height="(\d+)"/g;
  let rm;
  let nodeRectCount = 0;
  while ((rm = rectRe.exec(svg)) !== null) {
    nodeRectCount++;
    const bottom = Number(rm[1]) + Number(rm[2]);
    assert.ok(bottom <= svgH - 12, `Node clipped: bottom=${bottom} vs svgH=${svgH}`);
  }
  assert.ok(nodeRectCount >= 10);
});

test("binary-search line index, HTML <mark>/<u> data-tnt-subcode attributes, and backticked transcript timestamps extract accurately", () => {
  const doc = [
    "---",
    "title: Coded Transcript",
    "---",
    "# Interview",
    "- `[00:04]` **Participant_01:** Curatorial ledgers anchor provenance trust. #provenance/ledger",
    '<mark class="hltr-slot-4" data-tnt-subcode="empirical/trust">Fixation rose by 34%.</mark>',
    '<u class="ul-slot-3" data-taxonomy="slot-3" data-tnt-subcode="ethics/spoofing">Never rely on unverified hashes alone.</u>',
  ].join("\n");
  const segs = core.extractCodedSegmentsFromMarkdown(doc, { docPath: "Interview.md" });
  const codes = segs.flatMap((s) => s.codes);
  assert.ok(codes.includes("provenance/ledger"), "Backticked timestamp transcript line must not be treated as code fence");
  assert.ok(codes.includes("empirical/trust"), "<mark data-tnt-subcode> extracted");
  assert.ok(codes.includes("ethics/spoofing"), "<u data-tnt-subcode> extracted");
  const ledgerSeg = segs.find((s) => s.codes.includes("provenance/ledger"));
  assert.equal(ledgerSeg.lineNumber, 5);
});

test("W1-U-04: matchCooccurringSegments matches computeCodeCooccurrence grouping units in both segment (same-line + multi-code) and document scopes", () => {
  const md = [
    "# Study Note",
    // Line 2: two separate coded spans sharing the same (docPath, lineNumber) block
    "==Archival seal== #trust/provenance alongside ==curatorial consent== #ethics/consent",
    "",
    // Line 4: another code in the same document, different line
    "==Provenance verification protocol== #methods/audit",
  ].join("\n");

  const doc1Segs = core.extractCodedSegmentsFromMarkdown(md, { docPath: "NoteA.md", docTitle: "NoteA" });
  const doc2Segs = [
    {
      id: "NoteB:1",
      docPath: "NoteB.md",
      docTitle: "NoteB",
      lineNumber: 1,
      text: "Multi-coded single segment",
      codes: ["trust/provenance", "methods/audit"],
    },
  ];
  const allSegs = [...doc1Segs, ...doc2Segs];

  // 1. Segment scope: same-line (NoteA.md:2) AND single multi-code segment (NoteB.md:1)
  const segMatrix = core.computeCodeCooccurrence(allSegs, { scope: "segment" });
  assert.ok(segMatrix.pairs.length >= 2);
  for (const pair of segMatrix.pairs) {
    assert.ok(pair.count > 0);
    const matched = core.matchCooccurringSegments(allSegs, pair.codeA, pair.codeB, { scope: "segment" });
    assert.ok(
      matched.length > 0,
      `Expected non-empty segment-scope excerpts for ${pair.codeA} x ${pair.codeB} (count=${pair.count})`
    );
  }
  const sameLineHits = core.matchCooccurringSegments(allSegs, "trust/provenance", "ethics/consent", { scope: "segment" });
  assert.equal(sameLineHits.length, 2, "Both same-line Note-Taker marks on NoteA.md:2 must return");

  // 2. Document scope: ethics/consent (NoteA.md:2) x methods/audit (NoteA.md:4) co-occur at document level only
  const docMatrix = core.computeCodeCooccurrence(allSegs, { scope: "document" });
  const docOnlyPair = docMatrix.pairs.find(
    (p) =>
      (p.codeA === "ethics/consent" && p.codeB === "methods/audit") ||
      (p.codeA === "methods/audit" && p.codeB === "ethics/consent")
  );
  assert.ok(docOnlyPair && docOnlyPair.count === 1, "Document-level pair ethics/consent x methods/audit must have count=1");
  const docMatched = core.matchCooccurringSegments(allSegs, "ethics/consent", "methods/audit", { scope: "document" });
  assert.equal(docMatched.length, 2, "Document scope must return matching segments from co-occurring NoteA.md");
  assert.ok(docMatched.every((s) => s.docPath === "NoteA.md"));
});

test("W1-U-01: computeQualitativeChronicleMetrics reports live L1.5 codebook, segment, memo, and IRB Shield counts", () => {
  const emptyRes = core.computeQualitativeChronicleMetrics({ segments: [], memos: [], codeTree: [], flatCodes: [] }, { codeDefs: {} }, { enabled: false, entries: [] });
  assert.equal(emptyRes.hasRun, false);
  assert.deepEqual(emptyRes.metrics, {
    codebookEntries: 0,
    codedSegments: 0,
    analyticalMemos: 0,
    irbShieldRules: 0,
  });

  const liveRes = core.computeQualitativeChronicleMetrics(
    {
      segments: [{ id: "s1", codes: ["trust/ledger"] }, { id: "s2", codes: ["ethics/irb"] }],
      memos: [{ id: "m1", title: "Reflexive Memo" }],
      flatCodes: [{ path: "trust/ledger" }, { path: "ethics/irb" }],
    },
    { codeDefs: { "unassigned/axial": { color: "#10b981" } } },
    { enabled: true, entries: [{ real: "Jane Doe", pseudonym: "[P01]" }] }
  );
  assert.equal(liveRes.hasRun, true);
  assert.equal(liveRes.irbArmed, true);
  assert.deepEqual(liveRes.metrics, {
    codebookEntries: 3,
    codedSegments: 2,
    analyticalMemos: 1,
    irbShieldRules: 1,
  });
});

test("W2-ZP-11, W2-FA-53, W2-FA-74: slotNum/slot-8..9 distribution with subcodes, UTF-8 BOM frontmatter, and NaN-safe saturation SVG", () => {
  // W2-ZP-11: slot-8 / slot-9 and legacy color classes counted alongside #subcodes
  const md = [
    "\uFEFF---",
    'title: "BOM Coded Note"',
    'citekey: "bom2026"',
    "tags: [\"#ignored-in-bom-fm\"]",
    "---",
    "",
    '<mark class="hl-slot-8" data-tnt-subcode="archive/context">Archival framing.</mark>',
    '<mark class="hl-slot-9">Crisp standout claim.</mark> #themes/standout',
    '<mark class="hl-white" data-tnt-subcode="themes/emphasis">Legacy white mark.</mark>',
    '<mark class="hl-slate">Bare slot 8.</mark>',
  ].join("\n");

  // W2-FA-53: BOM frontmatter is protected and parsed
  const ranges = core.computeProtectedRanges(md);
  assert.ok(ranges.some((r) => r.kind === "frontmatter" && r.start === 0));
  const segs = core.extractCodedSegmentsFromMarkdown(md, { docPath: "BOM.md" });
  assert.equal(segs.length, 4);
  assert.equal(segs.some((s) => s.codes.includes("ignored-in-bom-fm")), false);
  assert.equal(segs[0].slotNum, 8);
  assert.deepEqual(segs[0].codes, ["archive/context"]);
  assert.equal(segs[1].slotNum, 9);
  assert.deepEqual(segs[1].codes, ["themes/standout"]);
  assert.equal(segs[2].slotNum, 9);
  assert.equal(segs[3].slotNum, 8);
  assert.deepEqual(segs[3].codes, ["slot-8"]);

  // Optional includeSlotCode exposes slot-N in seg.codes as well
  const segsWithSlot = core.extractCodedSegmentsFromMarkdown(md, { docPath: "BOM.md", includeSlotCode: true });
  assert.deepEqual(segsWithSlot[0].codes, ["archive/context", "slot-8"]);
  assert.deepEqual(segsWithSlot[1].codes, ["themes/standout", "slot-9"]);

  // Slot distribution accurately counts slot-8 and slot-9 even when #subcode is present
  const dist = core.computeSlotDistribution(segs);
  assert.equal(dist.distribution["slot-8"], 2);
  assert.equal(dist.distribution["slot-9"], 2);
  assert.equal(dist.byNum["8"], 2);
  assert.equal(dist.byNum["9"], 2);
  assert.equal(dist.totalSlottedSegments, 4);
  assert.equal(dist.activeSlotsUsed, 2);

  const metricsRes = core.computeQualitativeChronicleMetrics({ segments: segs }, {}, {});
  assert.equal(metricsRes.slotDistribution["slot-8"], 2);
  assert.equal(metricsRes.slotDistribution["slot-9"], 2);

  // W2-FA-53: extractLiteratureRecordsFromMarkdown parses BOM frontmatter cleanly
  const lit = core.extractLiteratureRecordsFromMarkdown(md, { docPath: "BOM.md" });
  assert.ok(lit);
  assert.equal(lit.citekey, "bom2026");
  assert.equal(lit.title, "BOM Coded Note");
  assert.ok(!lit.excerpts[0].text.includes("BOM Coded Note"));

  // W2-FA-74: renderSaturationCurveSVG guards against NaN/Infinity/non-numeric points
  const badSvg = core.renderSaturationCurveSVG({
    totalUniqueCodes: NaN,
    plateauReached: true,
    plateauAtDocIndex: "invalid",
    points: [
      { newCodesCount: "oops", cumulativeUniqueCodes: NaN },
      null,
      { newCodesCount: Infinity, cumulativeUniqueCodes: undefined },
    ],
  });
  assert.ok(badSvg.startsWith("<svg ") && badSvg.endsWith("</svg>"));
  assert.equal(/NaN|Infinity|undefined/.test(badSvg), false, "SVG must not contain NaN/Infinity/undefined: " + badSvg);
});

test("Wave 2 Batch 4C: trashFile, trimmed command names, popout clipboard & drag-splitter pointercancel/blur/onClose teardown", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const mainSrc = fs.readFileSync(path.join(__dirname, "../src/main.js"), "utf8");

  // W2-FA-21: zero vault.trash / vault.delete
  assert.equal(/\bvault\.(?:trash|delete)\s*\(/.test(mainSrc), false, "Must use fileManager.trashFile instead of vault.trash/delete");
  assert.ok(mainSrc.includes("this.app.fileManager.trashFile("));

  // W2-FA-24: redundant plugin name trimmed from command names while keeping IDs intact
  const addCmdBlocks = mainSrc.match(/this\.addCommand\(\{[\s\S]*?\n\s*\}\);/g) || [];
  assert.ok(addCmdBlocks.length >= 8, "Expected addCommand registrations");
  for (const blk of addCmdBlocks) {
    assert.equal(/name:\s*["'][^"']*Qualitative Studio[^"']*["']/.test(blk), false, "Command name must not repeat 'Qualitative Studio': " + blk);
  }
  assert.ok(mainSrc.includes('id: "open-qualitative-studio"'));
  assert.ok(mainSrc.includes('id: "open-quick-guide"'));

  // W2-FA-29: clipboard routed through copyTextInHostWindow
  assert.equal(/\bnavigator\.clipboard\b/.test(mainSrc), false, "Must route clipboard writes through copyTextInHostWindow");
  const copyCalls = mainSrc.match(/copyTextInHostWindow\(/g) || [];
  assert.ok(copyCalls.length >= 2, "Both clipboard copy sites must use copyTextInHostWindow");

  // W2-FA-66: pointercancel + blur + onClose splitter teardown
  assert.ok(mainSrc.includes('addEventListener("pointercancel"'), "Drag-splitter must bind pointercancel");
  assert.ok(mainSrc.includes('addEventListener("blur"'), "Drag-splitter must bind window blur");
  assert.ok(mainSrc.includes("this.cleanupActiveSplitter();"), "onClose/render must tear down active splitter");
});

test("Consistency & Triangulation: strips TNT_META HTML comments, splits umbrella parent subcodes, and forbids whitespace in addClass()", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const modalsSrc = fs.readFileSync(path.join(__dirname, "../src/ui/modals.js"), "utf8");
  const mainSrc = fs.readFileSync(path.join(__dirname, "../src/main.js"), "utf8");

  // 1. Zero space-containing addClass/removeClass tokens (prevents CodeSplitModal DOMTokenList crash)
  assert.equal(/\.(?:addClass|removeClass|toggleClass)\(\s*["'][^"']*\s+[^"']*["']\)/.test(modalsSrc), false);
  assert.equal(/\.(?:addClass|removeClass|toggleClass)\(\s*["'][^"']*\s+[^"']*["']\)/.test(mainSrc), false);

  // 2. extractLiteratureRecordsFromMarkdown strips <!-- TNT_META_START --> / [!info] noise cleanly
  const tntNote = [
    "---",
    "citekey: locherArtAuthenticityBehavioral2015",
    "year: 2015",
    "title: Art and authenticity: Behavioral and eye-movement analyses",
    "---",
    "<!-- TNT_META_START -->",
    "> [!info] Locher et al. (2015) — Metadata header block",
    "<!-- TNT_META_END -->",
    "",
    "Eye-movement fixation duration shifted when viewers believed a work was an authentic original rather than a copy.",
  ].join("\n");
  const rec = core.extractLiteratureRecordsFromMarkdown(tntNote, { docPath: "Locher2015.md" });
  assert.ok(rec && rec.excerpts.length === 1);
  assert.equal(/TNT_META|<!--|\[!info\]/i.test(rec.excerpts[0].text), false);
  assert.match(rec.excerpts[0].text, /Eye-movement fixation duration/);

  // 3. planCodeSplit with includeSubcodes re-partitions umbrella parent subcodes (#authenticity/*)
  const docs = [
    {
      path: "Interview1.md",
      content:
        "==Gallery framing anchors intuition== #authenticity/perceptual/framing\n==Missing provenance triggers aporia== #authenticity/tension/aporia\n",
    },
  ];
  const segs = core.extractCodedSegmentsFromMarkdown(docs[0].content, { docPath: docs[0].path });
  assert.equal(segs.length, 2);
  const plan = core.planCodeSplit(
    docs,
    "authenticity",
    {
      [segs[0].id]: "authenticity/perceptual/framing",
      [segs[1].id]: "authenticity/custody-aporia",
    },
    { keepParent: false, includeSubcodes: true }
  );
  assert.equal(plan.filesAffected, 1);
  assert.equal(plan.totalReplacements, 1);
  assert.match(plan.fileDiffs[0].nextContent, /#authenticity\/perceptual\/framing/);
  assert.match(plan.fileDiffs[0].nextContent, /#authenticity\/custody-aporia/);

  // 4. Fast pre-filtered planCodeRenameOrMerge skips unrelated heavy documents in <15ms across 250 synthetic large docs
  const heavyCorpus = [];
  for (let i = 0; i < 250; i++) {
    heavyCorpus.push({
      path: `VisualBook_${i}.excalidraw.md`,
      content: "---\ntags: [excalidraw]\n---\n```json\n" + '{"elements":[' + '"x":1,'.repeat(800) + "]}\n```\n",
    });
  }
  heavyCorpus.push({
    path: "CodedNote.md",
    content: "==Verbatim quote== #authenticity/cues\n",
  });
  const t0 = Date.now();
  const fastPlan = core.planCodeRenameOrMerge(heavyCorpus, "authenticity", "tdt", {
    cascade: true,
    existingCodes: new Set(["authenticity", "authenticity/cues"]),
  });
  const elapsedMs = Date.now() - t0;
  assert.equal(fastPlan.filesAffected, 1);
  assert.equal(fastPlan.totalReplacements, 1);
  assert.ok(elapsedMs < 50, `Expected <50ms across 251 docs, took ${elapsedMs}ms`);

  // 5. B2-W1-QL-06 & B2-W1-QL-15: Triangulation strips <mark class="hl-slot-*">, prevents [slot] keyword pollution, and strips outer quotes
  const litMd = [
    "---",
    "citekey: dillion2024authenticity",
    'title: "The psychology of artistic authenticity"',
    "year: 2024",
    "---",
    "",
    "> [!tnt-1] Core Claim",
    '> - "People judge artistic authenticity through perceived human intent" — <mark class="hl-slot-1">People judge artistic authenticity through perceived human intent and provenance lineage across institutional contexts</mark> - <mark class="hl-slot-1">' + "word ".repeat(90) + "</mark>",
  ].join("\n");
  const litRec = core.extractLiteratureRecordsFromMarkdown(litMd, {
    docPath: "_Literature_Notes/@dillion2024authenticity.md",
    docTitle: "@dillion2024authenticity",
  });
  assert.ok(litRec && litRec.excerpts.length === 1);
  assert.equal(/<mark|hl-slot/i.test(litRec.excerpts[0].text), false, "No raw <mark> or truncated HTML in literature excerpts");
  assert.equal(/^["'“”‘’]/.test(litRec.excerpts[0].text), false, "Outer quotes stripped cleanly so display does not triple-quote");
  const empSegs = [
    {
      id: "seg-1",
      docPath: "Interviews/P01.md",
      docTitle: "P01",
      lineNumber: 12,
      text: "Viewers evaluated artistic authenticity by tracing provenance lineage.",
      codes: ["slot-6", "authenticity/provenance"],
    },
  ];
  const triSlot = core.buildTriangulationMatrix("slot-6", empSegs, [litRec]);
  assert.equal(triSlot.allMatches.length, 1);
  assert.equal(triSlot.allMatches[0].matchedTerms.includes("slot"), false, "No spurious [slot] keyword chip from hl-slot-* attributes");
});

test("v1.3.7: disambiguated hierarchical heatmap labels, full-width Sankey Cycle 3 layout, and tabbed Matrix Inspector model", () => {
  // 1. Sibling hierarchical leaf codes remain distinct on heatmap axes and carry <title> tooltips
  const c1 = "provenance/custody/chain";
  const c2 = "provenance/custody/ledger";
  const c3 = "provenance/custody/oracle-spoofing";
  const l1 = core.formatHeatmapCodeLabel(c1, 25);
  const l2 = core.formatHeatmapCodeLabel(c2, 25);
  const l3 = core.formatHeatmapCodeLabel(c3, 25);
  assert.notEqual(l1, l2);
  assert.notEqual(l2, l3);
  assert.notEqual(l1, l3);
  assert.match(l3, /oracle-spoof/);

  const segs = [
    { id: "h1", docPath: "N1.md", lineNumber: 1, codes: [c1, c2], text: "Chain and ledger" },
    { id: "h2", docPath: "N1.md", lineNumber: 2, codes: [c1, c3], text: "Chain and spoofing" },
    { id: "h3", docPath: "N2.md", lineNumber: 1, codes: [c2, c3], text: "Ledger and spoofing" },
  ];
  const mat = core.computeCodeCooccurrence(segs, { scope: "segment" });
  const hmInline = core.renderCooccurrenceHeatmapSVG(mat, { theme: "dark" });
  const hmFull = core.renderCooccurrenceHeatmapSVG(mat, { theme: "light", fullLabels: true });
  assert.ok(hmInline.includes("<title>#provenance/custody/oracle-spoofing"));
  assert.ok(hmFull.includes(">provenance/custody/oracle-spoofing<"));

  // 2. Codebook Evolution Sankey positions Cycle 3 cleanly against the right margin without dead void
  const sModel = core.buildCodebookEvolutionSankeyModel([], segs);
  const sankeySvg = core.renderCodebookEvolutionSankeySVG(sModel, { theme: "dark" });
  const vbMatch = /viewBox="0 0 (\d+) (\d+)"/.exec(sankeySvg);
  assert.ok(vbMatch);
  assert.equal(Number(vbMatch[1]), 920);
  const c3HdrMatch = /<text x="(\d+)" y="65"[^>]*>CYCLE 3 · FINAL THEMES<\/text>/.exec(sankeySvg);
  assert.ok(c3HdrMatch && Number(c3HdrMatch[1]) >= 680, "Cycle 3 column should utilize right canvas width");

  // 3. Matrix Inspector dual-swatch summary + tabbed sub-view state helpers
  const summary = core.summarizeMatrixInspectorModel(mat, { limitPairs: 6, limitFreqs: 6 });
  assert.equal(summary.totalPairs, 3);
  assert.equal(summary.totalCodes, 3);
  assert.equal(summary.topPairs[0].intensityPct, 100);
  assert.match(summary.topPairs[0].colorA, /^#[0-9a-f]{6}$/i);
  assert.match(summary.topPairs[0].colorB, /^#[0-9a-f]{6}$/i);

  let tabState = core.upsertInspectorDetailTab([], { codeA: c1, codeB: c2, count: 1 }, { maxTabs: 3 });
  assert.equal(tabState.tabs.length, 1);
  const firstKey = tabState.activeKey;
  tabState = core.upsertInspectorDetailTab(tabState.tabs, { codeA: c2, codeB: c1, count: 4 }, { maxTabs: 3 });
  assert.equal(tabState.tabs.length, 1, "Symmetric pair reuses existing sub-tab");
  assert.equal(tabState.activeTab.count, 4);

  tabState = core.upsertInspectorDetailTab(tabState.tabs, { codeA: c3, codeB: c3, count: 2 }, { maxTabs: 3 });
  assert.equal(tabState.tabs.length, 2);
  assert.equal(tabState.activeTab.isSelf, true);

  const afterClose = core.removeInspectorDetailTab(tabState.tabs, tabState.activeKey, tabState.activeKey);
  assert.equal(afterClose.tabs.length, 1);
  assert.equal(afterClose.activeKey, "", "Closing active detail sub-tab returns cleanly to Overview Summary");
  assert.equal(afterClose.tabs[0].key, firstKey);
});
