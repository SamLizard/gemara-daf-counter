<template>
  <div class="hero ga-3 ga-md-8">
    <slot name="intro" />
    <v-card tag="figure" aria-labelledby="about-example-title" class="example ma-0">
      <figcaption class="bg-cover px-4 px-sm-5 py-3 py-sm-4">
        <h2 id="about-example-title" class="text-title-large text-gilding mt-0 mb-1">
          {{ $t('about.unit.exampleTitle') }}
        </h2>
        <i18n-t v-if="mainRatio !== null" keypath="about.unit.takeaway" tag="p" scope="global"
          class="text-body-medium my-0">
          <template #berachos><TractateName id="berachos" hide-hebrew /></template>
          <template #nazir><TractateName id="nazir" hide-hebrew /></template>
          <template #ratio><strong class="text-gilding"><bdi>{{ mainRatio }}</bdi></strong></template>
        </i18n-t>
        <p v-else class="text-body-medium my-0">{{ $t('about.unit.example') }}</p>
      </figcaption>
      <div class="pa-4 pa-sm-5">
        <p v-if="loading" role="status" class="text-body-medium mb-0">{{ $t('app.loading') }}</p>
        <template v-else>
          <i18n-t v-if="scaleMax > 0" keypath="about.unit.scale" tag="p" scope="global"
            class="scale text-label-large text-medium-emphasis mb-3">
            <template #min><bdi>{{ scaleMinLabel }}</bdi></template>
            <template #max><bdi>{{ scaleMaxLabel }}</bdi></template>
          </i18n-t>
          <div v-for="row in rows" :key="row.id" class="example-row">
            <h3 class="text-title-medium mb-1"><TractateName :id="row.id" /></h3>
            <template v-if="row.measures.length">
              <div v-for="measure in row.measures" :key="measure.kind" class="measure">
                <div class="d-flex flex-wrap justify-space-between align-baseline ga-1 text-body-small">
                  <span v-if="measure.kind === 'printed'">{{ $t('about.unit.printedTitle') }}</span>
                  <i18n-t v-else keypath="about.unit.mainLength" tag="span" scope="global">
                    <template #text><TextName id="main" /></template>
                  </i18n-t>
                  <strong v-if="measure.value !== null" class="measure-value">
                    <bdi>{{ measure.label }}</bdi>
                  </strong>
                  <span v-else class="text-medium-emphasis">{{ $t('value.notCalculated') }}</span>
                </div>
                <div v-if="measure.value !== null && scaleMax > 0" aria-hidden="true">
                  <v-progress-linear
                    :model-value="measure.value" :max="scaleMax" :color="measure.color"
                    bg-color="on-surface" :bg-opacity="0.14" :height="7" rounded="pill"
                  />
                </div>
              </div>
            </template>
            <p v-else class="text-body-small mb-0">{{ $t('about.unit.unavailable') }}</p>
          </div>
        </template>
        <v-btn :to="{ path: '/compare', query: { a: 'berachos', b: 'nazir', texts: 'main' } }"
          color="gilding" variant="flat" :append-icon="forwardIcon" class="compare-button mt-4">
          {{ $t('about.cta') }}
        </v-btn>
      </div>
    </v-card>
  </div>

  <section class="unit" aria-labelledby="about-unit-title">
    <span id="unit" ref="unitAnchor" class="unit-anchor" aria-hidden="true" />
    <h2 id="about-unit-title" class="text-headline-small mb-3">{{ $t('about.unit.title') }}</h2>
    <div class="definitions ga-3">
      <v-sheet color="surface-variant" rounded="lg" class="pa-4">
        <h3 class="text-title-medium mb-1">{{ $t('about.unit.printedTitle') }}</h3>
        <p class="text-body-medium mb-0">{{ $t('about.unit.printedDefinition') }}</p>
      </v-sheet>
      <v-sheet color="surface-variant" rounded="lg" class="pa-4">
        <h3 class="text-title-medium mb-1">{{ $t('unit.dafim') }}</h3>
        <p class="text-body-medium mb-0">{{ $t('about.unit.definition') }}</p>
      </v-sheet>
    </div>
    <p class="text-body-medium text-medium-emphasis mt-3 mb-4">{{ $t('about.unit.units') }}</p>
    <v-sheet tag="aside" rounded="lg" class="daily pa-4">
      <h3 class="text-title-medium mb-1">{{ $t('home.dafYomi.title') }}</h3>
      <p class="text-body-medium mb-0">{{ $t('about.unit.daily') }}</p>
    </v-sheet>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, useTemplateRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useDirectionIcons } from '@/composables/useDirectionIcons'
import { useMetrics } from '@/composables/useMetrics'
import { formatNumber } from '@/utils/format'
import { printedDafim, ratio, textEntry } from '@/utils/metrics'
import TractateName from '@/components/common/TractateName.vue'
import TextName from '@/components/common/TextName.vue'

const EXAMPLE_IDS = ['berachos', 'nazir'] as const
const { tractate, loading } = useMetrics()
const { forwardIcon } = useDirectionIcons()
const route = useRoute()
const unitAnchor = useTemplateRef('unitAnchor')

function scrollToUnit() {
  if (route.hash === '#unit') unitAnchor.value?.scrollIntoView()
}

// On a cold load, the app may mount this page after the router tries to scroll.
onMounted(scrollToUnit)
watch(() => route.hash, scrollToUnit, { flush: 'post' })

function measure(kind: 'printed' | 'main', value: number | null) {
  return {
    kind, value, label: value === null ? null : formatNumber(value),
    color: kind === 'printed' ? 'secondary' : 'text-main',
  }
}

const rows = computed(() => EXAMPLE_IDS.map((id) => {
  const entry = tractate(id)
  if (!entry) return { id, measures: [] }
  const main = textEntry(entry, 'main')
  const measures = [measure('printed', printedDafim(entry))]
  if (main) measures.push(measure('main', main.state === 'measured' ? main.total : null))
  return { id, measures }
}))

const mainRatio = computed(() => {
  const [berachosRow, nazirRow] = rows.value
  const berachos = berachosRow?.measures.find(({ kind }) => kind === 'main')?.value ?? null
  const nazir = nazirRow?.measures.find(({ kind }) => kind === 'main')?.value ?? null
  if (nazir === null || !Number.isFinite(nazir) || nazir <= 0) return null
  const measuredRatio = ratio(berachos, nazir)
  return measuredRatio !== null && Number.isFinite(measuredRatio) ? formatNumber(measuredRatio) : null
})

const scaleMax = computed(() => {
  const known = rows.value.flatMap((row) => row.measures.flatMap(({ value }) => value === null ? [] : [value]))
  return Math.ceil(Math.max(0, ...known) / 10) * 10
})
const scaleMinLabel = formatNumber(0)
const scaleMaxLabel = computed(() => formatNumber(scaleMax.value))
</script>

<style scoped>
.unit {
  position: relative;
}
.unit-anchor {
  /* The router scrolls to the target's box without respecting scroll margins. */
  position: absolute;
  inset-block-start: calc(-1 * (var(--v-layout-top, 56px) + 0.75rem));
  inset-inline-start: 0;
}
.definitions, .hero {
  display: grid;
}
.hero {
  align-items: center;
  grid-template-columns: minmax(0, 1fr);
}
.example {
  border: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.example-row + .example-row {
  border-block-start: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
  padding-block-start: 0.5rem;
  margin-block-start: 0.5rem;
}
.measure + .measure {
  margin-block-start: 0.25rem;
}
.scale, .measure-value {
  font-variant-numeric: tabular-nums;
}
.compare-button {
  max-inline-size: 100%;
  min-block-size: var(--v-btn-height);
  block-size: auto;
  padding-block: 0.5rem;
  white-space: normal;
}
.compare-button :deep(.v-btn__content) {
  white-space: normal;
}
.daily {
  border-inline-start: 3px solid rgb(var(--v-theme-secondary));
}
@media (min-width: 600px) {
  .definitions { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (min-width: 820px) {
  .hero { grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr); }
}
</style>
