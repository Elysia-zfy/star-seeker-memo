<script setup lang="ts">
// SummonOverlay — the popup itself is the entire 召唤态.
//
// When the user presses 召唤诀 (Ctrl+Alt+N), this card appears in a
// small always-on-top window at screen center. Earlier iterations
// wrapped it in a fullscreen darken + halo + toast — those were
// design preview decoration, not the production overlay. The card
// alone IS the summon state.
//
// Behavior:
//   - Bound to the active note (created by the trigger handler just
//     before this mounts), so the user types straight into it.
//   - Esc → closes the Tauri window. The note is already auto-saved
//     via the notes store watcher.
//   - In browser preview / inside the design canvas, key handlers
//     no-op safely and the textarea just edits in place.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { Sigil, Kbd } from '@/components/ornaments'
import { useNotesStore } from '@/stores/notes'
import { useThemeStore } from '@/stores/theme'
import { useMarkdown } from '@/composables/useMarkdown'
import { useImagePaste } from '@/composables/useImagePaste'
import { isTauri } from '@/composables/useIsTauri'
import { displayAccel, displaySegments, matchesAccel, parseAccel } from '@/lib/accel'

const props = withDefaults(
  defineProps<{
    // Preview mode shows the design's example content instead of binding
    // to a real note — used by views/Summon.vue when no note exists yet.
    preview?: boolean
  }>(),
  { preview: false }
)

// Guard so HMR remounts in dev don't keep spawning empty notes.
// sessionStorage is per-webview in Tauri, so each fresh popup window
// starts with this unset (and creates exactly one note).
const SESSION_FLAG = 'xx:summon-popup-created'

const notesStore = useNotesStore()
const settings = useThemeStore()
const { active } = storeToRefs(notesStore)

const body = computed({
  get: () => active.value?.body ?? '',
  set: (next: string) => {
    if (active.value) notesStore.updateBody(active.value.id, next)
  },
})

const title = computed(() => active.value?.title ?? '未命名 · 新笺')
const clock = ref('00:00')

// edit ↔ read mode (Ctrl+E toggles; handler also accepts Cmd for Mac dev)
type Mode = 'edit' | 'read'
const mode = ref<Mode>('edit')
const { html: renderedBody } = useMarkdown(body)

// Ctrl+S transient "saved" indicator — surfaced in the status line
const justSaved = ref(false)
let savedTimer: number | null = null
const statusText = computed(() => {
  if (saveError.value) return '⚠ 归藏受阻 · 请按 Ctrl+S 重试'
  if (justSaved.value) return '✦ 已归藏 · 此刻'
  if (mode.value === 'read') {
    // Use the user's configured toggle shortcut, not a hardcoded "Ctrl+E".
    return `· 阅读模式 · ${displayAccel(settings.shortcuts.toggleMode)} 返编辑`
  }
  // Show actual save state instead of an evergreen "归藏中" claim.
  const id = notesStore.active?.id
  if (id && notesStore.hasUnsaved(id)) return '● 未归藏 · Ctrl+S 落于归藏之处'
  return '✓ 已归藏 · 落于归藏之处'
})

function refreshClock() {
  const d = new Date()
  clock.value = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
refreshClock()
let clockTimer: number | null = null

// Transient "save failed" indicator surfaced in the status line. Set
// when flushNow throws; cleared after the same duration as justSaved.
const saveError = ref(false)
let errorTimer: number | null = null
function flashError() {
  saveError.value = true
  if (errorTimer !== null) window.clearTimeout(errorTimer)
  errorTimer = window.setTimeout(() => { saveError.value = false }, 3000)
}

async function closeOverlay() {
  // Save before tearing down (otherwise the in-memory edits die with
  // the webview). Gated by user's 自动归藏 setting — if off, close
  // without saving (Ctrl+S is the only persistence path then).
  if (settings.autoSave) {
    try {
      await notesStore.flushNow()
    } catch (err) {
      // Don't close on save failure — surface the error and let the
      // user decide (try Ctrl+S manually, or close again to discard).
      console.warn('[summon] flush failed', err)
      flashError()
      return
    }
  }
  if (!isTauri()) return
  try {
    const { getCurrentWindow } = await import('@tauri-apps/api/window')
    await getCurrentWindow().close()
  } catch (err) {
    console.warn('[summon] close failed', err)
  }
}

async function saveNow() {
  try {
    await notesStore.flushNow()
  } catch (err) {
    console.warn('[summon] flushNow failed', err)
    flashError()
    return
  }
  justSaved.value = true
  if (savedTimer !== null) window.clearTimeout(savedTimer)
  savedTimer = window.setTimeout(() => { justSaved.value = false }, 1300)
}

function toggleMode() {
  if (props.preview) return
  mode.value = mode.value === 'edit' ? 'read' : 'edit'
  // Re-focus textarea when going back to edit so typing flows immediately.
  if (mode.value === 'edit') {
    setTimeout(() => taRef.value?.focus(), 30)
  }
}

// The mode-toggle binding is user-configurable in 枢机阁; re-parse it
// whenever it changes so the popup honors live edits the next time it
// opens (the popup webview shares the same xx:* settings via portable
// storage + localStorage hydration).
let toggleParsed = parseAccel(settings.shortcuts.toggleMode)
watch(
  () => settings.shortcuts.toggleMode,
  (next) => { toggleParsed = parseAccel(next) }
)

// Human-readable segments for the bottom-hint row (chip per modifier +
// key). See displaySegments() in lib/accel for the normalization rules.
const toggleHintParts = computed(() => displaySegments(settings.shortcuts.toggleMode))

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    closeOverlay()
    return
  }
  // Ctrl+S — fixed save shortcut, intentionally not user-configurable.
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's' &&
      !e.altKey && !e.shiftKey) {
    e.preventDefault()
    saveNow()
    return
  }
  // 切换编辑模式 — read from settings so a change in 枢机阁 takes effect.
  if (matchesAccel(e, toggleParsed)) {
    e.preventDefault()
    toggleMode()
  }
}

const taRef = ref<HTMLTextAreaElement | null>(null)
useImagePaste(taRef, (next) => { body.value = next })

onMounted(async () => {
  window.addEventListener('keydown', onKey)
  clockTimer = window.setInterval(refreshClock, 30_000)

  // In real popup mode, create the note this popup is dedicated to.
  // Wait for the store to finish loading from disk first; create exactly
  // once per webview (guarded by sessionStorage so HMR doesn't multiply).
  if (!props.preview && isTauri() && !sessionStorage.getItem(SESSION_FLAG)) {
    let waited = 0
    while (!notesStore.ready && waited < 3000) {
      await new Promise((r) => setTimeout(r, 50))
      waited += 50
    }
    notesStore.create()
    sessionStorage.setItem(SESSION_FLAG, '1')
  }

  // Drop cursor straight into the textarea so the user can type without
  // clicking. Wait a tick so the element is mounted + focusable.
  setTimeout(() => {
    taRef.value?.focus()
    const ta = taRef.value
    if (ta) {
      const len = ta.value.length
      ta.setSelectionRange(len, len)
    }
  }, 60)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  if (clockTimer !== null) window.clearInterval(clockTimer)
  if (savedTimer !== null) window.clearTimeout(savedTimer)
  if (errorTimer !== null) window.clearTimeout(errorTimer)
})
</script>

<template>
  <div class="so-card" data-tauri-drag-region>
    <div class="so-card__trim" />
    <div class="xx-stars so-card__stars" />

    <div class="so-card__titlebar" data-tauri-drag-region>
      <Sigil :size="13" color="var(--xx-amber)" />
      <span class="so-card__title" data-tauri-drag-region>{{ title }}</span>
      <div class="so-card__spacer" data-tauri-drag-region />
      <span class="so-card__clock">{{ clock }}</span>
      <button class="so-card__stub" tabindex="-1" @click="closeOverlay">—</button>
      <button class="so-card__stub" tabindex="-1" @click="closeOverlay">×</button>
    </div>

    <div class="so-card__body">
      <!-- Preview mode shows the design's example text (read-only). Real
           mode swaps between editable textarea and rendered markdown. -->
      <div v-if="preview" class="so-card__preview-text">
        这一段写得真好，<br />
        「<span class="so-card__quote">所谓奇遇</span>，不过是<span class="so-card__cursor" />
      </div>
      <textarea
        v-else-if="mode === 'edit'"
        ref="taRef"
        class="so-card__textarea xx-paper-scroll"
        v-model="body"
        spellcheck="false"
        placeholder="此刻拾起的念头…"
      />
      <div
        v-else
        class="so-card__rendered xx-paper-scroll xx-md xx-md--compact"
        v-html="renderedBody"
      />
      <div class="so-card__status" :class="{ 'so-card__status--saved': justSaved }">
        {{ statusText }}
      </div>
    </div>

    <div class="so-card__hints">
      <span><Kbd>Esc</Kbd> 隐去</span>
      <span><Kbd>Ctrl</Kbd>+<Kbd>S</Kbd> 立即归藏</span>
      <span>
        <template v-for="(p, i) in toggleHintParts" :key="i">
          <Kbd>{{ p }}</Kbd><template v-if="i < toggleHintParts.length - 1">+</template>
        </template>
        切阅读
      </span>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.so-card {
  position: absolute;
  inset: 0;
  background: linear-gradient(160deg, oklch(0.20 0.08 280) 0%, oklch(0.14 0.06 282) 100%);
  border: 1px solid oklch(0.6 0.14 290 / 0.55);
  border-radius: 12px;
  box-shadow:
    0 0 0 1px oklch(0.85 0.14 78 / 0.35),
    0 20px 50px oklch(0 0 0 / 0.45),
    0 0 40px oklch(0.55 0.18 285 / 0.4);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  animation: xx-fade-in 0.18s ease-out both;

  &__trim {
    position: absolute;
    inset: 6px;
    border-radius: 8px;
    box-shadow: 0 0 0 1px oklch(0.82 0.12 78 / 0.18);
    pointer-events: none;
    z-index: 1;
  }

  &__stars { opacity: 0.6; }

  &__titlebar {
    position: relative;
    z-index: 2;
    height: 32px;
    padding: 0 12px;
    display: flex;
    align-items: center;
    gap: 8px;
    border-bottom: 1px solid oklch(0.35 0.07 280 / 0.4);
    background: oklch(0.16 0.07 282 / 0.6);
    flex-shrink: 0;
  }

  &__title {
    font-family: var(--xx-title);
    font-size: 12px;
    color: var(--xx-text);
    letter-spacing: 0.1em;
  }

  &__spacer { flex: 1; }

  &__clock {
    font-family: var(--xx-mono);
    font-size: 9.5px;
    color: var(--xx-text-faint);
  }

  &__stub {
    color: var(--xx-text-faint);
    font-size: 12px;
    margin-left: 4px;
    background: transparent;
    border: none;
    cursor: pointer;
    padding: 2px 4px;
    -webkit-app-region: no-drag;

    &:hover { color: var(--xx-text); }
  }

  &__body {
    position: relative;
    z-index: 2;
    padding: 20px 22px 0;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  &__preview-text {
    font-family: var(--xx-hand);
    font-size: 17px;
    line-height: 1.7;
    letter-spacing: 0.02em;
    color: var(--xx-text);
    flex: 1;
  }

  &__textarea {
    flex: 1;
    width: 100%;
    border: none;
    outline: none;
    background: transparent;
    resize: none;
    color: var(--xx-text);
    font-family: var(--xx-hand);
    font-size: 17px;
    line-height: 1.7;
    letter-spacing: 0.02em;
    caret-color: var(--xx-amber);
    padding: 0;

    &::placeholder {
      color: var(--xx-text-faint);
      font-style: italic;
    }
  }

  &__quote { color: var(--xx-amber); }

  &__cursor {
    display: inline-block;
    width: 2px;
    height: 18px;
    background: var(--xx-amber);
    margin-left: 2px;
    vertical-align: text-bottom;
    animation: xx-blink 1s steps(1) infinite;
    box-shadow: 0 0 6px var(--xx-amber);
  }

  &__rendered {
    flex: 1;
    overflow: auto;
    color: var(--xx-text);
    font-family: var(--xx-body);
    font-size: 13.5px;
    line-height: 1.75;

    // .xx-md global stylesheet assumes light paper — flip the colors
    // for the dark popup.
    :deep(h1), :deep(h2), :deep(h3),
    :deep(h4), :deep(h5), :deep(h6) { color: var(--xx-text); }
    :deep(p) { color: var(--xx-text); margin: 0 0 8px; }
    :deep(strong) { color: var(--xx-amber); }
    :deep(em)     { color: var(--xx-star); }
    :deep(blockquote) {
      border-left-color: var(--xx-amber);
      background: oklch(0.85 0.14 78 / 0.10);
      color: var(--xx-text-dim);
    }
    :deep(li.xx-task) { color: var(--xx-text); }
    :deep(.xx-task--done) { color: var(--xx-text-faint); }
    :deep(.xx-task-check) {
      border-color: var(--xx-amber);
      color: var(--xx-void);
    }
    :deep(.xx-task-check--done) { background: var(--xx-amber); }
    :deep(code:not(pre code)) {
      background: oklch(0.25 0.07 280 / 0.6);
      color: var(--xx-amber);
    }
  }

  &__status {
    margin-top: 14px;
    margin-bottom: 8px;
    font-family: var(--xx-mono);
    font-size: 10px;
    color: var(--xx-text-faint);
    letter-spacing: 0.06em;
    flex-shrink: 0;
    transition: color 0.2s;

    &--saved {
      color: var(--xx-amber);
      text-shadow: 0 0 6px oklch(0.85 0.14 78 / 0.4);
    }
  }

  &__hints {
    position: relative;
    z-index: 2;
    padding: 6px 0 10px;
    display: flex;
    justify-content: center;
    gap: 14px;
    font-family: var(--xx-mono);
    font-size: 9.5px;
    color: var(--xx-text-faint);
    flex-shrink: 0;
  }
}
</style>
