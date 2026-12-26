"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const tx = require("../src/core/transcript-core.js");

test("parses WebVTT with NOTE blocks and <v Speaker> tags, and SRT timestamps", () => {
  const vtt = [
    "WEBVTT",
    "",
    "NOTE skip this header note",
    "",
    "00:00:01.250 --> 00:00:04.500",
    "<v Jordan>We kept checking the <b>seal</b> twice.</v>",
    "",
    "cue-2",
    "00:00:05.000 --> 00:00:08.000",
    "Sam: That made it feel real.",
  ].join("\n");
  const cuesVtt = tx.parseVttTranscript(vtt);
  assert.equal(cuesVtt.length, 2);
  assert.equal(cuesVtt[0].speaker, "Jordan");
  assert.equal(cuesVtt[0].text, "We kept checking the seal twice.");
  assert.equal(cuesVtt[0].startSec, 1.25);
  assert.equal(cuesVtt[1].speaker, "Sam");

  const srt = [
    "1",
    "00:01:02,300 --> 00:01:06,700",
    "Participant: Everything shifted overnight.",
  ].join("\n");
  const cuesSrt = tx.parseTranscriptAuto(srt, "srt");
  assert.equal(cuesSrt.length, 1);
  assert.equal(cuesSrt[0].startSec, 62.3);
  assert.equal(cuesSrt[0].speaker, "Participant");
});

test("round-trips Markdown transcripts and codes cues without duplication", () => {
  const cues = [
    { startSec: 10, endSec: 15, speaker: "Alex", text: "Provenance builds trust." },
    { startSec: 16, endSec: 21, speaker: "", text: "Digital copies confuse buyers." },
  ];
  const md = tx.transcriptCuesToMarkdown(cues, { title: "Session 1", mediaPath: "Audio/s1.mp3" });
  const parsed = tx.parseMarkdownTranscriptCues(md);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].speaker, "Alex");

  const coded1 = tx.appendCodeToTranscriptLine(md, parsed[0].lineNumber, "themes/trust");
  assert.ok(coded1.includes("==Provenance builds trust.== #themes/trust"));
  const coded2 = tx.appendCodeToTranscriptLine(coded1, parsed[0].lineNumber, "themes/trust");
  assert.equal(coded1, coded2);
});

test("downsamples waveform peaks, finds active cue, and emits valid dark/light SVG", () => {
  const fallback = tx.downsampleAudioPeaks(null, 80);
  assert.equal(fallback.length, 80);
  const real = tx.downsampleAudioPeaks(new Float32Array([0, 0.5, -1, 0.25, 0.5, 0]), 16);
  assert.equal(real.length, 16);
  assert.ok(real.every((v) => v >= 0 && v <= 1));

  const cues = [{ startSec: 5, endSec: 12, codes: ["a"], color: "#e879f9" }];
  assert.equal(tx.findActiveCueIndex(cues, 8), 0);
  assert.equal(tx.findActiveCueIndex(cues, 2), -1);

  for (const theme of ["dark", "light"]) {
    const svg = tx.renderWaveformSVG(fallback, { theme, durationSec: 30, currentTimeSec: 8, cues });
    assert.ok(svg.startsWith("<svg ") && svg.endsWith("</svg>"));
    assert.ok(svg.includes('viewBox="0 0 640 88"'));
    assert.ok(svg.includes('data-cue-index="0"'));
    assert.ok(!/NaN|undefined|\u{1F338}/u.test(svg));
  }
});

test("v1.3.0: buildDemoInterviewBundle emits valid RIFF WAVE PCM audio and 6 synced transcript cues", () => {
  const bundle = tx.buildDemoInterviewBundle();
  assert.equal(bundle.folder, "_QDA_Demo");
  assert.equal(bundle.cueCount, 6);
  assert.ok(bundle.wavBytes instanceof Uint8Array);
  assert.ok(bundle.wavBytes.length > 44);
  // Check RIFF....WAVE header
  const riff = String.fromCharCode(bundle.wavBytes[0], bundle.wavBytes[1], bundle.wavBytes[2], bundle.wavBytes[3]);
  const wave = String.fromCharCode(bundle.wavBytes[8], bundle.wavBytes[9], bundle.wavBytes[10], bundle.wavBytes[11]);
  assert.equal(riff, "RIFF");
  assert.equal(wave, "WAVE");

  const parsed = tx.parseMarkdownTranscriptCues(bundle.transcriptMarkdown);
  assert.equal(parsed.length, 6);
  assert.equal(parsed.filter((c) => c.codes.length > 0).length, 4);
  assert.equal(parsed.filter((c) => c.codes.length === 0).length, 2);
});
