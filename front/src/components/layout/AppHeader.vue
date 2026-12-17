<template>
  <v-app-bar flat border="b" density="comfortable">
    <v-app-bar-nav-icon v-if="mobile" :aria-label="$t('menu.openMenu')" @click="emit('open-menu')" />
    <v-app-bar-title>
      <router-link to="/" class="brand text-decoration-none text-primary font-weight-bold">
        <img :src="book" width="32" height="32" alt="" class="me-2 d-none d-sm-inline-block" />
        {{ $t('app.title') }}
      </router-link>
    </v-app-bar-title>
    <template v-if="!mobile">
      <v-btn v-for="item in navItems" :key="item.to" :to="item.to" variant="text" :exact="item.to === '/'">
        {{ $t(item.labelKey) }}
      </v-btn>
    </template>
    <template #append>
      <LanguageSelection />
      <v-btn icon="mdi-tune-variant" :aria-label="$t('menu.preferences')" @click="emit('open-preferences')" />
    </template>
  </v-app-bar>
</template>

<script setup lang="ts">
import { useDisplay } from 'vuetify'
import LanguageSelection from '@/components/common/LanguageSelection.vue'
import { navItems } from './navItems'

const emit = defineEmits<{ 'open-preferences': []; 'open-menu': [] }>()
const book = `${import.meta.env.BASE_URL}book.svg`
const { smAndDown: mobile } = useDisplay()
</script>

<style scoped>
.brand { display: inline-flex; align-items: center; }
@media (max-width: 599px) {
  .brand { font-size: clamp(0.875rem, 4vw, 1.125rem); }
}
</style>
