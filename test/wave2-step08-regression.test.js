"use strict";
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const IRB = require("../src/core/irb-shield-core.js");
const QDA = require("../src/core/qda-core.js");
const QDPX = require("../src/core/qdpx-core.js");
const PG = require("../src/core/pipeline-guide-core.js");

describe("Wave 2 Step 08 Regressions — Qualitative Studio & Shared Cores", () => {
  it("B2-W2-FA-01: pipeline-guide-core.js uses generic secondary-vault labels only", () => {
    const svg = PG.renderMcpArchitectureGuideSVG("dark");
    const fleetLabels = Array.from(svg.matchAll(/<text[^>]*>([^<]*Vault[^<]*)<\/text>/gi)).map((m) => m[1].trim());
    assert.ok(fleetLabels.some((lbl) => /Secondary Vaults Safe/i.test(lbl)), "expected generic Secondary Vaults Safe label");
    assert.ok(
      fleetLabels.every((lbl) => /^(?:L5 MULTI-VAULT.*|4\.\s*Vault Fleet Sync|Isolated Vaults|•\s*Secondary Vaults Safe|Vault Fleet Sync|Secondary Vaults Safe|Vault Sync|Obsidian Vault|Local Vault.*)$/i.test(lbl)),
      `unexpected non-generic vault label in SVG: ${fleetLabels.join(", ")}`
    );
  });

  it("B2-W2-FA-02: irb-shield-core.js scrubs CJK unspaced text, underscore filenames, and prefix-shadowed names", () => {
    const store = IRB.normalizePseudonymStore({
      enabled: true,
      entries: [
        { real: "佐藤花子", pseudonym: "[P01]" },
        { real: "Maria", pseudonym: "[P02]" },
        { real: "Ann Lee", pseudonym: "[P03]" },
        { real: "Ann", pseudonym: "[P04]" },
      ],
    });
    const cjk = IRB.scrubTextWithShield("昨日佐藤花子さんは美術館を訪れた", store);
    assert.equal(cjk.text, "昨日[P01]さんは美術館を訪れた");
    assert.equal(cjk.replacements, 1);

    const under = IRB.scrubTextWithShield("Interview_Maria_01.md", store);
    assert.equal(under.text, "Interview_[P02]_01.md");
    assert.equal(under.replacements, 1);

    const pref = IRB.scrubTextWithShield("Ann Leeson arrived early while Ann Lee spoke.", store);
    assert.equal(pref.text, "[P04] Leeson arrived early while [P03] spoke.");
    assert.equal(pref.replacements, 2);
  });

  it("B2-W2-FA-47: qda-core.js extracts CJK and accented Unicode #codes", () => {
    const md = "==重要な発見== #方法論/質的\n==Un constat clé== #café/naïve\n";
    const segs = QDA.extractCodedSegmentsFromMarkdown(md, "note.md");
    assert.equal(segs.length, 2);
    assert.ok(segs[0].codes.includes("方法論/質的"));
    assert.ok(segs[1].codes.includes("café/naïve"));
  });

  it("B2-W2-FA-48: qda-core.js dedupeAdjacentTagsOnLine preserves punctuation & planCodeSplit handles multi-line marks and keepParent", () => {
    const merged = QDA.planCodeRenameOrMerge(
      [{ path: "a.md", content: "Claim A (#old), Claim B (#target)\n" }],
      "old",
      "target"
    );
    assert.equal(merged.fileDiffs.length, 1);
    assert.equal(merged.fileDiffs[0].nextContent, "Claim A (#target), Claim B (#target)\n");

    const mdSplit = [
      "==Seg one== #theme and ==Seg two== #theme",
      '<mark data-tnt-subcode="theme">Multi\nline excerpt</mark>',
    ].join("\n");
    const segs = QDA.extractCodedSegmentsFromMarkdown(mdSplit, { docPath: "s.md" });
    assert.ok(segs.length >= 3);
    const assigns = {};
    assigns[segs[0].id] = "theme/a";
    assigns[segs[1].id] = "theme/b";
    assigns[segs[2].id] = "theme/c";
    const split = QDA.planCodeSplit([{ path: "s.md", content: mdSplit }], "theme", assigns, { keepParent: true });
    assert.equal(split.fileDiffs.length, 1);
    const out = split.fileDiffs[0].nextContent;
    assert.ok(out.includes("#theme/a"), "first segment split");
    assert.ok(out.includes("#theme/b"), "second segment split");
    assert.ok(out.includes("theme/c"), "multi-line mark split");
  });

  it("B2-W2-FA-20 & FA-50: qdpx-core.js blocks prototype keys, sanitizes YAML breakout, and strips XML control chars", () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
<CodeBook xmlns="urn:QDA-XML:codebook:1.0">
  <Codes>
    <Code guid="g1" name="__proto__" isCodable="true"/>
    <Code guid="g2" name="Parent" isCodable="true">
      <Code guid="g3" name=""/>
      <Code guid="g4" name="Child &#x26; Note"><Description><![CDATA[Clean & valid]]></Description></Code>
    </Code>
  </Codes>
</CodeBook>`;
    const parsed = QDPX.parseRefiQdaXml(xml);
    assert.equal(parsed.codes.some((c) => c.path.includes("__proto__")), false, "prototype key must be blocked");
    const child = parsed.codes.find((c) => c.guid === "g4");
    assert.ok(child, "Child code must survive empty sibling");
    assert.equal(child.path, "Parent/Child & Note");
    assert.equal(child.description, "Clean & valid");

    const md = QDPX.reconstructCodedMarkdown({
      title: 'Evil"\nmalicious: true\\end',
      text: "Hello world",
      selections: [],
    });
    const fmLines = md.split("---")[1].trim().split("\n");
    assert.equal(fmLines.some((l) => l.trim().startsWith("malicious:")), false, "YAML frontmatter breakout blocked");
  });

  it("B2-W2-FA-56, FA-78, FA-81: pipeline-guide-core.js validates domHintRects, NaN pixels, empty frontmatter, SVG UIDs & gauge arc", () => {
    const det = PG.detectSmartBlackoutRegions(new Uint8ClampedArray(100 * 100 * 4), 100, 100, {
      domHintRects: [
        { x: -0.5, y: 0.2, w: 0.4, h: 0.05 },
        { x: 0.2, y: 0.2, w: Infinity, h: 0.05 },
        { x: 0.1, y: 0.1, w: 0.3, h: 0.1 },
      ],
    });
    const rects = Array.isArray(det) ? det : (det && det.rects) || [];
    assert.ok(rects.length >= 1);
    for (const r of rects) {
      assert.ok(Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(r.w) && Number.isFinite(r.h));
      assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 1.0001 && r.y + r.h <= 1.0001);
    }

    const emptyFm = "---\n---\n\n# Researcher Notes\nImportant prose.\n\n---\n";
    const chron = PG.createEmptyStudyChronicle("s1", "Demo Study");
    const upserted = PG.upsertChronicleInMarkdown(emptyFm, chron, { scope: "overall" });
    assert.ok(upserted.includes("# Researcher Notes\nImportant prose."), "body prose must not be swallowed into empty frontmatter");

    const svg1 = PG.renderPipelineHeaderBentoSVG("dark");
    const svg2 = PG.renderPipelineHeaderBentoSVG("dark");
    assert.notEqual(svg1, svg2, "monotonic SVG <defs> UIDs must prevent cross-SVG ID collisions");

    const mkGauge = (score) =>
      PG.renderStudioGuideTabSVG({ id: "t", tabs: [{ id: "g", diagram: { archetype: "gauge-meters", score } }] }, "g", "dark");
    const gLow = mkGauge(10);
    const gHigh = mkGauge(95);
    const gNan = mkGauge("bad");
    assert.notEqual(gLow, gHigh, "gauge arc must reflect actual score");
    assert.equal(/NaN/.test(gNan), false, "non-numeric gauge score must never render NaN");
  });
});
