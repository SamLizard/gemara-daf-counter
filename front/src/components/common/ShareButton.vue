<template>
  <v-dialog v-model="open" :aria-labelledby="headingId" max-width="680">
    <template #activator="{ props: activator }">
      <v-btn v-if="iconOnly" v-bind="activator" icon="mdi-share-variant-outline"
        variant="tonal" color="primary" :aria-label="$t('share.open')" :title="$t('share.open')" />
      <v-btn v-else v-bind="activator" prepend-icon="mdi-share-variant-outline"
        variant="tonal" color="primary">
        {{ $t('share.open') }}
      </v-btn>
    </template>

    <v-card rounded="xl">
      <v-sheet class="d-flex align-center justify-space-between ps-5 pe-2 pt-2">
        <v-card-title :id="headingId" tag="h2" class="pa-0 text-title-large">
          {{ $t('share.heading') }}
        </v-card-title>
        <v-btn icon="mdi-close" variant="text" :aria-label="$t('share.close')" @click="open = false" />
      </v-sheet>

      <v-card-text class="d-flex flex-column ga-4 pa-5">
        <v-img v-if="image" :src="image.src" :alt="previewAlt" :aspect-ratio="SHARE_IMAGE_RATIO"
          eager class="rounded-lg" />
        <v-responsive v-else :aspect-ratio="SHARE_IMAGE_RATIO" class="rounded-lg bg-surface-variant">
          <v-sheet color="transparent" class="fill-height d-flex flex-column align-center justify-center ga-3 pa-4 text-center">
            <v-progress-circular v-if="rendering" indeterminate color="primary" size="24" aria-hidden="true" />
            <v-icon v-else icon="mdi-image-off-outline" color="primary" aria-hidden="true" />
            <span role="status" class="text-body-medium">
              {{ $t(rendering ? 'share.loading' : 'share.imageUnavailable') }}
            </span>
          </v-sheet>
        </v-responsive>

        <v-text-field :id="linkId" :label="$t('share.link')" :model-value="url" readonly
          variant="outlined" density="compact" hide-details class="share-link" />

        <v-sheet class="d-flex flex-wrap ga-2">
          <v-btn class="flex-grow-1" color="primary" variant="tonal" prepend-icon="mdi-link-variant"
            @click="copyLink">
            {{ $t('share.copy') }}
          </v-btn>
          <v-btn v-if="hasNativeShare" class="flex-grow-1" color="primary" variant="tonal"
            prepend-icon="mdi-share-variant-outline" :disabled="rendering || sharing" @click="shareNatively">
            {{ $t('share.native') }}
          </v-btn>
          <v-btn class="flex-grow-1" color="primary" variant="tonal" prepend-icon="mdi-download-outline"
            :href="image?.src" :download="filename" :disabled="!image" @click="feedback = 'share.downloadStarted'">
            {{ $t('share.save') }}
          </v-btn>
        </v-sheet>

        <v-sheet role="status" aria-atomic="true" class="share-feedback text-body-small text-medium-emphasis">
          {{ feedback ? $t(feedback) : '' }}
        </v-sheet>
      </v-card-text>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRtl } from 'vuetify'
import { renderShareImage, SHARE_IMAGE_RATIO } from '@/utils/shareImage'
import { nativeShareData } from '@/utils/shareNative'

const props = withDefaults(defineProps<{
  title: string
  summary: string
  url: string
  eyebrow?: string
  iconOnly?: boolean
}>(), { eyebrow: '', iconOnly: false })

const { t } = useI18n()
const { isRtl } = useRtl()
const headingId = useId()
const linkId = useId()
const filename = 'gemara-daf-counter.png'
const hasNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
const open = ref(false)
const rendering = ref(false)
const sharing = ref(false)
const feedback = ref('')
const image = shallowRef<{ png: Blob; src: string }>()
const appName = computed(() => t('app.title'))
const previewAlt = computed(() =>
  [t('share.preview'), appName.value, props.eyebrow, props.title, props.summary].filter(Boolean).join('\n'),
)
let session = 0

watch(
  () => [open.value, props.title, props.summary, props.url, props.eyebrow, appName.value, isRtl.value] as const,
  async ([visible, title, summary, url, eyebrow, appName, rtl], _, onCleanup) => {
    session += 1
    feedback.value = ''
    image.value = undefined
    rendering.value = visible
    if (!visible) return

    let active = true
    let src: string | undefined
    onCleanup(() => {
      active = false
      if (src) URL.revokeObjectURL(src)
    })
    try {
      const png = await renderShareImage({ title, summary, url, eyebrow, appName, rtl })
      if (!active) return
      src = URL.createObjectURL(png)
      image.value = { png, src }
    } catch (error) {
      if (active) console.error('Share image rendering failed', error)
    } finally {
      if (active) rendering.value = false
    }
  },
)

async function copyLink() {
  const current = session
  feedback.value = ''
  try {
    await navigator.clipboard.writeText(props.url)
    if (session === current) feedback.value = 'share.copied'
  } catch {
    if (session !== current) return
    const field = document.getElementById(linkId) as HTMLInputElement | null
    field?.focus()
    field?.select()
    feedback.value = 'share.copyManually'
  }
}

async function shareNatively() {
  if (sharing.value) return
  const current = session
  feedback.value = ''
  sharing.value = true
  try {
    const text = [props.eyebrow.trim(), props.title.trim(), props.summary.trim()].filter(Boolean).join('\n')
    await navigator.share(nativeShareData(navigator, {
      title: props.title, text, url: props.url,
    }, image.value?.png, filename))
  } catch (error) {
    if (session === current && (!(error instanceof DOMException) || error.name !== 'AbortError')) {
      feedback.value = image.value ? 'share.nativeFailed' : 'share.nativeLinkFailed'
    }
  } finally {
    sharing.value = false
  }
}
</script>

<style scoped>
.share-link :deep(input) {
  direction: ltr;
  text-align: start;
}

.share-feedback {
  min-block-size: 1.5em;
}
</style>
