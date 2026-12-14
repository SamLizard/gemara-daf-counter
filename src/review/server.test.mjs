import assert from "node:assert/strict";
import { readFile, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { startReview } from "./server.mjs";

const flagsFile = join("review", "flags.json");
const verdictsFile = join("review", "verdicts.json");

test("the review server lists sides, saves and deletes flags, and validates verdicts", async () => {
  const saved = await Promise.all([flagsFile, verdictsFile].map((file) => readFile(file, "utf8").catch(() => null)));
  const { server, url } = await startReview();
  try {
    const index = await (await fetch(`${url}api/index`)).json();
    assert.equal(index.sides.length, 5406);
    const post = async (path, payload) => fetch(`${url}${path}`, { method: "POST", body: JSON.stringify(payload) });
    assert.equal((await post("api/flags", { tractate: "makkos", amud: "1a", note: "x" })).status, 400);
    const flags = await (await post("api/flags", { tractate: "makkos", amud: "2a", note: "test", rect: { x: 1, y: 2, width: 3, height: 4 } })).json();
    const flag = flags.at(-1);
    assert.deepEqual([flag.note, flag.rect, flag.status], ["test", { x: 1, y: 2, width: 3, height: 4 }, "open"]);
    const remaining = await (await post("api/flags", { id: flag.id, tractate: "makkos", amud: "2a", delete: true })).json();
    assert.ok(!remaining.some((entry) => entry.id === flag.id));
    const verdicts = await (await post("api/verdicts", { tractate: "makkos", amud: "2a", set: "test-set", verdict: "after", comment: "c" })).json();
    assert.equal(verdicts["test-set"]["makkos:2a"].verdict, "after");
    assert.equal((await post("api/verdicts", { tractate: "makkos", amud: "2a", verdict: "after" })).status, 400);
    const cleared = await (await post("api/verdicts", { tractate: "makkos", amud: "2a", set: "test-set", verdict: "bogus" })).json();
    assert.equal(cleared["test-set"], undefined);
  } finally {
    server.close();
    for (const [position, file] of [flagsFile, verdictsFile].entries()) {
      if (saved[position] === null) await rm(file, { force: true });
      else await writeFile(file, saved[position]);
    }
  }
});

test("the page endpoint returns the image with before rows", { timeout: 300000 }, async () => {
  const { server, url } = await startReview();
  try {
    const page = await (await fetch(`${url}api/page?tractate=makkos&amud=2a`)).json();
    assert.ok(page.image.startsWith("data:image/png;base64,"));
    assert.ok(page.before.rashi.length > 0 && page.before.main.length > 0);
    assert.equal((await fetch(`${url}api/page?tractate=makkos&amud=1a`)).status, 404);
  } finally {
    server.close();
  }
});
