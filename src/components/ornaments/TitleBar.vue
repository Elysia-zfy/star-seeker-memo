<script setup lang="ts">
import { ref } from 'vue'
import Sigil from './Sigil.vue'
import PinIcon from './PinIcon.vue'
import MoodMark, { type Mood } from './MoodMark.vue'

withDefaults(
  defineProps<{
    title?: string
    pinned?: boolean
    accent?: string
    mood?: Mood
    /** Show the 置顶 button. Off for window-level views that aren't a single note (dashboard / settings). */
    showPin?: boolean
    /** Show the mood marker next to the buttons. Off for index-style windows where "mood" doesn't apply. */
    showMood?: boolean
    /** When set, render "← <label>" in the top-left as a back affordance. Emits `back` on click. */
    backLabel?: string
  }>(),
  {
    title: '寻星笺',
    pinned: true,
    accent: 'var(--xx-amber)',
    mood: 'star',
    showPin: true,
    showMood: true,
    backLabel: '',
  }
)

const emit = defineEmits<{
  (e: 'pin'): void
  (e: 'minimize'): void
  (e: 'close'): void
  (e: 'back'): void
  /** rect = the mood button's bounding rect, so callers can anchor a
   *  popover under it regardless of other titlebar buttons changing. */
  (e: 'mood', rect: DOMRect): void
}>()

const moodBtnRef = ref<HTMLButtonElement | null>(null)
function onMoodClick() {
  const r = moodBtnRef.value?.getBoundingClientRect() ?? new DOMRect()
  emit('mood', r)
}
</script>

<template>
  <!-- data-tauri-drag-region: makes this strip the OS-level drag handle
       for the (decorationless) Tauri window. Interactive children below
       set data-tauri-drag-region="false" so clicks still work. -->
  <div class="xx-titlebar" data-tauri-drag-region>
    <Sigil :size="16" :color="accent" />
    <button
      v-if="backLabel"
      class="xx-titlebar__back"
      :title="`返回 ${backLabel}`"
      @click="emit('back')"
    >
      <svg width="11" height="11" viewBox="0 0 14 14">
        <path d="M9 2 L4 7 L9 12" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <span>{{ backLabel }}</span>
    </button>
    <div class="xx-titlebar__title" data-tauri-drag-region>{{ title }}</div>
    <div class="xx-titlebar__spacer" data-tauri-drag-region />
    <button
      v-if="showMood"
      ref="moodBtnRef"
      class="xx-titlebar__mood"
      title="心境"
      @click="onMoodClick"
    >
      <MoodMark :mood="mood" :size="14" />
    </button>
    <button
      v-if="showPin"
      class="xx-titlebar__btn"
      :class="{ 'xx-titlebar__btn--pinned': pinned }"
      :style="{ color: pinned ? accent : 'var(--xx-text-faint)' }"
      title="置顶"
      @click="emit('pin')"
    >
      <PinIcon :size="12" :filled="pinned" color="currentColor" />
    </button>
    <button class="xx-titlebar__btn" title="最小化" @click="emit('minimize')">
      <svg width="11" height="11" viewBox="0 0 14 14">
        <path d="M3 7 L11 7" stroke="currentColor" stroke-width="1.2" />
      </svg>
    </button>
    <button class="xx-titlebar__btn" title="关闭" @click="emit('close')">
      <svg width="11" height="11" viewBox="0 0 14 14">
        <path d="M3 3 L11 11 M11 3 L3 11" stroke="currentColor" stroke-width="1.2" />
      </svg>
    </button>
  </div>
</template>

<style lang="scss" scoped>
.xx-titlebar {
  height: 36px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 12px;
  background: linear-gradient(
    180deg,
    oklch(0.20 0.08 280 / 0.95),
    oklch(0.16 0.07 282 / 0.9)
  );
  border-bottom: 1px solid oklch(0.4 0.1 285 / 0.4);
  position: relative;
  z-index: 2;
  -webkit-app-region: drag; // Tauri drag region hint

  &__mood {
    width: 24px;
    height: 24px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    border: 1px solid transparent;
    border-radius: 4px;
    cursor: pointer;
    -webkit-app-region: no-drag;
    transition: background 0.12s, border-color 0.12s;

    &:hover {
      background: oklch(0.3 0.08 280 / 0.5);
      border-color: oklch(0.55 0.13 290 / 0.5);
    }
  }

  &__back {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 8px;
    margin-left: -2px;
    background: oklch(0.16 0.06 280 / 0.5);
    border: 1px solid oklch(0.4 0.08 280 / 0.5);
    border-radius: 5px;
    color: var(--xx-text-dim);
    font-family: var(--xx-hand);
    font-size: 12px;
    letter-spacing: 0.08em;
    cursor: pointer;
    -webkit-app-region: no-drag;
    transition: color 0.12s, background 0.12s, border-color 0.12s;

    &:hover {
      color: var(--xx-amber);
      background: oklch(0.85 0.14 78 / 0.12);
      border-color: oklch(0.7 0.12 78 / 0.5);
    }
  }

  &__title {
    font-family: var(--xx-title);
    font-size: 14px;
    color: var(--xx-text);
    letter-spacing: 0.1em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  &__spacer { flex: 1; }

  &__btn {
    width: 22px;
    height: 22px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: none;
    background: transparent;
    color: var(--xx-text-faint);
    border-radius: 4px;
    transition: background 0.15s;
    -webkit-app-region: no-drag;

    &:hover { background: oklch(0.3 0.08 280 / 0.5); }
  }
}
</style>
