<template>
  <div class="d-flex flex-column ga-8">
    <HomeIntro />
    <DafYomiCard />
    <ShasFigures />
    <DidYouKnow />
  </div>
</template>

<script setup lang="ts">
import DafYomiCard from '@/components/home/DafYomiCard.vue'
import HomeIntro from '@/components/home/HomeIntro.vue'
import ShasFigures from '@/components/home/ShasFigures.vue'
import DidYouKnow from '@/components/home/DidYouKnow.vue'
</script>
