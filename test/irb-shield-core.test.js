"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const irb = require("../src/core/irb-shield-core.js");

test("Wave D1: IRB Shield detects titled names, sites, emails & phones and scrubs deterministically with receipt", () => {
  const sample =
    "Dr. Elena Cruz (elena.cruz@example.org, 555-234-8910) interviewed staff at St. Jude Gallery about provenance.";
  const cands = irb.detectCandidateEntities(sample, null);
  assert.ok(cands.some((c) => c.real === "Dr. Elena Cruz" && c.category === "person"));
  assert.ok(cands.some((c) => c.real === "St. Jude Gallery" && c.category === "site"));
  assert.ok(cands.some((c) => c.real === "elena.cruz@example.org" && c.category === "email"));
  assert.ok(cands.some((c) => c.real === "555-234-8910" && c.category === "phone"));

  let store = irb.normalizePseudonymStore({ enabled: true });
  for (const c of cands) {
    store = irb.upsertMapping(store, c.real, c.suggestedPseudonym, c.category);
  }
  const res = irb.scrubTextWithShield(sample, store);
  assert.equal(res.scrubbed, true);
  assert.equal(res.replacements, 4);
  assert.doesNotMatch(res.text, /Elena Cruz|St\. Jude Gallery|example\.org|555-234-8910/i);
  assert.match(res.text, /\[P01\]/);
  assert.match(res.text, /\[Site-A\]/);
  assert.equal(res.receipt.schema, "aporia-irb-receipt-v1");
  assert.equal(res.receipt.replacementCount, 4);
  // Receipt itself must contain zero raw PII
  assert.doesNotMatch(JSON.stringify(res.receipt), /Elena|Jude|stjude/i);

  // Reversible local-only Reading View peek restores original text cleanly
  const peeked = irb.unscrubTextForLocalPeek(res.text, store);
  assert.equal(peeked, sample);
});

test("Wave D1: isIrbKeyPath hard-blocks _IRB_Key_Local_Only and pseudonyms.json across OS path styles", () => {
  assert.equal(irb.isIrbKeyPath("_IRB_Key_Local_Only/pseudonyms.json"), true);
  assert.equal(irb.isIrbKeyPath("sub\\_irb_key_local_only\\keys.json"), true);
  assert.equal(irb.isIrbKeyPath("notes/Interview_01.md"), false);
});

test("W2-FA-03: IRB Shield normalizes NFD/NFC, matches wrapped whitespace, enforces Unicode boundaries, detects international names/sites, and handles case-fold fallback", () => {
  // 1. NFD input matches NFC store entry (and vice versa)
  let store = irb.normalizePseudonymStore({
    enabled: true,
    entries: [
      { real: "José García", pseudonym: "[P01]", category: "person" },
      { real: "Dr. Jane Doe", pseudonym: "[P02]", category: "person" },
      { real: "Al", pseudonym: "[P03]", category: "person" },
      { real: "Art", pseudonym: "[P04]", category: "person" },
      { real: "Pat", pseudonym: "[P05]", category: "person" },
      { real: "Sam", pseudonym: "[P06]", category: "person" },
    ],
  });
  const nfdText = "Jose\u0301 Garci\u0301a met Dr. Jane\nDoe and Dr. Jane   Doe.";
  const nfdRes = irb.scrubTextWithShield(nfdText, store);
  assert.equal(nfdRes.scrubbed, true);
  assert.equal(nfdRes.replacements, 3);
  assert.equal(nfdRes.text, "[P01] met [P02] and [P02].");

  // NFD stored entry matches NFC input
  const nfdStore = irb.normalizePseudonymStore({
    enabled: true,
    entries: [{ real: "Jose\u0301 Garci\u0301a", pseudonym: "[P09]", category: "person" }],
  });
  const nfcRes = irb.scrubTextWithShield("Interview with José García.", nfdStore);
  assert.equal(nfcRes.text, "Interview with [P09].");

  // 2. Unicode word boundary protection: 2-3 char names never mangle inside words
  const boundaryInput = "Also editorial analysis of participant patterns; Al, Art, and Pat spoke.";
  const boundaryRes = irb.scrubTextWithShield(boundaryInput, store);
  assert.equal(
    boundaryRes.text,
    "Also editorial analysis of participant patterns; [P03], [P04], and [P05] spoke."
  );
  assert.equal(boundaryRes.replacements, 3);

  // 3. Unicode case-fold fallback (long s \u017F matches 's' under /iu) never slips through unredacted
  const caseFoldRes = irb.scrubTextWithShield("Spoke with \u017Fam yesterday.", store);
  assert.equal(caseFoldRes.text, "Spoke with [P06] yesterday.");
  assert.equal(caseFoldRes.replacements, 1);

  // 4. International titled names, single surnames, hyphens/apostrophes, and accented sites
  const intlSample =
    "Dr. Smith consulted Dr. María Gómez-Pérez and Mr. Sean O'Connor at São Paulo Museum.";
  const cands = irb.detectCandidateEntities(intlSample, null);
  const reals = cands.map((c) => c.real);
  assert.ok(reals.includes("Dr. Smith"), "should detect single surname Dr. Smith: " + reals.join(", "));
  assert.ok(reals.includes("Dr. María Gómez-Pérez"), "should detect accented/hyphenated name: " + reals.join(", "));
  assert.ok(reals.includes("Mr. Sean O'Connor"), "should detect apostrophe surname: " + reals.join(", "));
  assert.ok(reals.includes("São Paulo Museum"), "should detect accented institution: " + reals.join(", "));
});

test("W3-RG-01: IRB Shield rejects __proto__/constructor/prototype keys pre-fold and trims underscore-padded keys cleanly", () => {
  const poisoned = JSON.parse('{"enabled":true,"mappings":{"__proto__":"BAD","constructor":"BAD2","prototype":"BAD3","___":"BAD4"}}');
  const norm = irb.normalizePseudonymStore(poisoned);
  assert.equal(norm.entries.length, 0);
  const res = irb.scrubTextWithShield("Evaluating proto-model constructor prototype behavior.", norm);
  assert.equal(res.scrubbed, false);
  assert.equal(res.text, "Evaluating proto-model constructor prototype behavior.");

  const afterUpsert = irb.upsertMapping(norm, "__proto__", "[P99]", "person");
  assert.equal(afterUpsert.entries.length, 0);

  const paddedStore = irb.upsertMapping(norm, "_Jane_Doe_", "[P01]", "person");
  assert.equal(paddedStore.entries.length, 1);
  const paddedRes = irb.scrubTextWithShield("Notes from Jane Doe.", paddedStore);
  assert.equal(paddedRes.text, "Notes from [P01].");
});
