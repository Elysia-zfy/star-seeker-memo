<script setup lang="ts">
// Renders the current hotkey accelerator as Kbd pills + a 改 button.
// Click 改 → row enters capture mode. User presses keys; as soon as
// they hit a non-modifier key WHILE holding at least one modifier we
// commit and exit capture. Esc cancels.
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { Kbd } from '@/components/ornaments'

const props = defineProps<{
  /** Tauri accelerator string, e.g. "CommandOrControl+Alt+N" */
  accel: string
}>()

const emit = defineEmits<{
  (e: 'update', accel: string): void
}>()

const capturing = ref(false)
const draft = ref('')

// ── pretty-print accelerator → Windows-style display tokens ──
function tokensFor(accel: string): string[] {
  if (!accel) return []
  return accel.split('+').map((p) => {
    switch (p) {
      case 'CommandOrControl':
      case 'CmdOrCtrl':
      case 'Control':
      case 'Ctrl':
        return 'Ctrl'
      case 'Command':
      case 'Meta':
      case 'Super':
        return 'Win'   // displays as Win on Windows; close enough on Mac dev too
      case 'Alt':
      case 'Option':
        return 'Alt'
      case 'Shift':
        return 'Shift'
      default:
        return p
    }
  })
}

const tokens = computed(() => tokensFor(props.accel))
const draftTokens = computed(() => tokensFor(draft.value))

// ── capture: build a Tauri accelerator from a KeyboardEvent ──
function eventToAccel(e: KeyboardEvent): string | null {
  const mods: string[] = []
  // Distinguish Ctrl vs Cmd literally — using "CommandOrControl" would
  // resolve to Cmd on macOS, mismatching what the user actually pressed
  // and what the UI displays as "Ctrl".
  if (e.ctrlKey) mods.push('Control')
  if (e.metaKey) mods.push('Super')      // ⌘ on Mac, Win key on Windows
  if (e.altKey) mods.push('Alt')
  if (e.shiftKey) mods.push('Shift')

  const k = e.key
  if (mods.length === 0) return null
  if (['Control', 'Meta', 'Alt', 'Shift', 'Command', 'Super', 'OS'].includes(k)) return null

  // Tauri accelerator strings use short names (e.g. "N", "F1", "Space").
  let key: string
  if (/^[a-zA-Z]$/.test(k)) key = k.toUpperCase()
  else if (/^[0-9]$/.test(k)) key = k
  else if (k.startsWith('F') && /^F[1-9][0-9]?$/.test(k)) key = k
  else if (k === ' ') key = 'Space'
  else if (k === 'Enter') key = 'Enter'
  else if (k === 'Tab') key = 'Tab'
  else if (k === 'ArrowUp') key = 'Up'
  else if (k === 'ArrowDown') key = 'Down'
  else if (k === 'ArrowLeft') key = 'Left'
  else if (k === 'ArrowRight') key = 'Right'
  else if (k === '.') key = '.'
  else if (k === ',') key = ','
  else if (k === ';') key = ';'
  else if (k === '/') key = '/'
  else if (k === '\\') key = '\\'
  else if (k === '[') key = '['
  else if (k === ']') key = ']'
  else if (k === '-') key = '-'
  else if (k === '=') key = '='
  else return null

  return [...mods, key].join('+')
}

function onCaptureKey(e: KeyboardEvent) {
  if (!capturing.value) return
  e.preventDefault()
  e.stopPropagation()
  if (e.key === 'Escape') {
    cancelCapture()
    return
  }
  const accel = eventToAccel(e)
  if (!accel) {
    // Show modifiers-only as a live hint while user is mid-press.
    const partial: string[] = []
    if (e.ctrlKey || e.metaKey) partial.push('CommandOrControl')
    if (e.altKey) partial.push('Alt')
    if (e.shiftKey) partial.push('Shift')
    draft.value = partial.join('+')
    return
  }
  // Commit: emit + exit capture.
  emit('update', accel)
  capturing.value = false
  draft.value = ''
}

function beginCapture() {
  draft.value = ''
  capturing.value = true
}

function cancelCapture() {
  capturing.value = false
  draft.value = ''
}

// Attach the keydown only while capturing — capture: true so we beat
// any in-page handlers (e.g. router's `/` shortcut).
watch(capturing, (on) => {
  if (on) window.addEventListener('keydown', onCaptureKey, true)
  else window.removeEventListener('keydown', onCaptureKey, true)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onCaptureKey, true)
})
</script>

<template>
  <div class="kcap" :class="{ 'kcap--capturing': capturing }">
    <template v-if="capturing">
      <span v-if="draftTokens.length === 0" class="kcap__hint">按下新组合…</span>
      <template v-for="(t, i) in draftTokens" :key="i">
        <span v-if="i > 0" class="kcap__plus">+</span>
        <Kbd>{{ t }}</Kbd>
      </template>
      <button class="kcap__cancel" @click="cancelCapture">取消</button>
    </template>
    <template v-else>
      <template v-for="(t, i) in tokens" :key="i">
        <span v-if="i > 0" class="kcap__plus">+</span>
        <Kbd>{{ t }}</Kbd>
      </template>
      <button class="kcap__edit" @click="beginCapture">改</button>
    </template>
  </div>
</template>

<style lang="scss" scoped>
.kcap {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 6px;
  border-radius: 5px;
  transition: background 0.15s, box-shadow 0.15s;

  &--capturing {
    background: oklch(0.85 0.14 78 / 0.10);
    box-shadow: 0 0 0 1px oklch(0.85 0.14 78 / 0.4);
  }

  &__plus {
    color: var(--xx-text-faint);
    font-family: var(--xx-mono);
    font-size: 11px;
  }

  &__hint {
    font-family: var(--xx-hand);
    font-size: 11.5px;
    color: var(--xx-amber);
    letter-spacing: 0.1em;
    padding: 0 4px;
  }

  &__edit,
  &__cancel {
    margin-left: 6px;
    padding: 2px 8px;
    background: transparent;
    border: 1px solid oklch(0.4 0.08 280 / 0.5);
    color: var(--xx-text-faint);
    border-radius: 4px;
    cursor: pointer;
    font-family: var(--xx-hand);
    font-size: 11px;
    transition: color 0.12s, border-color 0.12s, background 0.12s;
  }
  &__edit:hover {
    color: var(--xx-amber);
    border-color: oklch(0.7 0.12 78 / 0.5);
    background: oklch(0.85 0.14 78 / 0.08);
  }
  &__cancel {
    color: var(--xx-rose);
    border-color: oklch(0.7 0.13 18 / 0.5);
    &:hover { background: oklch(0.55 0.18 18 / 0.15); }
  }
}
</style>
