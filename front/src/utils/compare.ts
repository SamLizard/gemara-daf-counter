import type { LocationQuery, LocationQueryValue } from 'vue-router'
import { TEXT_IDS, type TextId, type Tractate } from '@/types/metrics'
import { formatNumber } from '@/utils/format'
import { printedDafim, textEntry } from '@/utils/metrics'
import { knownLength } from '@/utils/rank'

export interface CompareText {
  id: TextId
  state: 'measured' | 'unmeasured' | 'not-printed'
  total: number | null
}

export interface CompareSide {
  id: string
  printedDafim: number
  total: number | null
  status: 'complete' | 'partial' | 'empty' | 'not-printed'
  texts: CompareText[]
}

export type CompareDifference =
  | { kind: 'unavailable' | 'tie' }
  | { kind: 'difference'; longer: 'a' | 'b'; amount: number }

export interface CompareResult {
  a: CompareSide
  b: CompareSide
  texts: TextId[]
  extent: number
  difference: CompareDifference
}

function canonicalTexts(ids: readonly string[]): TextId[] {
  return TEXT_IDS.filter((id) => ids.includes(id))
}

export function compareTarget(
  a?: string | null,
  b?: string | null,
  texts?: readonly TextId[],
): { name: 'compare'; query: Record<string, string> } {
  const query: Record<string, string> = {}
  if (a) query.a = a
  if (b) query.b = b
  if (texts !== undefined) query.texts = canonicalTexts(texts).join(',')
  return { name: 'compare', query }
}

export function readCompareQuery(
  query: LocationQuery,
  validIds: ReadonlySet<string>,
  defaults: readonly TextId[],
): { a: string | null; b: string | null; texts: TextId[]; invalid: boolean } {
  let invalid = false
  function readPick(value: LocationQueryValue | LocationQueryValue[] | undefined): string | null {
    if (typeof value === 'string' && validIds.has(value)) return value
    if (value !== undefined) invalid = true
    return null
  }

  const a = readPick(query.a)
  let b = readPick(query.b)
  if (b !== null && a === b) {
    b = null
    invalid = true
  }

  const raw = query.texts
  let texts: TextId[] = []
  if (raw === undefined) {
    texts = canonicalTexts(defaults)
  } else if (Array.isArray(raw)) {
    invalid = true
  } else if (raw) {
    const tokens = raw.split(',')
    texts = canonicalTexts(tokens)
    if (tokens.some((id) => !texts.some((text) => text === id))) invalid = true
  }
  return { a, b, texts, invalid }
}

function compareText(tractate: Tractate, id: TextId): CompareText {
  const entry = textEntry(tractate, id)
  if (entry?.state === 'measured' && entry.total !== null) {
    return { id, state: 'measured', total: entry.total }
  }
  if (entry || (tractate.otherCommentaries === 'not-measured' && id !== 'main')) {
    return { id, state: 'unmeasured', total: null }
  }
  return { id, state: 'not-printed', total: null }
}

function compareSide(tractate: Tractate, ids: readonly TextId[]): CompareSide {
  const texts = ids.map((id) => compareText(tractate, id))
  const total = texts.some((text) => text.state === 'unmeasured') ? null : knownLength(tractate, ids)
  const status = !texts.length ? 'empty'
    : texts.every((text) => text.state === 'not-printed') ? 'not-printed'
    : total === null ? 'partial' : 'complete'
  return { id: tractate.id, printedDafim: printedDafim(tractate), total, status, texts }
}

function displayTenths(total: number): number {
  // Use the display's rounding, then subtract integer buckets rather than raw totals.
  return Math.round(Number(formatNumber(total).replace(/,/g, '')) * 10)
}

function compareDifference(a: number | null, b: number | null): CompareDifference {
  if (a === null || b === null) return { kind: 'unavailable' }
  const delta = displayTenths(a) - displayTenths(b)
  if (delta === 0) return { kind: 'tie' }
  return { kind: 'difference', longer: delta > 0 ? 'a' : 'b', amount: Math.abs(delta) / 10 }
}

export function buildComparison(a: Tractate, b: Tractate, texts: readonly TextId[]): CompareResult {
  const selected = canonicalTexts(texts)
  const first = compareSide(a, selected)
  const second = compareSide(b, selected)
  return {
    a: first,
    b: second,
    texts: selected,
    extent: Math.max(first.printedDafim, second.printedDafim, first.total ?? 0, second.total ?? 0),
    difference: compareDifference(first.total, second.total),
  }
}
