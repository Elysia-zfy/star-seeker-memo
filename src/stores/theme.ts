import { defineStore } from 'pinia'
import { ref, watch } from 'vue'

export type ThemeKey = 'amber' | 'star' | 'mauve' | 'rose'

export const THEMES: { key: ThemeKey; label: string; varName: string }[] = [
  { key: 'amber', label: '琥珀夜', varName: 'var(--xx-amber)' },
  { key: 'star',  label: '澄澈夜', varName: 'var(--xx-star)' },
  { key: 'mauve', label: '紫罗夜', varName: 'var(--xx-mauve)' },
  { key: 'rose',  label: '绯樱夜', varName: 'var(--xx-rose)' },
]

const AUTOSAVE_KEY = 'xx:autosave'
const SUMMON_PIN_KEY = 'xx:summon-pin'
// v2: switched from CommandOrControl → literal Control so the key the
// user presses matches what's registered (CommandOrControl resolved to
// Cmd on macOS, breaking the hotkey for everyone who saw the default
// hint as "Ctrl"). Bumping forces a re-seed of new defaults.
const SHORTCUTS_KEY = 'xx:shortcuts:v2'

function loadAutoSave(): boolean {
  try {
    const v = localStorage.getItem(AUTOSAVE_KEY)
    if (v === null) return true
    return v === '1'
  } catch {
    return true
  }
}

function loadSummonPin(): boolean {
  try {
    const v = localStorage.getItem(SUMMON_PIN_KEY)
    if (v === null) return true // default: stay on top
    return v === '1'
  } catch {
    return true
  }
}

// Shortcut accelerators use Tauri format:
//   `CommandOrControl+Alt+N`, `CommandOrControl+E`, etc.
// We display them as Ctrl-style for Windows users.
export interface ShortcutConfig {
  summonNote: string  // global — registered via @tauri-apps/plugin-global-shortcut
  toggleMode: string  // window-local — listened to via document keydown
}

// Use `Control` (not `CommandOrControl`) so the literal Ctrl key works
// the same on Windows + macOS — which matches the UI's "Ctrl" display.
// `CommandOrControl` would mean Cmd on macOS, mismatching what the user
// pressed when they followed the displayed hint.
const DEFAULT_SHORTCUTS: ShortcutConfig = {
  summonNote: 'Control+Alt+N',
  toggleMode: 'Control+E',
}

function loadShortcuts(): ShortcutConfig {
  try {
    const raw = localStorage.getItem(SHORTCUTS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      return { ...DEFAULT_SHORTCUTS, ...parsed }
    }
  } catch { /* fall through */ }
  return DEFAULT_SHORTCUTS
}

export const useThemeStore = defineStore('theme', () => {
  const theme = ref<ThemeKey>('amber')
  const paperTexture = ref(true)
  const particles = ref(true)
  // When true (default), close-events trigger flushNow on the notes store.
  // When false, only manual Ctrl+S persists changes.
  const autoSave = ref(loadAutoSave())
  // Whether the summon popup is created with alwaysOnTop. Persisted to
  // localStorage so the next 召唤 picks it up.
  const summonPin = ref(loadSummonPin())
  // User-configurable hotkeys. Re-registered on change by useHotkeys.
  const shortcuts = ref<ShortcutConfig>(loadShortcuts())

  watch(
    theme,
    (next) => {
      document.documentElement.setAttribute('data-theme', next)
    },
    { immediate: true }
  )

  // immediate: true ensures default values are written to localStorage on
  // first load — not just when the user changes a setting. Without this,
  // keys that the user never touched are missing from portableStorage's
  // snapshot (it can only mirror what's already in localStorage).
  watch(autoSave, (v) => {
    try { localStorage.setItem(AUTOSAVE_KEY, v ? '1' : '0') } catch {}
  }, { immediate: true })

  watch(summonPin, (v) => {
    try { localStorage.setItem(SUMMON_PIN_KEY, v ? '1' : '0') } catch {}
  }, { immediate: true })

  watch(shortcuts, (s) => {
    try { localStorage.setItem(SHORTCUTS_KEY, JSON.stringify(s)) } catch {}
  }, { deep: true, immediate: true })

  function setTheme(t: ThemeKey) {
    theme.value = t
  }

  function setAutoSave(v: boolean) {
    autoSave.value = v
  }

  function setSummonPin(v: boolean) {
    summonPin.value = v
  }

  function setShortcut(key: keyof ShortcutConfig, accel: string) {
    shortcuts.value = { ...shortcuts.value, [key]: accel }
  }

  return {
    theme, paperTexture, particles, autoSave, summonPin, shortcuts,
    setTheme, setAutoSave, setSummonPin, setShortcut,
  }
})
