// Window-local Ctrl+S handler for the main editor / preview / split
// views. Flushes any pending edits to disk; surfaces failures via a
// system notification (the same "归藏受阻" wording the router and
// close-flush use, so the failure mode reads consistently).
//
// Why this exists separately from useModeToggle: Ctrl+S is a
// universal save convention we don't expose as user-configurable,
// so it's a hardcoded match (Ctrl/Cmd + S, no other modifiers)
// rather than going through parseAccel/matchesAccel.
//
// SummonOverlay handles Ctrl+S in its own onKey because the popup's
// keydown also drives Esc-to-close and the user-configured toggle
// shortcut — keeping them together there avoids three listeners on
// the same window stomping each other.

import { onActivated, onBeforeUnmount, onDeactivated, onMounted } from 'vue'
import { useNotesStore } from '@/stores/notes'
import { notify } from './useNotify'

export function useSaveShortcut() {
  const notes = useNotesStore()

  async function onKey(e: KeyboardEvent) {
    // Ctrl+S / Cmd+S only — strict modifier match. We don't fire on
    // Ctrl+Shift+S etc. so we don't collide with browser "Save Page As"
    // or any future bindings users register through their OS.
    if (e.key.toLowerCase() !== 's') return
    if (!(e.ctrlKey || e.metaKey)) return
    if (e.altKey || e.shiftKey) return

    e.preventDefault()
    try {
      await notes.flushNow()
    } catch (err) {
      console.warn('[save-shortcut] flushNow failed', err)
      void notify({
        title: '归藏受阻',
        body: '一笺未能落定，请检查归藏之处后再试。',
      })
    }
  }

  // Same KeepAlive-aware pair as useModeToggle: addEventListener is
  // idempotent for the same function reference, so binding twice on
  // first mount (onMounted + onActivated) is a no-op. This stops the
  // listener from going away when Vue's keep-alive cache hides the
  // view, AND from accumulating across mode switches.
  onMounted(() => window.addEventListener('keydown', onKey))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
  onActivated(() => window.addEventListener('keydown', onKey))
  onDeactivated(() => window.removeEventListener('keydown', onKey))
}
