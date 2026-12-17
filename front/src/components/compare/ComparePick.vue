<template>
  <v-autocomplete
    :id="`compare-pick-${side}`"
    :model-value="modelValue"
    :items="items"
    :label="$t(`compare.pick.${side}`)"
    :aria-describedby="modelValue ? `compare-pick-${side}-value` : undefined"
    :custom-filter="filter"
    :no-data-text="$t('compare.noMatches')"
    :disabled="disabled"
    :menu-props="{ minWidth: 240 }"
    auto-select-first="exact"
    clearable
    persistent-clear
    hide-details
    variant="outlined"
    density="compact"
    @update:model-value="update"
  >
    <template #item="{ item, props: option }">
      <v-list-item v-bind="option" role="option">
        <template #title><TractateName :id="item.value" /></template>
      </v-list-item>
    </template>
    <template #selection="{ item }">
      <span :id="`compare-pick-${side}-value`" class="picked-name" :title="item.title">
        <TractateName :id="item.value" hide-hebrew />
      </span>
    </template>
    <template #clear="{ props: clear }">
      <v-btn icon variant="text" size="28"
        :aria-label="$t(`compare.clear.${side}`)" @click="clear.onClick"
        @keydown.enter.stop @keydown.space.stop>
        <v-icon icon="mdi-close" size="18" aria-hidden="true" />
      </v-btn>
    </template>
  </v-autocomplete>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Tractate } from '@/types/metrics'
import { matchesTractate } from '@/utils/masechtotSearch'
import TractateName from '@/components/common/TractateName.vue'

const props = defineProps<{
  side: 'a' | 'b'
  modelValue: string | null
  other: string | null
  tractates: readonly Pick<Tractate, 'id'>[]
  disabled: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [id: string | null] }>()
const { t } = useI18n()
const items = computed(() => props.tractates
  .filter(({ id }) => id !== props.other || id === props.modelValue)
  .map(({ id }) => ({ title: t(`tractate.${id}`), value: id })))

function filter(_value: string, query: string, item?: { raw?: unknown }): boolean {
  const id = (item?.raw as { value?: string } | undefined)?.value
  return id !== undefined && matchesTractate(id, query)
}

function update(id: string | null) {
  if (id === null || items.value.some((item) => item.value === id)) emit('update:modelValue', id)
}
</script>

<style scoped>
.picked-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
:deep(.v-field__input) { flex-wrap: nowrap; }
:deep(.v-autocomplete__selection) { min-inline-size: 0; }
:deep(.v-field__input > input) { min-width: 2ch; }
:deep(.v-field) {
  --v-field-padding-start: 10px;
  --v-field-padding-end: 8px;
  --v-field-input-column-gap: 0.125rem;
}
</style>
