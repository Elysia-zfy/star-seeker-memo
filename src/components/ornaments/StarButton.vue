<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    variant?: 'primary' | 'ghost'
    accent?: string
    size?: 'sm' | 'md' | 'lg'
  }>(),
  { variant: 'primary', accent: 'var(--xx-amber)', size: 'md' }
)

const style = computed(() => {
  const pad =
    props.size === 'lg' ? '12px 28px' : props.size === 'sm' ? '6px 14px' : '9px 20px'
  const fontSize = props.size === 'lg' ? 14 : props.size === 'sm' ? 11 : 12.5
  if (props.variant === 'primary') {
    return {
      padding: pad,
      fontSize: `${fontSize}px`,
      background: `linear-gradient(180deg, oklch(from ${props.accent} calc(l + 0.05) c h), ${props.accent})`,
      color: 'var(--xx-void)',
      boxShadow: `0 0 18px oklch(from ${props.accent} l c h / 0.55), 0 0 0 1px oklch(from ${props.accent} calc(l + 0.1) c h / 0.6)`,
      fontWeight: 600,
      border: 'none',
    }
  }
  return {
    padding: pad,
    fontSize: `${fontSize}px`,
    background: 'transparent',
    color: props.accent,
    border: `1px solid oklch(from ${props.accent} l c h / 0.5)`,
  }
})
</script>

<template>
  <button class="xx-btn" :style="style">
    <slot />
  </button>
</template>

<style lang="scss" scoped>
.xx-btn {
  font-family: var(--xx-body);
  letter-spacing: 0.16em;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border-radius: 4px;
  position: relative;
  transition: transform 0.15s, filter 0.15s;

  &:hover { filter: brightness(1.08); }
  &:active { transform: translateY(1px); }
}
</style>
