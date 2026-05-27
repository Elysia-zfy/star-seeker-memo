<script setup lang="ts">
// 奇遇风图钉 — 菱形钉头 + 三角针尖。filled=true 时钉头实心 + 中心嵌一颗
// 小星形（封蜡感）。源自设计稿 ornaments.jsx 的 PinIcon。
withDefaults(
  defineProps<{
    size?: number
    color?: string
    filled?: boolean
  }>(),
  { size: 12, color: 'currentColor', filled: false }
)
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 14 14" class="xx-pin-icon" aria-hidden="true">
    <!-- diamond head -->
    <path
      d="M7 1 L11 5 L7 9 L3 5 Z"
      :fill="filled ? color : 'none'"
      :stroke="color"
      stroke-width="1"
      stroke-linejoin="round"
    />
    <!-- triangle needle -->
    <path
      d="M5.5 9 L8.5 9 L7 13 Z"
      :fill="color"
      :stroke="color"
      stroke-width="0.6"
      stroke-linejoin="round"
    />
    <!-- inset wax-seal star (only when filled) -->
    <path
      v-if="filled"
      d="M7 3.4 L7.6 4.7 L8.9 5 L7.6 5.3 L7 6.6 L6.4 5.3 L5.1 5 L6.4 4.7 Z"
      fill="oklch(0.20 0.07 280)"
    />
  </svg>
</template>

<style lang="scss" scoped>
.xx-pin-icon { display: inline-block; flex-shrink: 0; vertical-align: middle; }
</style>
