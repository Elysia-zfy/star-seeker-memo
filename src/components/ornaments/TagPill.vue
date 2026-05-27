<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    color?: string
    size?: 'sm' | 'md'
    active?: boolean
  }>(),
  { color: 'var(--xx-mauve)', size: 'sm', active: false }
)

const style = computed(() => ({
  padding: props.size === 'sm' ? '2px 8px' : '4px 12px',
  fontSize: props.size === 'sm' ? '10.5px' : '12px',
  color: props.active ? 'var(--xx-void)' : props.color,
  background: props.active
    ? props.color
    : `oklch(from ${props.color} l c h / 0.14)`,
  border: `1px solid oklch(from ${props.color} l c h / ${props.active ? 1 : 0.4})`,
}))

const dotStyle = computed(() => ({
  background: props.active ? 'var(--xx-void)' : props.color,
}))
</script>

<template>
  <span class="xx-pill" :style="style">
    <span class="xx-pill__dot" :style="dotStyle" />
    <slot />
  </span>
</template>

<style lang="scss" scoped>
.xx-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border-radius: var(--xx-radius-pill);
  font-family: var(--xx-body);
  letter-spacing: 0.04em;
  white-space: nowrap;

  &__dot {
    width: 4px;
    height: 4px;
    border-radius: 999px;
  }
}
</style>
