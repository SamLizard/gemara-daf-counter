<template>
  <v-card tag="section" aria-labelledby="compare-outcome-title" color="surface-variant"
    class="outcome pa-3 pa-sm-5">
    <div class="d-flex align-center justify-space-between ga-2 mb-2">
      <h2 id="compare-outcome-title" class="text-title-large ma-0">{{ $t('compare.outcome') }}</h2>
      <ShareButton :title="shareTitle" :summary="shareSummary" :url="url" :eyebrow="$t('compare.eyebrow')" />
    </div>
    <CompareLengths :result="result" />
    <v-divider class="my-2 my-sm-3" />
    <div role="status">
      <HebrewText tag="p" :text="headline" class="text-title-small mt-0 mb-1" />
      <p class="text-body-small text-medium-emphasis ma-0">{{ $t(explanation) }}</p>
    </div>
    <p class="text-body-small text-medium-emphasis mt-1 mb-0">{{ $t('compare.scaleHint') }}</p>
  </v-card>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { compareTarget, type CompareResult } from '@/utils/compare'
import { formatNumber } from '@/utils/format'
import { shareUrl } from '@/utils/links'
import HebrewText from '@/components/common/HebrewText.vue'
import ShareButton from '@/components/common/ShareButton.vue'
import CompareLengths from './CompareLengths.vue'

const props = defineProps<{ result: CompareResult }>()
const { t, locale } = useI18n()
const names = computed(() => ({
  a: t(`tractate.${props.result.a.id}`),
  b: t(`tractate.${props.result.b.id}`),
}))
const difference = computed(() => {
  const { difference } = props.result
  if (difference.kind !== 'difference') return null
  return {
    name: names.value[difference.longer],
    value: formatNumber(difference.amount),
  }
})
const headline = computed(() => {
  if (difference.value) return t('compare.difference', difference.value)
  if (props.result.difference.kind === 'tie') return t('compare.tie')
  return t(props.result.texts.length ? 'compare.unavailable' : 'compare.noTexts')
})
const explanation = computed(() => {
  const { a, b, difference, texts } = props.result
  if (!texts.length) return 'compare.noTextsHint'
  if (difference.kind !== 'unavailable') return 'compare.approximation'
  return a.status === 'partial' || b.status === 'partial' ? 'compare.partialHint' : 'compare.notPrintedHint'
})
const shareTitle = computed(() => t('compare.share.title', names.value))
const shareSummary = computed(() => {
  const { a, b, texts } = props.result
  if (!texts.length) return t('compare.share.empty')

  const textNames = new Intl.ListFormat(locale.value, { style: 'short', type: 'unit' })
    .format(texts.map((id) => t(`text.${id}`)))
  if (a.total !== null && b.total !== null) {
    return t('compare.share.totals', { a: formatNumber(a.total), b: formatNumber(b.total), texts: textNames })
  }
  const known = a.total !== null ? a : b
  if (known.total !== null) {
    return t('compare.share.oneTotal', {
      name: t(`tractate.${known.id}`), value: formatNumber(known.total), texts: textNames,
    })
  }
  return t('compare.share.unavailable', { texts: textNames })
})
const url = computed(() => shareUrl(compareTarget(props.result.a.id, props.result.b.id, props.result.texts)))
</script>

<style scoped>
.outcome {
  border-inline-start: 4px solid rgb(var(--v-theme-secondary));
}
</style>
