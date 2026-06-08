// "Open with 寻星笺" bridge.
//
// Rust funnels every file-open path (cold-start argv, single-instance
// argv, macOS Apple Event) into a single `file-opened` event carrying
// { path, content }. We import the content into 归藏之处 as a new note
// and open it in the editor.
//
// Cold-start ordering: the renderer may attach this listener AFTER Rust
// already saw the launch path, so Rust queues early opens and only
// flushes them when we invoke `frontend_ready`. We therefore attach the
// listener FIRST, then signal readiness — guaranteeing no open is lost
// and none arrives before we can handle it.
//
// Only the main window runs this bridge: every webview loads main.ts,
// but the import + navigation belong to the main window's store/router.
// (Same single-owner pattern as useTrayBridge / useHotkeys.)

import type { Router } from 'vue-router'
import { isTauri } from './useIsTauri'

interface FileOpenedPayload {
  path: string
  content: string
}

export async function setupFileOpen(router: Router): Promise<() => void> {
  if (!isTauri()) return () => {}

  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  if (getCurrentWindow().label !== 'main') return () => {}

  const [{ listen }, { invoke }, { useNotesStore }, { notify }] = await Promise.all([
    import('@tauri-apps/api/event'),
    import('@tauri-apps/api/core'),
    import('@/stores/notes'),
    import('./useNotify'),
  ])
  const notes = useNotesStore()

  // Serialize imports so two quick opens don't interleave their
  // flushNow() writes (each import awaits its own persist).
  let chain: Promise<void> = Promise.resolve()

  async function handle(payload: FileOpenedPayload) {
    try {
      const id = await notes.importMarkdown(payload.path, payload.content)
      if (id) {
        notes.open(id)
        // Rust already showed/focused the main window; just route to it.
        if (router.currentRoute.value.name !== 'editor') {
          await router.push('/editor')
        }
      } else {
        notify({ title: '开卷未成', body: payload.path })
      }
    } catch (err) {
      console.warn('[file-open] import failed', payload.path, err)
      notify({ title: '开卷未成', body: payload.path })
    }
  }

  const unlisten = await listen<FileOpenedPayload>('file-opened', (e) => {
    chain = chain.then(() => handle(e.payload))
  })

  // Listener is attached — tell Rust to flush any cold-start queue.
  try {
    await invoke('frontend_ready')
  } catch (err) {
    console.warn('[file-open] frontend_ready failed', err)
  }

  return unlisten
}
