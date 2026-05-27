<script setup lang="ts">
withDefaults(
  defineProps<{
    ruled?: boolean
  }>(),
  { ruled: false }
)
</script>

<template>
  <div class="xx-paper">
    <div v-if="ruled" class="xx-paper__rules" />
    <div class="xx-paper__grain" />
    <div class="xx-paper__inner">
      <slot />
    </div>
  </div>
</template>

<style lang="scss" scoped>
.xx-paper {
  position: relative;
  background: linear-gradient(180deg, var(--xx-paper) 0%, var(--xx-paper-2) 100%);
  color: var(--xx-ink);
  border-radius: var(--xx-radius-card);
  // softer top highlight + an inset night-sky shadow so the paper edge
  // fades into the dark frame instead of cutting hard against it.
  box-shadow:
    0 1px 0 oklch(1 0 0 / 0.25) inset,
    0 0 0 1px oklch(0.55 0.06 80 / 0.35),
    0 0 24px oklch(0.16 0.07 280 / 0.45) inset,
    0 4px 12px oklch(0 0 0 / 0.3);
  overflow: hidden;

  &__rules {
    position: absolute;
    inset: 0;
    background-image: repeating-linear-gradient(
      180deg,
      transparent 0px,
      transparent 26px,
      oklch(0.62 0.04 80 / 0.32) 26px,
      oklch(0.62 0.04 80 / 0.32) 27px
    );
    pointer-events: none;
  }

  &__grain {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(ellipse at top left, oklch(1 0 0 / 0.18), transparent 60%),
      radial-gradient(ellipse at bottom right, oklch(0.45 0.06 60 / 0.22), transparent 70%);
    pointer-events: none;
  }

  &__inner {
    position: relative;
    z-index: 1;
    height: 100%;
  }
}
</style>
