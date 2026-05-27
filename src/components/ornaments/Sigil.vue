<script setup lang="ts">
import { useId } from 'vue'

withDefaults(
  defineProps<{
    size?: number
    color?: string
    spin?: boolean
  }>(),
  { size: 24, color: 'var(--xx-amber)', spin: false }
)

// Stable per-instance ID — was `Math.random()` inside a `computed`,
// which could theoretically collide between two Sigils and which
// re-ran whenever `size` changed (regenerating the gradient mid-render
// and momentarily breaking the `fill="url(#...)"` reference).
// useId() returns a deterministic counter-backed string, unique per
// component instance, stable across renders.
const gradId = `sg-${useId()}`
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    :class="['xx-sigil', { 'xx-sigil--spin': spin }]"
    aria-hidden="true"
  >
    <defs>
      <radialGradient :id="gradId" cx="50%" cy="50%" r="50%">
        <stop offset="0%" :stop-color="color" stop-opacity="1" />
        <stop offset="60%" :stop-color="color" stop-opacity="0.5" />
        <stop offset="100%" :stop-color="color" stop-opacity="0" />
      </radialGradient>
    </defs>
    <circle cx="12" cy="12" r="11" :fill="`url(#${gradId})`" />
    <path
      d="M12 1 L13.2 10.8 L23 12 L13.2 13.2 L12 23 L10.8 13.2 L1 12 L10.8 10.8 Z"
      :fill="color"
    />
  </svg>
</template>

<style lang="scss" scoped>
.xx-sigil {
  display: inline-block;
  flex-shrink: 0;

  &--spin {
    animation: xx-orbit 18s linear infinite;
  }
}
</style>
