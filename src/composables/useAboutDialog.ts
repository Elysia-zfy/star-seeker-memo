// Tiny shared open-state for the About modal so the tray bridge can
// trigger it without coupling to a specific view. Module-level ref →
// any caller of useAboutDialog() reads the same state.
import { ref } from 'vue'

const open = ref(false)

export function useAboutDialog() {
  return {
    open,
    show: () => { open.value = true },
    hide: () => { open.value = false },
  }
}
