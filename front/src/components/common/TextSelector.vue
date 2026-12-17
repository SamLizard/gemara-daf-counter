<template>
  <div class="d-flex flex-wrap ga-2" role="group" :aria-label="label ?? $t('prefs.texts')">
    <v-btn
      v-for="id in shown"
      :key="id"
      size="small"
      rounded="pill"
      color="primary"
      :variant="model.includes(id) ? 'tonal' : 'outlined'"
      :aria-pressed="model.includes(id)"
      @click="toggle(id)"
    >
      <TextName :id="id" dot />
      <v-icon v-if="model.includes(id)" icon="mdi-check" size="small" class="ms-1" aria-hidden="true" />
    </v-btn>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { TEXT_IDS, type TextId } from '@/types/metrics'
import TextName from './TextName.vue'

// Preserve any selected texts that aren't offered on the current masechet.
const props = defineProps<{ available?: readonly TextId[]; label?: string }>()
const model = defineModel<TextId[]>({ required: true })

const shown = computed(() => TEXT_IDS.filter((id) => !props.available || props.available.includes(id)))

function toggle(id: TextId) {
  model.value = model.value.includes(id) ? model.value.filter((value) => value !== id) : [...model.value, id]
}
</script>
