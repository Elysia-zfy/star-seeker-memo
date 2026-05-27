<script setup lang="ts">
import CornerOrnament from './CornerOrnament.vue'

withDefaults(
  defineProps<{
    color?: string
    size?: number
  }>(),
  { color: 'var(--xx-amber)', size: 44 }
)
</script>

<template>
  <CornerOrnament pos="tl" :color="color" :size="size" />
  <CornerOrnament pos="tr" :color="color" :size="size" />
  <CornerOrnament pos="bl" :color="color" :size="size" />
  <CornerOrnament pos="br" :color="color" :size="size" />
</template>
