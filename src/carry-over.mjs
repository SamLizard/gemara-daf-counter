// Last build step. A few published sides were classified by earlier versions of the code, and the committed code
// no longer gives the same lines for them. data/carried-over-sides.json keeps the published checkpoint of each of
// these sides. For each one, if the build already reproduced it, nothing changes; otherwise the saved checkpoint
// replaces the build result, after checking that the cached PDF is the same file.
// Removing a side from that file (after fixing the classifier) makes the build use its own measurement.
// Usage: node src/carry-over.mjs [--report]   (--report lists the differences without changing anything)
import { createHash } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { getCachedPdf } from "./pdf-cache.mjs";
import { tractates } from "./shas-catalog.mjs";
import { writeShasExport } from "./shas-export.mjs";

const defaultList = new URL("../data/carried-over-sides.json", import.meta.url);

const measuredLines = (entry) => entry?.page ? Object.fromEntries(Object.entries(entry.page.groups).filter(([, rows]) => rows.length)) : null;
const categories = (entry) => [entry?.unknownCategories || [], entry?.inferredAbsent || [], [...(entry?.confirmedAbsent || [])].sort(), entry?.excludedCategories || []];

// True when the build result has the same measured lines and the same category decisions as the saved side.
export function reproduces(entry, saved) {
  return isDeepStrictEqual(measuredLines(entry), measuredLines(saved)) && isDeepStrictEqual(categories(entry), categories(saved));
}

export async function carryOver({ reportOnly = false, listFile = defaultList, workDirectory = join("results", "shas-work"), loadPdf = getCachedPdf, writeExport = true } = {}) {
  let list = [];
  try {
    list = JSON.parse(await readFile(listFile, "utf8")).sides;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const summary = { listed: list.length, reproduced: [], carriedOver: [] };
  for (const [slug, sides] of Map.groupBy(list, (side) => side.tractate)) {
    const tractate = tractates.find((entry) => entry.slug === slug);
    if (!tractate) throw new Error(`Unknown tractate in the carry-over list: ${slug}`);
    const file = join(workDirectory, `${slug}.json`);
    const work = JSON.parse(await readFile(file, "utf8"));
    let changed = false;
    for (const side of sides) {
      const current = work.pages[side.amud];
      if (reproduces(current, side.entry)) {
        summary.reproduced.push(`${slug} ${side.amud}`);
        continue;
      }
      summary.carriedOver.push(`${slug} ${side.amud}`);
      if (reportOnly) continue;
      const { bytes } = await loadPdf(tractate, side.amud, { expectedHash: side.entry.page.sha256 });
      if (createHash("sha256").update(bytes).digest("hex") !== side.entry.page.sha256) throw new Error(`${slug} ${side.amud}: PDF differs from the carried-over measurement`);
      const buildResult = current ? {
        error: current.lastClassificationError || current.commentaryRetry?.error || current.overlapRetry?.error || null,
        lines: current.page ? Object.fromEntries(Object.entries(current.page.groups).map(([kind, rows]) => [kind, rows.length])) : null,
      } : null;
      work.pages[side.amud] = { ...structuredClone(side.entry), carriedOver: { reason: side.reason, buildResult } };
      changed = true;
    }
    if (changed) {
      await writeFile(`${file}.tmp`, JSON.stringify(work));
      await rename(`${file}.tmp`, file);
    }
  }
  return { ...summary, ...(reportOnly || !writeExport ? {} : { coverage: await writeShasExport() }) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await carryOver({ reportOnly: process.argv.includes("--report") });
  console.log(JSON.stringify({ ...result, reproduced: result.reproduced.length }, null, 2));
}
