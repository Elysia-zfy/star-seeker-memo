<script setup lang="ts">
// 印记 manager — list of all tags with inline rename, inline color
// picker, and inline delete-confirm. Mounted in Settings as the
// "于枢机阁可整理印记" promise the popover hints at.
import { computed, nextTick, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useNotesStore } from '@/stores/notes'

const notesStore = useNotesStore()
const { allTags } = storeToRefs(notesStore)

const PALETTE = [
  'var(--xx-mauve)',
  'var(--xx-star)',
  'var(--xx-amber)',
  'var(--xx-rose)',
]

// Which row is in edit-name / pick-color / confirm-delete state.
const editingName = ref<string | null>(null)
const colorPickFor = ref<string | null>(null)
const confirmingDelete = ref<string | null>(null)
const draftName = ref('')
const nameInputRef = ref<HTMLInputElement | null>(null)
const renameError = ref<string | null>(null)

function beginRename(name: string) {
  editingName.value = name
  draftName.value = name
  renameError.value = null
  nextTick(() => { nameInputRef.value?.focus(); nameInputRef.value?.select() })
}

function commitRename() {
  if (!editingName.value) return
  const next = draftName.value.trim()
  if (!next || next === editingName.value) {
    cancelRename()
    return
  }
  const ok = notesStore.renameTag(editingName.value, next)
  if (!ok) {
    renameError.value = '名字与已有印记冲突'
    return
  }
  editingName.value = null
  renameError.value = null
}

function cancelRename() {
  editingName.value = null
  draftName.value = ''
  renameError.value = null
}

function togglePalette(name: string) {
  colorPickFor.value = colorPickFor.value === name ? null : name
}

function pickColor(name: string, color: string) {
  notesStore.setTagColor(name, color)
  colorPickFor.value = null
}

function askDelete(name: string) {
  confirmingDelete.value = name
}

function commitDelete(name: string) {
  notesStore.deleteTagGlobally(name)
  confirmingDelete.value = null
}

function cancelDelete() {
  confirmingDelete.value = null
}

// ── new tag ──
const newName = ref('')
const newInputRef = ref<HTMLInputElement | null>(null)

const exists = computed(() => {
  const t = newName.value.trim()
  if (!t) return false
  return allTags.value.some((x) => x.name === t)
})

function commitNew() {
  const t = newName.value.trim()
  if (!t || exists.value) return
  notesStore.registerTag(t)
  newName.value = ''
  nextTick(() => newInputRef.value?.focus())
}
</script>

<template>
  <div class="tm">
    <div
      v-for="t in allTags"
      :key="t.name"
      class="tm__row"
    >
      <!-- ── confirm delete inline ── -->
      <template v-if="confirmingDelete === t.name">
        <div class="tm__confirm">
          焚去印记「<span class="tm__confirm-name">{{ t.name }}</span>」？
          <span class="tm__confirm-sub">
            <template v-if="t.count > 0">{{ t.count }} 笺将失去此印</template>
            <template v-else>此印尚未印于任何笺</template>
          </span>
        </div>
        <div class="tm__confirm-actions">
          <button class="tm__yes" @click="commitDelete(t.name)">焚之</button>
          <button class="tm__no"  @click="cancelDelete">留之</button>
        </div>
      </template>

      <!-- ── normal row ── -->
      <template v-else>
        <button
          class="tm__dot-btn"
          title="改色"
          @click="togglePalette(t.name)"
        >
          <span
            class="tm__dot"
            :style="{ background: t.color, boxShadow: `0 0 6px ${t.color}` }"
          />
        </button>

        <div v-if="colorPickFor === t.name" class="tm__palette">
          <button
            v-for="c in PALETTE"
            :key="c"
            class="tm__swatch"
            :class="{ 'is-active': c === t.color }"
            :style="{ background: c, boxShadow: `0 0 6px ${c}` }"
            @click="pickColor(t.name, c)"
          />
        </div>

        <!-- name (editable inline) -->
        <input
          v-if="editingName === t.name"
          ref="nameInputRef"
          v-model="draftName"
          class="tm__name-input"
          :class="{ 'has-error': renameError }"
          spellcheck="false"
          @keydown.enter.prevent="commitRename"
          @keydown.esc.prevent="cancelRename"
          @blur="commitRename"
        />
        <button
          v-else
          class="tm__name"
          title="点击改名"
          @click="beginRename(t.name)"
        >{{ t.name }}</button>

        <span class="tm__count">{{ t.count }}</span>

        <button
          class="tm__del"
          title="焚此印"
          @click="askDelete(t.name)"
        >
          <svg width="11" height="11" viewBox="0 0 14 14">
            <path d="M3 4 L11 4 M5 2 L9 2 L9 4 M4 4 L5 12 L9 12 L10 4"
                  stroke="currentColor" stroke-width="1.1" fill="none"
                  stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </template>
    </div>

    <div v-if="renameError" class="tm__error">{{ renameError }}</div>

    <!-- new tag input -->
    <div class="tm__new">
      <span class="tm__new-plus">＋</span>
      <input
        ref="newInputRef"
        v-model="newName"
        class="tm__new-input"
        type="text"
        placeholder="新刻一印…"
        spellcheck="false"
        @keydown.enter.prevent="commitNew"
      />
      <button
        class="tm__new-commit"
        :disabled="!newName.trim() || exists"
        :title="exists ? '此印已存在' : '落印'"
        @click="commitNew"
      >↵ 落印</button>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.tm {
  margin-top: 6px;

  &__row {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 8px;
    border-bottom: 1px solid oklch(0.3 0.06 280 / 0.25);

    &:last-of-type { border-bottom: none; }
  }

  &__dot-btn {
    width: 16px;
    height: 16px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    border: none;
    border-radius: 3px;
    cursor: pointer;
    flex-shrink: 0;
    transition: background 0.12s;
    &:hover { background: oklch(0.4 0.08 280 / 0.4); }
  }
  &__dot {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    pointer-events: none;
  }

  &__palette {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 5px;
    background: oklch(0.14 0.06 280 / 0.85);
    border: 1px solid oklch(0.45 0.08 280 / 0.5);
    border-radius: 4px;
    animation: xx-fade-in 0.1s ease-out both;
  }
  &__swatch {
    width: 14px;
    height: 14px;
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
    text-align: left;
    background: transparent;
    border: 1px solid transparent;
    color: var(--xx-text);
    font-family: var(--xx-body);
    font-size: 13px;
    letter-spacing: 0.05em;
    padding: 3px 6px;
    border-radius: 4px;
    cursor: text;
    transition: background 0.12s, border-color 0.12s;
    &:hover { background: oklch(0.3 0.08 280 / 0.35); border-color: oklch(0.4 0.08 280 / 0.4); }
  }
  &__name-input {
    flex: 1;
    background: oklch(0.14 0.06 280 / 0.7);
    border: 1px solid oklch(0.7 0.12 78 / 0.5);
    outline: none;
    color: var(--xx-text);
    font-family: var(--xx-body);
    font-size: 13px;
    letter-spacing: 0.05em;
    padding: 3px 6px;
    border-radius: 4px;
    &.has-error { border-color: oklch(0.7 0.16 18 / 0.7); }
  }

  &__count {
    font-family: var(--xx-mono);
    font-size: 10.5px;
    color: var(--xx-text-faint);
    min-width: 18px;
    text-align: right;
  }

  &__del {
    width: 22px;
    height: 22px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    border: none;
    color: oklch(0.65 0.14 18);
    cursor: pointer;
    border-radius: 4px;
    transition: color 0.12s, background 0.12s;
    &:hover { color: var(--xx-rose); background: oklch(0.55 0.18 18 / 0.18); }
  }

  &__error {
    font-family: var(--xx-hand);
    font-size: 11px;
    color: var(--xx-rose);
    padding: 4px 10px 0;
    letter-spacing: 0.05em;
  }

  // ── inline confirm-delete state ──
  &__confirm {
    flex: 1;
    font-family: var(--xx-hand);
    font-size: 12px;
    color: oklch(0.92 0.08 18);
    letter-spacing: 0.05em;
  }
  &__confirm-name { color: oklch(0.85 0.14 18); }
  &__confirm-sub {
    color: var(--xx-text-faint);
    font-size: 10.5px;
    margin-left: 6px;
  }
  &__confirm-actions {
    display: flex;
    gap: 4px;
    flex-shrink: 0;
  }
  &__yes,
  &__no {
    padding: 3px 12px;
    border-radius: 3px;
    font-family: var(--xx-title);
    font-size: 11px;
    letter-spacing: 0.15em;
    cursor: pointer;
  }
  &__yes {
    background: linear-gradient(180deg, oklch(0.75 0.18 18), oklch(0.65 0.18 18));
    color: oklch(0.98 0.02 80);
    border: none;
    &:hover { filter: brightness(1.08); }
  }
  &__no {
    background: transparent;
    color: var(--xx-text-dim);
    border: 1px solid oklch(0.45 0.06 280 / 0.5);
    &:hover { background: oklch(0.3 0.08 280 / 0.4); }
  }

  // ── new tag ──
  &__new {
    margin-top: 10px;
    padding: 7px 8px;
    border-top: 1px dashed oklch(0.4 0.08 280 / 0.4);
    display: flex;
    align-items: center;
    gap: 8px;
  }
  &__new-plus {
    color: var(--xx-amber);
    font-family: var(--xx-title);
    font-size: 15px;
    line-height: 1;
  }
  &__new-input {
    flex: 1;
    background: transparent;
    border: none;
    outline: none;
    color: var(--xx-text);
    font-family: var(--xx-hand);
    font-size: 12.5px;
    letter-spacing: 0.05em;
    &::placeholder { color: var(--xx-text-faint); }
  }
  &__new-commit {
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
}
</style>
