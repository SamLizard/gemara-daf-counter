<template>
  <v-list-item v-if="row" :to="{ name: 'masechet', params: { id: tractateId } }" class="py-3">
    <div class="row-metrics ga-x-3 ga-y-1">
      <TractateName :id="tractateId" class="row-name text-title-medium" />
      <div>
        <div class="text-label-medium text-medium-emphasis">{{ $t('masechtot.list.estimated') }}</div>
        <div class="text-body-medium font-weight-medium">{{ value }}</div>
      </div>
      <div>
        <div class="text-label-medium text-medium-emphasis">{{ $t('masechtot.list.printed') }}</div>
        <div class="text-body-medium">{{ printed }}</div>
      </div>
    </div>
    <StackedBar
      v-if="segments.length"
      class="mt-2"
      :segments="segments"
      :max="max"
      :height="12"
      :legend="false"
      silent
      :ariaLabel="barLabel"
    />
    <v-progress-linear
      v-if="mode === 'absolute'"
      class="mt-1"
      :model-value="printedPercent"
      height="3"
      color="primary"
      bg-opacity="0.08"
      rounded
      :aria-label="printed"
    />
    <div v-if="showRatio" class="text-body-small text-medium-emphasis mt-1">
      {{ $t('masechtot.list.ratio', { value: ratioLabel }) }}
    </div>
    <div v-if="mode === 'percent' && mainShare !== null" class="text-body-small text-medium-emphasis mt-1">
      {{ $t('masechtot.list.mainShare', { share: formatPercent(mainShare) }) }}
    </div>
    <div v-if="unknownNames" class="text-body-small text-medium-emphasis mt-1">
      <HebrewText :text="$t('masechtot.list.notMeasured', { texts: unknownNames })" />
    </div>
    <div v-if="row.otherNotMeasured" class="text-body-small text-medium-emphasis mt-1">
      {{ $t('value.otherCommentariesNotCalculated') }}
    </div>
    <template #append>
      <v-icon :icon="forwardIcon" size="small" class="ms-2 text-medium-emphasis" />
    </template>
  </v-list-item>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMetrics } from '@/composables/useMetrics'
import { usePreferences } from '@/composables/usePreferences'
import { useDirectionIcons } from '@/composables/useDirectionIcons'
import { formatNumber, formatPercent, formatValue } from '@/utils/format'
import { buildRow, printedValue, relativeShares, type ChartMode } from '@/utils/masechtotRows'
import { rowSegments } from '@/utils/masechtotList'
import StackedBar from '@/components/charts/StackedBar.vue'
import TractateName from '@/components/common/TractateName.vue'
import HebrewText from '@/components/common/HebrewText.vue'

const props = defineProps<{ tractateId: string; mode: ChartMode; max: number; showRatio: boolean }>()

const { t, locale } = useI18n()
const { tractate } = useMetrics()
const { enabledTexts, unit } = usePreferences()
const { forwardIcon } = useDirectionIcons()

const row = computed(() => {
  const current = tractate(props.tractateId)
  return current ? buildRow(current, 0, enabledTexts.value) : null
})
const segments = computed(() => (row.value ? rowSegments(row.value, props.mode, unit.value) : []))
const value = computed(() => {
  if (!row.value) return ''
  if (!enabledTexts.value.length) return '—'
  if (!row.value.texts.length && !row.value.otherNotMeasured) return t('masechtot.list.noneHere')
  return formatValue(row.value.real, unit.value, row.value.printedSides)
})
const mainShare = computed(() => (row.value ? relativeShares(row.value).main ?? null : null))
const ratioLabel = computed(() => {
  const ratio = row.value?.commentaryRatio ?? null
  return ratio === null ? t('value.notCalculated') : t('masechtot.list.multiplier', { value: formatNumber(ratio, 2) })
})
const listFormat = computed(() => new Intl.ListFormat(locale.value))
const unknownNames = computed(() => listFormat.value.format(
  row.value?.texts.filter((text) => text.total === null).map((text) => t(`text.${text.id}`)) ?? [],
))
const barLabel = computed(() => listFormat.value.format(segments.value.map(({ id, value }) => {
  const amount = props.mode === 'percent' || unit.value === 'percent'
    ? formatPercent(value)
    : formatValue(unit.value === 'amudim' ? value / 2 : value, unit.value)
  return t('masechtot.list.segment', { text: t(`text.${id}`), value: amount })
})))
const printed = computed(() =>
  row.value ? t('unit.printedDafimValue', { value: formatNumber(row.value.printedSides / 2) }) : '',
)
const printedPercent = computed(() => (row.value ? (printedValue(row.value, unit.value) / props.max) * 100 : 0))
</script>

<style scoped>
.row-metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: baseline;
}

.row-name {
  grid-column: 1 / -1;
}

@media (min-width: 720px) {
  .row-metrics {
    grid-template-columns: minmax(0, 1.4fr) repeat(2, minmax(0, 1fr));
  }

  .row-name {
    grid-column: auto;
  }
}
</style>
