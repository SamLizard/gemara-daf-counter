// Measures tractates from scratch with the current classifier into a separate folder (results/shas-work is never touched),
// from the cached PDFs and Wikisource pages. The output is the "after" side of a review set (see make-set.mjs).
// Usage: node src/review/current-run.mjs [--jobs=N] [--out=DIR] [--resume] [--clean] [tractate...]   (no tractate = the whole Shas)
import { rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { measureAll } from "../measure-all.mjs";

const args = process.argv.slice(2);
const option = (name, fallback) => args.find((argument) => argument.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const out = resolve(option("out", join("results", "review", "current")));
const result = await measureAll({ out, slugs: args.filter((argument) => !argument.startsWith("--")), jobs: Number(option("jobs", 4)),
  resume: args.includes("--resume"), cachedPdfsOnly: true, cachedWikisourceOnly: true, runId: "review-current" });
if (result.failed.length) { console.error(`Failed: ${result.failed.join(", ")}`); process.exit(1); }
console.log(`Merged ${result.tractates} tractates into ${result.merged}`);
if (args.includes("--clean")) await rm(join(out, "tractates"), { recursive: true, force: true });
