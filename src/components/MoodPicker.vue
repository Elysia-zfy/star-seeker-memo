<script setup lang="ts">
// Small popover with the 5 moods. Anchor to the mood icon in the
// editor's TitleBar; click a mood to set it on the active note.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { MoodMark, type Mood } from '@/components/ornaments'

const props = defineProps<{
  current: Mood
}>()

const emit = defineEmits<{
  (e: 'pick', mood: Mood): void
  (e: 'close'): void
}>()

const MOODS: { key: Mood; label: string }[] = [
  { key: 'star',  label: '星' },
  { key: 'sun',   label: '阳' },
  { key: 'rain',  label: '雨' },
  { key: 'moon',  label: '月' },
  { key: 'storm', label: '风' },
]

const rootRef = ref<HTMLElement | null>(null)
function onDocClick(e: MouseEvent) {
  if (!rootRef.value) return
  if (rootRef.value.contains(e.target as Node)) return
  emit('close')
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') { e.preventDefault(); emit('close') }
}
onMounted(() => {
  setTimeout(() => document.addEventListener('mousedown', onDocClick), 0)
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocClick)
  window.removeEventListener('keydown', onKey)
})

function pick(m: Mood) {
  emit('pick', m)
  emit('close')
}
</script>

<template>
  <div ref="rootRef" class="moodpop" role="dialog" aria-label="心境">
    <button
      v-for="m in MOODS"
      :key="m.key"
      class="moodpop__btn"
      :class="{ 'is-active': props.current === m.key }"
      :title="m.label"
      @click="pick(m.key)"
    >
      <MoodMark :mood="m.key" :size="16" />
    </button>
  </div>
</template>

<style lang="scss" scoped>
.moodpop {
  position: absolute;
  z-index: 30;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px;
  background: oklch(0.18 0.07 280 / 0.96);
  border: 1px solid oklch(0.55 0.13 290 / 0.5);
  border-radius: 8px;
  backdrop-filter: blur(14px);
  box-shadow:
    0 0 0 1px oklch(0.75 0.12 80 / 0.18),
    0 8px 24px oklch(0 0 0 / 0.5);
  animation: xx-fade-in 0.12s ease-out both;

  &__btn {
    width: 28px;
    height: 28px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    border: 1px solid transparent;
    border-radius: 5px;
    cursor: pointer;
    transition: background 0.12s, border-color 0.12s;

    &:hover { background: oklch(0.3 0.08 280 / 0.5); }
    &.is-active {
      background: oklch(0.85 0.14 78 / 0.15);
      border-color: oklch(0.7 0.12 78 / 0.5);
    }
  }
}
</style>
