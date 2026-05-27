<script setup lang="ts">
// 焚去确认 — modal overlay shown when the user clicks the trash icon
// on a note card. Calligraphic question + rose-tinted destructive
// action, matching the design.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { MoodMark, StarButton, type Mood } from '@/components/ornaments'
import { useFocusTrap } from '@/composables/useFocusTrap'

defineProps<{
  title: string
  mood: Mood
}>()

const cardRef = ref<HTMLElement | null>(null)
useFocusTrap(cardRef)

const emit = defineEmits<{
  (e: 'confirm'): void
  (e: 'cancel'): void
}>()

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    emit('cancel')
  } else if (e.key === 'Enter') {
    e.preventDefault()
    emit('confirm')
  }
}

onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <!-- Backdrop captures click-outside to cancel. -->
  <div class="burn" @click.self="emit('cancel')">
    <div ref="cardRef" class="burn__card" role="dialog" aria-modal="true">
      <div class="burn__head">
        <MoodMark :mood="mood" :size="18" />
        <div class="burn__title">{{ title }}</div>
      </div>

      <div class="burn__question">将此笺<span class="burn__verb">焚去</span>？</div>
      <div class="burn__hint">归藏文件将被移入回收</div>

      <div class="burn__actions">
        <StarButton
          variant="primary"
          accent="var(--xx-rose)"
          size="md"
          @click="emit('confirm')"
        >焚之</StarButton>
        <StarButton
          variant="ghost"
          accent="var(--xx-text-dim)"
          size="md"
          @click="emit('cancel')"
        >留之</StarButton>
      </div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.burn {
  position: absolute;
  inset: 0;
  z-index: 50;
  background: oklch(0.08 0.03 268 / 0.55);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  animation: xx-fade-in 0.15s ease-out both;

  &__card {
    width: min(420px, calc(100% - 64px));
    padding: 32px 40px 28px;
    background: linear-gradient(160deg, oklch(0.20 0.08 280) 0%, oklch(0.14 0.06 282) 100%);
    border: 1px solid oklch(0.55 0.18 18 / 0.55);
    border-radius: 14px;
    box-shadow:
      0 0 0 1px oklch(0.78 0.13 18 / 0.20),
      0 20px 50px oklch(0 0 0 / 0.55),
      0 0 50px oklch(0.5 0.18 20 / 0.3);
    text-align: center;
  }

  &__head {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    margin-bottom: 24px;
  }

  &__title {
    font-family: var(--xx-title);
    font-size: 18px;
    letter-spacing: 0.1em;
    color: var(--xx-text);
  }

  &__question {
    font-family: var(--xx-title);
    font-size: 26px;
    letter-spacing: 0.18em;
    color: var(--xx-text);
    margin-bottom: 8px;
  }

  &__verb {
    color: var(--xx-rose);
    margin: 0 4px;
    text-shadow: 0 0 14px oklch(0.78 0.13 18 / 0.5);
  }

  &__hint {
    font-family: var(--xx-hand);
    font-size: 13px;
    color: var(--xx-text-faint);
    letter-spacing: 0.1em;
    margin-bottom: 28px;
  }

  &__actions {
    display: flex;
    justify-content: center;
    gap: 14px;
  }
}
</style>
