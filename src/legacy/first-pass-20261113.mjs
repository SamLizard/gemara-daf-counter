// Per-page logic of the first whole-Shas pass (run shas-20261113), frozen from commit c778a44
// (experiments/measure-shas.mjs and experiments/sotah-wikisource.mjs). See classifier-20261113.mjs.
import { normalizeHebrew } from "./classifier-20261113.mjs";

export const firstPassRunId = "shas-20261113";

// Tractates the first pass did not measure for the published data: they were measured later with the current code.
export const currentCodeTractates = ["shekalim", "nedarim", "horayos", "kereisos", "kinim", "tamid", "middos"];

export function firstPassProfile(slug) {
  return slug === "meilah"
    ? { mainSize: 12.6, mainPitch: 10.32, commentaryPitch: 9.48, commentarySizes: [10.2, 9.96] }
    : slug === "megillah"
    ? { mainSize: 12.96, mainPitch: 11.26, commentaryPitch: 9.94, commentarySizes: [10.14, 10.62], boldSizes: [10.86] }
    : slug === "avodah-zarah"
    ? { mainSize: 13.2, mainPitch: 11.88, commentaryPitch: 10.44 }
    : slug === "menachos"
    ? { mainSize: 11.65, mainPitch: 10.67, commentaryPitch: 9.42, commentarySizes: [9.64, 9.84], boldSizes: [8.05, 9.41, 10.74], adjacentBoldSizes: [9.41, 10.74] }
    : ["bechoros", "arachin", "temurah"].includes(slug)
    ? { mainSize: 13.44, mainPitch: slug === "arachin" ? 11.7 : 11.88, commentaryPitch: slug === "arachin" ? 10.2 : 10.44, commentarySizes: [10.92, 10.68], boldSizes: [8.4, 8.88, 11.88, 13.92, 14.4, 16.32], adjacentBoldSizes: [13.92, 14.4] }
    : { mainSize: 13.68, mainPitch: 11.88, commentaryPitch: 10.44 };
}

export function parseTosafotSection(wikitext, { missingSectionStatus = "unknown" } = {}) {
  if (typeof wikitext !== "string") throw new Error("Missing Wikisource wikitext");
  const heading = /^==[ \t]*(?:תוספות|תוס['׳])[ \t]*==[ \t]*$/m.exec(wikitext);
  if (!heading) return { status: missingSectionStatus, text: "" };
  const following = wikitext.slice(heading.index + heading[0].length);
  const nextHeading = /^==[^=\n].*?==[ \t]*$/m.exec(following);
  const section = (nextHeading ? following.slice(0, nextHeading.index) : following).replace(/<[^>]*>/g, " ");
  if (/\(\s*אין תוספות לפרק זה\s*\)/.test(section)) return { status: "absent", text: "" };
  const text = normalizeHebrew(section);
  return text.length >= 16 ? { status: "present", text } : { status: "unknown", text: "" };
}

// Builds the first-pass view of one Wikisource page from its raw cached API record (or null when unavailable).
export function firstPassWikiPage(slug, title, raw) {
  const revision = raw?.revisions?.[0];
  const content = revision?.slots?.main?.content;
  const usable = typeof content === "string" && !/^#(?:הפניה|redirect)(?:\s|\[\[|$)/i.test(content);
  return { title, pageid: raw?.pageid || null, revision: revision?.revid || null,
    ...(usable ? parseTosafotSection(content, { missingSectionStatus: slug === "sotah" ? "absent" : "unknown" }) : { status: "unknown", text: "" }) };
}

const reviewedSotahPdfs = {
  "35a": "f70bff2057641ae9e7253a33c62ffe98fcbc761ab6af2fd2ca6f3a9f01bc94a4",
  "44a": "6d67f2550bdf5959bd7c2008592937f102ed9030649aed6db0e2412acf9ca9d0",
};

function applySotahPdfReview(amud, page) {
  if (amud === "35a" && page.sha256 === reviewedSotahPdfs[amud]) {
    const rows = page.groups.rashi.filter((row) => [594.5987621604, 584.1587663364].some((baseline) => Math.abs(row.baseline - baseline) < 0.1));
    if (rows.length !== 2 || page.groups.tosafot.length) throw new Error("35a: reviewed Tosafot rows do not match the PDF classification");
    page.groups.rashi = page.groups.rashi.filter((row) => !rows.includes(row));
    for (const row of rows) row.kind = "tosafot";
    page.groups.tosafot.push(...rows);
    return "manual-pdf-review";
  }
  return amud === "44a" && page.sha256 === reviewedSotahPdfs[amud] && !page.groups.tosafot.length ? "manual-pdf-review" : null;
}

export function classifyFirstPassTosafot(slug, amud, page, reference) {
  const review = slug === "sotah" ? applySotahPdfReview(amud, page) : null;
  const detected = page.groups.tosafot.length > 0;
  const hasRashi = page.matches.some((match) => match.kind === "rashi");
  let decision = "unknown";
  let basis = null;
  if (reference.revision && reference.status === "present" && detected) {
    decision = "present";
    basis = review || "wikisource-text-and-pdf-match";
  } else if (reference.revision && reference.status === "absent" && !detected && hasRashi) {
    decision = "absent";
    basis = "wikisource-section-and-pdf-classification";
  } else if (reference.revision && reference.status === "unknown" && review && !detected && hasRashi) {
    decision = "absent";
    basis = review;
  }
  return {
    version: 2, state: "processed", title: reference.title, revision: reference.revision,
    source: reference.revision ? `https://he.wikisource.org/?oldid=${reference.revision}` : null,
    sourceStatus: reference.status, decision, basis, pdfSha256: page.sha256,
  };
}

export function checkFirstPassOverlap(page) {
  const kinds = ["main", "rashi", "tosafot"];
  for (let first = 0; first < kinds.length; first++) for (let second = first + 1; second < kinds.length; second++) {
    for (const a of page.groups[kinds[first]]) for (const b of page.groups[kinds[second]]) {
      const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const height = Math.min(a.baseline + a.pitch / 2, b.baseline + b.pitch / 2) - Math.max(a.baseline - a.pitch / 2, b.baseline - b.pitch / 2);
      if (width > 0.1 && height > 0.1) throw new Error(`overlap between ${kinds[first]} and ${kinds[second]}`);
    }
  }
}

// Returns the checkpoint entry the first pass saved for a classified page.
export function firstPassEntry(classifierVersion, slug, amud, page, references, reference, runId) {
  const tosafotEvidence = { ...classifyFirstPassTosafot(slug, amud, page, reference), runId };
  checkFirstPassOverlap(page);
  const missing = ["rashi", "tosafot"].filter((kind) => kind === "tosafot" ? tosafotEvidence.decision === "unknown" : !page.groups[kind].length);
  const inferredAbsent = missing.filter((kind) => !references[kind] && page.matches.length >= 2 && kind !== "tosafot");
  const unknownCategories = missing.filter((kind) => !inferredAbsent.includes(kind));
  const confirmedAbsent = tosafotEvidence.decision === "absent" ? ["tosafot"] : [];
  return { classifierVersion, page, unknownCategories, inferredAbsent, confirmedAbsent, tosafotEvidence };
}

export function pendingFirstPassEntry(classifierVersion, reference, runId) {
  return { classifierVersion, unknownCategories: ["rashi", "tosafot"], confirmedAbsent: [], tosafotEvidence: { version: 2, runId, state: "pending", title: reference.title, revision: reference.revision,
    source: reference.revision ? `https://he.wikisource.org/?oldid=${reference.revision}` : null, sourceStatus: reference.status, decision: "unknown", basis: null } };
}
