<template>
  <v-card variant="outlined" tag="section" aria-labelledby="masechet-strip">
    <v-card-title id="masechet-strip" tag="h2" class="text-title-large">{{ $t('masechet.strip.title') }}</v-card-title>
    <v-card-text>
      <h3 class="text-title-small mb-2">{{ $t('masechet.strip.texts') }}</h3>
      <TextSelector v-model="enabledTexts" :available="available" :label="$t('masechet.strip.texts')" />
      <div class="rank-note rounded pa-3 my-4">
        <div class="text-title-small">{{ rankLabel }}</div>
        <p class="text-body-small text-medium-emphasis mb-0">{{ $t('masechet.rankHint') }}</p>
      </div>
      <p v-if="!hasMeasuredText" class="text-body-medium text-medium-emphasis mb-0">
        {{ $t('masechet.strip.noMeasured') }}
      </p>
      <PageStrip v-else :tractate-id="tractateId" :selected="selected" @select="emit('select', $event)" />
    </v-card-text>
    <v-card-actions v-if="selected && hasMeasuredText" class="justify-end px-4 pb-4">
      <v-btn variant="tonal" color="primary" @click="emit('viewAmud')">
        {{ $t('masechet.amud.view', { amud: selected }) }}
      </v-btn>
    </v-card-actions>
  </v-card>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMetrics } from '@/composables/useMetrics'
import { usePreferences } from '@/composables/usePreferences'
import { lengthRank } from '@/utils/rank'
import PageStrip from '@/components/charts/PageStrip.vue'
import TextSelector from '@/components/common/TextSelector.vue'

const props = defineProps<{ tractateId: string; selected: string | null }>()
const emit = defineEmits<{ select: [amud: string]; viewAmud: [] }>()

const { t } = useI18n()
const { tractate, tractates } = useMetrics()
const { enabledTexts } = usePreferences()
const texts = computed(() => tractate(props.tractateId)?.texts ?? [])
const available = computed(() => texts.value.map((text) => text.id))
const hasMeasuredText = computed(() =>
  texts.value.some((text) => text.state === 'measured' && enabledTexts.value.includes(text.id)),
)
const rankLabel = computed(() => {
  const rank = lengthRank(tractates.value, props.tractateId, enabledTexts.value)
  return rank ? t('masechet.rank', { rank: rank.rank, count: rank.count }) : t('masechet.rankUnknown')
})
</script>

<style scoped>
.rank-note {
  background-color: rgba(var(--v-theme-primary), 0.08);
  border-inline-start: 2px solid rgb(var(--v-theme-primary));
}
</style>
