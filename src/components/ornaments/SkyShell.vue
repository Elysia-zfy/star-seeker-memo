<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    accent?: string
  }>(),
  { accent: 'var(--xx-amber)' }
)

const trimStyle = computed(() => ({
  boxShadow: `0 0 0 1px oklch(from ${props.accent} l c h / 0.18), 0 0 0 2px oklch(from ${props.accent} l c h / 0.05)`,
}))
</script>

<template>
  <div class="xx-frame xx-shell">
    <div class="xx-nebula" />
    <div class="xx-stars" />
    <div class="xx-shell__content">
      <slot />
    </div>
    <div class="xx-shell__trim" :style="trimStyle" />
  </div>
</template>

<style lang="scss" scoped>
.xx-shell {
  &__content {
    position: relative;
    height: 100%;
    display: flex;
    flex-direction: column;
    z-index: 2;
  }

  &__trim {
    position: absolute;
    inset: 8px;
    border-radius: 12px;
    pointer-events: none;
    z-index: 1;
  }
}
</style>
