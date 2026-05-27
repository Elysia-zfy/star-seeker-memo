// Detect whether we're running inside the Tauri shell vs a plain
// browser tab. Tauri 2 injects __TAURI_INTERNALS__ on window before
// the renderer scripts run, so this resolves synchronously at mount.

export function isTauri(): boolean {
  return (
    typeof window !== 'undefined' &&
    // @ts-expect-error — Tauri injection, no DOM type
    typeof window.__TAURI_INTERNALS__ !== 'undefined'
  )
}

// Convenience export for use in `<script setup>`.
export const IS_TAURI = isTauri()
