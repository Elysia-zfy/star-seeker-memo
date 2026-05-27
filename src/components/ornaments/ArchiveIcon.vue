<script setup lang="ts">
// 信笺 + 星形封蜡 —— "封存"的奇遇视觉隐喻。源自设计稿 ornaments.jsx
// 的 ArchiveIcon。
withDefaults(
  defineProps<{
    size?: number
    color?: string
  }>(),
  { size: 12, color: 'currentColor' }
)
</script>

<template>
  <svg :width="size" :height="size" viewBox="0 0 14 14" class="xx-archive-icon" aria-hidden="true">
    <!-- envelope body -->
    <path
      d="M2 5 L2 12 L12 12 L12 5 L7 2 Z"
      fill="none"
      :stroke="color"
      stroke-width="1"
      stroke-linejoin="round"
    />
    <!-- flap crease -->
    <path
      d="M2 5 L7 8.5 L12 5"
      fill="none"
      :stroke="color"
      stroke-width="1"
      stroke-linejoin="round"
    />
    <!-- small star wax seal -->
    <path
      d="M7 8.5 L7.7 10 L9.2 10.4 L7.7 10.8 L7 12.3 L6.3 10.8 L4.8 10.4 L6.3 10 Z"
      :fill="color"
      opacity="0.55"
    />
  </svg>
</template>

<style lang="scss" scoped>
.xx-archive-icon { display: inline-block; flex-shrink: 0; vertical-align: middle; }
</style>
