<template>
  <v-card tag="section" aria-labelledby="compare-by-text-title" variant="outlined" class="pa-3 pa-sm-4">
    <h2 id="compare-by-text-title" class="text-title-large mt-0 mb-1">{{ $t('compare.byText') }}</h2>
    <p class="text-body-small text-medium-emphasis mt-0 mb-1">{{ $t('compare.byTextHint') }}</p>
    <v-table class="text-table" density="comfortable">
      <thead>
        <tr>
          <th scope="col">{{ $t('compare.textColumn') }}</th>
          <th scope="col"><TractateName :id="result.a.id" /></th>
          <th scope="col"><TractateName :id="result.b.id" /></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.id">
          <th scope="row"><TextName :id="row.id" dot /></th>
          <td v-for="(value, index) in row.values" :key="index">
            <strong v-if="value?.state === 'measured' && value.total !== null" class="quantity">
              {{ formatNumber(value.total, 2) }}
            </strong>
            <span v-else class="text-body-small">
              {{ $t(value?.state === 'not-printed' ? 'compare.notPrinted' : 'compare.unmeasured') }}
            </span>
          </td>
        </tr>
      </tbody>
    </v-table>
  </v-card>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { CompareResult } from '@/utils/compare'
import { formatNumber } from '@/utils/format'
import TextName from '@/components/common/TextName.vue'
import TractateName from '@/components/common/TractateName.vue'

const props = defineProps<{ result: CompareResult }>()
const rows = computed(() => props.result.texts.map((id, index) => ({
  id, values: [props.result.a.texts[index], props.result.b.texts[index]],
})))
</script>

<style scoped>
.text-table :deep(table) { table-layout: fixed; }
.text-table :deep(th),
.text-table :deep(td) {
  padding: 0.5rem;
  overflow-wrap: anywhere;
}
.text-table :deep(tr > :first-child) { inline-size: 33%; }
.text-table :deep(thead th) { font-weight: 700; }
.quantity { font-variant-numeric: tabular-nums; }
</style>
