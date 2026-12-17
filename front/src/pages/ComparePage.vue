<template>
  <div class="d-flex flex-column ga-3 ga-sm-4">
    <h1 class="compare-title text-primary ma-0">{{ $t('compare.title') }}</h1>

    <v-alert v-if="error" type="error" variant="tonal">{{ $t('compare.loadError') }}</v-alert>
    <v-card v-else variant="outlined" class="pa-3 pa-sm-4" :aria-busy="loading">
      <div class="picks">
        <ComparePick side="a" :model-value="a" :other="b" :tractates="tractates"
          :disabled="loading" @update:model-value="setPick('a', $event)" />
        <ComparePick side="b" :model-value="b" :other="a" :tractates="tractates"
          :disabled="loading" @update:model-value="setPick('b', $event)" />
        <v-btn class="swap" icon="mdi-swap-horizontal" variant="tonal" color="primary" size="40"
          :aria-label="$t('compare.swap')" :title="$t('compare.swap')" :disabled="!canSwap" @click="swap()" />
      </div>
      <v-divider class="my-2 my-sm-3" />
      <h2 class="text-title-small mt-0 mb-2">{{ $t('compare.texts') }}</h2>
      <TextSelector class="compare-text-selector" :model-value="texts" :label="$t('compare.texts')"
        @update:model-value="setTexts" />
    </v-card>

    <v-alert v-if="!error && !loading && invalid" type="warning" variant="tonal" density="compact">
      {{ $t('compare.invalid') }}
    </v-alert>
    <v-alert v-if="!error && !loading && !comparison && !invalid" type="info" variant="tonal" density="compact">
      {{ $t('compare.pickHint') }}
    </v-alert>

    <template v-if="comparison && !error && !loading">
      <CompareOutcome :result="comparison" />
      <CompareTexts v-if="comparison.texts.length" :result="comparison" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useComparison } from '@/composables/useComparison'
import TextSelector from '@/components/common/TextSelector.vue'
import ComparePick from '@/components/compare/ComparePick.vue'
import CompareOutcome from '@/components/compare/CompareOutcome.vue'
import CompareTexts from '@/components/compare/CompareTexts.vue'

const { a, b, texts, invalid, comparison, tractates, loading, error, setPick, swap, setTexts } = useComparison()
const canSwap = computed(() => !loading.value && a.value !== null && b.value !== null)
</script>

<style scoped>
.compare-title {
  font-family: Georgia, 'Times New Roman', serif;
  font-size: clamp(1.5rem, 3.1vw, 2.5rem);
  line-height: 1.15;
}
.picks {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.75rem 0.5rem;
}
.swap {
  grid-column: 2;
  grid-row: 1 / span 2;
}
@media (max-width: 599px) {
  .compare-text-selector :deep(.v-btn) {
    font-size: 0.875rem;
    min-height: 32px;
    padding-inline: 8px;
  }
}
@media (min-width: 600px) {
  .picks { grid-template-columns: repeat(2, minmax(0, 1fr)) auto; }
  .swap { grid-column: auto; grid-row: auto; }
}
</style>
