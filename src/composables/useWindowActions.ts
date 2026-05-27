// Cross-environment window actions used by TitleBar buttons.
//
// In Tauri we drive the native window (minimize / close); in the browser
// we fall back to safe defaults: back-to-dashboard for "close" everywhere
// except dashboard itself (which becomes a no-op in browser preview).

import { useRouter } from 'vue-router'
import { isTauri } from './useIsTauri'

export function useWindowActions() {
  const router = useRouter()

  async function minimize() {
    if (!isTauri()) return
    const { getCurrentWindow } = await import('@tauri-apps/api/window')
    await getCurrentWindow().minimize()
  }

  // ✕ hides the window rather than quitting — macOS users expect the
  // app to stay alive in the tray (and Windows behaves consistently).
  // The "悄然退场" item in the tray menu calls app.exit() for a true
  // quit. Left-click the tray icon to bring the window back.
  async function closeWindow() {
    if (isTauri()) {
      const { getCurrentWindow } = await import('@tauri-apps/api/window')
      await getCurrentWindow().hide()
    }
  }

  // Back-to-dashboard close for non-dashboard screens. In a future
  // multi-window build, Editor / Settings would each be their own window
  // and this becomes closeWindow() — for now they share the main window
  // so "close this view" = "return to the list".
  function closeView() {
    router.push('/dashboard')
  }

  return { minimize, closeWindow, closeView }
}
