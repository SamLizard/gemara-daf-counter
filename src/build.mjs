// One-command reproduction: measures every side of the Shas and writes results/shas-metrics.json.
// It replays, in order, the passes that produced the published data (see docs/methodology.md, "How the build
// replays the published data"). Every step is resumable: run the build again after an interruption.
// Usage: node src/build.mjs [--jobs=N] [--cached-pdfs-only] [--cached-wikisource-only]
// --jobs runs the first pass in N parallel processes. Keep the default of 1 while the PDFs still have to be
// downloaded, so that Shas.org receives only a few requests at a time.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { currentCodeTractates } from "./legacy/first-pass-20261113.mjs";
import { amudim, tractates } from "./shas-catalog.mjs";

const jobsArg = process.argv.slice(2).find((argument) => argument.startsWith("--jobs="));
const jobs = jobsArg ? Number(jobsArg.slice("--jobs=".length)) : 1;
if (!Number.isInteger(jobs) || jobs < 1) throw new Error("--jobs must be a positive integer");
const options = process.argv.slice(2).filter((argument) => argument !== jobsArg);
for (const option of options) if (!["--cached-pdfs-only", "--cached-wikisource-only"].includes(option)) throw new Error(`Unknown option: ${option}`);
const wikiOptions = options.filter((option) => option === "--cached-wikisource-only");
const firstPass = tractates.map((tractate) => tractate.slug).filter((slug) => !currentCodeTractates.includes(slug));
// The first two steps download every PDF; the retries read them from the cache and check their fingerprint.
const retry = ["--wikisource", "--cached-pdfs-only", ...wikiOptions];
// Wikisource has no usable page for most Shekalim sides, so they are never cached: this step always asks for them.
const currentOptions = options.filter((option) => option !== "--cached-wikisource-only");
const steps = [
  ["Measure Shekalim, Nedarim, Horayot, Keritot, Kinnim, Tamid and Middot with the current classifier", "measure-shas.mjs",
    ["--wikisource", "--run-id=build-current", ...currentOptions, ...currentCodeTractates]],
  ["Record Wikisource Tosafot absences", "measure-shas.mjs", ["--recheck-absences", ...wikiOptions, ...firstPass]],
  ["Retry overlapping classifications with the current classifier", "measure-shas.mjs", [...retry, "--retry-overlaps", "--run-id=build-overlaps", ...firstPass]],
  ...firstPass.map((slug) => [`Retry unknown commentary in ${slug}`, "measure-shas.mjs", [...retry, "--retry-commentary", "--limit=1000", "--run-id=build-commentary", slug]]),
  ...["bava-basra", "pesachim"].map((slug) => [`Audit the Rashbam sides of ${slug}`, "measure-shas.mjs", [...retry, "--retry-commentary", "--include-classified", "--limit=1000", "--run-id=build-rashbam", slug]]),
  ["Retry ambiguous commentary streams in Eruvin", "measure-shas.mjs", [...retry, "--retry-ambiguous", "--limit=1000", "--run-id=build-ambiguous", "eruvin"]],
  ["Retry Gittin 76b with the pinned Sefaria Tosafot", "measure-shas.mjs", [...retry, "--retry-commentary", "--amudim=76b", "--limit=1", "--run-id=build-gittin-76b", "gittin"]],
  ["Replay the history of 46 sides with the code of each run", "history.mjs", [`--jobs=${Math.min(jobs * 2, 8)}`]],
  ["Record Wikisource Rashi absences", "measure-shas.mjs", ["--recheck-rashi-absences", ...wikiOptions, ...firstPass]],
  ["Record the Shekalim Yerushalmi absence", "measure-shas.mjs", ["--confirm-yerushalmi-absence", "shekalim"]],
];

function run(file, args) {
  return new Promise((resolve) => spawn(process.execPath, [fileURLToPath(new URL(file, import.meta.url)), ...args], { stdio: "inherit" }).on("exit", resolve));
}

function fail(label, code) {
  console.error(`\n${label} failed (exit ${code}). Run the build again to resume.`);
  process.exit(code || 1);
}

// Tractates are spread over the processes by size so that they finish at about the same time.
const label = `First pass with the frozen classifier of run shas-20261113 (${jobs} process${jobs > 1 ? "es" : ""})`;
console.log(`\n== ${label} ==`);
const groups = Array.from({ length: jobs }, () => ({ sides: 0, slugs: [] }));
for (const tractate of tractates.filter((entry) => firstPass.includes(entry.slug)).sort((a, b) => amudim(b).length - amudim(a).length)) {
  const group = groups.reduce((smallest, candidate) => candidate.sides < smallest.sides ? candidate : smallest);
  group.sides += amudim(tractate).length;
  group.slugs.push(tractate.slug);
}
const codes = await Promise.all(groups.filter((group) => group.slugs.length).map((group) => run("first-pass.mjs", [...options, "--no-export", ...group.slugs])));
const failed = codes.find((code) => code !== 0);
if (failed !== undefined) fail(label, failed);
for (const [stepLabel, file, args] of steps) {
  console.log(`\n== ${stepLabel} ==`);
  const code = await run(file, args);
  if (code !== 0) fail(stepLabel, code);
}
console.log("\nDone: results/shas-metrics.json. Compare with the published data: npm run compare");
