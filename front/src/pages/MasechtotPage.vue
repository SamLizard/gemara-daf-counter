<template>
  <div class="d-flex flex-column ga-6">
    <header class="comparison-header">
      <div class="d-flex align-center justify-space-between flex-wrap ga-2 mb-2">
        <h1 class="text-display-small">{{ $t('compare.browseAll') }}</h1>
        <v-btn :to="compareTarget()" color="primary" variant="flat" prepend-icon="mdi-compare-horizontal">
          {{ $t('compare.start') }}
        </v-btn>
      </div>
      <p class="text-body-large text-medium-emphasis mb-0">{{ $t('masechtot.intro') }}</p>
    </header>
    <v-card variant="outlined">
      <v-card-text class="d-flex flex-column ga-4 pa-4 pa-sm-5">
        <div>
          <h2 class="text-title-medium mb-1">{{ $t('masechtot.texts') }}</h2>
          <p class="text-body-medium text-medium-emphasis mb-3">{{ $t('masechtot.textsHint') }}</p>
          <TextSelector v-model="enabledTexts" :label="$t('masechtot.texts')" />
        </div>
        <v-divider />
        <MasechtotControls v-model:query="query" v-model:sort="sort" v-model:mode="mode" />
      </v-card-text>
    </v-card>
    <SimilarLength />
    <section aria-labelledby="comparison-results">
      <h2 id="comparison-results" class="text-title-large mb-1">{{ $t('masechtot.list.title') }}</h2>
      <p class="text-body-small text-medium-emphasis mb-2" role="status">
        {{ $t('masechtot.list.count', visibleRows.length) }}
      </p>
      <p class="text-body-medium text-medium-emphasis mb-4">{{ $t(scaleHint) }}</p>
      <v-alert v-if="!enabledTexts.length" type="info" variant="tonal" density="compact" class="mb-4">
        {{ $t('masechtot.list.noSelection') }}
      </v-alert>
      <v-alert v-if="!visibleRows.length" type="info" variant="tonal">{{ $t('masechtot.search.none') }}</v-alert>
      <MasechtotList v-else :sort="sort" :mode="mode" :query="query" />
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useMasechtotRows } from '@/composables/useMasechtotRows'
import { usePreferences } from '@/composables/usePreferences'
import { compareTarget } from '@/utils/compare'
import type { ChartMode } from '@/utils/masechtotRows'
import type { MasechtotSort } from '@/utils/masechtotSort'
import MasechtotControls from '@/components/masechtot/MasechtotControls.vue'
import MasechtotList from '@/components/masechtot/MasechtotList.vue'
import SimilarLength from '@/components/masechtot/SimilarLength.vue'
import TextSelector from '@/components/common/TextSelector.vue'

const query = ref<string | null>(null)
const sort = ref<MasechtotSort>('shas')
const mode = ref<ChartMode>('absolute')
const { enabledTexts, unit } = usePreferences()
const { visibleRows } = useMasechtotRows(sort, query)
const scaleHint = computed(() => {
  if (mode.value === 'percent') return 'masechtot.list.hintPercent'
  return unit.value === 'percent' ? 'masechtot.list.hintBody' : 'masechtot.list.hint'
})
</script>

<style scoped>
.comparison-header {
  max-inline-size: 70ch;
  padding-inline-start: 1rem;
  border-inline-start: 3px solid rgb(var(--v-theme-secondary));
}
</style>
