<template>
  <v-alert v-if="!current" type="warning" variant="tonal">
    {{ $t('app.notFound') }}
    <template #append>
      <v-btn :to="{ name: 'home' }" variant="text">{{ $t('menu.home') }}</v-btn>
    </template>
  </v-alert>
  <div v-else class="d-flex flex-column ga-6">
    <MasechetHeader :tractate-id="id" :amud="amud" @view-amud="showAmud" />
    <v-row>
      <v-col cols="12" md="5">
        <AmudDetail v-if="amud" ref="amudDetail" :tractate-id="id" :amud="amud" @select="select" />
      </v-col>
      <v-col cols="12" md="7">
        <AmudStripCard :tractate-id="id" :selected="amud" @select="select" @view-amud="showAmud" />
      </v-col>
    </v-row>
    <v-row>
      <v-col cols="12" md="7">
        <HeatmapCard :tractate-id="id" :selected="amud" @select="select" @view-amud="showAmud" />
      </v-col>
      <v-col cols="12" md="5">
        <MasechetExtremes :tractate-id="id" @select="selectAndShow" />
      </v-col>
    </v-row>
  </div>
</template>

<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useMetrics } from '@/composables/useMetrics'
import { useSelectedAmud } from '@/composables/useSelectedAmud'
import MasechetHeader from '@/components/masechet/MasechetHeader.vue'
import AmudDetail from '@/components/masechet/AmudDetail.vue'
import AmudStripCard from '@/components/masechet/AmudStripCard.vue'
import HeatmapCard from '@/components/masechet/HeatmapCard.vue'
import MasechetExtremes from '@/components/masechet/MasechetExtremes.vue'

const props = defineProps<{ id: string }>()

const { tractate } = useMetrics()
const current = computed(() => tractate(props.id))
const { amud, select } = useSelectedAmud(() => props.id)
const detail = useTemplateRef('amudDetail')

function showAmud() {
  detail.value?.focusHeading()
}

function selectAndShow(value: string) {
  select(value)
  showAmud()
}
</script>
