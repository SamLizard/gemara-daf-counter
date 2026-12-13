// Writes a before/after PNG of one side, with the measured rows drawn over the page (for looking at a change quickly).
// Usage: node src/review/snapshot.mjs <tractate> <amud> [--after=DIR] [--crop=x,y,w,h] [--out=FILE]
// --crop is in image pixels of the 1.5x render (the same coordinates as the review page's rectangles).
import { createCanvas } from "@napi-rs/canvas";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { readShasData } from "../shas-export.mjs";
import { drawRows, loadPdf, renderPdf } from "./page-image.mjs";

const [slug, amud] = process.argv.slice(2).filter((argument) => !argument.startsWith("--"));
const option = (name, fallback) => process.argv.find((argument) => argument.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const afterDirectory = option("after", join("results", "review", "current", "results"));
const out = option("out", join("results", "review", "snapshots", `${slug}-${amud}.png`));
const before = (await readShasData())[slug]?.[amud];
const after = (await readShasData({ resultsDirectory: afterDirectory }))[slug]?.[amud];
const page = await renderPdf(await loadPdf(slug, amud, before?.page?.sha256));
// --focus crops to the rows that differ between before and after, with a margin, across the whole page width.
function focusCrop() {
  const flat = (entry) => Object.entries(page.rows(entry?.page?.groups)).flatMap(([kind, rows]) => rows.map((row) => ({ kind, ...row })));
  const id = (row) => `${row.kind}|${row.x.toFixed(1)}|${row.y.toFixed(1)}|${row.width.toFixed(1)}`;
  const first = flat(before), second = flat(after);
  const firstIds = new Set(first.map(id)), secondIds = new Set(second.map(id));
  const changed = [...first.filter((row) => !secondIds.has(id(row))), ...second.filter((row) => !firstIds.has(id(row)))];
  if (!changed.length) return null;
  const top = Math.max(0, Math.min(...changed.map((row) => row.y)) - 60);
  const bottom = Math.min(page.height, Math.max(...changed.map((row) => row.y + row.height)) + 60);
  return `0,${Math.floor(top)},${Math.ceil(page.width)},${Math.ceil(bottom - top)}`;
}
const [cropX, cropY, cropWidth, cropHeight] = option("crop", (process.argv.includes("--focus") && focusCrop()) || `0,0,${Math.ceil(page.width)},${Math.ceil(page.height)}`).split(",").map(Number);
const panels = [["before", before], ...(after ? [["after", after]] : [])];
const output = createCanvas(cropWidth * panels.length + 10 * (panels.length - 1), cropHeight + 24);
const context = output.getContext("2d");
context.fillStyle = "white";
context.fillRect(0, 0, output.width, output.height);
for (const [position, [label, entry]] of panels.entries()) {
  const panel = createCanvas(Math.ceil(page.width), Math.ceil(page.height));
  const panelContext = panel.getContext("2d");
  panelContext.drawImage(page.canvas, 0, 0);
  drawRows(panelContext, page.rows(entry?.page?.groups));
  const left = position * (cropWidth + 10);
  context.drawImage(panel, cropX, cropY, cropWidth, cropHeight, left, 24, cropWidth, cropHeight);
  context.fillStyle = "black";
  context.font = "16px sans-serif";
  context.fillText(label, left + 4, 17);
}
await mkdir(dirname(out), { recursive: true });
await writeFile(out, output.toBuffer("image/png"));
console.log(`${out} crop=${[cropX, cropY, cropWidth, cropHeight].join(",")}`);
