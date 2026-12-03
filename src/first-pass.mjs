// Replays the first whole-Shas pass (run shas-20261113) with the frozen classifier of that run.
// Usage: node src/first-pass.mjs [--cached-pdfs-only] [--cached-wikisource-only] [--no-export] [tractate...]
// Resumable: pages already saved by this pass are skipped when the command is run again.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { classifierVersion, loadTexts, processPage } from "./legacy/classifier-20261113.mjs";
import { currentCodeTractates, firstPassEntry, firstPassProfile, firstPassRunId, firstPassWikiPage, pendingFirstPassEntry } from "./legacy/first-pass-20261113.mjs";
import { getCachedPdf } from "./pdf-cache.mjs";
import { amudim, amudIndex, tractates } from "./shas-catalog.mjs";
import { writeShasExport } from "./shas-export.mjs";
import { loadWikisourcePages, wikisourceTitle } from "./sotah-wikisource.mjs";

const args = process.argv.slice(2);
const cachedPdfsOnly = args.includes("--cached-pdfs-only");
const requested = args.filter((argument) => !argument.startsWith("--"));
for (const slug of requested) {
  if (!tractates.some((tractate) => tractate.slug === slug)) throw new Error(`Unknown tractate: ${slug}`);
  if (currentCodeTractates.includes(slug)) throw new Error(`${slug} is measured with the current classifier, not the first pass`);
}
const selected = tractates.filter((tractate) => !currentCodeTractates.includes(tractate.slug) && (!requested.length || requested.includes(tractate.slug)));
const workDirectory = join("results", "shas-work");
const wikiCache = join("results", "wikisource-cache");
await mkdir(workDirectory, { recursive: true });

async function save(work) {
  const target = join(workDirectory, `${work.slug}.json`);
  await writeFile(`${target}.tmp`, JSON.stringify(work));
  await rename(`${target}.tmp`, target);
}

let stop = false;
for (const tractate of selected) {
  const workFile = join(workDirectory, `${tractate.slug}.json`);
  let work;
  try {
    work = JSON.parse(await readFile(workFile, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    work = { slug: tractate.slug, pages: {} };
  }
  const todo = amudim(tractate).filter((amud) => !work.pages[amud] || work.pages[amud].tosafotEvidence?.state === "pending");
  if (!todo.length) continue;
  // Fills the shared cache with the current revisions; the first pass then reads the raw records with its own parser.
  await loadWikisourcePages(tractate, { cacheDirectory: wikiCache, requestDelay: 5000, cacheOnly: args.includes("--cached-wikisource-only") }).catch((error) => {
    if (!/unavailable in local cache/.test(error.message)) throw error;
  });
  let raw = {};
  try { raw = JSON.parse(await readFile(join(wikiCache, `${tractate.slug}.json`), "utf8")); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  const wikiPages = Object.fromEntries(amudim(tractate).map((amud) => {
    const title = wikisourceTitle(tractate, amud);
    return [amud, firstPassWikiPage(tractate.slug, title, raw[amud]?.title === title ? raw[amud] : null)];
  }));
  for (const amud of todo) work.pages[amud] = pendingFirstPassEntry(classifierVersion, wikiPages[amud], firstPassRunId);
  await save(work);
  const texts = await loadTexts(tractate, { works: ["Rashi"] });
  const definition = { ...tractate, ...firstPassProfile(tractate.slug) };
  for (let offset = 0; offset < todo.length && !stop; offset += 4) {
    const batch = todo.slice(offset, offset + 4);
    await Promise.all(batch.map(async (amud) => {
      try {
        const index = amudIndex(amud) - 4;
        const references = { rashi: texts.rashi[index + 2] || "", tosafot: wikiPages[amud].text };
        const { bytes } = await getCachedPdf(tractate, amud, { cacheOnly: cachedPdfsOnly });
        const page = await processPage(definition, index, references, bytes);
        work.pages[amud] = firstPassEntry(classifierVersion, tractate.slug, amud, page, references, wikiPages[amud], firstPassRunId);
      } catch (error) {
        if (/PDF HTTP (403|429|5\d\d)|PDF network error/.test(error.message)) {
          // Left pending so that running the command again resumes it.
          stop = true;
          console.error(`${tractate.slug} ${amud}: download stopped: ${error.message}`);
          return;
        }
        work.pages[amud].tosafotEvidence.state = "error";
        work.pages[amud].lastClassificationError = error.message;
      }
    }));
    await save(work);
    if ((offset + batch.length) % 40 < batch.length || offset + batch.length === todo.length) {
      console.log(`${tractate.slug}: ${offset + batch.length}/${todo.length} first-pass sides, ${Object.values(work.pages).filter((entry) => entry.tosafotEvidence?.state === "error").length} unresolved`);
    }
  }
  if (stop) break;
}
console.log(JSON.stringify({ firstPass: firstPassRunId, tractates: selected.length, stoppedForServer: stop, ...(args.includes("--no-export") ? {} : { coverage: await writeShasExport() }) }));
if (stop) process.exitCode = 2;
