<script setup lang="ts">
// Inline keyboard hint chip — used in Onboarding/Settings/Tray.
</script>

<template>
  <span class="xx-kbd"><slot /></span>
</template>

<style lang="scss" scoped>
.xx-kbd {
  display: inline-block;
  padding: 2px 7px;
  margin: 0 1px;
  font-family: var(--xx-mono);
  font-size: 10.5px;
  color: var(--xx-amber);
  background: oklch(0.2 0.07 280 / 0.6);
  border: 1px solid oklch(0.6 0.1 80 / 0.35);
  border-radius: 4px;
  letter-spacing: 0;
  vertical-align: baseline;
}
</style>
