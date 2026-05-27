// Window-local hotkey to cycle through editor → preview → split → editor.
// Reads the user-configured accelerator from settings; matches against
// the live KeyboardEvent. Not registered globally — only fires when
// our window has focus, so we don't intercept Ctrl+E in other apps.

import { onActivated, onBeforeUnmount, onDeactivated, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useThemeStore } from '@/stores/theme'
import { matchesAccel, parseAccel } from '@/lib/accel'

// Cycle order: edit → preview → split → edit. Matches the visual
// "编 / 阅 / 编 ∥ 阅" triplet in the titlebar mode switcher.
const CYCLE: Record<string, string> = {
  editor: '/preview',
  preview: '/split',
  split: '/editor',
}

export function useModeToggle() {
  const router = useRouter()
  const settings = useThemeStore()

  let parsed = parseAccel(settings.shortcuts.toggleMode)

  function onKey(e: KeyboardEvent) {
    if (!matchesAccel(e, parsed)) return
    // Don't steal the keystroke when the user is typing inside a real
    // text input (they may want their app's own Ctrl+E shortcut).
    // Textareas in our editor SHOULD trigger — that's the point — so we
    // do not exclude them here.
    const cur = router.currentRoute.value.name
    if (typeof cur !== 'string') return
    const next = CYCLE[cur]
    if (!next) return
    e.preventDefault()
    router.push(next)
  }

  // Re-parse whenever the user changes the binding.
  watch(
    () => settings.shortcuts.toggleMode,
    (next) => { parsed = parseAccel(next) }
  )

  // Use both pairs so the composable works correctly in both KeepAlive
  // and non-KeepAlive contexts:
  //   • onMounted / onBeforeUnmount — fires on true mount/destroy
  //   • onActivated / onDeactivated — fires on each KeepAlive show/hide
  //
  // addEventListener is idempotent for the same function reference, so
  // calling it twice (onMounted then onActivated on first mount) is a
  // no-op. This prevents the previous bug where each of Editor, Preview,
  // and Split accumulated a permanent listener via onMounted but
  // onBeforeUnmount never fired (KeepAlive keeps them alive), leaving 3
  // simultaneous handlers that caused conflicting router.push() calls.
  onMounted(() => window.addEventListener('keydown', onKey))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
  onActivated(() => window.addEventListener('keydown', onKey))
  onDeactivated(() => window.removeEventListener('keydown', onKey))
}
