<template>
  <v-card v-if="current && rowIndex >= 0" variant="outlined" tag="section" aria-labelledby="selected-amud">
    <div class="bg-surface-variant pa-4">
      <div class="d-flex align-center justify-space-between ga-2 mb-3">
        <h2 id="selected-amud" ref="heading" tabindex="-1" class="amud-heading text-title-large" aria-live="polite">
          <span class="d-block text-label-medium">{{ $t('masechet.amud.title') }}</span>
          <TractateName :id="tractateId" hide-hebrew /> <bdi dir="ltr">{{ amud }}</bdi>
        </h2>
        <MasechetShare :tractate-id="tractateId" :amud="amud" />
      </div>
      <div class="d-flex align-center ga-2">
        <v-btn
          :icon="backIcon"
          variant="tonal"
          color="primary"
          :disabled="!previous"
          :aria-label="$t('masechet.amud.previous')"
          @click="previous && emit('select', previous)"
        />
        <v-autocomplete
          :model-value="amud"
          :items="amudim"
          :label="$t('masechet.amud.jump')"
          :no-data-text="$t('masechet.amud.noMatch')"
          variant="outlined"
          density="compact"
          auto-select-first
          hide-details
          @update:model-value="choose"
        />
        <v-btn
          :icon="forwardIcon"
          variant="tonal"
          color="primary"
          :disabled="!next"
          :aria-label="$t('masechet.amud.next')"
          @click="next && emit('select', next)"
        />
      </div>
    </div>
    <v-card-text>
      <h3 class="text-title-small mb-2">{{ $t('masechet.amud.breakdown') }}</h3>
      <StackedBar
        :segments="segments"
        :ariaLabel="$t('masechet.amud.barLabel', { amud })"
        :height="32"
        :legend="false"
      />
      <v-list density="compact" bg-color="transparent" class="px-0 mt-2">
        <v-list-item v-for="text in values" :key="text.id" class="px-0">
          <div class="d-flex align-baseline justify-space-between flex-wrap ga-x-3 ga-y-1">
            <TextName :id="text.id" dot />
            <span class="text-body-medium text-medium-emphasis">{{ text.value }}</span>
          </div>
        </v-list-item>
        <v-list-item class="px-0">
          <div class="d-flex align-baseline justify-space-between flex-wrap ga-x-3 ga-y-1 text-medium-emphasis">
            <span>{{ $t('value.rest') }}</span>
            <span class="text-body-medium">{{ formatPercent(rest) }}</span>
          </div>
        </v-list-item>
        <v-list-item v-if="current.otherCommentaries === 'not-measured'" class="px-0">
          <div class="text-medium-emphasis">
            {{ $t('value.otherCommentariesNotCalculated') }}
          </div>
        </v-list-item>
      </v-list>
      <v-divider class="my-3" />
      <MasechetProgress :tractate-id="tractateId" :last-amud="amud" :show-printed="false" />
    </v-card-text>
    <v-card-actions class="px-4 pb-4">
      <v-btn :href="link" target="_blank" rel="noopener" append-icon="mdi-open-in-new" variant="tonal" color="primary">
        {{ $t('masechet.amud.open', { viewer: $t(`viewer.${viewer}`) }) }}
      </v-btn>
    </v-card-actions>
  </v-card>
</template>

<script setup lang="ts">
import { computed, onMounted, useTemplateRef } from 'vue'
import { useRoute } from 'vue-router'
import { useMetrics } from '@/composables/useMetrics'
import { usePreferences } from '@/composables/usePreferences'
import { useDirectionIcons } from '@/composables/useDirectionIcons'
import { pageIndex } from '@/utils/metrics'
import { amudRest, amudSegments, amudValue, neighbourAmud } from '@/utils/masechet'
import { formatFraction, formatPercent } from '@/utils/format'
import { pageUrl } from '@/utils/links'
import StackedBar from '@/components/charts/StackedBar.vue'
import TextName from '@/components/common/TextName.vue'
import TractateName from '@/components/common/TractateName.vue'
import MasechetShare from './MasechetShare.vue'
import MasechetProgress from '@/components/common/MasechetProgress.vue'

const props = defineProps<{ tractateId: string; amud: string }>()
const emit = defineEmits<{ select: [amud: string] }>()

const { tractate } = useMetrics()
const { viewer } = usePreferences()
const { backIcon, forwardIcon } = useDirectionIcons()
const heading = useTemplateRef('heading')
const route = useRoute()
onMounted(() => {
  if (route.query.amud === props.amud) heading.value?.scrollIntoView()
})

const current = computed(() => tractate(props.tractateId))
const amudim = computed(() => current.value?.pages.map(([amud]) => amud) ?? [])
const rowIndex = computed(() => (current.value ? pageIndex(current.value, props.amud) : -1))
const ids = computed(() => current.value?.texts.map((text) => text.id) ?? [])
const segments = computed(() => (current.value ? amudSegments(current.value, rowIndex.value, ids.value) : []))
const fractions = computed(() => {
  const tractateValue = current.value
  return tractateValue ? ids.value.map((id) => ({ id, value: amudValue(tractateValue, rowIndex.value, id) })) : []
})
const values = computed(() => fractions.value.map(({ id, value }) => ({ id, value: formatFraction(value) })))
const rest = computed(() => amudRest(fractions.value.map(({ value }) => value)))
const previous = computed(() => (current.value ? neighbourAmud(current.value, props.amud, -1) : null))
const next = computed(() => (current.value ? neighbourAmud(current.value, props.amud, 1) : null))
const link = computed(() => pageUrl(viewer.value, props.tractateId, props.amud))

function choose(value: string | null) {
  if (value) emit('select', value)
}

function focusHeading() {
  heading.value?.focus({ preventScroll: true })
  heading.value?.scrollIntoView({ block: 'start' })
}

defineExpose({ focusHeading })
</script>

<style scoped>
.amud-heading {
  scroll-margin-block-start: 5rem;
}
</style>
