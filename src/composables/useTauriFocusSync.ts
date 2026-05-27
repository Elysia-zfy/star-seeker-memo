// Reconcile in-memory notes against disk on two triggers:
//   1. window regains focus — catches external edits made while away
//   2. another window emitted `notes:disk-changed` — catches summon popup
//      saves so the main dashboard refreshes without needing a focus event
// No-op in browser preview.

import { isTauri } from './useIsTauri'
import { useNotesStore } from '@/stores/notes'

export async function setupFocusSync(): Promise<() => void> {
  if (!isTauri()) return () => {}
  const notes = useNotesStore()
  const [{ getCurrentWindow }, { listen }] = await Promise.all([
    import('@tauri-apps/api/window'),
    import('@tauri-apps/api/event'),
  ])
  const win = getCurrentWindow()
  const myLabel = win.label

  const reconcile = () => {
    notes.syncFromDisk().catch((err) => {
      console.warn('[disk-sync] reconcile failed', err)
    })
  }

  const offFocus = await win.onFocusChanged(({ payload: focused }) => {
    if (focused) reconcile()
  })
  const offEvent = await listen<{ source?: string }>('notes:disk-changed', (e) => {
    // Skip our own emissions — we just wrote, memory already matches disk.
    // Sender label travels in the payload (Tauri 2 dropped the top-level
    // windowLabel field on Event).
    if (e.payload?.source === myLabel) return
    reconcile()
  })

  return () => { offFocus(); offEvent() }
}
