<script setup lang="ts">
// 印记 picker — checkbox popover for toggling tags on the active note,
// plus an inline input to "刻" a new tag.
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useNotesStore } from '@/stores/notes'

const props = defineProps<{
  noteId: string
}>()

const emit = defineEmits<{ (e: 'close'): void }>()

const notesStore = useNotesStore()

const noteTags = computed(() => {
  const n = notesStore.notes.find((x) => x.id === props.noteId)
  return new Set(n?.tags ?? [])
})

const tags = computed(() => notesStore.allTags)

const draft = ref('')
const inputRef = ref<HTMLInputElement | null>(null)

function isChecked(name: string) { return noteTags.value.has(name) }
function toggle(name: string) {
  if (confirmingTag.value) return // ignore row clicks during confirm
  if (colorPickFor.value) return  // ignore during color pick
  notesStore.toggleTag(props.noteId, name)
}

// Color picker: clicking the dot opens an inline 4-color swatch row.
const colorPickFor = ref<string | null>(null)
const PALETTE = [
  'var(--xx-mauve)',
  'var(--xx-star)',
  'var(--xx-amber)',
  'var(--xx-rose)',
]
function openColorPick(name: string, ev: Event) {
  ev.stopPropagation()
  colorPickFor.value = colorPickFor.value === name ? null : name
}
function pickColor(name: string, color: string, ev: Event) {
  ev.stopPropagation()
  notesStore.setTagColor(name, color)
  colorPickFor.value = null
}

// Inline confirm state — the row that's being asked-about transforms
// into a rose-tinted panel with 焚之/留之 buttons. Matches the design.
const confirmingTag = ref<string | null>(null)

function askDelete(name: string, ev: Event) {
  ev.stopPropagation()
  confirmingTag.value = name
}
function commitDelete(name: string, ev: Event) {
  ev.stopPropagation()
  notesStore.deleteTagGlobally(name)
  confirmingTag.value = null
}
function cancelDelete(ev: Event) {
  ev.stopPropagation()
  confirmingTag.value = null
}

function commitNew() {
  const t = draft.value.trim()
  if (!t) return
  notesStore.addTag(props.noteId, t)
  draft.value = ''
  nextTick(() => inputRef.value?.focus())
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    emit('close')
  }
}

// Click-outside dismiss — listen on document, ignore clicks inside us.
const rootRef = ref<HTMLElement | null>(null)
function onDocClick(e: MouseEvent) {
  if (!rootRef.value) return
  if (rootRef.value.contains(e.target as Node)) return
  emit('close')
}

onMounted(() => {
  window.addEventListener('keydown', onKey)
  // delay so the click that opened the popover doesn't immediately close it
  setTimeout(() => document.addEventListener('mousedown', onDocClick), 0)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  document.removeEventListener('mousedown', onDocClick)
})
</script>

<template>
  <div ref="rootRef" class="tagpop" role="dialog" aria-label="印记编辑">
    <div class="tagpop__head">
      <span class="tagpop__title">印记</span>
      <span class="tagpop__count">已选 {{ noteTags.size }} / 共 {{ tags.length }}</span>
    </div>

    <div class="tagpop__list">
      <template v-for="t in tags" :key="t.name">
        <!-- Inline confirm panel — replaces the row while pending. -->
        <div v-if="confirmingTag === t.name" class="tagpop__confirm">
          <div class="tagpop__confirm-text">
            焚去印记「<span class="tagpop__confirm-name">{{ t.name }}</span>」？<br />
            <span class="tagpop__confirm-sub">
              <template v-if="t.count > 0">{{ t.count }} 张笺将失去此印</template>
              <template v-else>此印尚未印于任何笺</template>
            </span>
          </div>
          <div class="tagpop__confirm-actions">
            <button class="tagpop__confirm-yes" @click="commitDelete(t.name, $event)">焚之</button>
            <button class="tagpop__confirm-no" @click="cancelDelete($event)">留之</button>
          </div>
        </div>

        <div
          v-else
          class="tagpop__row"
          :class="{ 'is-checked': isChecked(t.name) }"
          @click="toggle(t.name)"
        >
          <span
            class="tagpop__check"
            :style="{
              background: isChecked(t.name) ? t.color : 'transparent',
              borderColor: t.color,
            }"
          >
            <svg v-if="isChecked(t.name)" width="9" height="9" viewBox="0 0 14 14">
              <path d="M2 7.5 L6 11 L12 4" fill="none" stroke="var(--xx-void)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </span>
          <button
            class="tagpop__dot-btn"
            title="改色"
            @click="openColorPick(t.name, $event)"
          >
            <span
              class="tagpop__dot"
              :style="{ background: t.color, boxShadow: `0 0 6px ${t.color}` }"
            />
          </button>
          <div v-if="colorPickFor === t.name" class="tagpop__palette" @click.stop>
            <button
              v-for="c in PALETTE"
              :key="c"
              class="tagpop__swatch"
              :class="{ 'is-active': c === t.color }"
              :style="{ background: c, boxShadow: `0 0 6px ${c}` }"
              @click="pickColor(t.name, c, $event)"
            />
          </div>
          <span class="tagpop__name">{{ t.name }}</span>
          <span class="tagpop__rowcount">{{ t.count }}</span>
          <button
            class="tagpop__del"
            title="焚此印"
            @click="askDelete(t.name, $event)"
          >
            <svg width="9" height="9" viewBox="0 0 14 14">
              <path d="M3 4 L11 4 M5 2 L9 2 L9 4 M4 4 L5 12 L9 12 L10 4"
                    stroke="currentColor" stroke-width="1.1" fill="none"
                    stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
        </div>
      </template>
    </div>

    <div class="tagpop__new">
      <span class="tagpop__new-plus">+</span>
      <input
        ref="inputRef"
        v-model="draft"
        class="tagpop__input"
        type="text"
        placeholder="新刻一印…"
        spellcheck="false"
        @keydown.enter.prevent="commitNew"
      />
      <button
        class="tagpop__commit"
        :disabled="!draft.trim()"
        @click="commitNew"
      >↵ 落印</button>
    </div>

    <div class="tagpop__foot">于枢机阁可整理印记</div>
  </div>
</template>

<style lang="scss" scoped>
.tagpop {
  position: absolute;
  z-index: 30;
  width: 260px;
  padding: 14px 14px 10px;
  background: linear-gradient(160deg, oklch(0.20 0.08 280) 0%, oklch(0.14 0.06 282) 100%);
  border: 1px solid oklch(0.55 0.13 290 / 0.55);
  border-radius: 10px;
  box-shadow:
    0 0 0 1px oklch(0.85 0.14 78 / 0.18),
    0 16px 40px oklch(0 0 0 / 0.55),
    0 0 30px oklch(0.5 0.18 285 / 0.3);
  font-family: var(--xx-body);
  animation: xx-fade-in 0.14s ease-out both;

  &__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    padding-bottom: 8px;
    border-bottom: 1px solid oklch(0.4 0.08 280 / 0.4);
    margin-bottom: 6px;
  }
  &__title {
    font-family: var(--xx-title);
    font-size: 12px;
    letter-spacing: 0.2em;
    color: var(--xx-text);
  }
  &__count {
    font-family: var(--xx-mono);
    font-size: 10px;
    color: var(--xx-text-faint);
  }

  &__list {
    max-height: 240px;
    overflow-y: auto;
    margin: 0 -4px;
    padding: 0 4px;

    scrollbar-width: thin;
    scrollbar-color: oklch(0.4 0.08 280 / 0.6) transparent;
    &::-webkit-scrollbar { width: 6px; }
    &::-webkit-scrollbar-thumb { background: oklch(0.4 0.08 280 / 0.6); border-radius: 3px; }
  }

  &__row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 6px;
    border-radius: 5px;
    cursor: pointer;
    transition: background 0.12s;

    &:hover { background: oklch(0.3 0.08 280 / 0.4); }
    &:hover .tagpop__del { opacity: 1; }
    &.is-checked { color: var(--xx-text); }
  }

  &__del {
    width: 16px;
    height: 16px;
    padding: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    border: none;
    color: oklch(0.65 0.14 18);
    cursor: pointer;
    border-radius: 3px;
    opacity: 0; // shown on row-hover via .tagpop__row:hover above
    transition: opacity 0.15s, color 0.12s, background 0.12s;
    flex-shrink: 0;

    &:hover {
      color: var(--xx-rose);
      background: oklch(0.55 0.18 18 / 0.2);
    }
  }

  // ── inline confirm state — replaces the row while pending ──
  &__confirm {
    padding: 8px 10px;
    border-radius: 5px;
    background: oklch(0.32 0.13 18 / 0.35);
    border: 1px solid oklch(0.7 0.16 18 / 0.5);
    animation: xx-fade-in 0.12s ease-out both;
  }

  &__confirm-text {
    font-family: var(--xx-hand);
    font-size: 11.5px;
    color: oklch(0.92 0.08 18);
    line-height: 1.4;
    text-align: center;
    margin-bottom: 6px;
  }
  &__confirm-name { color: oklch(0.85 0.14 18); }
  &__confirm-sub  { color: var(--xx-text-faint); font-size: 10px; }

  &__confirm-actions {
    display: flex;
    gap: 4px;
    justify-content: center;
  }
  &__confirm-yes,
  &__confirm-no {
    padding: 2px 12px;
    border-radius: 3px;
    font-family: var(--xx-title);
    font-size: 10.5px;
    letter-spacing: 0.15em;
    cursor: pointer;
    transition: filter 0.12s, background 0.12s;
  }
  &__confirm-yes {
    background: linear-gradient(180deg, oklch(0.75 0.18 18), oklch(0.65 0.18 18));
    color: oklch(0.98 0.02 80);
    border: none;
    &:hover { filter: brightness(1.08); }
  }
  &__confirm-no {
    background: transparent;
    color: var(--xx-text-dim);
    border: 1px solid oklch(0.45 0.06 280 / 0.5);
    &:hover { background: oklch(0.3 0.08 280 / 0.4); }
  }

  &__check {
    width: 16px;
    height: 16px;
    border: 1.4px solid currentColor;
    border-radius: 4px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  &__dot {
    width: 6px;
    height: 6px;
    border-radius: 999px;
    flex-shrink: 0;
    pointer-events: none;
  }

  &__dot-btn {
    width: 14px;
    height: 14px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    border: none;
    border-radius: 3px;
    cursor: pointer;
    flex-shrink: 0;
    transition: background 0.12s;

    &:hover { background: oklch(0.4 0.08 280 / 0.5); }
  }

  &__palette {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    margin-left: 4px;
    padding: 3px 5px;
    background: oklch(0.14 0.06 280 / 0.85);
    border: 1px solid oklch(0.45 0.08 280 / 0.5);
    border-radius: 4px;
    animation: xx-fade-in 0.1s ease-out both;
  }

  &__swatch {
    width: 12px;
    height: 12px;
    border-radius: 999px;
    border: 1.5px solid transparent;
    background: transparent;
    cursor: pointer;
    padding: 0;
    transition: transform 0.12s, border-color 0.12s;

    &:hover { transform: scale(1.15); }
    &.is-active { border-color: var(--xx-text); }
  }
  &__name {
    flex: 1;
    font-size: 12.5px;
    color: var(--xx-text);
    letter-spacing: 0.05em;
  }
  &__rowcount {
    font-family: var(--xx-mono);
    font-size: 10px;
    color: var(--xx-text-faint);
  }

  &__new {
    margin-top: 8px;
    padding: 7px 6px 6px;
    border-top: 1px dashed oklch(0.4 0.08 280 / 0.4);
    display: flex;
    align-items: center;
    gap: 8px;
  }
  &__new-plus {
    color: var(--xx-amber);
    font-family: var(--xx-mono);
  }
  &__input {
    flex: 1;
    min-width: 0;
    background: transparent;
    border: none;
    outline: none;
    color: var(--xx-text);
    font-family: var(--xx-hand);
    font-size: 12.5px;
    letter-spacing: 0.04em;
    caret-color: var(--xx-amber);

    &::placeholder { color: var(--xx-text-faint); }
  }
  &__commit {
    background: transparent;
    border: 1px solid oklch(0.55 0.13 78 / 0.45);
    color: var(--xx-amber);
    font-family: var(--xx-body);
    font-size: 10.5px;
    letter-spacing: 0.1em;
    padding: 3px 9px;
    border-radius: 4px;
    cursor: pointer;
    transition: background 0.12s, opacity 0.12s;

    &:hover:not(:disabled) { background: oklch(0.85 0.14 78 / 0.15); }
    &:disabled { opacity: 0.35; cursor: default; }
  }

  &__foot {
    text-align: center;
    margin-top: 6px;
    padding-top: 6px;
    font-family: var(--xx-hand);
    font-size: 10.5px;
    color: var(--xx-text-faint);
    letter-spacing: 0.12em;
  }
}
</style>
