<template>
  <section v-if="current">
    <header class="masechet-header d-flex align-center justify-space-between flex-wrap ga-4 mb-5">
      <div>
        <div class="text-label-large text-primary mb-1">{{ $t(`order.${current.order}`) }}</div>
        <TractateName :id="tractateId" tag="h1" class="text-display-small" />
      </div>
      <div class="d-flex align-center flex-wrap ga-2">
        <v-btn :to="compareTarget(tractateId)" variant="tonal" color="primary" prepend-icon="mdi-compare-horizontal">
          {{ $t('compare.withAnother') }}
        </v-btn>
        <v-btn v-if="amud" variant="tonal" color="primary" append-icon="mdi-arrow-down" @click="emit('viewAmud')">
          {{ $t('masechet.amud.view', { amud }) }}
        </v-btn>
        <MasechetShare :tractate-id="tractateId" />
      </div>
    </header>
    <TextStatCards :tractate-id="tractateId" />
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useMetrics } from '@/composables/useMetrics'
import { compareTarget } from '@/utils/compare'
import TractateName from '@/components/common/TractateName.vue'
import MasechetShare from './MasechetShare.vue'
import TextStatCards from './TextStatCards.vue'

const props = defineProps<{ tractateId: string; amud: string | null }>()
const emit = defineEmits<{ viewAmud: [] }>()

const { tractate } = useMetrics()
const current = computed(() => tractate(props.tractateId))
</script>

<style scoped>
.masechet-header {
  padding-inline-start: 1rem;
  border-inline-start: 3px solid rgb(var(--v-theme-secondary));
}
</style>
