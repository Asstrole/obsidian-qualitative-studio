"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const qda = require("../src/core/qda-core.js");
const qdpx = require("../src/core/qdpx-core.js");

test("pure-JS ZIP writes valid CRC-32 archives and reads them back", () => {
  const bytes = qdpx.buildZipBytes([
    { name: "project.qde", data: "<Project/>" },
    { name: "sources/src_001.txt", data: "Hello world — UTF-8 check." },
  ]);
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  assert.equal(bytes[2], 0x03);
  assert.equal(bytes[3], 0x04);
  const zip = qdpx.readZipEntries(bytes);
  assert.equal(zip.entries.length, 2);
  assert.equal(new TextDecoder().decode(zip.byName.get("sources/src_001.txt").data), "Hello world — UTF-8 check.");
});

test("REFI-QDA .qdpx export -> import round-trip preserves hierarchy, exact offsets, memos, and zero Asstrole", () => {
  const segs = [
    {
      id: "s1",
      docPath: "Interviews/P01.md",
      docTitle: "P01",
      text: "The artifact felt authentic & grounded.",
      codes: ["themes/authenticity", "affect/awe"],
    },
    {
      id: "s2",
      docPath: "Interviews/P01.md",
      docTitle: "P01",
      text: "Digital copies triggered skepticism.",
      codes: ["themes/authenticity"],
    },
  ];
  const tree = qda.buildCodebookTree(segs, {
    "themes/authenticity": { color: "#E879F9", description: "Perceived genuineness" },
  });
  const memos = [
    { id: "m1", title: "Authenticity tension", body: "Note A & B.", sources: ["Interviews/P01.md"] },
  ];

  const arch = qdpx.exportQdpxArchive(
    {
      projectName: "Sample Study",
      codeTree: tree,
      segments: segs,
      documents: [{ path: "Interviews/P01.md" }],
      memos,
      creationDateTime: "2026-12-21T12:00:00.000Z",
    },
    { dateISO: "2026-12-21" }
  );

  assert.ok(arch.projectQde.includes(`xmlns="${qdpx.REFI_QDA_PROJECT_NS}"`));
  assert.equal(/asstrole/i.test(arch.projectQde), false);
  assert.equal(arch.stats.sourceCount, 1);
  assert.equal(arch.stats.selectionCount, 2);
  assert.equal(arch.stats.memoCount, 1);

  const imported = qdpx.importQdpxArchive(arch.bytes);
  assert.equal(imported.format, "project");
  assert.equal(imported.projectName, "Sample Study");
  assert.ok(imported.codes.some((c) => c.path === "themes/authenticity" && c.description === "Perceived genuineness"));
  assert.equal(imported.sources.length, 1);
  assert.equal(imported.sources[0].selections[0].text, "The artifact felt authentic & grounded.");
  assert.deepEqual(imported.sources[0].selections[0].codes, ["themes/authenticity", "affect/awe"]);
  assert.equal(imported.memos.length, 1);
  assert.equal(imported.memos[0].body, "Note A & B.");

  const mdBack = qdpx.reconstructCodedMarkdown(imported.sources[0]);
  assert.ok(mdBack.includes("==The artifact felt authentic & grounded.== #themes/authenticity #affect/awe"));

  // Standalone .qdc codebook round-trip
  const qdcXml = qdpx.exportQdcCodebookXml(tree);
  assert.ok(qdcXml.includes(`xmlns="${qdpx.REFI_QDA_CODEBOOK_NS}"`));
  const parsedQdc = qdpx.parseRefiQdaXml(qdcXml);
  assert.equal(parsedQdc.format, "codebook");
  assert.ok(parsedQdc.codes.some((c) => c.path === "themes/authenticity"));
});

test("v1.1.0: full-context <TextSource> preserves uncoded prose, Unicode codepoint offsets, and wikilink memo NoteRef", () => {
  const fullDocContent = [
    "---",
    "title: Interview P07",
    "---",
    "Introductory uncoded rapport paragraph with emoji 🧪 and CJK 現象学 context.",
    "",
    "Participant said ==provenance anchors digital aura== #themes/aura during inspection.",
    "",
    "Closing uncoded reflection paragraph.",
  ].join("\n");

  const segs = qda.extractCodedSegmentsFromMarkdown(fullDocContent, {
    docPath: "Interviews/Interview_P07.md",
    docTitle: "Interview P07",
  });
  assert.equal(segs.length, 1);
  const tree = qda.buildCodebookTree(segs, {});
  const memos = [
    {
      id: "m-aura",
      title: "Aura Memo",
      body: "Cross-check emoji codepoint alignment.",
      sources: ["[[Interview_P07]]"],
    },
  ];

  const arch = qdpx.exportQdpxArchive({
    projectName: "Unicode Full Context Study",
    codeTree: tree,
    segments: segs,
    documents: [{ path: "Interviews/Interview_P07.md", content: fullDocContent }],
    memos,
    creationDateTime: "2026-12-21T18:00:00.000Z",
  });

  // Verify NoteRef linked via [[Interview_P07]] basename resolution
  assert.match(arch.projectQde, /<NoteRef targetGUID="/);

  const imported = qdpx.importQdpxArchive(arch.bytes);
  assert.equal(imported.sources.length, 1);
  const src0 = imported.sources[0];
  assert.match(src0.plainText, /Introductory uncoded rapport paragraph with emoji 🧪 and CJK 現象学 context\./);
  assert.match(src0.plainText, /Closing uncoded reflection paragraph\./);
  assert.equal(src0.selections.length, 1);
  assert.equal(src0.selections[0].text, "provenance anchors digital aura");
});

test("W2-FA-26: qdpx-core ZIP/DEFLATE reader rejects ZIP-Slip, overlapping localOff, >4096 entries, bad stored nlen, and high-ratio ZIP bombs", () => {
  const zlib = require("node:zlib");

  function makeCustomZip(entries) {
    const locals = [];
    const centrals = [];
    let offset = 0;
    for (const ent of entries) {
      const nameBytes = Buffer.from(ent.name, "utf8");
      const compData = Buffer.from(ent.compData);
      const method = ent.method || 0;
      const uncompSize = ent.uncompSize != null ? ent.uncompSize : compData.length;
      const crc = ent.crc != null ? ent.crc : qdpx.crc32(ent.rawData != null ? ent.rawData : compData);
      const localOff = ent.overrideLocalOff != null ? ent.overrideLocalOff : offset;
      if (ent.overrideLocalOff == null) {
        const lh = Buffer.alloc(30);
        lh.writeUInt32LE(0x04034b50, 0);
        lh.writeUInt16LE(20, 4);
        lh.writeUInt16LE(method, 8);
        lh.writeUInt32LE(crc, 14);
        lh.writeUInt32LE(compData.length, 18);
        lh.writeUInt32LE(uncompSize, 22);
        lh.writeUInt16LE(nameBytes.length, 26);
        locals.push(lh, nameBytes, compData);
        offset += lh.length + nameBytes.length + compData.length;
      }
      const ch = Buffer.alloc(46);
      ch.writeUInt32LE(0x02014b50, 0);
      ch.writeUInt16LE(20, 4);
      ch.writeUInt16LE(20, 6);
      ch.writeUInt16LE(method, 10);
      ch.writeUInt32LE(crc, 16);
      ch.writeUInt32LE(compData.length, 20);
      ch.writeUInt32LE(uncompSize, 24);
      ch.writeUInt16LE(nameBytes.length, 28);
      ch.writeUInt32LE(localOff, 42);
      centrals.push(ch, nameBytes);
    }
    const cdBuf = Buffer.concat(centrals);
    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(entries.length, 8);
    eocd.writeUInt16LE(entries.length, 10);
    eocd.writeUInt32LE(cdBuf.length, 12);
    eocd.writeUInt32LE(offset, 16);
    return new Uint8Array(Buffer.concat([...locals, cdBuf, eocd]));
  }

  // 1. ZIP-Slip names rejected
  for (const badName of ["../escape.txt", "sources/../../evil.xml", "/etc/passwd", "C:\\Windows\\win.ini", "bad\u0000name.txt"]) {
    const z = makeCustomZip([{ name: badName, compData: Buffer.from("x") }]);
    assert.throws(() => qdpx.readZipEntries(z), /Unsafe ZIP\/QDPX entry name/, `Must reject ${badName}`);
  }

  // 2. Overlapping localOff entries rejected
  const overlapZip = makeCustomZip([
    { name: "a.txt", compData: Buffer.from("hello") },
    { name: "b.txt", compData: Buffer.from("hello"), overrideLocalOff: 0 },
  ]);
  assert.throws(() => qdpx.readZipEntries(overlapZip), /Overlapping ZIP local header/);

  // 3. > 4096 entries rejected
  const eocdTooMany = Buffer.alloc(22);
  eocdTooMany.writeUInt32LE(0x06054b50, 0);
  eocdTooMany.writeUInt16LE(4097, 8);
  eocdTooMany.writeUInt16LE(4097, 10);
  assert.throws(() => qdpx.readZipEntries(new Uint8Array(eocdTooMany)), /maximum entry limit/);

  // 4. Stored DEFLATE block with invalid nlen rejected
  const badStoredDeflate = Buffer.from([0x01, 0x05, 0x00, 0x00, 0x00, 65, 66, 67, 68, 69]);
  const badStoredZip = makeCustomZip([{ name: "bad.txt", method: 8, compData: badStoredDeflate, uncompSize: 5 }]);
  assert.throws(() => qdpx.readZipEntries(badStoredZip), /nlen mismatch/);

  // 5. High expansion-ratio DEFLATE bomb (>1 MiB, >100x ratio) rejected even if uncompSize spoofed small
  const twoMbZeros = Buffer.alloc(2 * 1024 * 1024, 0);
  const deflatedBomb = zlib.deflateRawSync(twoMbZeros);
  const bombZip = makeCustomZip([{ name: "bomb.xml", method: 8, compData: deflatedBomb, uncompSize: 100 }]);
  assert.throws(() => qdpx.readZipEntries(bombZip), /compression ratio safety limit/);
});
