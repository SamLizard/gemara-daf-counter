<template>
  <v-table class="length-table" :gridlines="false">
    <thead>
      <tr>
        <th v-for="side in sides" :id="`compare-length-${side.id}`" :key="side.id" scope="col">
          <TractateName :id="side.id" tag="div" hide-hebrew class="result-name" />
          <span v-if="!isRtl" lang="he" dir="rtl" class="text-body-small text-medium-emphasis">
            {{ tractateHebrewName(side.id) }}
          </span>
        </th>
      </tr>
    </thead>
    <tbody v-if="result.texts.length" class="selected-lengths">
      <tr>
        <th id="compare-selected-total" colspan="2" scope="rowgroup">
          {{ $t('compare.selectedTotal') }}
          <span class="text-medium-emphasis"> · {{ $t('unit.dafim') }}</span>
        </th>
      </tr>
      <tr>
        <td v-for="side in sides" :key="side.id" :headers="`compare-selected-total compare-length-${side.id}`">
          <template v-if="side.total !== null">
            <strong class="quantity selected-quantity">{{ formatNumber(side.total) }}</strong>
            <div aria-hidden="true" class="mt-1">
              <v-progress-linear :model-value="side.total" :max="result.extent" color="primary"
                :bg-opacity="0.14" height="8" rounded />
            </div>
          </template>
          <span v-else class="text-body-small">{{ $t(`compare.totalStatus.${side.status}`) }}</span>
        </td>
      </tr>
    </tbody>
    <tbody>
      <tr>
        <th id="compare-printed-total" colspan="2" scope="rowgroup">
          {{ $t('compare.printed') }}
          <span class="text-medium-emphasis"> · {{ $t('compare.printedUnit') }}</span>
        </th>
      </tr>
      <tr>
        <td v-for="side in sides" :key="side.id" :headers="`compare-printed-total compare-length-${side.id}`">
          <strong class="quantity text-title-medium">{{ formatNumber(side.printedDafim) }}</strong>
          <div aria-hidden="true" class="mt-1">
            <v-progress-linear :model-value="side.printedDafim" :max="result.extent" color="primary"
              :bg-opacity="0.14" height="3" rounded />
          </div>
        </td>
      </tr>
    </tbody>
  </v-table>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRtl } from 'vuetify'
import type { CompareResult } from '@/utils/compare'
import { formatNumber } from '@/utils/format'
import { tractateHebrewName } from '@/utils/names'
import TractateName from '@/components/common/TractateName.vue'

const props = defineProps<{ result: CompareResult }>()
const { isRtl } = useRtl()
const sides = computed(() => [props.result.a, props.result.b])
</script>

<style scoped>
.length-table {
  background: transparent;
  color: inherit;
}
.length-table :deep(table) { table-layout: fixed; }
.length-table :deep(th),
.length-table :deep(td) {
  height: auto;
  padding: 0;
  vertical-align: top;
  overflow-wrap: anywhere;
}
.length-table :deep(tr > :first-child:not([colspan])) { padding-inline-end: 8px; }
.length-table :deep(tr > :nth-child(2)) { padding-inline-start: 8px; }
.length-table :deep(thead th) {
  border-block-end: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  padding-block-end: 0.25rem;
}
.length-table :deep(tbody th) { padding-block-start: 0.5rem; }
.result-name {
  font-size: clamp(1rem, 2vw, 1.375rem);
  font-weight: 700;
  line-height: 1.25;
}
.quantity { font-variant-numeric: tabular-nums; }
.selected-quantity {
  display: inline-block;
  font-size: clamp(1.75rem, 3.2vw, 2.5rem);
  line-height: 1.1;
}
</style>
