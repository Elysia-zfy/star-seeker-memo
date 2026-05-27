<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    width?: number | string
    color?: string
    label?: string | null
  }>(),
  { width: 220, color: 'var(--xx-amber)', label: null }
)

const cssWidth = computed(() =>
  typeof props.width === 'number' ? `${props.width}px` : props.width
)

// Two MIRRORED gradients — both lines peak in brightness near the
// diamond and fade out at the outer edges. Earlier both lines shared
// `linear-gradient(transparent, color 80%, transparent)`, which made
// the visible "mass" of the left line cluster near the diamond while
// the visible mass of the right line clustered near the FAR right
// edge — pushing the overall optical center to the right and making
// the diamond look shoved off to the left. Symmetric pair fixes it.
const leftLine = computed(
  () => `linear-gradient(90deg, transparent, ${props.color})`
)
const rightLine = computed(
  () => `linear-gradient(90deg, ${props.color}, transparent)`
)
</script>

<template>
  <div class="xx-diamond-divider" :style="{ width: cssWidth }">
    <span class="xx-diamond-divider__line" :style="{ background: leftLine }" />
    <svg width="14" height="14" viewBox="0 0 14 14">
      <path d="M7 1 L8 6 L13 7 L8 8 L7 13 L6 8 L1 7 L6 6 Z" :fill="color" />
    </svg>
    <template v-if="label">
      <span class="xx-diamond-divider__label">{{ label }}</span>
      <svg width="14" height="14" viewBox="0 0 14 14">
        <path d="M7 1 L8 6 L13 7 L8 8 L7 13 L6 8 L1 7 L6 6 Z" :fill="color" />
      </svg>
    </template>
    <span class="xx-diamond-divider__line" :style="{ background: rightLine }" />
  </div>
</template>

<style lang="scss" scoped>
.xx-diamond-divider {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  font-family: var(--xx-body);
  font-size: 11px;
  letter-spacing: 0.15em;
  color: var(--xx-text-faint);
  // The divider is a block-level flex container. With an explicit
  // `width: 60%` (or any value < 100%) it would otherwise sit at the
  // left edge of its parent — `justify-content: center` only centers
  // the children WITHIN this box, not the box itself. Parent's
  // text-align: center doesn't help because text-align is for inline
  // content. `margin-inline: auto` is what makes the box itself
  // center, which is what makes the diamond actually appear in the
  // middle of the dialog.
  margin-inline: auto;

  &__line { flex: 1; height: 1px; }
  &__label { white-space: nowrap; }
}
</style>
