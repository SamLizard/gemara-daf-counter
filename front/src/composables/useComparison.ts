import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useMetrics } from '@/composables/useMetrics'
import { usePreferences } from '@/composables/usePreferences'
import type { TextId } from '@/types/metrics'
import { buildComparison, compareTarget, readCompareQuery } from '@/utils/compare'

export function useComparison() {
  const route = useRoute()
  const router = useRouter()
  const { data, tractates, tractate, loading, error } = useMetrics()
  const { enabledTexts } = usePreferences()
  const validIds = computed(() => new Set(tractates.value.map(({ id }) => id)))
  const parsed = computed(() => {
    const query = { ...route.query }
    if (!data.value) {
      delete query.a
      delete query.b
    }
    return readCompareQuery(query, validIds.value, enabledTexts.value)
  })

  const a = computed(() => parsed.value.a)
  const b = computed(() => parsed.value.b)
  const texts = computed(() => parsed.value.texts)
  const invalid = computed(() => parsed.value.invalid)
  const comparison = computed(() => {
    const first = a.value === null ? undefined : tractate(a.value)
    const second = b.value === null ? undefined : tractate(b.value)
    return first && second ? buildComparison(first, second, texts.value) : null
  })

  function pushPicks(nextA: string | null, nextB: string | null) {
    const query = { ...route.query }
    delete query.a
    delete query.b
    void router.push({ query: { ...query, ...compareTarget(nextA, nextB).query }, hash: route.hash })
  }

  function setPick(side: 'a' | 'b', id: string | null) {
    if (!data.value || route.query[side] === (id ?? undefined)) return
    const other = side === 'a' ? b.value : a.value
    if (id !== null && (!validIds.value.has(id) || id === other)) return
    pushPicks(side === 'a' ? id : a.value, side === 'b' ? id : b.value)
  }

  function swap() {
    if (a.value !== null && b.value !== null) pushPicks(b.value, a.value)
  }

  function setTexts(ids: readonly TextId[]) {
    const { texts } = compareTarget(null, null, ids).query
    if (route.query.texts === texts) return
    void router.push({ query: { ...route.query, texts }, hash: route.hash })
  }

  return { a, b, texts, invalid, comparison, tractates, loading, error, setPick, swap, setTexts }
}
