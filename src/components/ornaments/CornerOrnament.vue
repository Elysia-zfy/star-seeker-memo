<script setup lang="ts">
import { computed } from 'vue'

type Pos = 'tl' | 'tr' | 'bl' | 'br'

const props = withDefaults(
  defineProps<{
    pos?: Pos
    color?: string
    size?: number
  }>(),
  { pos: 'tl', color: 'var(--xx-amber)', size: 48 }
)

const style = computed(() => {
  const rot = { tl: 0, tr: 90, br: 180, bl: 270 }[props.pos]
  const offset: Record<string, string> = {
    tl: 'top: 8px; left: 8px;',
    tr: 'top: 8px; right: 8px;',
    br: 'bottom: 8px; right: 8px;',
    bl: 'bottom: 8px; left: 8px;',
  }
  return `${offset[props.pos]} width: ${props.size}px; height: ${props.size}px; transform: rotate(${rot}deg);`
})
</script>

<template>
  <div class="xx-corner" :style="style">
    <svg viewBox="0 0 48 48" :width="size" :height="size">
      <path d="M2 14 L2 2 L14 2" :stroke="color" stroke-width="1" fill="none" opacity="0.8" />
      <path d="M2 22 L2 18 M18 2 L22 2" :stroke="color" stroke-width="1" fill="none" opacity="0.5" />
      <path d="M8 8 L9 5 L10 8 L13 9 L10 10 L9 13 L8 10 L5 9 Z" :fill="color" opacity="0.9" />
      <circle cx="18" cy="2" r="0.8" :fill="color" />
      <circle cx="2" cy="18" r="0.8" :fill="color" />
    </svg>
  </div>
</template>

<style lang="scss" scoped>
.xx-corner {
  position: absolute;
  pointer-events: none;
  opacity: 0.85;
}
</style>
