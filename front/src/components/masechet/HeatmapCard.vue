<template>
  <v-card v-if="textId" variant="outlined" tag="section" aria-labelledby="density-map">
    <v-card-title id="density-map" tag="h2" class="text-title-large">{{ $t('masechet.heatmap.title') }}</v-card-title>
    <v-card-text>
      <p class="text-body-medium text-medium-emphasis mb-3">{{ $t('masechet.heatmap.hint') }}</p>
      <div class="d-flex flex-wrap ga-2 mb-3" role="group" :aria-label="$t('masechet.heatmap.pickText')">
        <v-btn
          v-for="id in measured"
          :key="id"
          :variant="id === textId ? 'tonal' : 'outlined'"
          :aria-pressed="id === textId"
          rounded="pill"
          size="small"
          color="primary"
          @click="chosen = id"
        >
          <TextName :id="id" dot />
        </v-btn>
      </div>
      <PageHeatmap :tractate-id="tractateId" :text-id="textId" :selected="selected" @select="emit('select', $event)" />
    </v-card-text>
    <v-card-actions v-if="selected" class="justify-end px-4 pb-4">
      <v-btn variant="tonal" color="primary" @click="emit('viewAmud')">
        {{ $t('masechet.amud.view', { amud: selected }) }}
      </v-btn>
    </v-card-actions>
  </v-card>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { TextId } from '@/types/metrics'
import { useMetrics } from '@/composables/useMetrics'
import { measuredTextIds } from '@/utils/masechet'
import PageHeatmap from '@/components/charts/PageHeatmap.vue'
import TextName from '@/components/common/TextName.vue'

const props = defineProps<{ tractateId: string; selected: string | null }>()
const emit = defineEmits<{ select: [amud: string]; viewAmud: [] }>()

const { tractate } = useMetrics()
const chosen = ref<TextId | null>(null)

const measured = computed(() => {
  const current = tractate(props.tractateId)
  return current ? measuredTextIds(current) : []
})
// Falls back to the first measured text when the choice does not exist in this masechet.
const textId = computed<TextId | null>(() =>
  chosen.value && measured.value.includes(chosen.value) ? chosen.value : (measured.value[0] ?? null),
)
</script>
