// Measures tractates from scratch with the current classifier only (no frozen first pass, no history replay),
// in sandboxes that share the PDF and Wikisource caches, so results/shas-work is never touched.
// The output, results/review/current/results/{shas-work,shas-metrics.json}, is the "after" side of the review.
// Usage: node src/review/current-run.mjs [--jobs=N] [--out=DIR] [--resume] [--clean] [tractate...]   (no tractate = the whole Shas)
import { spawn } from "node:child_process";
import { copyFile, mkdir, readdir, rm, stat, symlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { currentCodeTractates } from "../legacy/first-pass-20261113.mjs";
import { amudim, tractates } from "../shas-catalog.mjs";

const args = process.argv.slice(2);
const option = (name, fallback) => args.find((argument) => argument.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const jobs = Number(option("jobs", 4));
const out = resolve(option("out", join("results", "review", "current")));
const requested = args.filter((argument) => !argument.startsWith("--"));
for (const slug of requested) if (!tractates.some((tractate) => tractate.slug === slug)) throw new Error(`Unknown tractate: ${slug}`);
const selected = tractates.filter((tractate) => !requested.length || requested.includes(tractate.slug));
const measure = fileURLToPath(new URL("../measure-shas.mjs", import.meta.url));
const shared = ["pdf-cache", "wikisource-cache", "sefaria-cache"];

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
function run(cwd, script, scriptArgs, log) {
  return new Promise((done) => {
    const child = spawn(process.execPath, [script, ...scriptArgs], { cwd, stdio: ["ignore", "pipe", "pipe"] });
    let tail = "";
    const keep = (chunk) => { tail = (tail + chunk).slice(-4000); };
    child.stdout.on("data", keep);
    child.stderr.on("data", keep);
    child.on("exit", (code) => { if (code) console.error(`${log} exited ${code}:\n${tail}`); done(code); });
  });
}

// One sandbox per tractate: measure-shas reads every work file of its sandbox, so parallel tractates never share one.
const queue = [...selected];
const started = Date.now();
let finished = 0;
async function worker() {
  for (let tractate = queue.shift(); tractate; tractate = queue.shift()) {
    const directory = join(out, "tractates", tractate.slug);
    await sandbox(directory);
    // Each run starts over, because the point is to measure with the code as it is now; --resume continues a stopped run.
    if (!args.includes("--resume")) await rm(join(directory, "results", "shas-work", `${tractate.slug}.json`), { force: true });
    // Shekalim has no cached Wikisource pages for most sides (as in the build), so it may ask Wikisource.
    const wiki = tractate.slug === "shekalim" ? [] : ["--cached-wikisource-only"];
    const code = await run(directory, measure, ["--wikisource", "--cached-pdfs-only", ...wiki, "--run-id=review-current", tractate.slug], tractate.slug);
    finished++;
    console.log(`${tractate.slug}: ${code ? `failed (${code})` : "done"} (${amudim(tractate).length} sides, ${finished}/${selected.length}, ${Math.round((Date.now() - started) / 1000)} s)`);
  }
}
await Promise.all(Array.from({ length: Math.max(1, jobs) }, worker));

// Merge, then apply the same absence steps as the build, on the tractates the build applies them to.
const merged = join(out, "results", "shas-work");
await sandbox(out);
for (const tractate of selected) {
  const file = join(out, "tractates", tractate.slug, "results", "shas-work", `${tractate.slug}.json`);
  if (await exists(file)) await copyFile(file, join(merged, `${tractate.slug}.json`));
}
const firstPass = selected.map((tractate) => tractate.slug).filter((slug) => !currentCodeTractates.includes(slug));
if (firstPass.length) {
  await run(out, measure, ["--recheck-absences", "--cached-wikisource-only", ...firstPass], "recheck-absences");
  await run(out, measure, ["--recheck-rashi-absences", "--cached-wikisource-only", ...firstPass], "recheck-rashi-absences");
}
if (selected.some((tractate) => tractate.slug === "shekalim")) await run(out, measure, ["--confirm-yerushalmi-absence", "shekalim"], "shekalim-absence");
await run(out, fileURLToPath(new URL("../shas-export.mjs", import.meta.url)), [], "export");
const files = (await readdir(merged)).filter((file) => file.endsWith(".json"));
console.log(`Merged ${files.length} tractates into ${merged}`);
if (args.includes("--clean")) await rm(join(out, "tractates"), { recursive: true, force: true });
