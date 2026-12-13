import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { historyRuns, historySides } from "./legacy/history-plan.mjs";
import { amudim, tractates } from "./shas-catalog.mjs";

const snapshots = new URL("./legacy/snapshots/", import.meta.url);

test("history plan lists 46 distinct catalog sides and only known runs", () => {
  assert.equal(historySides.length, 46);
  assert.equal(new Set(historySides.map((side) => `${side.tractate} ${side.amud}`)).size, 46);
  for (const side of historySides) {
    assert.ok(amudim(tractates.find((tractate) => tractate.slug === side.tractate)).includes(side.amud), `${side.tractate} ${side.amud}`);
    for (const runId of side.runs) assert.ok(historyRuns[runId], runId);
  }
});

test("every code snapshot used by the history is complete and unchanged", async () => {
  const manifest = JSON.parse(await readFile(new URL("manifest.json", snapshots), "utf8"));
  const used = new Set(["commit-9f6a8f6", "commit-c778a44", ...Object.values(historyRuns).map((run) => run.snapshot)]);
  for (const id of used) {
    assert.ok(manifest[id], id);
    assert.ok(manifest[id].files["measure-shas.mjs"], `${id} runner`);
    for (const [name, sha256] of Object.entries(manifest[id].files)) {
      const text = await readFile(new URL(`${id}/${name}`, snapshots), "utf8");
      assert.equal(createHash("sha256").update(text).digest("hex"), sha256, `${id}/${name}`);
      for (const [, imported] of text.matchAll(/(?:from|import\()\s*["']\.\/([\w.-]+\.mjs)["']/g)) assert.ok(manifest[id].files[imported], `${id}/${name} imports ${imported}`);
    }
  }
});
