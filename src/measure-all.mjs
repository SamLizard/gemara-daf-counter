// Measures tractates from scratch with the current classifier, one sandbox per tractate (measure-shas reads every work file
// of its folder, so parallel tractates never share one). Sandboxes share the PDF and Wikisource caches of results/.
// The merged result is <out>/results/shas-work/*.json and <out>/results/shas-metrics.json.
// Used by build.mjs (the published data) and review/current-run.mjs (candidate runs for the review page).
import { spawn } from "node:child_process";
import { copyFile, mkdir, readdir, rm, stat, symlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { amudim, tractates } from "./shas-catalog.mjs";

const measure = fileURLToPath(new URL("./measure-shas.mjs", import.meta.url));
const shared = ["pdf-cache", "wikisource-cache", "sefaria-cache"];
// Tractates whose Wikisource absence rechecks do not apply (their references come from elsewhere or have no Tosafot page).
const noAbsenceRecheck = ["shekalim", "nedarim", "horayos", "kereisos", "kinim", "tamid", "middos"];

async function exists(path) {
  try { await stat(path); return true; } catch { return false; }
}
async function sandbox(directory) {
  await mkdir(join(directory, "results", "shas-work"), { recursive: true });
  for (const cache of shared) {
    const target = resolve("results", cache);
    if (!(await exists(target))) await mkdir(target, { recursive: true });
    if (!(await exists(join(directory, "results", cache)))) await symlink(target, join(directory, "results", cache), "junction");
  }
}
function run(cwd, script, scriptArgs, label, { quiet = true } = {}) {
  return new Promise((done) => {
    const child = spawn(process.execPath, [script, ...scriptArgs], { cwd, stdio: ["ignore", quiet ? "pipe" : "inherit", quiet ? "pipe" : "inherit"] });
    let tail = "";
    const keep = (chunk) => { tail = (tail + chunk).slice(-4000); };
    child.stdout?.on("data", keep);
    child.stderr?.on("data", keep);
    child.on("exit", (code) => { if (code) console.error(`${label} exited ${code}:\n${tail}`); done(code); });
  });
}

// resume: keep the sides a stopped run already measured (same run ID); otherwise every selected tractate starts over.
export async function measureAll({ out, slugs = [], jobs = 1, resume = false, cachedPdfsOnly = false, cachedWikisourceOnly = false, runId = "measure-all" }) {
  for (const slug of slugs) if (!tractates.some((tractate) => tractate.slug === slug)) throw new Error(`Unknown tractate: ${slug}`);
  const selected = tractates.filter((tractate) => !slugs.length || slugs.includes(tractate.slug));
  const queue = [...selected];
  const failed = [];
  const started = Date.now();
  let finished = 0;
  async function worker() {
    for (let tractate = queue.shift(); tractate; tractate = queue.shift()) {
      const directory = join(out, "tractates", tractate.slug);
      await sandbox(directory);
      if (!resume) await rm(join(directory, "results", "shas-work", `${tractate.slug}.json`), { force: true });
      // Wikisource has no usable page for most Shekalim sides, so they are never cached: Shekalim always asks for them.
      const wiki = cachedWikisourceOnly && tractate.slug !== "shekalim" ? ["--cached-wikisource-only"] : [];
      const code = await run(directory, measure, ["--wikisource", ...(cachedPdfsOnly ? ["--cached-pdfs-only"] : []), ...wiki, `--run-id=${runId}`, tractate.slug], tractate.slug);
      if (code) failed.push(tractate.slug);
      finished++;
      console.log(`${tractate.slug}: ${code ? `failed (${code})` : "done"} (${amudim(tractate).length} sides, ${finished}/${selected.length}, ${Math.round((Date.now() - started) / 1000)} s)`);
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, jobs) }, worker));
  if (failed.length) return { failed };

  const merged = join(out, "results", "shas-work");
  await sandbox(out);
  for (const tractate of selected) await copyFile(join(out, "tractates", tractate.slug, "results", "shas-work", `${tractate.slug}.json`), join(merged, `${tractate.slug}.json`));
  const wikiOnly = cachedWikisourceOnly ? ["--cached-wikisource-only"] : [];
  const absence = selected.map((tractate) => tractate.slug).filter((slug) => !noAbsenceRecheck.includes(slug));
  const steps = [
    ...(absence.length ? [["recheck-absences", measure, ["--recheck-absences", ...wikiOnly, ...absence]],
      ["recheck-rashi-absences", measure, ["--recheck-rashi-absences", ...wikiOnly, ...absence]]] : []),
    ...(selected.some((tractate) => tractate.slug === "shekalim") ? [["shekalim-absence", measure, ["--confirm-yerushalmi-absence", "shekalim"]]] : []),
    ["export", fileURLToPath(new URL("./shas-export.mjs", import.meta.url)), []],
  ];
  for (const [label, script, scriptArgs] of steps) if (await run(out, script, scriptArgs, label)) return { failed: [label] };
  const files = (await readdir(merged)).filter((file) => file.endsWith(".json"));
  return { failed: [], merged, tractates: files.length };
}
