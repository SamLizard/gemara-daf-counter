import { HDate } from '@hebcal/core'
import type { TextId, Tractate } from '@/types/metrics'
import { pageIndex, pageValues, ratio, shareOfBody, sumKnown, textEntry } from '@/utils/metrics'

/**
 * Amudim of one printed daf that belong to this masechet. Daf Yomi gives the printed daf number,
 * and Kinnim, Tamid and Middos start in the middle of a daf (22a, 25b, 34a), so one side may be missing.
 */
export function dafAmudim(tractate: Tractate, daf: number): string[] {
  return [`${daf}a`, `${daf}b`].filter((amud) => pageIndex(tractate, amud) >= 0)
}

/** Full dafim of one text from the start of the masechet up to and including `lastAmud`. */
export function progressUntil(tractate: Tractate, id: TextId, lastAmud: string): number | null {
  const column = tractate.columns.indexOf(id)
  const last = pageIndex(tractate, lastAmud)
  if (column < 0 || last < 0) return null
  // The exported total and individual fractions are rounded independently.
  if (last === tractate.pages.length - 1) return textEntry(tractate, id)?.total ?? null
  const sum = sumKnown(tractate.pages.slice(0, last + 1).map((row) => row[column + 1] as number | null))
  return sum === null ? null : sum / 2
}

/** Compare like with like, including when only one side of the daf belongs to this masechet. */
export function gemaraDensity(tractate: Tractate, amudim: readonly string[]) {
  const fractions = amudim.map((amud) => pageValues(tractate, pageIndex(tractate, amud)).main)
  const daf = ratio(sumKnown(fractions), fractions.length)
  const average = shareOfBody(textEntry(tractate, 'main')?.total ?? null, tractate.printedSides)
  return daf === null || average === null ? null : { daf, average }
}

/** Long date in the current locale, with Western digits. */
export function formatLongDate(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'full', numberingSystem: 'latn' }).format(date)
}

export function formatHebrewDate(date: Date, locale: string): string {
  if (locale === 'he') return new HDate(date).renderGematriya(true)
  return new Intl.DateTimeFormat(locale, {
    calendar: 'hebrew', day: 'numeric', month: 'long', year: 'numeric',
  }).format(date)
}
