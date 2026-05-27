<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import {
  SkyShell,
  ParticleField,
  FourCorners,
  Sigil,
  StarTitle,
  StarButton,
  Kbd,
} from '@/components/ornaments'
import { useThemeStore } from '@/stores/theme'
import { displaySegments } from '@/lib/accel'

const router = useRouter()
const settings = useThemeStore()

// 召唤诀 chip — reflects the user's current summon binding (replayed
// onboarding from 枢机阁 would otherwise still show the default).
const summonParts = computed(() => displaySegments(settings.shortcuts.summonNote))

function enter() {
  // Persist that the user crossed the threshold — router/index.ts's
  // beforeEach reads this key and short-circuits `/` to `/dashboard`
  // on subsequent launches. Settings has "重看引导" to clear it.
  try { localStorage.setItem('xx:seen-onboarding', '1') } catch {}
  router.push('/dashboard')
}
</script>

<template>
  <SkyShell>
    <ParticleField :count="28" color="var(--xx-amber)" />

    <div class="onb">
      <div class="onb__card">
        <FourCorners color="var(--xx-amber)" :size="42" />

        <div class="onb__sigil">
          <div class="onb__sigil-float">
            <Sigil :size="48" color="var(--xx-amber)" />
          </div>
          <div class="onb__sigil-orbit">
            <div class="onb__sigil-ring" />
          </div>
        </div>

        <StarTitle :size="42" sub="拾笔留星 · 落墨成笺">寻星笺</StarTitle>

        <div class="onb__quote">
          「于浩浩星河中，<br />
          为每一缕思绪寻一处归宿。」
        </div>

        <div class="onb__actions">
          <StarButton variant="primary" accent="var(--xx-amber)" size="lg" @click="enter">踏入星海</StarButton>
        </div>

        <div class="onb__hotkey">
          <span class="onb__hotkey-label">召唤诀</span>
          <template v-for="(p, i) in summonParts" :key="i">
            <Kbd>{{ p }}</Kbd><template v-if="i < summonParts.length - 1"> </template>
          </template>
        </div>
      </div>
    </div>
  </SkyShell>
</template>

<style lang="scss" scoped>
.onb {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40px;
  position: relative;

  &__card {
    width: 100%;
    max-width: 520px;
    padding: 52px 56px 44px;
    position: relative;
    background: oklch(0.18 0.08 280 / 0.55);
    border: 1px solid oklch(0.55 0.13 290 / 0.35);
    border-radius: 12px;
    backdrop-filter: blur(8px);
    box-shadow:
      0 0 60px -10px oklch(0.5 0.18 285 / 0.4),
      inset 0 0 0 1px oklch(0.7 0.1 80 / 0.08);
  }

  &__sigil {
    display: flex;
    justify-content: center;
    margin-bottom: 24px;
    position: relative;
    height: 60px;
  }

  &__sigil-float {
    position: absolute;
    animation: xx-float 4s ease-in-out infinite;
  }

  &__sigil-orbit {
    position: absolute;
    animation: xx-orbit 14s linear infinite;
  }

  &__sigil-ring {
    width: 80px;
    height: 80px;
    border-radius: 50%;
    border: 1px dashed oklch(0.7 0.12 200 / 0.4);
  }

  &__quote {
    margin-top: 28px;
    color: var(--xx-text-dim);
    font-size: 12.5px;
    line-height: 1.8;
    text-align: center;
    letter-spacing: 0.06em;
  }

  &__actions {
    margin-top: 32px;
    display: flex;
    justify-content: center;
    gap: 14px;
  }

  &__hotkey {
    margin-top: 28px;
    text-align: center;
    color: var(--xx-text-faint);
    font-size: 10.5px;
    letter-spacing: 0.18em;
  }

  &__hotkey-label {
    font-family: var(--xx-hand);
    font-size: 13px;
    margin-right: 8px;
  }
}
</style>
