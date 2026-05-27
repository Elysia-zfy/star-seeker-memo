<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    size?: number
    color?: string
    accent?: string
    sub?: string | null
  }>(),
  {
    size: 28,
    color: 'var(--xx-text)',
    accent: 'var(--xx-amber)',
    sub: null,
  }
)

const titleStyle = computed(() => ({
  fontSize: `${props.size}px`,
  color: props.color,
}))

const subStyle = computed(() => ({
  fontSize: `${props.size * 0.42}px`,
  color: props.accent,
}))
</script>

<template>
  <div class="xx-startitle">
    <div class="xx-startitle__main" :style="titleStyle">
      <slot />
    </div>
    <div v-if="sub" class="xx-startitle__sub" :style="subStyle">{{ sub }}</div>
  </div>
</template>

<style lang="scss" scoped>
.xx-startitle {
  text-align: center;

  // padding-{left,right} compensates for `letter-spacing` so the visible
  // text actually centers. Without this, the trailing letter-spacing
  // after the last char extends the inline box rightward; text-align:
  // center then centers that *box*, leaving the visible glyphs shifted
  // half a letter-spacing to the LEFT of the true block center. That
  // makes any sibling at the same center (like the Sigil above us in
  // AboutDialog) read as "tilted right" relative to the title.
  &__main {
    font-family: var(--xx-title);
    letter-spacing: 0.2em;
    padding-left: 0.2em;
    line-height: 1;
  }

  &__sub {
    font-family: var(--xx-hand);
    letter-spacing: 0.4em;
    padding-left: 0.4em;
    margin-top: 8px;
    opacity: 0.9;
  }
}
</style>
