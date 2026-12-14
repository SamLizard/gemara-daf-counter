const colors = { main: "#c64f54", rashi: "#4775bf", tosafot: "#3d9665", other: "#a575a5" };
const names = { main: "Gemara + Mishnah", rashi: "Rashi", tosafot: "Tosafot", other: "Other" };
const categoryNames = {
  "after-failed": "After fails (side no longer measured)", "after-resolved": "After resolves an unmeasured side",
  "main-large": "Gemara changes > 2 points", "main-small": "Gemara changes ≤ 2 points",
  "commentary-large": "Rashi/Tosafot change > 2 points", "commentary-small": "Rashi/Tosafot change ≤ 2 points",
};
const $ = (id) => document.getElementById(id);
const key = (side) => `${side.tractate}:${side.amud}`;
const percent = (value) => typeof value === "number" ? `${(value * 100).toFixed(2)}` : "–";
let index = { sides: [], sets: [], flags: [], verdicts: {}, assessments: {} };
let setId = null;
const activeSet = () => index.sets.find((set) => set.id === setId);
const setChanges = () => activeSet()?.changes || [];
const setVerdicts = () => index.verdicts[setId] || {};
// My guesses exist only for the first comparison (current algorithm vs published).
const setAssessments = () => setId === "current-vs-published" ? index.assessments : {};
let mode = "flag", view = "both", current = null, shown = null, draft = null, sequence = 0;

async function api(path, payload) {
  const response = await fetch(path, payload ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) } : {});
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || `HTTP ${response.status}`);
  return result;
}
const options = (select, entries, value) => {
  select.replaceChildren(...entries.map(([id, label]) => new Option(label, id)));
  if (entries.some(([id]) => id === value)) select.value = value;
};

function setMode(next) {
  mode = next;
  document.querySelectorAll("nav button").forEach((button) => button.setAttribute("aria-selected", String(button.dataset.mode === mode)));
  document.querySelectorAll("[data-panel]").forEach((panel) => { panel.hidden = panel.dataset.panel !== mode; });
  if (mode === "flag") selectFromFlagControls();
  if (mode === "changes") refreshChanges();
  if (mode === "flags") listAllFlags();
}

function refreshSides() {
  const books = [...new Map(index.sides.map((side) => [side.tractate, side.title]))];
  options($("tractate"), books, current?.tractate ?? $("tractate").value);
  refreshAmudim();
}
function refreshAmudim() {
  const flagged = new Set(index.flags.map(key));
  options($("amud"), index.sides.filter((side) => side.tractate === $("tractate").value)
    .map((side) => [side.amud, `${side.amud}${flagged.has(key(side)) ? "  ⚑" : ""}`]), current?.amud);
}
function selectFromFlagControls() { open({ tractate: $("tractate").value, amud: $("amud").value }); }

function filteredChanges() {
  const category = $("category").value;
  if (category === "sample") return (activeSet()?.sample || []).map((id) => setChanges().find((change) => key(change) === id)).filter(Boolean);
  return setChanges().filter((change) => category === "all" || (category === "unreviewed" ? !setVerdicts()[key(change)]?.verdict : change.category === category));
}
function refreshSets() {
  options($("set"), index.sets.map((set) => [set.id, `${set.title} (${set.changes.length})`]), setId);
  setId = $("set").value || null;
  const set = activeSet();
  $("set-description").textContent = set ? `${set.description} Before: ${set.beforeDirectory || "published data"}. After: ${set.afterDirectory}.` : "No review set yet.";
}
function refreshChanges() {
  refreshSets();
  const counts = Object.groupBy(setChanges(), (change) => change.category);
  const unreviewed = setChanges().filter((change) => !setVerdicts()[key(change)]?.verdict).length;
  options($("category"), [...(activeSet()?.sample?.length ? [["sample", `Sample to check (${activeSet().sample.length})`]] : []), ["all", `All changes (${setChanges().length})`], ["unreviewed", `Not reviewed yet (${unreviewed})`],
    ...Object.keys(categoryNames).filter((id) => counts[id]).map((id) => [id, `${categoryNames[id]} (${counts[id].length})`])], $("category").value && [...$("category").options].length ? $("category").value : (activeSet()?.sample?.length ? "sample" : "all"));
  const list = filteredChanges();
  options($("change"), list.map((change) => [key(change), `${change.title} ${change.amud}${setVerdicts()[key(change)]?.verdict ? `  ✓ ${setVerdicts()[key(change)].verdict}` : ""}${setVerdicts()[key(change)]?.comment ? "  ✎" : ""}`]), current && key(current));
  $("change").disabled = !list.length;
  $("change-count").textContent = list.length ? `${$("change").selectedIndex + 1} of ${list.length}` : "No changes in this list. Run src/review/compare-runs.mjs after a candidate run.";
  if (list.length) selectChange();
  else { shown = null; render(); }
}
function selectChange() {
  const change = setChanges().find((entry) => key(entry) === $("change").value);
  if (!change) return;
  $("change-count").textContent = `${$("change").selectedIndex + 1} of ${$("change").options.length}`;
  $("fractions").replaceChildren(...Object.keys(colors).filter((kind) => change.before.fractions[kind] != null || change.after.fractions[kind] != null).map((kind) => {
    const row = document.createElement("tr");
    const delta = (change.after.fractions[kind] ?? 0) - (change.before.fractions[kind] ?? 0);
    row.innerHTML = `<td><span class="swatch" style="background:${colors[kind]}"></span>${names[kind]}</td><td>${percent(change.before.fractions[kind])}</td><td>${percent(change.after.fractions[kind])}</td><td>${delta > 0 ? "+" : ""}${(delta * 100).toFixed(2)}</td>`;
    return row;
  }));
  const moved = Object.entries(change.rows.moved).map(([pair, count]) => `${count} row${count > 1 ? "s" : ""} ${pair.replace("->", " → ")}`);
  $("row-summary").textContent = `${categoryNames[change.category]}. Status ${change.before.status} → ${change.after.status}. ${[...moved, change.rows.added && `${change.rows.added} new rows`, change.rows.removed && `${change.rows.removed} removed rows`].filter(Boolean).join(", ") || "Same rows."}${change.after.error ? ` After error: ${change.after.error}` : ""}`;
  const assessment = setAssessments()[key(change)];
  $("assessment").hidden = !assessment;
  if (assessment) $("assessment").textContent = `My guess: ${assessment.guess}. ${assessment.reason || ""}`;
  const verdict = setVerdicts()[key(change)];
  $("comment").value = verdict?.comment || "";
  $("saved").textContent = verdict ? `Saved${verdict.verdict ? `: ${verdict.verdict}` : ""}${verdict.comment ? " + comment" : ""}.` : "Not reviewed yet. Your choice and comment are saved as soon as you click or type.";
  document.querySelectorAll("[data-verdict]").forEach((button) => button.classList.toggle("on", verdict?.verdict === button.dataset.verdict));
  open(change);
}

async function open(side) {
  if (!side.tractate || !side.amud) return;
  const same = current && key(current) === key(side) && shown && shown.set === (mode === "changes" ? setId : null);
  current = { tractate: side.tractate, amud: side.amud };
  draft = null;
  listSideFlags();
  if (same) { render(); return; }
  const ticket = ++sequence;
  shown = null;
  $("status").textContent = `Loading ${side.tractate} ${side.amud}…`;
  render();
  try {
    const pageSet = mode === "changes" ? setId : null;
    const result = { ...(await api(`/api/page?${new URLSearchParams({ ...current, ...(pageSet ? { set: pageSet } : {}) })}`)), set: pageSet };
    if (ticket !== sequence) return;
    shown = result;
    $("status").textContent = `${index.sides.find((entry) => key(entry) === key(current))?.title} ${current.amud}`;
    render();
  } catch (error) {
    if (ticket === sequence) $("status").textContent = `Could not load: ${error.message}`;
  }
}

function svgRect(svg, box, attributes) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  for (const [name, value] of Object.entries({ ...box, ...attributes })) element.setAttribute(name, value);
  svg.append(element);
}
// Rows present on one side only, with a margin: the area the zoom shows.
let zoom = false;
function changedArea() {
  if (!shown?.after) return null;
  const id = (kind, box) => `${kind}|${box.x.toFixed(1)}|${box.y.toFixed(1)}|${box.width.toFixed(1)}|${box.height.toFixed(1)}`;
  const flat = (regions) => Object.entries(regions).flatMap(([kind, rows]) => rows.map((box) => ({ id: id(kind, box), box })));
  const first = flat(shown.before), second = flat(shown.after);
  const firstIds = new Set(first.map((row) => row.id)), secondIds = new Set(second.map((row) => row.id));
  const changed = [...first.filter((row) => !secondIds.has(row.id)), ...second.filter((row) => !firstIds.has(row.id))].map((row) => row.box);
  if (!changed.length) return null;
  const left = Math.min(...changed.map((box) => box.x)), top = Math.min(...changed.map((box) => box.y));
  const right = Math.max(...changed.map((box) => box.x + box.width)), bottom = Math.max(...changed.map((box) => box.y + box.height));
  const width = Math.max(right - left + 120, 320), height = Math.max(bottom - top + 120, 200);
  const x = Math.max(0, Math.min(shown.width - width, (left + right) / 2 - width / 2));
  const y = Math.max(0, Math.min(shown.height - height, (top + bottom) / 2 - height / 2));
  return { x, y, width: Math.min(width, shown.width), height: Math.min(height, shown.height) };
}
function render() {
  const pages = $("pages");
  pages.replaceChildren();
  if (!shown) return;
  const panels = mode !== "changes" ? [["published", shown.before]] : view === "both" ? [["before", shown.before], ["after", shown.after]] : [[view, shown[view]]];
  const area = (mode === "changes" && zoom && changedArea()) || { x: 0, y: 0, width: shown.width, height: shown.height };
  $("zoom").classList.toggle("on", zoom);
  for (const [label, regions] of panels) {
    const page = document.createElement("div");
    page.className = `page${mode === "flag" ? " drawing" : ""}`;
    page.innerHTML = `<svg viewBox="${area.x} ${area.y} ${area.width} ${area.height}"><image href="${shown.image}" x="0" y="0" width="${shown.width}" height="${shown.height}"/></svg><span class="label">${label}</span>`;
    const svg = page.querySelector("svg");
    if (!regions) svgRect(svg, { x: 0, y: 0, width: shown.width, height: shown.height }, { fill: "#888", "fill-opacity": "0.15" });
    for (const [kind, rows] of Object.entries(regions || {})) rows.forEach((box) => svgRect(svg, box, { fill: colors[kind], "fill-opacity": "0.25", stroke: colors[kind], "stroke-width": "0.6" }));
    index.flags.filter((flag) => key(flag) === key(current) && flag.rect).forEach((flag) => svgRect(svg, flag.rect, { fill: "none", stroke: "#d76a00", "stroke-width": "3", "stroke-dasharray": "8 4" }));
    if (draft) svgRect(svg, draft, { fill: "#d7000020", stroke: "#d70000", "stroke-width": "2" });
    if (mode === "flag") enableDrawing(svg);
    pages.append(page);
  }
}
function enableDrawing(svg) {
  const point = (event) => {
    const box = svg.getBoundingClientRect();
    return [(event.clientX - box.left) / box.width * shown.width, (event.clientY - box.top) / box.height * shown.height];
  };
  let start = null;
  svg.addEventListener("pointerdown", (event) => { start = point(event); svg.setPointerCapture(event.pointerId); event.preventDefault(); });
  svg.addEventListener("pointermove", (event) => {
    if (!start) return;
    const [x, y] = point(event);
    draft = { x: Math.min(x, start[0]), y: Math.min(y, start[1]), width: Math.abs(x - start[0]), height: Math.abs(y - start[1]) };
    render();
  });
  svg.addEventListener("pointerup", () => { start = null; if (draft && (draft.width < 4 || draft.height < 4)) { draft = null; render(); } });
}

function flagItem(flag, clickable) {
  const item = document.createElement("div");
  item.className = "flag";
  item.innerHTML = `<button type="button" aria-label="Delete flag">delete</button><strong></strong> <span class="note"></span><div></div>`;
  item.querySelector("strong").textContent = `${flag.tractate} ${flag.amud}`;
  item.querySelector(".note").textContent = `${flag.status}${flag.rect ? ", with rectangle" : ""}`;
  item.querySelector("div").textContent = flag.note || "(no note)";
  item.querySelector("button").addEventListener("click", async (event) => {
    event.stopPropagation();
    if (!confirm("Delete this flag?")) return;
    index.flags = await api("/api/flags", { id: flag.id, tractate: flag.tractate, amud: flag.amud, delete: true });
    listSideFlags(); listAllFlags(); refreshAmudim(); render();
  });
  if (clickable) { item.style.cursor = "pointer"; item.addEventListener("click", () => { current = flag; refreshSides(); setMode("flag"); }); }
  return item;
}
function listSideFlags() { $("side-flags").replaceChildren(...index.flags.filter((flag) => current && key(flag) === key(current)).map((flag) => flagItem(flag, false))); }
function listAllFlags() { $("all-flags").replaceChildren(...(index.flags.length ? index.flags.map((flag) => flagItem(flag, true)) : [Object.assign(document.createElement("p"), { className: "note", textContent: "No flags yet." })])); }

function step(select, offset, handler) {
  const next = select.selectedIndex + offset;
  if (next < 0 || next >= select.options.length) return;
  select.selectedIndex = next;
  handler();
}
document.querySelectorAll("nav button").forEach((button) => button.addEventListener("click", () => setMode(button.dataset.mode)));
$("tractate").addEventListener("change", () => { current = null; refreshAmudim(); selectFromFlagControls(); });
$("amud").addEventListener("change", selectFromFlagControls);
$("previous-side").addEventListener("click", () => step($("amud"), -1, selectFromFlagControls));
$("next-side").addEventListener("click", () => step($("amud"), 1, selectFromFlagControls));
$("clear-rect").addEventListener("click", () => { draft = null; render(); });
$("save-flag").addEventListener("click", async () => {
  if (!current || (!$("note").value.trim() && !draft)) { $("status").textContent = "Write a note or draw a rectangle first."; return; }
  index.flags = await api("/api/flags", { ...current, note: $("note").value.trim(), rect: draft });
  $("note").value = ""; draft = null;
  $("status").textContent = `Flag saved for ${current.tractate} ${current.amud}.`;
  listSideFlags(); refreshAmudim(); render();
});
$("category").addEventListener("change", () => { current = null; refreshChanges(); });
$("zoom").addEventListener("click", () => { zoom = !zoom; render(); });
$("set").addEventListener("change", () => { setId = $("set").value; current = null; shown = null; $("category").replaceChildren(); refreshChanges(); });
$("change").addEventListener("change", selectChange);
$("previous-change").addEventListener("click", () => step($("change"), -1, selectChange));
$("next-change").addEventListener("click", () => step($("change"), 1, selectChange));
document.querySelectorAll("[data-view]").forEach((button) => button.addEventListener("click", () => setView(button.dataset.view)));
function setView(next) { view = next; document.querySelectorAll("[data-view]").forEach((button) => button.classList.toggle("on", button.dataset.view === view)); render(); }
// The verdict and the comment are saved together, on every click and while typing (no need to press anything).
async function saveVerdict(side, verdict, comment = $("comment").value) {
  side = { ...side, set: side.set || setId };
  try {
    index.verdicts = await api("/api/verdicts", { ...side, set: setId, verdict, comment });
    const saved = (index.verdicts[side.set] || {})[key(side)];
    $("saved").textContent = saved ? `Saved${saved.verdict ? `: ${saved.verdict}` : ""}${saved.comment ? " + comment" : ""}.` : "Nothing saved for this side.";
    document.querySelectorAll("[data-verdict]").forEach((button) => button.classList.toggle("on", saved?.verdict === button.dataset.verdict));
    const option = [...$("change").options].find((entry) => entry.value === key(side));
    const change = setChanges().find((entry) => key(entry) === key(side));
    if (option && change) option.textContent = `${change.title} ${change.amud}${saved?.verdict ? `  ✓ ${saved.verdict}` : ""}${saved?.comment ? "  ✎" : ""}`;
  } catch (error) {
    $("saved").textContent = `NOT saved: ${error.message}`;
  }
}
let typing;
$("comment").addEventListener("input", () => {
  const side = current && { ...current, set: setId }, comment = $("comment").value;
  $("saved").textContent = "Saving…";
  clearTimeout(typing);
  typing = setTimeout(() => side && saveVerdict(side, (index.verdicts[side.set] || {})[key(side)]?.verdict ?? null, comment), 600);
});
document.querySelectorAll("[data-verdict]").forEach((button) => button.addEventListener("click", () => {
  if (!current) return;
  clearTimeout(typing);
  const same = setVerdicts()[key(current)]?.verdict === button.dataset.verdict;
  saveVerdict(current, same ? null : button.dataset.verdict);
}));
document.addEventListener("keydown", (event) => {
  if (mode !== "changes" || ["TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) return;
  if (event.key in { 1: 1, 2: 1, 3: 1 }) setView(["before", "after", "both"][event.key - 1]);
  if (event.key === "z" || event.key === "Z") { zoom = !zoom; render(); }
  if (event.key === "ArrowRight" || event.key === "j") step($("change"), 1, selectChange);
  if (event.key === "ArrowLeft" || event.key === "k") step($("change"), -1, selectChange);
});

(async () => {
  index = await api("/api/index");
  refreshSides();
  setView("both");
  setMode("flag");
})().catch((error) => { $("status").textContent = `Could not load the index: ${error.message}`; });
