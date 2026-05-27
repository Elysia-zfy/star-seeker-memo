<script setup lang="ts">
import { computed } from 'vue'

export type Mood = 'star' | 'sun' | 'rain' | 'moon' | 'storm'

const props = withDefaults(
  defineProps<{
    mood?: Mood
    size?: number
  }>(),
  { mood: 'star', size: 16 }
)

const map: Record<Mood, { color: string; glyph: string }> = {
  star:  { color: 'var(--xx-star)',  glyph: 'M7 1 L8 5 L12 6 L8 7 L7 11 L6 7 L2 6 L6 5 Z' },
  sun:   { color: 'var(--xx-amber)', glyph: 'M7 3 a4 4 0 1 1 0 8 a4 4 0 1 1 0 -8 M7 0 L7 2 M7 12 L7 14 M0 7 L2 7 M12 7 L14 7 M2 2 L3.5 3.5 M10.5 10.5 L12 12 M2 12 L3.5 10.5 M10.5 3.5 L12 2' },
  rain:  { color: 'var(--xx-mauve)', glyph: 'M3 7 a3 3 0 0 1 8 0 q1 0 1 2 q0 1 -2 1 H4 q-2 0 -2 -1 q0 -2 1 -2 M5 10 L4 13 M8 10 L7 13 M10 10 L9 13' },
  moon:  { color: 'var(--xx-text)',  glyph: 'M11 7 a5 5 0 1 1 -7.5 -4.3 a4 4 0 0 0 7.5 4.3 Z' },
  storm: { color: 'var(--xx-rose)',  glyph: 'M7 1 L4 7 L7 7 L5 13 L11 6 L8 6 Z' },
}

const data = computed(() => map[props.mood])
const stroked = computed(() => props.mood === 'rain' || props.mood === 'sun')
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 14 14" class="xx-mood">
    <path
      :d="data.glyph"
      :fill="stroked ? 'none' : data.color"
      :stroke="data.color"
      :stroke-width="stroked ? 1.2 : 0"
    />
  </svg>
</template>

<style lang="scss" scoped>
.xx-mood {
  display: inline-block;
  flex-shrink: 0;
}
</style>
