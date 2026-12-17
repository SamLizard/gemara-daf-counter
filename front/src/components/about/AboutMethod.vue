<template>
  <section aria-labelledby="about-method-title">
    <h2 id="about-method-title" class="text-title-large mt-0 mb-3">{{ $t('about.method.title') }}</h2>
    <ol class="method-steps ma-0 ga-2 ga-sm-3" role="list">
      <li v-for="(step, index) in steps" :key="step" class="d-flex align-start ga-2">
        <v-avatar aria-hidden="true" size="24" color="primary" variant="tonal" class="text-label-large flex-shrink-0">
          {{ index + 1 }}
        </v-avatar>
        <p class="text-body-medium ma-0">
          <strong class="text-primary">{{ $t(`about.method.step${step}Title`) }}</strong>
          {{ $t(`about.method.step${step}`) }}
        </p>
      </li>
    </ol>

    <v-sheet tag="section" color="surface" rounded="lg" border class="mt-3 pa-3" aria-labelledby="about-caveats-title">
      <h3 id="about-caveats-title" class="text-title-small text-primary mt-0 mb-1">{{ $t('about.caveats.title') }}</h3>
      <p class="text-body-medium mt-0 mb-1">{{ $t('about.caveats.scope') }}</p>
      <p class="text-body-medium ma-0">{{ $t('about.caveats.unknown', { notCalculated: $t('value.notCalculated') }) }}</p>
    </v-sheet>

    <v-expansion-panels flat variant="accordion" class="mt-3">
      <v-expansion-panel rounded="lg" border>
        <v-expansion-panel-title class="text-title-medium text-start">
          {{ $t('about.method.detailsTitle') }}
        </v-expansion-panel-title>
        <v-expansion-panel-text>
          <p class="text-body-medium mb-2">{{ $t('about.method.lineBoxes') }}</p>
          <p class="text-body-medium mb-3">{{ $t('about.caveats.estimate') }}</p>
          <h3 class="text-title-small mb-1">{{ $t('about.method.coverageTitle') }}</h3>
          <p class="text-body-medium mb-1"><HebrewText :text="$t('about.method.separateCommentaries')" /></p>
          <ul class="ps-5 d-flex flex-column ga-1 text-body-medium">
            <li v-for="item in coverage" :key="item"><HebrewText :text="$t(`about.method.${item}`)" /></li>
          </ul>
          <p class="text-body-medium mt-2">{{ $t('about.caveats.zero', { noneOnAmud: $t('value.noneOnAmud') }) }}</p>

          <v-alert
            v-if="data?.warning"
            color="surface-variant"
            icon="mdi-alert-outline"
            variant="flat"
            role="note"
            aria-labelledby="about-data-warning-title"
            class="data-warning mt-3"
          >
            <h3 id="about-data-warning-title" class="text-title-small mb-1">{{ $t('about.sources.warningTitle') }}</h3>
            <p lang="en" dir="ltr" class="data-warning-copy text-body-medium">{{ data.warning }}</p>
          </v-alert>
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>
  </section>
</template>

<script setup lang="ts">
import HebrewText from '@/components/common/HebrewText.vue'
import { useMetrics } from '@/composables/useMetrics'

const { data } = useMetrics()
const steps = ['Pdf', 'Match', 'Area', 'Total'] as const
const coverage = ['notCalculatedNedarim', 'notCalculatedSmall', 'shekalim'] as const
</script>

<style scoped>
.method-steps {
  display: grid;
  list-style: none;
  padding-inline-start: 0;
}

@media (min-width: 600px) {
  .method-steps {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.data-warning {
  border-inline-start: 0.25rem solid rgb(var(--v-theme-secondary));
}

.data-warning-copy {
  overflow-wrap: anywhere;
  text-align: start;
  white-space: pre-wrap;
}
</style>
