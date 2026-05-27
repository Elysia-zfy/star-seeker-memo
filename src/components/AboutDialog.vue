<script setup lang="ts">
// "关于寻星笺" — replaces the native macOS dialog that the tray menu's
// 关于 item used to spawn. Matches the BurnDialog look so the whole
// app's modal language stays consistent.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { Sigil, StarTitle, StarButton, DiamondDivider } from '@/components/ornaments'
import { useFocusTrap } from '@/composables/useFocusTrap'

const emit = defineEmits<{ (e: 'close'): void }>()

// Build-time inject from package.json — see vite.config.ts.
const version = __APP_VERSION__

const cardRef = ref<HTMLElement | null>(null)
useFocusTrap(cardRef)

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' || e.key === 'Enter') {
    e.preventDefault()
    emit('close')
  }
}
onMounted(() => window.addEventListener('keydown', onKey, true))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true))
</script>

<template>
  <div class="about" @click.self="emit('close')">
    <div ref="cardRef" class="about__card" role="dialog" aria-modal="true" aria-label="关于寻星笺">
      <div class="about__sigil">
        <Sigil :size="44" color="var(--xx-amber)" />
      </div>

      <StarTitle :size="32" sub="拾笔留星 · 落墨成笺">寻星笺</StarTitle>

      <div class="about__version">v{{ version }}</div>

      <DiamondDivider width="60%" color="var(--xx-amber)" />

      <div class="about__credit">
        于浩浩星河中，<br />
        为每一缕思绪寻一处归宿。
      </div>

      <div class="about__author">Elysia-zfy · 2026</div>

      <div class="about__actions">
        <StarButton variant="ghost" accent="var(--xx-amber)" size="md" @click="emit('close')">
          退
        </StarButton>
      </div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.about {
  position: fixed;
  inset: 0;
  z-index: 100;
  background: oklch(0.08 0.03 268 / 0.6);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  animation: xx-fade-in 0.16s ease-out both;

  &__card {
    width: min(380px, calc(100% - 64px));
    padding: 36px 44px 28px;
    background: linear-gradient(160deg, oklch(0.20 0.08 280) 0%, oklch(0.14 0.06 282) 100%);
    border: 1px solid oklch(0.55 0.13 290 / 0.55);
    border-radius: 14px;
    box-shadow:
      0 0 0 1px oklch(0.85 0.14 78 / 0.2),
      0 24px 60px oklch(0 0 0 / 0.55),
      0 0 60px oklch(0.55 0.18 285 / 0.3);
    text-align: center;
  }

  &__sigil {
    display: flex;
    justify-content: center;
    margin-bottom: 18px;
    animation: xx-float 4s ease-in-out infinite;
  }

  &__version {
    font-family: var(--xx-mono);
    font-size: 11px;
    color: var(--xx-text-faint);
    letter-spacing: 0.15em;
    margin: 14px 0 18px;
  }

  &__credit {
    font-family: var(--xx-hand);
    font-size: 13px;
    color: var(--xx-text-dim);
    letter-spacing: 0.1em;
    line-height: 1.85;
    margin: 18px 0 14px;
  }

  &__author {
    font-family: var(--xx-hand);
    font-size: 11.5px;
    color: var(--xx-amber);
    letter-spacing: 0.25em;
    margin-bottom: 22px;
  }

  &__actions {
    display: flex;
    justify-content: center;
  }
}
</style>
