import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { carryOver, reproduces } from "./carry-over.mjs";
import { firstPassEntry, firstPassWikiPage, parseTosafotSection } from "./legacy/first-pass-20261113.mjs";

const row = (baseline, left, right) => ({ baseline, left, right, pitch: 10, kind: "rashi", top: baseline + 7, bottom: baseline - 5, tallFragments: [] });
const pdf = Buffer.from("%PDF-1.4 test");
const sha256 = createHash("sha256").update(pdf).digest("hex");
const saved = { classifierVersion: 2, page: { name: "makkos-2a", sha256, groups: { main: [row(900, 300, 400)], rashi: [row(800, 100, 200)], tosafot: [] }, matches: [] },
  unknownCategories: [], inferredAbsent: [], confirmedAbsent: ["tosafot"], tosafotEvidence: { runId: "earlier-run" } };

test("carry-over compares measured lines and category decisions, ignoring empty groups and evidence", () => {
  const same = structuredClone(saved);
  same.page.groups.other = [];
  same.tosafotEvidence = { runId: "build" };
  assert.equal(reproduces(same, saved), true);
  const moved = structuredClone(saved);
  moved.page.groups.rashi[0].right = 201;
  assert.equal(reproduces(moved, saved), false);
  const unknown = structuredClone(saved);
  unknown.confirmedAbsent = [];
  assert.equal(reproduces(unknown, saved), false);
  assert.equal(reproduces({ classifierVersion: 2 }, saved), false);
});

test("carry-over restores only differing sides, after checking the PDF fingerprint", async () => {
  const directory = await mkdtemp(join(tmpdir(), "carry-over-test-"));
  const work = join(directory, "shas-work");
  await mkdir(work);
  const failed = { classifierVersion: 2, unknownCategories: ["rashi", "tosafot"], lastClassificationError: "ambiguous leading fragment near main text" };
  await writeFile(join(work, "makkos.json"), JSON.stringify({ slug: "makkos", pages: { "2a": failed, "2b": structuredClone({ ...saved, page: { ...saved.page, name: "makkos-2b" } }) } }));
  const listFile = join(directory, "list.json");
  await writeFile(listFile, JSON.stringify({ sides: [
    { tractate: "makkos", amud: "2a", reason: "test", entry: saved },
    { tractate: "makkos", amud: "2b", reason: "test", entry: { ...saved, page: { ...saved.page, name: "makkos-2b" } } },
  ] }));
  const loadPdf = async () => ({ bytes: pdf });
  const report = await carryOver({ reportOnly: true, listFile, workDirectory: work, loadPdf });
  assert.deepEqual([report.carriedOver, report.reproduced], [["makkos 2a"], ["makkos 2b"]]);
  assert.equal(JSON.parse(await readFile(join(work, "makkos.json"))).pages["2a"].page, undefined);
  await carryOver({ listFile, workDirectory: work, loadPdf, writeExport: false });
  const restored = JSON.parse(await readFile(join(work, "makkos.json"))).pages["2a"];
  assert.equal(reproduces(restored, saved), true);
  assert.deepEqual(restored.carriedOver, { reason: "test", buildResult: { error: "ambiguous leading fragment near main text", lines: null } });
  await writeFile(join(work, "makkos.json"), JSON.stringify({ slug: "makkos", pages: { "2a": failed } }));
  await assert.rejects(carryOver({ listFile, workDirectory: work, loadPdf: async () => ({ bytes: Buffer.from("%PDF-other") }), writeExport: false }), /PDF differs/);
});

test("first pass keeps the Tosafot parser and missing-category rules of run shas-20261113", () => {
  assert.equal(parseTosafotSection("== רש\"י ==\nטקסט").status, "unknown");
  assert.equal(parseTosafotSection("== תוספות ==\n(אין תוספות לפרק זה)\n== הערות ==").status, "absent");
  assert.equal(parseTosafotSection("== תוספות ==\nד\"ה אמר רבי יוחנן וכו' והא דאמר").status, "present");
  const raw = { pageid: 1, revisions: [{ revid: 7, slots: { main: { content: "== תוספות ==\nד\"ה אמר רבי יוחנן וכו' והא דאמר" } } }] };
  assert.deepEqual(Object.keys(firstPassWikiPage("makkos", "מכות ב א", raw)), ["title", "pageid", "revision", "status", "text"]);
  assert.equal(firstPassWikiPage("sotah", "סוטה ב א", null).status, "unknown");
  const page = { sha256, groups: { main: [row(900, 300, 400)], rashi: [], tosafot: [] }, matches: [{ kind: "main" }, { kind: "tosafot" }] };
  const reference = { title: "מכות ב א", revision: 7, status: "present", text: "x" };
  const entry = firstPassEntry(2, "makkos", "2a", page, { rashi: "", tosafot: "x" }, reference, "shas-20261113");
  assert.deepEqual([entry.unknownCategories, entry.inferredAbsent, entry.confirmedAbsent], [["tosafot"], ["rashi"], []]);
  assert.equal(entry.tosafotEvidence.runId, "shas-20261113");
});
