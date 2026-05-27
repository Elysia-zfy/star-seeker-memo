// Registers global hotkeys via @tauri-apps/plugin-global-shortcut.
//
// We dynamically (re-)register based on the user's chosen accelerator in
// the settings store, so 枢机阁 → "改" can rebind on the fly without
// restarting the app. Only the MAIN window registers; the popup window
// shares the same process group so registering twice would conflict.

import { watch } from 'vue'
import { isTauri } from './useIsTauri'
import { useThemeStore } from '@/stores/theme'

// The global summon hotkey opens the floating popup overlay. Tray
// "新落一笺" used to share this payload, but it now means "open the
// main editor with a new note" — see useTrayBridge. Keep the two
// entry points on distinct payloads so they can diverge.
const TRIGGER_PAYLOAD = 'summon-note'

async function registerSummon(accel: string, onFire: () => void) {
  if (!accel) return
  try {
    const gs = await import('@tauri-apps/plugin-global-shortcut')
    // Drop EVERY existing registration before re-binding. We previously
    // only unregistered the accelerator we'd cached, but if a stale
    // registration survived (e.g. format mismatch, multiple sessions
    // sharing the OS hook), the old hotkey would keep firing alongside
    // the new one. unregisterAll() is the safe reset — we only own one
    // accelerator anyway.
    try { await gs.unregisterAll() } catch { /* no-op if nothing bound */ }
    await gs.register(accel, (event) => {
      // The plugin's handler fires for both Press + Release — only act
      // on Press so we don't double-fire on key-up.
      if (event.state === 'Pressed') onFire()
    })
  } catch (err) {
    console.warn('[hotkeys] register failed', accel, err)
  }
}

export async function setupHotkeys(): Promise<() => void> {
  if (!isTauri()) return () => {}

  // Only the main window owns global registrations — the popup window
  // loads the same main.ts and would otherwise re-register the same
  // accelerator (causing the plugin to error).
  const { getCurrentWindow } = await import('@tauri-apps/api/window')
  if (getCurrentWindow().label !== 'main') return () => {}

  const settings = useThemeStore()

  // What firing the summon hotkey actually DOES — we emit a tray-menu
  // event with the summon-note payload so useTrayBridge's existing
  // handler can spawn the popup window from one place.
  async function onSummonFire() {
    const { emit } = await import('@tauri-apps/api/event')
    await emit('tray-menu', TRIGGER_PAYLOAD)
  }

  await registerSummon(settings.shortcuts.summonNote, onSummonFire)

  // Re-register whenever the user picks a new accelerator in Settings.
  const stop = watch(
    () => settings.shortcuts.summonNote,
    async (next) => { await registerSummon(next, onSummonFire) }
  )

  return () => {
    stop()
    void (async () => {
      try {
        const gs = await import('@tauri-apps/plugin-global-shortcut')
        await gs.unregisterAll()
      } catch (err) {
        console.warn('[hotkeys] cleanup unregister failed', err)
      }
    })()
  }
}
