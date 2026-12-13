import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const archive = "https://raw.githubusercontent.com/Sefaria/Sefaria-Export-Archive/3f1013631fdfe452e953a93a2c5f921319e394ed/";
const decoder = new TextDecoder("windows-1255");
export const classifierVersion = 2;
export function isOverlapRetryCandidate(entry, runId) {
  const error = entry?.lastClassificationError || entry?.error || entry?.recovery?.reason || "";
  return error.startsWith("overlap between ") && entry?.overlapRetry?.runId !== runId;
}

export function isCommentaryRetryCandidate(entry, runId) {
  return Boolean(entry && entry.commentaryRetry?.runId !== runId && (entry.error || entry.lastClassificationError || entry.recovery
    || (entry.commentaryRetry?.state === "error" && entry.commentaryRetry.legacyAudit)
    || [...(entry.unknownCategories || []), ...(entry.inferredAbsent || [])].some((kind) => kind === "rashi" || kind === "tosafot")));
}

export function isLegacyCommentaryAuditCandidate(entry, runId) {
  return Boolean(entry?.page && entry.commentaryRetry?.runId !== runId);
}

export function isAmbiguousRetryCandidate(entry, runId) {
  const error = entry?.commentaryRetry?.error || entry?.lastClassificationError || entry?.error || entry?.recovery?.reason || "";
  return (error.includes("ambiguous commentary stream") || error.includes("ambiguous commentary substream boundaries")) && entry?.commentaryRetry?.runId !== runId;
}

export function verifyOverlapRetrySources(entry, page, reference, nextReference = null) {
  const hashes = [entry?.page?.sha256, entry?.tosafotEvidence?.pdfSha256].filter(Boolean);
  if (entry?.page && !entry.page.sha256) throw new Error("Previously measured PDF fingerprint unavailable");
  if (hashes.some((hash) => page.sha256 !== hash)) throw new Error("PDF differs from the previously measured file");
  const revision = entry?.tosafotEvidence?.revision;
  if (revision && reference?.revision !== revision) throw new Error("Wikisource revision differs from the previous classification");
  const nextRevision = entry?.mainFragmentEvidence?.nextRevision;
  if (nextRevision && nextReference?.revision !== nextRevision) throw new Error("Next main-text revision differs from the previous classification");
  for (const saved of entry?.page?.fragmentOwnership?.filter((fragment) => fragment.commentary) || []) {
    for (const [field, candidate] of [["currentSource", reference], ["nextSource", nextReference]]) {
      const source = candidate?.commentarySources?.[saved.commentary];
      if (!source || ["amud", "tractate", "commentary", "title", "revision", "source", "sha256", "contentSha256"].some((key) => source[key] !== saved[field]?.[key])) {
        throw new Error(`${field}: commentary source fingerprint differs from the previous classification`);
      }
    }
  }
}

export function preserveRetryTosafot(entry, page, evidence, unknownCategories, confirmedAbsent, runId) {
  const previousUnknown = [...(entry?.unknownCategories || []), ...(entry?.inferredAbsent || [])].includes("tosafot");
  if (!previousUnknown && entry?.page?.groups?.tosafot?.length && page.groups.tosafot.length && evidence?.decision !== "present") {
    throw new Error("Previously measured Tosafot could not be reproduced");
  }
  preserveKnownCommentary(entry, page, ["tosafot"]);
  if (entry?.confirmedAbsent?.includes("tosafot")) {
    if (page.groups.tosafot.length) throw new Error("PDF Tosafot conflicts with a previously recorded zero");
    if (!confirmedAbsent.includes("tosafot")) {
      confirmedAbsent.push("tosafot");
      const unknownIndex = unknownCategories.indexOf("tosafot");
      if (unknownIndex !== -1) unknownCategories.splice(unknownIndex, 1);
      Object.assign(evidence, entry.tosafotEvidence, { runId, state: "processed", pdfSha256: page.sha256 });
    }
  }
}

export function classifyMissingCategories(page, references, { useWikisource = false, tosafotEvidence = null } = {}) {
  const missing = ["rashi", "tosafot"].filter((kind) => useWikisource && kind === "tosafot" ? tosafotEvidence.decision === "unknown" : !page.groups[kind].length);
  return { inferredAbsent: [], unknownCategories: missing };
}

function preserveKnownCommentary(entry, page, kinds) {
  for (const kind of kinds) {
    for (const saved of entry?.page?.groups?.[kind] || []) {
      if (entry.page.sha256 && entry.page.sha256 === page.sha256 && page.fragmentOwnership?.some((fragment) => fragment.kind === "catchword"
        && fragment.commentary === kind && fragment.currentSource?.sha256 && fragment.nextSource?.sha256
        && ["baseline", "left", "right", "pitch"].every((key) => fragment.frameRow?.[key] === saved[key]))) continue;
      const mainFragments = entry.page.sha256 && entry.page.sha256 === page.sha256 ? (page.fragmentOwnership || []).filter((fragment) =>
        fragment.previousKind === kind && fragment.frameRow?.pitch === saved.pitch && Math.abs(fragment.frameRow.baseline - saved.baseline) < 0.02
        && fragment.mainContext?.fragments >= 2 && fragment.mainContext?.letters >= 30 && /^[a-f0-9]{64}$/.test(fragment.mainSourceSha256 || "")
        && ((fragment.kind === "catchword" && fragment.basis === "bounded-main-tail-next-source-and-current-context"
          && /^[a-f0-9]{64}$/.test(fragment.nextMainSourceSha256 || ""))
          || (fragment.kind === "main" && ["direct-main-source-unique-row-and-source-context", "bounded-main-footnote-marker-and-source-context"].includes(fragment.basis)
            && page.groups.main?.some((row) => Math.abs(row.baseline - fragment.frameRow.baseline) < 2
              && row.left <= fragment.frameRow.left + 0.02 && row.right >= fragment.frameRow.right - 0.02)))).map((fragment) => fragment.frameRow) : [];
      const covered = [...mainFragments, ...["rashi", "tosafot", "other"].flatMap((target) => (page.groups[target] || []).filter((row) =>
        Math.abs(row.baseline - saved.baseline) < 2 && row.pitch === saved.pitch && (target === kind || page.matches?.some((match) =>
          match.kind === target && match.scores?.[target] >= 16
          && ["rashi", "tosafot", "other"].every((other) => other === target || match.scores[target] >= 2 * match.scores[other])
          && match.rows?.some((evidence) => Math.abs(evidence.baseline - row.baseline) < 0.02
            && evidence.left <= row.left + 0.02 && evidence.right >= row.right - 0.02)))))];
      let right = saved.left;
      for (const row of covered.sort((first, second) => first.left - second.left)) {
        if (row.left > right + 0.02) break;
        right = Math.max(right, row.right);
      }
      if (!Number.isFinite(right) || right < saved.right - 0.02) {
        const original = page.fragmentOwnership?.find((fragment) => mainFragments.includes(fragment.frameRow)
          && ["baseline", "left", "right", "pitch"].every((key) => fragment.previousRow?.[key] === saved[key]))?.previousRow;
        if (original?.fragments?.length && original.fragments.every((part) => covered.some((row) => Math.abs(row.baseline - part.baseline) < 2
          && row.left <= part.left + 0.02 && row.right >= part.right - 0.02))) continue;
        throw new Error(`Previously measured ${kind === "tosafot" ? "Tosafot" : kind} could not be reproduced or positively reattributed`);
      }
    }
  }
}

export function preserveRetryPage(entry, next) {
  for (const kind of entry?.confirmedAbsent || []) {
    if (next.page.groups[kind]?.length) throw new Error(`PDF ${kind} conflicts with a previously recorded zero`);
    next.confirmedAbsent = [...new Set([...(next.confirmedAbsent || []), kind])];
    next.unknownCategories = (next.unknownCategories || []).filter((unknown) => unknown !== kind);
  }
  for (const saved of entry?.page?.groups?.main || []) {
    if (!next.page.groups.main.some((row) => Math.abs(row.baseline - saved.baseline) < 0.02
      && row.left <= saved.left + 0.02 && row.right >= saved.right - 0.02 && row.pitch === saved.pitch)) {
      throw new Error("Previously measured main text could not be reproduced");
    }
  }
  preserveKnownCommentary(entry, next.page, ["rashi", "tosafot", "other"]);
  next.previousClassification = entry;
}

export function checkOverlap(page) {
  const kinds = ["main", "rashi", "tosafot", "other"];
  for (let first = 0; first < kinds.length; first++) for (let second = first + 1; second < kinds.length; second++) {
    for (const a of page.groups[kinds[first]] || []) for (const b of page.groups[kinds[second]] || []) {
      const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const height = Math.min(a.baseline + a.pitch / 2, b.baseline + b.pitch / 2) - Math.max(a.baseline - a.pitch / 2, b.baseline - b.pitch / 2);
      if (width > 0.1 && height > 0.1) throw new Error(`overlap between ${kinds[first]} and ${kinds[second]}`);
    }
  }
}
const definitions = [
  { slug: "horayos", title: "Horayot", order: "Nezikin", count: 25, mainSize: 12.24, mainPitch: 10.66825, commentaryPitch: 8.69562, tosafotPitch: 6.72 },
  { slug: "rosh-hashanah", title: "Rosh Hashanah", order: "Moed", count: 67, mainSize: 13.68, mainPitch: 11.88, commentaryPitch: 10.44 },
];

export function decodePdfText(text) {
  if (/[\u00c0-\u00fa]/.test(text) && [...text].every((character) => character.charCodeAt(0) < 256)) {
    return [...decoder.decode(Buffer.from(text, "latin1"))].reverse().join("");
  }
  return text;
}

export function normalizeHebrew(text) {
  return text.normalize("NFD").replace(/[^\u05d0-\u05ea]/g, "");
}

export function groupRows(items, tolerance = 0.8) {
  const rows = [];
  for (const item of [...items].sort((first, second) => second.transform[5] - first.transform[5])) {
    let row = rows.find((candidate) => Math.abs(candidate.baseline - item.transform[5]) < tolerance);
    if (!row) {
      row = { baseline: item.transform[5], left: Infinity, right: -Infinity, items: [] };
      rows.push(row);
    }
    row.left = Math.min(row.left, item.transform[4]);
    row.right = Math.max(row.right, item.transform[4] + item.width);
    row.items.push(item);
  }
  return rows;
}

export function splitRuns(items) {
  const runs = [];
  for (const item of items) {
    let run = runs.at(-1);
    if (!run || item.transform[5] - run.at(-1).transform[5] > 30) {
      run = [];
      runs.push(run);
    }
    run.push(item);
  }
  return runs;
}

export function matchScore(items, reference) {
  if (!reference) return 0;
  const fragments = items.map((item) => decodePdfText(item.str));
  const rows = groupRows(items).map((row) => row.items.sort((first, second) => second.transform[4] - first.transform[4]).map((item) => decodePdfText(item.str)).join(" "));
  return [...fragments, ...rows].reduce((score, fragment) => {
    const text = normalizeHebrew(fragment);
    return score + (text.length >= 8 && reference.includes(text) ? text.length : 0);
  }, 0);
}

export function splitCommentaryRuns(items, references, name) {
  const kinds = ["rashi", "tosafot", "other"];
  const supportedKinds = (part) => {
    const fragments = groupRows(part).map((row) => normalizeHebrew([...row.items]
      .sort((first, second) => second.transform[4] - first.transform[4]).map((item) => decodePdfText(item.str)).join(" ")));
    return kinds.filter((kind) => {
      const matched = new Set(fragments.filter((text) => text.length >= 8 && references[kind]?.includes(text)));
      return matched.size >= 2 && [...matched].reduce((sum, text) => sum + text.length, 0) >= 32;
    });
  };
  const independentKind = (part) => {
    const fragments = groupRows(part).map((row) =>
      [...row.items].sort((first, second) => second.transform[4] - first.transform[4]).map((item) => decodePdfText(item.str)).join(" "));
    const evidence = Object.fromEntries(kinds.map((kind) => {
      const unique = new Set(fragments.map(normalizeHebrew).filter((text) => text.length >= 8 && references[kind]?.includes(text)
        && !kinds.some((other) => other !== kind && references[other]?.includes(text))));
      return [kind, { count: unique.size, letters: [...unique].reduce((sum, text) => sum + text.length, 0) }];
    }));
    const scores = Object.fromEntries(kinds.map((kind) => [kind, matchScore(part, references[kind])]));
    const candidates = kinds.filter((kind) => evidence[kind].count >= 2 && evidence[kind].letters >= 32
      && kinds.every((other) => other === kind || scores[kind] >= 4 * scores[other]));
    if (candidates.length !== 1) return null;
    try {
      return identifyRun(part, references, name).kind === candidates[0] ? candidates[0] : null;
    } catch {
      return null;
    }
  };
  const bounds = (part) => ({
    left: Math.min(...part.map((item) => item.transform[4])),
    right: Math.max(...part.map((item) => item.transform[4] + item.width)),
    bottom: Math.min(...part.map((item) => item.transform[5])),
    top: Math.max(...part.map((item) => item.transform[5])),
  });
  return splitRuns(items).flatMap((run) => {
    const cuts = [];
    let conflictingOwnership = false;
    for (let index = 1; index < run.length; index++) {
      const first = run.slice(0, index), second = run.slice(index);
      const firstKind = independentKind(first), secondKind = independentKind(second);
      const firstBounds = bounds(first), secondBounds = bounds(second);
      const verticalGap = Math.max(firstBounds.bottom - secondBounds.top, secondBounds.bottom - firstBounds.top);
      const horizontalGap = Math.max(firstBounds.left - secondBounds.right, secondBounds.left - firstBounds.right);
      if (!firstKind || !secondKind) {
        if ((verticalGap > 30 || horizontalGap > 20)
          && ((firstKind && supportedKinds(second).some((kind) => kind !== firstKind))
            || (secondKind && supportedKinds(first).some((kind) => kind !== secondKind)))) {
          throw new Error(`${name}: ambiguous commentary substream boundaries: separated block lacks independent ownership`);
        }
        continue;
      }
      if (firstKind === secondKind) continue;
      conflictingOwnership = true;
      if (verticalGap <= 30 && horizontalGap <= 20) continue;
      cuts.push(index);
    }
    if (cuts.length > 1 || (!cuts.length && conflictingOwnership)) throw new Error(`${name}: ambiguous commentary substream boundaries`);
    return cuts.length ? [run.slice(0, cuts[0]), run.slice(cuts[0])] : [run];
  });
}

export function decodeMainGlyphText(text) {
  const encoded = [..."\u00ce\u00c8\u0005\u00c2\u201e\u00af\u00cc\u00c1\u00d3\u02d8\u00b7\u00da\u02d9\u00ca\u2030\u2021\u00cf\u00cd\u00d9\u02dc\u201a\u00d4"];
  const decoded = [..."\u05db\u05d9\u05e0\u05d5\u05d3\u05e8\u05dd\u05d7\u05de\u05e9\u05d1\u05e2\u05ea\u05d6\u05d4\u05d0\u05dc\u05da\u05e4\u05e7\u05d2\u05df"];
  const glyphs = new Map(encoded.map((character, index) => [character, decoded[index]]));
  return [...text].reverse().map((character) => glyphs.get(character) || (/^[\s.,:;'"()\-]$/.test(character) ? character : "|")).join("");
}

export function matchMainGlyphs(items, reference) {
  const matches = new Set();
  for (const item of items) {
    const text = decodeMainGlyphText(item.str);
    for (const part of text.split("|")) {
      const fragment = normalizeHebrew(part);
      if (fragment.length >= 10 && reference.includes(fragment)) matches.add(fragment);
    }
  }
  return { fragments: matches.size, letters: [...matches].reduce((sum, fragment) => sum + fragment.length, 0) };
}

export function resolveMainStreamFragments(items, streams, mainItems, mainRows, pitch, references, commentaryPitch = pitch) {
  if (!references.main) return [];
  const rows = groupRows(mainItems);
  const distance = (item, row) => Math.max(0, row.left - item.transform[4] - item.width, item.transform[4] - row.right);
  const nearCommentary = (item) => streams.some((stream) => groupRows(stream.run, 2).some((row) =>
    Math.abs(row.baseline - item.transform[5]) < 2 && distance(item, row) < 20));
  const fragmentMatches = (item, reference) => reference && [decodePdfText(item.str), decodeMainGlyphText(item.str)]
    .filter((text) => !text.includes("|")).map(normalizeHebrew).some((text) => text.length >= 8 && reference.includes(text));
  const conflictingCommentary = (item) => ["rashi", "tosafot", "other"].some((kind) => fragmentMatches(item, references[kind]));
  const contextMatch = (row, radius = 3.1) => matchMainGlyphs(rows.filter((candidate) => Math.abs(candidate.baseline - row.baseline) < pitch * radius)
    .flatMap((candidate) => candidate.items), references.main || "");
  const previousRows = new Map(streams.map((stream) => [stream, groupRows(stream.expanded, 2).map((row) => ({
    baseline: row.baseline, left: row.left, right: row.right, pitch: commentaryPitch,
    fragments: row.items.map((item) => ({ itemIndex: items.indexOf(item), baseline: item.transform[5], left: item.transform[4], right: item.transform[4] + item.width })),
  }))]));
  const provenance = (item, stream, evidence) => ({ previousKind: stream.kind, frameRow: lines([item], commentaryPitch, stream.kind, 2)[0],
    previousRow: previousRows.get(stream).find((row) => row.fragments.some((fragment) => fragment.itemIndex === items.indexOf(item))),
    mainContext: evidence, mainSourceSha256: createHash("sha256").update(references.main).digest("hex") });
  const ownership = [];
  for (const stream of streams) {
    const detached = stream.expanded.filter((item) => !stream.run.includes(item));
    for (const item of detached) {
      const nearby = rows.filter((row) => Math.abs(row.baseline - item.transform[5]) < 2 && distance(item, row) < 20);
      if (nearby.length !== 1 || nearCommentary(item)) continue;
      const markerParts = detached.filter((part) => Math.abs(part.transform[5] - item.transform[5]) < 0.02
        && Math.max(0, item.transform[4] - part.transform[4] - part.width, part.transform[4] - item.transform[4] - item.width) < 2);
      const marker = markerParts.every((part) => part.height < pitch && part.width < pitch)
        && distance(item, nearby[0]) < 5 && /^[\u05d0-\u05ea]\[$/.test([...markerParts].sort((first, second) => second.transform[4] - first.transform[4]).map((part) => decodePdfText(part.str)).join(""));
      const directMatch = fragmentMatches(item, references.main);
      if ((!directMatch && !marker) || conflictingCommentary(item)) throw new Error("ambiguous detached fragment near main text: direct ownership not established");
      const evidence = contextMatch(nearby[0]);
      if (evidence.fragments < 2 || evidence.letters < 30) throw new Error("ambiguous detached fragment near main text");
      const target = mainRows.find((row) => row.baseline === nearby[0].baseline);
      target.left = Math.min(target.left, item.transform[4]);
      target.right = Math.max(target.right, item.transform[4] + item.width);
      target.top = Math.max(target.top, item.transform[5] + item.height);
      target.bottom = Math.min(target.bottom, item.transform[5] - item.height / 4);
      stream.expanded = stream.expanded.filter((candidate) => candidate !== item);
      ownership.push({ itemIndex: items.indexOf(item), kind: "main", basis: directMatch ? "direct-main-source-unique-row-and-source-context" : "bounded-main-footnote-marker-and-source-context",
        ...provenance(item, stream, evidence) });
    }
  }
  const last = rows.at(-1);
  if (!last || !references.nextMain || !references.main) return ownership;
  const lastIndex = Math.max(...last.items.map((item) => items.indexOf(item)));
  const firstCommentary = Math.min(...streams.map((stream) => items.indexOf(stream.run[0])));
  const trailing = streams.flatMap((stream) => stream.expanded.filter((item) => !stream.run.includes(item)
    && items.indexOf(item) > lastIndex && items.indexOf(item) < firstCommentary
    && last.baseline - item.transform[5] > pitch * 0.6 && last.baseline - item.transform[5] < pitch * 1.2
    && item.transform[4] >= last.left - 0.1 && item.transform[4] + item.width <= last.right + 0.1));
  if (trailing.length !== 1 || nearCommentary(trailing[0])) return ownership;
  const catchword = trailing[0], decoded = decodeMainGlyphText(catchword.str), text = normalizeHebrew(decoded);
  const evidence = contextMatch(last, 4.1);
  if (decoded.includes("|") || text.length < 2 || !references.nextMain.startsWith(text)
    || conflictingCommentary(catchword) || evidence.fragments < 2 || evidence.letters < 30) return ownership;
  const previousStream = streams.find((stream) => stream.expanded.includes(catchword));
  for (const stream of streams) stream.expanded = stream.expanded.filter((item) => item !== catchword);
  ownership.push({ itemIndex: items.indexOf(catchword), kind: "catchword", text, basis: "bounded-main-tail-next-source-and-current-context",
    left: catchword.transform[4], right: catchword.transform[4] + catchword.width, baseline: catchword.transform[5], height: catchword.height,
    ...provenance(catchword, previousStream, evidence), nextMainSourceSha256: createHash("sha256").update(references.nextMain).digest("hex") });
  return ownership;
}

export function resolveCommentaryCatchwords(items, streams, pitch, references) {
  const ownership = [];
  const fingerprint = (source) => source?.text && /^[a-f0-9]{64}$/.test(source.sha256 || "")
    && createHash("sha256").update(JSON.stringify([source.text, source.openingWord])).digest("hex") === source.sha256
    && /^[a-f0-9]{64}$/.test(source.contentSha256 || "") && source.tractate
    && Number.isInteger(source.revision) && source.revision > 0 && source.title
    && source.source === `https://he.wikisource.org/?oldid=${source.revision}`;
  const pageIndex = (amud) => /^(\d+)([ab])$/.test(amud || "") ? Number(amud.slice(0, -1)) * 2 + (amud.endsWith("b") ? 1 : 0) : NaN;
  for (const stream of streams) {
    const sources = references.commentarySources?.[stream.kind];
    if (!["rashi", "tosafot"].includes(stream.kind) || !fingerprint(sources?.current) || !fingerprint(sources?.next)
      || sources.current.tractate !== sources.next.tractate || sources.current.commentary !== stream.kind || sources.next.commentary !== stream.kind
      || pageIndex(sources.next.amud) !== pageIndex(sources.current.amud) + 1) continue;
    const rows = groupRows([...new Set(stream.expanded)], 2);
    const terminal = rows.at(-1), preceding = rows.at(-2);
    if (!terminal || !preceding || terminal.items.length !== 1) continue;
    const catchword = terminal.items[0], decoded = decodePdfText(catchword.str).trim(), text = normalizeHebrew(decoded);
    if (stream.run.at(-1) !== catchword || streams.filter((candidate) => candidate.expanded.includes(catchword)).length !== 1
      || !/^[\u05d0-\u05ea]{2,8}$/.test(decoded) || text !== sources.next.openingWord || !sources.next.text.startsWith(text)
      || terminal.right - terminal.left > pitch * 4 || catchword.height > pitch * 1.2 || !(catchword.height > 0)
      || preceding.baseline - terminal.baseline < pitch * 0.8 || preceding.baseline - terminal.baseline > pitch * 1.2
      || terminal.left - preceding.left < pitch * 0.8 || terminal.left - preceding.left > pitch * 2
      || terminal.right > preceding.right + 0.02) continue;
    const precedingText = [...preceding.items].sort((first, second) => second.transform[4] - first.transform[4]).map((item) => decodePdfText(item.str)).join(" ");
    const ending = normalizeHebrew(precedingText);
    if (!/[.:]\s*$/.test(precedingText) || ending.length < 8 || !sources.current.text.endsWith(ending)) continue;
    if (references[stream.kind]?.includes(ending + text)) continue;
    const body = stream.expanded.filter((item) => item !== catchword);
    const unique = new Set(groupRows(body, 2).map((row) => normalizeHebrew([...row.items].sort((first, second) => second.transform[4] - first.transform[4])
      .map((item) => decodePdfText(item.str)).join(" "))).filter((fragment) => fragment.length >= 8 && sources.current.text.includes(fragment)
      && !["main", "rashi", "tosafot", "other"].some((kind) => kind !== stream.kind && references[kind]?.includes(fragment))));
    if (unique.size < 2 || [...unique].reduce((sum, fragment) => sum + fragment.length, 0) < 32) continue;
    stream.expanded = body;
    const provenance = ({ text: sourceText, openingWord, ...source }) => source;
    ownership.push({ itemIndex: items.indexOf(catchword), kind: "catchword", commentary: stream.kind, text,
      basis: "standalone-commentary-tail-current-source-ending-and-fingerprinted-next-opening",
      currentSource: provenance(sources.current), nextSource: provenance(sources.next),
      frameRow: lines([catchword], pitch, stream.kind, 2)[0] });
  }
  return ownership;
}

function lines(items, pitch, kind, tolerance) {
  return groupRows(items, tolerance).map(({ baseline, left, right, items: fragments }) => ({
    baseline, left, right, pitch, kind,
    top: Math.max(baseline + pitch / 2, ...fragments.map((fragment) => fragment.transform[5] + fragment.height)),
    bottom: Math.min(baseline - pitch / 2, ...fragments.map((fragment) => fragment.transform[5] - fragment.height / 4)),
    tallFragments: fragments.filter((fragment) => fragment.height > pitch * 1.4).map((fragment) => ({
      left: fragment.transform[4], right: fragment.transform[4] + fragment.width,
      top: fragment.transform[5] + fragment.height * 0.65, bottom: fragment.transform[5] - fragment.height / 4,
    })),
  }));
}

function itemsOfSize(items, sizes) {
  return items.filter((item) => sizes.some((size) => Math.abs(item.height - size) < 0.02));
}

export function includeStreamFragments(items, run, sizes, start) {
  const end = items.indexOf(run.at(-1));
  if (end < start) throw new Error("Commentary stream is not in PDF text order");
  return [...run, ...itemsOfSize(items.slice(start, end + 1), sizes)];
}

export function redistributeLeadingFragments(items, previous, current, { references = {}, mainRows = [] } = {}) {
  const first = items.indexOf(current.run[0]);
  const leading = current.expanded.filter((item) => items.indexOf(item) < first);
  const previousRows = groupRows(previous.run, 2);
  const currentRows = groupRows(current.run, 2);
  const distance = (fragment, rows, verticalTolerance) => Math.min(Infinity, ...rows.filter((row) => Math.abs(row.baseline - fragment.baseline) < verticalTolerance)
    .map((row) => Math.max(0, row.left - fragment.right, fragment.left - row.right)));
  const fragments = groupRows(leading, 2).flatMap((row) => {
    const segments = [];
    for (const item of [...row.items].sort((firstItem, secondItem) => firstItem.transform[4] - secondItem.transform[4])) {
      let segment = segments.at(-1);
      if (!segment || item.transform[4] - segment.right >= 20) {
        segment = { baseline: row.baseline, left: item.transform[4], right: item.transform[4] + item.width, items: [] };
        segments.push(segment);
      }
      segment.right = Math.max(segment.right, item.transform[4] + item.width);
      segment.items.push(item);
    }
    return segments;
  });
  for (const fragment of fragments) {
    if (fragment.baseline > previous.run.at(-1).transform[5] + 2) continue;
    const previousDistance = distance(fragment, previousRows, 15);
    if (previousDistance < 20 && previousDistance < distance(fragment, currentRows, 2)) {
      if (previous.kind !== current.kind && references[current.kind] && [fragment.items, ...fragment.items.map((item) => [item])].some((items) => {
        const currentScore = matchScore(items, references[current.kind]);
        return currentScore > matchScore(items, references[previous.kind]);
      })) continue;
      if (distance(fragment, mainRows, 2) < 20 && !matchScore(fragment.items, references[previous.kind])) throw new Error("ambiguous leading fragment near main text");
      const moved = new Set(fragment.items);
      previous.expanded.push(...fragment.items);
      previousRows.push(fragment);
      current.expanded = current.expanded.filter((item) => !moved.has(item));
    }
  }
}

export function commentarySource(definition, work) {
  const file = `json/Talmud/Bavli/Rishonim on Talmud/${work}/Seder ${definition.order}/${work} on ${definition.title}/Hebrew/merged.json`;
  return archive + file.split("/").map(encodeURIComponent).join("/");
}

export async function loadTexts(definition, { works = ["Rashi", "Tosafot"], fetcher = fetch } = {}) {
  const texts = {};
  for (const work of works) {
    const response = await fetcher(commentarySource(definition, work), { signal: AbortSignal.timeout(60000) });
    if (!response.ok) throw new Error(`${work} on ${definition.title}: HTTP ${response.status}`);
    const data = await response.json();
    if (data.title !== `${work} on ${definition.title}` || !Array.isArray(data.text)) throw new Error(`Unexpected ${work} export`);
    texts[work.toLowerCase()] = data.text.map((segments) => Array.isArray(segments) ? normalizeHebrew(segments.flat(Infinity).join(" ")) : undefined);
  }
  return texts;
}

export async function loadMainTexts(definition) {
  const special = {
    shekalim: ["Jerusalem Talmud Shekalim", "json/Talmud/Yerushalmi/Seder Moed/Jerusalem Talmud Shekalim/Hebrew/Venice Edition.json"],
    kinim: ["Mishnah Kinnim", "json/Mishnah/Seder Kodashim/Mishnah Kinnim/Hebrew/Mishnah, ed. Romm, Vilna 1913.json"],
    tamid: ["Tamid", "json/Talmud/Bavli/Seder Kodashim/Tamid/Hebrew/Wikisource Talmud Bavli.json"],
    middos: ["Mishnah Middot", "json/Mishnah/Seder Kodashim/Mishnah Middot/Hebrew/Mishnah, ed. Romm, Vilna 1913.json"],
  }[definition.slug];
  const title = special?.[0] || definition.title;
  const file = special?.[1] || `json/Talmud/Bavli/Seder ${definition.order}/${definition.title}/Hebrew/merged.json`;
  const response = await fetch(archive + file.split("/").map(encodeURIComponent).join("/"), { signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error(`${title}: HTTP ${response.status}`);
  const data = await response.json();
  if (data.title !== title || !Array.isArray(data.text)) throw new Error(`Unexpected ${title} export`);
  return {
    scope: special ? "tractate" : "page",
    source: archive + file.split("/").map(encodeURIComponent).join("/"),
    texts: special ? [normalizeHebrew(data.text.flat(Infinity).join(" "))] : data.text.map((segments) => normalizeHebrew((segments || []).flat(Infinity).join(" "))),
  };
}

export async function processMainPage(definition, index, reference, pdfBytes) {
  const daf = Math.floor(index / 2) + 2;
  const side = index % 2 ? "b" : "a";
  const name = `${definition.slug}-${daf}${side}`;
  const packageUrl = import.meta.resolve("pdfjs-dist/package.json");
  const task = getDocument({
    data: new Uint8Array(pdfBytes),
    standardFontDataUrl: fileURLToPath(new URL("standard_fonts/", packageUrl)),
    wasmUrl: fileURLToPath(new URL("wasm/", packageUrl)),
  });
  try {
    const document = await task.promise;
    if (document.numPages !== 1) throw new Error(`${name}: expected one page`);
    const page = await document.getPage(1);
    const items = (await page.getTextContent()).items.filter((item) => item.str?.trim() && item.width > 0 && item.height > 0);
    const mainItems = itemsOfSize(items, [definition.mainSize]);
    const evidence = matchMainGlyphs(mainItems, reference);
    if (evidence.fragments < 2 || evidence.letters < 30) throw new Error(`${name}: insufficient main-text match`);
    const frameRows = definition.frameSizes ? lines(itemsOfSize(items, definition.frameSizes), definition.framePitch, "unclassified") : [];
    return { name, sha256: createHash("sha256").update(pdfBytes).digest("hex"), view: page.view, groups: { main: lines(mainItems, definition.mainPitch, "main"), rashi: [], tosafot: [] }, frameRows, matches: [], mainMatch: evidence };
  } finally {
    await task.destroy();
  }
}

export function identifyRun(run, references, name) {
  const scores = Object.fromEntries(["rashi", "tosafot", "other"].map((kind) => [kind, matchScore(run, references[kind])]));
  const [kind, runnerUp] = Object.keys(scores).sort((first, second) => scores[second] - scores[first]);
  if (scores[kind] < 16 || scores[kind] < 2 * scores[runnerUp]) throw new Error(`${name}: ambiguous commentary stream ${JSON.stringify(scores)}`);
  return { kind, scores, ...(kind === "other" && references.otherSource ? { source: references.otherSource } : {}) };
}

export function identifyCommentaryRun(items, run, sizes, references, name) {
  try {
    return identifyRun(run, references, name);
  } catch (error) {
    if (!error.message.startsWith(`${name}: ambiguous commentary stream`)) throw error;
    if (!references.rashi || !references.tosafot) throw error;
    const scored = (fragments) => Object.fromEntries(["rashi", "tosafot", "other"].map((kind) => [kind, matchScore(fragments, references[kind])]));
    const bodyScores = scored(run);
    const [bodyKind, bodyRunner] = Object.keys(bodyScores).sort((first, second) => bodyScores[second] - bodyScores[first]);
    if (bodyScores[bodyKind] < 16 || bodyScores[bodyKind] <= bodyScores[bodyRunner]) throw error;
    const first = items.indexOf(run[0]);
    const last = items.indexOf(run.at(-1));
    if (first < 0 || last < first) throw new Error("Commentary stream is not in PDF text order");
    const runItems = new Set(run);
    const supplements = itemsOfSize(items.slice(first, last + 1), sizes).filter((item) => !runItems.has(item) && run.some((anchor) =>
      Math.abs(item.transform[5] - anchor.transform[5]) < 2 && Math.max(0, anchor.transform[4] - item.transform[4] - item.width, item.transform[4] - anchor.transform[4] - anchor.width) < 20));
    if (!supplements.length) throw error;
    const supplementalMatch = identifyRun(supplements, references, name);
    if (supplementalMatch.kind !== bodyKind) throw error;
    const combinedMatch = identifyRun([...run, ...supplements], references, name);
    if (combinedMatch.kind !== bodyKind) throw error;
    return combinedMatch;
  }
}

export function classifyHorayotTosafot(amud, page, reference) {
  const match = /^(\d+)([ab])$/.exec(amud);
  if (!match) throw new Error(`Invalid Horayot amud: ${amud}`);
  const afterTosafot = Number(match[1]) > 8;
  const detected = page.groups.tosafot.length > 0;
  const rashiRuns = page.matches.filter((entry) => entry.kind === "rashi").length;
  const decision = detected && reference ? "present" : afterTosafot && !reference && !detected && rashiRuns === 2 ? "absent" : "unknown";
  return {
    version: 1, state: "processed", sourceType: "sefaria",
    source: "https://github.com/Sefaria/Sefaria-Export-Archive/tree/3f1013631fdfe452e953a93a2c5f921319e394ed",
    sourceStatus: reference ? "present" : "absent", decision,
    basis: decision === "present" ? "sefaria-text-and-pdf-match" : decision === "absent" ? "historical-horayot-pdf-layout" : null,
    pdfSha256: page.sha256,
  };
}

export async function processPage(definition, index, references, pdfBytes) {
  const daf = Math.floor(index / 2) + 2;
  const side = index % 2 ? "b" : "a";
  const name = `${definition.slug}-${daf}${side}`;
  const bytes = pdfBytes || await readFile(join("results", "pdfs", `${name}.pdf`));
  const packageUrl = import.meta.resolve("pdfjs-dist/package.json");
  const task = getDocument({
    data: new Uint8Array(bytes),
    standardFontDataUrl: fileURLToPath(new URL("standard_fonts/", packageUrl)),
    wasmUrl: fileURLToPath(new URL("wasm/", packageUrl)),
  });
  try {
    const document = await task.promise;
    if (document.numPages !== 1) throw new Error(`${name}: expected one page`);
    const page = await document.getPage(1);
    const items = (await page.getTextContent()).items.filter((item) => item.str?.trim() && item.width > 0 && item.height > 0);
    const main = lines(itemsOfSize(items, [definition.mainSize]), definition.mainPitch, "main");
    if (!main.length) throw new Error(`${name}: main type not found`);
    const groups = { main, rashi: [], tosafot: [], other: [] };
    const matches = [];
    let fragmentOwnership = [];
    const frameRows = [];
    if (definition.slug === "horayos") {
      const rashiRuns = splitRuns(itemsOfSize(items, [9.84]));
      if (rashiRuns.length !== 2) throw new Error(`${name}: expected two Rashi runs, found ${rashiRuns.length}`);
      for (const run of rashiRuns) {
        const result = identifyRun(run, references, name);
        if (result.kind !== "rashi") throw new Error(`${name}: side commentary did not match Rashi`);
        matches.push(result);
        groups.rashi.push(...lines(run, definition.commentaryPitch, "rashi"));
      }
      let tosafot = itemsOfSize(items, [7.56]);
      if (index === 0) tosafot = tosafot.filter((item) => item.transform[5] < 480);
      if (tosafot.length) {
        const result = identifyRun(tosafot, references, name);
        if (result.kind !== "tosafot") throw new Error(`${name}: lower commentary did not match Tosafot`);
        matches.push(result);
        const start = Math.max(0, items.indexOf(tosafot[0]) - 2);
        const expanded = includeStreamFragments(items, tosafot, [7.08, 8.04], start).filter((item) => index !== 0 || item.transform[5] < 480);
        if (expanded.some((item) => item.transform[4] < 330 && item.transform[4] + item.width > 330)) throw new Error(`${name}: Tosafot crosses the column divider`);
        for (const side of ["left", "right"]) {
          const column = expanded.filter((item) => side === "left" ? item.transform[4] < 330 : item.transform[4] >= 330);
          groups.tosafot.push(...lines(column, definition.tosafotPitch, "tosafot"));
        }
      }
    } else {
      const runs = splitCommentaryRuns(itemsOfSize(items, definition.commentarySizes || [11.16, 11.4]), references, name);
      if (!runs.length) throw new Error(`${name}: commentary type not found`);
      let start = 0;
      const streams = [];
      for (const run of runs) {
        const boldSizes = definition.boldSizes || [8.88, 8.94, 11.88, 11.94, 13.92, 16.32, 16.38];
        const result = identifyCommentaryRun(items, run, boldSizes, references, name);
        matches.push(result);
        const rows = groupRows(run);
        const expanded = includeStreamFragments(items, run, boldSizes, start).filter((item) => {
          if (!(definition.adjacentBoldSizes || [13.92]).some((size) => Math.abs(item.height - size) < 0.02)) return true;
          return rows.some((row) => Math.abs(row.baseline - item.transform[5]) < 2 && Math.max(0, row.left - item.transform[4] - item.width, item.transform[4] - row.right) < 20);
        });
        const stream = { run, expanded, kind: result.kind, match: result };
        if (streams.length) redistributeLeadingFragments(items, streams.at(-1), stream, { references, mainRows: main });
        streams.push(stream);
        start = items.indexOf(run.at(-1)) + 1;
      }
      fragmentOwnership = resolveMainStreamFragments(items, streams, itemsOfSize(items, [definition.mainSize]), main, definition.mainPitch, references, definition.commentaryPitch);
      const catchwords = resolveCommentaryCatchwords(items, streams, definition.commentaryPitch, references);
      fragmentOwnership.push(...catchwords);
      frameRows.push(...catchwords.map((entry) => entry.frameRow));
      for (const stream of streams) {
        const rows = lines(stream.expanded, definition.commentaryPitch, stream.kind, 2);
        stream.match.rows = rows.map(({ baseline, left, right }) => ({ baseline, left, right }));
        groups[stream.kind].push(...rows);
      }
    }
    return { name, sha256: createHash("sha256").update(bytes).digest("hex"), view: page.view, groups, matches,
      ...(fragmentOwnership.length ? { fragmentOwnership } : {}), ...(frameRows.length ? { frameRows } : {}) };
  } finally {
    await task.destroy();
  }
}

export function calculateFrame(pages, { horizontal = 0, vertical = 0 } = {}) {
  const all = pages.flatMap((page) => [...Object.values(page.groups).flat(), ...(page.frameRows || [])]);
  if (!all.length) throw new Error("No measured lines");
  return {
    left: Math.min(...all.map((row) => row.left)) - horizontal,
    right: Math.max(...all.map((row) => row.right)) + horizontal,
    bottom: Math.min(...all.map((row) => row.bottom ?? row.baseline - row.pitch / 2)) - vertical,
    top: Math.max(...all.map((row) => row.baseline + row.pitch * 0.7)) + vertical,
  };
}

export function calculateAreas(pages, frame) {
  const frameArea = (frame.right - frame.left) * (frame.top - frame.bottom);
  if (!(frameArea > 0)) throw new Error("Invalid reference rectangle");
  for (const page of pages) {
    page.areas = {};
    for (const [kind, rows] of Object.entries(page.groups)) {
      const area = rows.reduce((sum, row) => sum + (row.right - row.left) * row.pitch, 0);
      page.areas[kind] = { rows: rows.length, area, fraction: area / frameArea };
    }
  }
  return frameArea;
}

async function main() {
  const pages = [];
  for (const definition of definitions) {
    const texts = await loadTexts(definition);
    for (let index = 0; index < definition.count; index++) {
      const references = { rashi: texts.rashi[index + 2] || "", tosafot: texts.tosafot[index + 2] || "" };
      pages.push(await processPage(definition, index, references));
    }
  }
  const totals = {};
  const frames = {};
  const frameAreas = {};
  for (const definition of definitions) {
    const selected = pages.filter((page) => page.name.startsWith(`${definition.slug}-`));
    frames[definition.slug] = calculateFrame(selected, { horizontal: 2, vertical: 2 });
    frameAreas[definition.slug] = calculateAreas(selected, frames[definition.slug]);
    totals[definition.slug] = Object.fromEntries(["main", "rashi", "tosafot"].map((kind) => [kind, selected.reduce((sum, page) => sum + page.areas[kind].fraction, 0)]));
  }
  const report = { frames, frameAreas, definitions, totals, pages, warning: "Exploratory line-box estimates; ornaments and unrecognized type variants may be omitted." };
  await mkdir("results", { recursive: true });
  await writeFile(join("results", "corpus-measurements.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ frames, frameAreas, totals, pages: pages.length }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();