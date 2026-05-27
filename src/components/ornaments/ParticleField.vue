<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    count?: number
    color?: string
  }>(),
  { count: 14, color: 'var(--xx-star)' }
)

const items = computed(() =>
  Array.from({ length: props.count }, (_, i) => ({
    id: i,
    left: (i * 37) % 100,
    top: (i * 53) % 100,
    delay: (i * 0.7) % 4,
    size: 1 + (i % 3) * 0.6,
    dur: 3 + (i % 4),
  }))
)
</script>

<template>
  <div class="xx-particles" aria-hidden="true">
    <div
      v-for="p in items"
      :key="p.id"
      class="xx-particles__dot"
      :style="{
        left: p.left + '%',
        top: p.top + '%',
        width: p.size + 'px',
        height: p.size + 'px',
        background: color,
        boxShadow: `0 0 ${p.size * 4}px ${color}`,
        animationDuration: p.dur + 's',
        animationDelay: p.delay + 's',
      }"
    />
  </div>
</template>

<style lang="scss" scoped>
.xx-particles {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 1;

  &__dot {
    position: absolute;
    border-radius: 50%;
    opacity: 0.7;
    animation-name: xx-twinkle;
    animation-timing-function: ease-in-out;
    animation-iteration-count: infinite;
    animation-direction: alternate;
  }
}
</style>
