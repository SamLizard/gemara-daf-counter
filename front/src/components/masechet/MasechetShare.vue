<template>
  <ShareButton
    v-if="content" :icon-only="!!amud" :title="content.title" :summary="content.summary"
    :url="shareUrl({ name: 'masechet', params: { id: tractateId }, query: { amud } })"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMetrics } from '@/composables/useMetrics'
import { formatNumber, formatPercent } from '@/utils/format'
import { shareUrl } from '@/utils/links'
import { amudValue, textStats } from '@/utils/masechet'
import { pageIndex, printedDafim } from '@/utils/metrics'
import ShareButton from '@/components/common/ShareButton.vue'

const props = defineProps<{ tractateId: string; amud?: string }>()
const { t } = useI18n()
const { tractate } = useMetrics()
const content = computed(() => {
  const current = tractate(props.tractateId)
  if (!current) return null
  const name = t(`tractate.${current.id}`)
  const stats = textStats(current)
  if (!props.amud) {
    const main = stats.find((stat) => stat.id === 'main')
    if (!main || main.total === null || main.share === null) return null
    return {
      title: name,
      summary: t('home.tractateSummary', {
        printed: formatNumber(printedDafim(current)), main: formatNumber(main.total), share: formatPercent(main.share),
      }),
    }
  }

  const index = pageIndex(current, props.amud)
  const largest = stats.flatMap(({ id, share }) => {
    const value = amudValue(current, index, id)
    return value !== null && value > 0 && share !== null ? [{ id, value, share }] : []
  }).sort((a, b) => b.value - a.value)[0]
  if (!largest) return null
  return {
    title: t('home.dafYomi.daf', { tractate: name, daf: props.amud }),
    summary: t('home.amudSummary', {
      text: t(`text.${largest.id}`), share: formatPercent(largest.value),
      average: formatPercent(largest.share), tractate: name,
    }),
  }
})
</script>
