<template>
  <div class="about mx-auto d-flex flex-column ga-6 ga-md-8">
    <AboutUnit>
      <template #intro>
        <header class="masthead">
          <p class="eyebrow text-label-large text-primary mt-0 mb-2">{{ $t('about.eyebrow') }}</p>
          <h1 class="text-primary mt-0 mb-2">{{ $t('about.title') }}</h1>
          <p class="text-body-large my-0">{{ $t('about.intro') }}</p>
        </header>
      </template>
    </AboutUnit>
    <AboutMethod />
    <AboutSources />
  </div>
</template>

<script setup lang="ts">
import AboutUnit from '@/components/about/AboutUnit.vue'
import AboutMethod from '@/components/about/AboutMethod.vue'
import AboutSources from '@/components/about/AboutSources.vue'
</script>

<style scoped>
.about {
  max-inline-size: 960px;
}
.masthead h1 {
  font-family: Georgia, 'Times New Roman', serif;
  font-size: clamp(2.4rem, 5vw, 4.25rem);
  line-height: 1.05;
  text-wrap: balance;
}
.masthead > p {
  max-inline-size: 48ch;
}
.eyebrow {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}
.eyebrow::before {
  content: '';
  inline-size: 1.75rem;
  block-size: 3px;
  background: rgb(var(--v-theme-secondary));
}
</style>
