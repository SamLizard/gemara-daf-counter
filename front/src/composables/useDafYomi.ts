import { computed, type Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { addDays, dafYomiFor, dateKey, parseDateKey } from '@/utils/dafYomi'
import { dafAmudim } from '@/utils/dafYomiStats'
import { useMetrics } from '@/composables/useMetrics'

export function useDafYomi(base: Ref<Date | undefined>) {
  const { tractate } = useMetrics()
  const route = useRoute()
  const router = useRouter()
  const today = computed(() => base.value ?? new Date())
  const date = computed(() => route.query.date === undefined ? today.value : parseDateKey(route.query.date))
  const day = computed(() => date.value && dafYomiFor(date.value))
  const current = computed(() => (day.value ? tractate(day.value.tractateId) : undefined))
  const amudim = computed(() => (current.value && day.value ? dafAmudim(current.value, day.value.daf) : []))
  /** Last amud learned once today's daf is done. */
  const lastAmud = computed(() => amudim.value[amudim.value.length - 1])

  function move(days: number) {
    const next = days ? addDays(date.value ?? today.value, days) : today.value
    const key = dateKey(next)
    void router.replace({ query: { ...route.query, date: key === dateKey(today.value) ? undefined : key } })
  }

  return {
    date,
    day,
    tractate: current,
    amudim,
    lastAmud,
    previous: () => move(-1),
    next: () => move(1),
    reset: () => move(0),
    isToday: computed(() => date.value !== null && dateKey(date.value) === dateKey(today.value)),
  }
}
