<script setup lang="ts">
withDefaults(
  defineProps<{
    active?: boolean
  }>(),
  { active: false }
)

const emit = defineEmits<{ (e: 'click'): void }>()
</script>

<template>
  <button
    class="mode-btn"
    :class="{ 'mode-btn--active': active }"
    @click="emit('click')"
  >
    <slot />
  </button>
</template>

<style lang="scss" scoped>
.mode-btn {
  padding: 4px 12px;
  border: none;
  background: transparent;
  color: var(--xx-text-dim);
  border-radius: 4px;
  font-family: var(--xx-title);
  font-size: 12px;
  letter-spacing: 0.1em;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;

  &:hover { color: var(--xx-text); }

  &--active {
    background: linear-gradient(180deg, oklch(0.85 0.14 78), oklch(0.78 0.13 78));
    color: var(--xx-void);
    box-shadow: 0 0 8px oklch(0.85 0.14 78 / 0.5);
  }
}
</style>
