<template>
  <section v-if="current" aria-labelledby="masechet-lengths">
    <h2 id="masechet-lengths" class="text-title-large mb-1">{{ $t('masechet.texts') }}</h2>
    <p class="text-body-medium text-medium-emphasis mb-3">{{ $t('masechet.lengthHint') }}</p>
    <div class="length-grid">
      <v-card color="surface-variant" variant="flat" class="pa-3 pa-sm-4">
        <div class="text-label-large">
          <v-icon icon="mdi-book-open-page-variant" size="small" class="me-1" aria-hidden="true" />
          {{ $t('masechet.printed') }}
        </div>
        <div class="text-title-large my-1">{{ printed }}</div>
        <div class="text-body-small text-medium-emphasis">
          {{ $t('masechet.amudRange', { first: current.firstAmud, last: current.lastAmud }) }}
        </div>
      </v-card>
      <v-card v-for="stat in stats" :key="stat.id" variant="outlined" class="pa-3 pa-sm-4">
        <div class="text-label-large"><TextName :id="stat.id" dot with-hebrew /></div>
        <div :class="['my-1', stat.total === null ? 'text-body-medium' : 'text-title-large']">
          {{ formatValue(stat.total, unit, current.printedSides) }}
        </div>
        <div v-if="stat.share !== null" class="text-body-small text-medium-emphasis">{{ hint(stat) }}</div>
      </v-card>
    </div>
    <p v-if="current.otherCommentaries === 'not-measured'" class="text-body-small text-medium-emphasis mt-2 mb-0">
      {{ $t('value.otherCommentariesNotCalculated') }}
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMetrics } from '@/composables/useMetrics'
import { usePreferences } from '@/composables/usePreferences'
import { printedDafim } from '@/utils/metrics'
import { textStats, type TextStat } from '@/utils/masechet'
import { formatNumber, formatPercent, formatValue } from '@/utils/format'
import TextName from '@/components/common/TextName.vue'

const props = defineProps<{ tractateId: string }>()

const { t } = useI18n()
const { tractate } = useMetrics()
const { unit } = usePreferences()

const current = computed(() => tractate(props.tractateId))
const stats = computed(() => (current.value ? textStats(current.value) : []))
const printed = computed(() =>
  current.value ? t('unit.printedDafimValue', { value: formatNumber(printedDafim(current.value)) }) : '',
)

function hint(stat: TextStat): string | undefined {
  if (stat.share === null) return undefined
  const share = formatPercent(stat.share)
  if (stat.ratioToMain === null) return t('masechet.shareHint', { share })
  return t('masechet.shareRatioHint', { share, ratio: formatNumber(stat.ratioToMain) })
}
</script>

<style scoped>
.length-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
  gap: 0.75rem;
}
</style>
