// The runs that produced the last published classification of 46 sides, with the code each run used.
// The code of these runs was never committed in that state; src/legacy/snapshots/ holds it, rebuilt from the
// recorded edits of the development conversation (see snapshots/manifest.json). It is kept unchanged.

// Command-line arguments of each run, as typed at the time, narrowed to one side when the code allowed it.
export const historyRuns = {
  "overlap-fix-20261113": { snapshot: "2026-11-13a", args: (slug) => [slug, "--wikisource", "--retry-overlaps", "--limit=1"] },
  "continuation-fix-20261113": { snapshot: "2026-11-13b", args: (slug) => [slug, "--wikisource", "--retry-overlaps", "--limit=3"] },
  "rashbam-20261113": { snapshot: "2026-11-13c", args: (slug) => [slug, "--wikisource", "--retry-commentary", "--limit=1"] },
  "shared-quotation-20261113": { snapshot: "2026-11-13d", args: (slug) => [slug, "--wikisource", "--retry-overlaps", "--cached-pdfs-only"] },
  "pesachim-rashbam-20261113": { snapshot: "2026-11-13e", args: (slug) => [slug, "--wikisource", "--retry-commentary", "--include-classified", "--limit=1"] },
  "targeted-substreams-20261113": { snapshot: "2026-11-14a", args: (slug, amud) => [slug, "--wikisource", "--retry-commentary", "--include-classified", "--cached-pdfs-only", "--cached-wikisource-only", `--amudim=${amud}`, "--limit=1"] },
  "targeted-fragments-20261113": { snapshot: "2026-11-14a", args: (slug, amud) => [slug, "--wikisource", "--retry-overlaps", "--cached-pdfs-only", "--cached-wikisource-only", `--amudim=${amud}`, "--limit=1"] },
  "all-cached-overlaps-20261114": { snapshot: "2026-11-14b", args: (slug) => [slug, "--wikisource", "--retry-overlaps", "--cached-pdfs-only"] },
  "all-cached-commentary-20261114": { snapshot: "2026-11-14b", args: (slug) => [slug, "--wikisource", "--retry-commentary", "--cached-pdfs-only", "--limit=400"] },
  "remaining-problems-20261114": { snapshot: "2026-11-14c", args: (slug, amud) => [slug, "--wikisource", "--retry-commentary", `--amudim=${amud}`, "--limit=1"] },
  "gittin-76b-pinned-sefaria-20261114": { snapshot: "2026-11-14d", args: (slug, amud) => [slug, "--wikisource", "--retry-commentary", "--cached-pdfs-only", "--cached-wikisource-only", `--amudim=${amud}`, "--limit=1"] },
  "bechoros-margin-heading-20261115": { snapshot: "2026-11-15a", args: (slug, amud) => [slug, "--wikisource", "--retry-commentary", "--cached-pdfs-only", "--cached-wikisource-only", `--amudim=${amud}`, "--limit=1"] },
  "menachos-ktav-1": { snapshot: "2026-11-15b", args: (slug) => [slug, "--wikisource", "--retry-overlaps", "--cached-pdfs-only", "--cached-wikisource-only"] },
};

// Every side starts like the others did: Sefaria pass (commit 9f6a8f6), main-only recovery when that failed, and
// the first Wikisource pass (commit c778a44). Then the runs below are replayed in this order.
const chains = [
  [["overlap-fix-20261113"], { eruvin: ["64a", "79b"] }],
  [["continuation-fix-20261113"], { eruvin: ["58b", "62a", "64b", "65a"] }],
  [["overlap-fix-20261113", "remaining-problems-20261114"], { megillah: ["13b"] }],
  [["remaining-problems-20261114"], { megillah: ["14a", "16b"] }],
  [["shared-quotation-20261113", "all-cached-overlaps-20261114"], {
    megillah: ["14b", "29a"], menachos: ["2a", "101a"], bechoros: ["15b", "27a", "29a", "47a", "54a", "55b"], arachin: ["8b", "17a", "20b", "24a", "25a"] }],
  [["shared-quotation-20261113", "targeted-fragments-20261113"], { arachin: ["2b"] }],
  [["shared-quotation-20261113", "all-cached-overlaps-20261114", "menachos-ktav-1"], { menachos: ["75a", "77b", "80a", "85a", "89b", "90a"] }],
  [["pesachim-rashbam-20261113", "targeted-substreams-20261113"], { pesachim: ["121a"] }],
  [["rashbam-20261113", "all-cached-commentary-20261114"], {
    "bava-basra": ["30b", "32b", "34b", "72b", "92a", "115a", "124b", "138b", "155a", "157a", "159b", "165a"] }],
  [["remaining-problems-20261114", "gittin-76b-pinned-sefaria-20261114"], { gittin: ["76b"] }],
  [["remaining-problems-20261114", "bechoros-margin-heading-20261115"], { bechoros: ["8b"] }],
];

export const historySides = chains.flatMap(([runs, sides]) => Object.entries(sides).flatMap(([tractate, amudim]) => amudim.map((amud) => ({ tractate, amud, runs }))));
