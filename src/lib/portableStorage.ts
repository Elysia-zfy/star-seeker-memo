// Mirror every `xx:*` localStorage entry to the portable settings file
// (xx-settings.json next to the .exe), so that all user preferences —
// shortcuts, autosave, summon-pin, known tags, tag colors, seen-onboarding —
// travel with the install directory instead of getting stranded inside
// WebView2's user data dir.
//
// Flow:
//   1. Boot: `hydrate()` reads the snapshot from the Tauri store and
//      restores each entry into localStorage. Stores read localStorage
//      synchronously during construction, so this MUST complete before
//      Pinia stores are first instantiated (called pre-mount in main.ts).
//   2. Runtime: a single setItem/removeItem prototype patch schedules a
//      debounced re-snapshot whenever any xx:* key changes. The blob is
//      a flat string-to-string map.
//
// Browser preview: every code path no-ops. localStorage works on its own.

import { isTauri } from '@/composables/useIsTauri'

const PREFIX = 'xx:'
const STORE_FILE = 'xx-settings.json'
const SNAPSHOT_KEY = 'localStorage'

let storePromise: Promise<unknown> | null = null
type TauriStore = { get: <T>(key: string) => Promise<T | null>; set: (key: string, value: unknown) => Promise<void> }

async function getStore(): Promise<TauriStore | null> {
  if (!isTauri()) return null
  if (!storePromise) {
    storePromise = (async () => {
      const mod = await import('@tauri-apps/plugin-store')
      let file: string = STORE_FILE
      try {
        const { invoke } = await import('@tauri-apps/api/core')
        const { join } = await import('@tauri-apps/api/path')
        const dir = await invoke<string>('install_dir')
        file = await join(dir, STORE_FILE)
      } catch (err) {
        console.warn('[portable] install_dir lookup failed; falling back to default config dir', err)
      }
      return mod.load(file, { autoSave: true, defaults: {} })
    })()
  }
  return storePromise as Promise<TauriStore>
}

/** Read the snapshot from the Tauri store and copy every xx:* entry into
 *  localStorage. Safe to call again — overwrites in-memory localStorage
 *  with the on-disk truth (the store is the source after a fresh launch). */
export async function hydrate(): Promise<void> {
  const store = await getStore()
  if (!store) return
  try {
    const blob = await store.get<Record<string, string>>(SNAPSHOT_KEY)
    if (!blob || typeof blob !== 'object') return
    for (const [k, v] of Object.entries(blob)) {
      if (!k.startsWith(PREFIX)) continue
      if (typeof v !== 'string') continue
      // Preserve in-flight unsaved keys: only overwrite if the on-disk
      // value differs. Avoids triggering Vue reactivity on identical
      // values during reload.
      if (localStorage.getItem(k) !== v) {
        localStorage.setItem(k, v)
      }
    }
  } catch (err) {
    console.warn('[portable] hydrate failed', err)
  }
}

let saveTimer: number | null = null

function schedulePersist() {
  if (!isTauri()) return
  if (saveTimer !== null) window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(persist, 200)
}

async function persist() {
  saveTimer = null
  try {
    const store = await getStore()
    if (!store) return
    const blob: Record<string, string> = {}
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      if (!k || !k.startsWith(PREFIX)) continue
      const v = localStorage.getItem(k)
      if (v !== null) blob[k] = v
    }
    await store.set(SNAPSHOT_KEY, blob)
  } catch (err) {
    console.warn('[portable] persist failed', err)
  }
}

let installed = false

/** Patch Storage.prototype so writes to localStorage for our xx:* keys
 *  trigger a debounced mirror to the portable file. Idempotent. */
function installMirror(): void {
  if (installed) return
  installed = true
  const origSet = Storage.prototype.setItem
  const origRemove = Storage.prototype.removeItem
  Storage.prototype.setItem = function (key: string, value: string) {
    origSet.call(this, key, value)
    if (this === localStorage && key.startsWith(PREFIX)) schedulePersist()
  }
  Storage.prototype.removeItem = function (key: string) {
    origRemove.call(this, key)
    if (this === localStorage && key.startsWith(PREFIX)) schedulePersist()
  }
}

/** One-shot boot init: hydrate from disk, then mirror future writes.
 *  Must be awaited BEFORE the app mounts (and therefore before any
 *  Pinia store reads localStorage during its setup function). */
export async function initPortableStorage(): Promise<void> {
  if (!isTauri()) return
  await hydrate()
  installMirror()
}
