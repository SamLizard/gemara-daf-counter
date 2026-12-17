<template>
  <section aria-labelledby="about-sources-title">
    <h2 id="about-sources-title" class="text-title-large mb-2">{{ $t('about.sources.title') }}</h2>

    <v-expansion-panels flat variant="accordion">
      <v-expansion-panel rounded="lg" border>
        <v-expansion-panel-title class="text-title-medium text-start">
          {{ $t('about.sources.detailsTitle') }}
        </v-expansion-panel-title>
        <v-expansion-panel-text class="source-details">
          <v-list class="source-list bg-transparent pa-0">
            <v-list-item
              v-for="link in links"
              :key="link.key"
              :href="link.href"
              target="_blank"
              rel="noopener"
              prepend-icon="mdi-open-in-new"
              class="px-0 py-2"
            >
              <p class="text-title-small text-primary">
                <bdi v-if="link.key === 'hebcal'" lang="en" dir="ltr" class="source-token">{{ hebcalPackageName }}</bdi>
                <template v-else>{{ $t(`about.sources.${link.key}`) }}</template>
              </p>
              <p class="text-body-medium">{{ $t(`about.sources.${link.key}Use`) }}</p>
            </v-list-item>
          </v-list>

          <h3 class="text-title-small mt-3 mb-1">{{ $t('about.sources.attributionTitle') }}</h3>
          <template v-if="data?.attribution">
            <i18n-t keypath="about.sources.pdfAttribution" tag="p" scope="global" class="text-body-medium mb-2">
              <template #credit>
                <bdi lang="en" dir="ltr" class="credit-line"><HebrewText :text="data.attribution.pdf" /></bdi>
              </template>
            </i18n-t>
            <ul class="ps-5 d-flex flex-column ga-1 text-body-medium" lang="en" dir="ltr">
              <li v-for="source in data.attribution.sources" :key="source" class="credit-line">{{ source }}</li>
            </ul>
          </template>
          <i18n-t keypath="about.sources.hebcalCredit" tag="p" scope="global" class="text-body-medium mt-3">
            <template #packageName>
              <bdi lang="en" dir="ltr" class="source-token">{{ hebcalPackageName }}</bdi>
            </template>
            <template #license>
              <bdi lang="en" dir="ltr" class="source-token">(Hebcal, GPL-2.0)</bdi>
            </template>
          </i18n-t>
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>
  </section>
</template>

<script setup lang="ts">
import { useMetrics } from '@/composables/useMetrics'
import { sourceLinks } from '@/utils/links'
import HebrewText from '@/components/common/HebrewText.vue'

const { data } = useMetrics()

const hebcalPackageName = '@hebcal/learning'

const links = (Object.keys(sourceLinks) as (keyof typeof sourceLinks)[]).map((key) => ({
  key,
  href: sourceLinks[key],
}))
</script>

<style scoped>
.source-details {
  overflow-wrap: anywhere;
}

@media (min-width: 600px) {
  .source-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: 1rem;
  }
}

.credit-line {
  white-space: pre-wrap;
}

.source-token {
  white-space: nowrap;
}
</style>
