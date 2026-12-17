<template>
  <v-sheet tag="header" color="cover" rounded="xl" class="intro pa-5 pa-md-8">
    <div>
      <div class="d-flex align-center ga-2 text-label-large text-gilding">
        <v-icon icon="mdi-book-open-page-variant-outline" aria-hidden="true" />
        {{ $t('home.collection', { count: tractates.length }) }}
      </div>
      <h1 class="mt-3 mb-3">{{ $t('home.title') }}</h1>
      <p class="text-body-large">{{ $t('home.intro') }}</p>
      <div class="d-flex flex-wrap align-center ga-2 mt-5">
        <v-btn :to="{ name: 'masechtot' }" color="gilding" variant="flat" :append-icon="forwardIcon">
          {{ $t('compare.browseAll') }}
        </v-btn>
        <v-btn :to="{ name: 'about', hash: '#unit' }" variant="text" class="px-2">
          {{ $t('home.unitLink') }}
        </v-btn>
      </div>
    </div>
    <v-card v-if="example" class="pa-4 pa-sm-5" rounded="lg">
      <div class="d-flex align-center justify-space-between ga-2 mb-4">
        <h2 class="text-title-medium font-weight-bold">{{ $t('home.example') }}</h2>
        <ShareButton icon-only :title="example.title" :summary="example.summary" :url="shareUrl(example.target)"
          :eyebrow="$t('compare.eyebrow')" />
      </div>
      <div class="comparison text-body-small text-medium-emphasis mb-2">
        <span />
        <span>{{ $t('home.shas.printed') }}</span>
        <span class="text-primary font-weight-bold">{{ $t('text.main') }}</span>
      </div>
      <router-link
        v-for="row in example.rows" :key="row.id"
        :to="{ name: 'masechet', params: { id: row.id } }" class="example-row d-block"
      >
        <div class="comparison align-center mb-1">
          <TractateName :id="row.id" hide-hebrew class="text-title-small" />
          <span class="text-title-medium">{{ row.printed }}</span>
          <strong class="text-primary text-headline-small">{{ row.main }}</strong>
        </div>
        <StackedBar
          :segments="row.segments" :max="example.max" :legend="false" :height="12" silent
          :ariaLabel="$t('home.exampleBar', { printed: row.printed, main: row.main })"
        />
      </router-link>
      <div class="d-flex align-center ga-2 mt-4 text-body-small">
        <v-icon icon="mdi-square-rounded" size="14" color="primary" aria-hidden="true" />
        {{ $t('home.exampleLegend') }}
      </div>
      <v-btn :to="example.target" color="primary" variant="tonal" :append-icon="forwardIcon" class="mt-4">
        {{ $t('compare.openExample') }}
      </v-btn>
    </v-card>
  </v-sheet>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMetrics } from '@/composables/useMetrics'
import { useDirectionIcons } from '@/composables/useDirectionIcons'
import { compareTarget } from '@/utils/compare'
import { printedVsGemara } from '@/utils/didYouKnow'
import { formatNumber } from '@/utils/format'
import { shareUrl } from '@/utils/links'
import StackedBar from '@/components/charts/StackedBar.vue'
import TractateName from '@/components/common/TractateName.vue'
import ShareButton from '@/components/common/ShareButton.vue'

const { t } = useI18n()
const { forwardIcon } = useDirectionIcons()
const { tractates } = useMetrics()
const example = computed(() => {
  const pair = printedVsGemara(tractates.value)
  if (!pair) return null
  const { long, short } = pair
  const names = { long: t(`tractate.${long.id}`), short: t(`tractate.${short.id}`) }
  return {
    target: compareTarget(long.id, short.id, ['main']),
    title: t('home.exampleTitle', names),
    summary: t('compare.share.example', {
      longPrinted: formatNumber(long.printed), shortPrinted: formatNumber(short.printed),
      longMain: formatNumber(long.main), shortMain: formatNumber(short.main),
    }),
    max: long.printed,
    rows: [long, short].map(({ id, printed, main }) => ({
      id, printed: formatNumber(printed), main: formatNumber(main),
      segments: [
        { id: 'main' as const, value: main },
        { id: 'rest' as const, value: printed - main },
      ],
    })),
  }
})
</script>

<style scoped>
.intro {
  display: grid;
  align-items: center;
  gap: 1.5rem;
}
@media (min-width: 960px) {
  .intro { grid-template-columns: 1.08fr 1fr; gap: 2.5rem; }
}
h1 {
  font-family: Georgia, 'Times New Roman', serif;
  font-size: clamp(2rem, 4vw, 2.85rem);
  line-height: 1.07;
  text-wrap: balance;
}
.comparison {
  display: grid;
  grid-template-columns: 1fr 1fr 1.25fr;
  text-align: end;
  gap: 0.25rem;
  font-variant-numeric: tabular-nums;
}
.comparison > :first-child { text-align: start; }
.example-row { color: inherit; text-decoration: none; margin-top: 0.75rem; }
.example-row:hover .comparison > :first-child { text-decoration: underline; }
</style>
