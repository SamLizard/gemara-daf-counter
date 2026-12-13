// Build step: measures the 46 sides whose published classification came from code that was never committed in
// that state. Each side is measured again from the PDF by replaying its own history with the code of each run
// (src/legacy/history-plan.mjs, src/legacy/snapshots/), then its result replaces the build's entry.
// Usage: node src/history.mjs [--jobs=N] [--check]   (--check only reports, without changing results/shas-work)
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, rm, symlink, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { historyRuns, historySides } from "./legacy/history-plan.mjs";
import { amudim, tractates } from "./shas-catalog.mjs";
import { writeShasExport } from "./shas-export.mjs";

const snapshots = fileURLToPath(new URL("./legacy/snapshots/", import.meta.url));
const shim = new URL("./legacy/offline-fetch.mjs", import.meta.url).href;
const currentRunner = fileURLToPath(new URL("./measure-shas.mjs", import.meta.url));
const results = resolve("results");
const historyDirectory = join(results, "history");

// Copies a snapshot under results/ (it resolves pdfjs-dist through a link to the project node_modules), after checking it is unchanged.
async function prepareSnapshot(id) {
  const manifest = JSON.parse(await readFile(join(snapshots, "manifest.json"), "utf8"))[id];
  if (!manifest) throw new Error(`Unknown code snapshot: ${id}`);
  const target = join(historyDirectory, "code", id);
  await rm(target, { recursive: true, force: true });
  await mkdir(target, { recursive: true });
  await symlink(fileURLToPath(new URL("../node_modules", import.meta.url)), join(target, "node_modules"), "junction");
  for (const [name, sha256] of Object.entries(manifest.files)) {
    let text = await readFile(join(snapshots, id, name), "utf8");
    if (createHash("sha256").update(text).digest("hex") !== sha256) throw new Error(`${id}/${name} differs from the recorded code`);
    // The only adaptation: PDF.js needs forward slashes in its asset paths on Windows.
    if (process.platform === "win32") text = text.replaceAll('fileURLToPath(new URL("standard_fonts/", packageUrl))', 'fileURLToPath(new URL("standard_fonts/", packageUrl)).replaceAll("\\\\", "/")')
      .replaceAll('fileURLToPath(new URL("wasm/", packageUrl))', 'fileURLToPath(new URL("wasm/", packageUrl)).replaceAll("\\\\", "/")');
    await writeFile(join(target, name), text);
  }
  return join(target, "measure-shas.mjs");
}

function run(script, args, cwd) {
  return new Promise((done) => {
    let stderr = "";
    const child = spawn(process.execPath, ["--import", shim, script, ...args], { cwd, stdio: ["ignore", "ignore", "pipe"], env: { ...process.env, HISTORY_RESULTS: join(cwd, "results") } });
    child.stderr.on("data", (data) => { stderr += data; });
    child.on("exit", (code) => done({ code, stderr }));
  });
}

async function measureSide(side, scripts) {
  const { tractate: slug, amud } = side;
  const cwd = join(historyDirectory, "sides", `${slug}-${amud}`);
  await rm(cwd, { recursive: true, force: true });
  await mkdir(join(cwd, "results", "shas-work"), { recursive: true });
  for (const cache of ["pdf-cache", "pdfs", "wikisource-cache", "sefaria-cache"]) {
    await mkdir(join(results, cache), { recursive: true });
    await symlink(join(results, cache), join(cwd, "results", cache), "junction");
  }
  const file = join(cwd, "results", "shas-work", `${slug}.json`);
  const sides = amudim(tractates.find((tractate) => tractate.slug === slug));
  // The old runners measure every side they consider missing; the other sides are marked done so they are skipped.
  const done = { classifierVersion: 2, tosafotEvidence: { runId: "shas-20261113", state: "processed" } };
  const step = async (label, script, args, entry, { others = false } = {}) => {
    await writeFile(file, JSON.stringify({ slug, pages: Object.fromEntries(sides.map((name) => [name, name === amud ? entry : others ? done : undefined]).filter(([, value]) => value)) }));
    const { code, stderr } = await run(script, args, cwd);
    if (code !== 0) throw new Error(`${slug} ${amud}, ${label}: exit ${code}: ${stderr.trim().split("\n").at(-1)}`);
    return JSON.parse(await readFile(file, "utf8")).pages[amud];
  };
  let entry = await step("Sefaria pass", scripts["commit-9f6a8f6"], [slug], undefined, { others: true });
  if (entry?.error) entry = await step("main-only recovery", scripts["commit-9f6a8f6"], ["--recover-main", slug], entry, { others: true });
  entry = await step("first Wikisource pass", scripts["commit-c778a44"], ["--wikisource", "--run-id=shas-20261113", slug], entry, { others: true });
  entry = await step("Tosafot absences", currentRunner, ["--recheck-absences", "--cached-wikisource-only", slug], entry);
  for (const runId of side.runs) {
    const { snapshot, args } = historyRuns[runId];
    entry = await step(runId, scripts[snapshot], [...args(slug, amud), `--run-id=${runId}`], entry);
    const retry = [entry.overlapRetry, entry.commentaryRetry].find((value) => value?.runId === runId);
    if (!retry) throw new Error(`${slug} ${amud}: run ${runId} did not select the side`);
  }
  return entry;
}

export async function replayHistory({ jobs = 4, check = false } = {}) {
  const ids = new Set(["commit-9f6a8f6", "commit-c778a44", ...historySides.flatMap((side) => side.runs.map((runId) => historyRuns[runId].snapshot))]);
  const scripts = {};
  for (const id of ids) scripts[id] = await prepareSnapshot(id);
  const measured = new Map();
  let next = 0;
  await Promise.all(Array.from({ length: jobs }, async () => {
    while (next < historySides.length) {
      const side = historySides[next++];
      measured.set(`${side.tractate} ${side.amud}`, await measureSide(side, scripts));
      console.log(`history: ${measured.size}/${historySides.length} sides (${side.tractate} ${side.amud}: ${side.runs.join(" > ")})`);
    }
  }));
  if (check) return measured;
  for (const slug of new Set(historySides.map((side) => side.tractate))) {
    const file = join(results, "shas-work", `${slug}.json`);
    const work = JSON.parse(await readFile(file, "utf8"));
    for (const side of historySides.filter((entry) => entry.tractate === slug)) {
      work.pages[side.amud] = { ...measured.get(`${slug} ${side.amud}`), replayedHistory: ["shas-20261113", ...side.runs] };
    }
    await writeFile(`${file}.tmp`, JSON.stringify(work));
    await rename(`${file}.tmp`, file);
  }
  return measured;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const jobsArg = process.argv.find((argument) => argument.startsWith("--jobs="));
  const measured = await replayHistory({ jobs: jobsArg ? Number(jobsArg.slice(7)) : 4, check: process.argv.includes("--check") });
  console.log(JSON.stringify({ sides: measured.size, ...(process.argv.includes("--check") ? {} : { coverage: await writeShasExport() }) }, null, 2));
}
