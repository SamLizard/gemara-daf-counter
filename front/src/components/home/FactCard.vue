<template>
  <v-card border class="pa-4 h-100 d-flex flex-column">
    <v-icon icon="mdi-lightbulb-on-outline" color="secondary" class="mb-2" aria-hidden="true" />
    <i18n-t :keypath="fact.key" tag="p" scope="global" class="text-body-large flex-grow-1">
      <template v-for="(id, name) in fact.tractates" :key="name" #[name]>
        <TractateName :id="id" hide-hebrew class="font-weight-medium" />
      </template>
      <template v-for="(value, name) in fact.values" :key="name" #[name]>
        <bdi class="font-weight-medium">{{ value }}</bdi>
      </template>
    </i18n-t>
    <div class="d-flex justify-space-between align-center ga-2 mt-3">
      <v-btn :to="fact.to" color="primary" variant="text" :append-icon="forwardIcon" class="px-1">
        {{ $t('home.facts.open') }}
      </v-btn>
      <ShareButton icon-only :title="$t('home.facts.title')" :summary="summary" :url="shareUrl(fact.to)" />
    </div>
  </v-card>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Fact } from '@/utils/didYouKnow'
import { shareUrl } from '@/utils/links'
import ShareButton from '@/components/common/ShareButton.vue'
import { useDirectionIcons } from '@/composables/useDirectionIcons'
import TractateName from '@/components/common/TractateName.vue'

const props = defineProps<{ fact: Fact }>()
const { t } = useI18n()
const { forwardIcon } = useDirectionIcons()
const summary = computed(() => {
  const { key, tractates, values } = props.fact
  const names = Object.entries(tractates).map(([slot, id]) => [slot, t(`tractate.${id}`)])
  return t(key, { ...Object.fromEntries(names), ...values })
})
</script>
