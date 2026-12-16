// Lists every side whose measurement differs between the published run ("before": results/shas-work and
// data/shas-metrics.json) and a current-classifier run ("after", see current-run.mjs), with a first automatic category.
// Usage: node src/review/compare-runs.mjs [--after=DIR] [--out=FILE]
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { readShasData } from "../shas-export.mjs";

const kinds = ["main", "rashi", "tosafot", "other"];
const round = (value) => Math.round(value * 10) / 10;
const rowKey = (row) => `${round(row.baseline)}|${round(row.left)}|${round(row.right)}`;

// Rows are compared by position: a row present on both sides with another kind was reassigned.
export function rowChanges(beforeGroups = {}, afterGroups = {}) {
  const index = (groups) => new Map(kinds.flatMap((kind) => (groups[kind] || []).map((row) => [rowKey(row), { kind, row }])));
  const before = index(beforeGroups);
  const after = index(afterGroups);
  const moved = {};
  let added = 0, removed = 0;
  for (const [key, { kind }] of before) {
    const other = after.get(key);
    if (!other) removed++;
    else if (other.kind !== kind) moved[`${kind}->${other.kind}`] = (moved[`${kind}->${other.kind}`] || 0) + 1;
  }
  for (const key of after.keys()) if (!before.has(key)) added++;
  return { moved, added, removed };
}

export function categorize(before, after) {
  const measured = (page) => page?.status === "measured" && !page.lastClassificationError;
  if (measured(before) && !measured(after)) return "after-failed";
  if (!measured(before) && measured(after)) return "after-resolved";
  const delta = Object.fromEntries(kinds.map((kind) => [kind, (after?.fractions?.[kind] ?? 0) - (before?.fractions?.[kind] ?? 0)]));
  // Named after the text whose fraction changes most, so a large Tosafot change is not listed as a Gemara change.
  const [kind, value] = Object.entries(delta).reduce((best, entry) => Math.abs(entry[1]) > Math.abs(best[1]) ? entry : best);
  return `${kind === "main" ? "main" : "commentary"}-${Math.abs(value) > 0.02 ? "large" : "small"}`;
}

const sameValues = (first, second) => JSON.stringify(first?.fractions) === JSON.stringify(second?.fractions)
  && first?.status === second?.status && JSON.stringify(first?.unknownCategories) === JSON.stringify(second?.unknownCategories)
  && JSON.stringify(first?.otherCommentary?.fraction ?? null) === JSON.stringify(second?.otherCommentary?.fraction ?? null);

// Without beforeDirectory, "before" is the published data (data/shas-metrics.json and results/shas-work).
export async function compareRuns({ afterDirectory = join("results", "review", "current", "results"), beforeDirectory = null } = {}) {
  const beforeMetrics = JSON.parse(await readFile(beforeDirectory ? join(beforeDirectory, "shas-metrics.json") : join("data", "shas-metrics.json"), "utf8"));
  const afterMetrics = JSON.parse(await readFile(join(afterDirectory, "shas-metrics.json"), "utf8"));
  const beforeWork = await readShasData(beforeDirectory ? { resultsDirectory: beforeDirectory } : undefined);
  const afterWork = await readShasData({ resultsDirectory: afterDirectory });
  const changes = [];
  let compared = 0;
  for (const book of beforeMetrics.tractates) {
    if (!afterWork[book.id]) continue;
    const afterBook = afterMetrics.tractates.find((candidate) => candidate.id === book.id);
    for (const before of book.pages) {
      const after = afterBook?.pages.find((page) => page.amud === before.amud);
      compared++;
      if (sameValues(before, after)) continue;
      const otherFraction = (page) => page?.otherCommentary?.fraction ?? null;
      changes.push({
        tractate: book.id, title: book.title, amud: before.amud,
        category: categorize(before, after),
        before: { status: before.status, fractions: { ...before.fractions, other: otherFraction(before) }, unknownCategories: before.unknownCategories, error: before.lastClassificationError || null },
        after: { status: after?.status ?? "missing", fractions: { ...after?.fractions, other: otherFraction(after) }, unknownCategories: after?.unknownCategories ?? null, error: after?.lastClassificationError || after?.reason || null },
        rows: rowChanges(beforeWork[book.id]?.[before.amud]?.page?.groups, afterWork[book.id]?.[before.amud]?.page?.groups),
      });
    }
  }
  return { generatedAt: new Date().toISOString(), beforeDirectory, afterDirectory, compared, changes };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const option = (name, fallback) => process.argv.find((argument) => argument.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
  const out = option("out", join("results", "review", "changes.json"));
  const report = await compareRuns({ afterDirectory: option("after", undefined) });
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, JSON.stringify(report, null, 1));
  const counts = Object.groupBy(report.changes, (change) => change.category);
  console.log(`${report.changes.length} of ${report.compared} sides differ:`, Object.fromEntries(Object.entries(counts).map(([key, list]) => [key, list.length])));
  for (const change of report.changes) console.log(`${change.tractate} ${change.amud} ${change.category} moved=${JSON.stringify(change.rows.moved)} +${change.rows.added} -${change.rows.removed}`);
}
