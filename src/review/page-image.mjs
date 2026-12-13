// Renders a cached side to PNG and converts measured rows to image rectangles (shared by the review server and snapshot.mjs).
import { createCanvas } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { getCachedPdf } from "../pdf-cache.mjs";
import { tractates } from "../shas-catalog.mjs";

export const kinds = ["main", "rashi", "tosafot", "other"];
export const colors = { main: "#c64f54", rashi: "#4775bf", tosafot: "#3d9665", other: "#a575a5" };

export async function loadPdf(slug, amud, expectedHash) {
  const tractate = tractates.find((book) => book.slug === slug);
  return (await getCachedPdf(tractate, amud, { expectedHash, cacheOnly: true })).bytes;
}

export async function renderPdf(bytes, scale = 1.5) {
  const task = getDocument({ data: new Uint8Array(bytes) });
  try {
    const page = await (await task.promise).getPage(1);
    const viewport = page.getViewport({ scale });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
    const rectangle = ([x1, y1, x2, y2]) => {
      const [firstX, firstY] = viewport.convertToViewportPoint(x1, y1);
      const [secondX, secondY] = viewport.convertToViewportPoint(x2, y2);
      return { x: Math.min(firstX, secondX), y: Math.min(firstY, secondY), width: Math.abs(secondX - firstX), height: Math.abs(secondY - firstY) };
    };
    const rows = (groups) => Object.fromEntries(kinds.map((kind) => [kind, (groups?.[kind] || [])
      .map((row) => rectangle([row.left, row.baseline - row.pitch / 2, row.right, row.baseline + row.pitch / 2]))]));
    return { canvas, width: viewport.width, height: viewport.height, rectangle, rows };
  } finally {
    await task.destroy();
  }
}

export function drawRows(context, regions, { alpha = 0.3 } = {}) {
  for (const kind of kinds) for (const box of regions[kind] || []) {
    context.globalAlpha = alpha;
    context.fillStyle = colors[kind];
    context.fillRect(box.x, box.y, box.width, box.height);
    context.globalAlpha = 1;
    context.strokeStyle = colors[kind];
    context.lineWidth = 1;
    context.strokeRect(box.x, box.y, box.width, box.height);
  }
}
