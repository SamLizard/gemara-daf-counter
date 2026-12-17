<template>
  <v-card class="pa-4 pa-sm-6" border>
    <div ref="heading" class="day-heading d-flex align-center flex-wrap ga-2">
      <h2 class="text-title-large font-weight-bold text-primary me-auto">{{ $t('home.dafYomi.title') }}</h2>
      <div class="d-flex align-center ga-1">
        <v-btn :icon="backIcon" variant="tonal" color="primary" size="small" :aria-label="$t('home.dafYomi.previousDay')" @click="previous" />
        <v-btn v-if="!isToday" variant="text" size="small" @click="reset">{{ $t('home.dafYomi.today') }}</v-btn>
        <v-btn :icon="forwardIcon" variant="tonal" color="primary" size="small" :aria-label="$t('home.dafYomi.nextDay')" @click="next" />
      </div>
    </div>
    <div aria-live="polite" aria-atomic="true">
      <time v-if="dates" :datetime="dates.key" class="d-flex flex-wrap ga-2 text-body-medium mt-1">
        <span>{{ dates.civil }}</span>
        <strong class="text-primary border-s ps-2">{{ dates.hebrew }}</strong>
      </time>
      <div v-if="day && tractate && dates" class="d-flex align-center justify-space-between flex-wrap ga-2 my-4">
        <router-link
          :to="{ name: 'masechet', params: { id: tractate.id }, query: { amud: amudim[0] } }"
          class="daf-link text-headline-medium font-weight-bold"
        >
          <i18n-t keypath="home.dafYomi.daf" tag="span" scope="global">
            <template #tractate><TractateName :id="tractate.id" /></template>
            <template #daf><bdi>{{ day.daf }}</bdi></template>
          </i18n-t>
          <v-icon :icon="forwardIcon" size="small" aria-hidden="true" />
        </router-link>
        <ShareButton
          v-if="density" :title="density.title" :eyebrow="dates.label" :summary="density.summary"
          :url="shareUrl({ name: 'home', query: { date: dates.key } })"
        />
      </div>
    </div>
    <template v-if="day && tractate && amudim.length">
      <v-sheet v-if="density" rounded="lg" class="density text-primary d-flex flex-wrap ga-4 pa-4 mb-4">
        <div>
          <strong class="text-headline-medium font-weight-bold">{{ density.share }}</strong>
          <div class="text-body-medium">{{ $t('home.dafYomi.density') }}</div>
        </div>
        <div>
          <span class="text-headline-medium">{{ density.average }}</span>
          <div class="text-body-medium">{{ $t('home.dafYomi.average') }}</div>
        </div>
      </v-sheet>
      <p v-if="tractate.otherCommentaries === 'not-measured'" class="text-body-small text-medium-emphasis mb-2">
        {{ $t('value.otherCommentariesNotCalculated') }}
      </p>
      <TextSelector v-model="enabledTexts" :available="available" class="mb-3" />
      <v-alert v-if="!hasTexts" type="info" variant="tonal" density="compact" class="mb-2">
        {{ $t('home.dafYomi.noEnabledText') }}
      </v-alert>
      <template v-else>
        <v-row>
          <v-col v-for="amud in amudim" :key="amud" cols="12" sm="6">
            <DafYomiAmud :tractate-id="tractate.id" :amud="amud" />
          </v-col>
        </v-row>
        <p class="text-body-small text-medium-emphasis mt-3">{{ $t('home.dafYomi.rest') }}</p>
        <v-divider class="my-4" />
        <MasechetProgress v-if="lastAmud" :tractate-id="tractate.id" :last-amud="lastAmud" />
      </template>
    </template>
    <p v-else class="text-body-medium my-4">{{ $t('home.dafYomi.unavailable') }}</p>
  </v-card>
</template>

<script setup lang="ts">
import { computed, onMounted, toRef, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useDafYomi } from '@/composables/useDafYomi'
import { useDirectionIcons } from '@/composables/useDirectionIcons'
import { usePreferences } from '@/composables/usePreferences'
import { visibleTexts } from '@/utils/metrics'
import { dateKey } from '@/utils/dafYomi'
import { formatHebrewDate, formatLongDate, gemaraDensity } from '@/utils/dafYomiStats'
import { formatPercent } from '@/utils/format'
import { shareUrl } from '@/utils/links'
import ShareButton from '@/components/common/ShareButton.vue'
import TextSelector from '@/components/common/TextSelector.vue'
import TractateName from '@/components/common/TractateName.vue'
import DafYomiAmud from './DafYomiAmud.vue'
import MasechetProgress from '@/components/common/MasechetProgress.vue'

const props = defineProps<{ date?: Date }>()

const { t, locale } = useI18n()
const { backIcon, forwardIcon } = useDirectionIcons()
const { enabledTexts } = usePreferences()
const { date, day, tractate, amudim, lastAmud, previous, next, reset, isToday } = useDafYomi(toRef(props, 'date'))

const heading = useTemplateRef('heading')
const route = useRoute()
onMounted(() => {
  if (route.query.date !== undefined) heading.value?.scrollIntoView()
})

const dates = computed(() => {
  if (!date.value) return null
  const civil = formatLongDate(date.value, locale.value)
  const hebrew = formatHebrewDate(date.value, locale.value)
  return { civil, hebrew, key: dateKey(date.value), label: `${civil} · ${hebrew}` }
})
const density = computed(() => {
  if (!tractate.value || !day.value) return null
  const values = gemaraDensity(tractate.value, amudim.value)
  if (!values) return null
  const name = t(`tractate.${tractate.value.id}`)
  const share = formatPercent(values.daf)
  const average = formatPercent(values.average)
  return {
    share, average,
    title: t('home.dafYomi.daf', { tractate: name, daf: day.value.daf }),
    summary: t('home.dafYomi.summary', { share, average, tractate: name }),
  }
})
const available = computed(() => tractate.value?.texts.map((text) => text.id))
const hasTexts = computed(() => !!tractate.value && visibleTexts(tractate.value, enabledTexts.value).length > 0)
</script>

<style scoped>
.day-heading { scroll-margin-top: 6rem; }
.density { background: rgba(var(--v-theme-primary), 0.065); }
.density > div { flex: 1; }
.daf-link {
  color: inherit;
  text-decoration: none;
}
.daf-link:hover,
.daf-link:focus-visible {
  text-decoration: underline;
}
</style>
