<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    text?: string
    size?: number
  }>(),
  { text: '寻', size: 36 }
)

const style = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
  fontSize: `${props.size * 0.55}px`,
}))
</script>

<template>
  <div class="xx-seal" :style="style">{{ text }}</div>
</template>

<style lang="scss" scoped>
.xx-seal {
  border-radius: 4px;
  background: linear-gradient(135deg, oklch(0.55 0.21 25), oklch(0.45 0.20 22));
  color: oklch(0.95 0.02 80);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-family: var(--xx-title);
  box-shadow:
    0 0 0 2px oklch(0.55 0.21 25 / 0.4),
    0 2px 8px oklch(0 0 0 / 0.3);
  transform: rotate(-4deg);
  user-select: none;
}
</style>
