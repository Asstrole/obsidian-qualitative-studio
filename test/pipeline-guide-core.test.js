"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../src/core/pipeline-guide-core.js");

test("pipeline-guide-core defines all 9 stages (L0 -> L5) with valid Dark/Light flow & logo SVGs", () => {
  assert.equal(core.PIPELINE_STAGES.length, 9);
  const ids = core.PIPELINE_STAGES.map((s) => s.id);
  assert.deepEqual(ids, ["l0", "l1", "l15", "l2", "l3", "l35", "l4", "l5-ai", "l5-fleet"]);

  for (const st of core.PIPELINE_STAGES) {
    assert.ok(st.shortLabel.includes("·"), `Expected shortLabel with dot separator: ${st.shortLabel}`);
    assert.ok(st.workflows.length >= 3);
    assert.equal(core.getPipelineStageById(st.id).id, st.id);
    assert.equal(core.getPipelineStageById(st.obsidianPluginId).id, st.id);
  }

  for (const theme of ["dark", "light"]) {
    const logo = core.renderPipelineHeaderBentoSVG(theme);
    assert.ok(logo.startsWith("<svg ") && logo.endsWith("</svg>"));
    assert.ok(!/NaN|undefined/.test(logo));
    const flow = core.renderPipelineFlowSVG("l15", theme);
    assert.ok(flow.startsWith("<svg ") && flow.endsWith("</svg>"));
    assert.ok(flow.includes('data-stage-id="l15"'));
    assert.ok(!/NaN|undefined/.test(flow));
  }
});
