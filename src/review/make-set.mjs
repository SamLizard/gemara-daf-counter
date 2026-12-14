// Writes a review set: the sides that differ between two runs, plus a random sample to check by eye.
// The review page lists each set separately, so one fix can be judged on its own.
// Usage: node src/review/make-set.mjs --id=ID --title="..." --description="..." --after=DIR [--before=DIR] [--sample=6]
// --before defaults to the published data. The sample is drawn from sides whose rows changed; sides that differ only
// because the tractate's fitted rectangle moved are listed but not sampled.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { compareRuns } from "./compare-runs.mjs";

const option = (name, fallback) => process.argv.find((argument) => argument.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const id = option("id");
if (!/^[a-z0-9-]+$/.test(id || "")) throw new Error("--id must be lowercase letters, digits and dashes");
const before = option("before", null);
const after = option("after");
if (!after) throw new Error("--after is required");
const report = await compareRuns({ afterDirectory: after, beforeDirectory: before });
const sampleSize = Number(option("sample", 6));

// Random sample spread over tractates and over a/b sides, so one tractate does not fill it.
const rowsChanged = (change) => change.rows.added || change.rows.removed || Object.keys(change.rows.moved).length || change.before.status !== change.after.status;
const pool = report.changes.filter(rowsChanged);
const shuffled = [...pool].sort(() => Math.random() - 0.5);
const sample = [];
for (const change of shuffled) {
  if (sample.length >= sampleSize) break;
  const sameTractate = sample.filter((entry) => entry.tractate === change.tractate).length;
  if (sameTractate < Math.ceil(sampleSize / new Set(pool.map((entry) => entry.tractate)).size)) sample.push(change);
}
for (const change of shuffled) if (sample.length < sampleSize && !sample.includes(change)) sample.push(change);

const relativeTo = (directory) => directory && relative(resolve("."), resolve(directory)).replaceAll("\\", "/");
const set = {
  id, title: option("title", id), description: option("description", ""),
  beforeDirectory: relativeTo(before), afterDirectory: relativeTo(after),
  generatedAt: report.generatedAt, compared: report.compared,
  sample: sample.map((change) => `${change.tractate}:${change.amud}`),
  changes: report.changes,
};
await mkdir(join("results", "review", "sets"), { recursive: true });
await writeFile(join("results", "review", "sets", `${id}.json`), JSON.stringify(set, null, 1));
console.log(`${id}: ${report.changes.length} of ${report.compared} sides differ, ${pool.length} with row changes; sample ${set.sample.join(" ")}`);
