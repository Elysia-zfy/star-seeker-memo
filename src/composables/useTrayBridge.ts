// Listens to "tray-menu" events emitted by Rust (tray clicks +
// global-shortcut) and drives the renderer.
//
// Two distinct "create a note" entry points share this bridge:
//
//   • 'summon-note' (global hotkey 召唤诀 — emitted by useHotkeys):
//     Spawn a small transparent always-on-top window with the
//     SummonOverlay editor card. The main window is untouched. The
//     popup IS the summon state. Optimized for quick capture while
//     the user stays in whatever app they were using.
//
//     Multiple summon popups can coexist — each hotkey press spawns
//     a new one with a unique label and a cascade-offset position so
//     they don't perfectly stack and become invisible. Each popup is
//     a separate Tauri webview with its own Pinia store; they
//     reconcile each other's writes via the disk-changed broadcast
//     in notes.flushNow().
//
//   • 'new-note' (tray menu's "新落一笺"):
//     Bring up the main window, create a note, and route to /editor.
//     This is the "I'm sitting down to write" flow — no transient
//     popup, just the full-size editor inside the app proper.
//
// Both flows create + auto-save the note via the notes store. Sibling
// windows reconcile their in-memory state via the focus-sync watcher.

import type { Router } from 'vue-router'
import { isTauri } from './useIsTauri'
import { useAboutDialog } from './useAboutDialog'
import { useThemeStore } from '@/stores/theme'

// Monotonically increasing counter — used for both label uniqueness
// and cascade-offset positioning. Bumped BEFORE any await so concurrent
// spawns (which is rare but possible if Tauri fires the hotkey handler
// twice in quick succession) still get distinct ordinals. Never
// decrements; modulo 8 in the offset math keeps the cascade visually
// bounded even after dozens of spawns.
let spawnOrdinal = 0

// Cascade step between successive popups. 30px is enough that the
// titlebar of each is visible above the one beneath it.
const CASCADE_STEP = 30
const CASCADE_PERIOD = 8 // wrap every 8 popups so they stay on-screen

const POPUP_WIDTH = 500
const POPUP_HEIGHT = 380

async function openSummonPopup(): Promise<void> {
  if (!isTauri()) return

  // Reserve our ordinal up front — synchronous, race-free.
  const ordinal = spawnOrdinal++
  const label = `summon-overlay-${Date.now()}-${ordinal}`

  try {
    const [{ WebviewWindow }, { currentMonitor }] = await Promise.all([
      import('@tauri-apps/api/webviewWindow'),
      import('@tauri-apps/api/window'),
    ])

    // Center on the monitor the user is currently on, then cascade.
    // currentMonitor() can return null in obscure multi-monitor setups
    // — fall back to letting Tauri pick a position.
    let x: number | undefined
    let y: number | undefined
    try {
      const monitor = await currentMonitor()
      if (monitor) {
        // monitor.size and monitor.position are in physical pixels.
        // WebviewWindow x/y options expect logical pixels by default;
        // physical = logical * scaleFactor. We approximate by dividing
        // back out — close enough for cascade purposes; the user can't
        // tell a 30px-offset from a 32px-offset.
        const scale = monitor.scaleFactor || 1
        const screenW = monitor.size.width / scale
        const screenH = monitor.size.height / scale
        const baseX = monitor.position.x / scale + (screenW - POPUP_WIDTH) / 2
        const baseY = monitor.position.y / scale + (screenH - POPUP_HEIGHT) / 2
        const step = (ordinal % CASCADE_PERIOD) * CASCADE_STEP
        x = baseX + step
        y = baseY + step
      }
    } catch (err) {
      console.warn('[summon] monitor lookup failed; using default position', err)
    }

    const pinned = useThemeStore().summonPin
    const overlay = new WebviewWindow(label, {
      url: 'index.html#/summon-overlay',
      width: POPUP_WIDTH,
      height: POPUP_HEIGHT,
      transparent: true,
      // Make the NATIVE window background transparent from frame zero.
      // Without this, WebView2 / WebKit briefly paint their default
      // (white) background between window creation and the moment our
      // CSS bundle applies `transparent !important` to body — that
      // ~30ms gap was the visible "white flash" right before each
      // popup. `transparent: true` alone only controls the OS-level
      // window flag; this is what actually clears the WebView's own
      // clear color.
      backgroundColor: [0, 0, 0, 0],
      decorations: false,
      alwaysOnTop: pinned,
      skipTaskbar: true,
      // Only set x/y when we computed them; if monitor lookup failed,
      // let Tauri center the window automatically (via omitting both).
      ...(x !== undefined && y !== undefined ? { x, y } : { center: true }),
      focus: true,       // take focus so the user can type immediately
      shadow: false,     // we paint our own glow on the card
      resizable: false,
      title: '寻星笺 · 召唤',
      // Let the webview's drop handler receive file drops; with this
      // flag at the default (true), Tauri's runtime swallows file drops
      // on Windows before the textarea's listener can react.
      dragDropEnabled: false,
    })

    overlay.once('tauri://error', (e) => {
      console.warn('[summon] overlay create failed', label, e)
    })
  } catch (err) {
    console.warn('[summon] open popup threw', err)
  }
}

async function showMainWindow(): Promise<void> {
  if (!isTauri()) return
  try {
    const { getCurrentWindow, Window } = await import('@tauri-apps/api/window')
    const main = (await Window.getByLabel('main')) ?? getCurrentWindow()
    await main.show()
    await main.unminimize()
    await main.setFocus()
  } catch (err) {
    console.warn('[summon] failed to show main window', err)
  }
}

export async function setupTrayBridge(router: Router): Promise<() => void> {
  if (!isTauri()) return () => {}

  // Only the MAIN window owns this bridge. Every webview loads main.ts
  // and would otherwise subscribe to tray-menu — including each
  // summon-overlay popup. The result was an exponential fan-out: every
  // press of 召唤诀 spawned (number of currently-open popups + 1) new
  // popups, because each existing popup's listener also handled the
  // event and called openSummonPopup again. Restricting to main keeps
  // the dispatch logic in exactly one place.
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  if (getCurrentWindow().label !== 'main') return () => {}

  const { listen } = await import('@tauri-apps/api/event')

  console.info('[tray-bridge] subscribed to tray-menu events (main only)')

  const unlisten = await listen<string>('tray-menu', async ({ payload }) => {
    console.info('[tray-bridge] received:', payload)
    switch (payload) {
      case 'summon-note': {
        // Global summon hotkey — spawn the popup. The popup has its
        // own Pinia store (separate JS context); it creates the note
        // locally on mount, writes it to disk, and the main window
        // picks it up via the focus-sync watcher next time it refocuses.
        await openSummonPopup()
        break
      }
      case 'new-note': {
        // Tray menu's "新落一笺" — bring up the main editor, not the
        // floating popup. The main window's store creates the note
        // directly, so we don't need a cross-window sync round-trip
        // before /editor activates.
        await showMainWindow()
        // Lazy import so this module doesn't pull the notes store at
        // setup time (it's already imported elsewhere; just keeps the
        // bridge module-graph slim).
        const { useNotesStore } = await import('@/stores/notes')
        useNotesStore().create()
        router.push('/editor')
        break
      }
      case 'dashboard':
        await showMainWindow()
        router.push('/dashboard')
        break
      case 'settings':
        await showMainWindow()
        router.push('/settings')
        break
      case 'about':
        await showMainWindow()
        useAboutDialog().show()
        break
      // 'quit' still handled in Rust (app.exit).
    }
  })

  return unlisten
}
