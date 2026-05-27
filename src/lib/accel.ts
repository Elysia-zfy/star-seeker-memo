// Shared helpers for translating Tauri-format accelerator strings
// ("Control+Alt+N", "CommandOrControl+E", etc.) into something we can
// match against a live `KeyboardEvent`.
//
// Used in two places:
//   • useModeToggle composable — the window-local 切换编辑模式 shortcut
//     inside Editor / Preview / Split.
//   • SummonOverlay — the same shortcut inside the 召唤态 popup window,
//     which has its own webview but reads the same themeStore.shortcuts.
//
// Keeping the parser here means the popup honors a settings change the
// instant the user reopens it, without each site re-deriving the rules.

export interface ParsedAccel {
  ctrl: boolean
  alt: boolean
  shift: boolean
  meta: boolean
  /** lowercase single letter (a-z) or '' if unsupported */
  letter: string
}

export function parseAccel(accel: string): ParsedAccel {
  const parts = accel.split('+')
  const p: ParsedAccel = { ctrl: false, alt: false, shift: false, meta: false, letter: '' }
  for (const part of parts) {
    switch (part) {
      case 'CommandOrControl':
      case 'CmdOrCtrl':
      case 'Control':
      case 'Ctrl':
        p.ctrl = true; break
      case 'Command':
      case 'Meta':
      case 'Super':
        p.meta = true; break
      case 'Alt':
      case 'Option':
        p.alt = true; break
      case 'Shift':
        p.shift = true; break
      default:
        if (/^[A-Z]$/.test(part)) p.letter = part.toLowerCase()
        else if (/^Key[A-Z]$/.test(part)) p.letter = part.slice(3).toLowerCase()
    }
  }
  return p
}

/** Strict match — modifiers must agree exactly so `Control+E` does not
 *  fire on a stray `Ctrl+Shift+E`. */
export function matchesAccel(event: KeyboardEvent, parsed: ParsedAccel): boolean {
  if (!parsed.letter) return false
  if (parsed.ctrl !== event.ctrlKey) return false
  if (parsed.meta !== event.metaKey) return false
  if (parsed.alt !== event.altKey) return false
  if (parsed.shift !== event.shiftKey) return false
  return event.key.toLowerCase() === parsed.letter
}

/** Normalize a Tauri accelerator string into the human-readable segments
 *  we display in the UI (Ctrl-style for Windows users). Used wherever a
 *  shortcut chip row (`<Kbd>Ctrl</Kbd>+<Kbd>E</Kbd>`) needs to reflect
 *  the user's current binding — keep the rendering site stupid by
 *  iterating the result of this. */
export function displaySegments(accel: string): string[] {
  return accel.split('+').map((p) => {
    if (p === 'CommandOrControl' || p === 'CmdOrCtrl' || p === 'Control') return 'Ctrl'
    if (p === 'Command' || p === 'Meta' || p === 'Super') return 'Cmd'
    if (p === 'Option') return 'Alt'
    return p
  })
}

/** Same segments, joined by `+` — for inline status text like
 *  "· 阅读模式 · Ctrl+E 返编辑". */
export function displayAccel(accel: string): string {
  return displaySegments(accel).join('+')
}
