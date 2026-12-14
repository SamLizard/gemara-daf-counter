// Local review page: flag small issues on any side (note + rectangle), and compare published ("before") and
// candidate ("after") measurements side by side, recording which one is right.
// Usage: npm run review:minor   (PORT=xxxx to choose the port)
// Flags and verdicts are saved in review/*.json (tracked in git); measurements are never modified here.
import { createServer } from "node:http";
import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readShasData } from "../shas-export.mjs";
import { loadPdf, renderPdf } from "./page-image.mjs";

const directory = dirname(fileURLToPath(import.meta.url));
const root = resolve(directory, "../..");
const store = (name) => join(root, "review", `${name}.json`);
const setsDirectory = join(root, "results", "review", "sets");

async function readJson(file, fallback) {
  try { return JSON.parse(await readFile(file, "utf8")); }
  catch (error) { if (error.code === "ENOENT") return fallback; throw error; }
}
async function writeJson(file, value) {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(`${file}.tmp`, JSON.stringify(value, null, 1));
  await rename(`${file}.tmp`, file);
}
function body(request) {
  return new Promise((done, fail) => {
    let text = "";
    request.on("data", (chunk) => { text += chunk; if (text.length > 1e5) fail(new Error("request too large")); });
    request.on("end", () => { try { done(JSON.parse(text)); } catch (error) { fail(error); } });
  });
}
const text = (value, max) => typeof value === "string" ? value.slice(0, max) : "";
const rect = (value) => value && ["x", "y", "width", "height"].every((key) => Number.isFinite(value[key])) ? { x: value.x, y: value.y, width: value.width, height: value.height } : null;

export async function startReview({ port = 0 } = {}) {
  const metrics = JSON.parse(await readFile(join(root, "data", "shas-metrics.json"), "utf8"));
  const sides = metrics.tractates.flatMap((book) => book.pages.map((page) => ({ tractate: book.id, title: book.title, amud: page.amud, status: page.status, fractions: page.fractions })));
  const known = new Set(sides.map((side) => `${side.tractate}:${side.amud}`));
  // Review sets (results/review/sets/*.json, written by make-set.mjs): each compares a "before" run with an "after" run.
  const runs = new Map();
  const run = async (relativeDirectory) => {
    const resultsDirectory = relativeDirectory ? join(root, relativeDirectory) : join(root, "results");
    if (!runs.has(resultsDirectory)) runs.set(resultsDirectory, readShasData({ resultsDirectory }));
    return runs.get(resultsDirectory);
  };
  let sets = new Map();
  const loadSets = async () => {
    const files = (await readdir(setsDirectory).catch(() => [])).filter((file) => file.endsWith(".json"));
    const next = new Map();
    for (const file of files) {
      const set = JSON.parse(await readFile(join(setsDirectory, file), "utf8"));
      const previous = sets.get(set.id);
      // A rewritten set may point to a rerun: forget the runs and images it used.
      if (previous && previous.generatedAt !== set.generatedAt) {
        for (const directory of [previous.beforeDirectory, previous.afterDirectory]) runs.delete(directory ? join(root, directory) : join(root, "results"));
        images.clear();
      }
      next.set(set.id, set);
    }
    sets = next;
    return [...sets.values()].sort((first, second) => first.id.localeCompare(second.id));
  };
  // Verdicts are stored per set: { setId: { "tractate:amud": { verdict, comment, at } } }. Older flat files belong to the first set.
  const readVerdicts = async () => {
    const stored = await readJson(store("verdicts"), {});
    const flat = Object.entries(stored).filter(([name]) => name.includes(":"));
    if (!flat.length) return stored;
    const migrated = Object.fromEntries(Object.entries(stored).filter(([name]) => !name.includes(":")));
    migrated["current-vs-published"] = { ...Object.fromEntries(flat), ...migrated["current-vs-published"] };
    await writeJson(store("verdicts"), migrated);
    return migrated;
  };
  const images = new Map();

  async function page(tractate, amud, setId) {
    const set = sets.get(setId);
    const before = await run(set ? set.beforeDirectory : null);
    const after = set ? await run(set.afterDirectory) : null;
    const published = await run(null);
    const key = `${tractate}:${amud}`;
    if (!images.has(key)) {
      const hash = published[tractate]?.[amud]?.page?.sha256 || before[tractate]?.[amud]?.page?.sha256;
      images.set(key, await renderPdf(await loadPdf(tractate, amud, hash)));
      if (images.size > 6) images.delete(images.keys().next().value);
    }
    const rendered = images.get(key);
    const candidate = after?.[tractate]?.[amud];
    return {
      width: rendered.width, height: rendered.height,
      image: `data:image/png;base64,${rendered.canvas.toBuffer("image/png").toString("base64")}`,
      before: rendered.rows(before[tractate]?.[amud]?.page?.groups),
      after: candidate?.page ? rendered.rows(candidate.page.groups) : null,
    };
  }

  const routes = {
    "GET /": async () => [200, "text/html; charset=utf-8", await readFile(join(directory, "review.html"))],
    "GET /review.js": async () => [200, "text/javascript; charset=utf-8", await readFile(join(directory, "review.js"))],
    "GET /api/index": async () => [200, "application/json", JSON.stringify({
      sides,
      sets: await loadSets(),
      flags: await readJson(store("flags"), []),
      verdicts: await readVerdicts(),
      assessments: await readJson(store("assessments"), {}),
    })],
    "GET /api/page": async (url) => {
      const tractate = url.searchParams.get("tractate"), amud = url.searchParams.get("amud");
      if (!known.has(`${tractate}:${amud}`)) return [404, "application/json", "{}"];
      if (!sets.size) await loadSets();
      return [200, "application/json", JSON.stringify(await page(tractate, amud, url.searchParams.get("set")))];
    },
    "POST /api/flags": async (_url, request) => {
      const input = await body(request);
      if (!known.has(`${input.tractate}:${input.amud}`)) return [400, "application/json", JSON.stringify({ error: "unknown side" })];
      const flags = await readJson(store("flags"), []);
      const existing = flags.find((flag) => flag.id === input.id);
      if (input.delete) flags.splice(flags.indexOf(existing), existing ? 1 : 0);
      else if (existing) Object.assign(existing, { note: text(input.note, 2000), rect: rect(input.rect), updatedAt: new Date().toISOString() });
      else flags.push({ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, tractate: input.tractate, amud: input.amud,
        note: text(input.note, 2000), rect: rect(input.rect), status: "open", createdAt: new Date().toISOString() });
      await writeJson(store("flags"), flags);
      return [200, "application/json", JSON.stringify(flags)];
    },
    "POST /api/verdicts": async (_url, request) => {
      const input = await body(request);
      const key = `${input.tractate}:${input.amud}`;
      if (!known.has(key)) return [400, "application/json", JSON.stringify({ error: "unknown side" })];
      if (!/^[a-z0-9-]+$/.test(input.set || "")) return [400, "application/json", JSON.stringify({ error: "unknown set" })];
      const all = await readVerdicts();
      const verdicts = all[input.set] ||= {};
      // A comment is kept even without a verdict, and a verdict without a comment.
      const verdict = ["before", "after", "same", "neither"].includes(input.verdict) ? input.verdict : null;
      const comment = text(input.comment, 2000).trim();
      if (!verdict && !comment) delete verdicts[key];
      else verdicts[key] = { verdict, comment, at: new Date().toISOString() };
      if (!Object.keys(verdicts).length) delete all[input.set];
      await writeJson(store("verdicts"), all);
      return [200, "application/json", JSON.stringify(all)];
    },
  };

  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    const route = routes[`${request.method} ${url.pathname}`];
    if (!route) { response.writeHead(404).end(); return; }
    try {
      const [status, type, content] = await route(url, request);
      response.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" }).end(content);
    } catch (error) {
      response.writeHead(500, { "Content-Type": "application/json" }).end(JSON.stringify({ error: error.message }));
    }
  });
  await new Promise((done, fail) => server.once("error", fail).listen(port, "127.0.0.1", done));
  return { server, url: `http://127.0.0.1:${server.address().port}/` };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { url } = await startReview({ port: Number(process.env.PORT || 0) });
  console.log(`Review page at ${url}`);
}
