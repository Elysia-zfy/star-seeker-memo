<script setup lang="ts">
// Transient bottom-right toast with an action button. Auto-dismisses
// after `durationMs` (the undo grace window). Used by Dashboard for
// burn-undo.
import { onBeforeUnmount, onMounted, ref } from 'vue'

const props = withDefaults(
  defineProps<{
    title: string
    body?: string
    actionLabel?: string
    durationMs?: number
  }>(),
  { actionLabel: '撤销', durationMs: 5000 }
)

const emit = defineEmits<{
  (e: 'action'): void
  (e: 'expire'): void
}>()

const progress = ref(1)
let raf = 0
const start = performance.now()

function tick() {
  const elapsed = performance.now() - start
  progress.value = Math.max(0, 1 - elapsed / props.durationMs)
  if (progress.value > 0) raf = requestAnimationFrame(tick)
  else emit('expire')
}

onMounted(() => { raf = requestAnimationFrame(tick) })
onBeforeUnmount(() => cancelAnimationFrame(raf))

function onAction() { emit('action') }
</script>

<template>
  <div class="undo-toast" role="status">
    <div class="undo-toast__inner">
      <div class="undo-toast__text">
        <div class="undo-toast__title">{{ title }}</div>
        <div v-if="body" class="undo-toast__body">{{ body }}</div>
      </div>
      <button class="undo-toast__action" @click="onAction">{{ actionLabel }}</button>
    </div>
    <div class="undo-toast__bar">
      <div class="undo-toast__bar-fill" :style="{ transform: `scaleX(${progress})` }" />
    </div>
  </div>
</template>

<style lang="scss" scoped>
.undo-toast {
  position: absolute;
  right: 20px;
  bottom: 20px;
  width: 280px;
  background: oklch(0.18 0.07 280 / 0.96);
  border: 1px solid oklch(0.55 0.13 290 / 0.55);
  border-radius: 8px;
  box-shadow:
    0 0 0 1px oklch(0.75 0.12 80 / 0.18),
    0 8px 28px oklch(0 0 0 / 0.6);
  overflow: hidden;
  z-index: 60;
  animation: xx-fade-in 0.18s ease-out both;

  &__inner {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 12px 14px;
  }

  &__text { flex: 1; min-width: 0; }
  &__title {
    font-family: var(--xx-title);
    font-size: 12.5px;
    letter-spacing: 0.08em;
    color: var(--xx-text);
  }
  &__body {
    font-family: var(--xx-hand);
    font-size: 11px;
    color: var(--xx-text-dim);
    margin-top: 2px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__action {
    background: transparent;
    border: 1px solid oklch(0.55 0.13 78 / 0.45);
    color: var(--xx-amber);
    font-family: var(--xx-body);
    font-size: 10.5px;
    letter-spacing: 0.12em;
    padding: 4px 10px;
    border-radius: 4px;
    cursor: pointer;
    transition: background 0.12s, color 0.12s;
    flex-shrink: 0;

    &:hover { background: oklch(0.85 0.14 78 / 0.15); color: oklch(0.92 0.13 78); }
  }

  &__bar {
    height: 2px;
    background: oklch(0.35 0.07 280 / 0.5);
    overflow: hidden;
  }
  &__bar-fill {
    height: 100%;
    background: linear-gradient(90deg, oklch(0.85 0.14 78), oklch(0.78 0.13 78));
    transform-origin: left;
    box-shadow: 0 0 6px oklch(0.85 0.14 78 / 0.6);
  }
}
</style>
