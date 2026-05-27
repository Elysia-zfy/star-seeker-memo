// When the Tauri window is about to close (× button, Cmd+Q, system
// shutdown), flush any pending note edits first — but only if the user
// hasn't disabled 自动归藏. No-op in browser preview.

import { isTauri } from './useIsTauri'
import { notify } from './useNotify'
import { useNotesStore } from '@/stores/notes'
import { useThemeStore } from '@/stores/theme'

export async function setupCloseFlush(): Promise<() => void> {
  if (!isTauri()) return () => {}
  const notes = useNotesStore()
  const settings = useThemeStore()
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  const win = getCurrentWindow()
  // ✕ from JS hides the window (see useWindowActions), but the OS-level
  // close (Cmd+Q, system shutdown, dock right-click → Quit) fires
  // onCloseRequested. We flush before letting it through if autoSave is
  // on. We don't preventDefault the OS-level close — the user explicitly
  // asked to quit at the OS layer.
  const unlisten = await win.onCloseRequested(async () => {
    if (!settings.autoSave) return
    try {
      await notes.flushNow()
    } catch (err) {
      // We can't block the OS close, but we CAN fire a system notification
      // so the user knows the last save was lost — they can re-open and
      // re-type. Silently swallowing here is what causes "where did my
      // notes go" complaints.
      console.warn('[close-flush] save failed; closing anyway', err)
      void notify({
        title: '归藏受阻',
        body: '关窗时一笺未能落定，请重启后再次落笔。',
      })
    }
  })
  return unlisten
}
