export function shasDefinition(tractate, { mainOnly = false } = {}) {
  const profile = tractate.slug === "meilah"
    ? { mainSize: 12.6, mainPitch: 10.32, commentaryPitch: 9.48, commentarySizes: [10.2, 9.96], mainColumnFragments: true }
    : mainOnly && tractate.slug === "shekalim"
    ? { mainSize: 11.4, mainPitch: 9.72, frameSizes: [7.68, 8.4, 8.64, 8.88, 9.12, 9.36], framePitch: 9,
      frameWindow: { left: 104, right: 534 }, frameSideOffset: 85.08 }
    : mainOnly && tractate.slug === "kinim"
    // Kinnim opens below Meilah's end on 22a, typeset at 95%.
    ? { mainSize: 12.6, mainPitch: 10.44, frameSizes: [10.68, 10.44], framePitch: 10, sharedFirstSide: { amud: "22a", heading: "מסכת קינין", scale: 0.95 } }
    : mainOnly && tractate.slug === "tamid"
    ? { mainSize: 13.44, mainPitch: 11.88, frameSizes: [10.68, 10.92], framePitch: 10.44 }
    : mainOnly && tractate.slug === "middos"
    ? { mainSize: 13.68, mainPitch: 11.88, frameSizes: [10.2, 9.96], framePitch: 9.48, frameWindow: { left: 85, right: 520 }, frameSideOffset: 0 }
    : mainOnly && tractate.slug === "kereisos"
    ? { mainSize: 12, mainPitch: 10.44, frameSizes: [9.84, 8.04], framePitch: 9.36 }
    : tractate.slug === "kereisos"
    ? { mainSize: 12, mainPitch: 10.44, commentaryPitch: 9.36, commentarySizes: [9.84], boldSizes: [13.44, 8.88, 8.04, 7.56], adjacentBoldSizes: [13.44],
      bottomTosafot: { label: "\u02d9\u00c2\u00d9\u00d2\u00c2\u02d9", labelSize: 9.84, sizes: [9.84, 8.88, 8.04, 7.56], bodySize: 8.04, pitch: 6.96, window: { left: 140, right: 530 } } }
    : tractate.slug === "megillah"
    ? { mainSize: 12.96, mainPitch: 11.26, commentaryPitch: 9.94, commentarySizes: [10.14, 10.62], boldSizes: [10.86, 11.34], adjacentBoldSizes: [11.34] }
    : tractate.slug === "avodah-zarah"
    ? { mainSize: 13.2, mainPitch: 11.88, commentaryPitch: 10.44 }
    : tractate.slug === "menachos"
    ? { mainSize: 11.65, mainPitch: 10.67, commentaryPitch: 9.42, commentarySizes: [9.64, 9.84], boldSizes: [8.05, 9.41, 10.74], adjacentBoldSizes: [9.41, 10.74],
      // Pages printed with the Rashi manuscript block (headed "רש"י כת"י") set all Rashi in 8.05/8.28 at a 7.17 pitch.
      labelledVariant: { label: ["\u00c8", "\"", "\u02d9\u00ce \u00c8", "\"", "\u02d8\u00af"], labelSize: 12.53, name: "rashi-manuscript",
        // The 9.64 Rashi above the manuscript block keeps its 9.84 bold headwords.
        commentarySizes: [8.05, 9.64], boldSizes: [8.28, 9.41, 9.84, 10.74], adjacentBoldSizes: [9.41, 10.74], runPitches: [[8.05, 7.17], [9.64, 9.42]] } }
    : tractate.slug === "bechoros"
    // Commentary body size varies per page: 10.92 (bold 10.92/11.88), 9.36 (bold 9.96) and 8.88 (bold 8.40/9.12), the smaller ones
    // with a page-justified pitch; 8.88 also marks inline source references.
    ? { mainSize: 13.44, mainPitch: 11.88, commentaryPitch: 10.44, commentarySizes: [10.92, 10.68, 9.36, 8.88], boldSizes: [8.4, 9.12, 9.96, 11.88, 13.92, 14.4, 16.32], adjacentBoldSizes: [13.92, 14.4],
      runPitches: [[10.92, 10.44], [10.68, 10.44], [9.36, "measured"], [8.88, "measured"]], bodyBaselineRows: true }
    : ["arachin", "temurah"].includes(tractate.slug)
    ? { mainSize: 13.44, mainPitch: tractate.slug === "arachin" ? 11.7 : 11.88, commentaryPitch: tractate.slug === "arachin" ? 10.2 : 10.44, commentarySizes: [10.92, 10.68], boldSizes: [8.4, 8.88, 11.88, 13.92, 14.4, 16.32], adjacentBoldSizes: [13.92, 14.4], mainColumnFragments: true,
      // Arakhin 9a and 24b set a long Tosafot in 8.88 points, justified vertically; elsewhere 8.88 is gloss markers.
      // Temurah 6b–34a set Tosafot in 9.36 points; elsewhere 9.36 is gloss markers.
      bodySizeVariant: tractate.slug === "arachin" ? { size: 8.88, minLetters: 1000 } : { size: 9.36, minLetters: 150 } }
    : tractate.slug === "horayos"
    ? { mainSize: 12.24, mainPitch: 10.66825, commentaryPitch: 8.69562, tosafotPitch: 6.72 }
    : tractate.slug === "nedarim"
    ? { mainSize: 13.68, mainPitch: 11.88, commentaryPitch: 10.44,
      nedarimLayout: { bodySizes: [11.16], boldSizes: [11.4, 10.92], inlineSizes: [8.46, 8.94, 13.92], window: { left: 84, right: 511 }, gutter: { left: 293, right: 302 } } }
    : { mainSize: 13.68, mainPitch: 11.88, commentaryPitch: 10.44 };
  return { ...tractate, ...profile };
}