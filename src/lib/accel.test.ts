// Tests for the Tauri accelerator string parser + matcher. These
// helpers feed three surfaces (useModeToggle, SummonOverlay's keydown,
// hint chip rendering); a regression here would break the shortcut
// system in subtle, hard-to-spot ways.

import { describe, expect, it } from 'vitest'
import {
  displayAccel,
  displaySegments,
  matchesAccel,
  parseAccel,
} from './accel'

function event(opts: Partial<KeyboardEvent> & { key: string }): KeyboardEvent {
  return new KeyboardEvent('keydown', {
    key: opts.key,
    ctrlKey: opts.ctrlKey ?? false,
    metaKey: opts.metaKey ?? false,
    altKey: opts.altKey ?? false,
    shiftKey: opts.shiftKey ?? false,
  })
}

describe('parseAccel', () => {
  it('parses a typical Control+Alt+letter accelerator', () => {
    expect(parseAccel('Control+Alt+N')).toEqual({
      ctrl: true, alt: true, shift: false, meta: false, letter: 'n',
    })
  })

  it('treats CommandOrControl / CmdOrCtrl / Ctrl as the same Ctrl flag', () => {
    expect(parseAccel('CommandOrControl+E').ctrl).toBe(true)
    expect(parseAccel('CmdOrCtrl+E').ctrl).toBe(true)
    expect(parseAccel('Ctrl+E').ctrl).toBe(true)
    expect(parseAccel('Control+E').ctrl).toBe(true)
  })

  it('treats Command / Meta / Super as the same Meta flag', () => {
    expect(parseAccel('Command+E').meta).toBe(true)
    expect(parseAccel('Meta+E').meta).toBe(true)
    expect(parseAccel('Super+E').meta).toBe(true)
  })

  it('treats Option / Alt as the same Alt flag', () => {
    expect(parseAccel('Option+E').alt).toBe(true)
    expect(parseAccel('Alt+E').alt).toBe(true)
  })

  it('extracts a single-letter key', () => {
    expect(parseAccel('Shift+A').letter).toBe('a')
  })

  it('extracts a KeyA-style key', () => {
    expect(parseAccel('Shift+KeyA').letter).toBe('a')
  })

  it('returns empty letter when the key segment is malformed', () => {
    expect(parseAccel('Ctrl+').letter).toBe('')
    expect(parseAccel('Ctrl+Alt').letter).toBe('')
  })
})

describe('matchesAccel', () => {
  const ctrlE = parseAccel('Control+E')

  it('returns true when modifiers and key both agree', () => {
    expect(matchesAccel(event({ key: 'e', ctrlKey: true }), ctrlE)).toBe(true)
    // Key is case-insensitive — capital E should still match.
    expect(matchesAccel(event({ key: 'E', ctrlKey: true }), ctrlE)).toBe(true)
  })

  it('returns false when the key is wrong', () => {
    expect(matchesAccel(event({ key: 'r', ctrlKey: true }), ctrlE)).toBe(false)
  })

  it('returns false when an extra modifier is pressed', () => {
    // Strictness matters — we don't want Ctrl+Shift+E to fire the
    // Ctrl+E binding because the user may have something else bound
    // to the longer combo.
    expect(
      matchesAccel(event({ key: 'e', ctrlKey: true, shiftKey: true }), ctrlE)
    ).toBe(false)
  })

  it('returns false when a required modifier is missing', () => {
    expect(matchesAccel(event({ key: 'e' }), ctrlE)).toBe(false)
  })

  it('returns false when Control is bound but the user pressed Meta', () => {
    // Regression: an old version treated CommandOrControl as either, so
    // Cmd+E on macOS fired bindings that were registered as literal
    // Ctrl+E. We use literal `Control` now — meta must not satisfy it.
    expect(matchesAccel(event({ key: 'e', metaKey: true }), ctrlE)).toBe(false)
  })
})

describe('displaySegments + displayAccel', () => {
  it('normalizes CommandOrControl → Ctrl for Windows-style display', () => {
    expect(displaySegments('CommandOrControl+Alt+N')).toEqual(['Ctrl', 'Alt', 'N'])
  })

  it('normalizes Command → Cmd', () => {
    expect(displaySegments('Command+E')).toEqual(['Cmd', 'E'])
  })

  it('normalizes Option → Alt', () => {
    expect(displaySegments('Option+S')).toEqual(['Alt', 'S'])
  })

  it('passes single-letter segments through unchanged', () => {
    expect(displaySegments('Control+E')).toEqual(['Ctrl', 'E'])
  })

  it('joins with + for the inline-text variant', () => {
    expect(displayAccel('Control+Alt+N')).toBe('Ctrl+Alt+N')
  })
})
