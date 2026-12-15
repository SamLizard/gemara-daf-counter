// One-command reproduction: measures every side of the Shas with the current classifier and writes results/shas-work and
// results/shas-metrics.json (see docs/methodology.md, "How the build works").
// Usage: node src/build.mjs [--jobs=N] [--cached-pdfs-only] [--cached-wikisource-only] [--fresh]
// The build is resumable: run it again after an interruption and it continues where it stopped. --fresh starts over
// (needed after a code change, since sides already measured by the stopped build are otherwise kept).
// Keep the default of --jobs=1 while the PDFs still have to be downloaded, so that Shas.org receives few requests at a time.
import { cp, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { measureAll } from "./measure-all.mjs";

const args = process.argv.slice(2);
const jobsArg = args.find((argument) => argument.startsWith("--jobs="));
const jobs = jobsArg ? Number(jobsArg.slice("--jobs=".length)) : 1;
if (!Number.isInteger(jobs) || jobs < 1) throw new Error("--jobs must be a positive integer");
for (const option of args.filter((argument) => argument !== jobsArg)) {
  if (!["--cached-pdfs-only", "--cached-wikisource-only", "--fresh"].includes(option)) throw new Error(`Unknown option: ${option}`);
}
const out = resolve("results", "build");
if (args.includes("--fresh")) await rm(join(out, "tractates"), { recursive: true, force: true });
console.log(`Measuring the Shas with the current classifier (${jobs} process${jobs > 1 ? "es" : ""})`);
const result = await measureAll({ out, jobs, resume: true, runId: "build",
  cachedPdfsOnly: args.includes("--cached-pdfs-only"), cachedWikisourceOnly: args.includes("--cached-wikisource-only") });
if (result.failed.length) {
  console.error(`\n${result.failed.join(", ")} failed. Run the build again to resume.`);
  process.exit(1);
}
// The merged result replaces the working copy that the export, the compare script and the review tools read.
await rm(resolve("results", "shas-work"), { recursive: true, force: true });
await cp(result.merged, resolve("results", "shas-work"), { recursive: true });
await cp(join(out, "results", "shas-metrics.json"), resolve("results", "shas-metrics.json"));
console.log("\nDone: results/shas-metrics.json. Compare with the published data: npm run compare");
