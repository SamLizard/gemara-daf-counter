// Preloaded (node --import) when the history step runs old code. The old code downloaded the Shas.org PDFs and the
// Wikisource pages itself; this serves them from the build's caches, so it reads exactly the files the rest of the
// build measured. The pinned Sefaria archive files are downloaded once and kept in results/sefaria-cache.
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { getCachedPdf } from "../pdf-cache.mjs";
import { tractates } from "../shas-catalog.mjs";

const realFetch = globalThis.fetch;
const results = process.env.HISTORY_RESULTS || "results";
const wikiCaches = new Map();

async function wikiPage(title) {
  for (const tractate of tractates) {
    if (!wikiCaches.has(tractate.slug)) {
      try { wikiCaches.set(tractate.slug, JSON.parse(await readFile(join(results, "wikisource-cache", `${tractate.slug}.json`), "utf8"))); }
      catch (error) { if (error.code !== "ENOENT") throw error; wikiCaches.set(tractate.slug, {}); }
    }
    const page = Object.values(wikiCaches.get(tractate.slug)).find((entry) => entry.title === title);
    if (page) return page;
  }
  return { title, missing: true };
}

globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  if (url.hostname === "www.shas.org" && url.pathname.startsWith("/daf-pdf/api")) {
    const tractate = tractates.find((entry) => entry.sourceSlug === url.searchParams.get("masechta"));
    const amud = `${url.searchParams.get("daf")}${url.searchParams.get("amud")}`;
    const { bytes } = await getCachedPdf(tractate, amud, { cacheDirectory: join(results, "pdf-cache"), corpusDirectory: join(results, "pdfs"), cacheOnly: true });
    return new Response(bytes, { status: 200, headers: { "content-type": "application/pdf" } });
  }
  if (url.hostname === "he.wikisource.org" && url.pathname === "/w/api.php") {
    const pages = [];
    for (const title of url.searchParams.get("titles").split("|")) pages.push(await wikiPage(title));
    return new Response(JSON.stringify({ query: { pages } }), { status: 200, headers: { "content-type": "application/json" } });
  }
  if (url.hostname === "raw.githubusercontent.com" && url.pathname.startsWith("/Sefaria/Sefaria-Export-Archive/3f1013631fdfe452e953a93a2c5f921319e394ed/")) {
    const file = join(results, "sefaria-cache", `${createHash("sha256").update(url.href).digest("hex")}.json`);
    try {
      return new Response(await readFile(file), { status: 200, headers: { "content-type": "application/json" } });
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    const response = await realFetch(input, init);
    if (!response.ok) return response;
    const bytes = Buffer.from(await response.arrayBuffer());
    await mkdir(join(results, "sefaria-cache"), { recursive: true });
    const temporary = `${file}.${process.pid}.tmp`;
    await writeFile(temporary, bytes);
    await rename(temporary, file);
    return new Response(bytes, { status: 200, headers: { "content-type": "application/json" } });
  }
  return realFetch(input, init);
};
