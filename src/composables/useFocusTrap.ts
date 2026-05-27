// Keep keyboard focus inside a modal root and restore the previously
// focused element when the modal closes.
//
// Used by BurnDialog + AboutDialog where a stray Tab landing outside
// the dialog would be a real UX bug — the user sees a modal demanding
// "焚之/留之" but Tab silently moves focus to the dashboard cards
// behind it. With the trap, Tab cycles inside the modal and Shift+Tab
// reverses; Esc handling stays the consumers' responsibility.
//
// Intentionally small (~40 lines) instead of pulling in the `focus-trap`
// npm package — we have two callers, no nested traps, no portals.
// Revisit if those constraints change.

import { onBeforeUnmount, onMounted, type Ref } from 'vue'

// All elements the browser would naturally focus via Tab. The
// :not([disabled]) filters skip greyed-out controls; the
// [tabindex]:not([tabindex="-1"]) clause picks up explicit positive /
// zero tabindex while excluding -1 (programmatic-only focus).
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'textarea:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

export function useFocusTrap(rootRef: Ref<HTMLElement | null>) {
  // The element that had focus when the modal opened — we'll send focus
  // back here on close so the user doesn't lose their place in the
  // underlying view.
  let previouslyFocused: HTMLElement | null = null

  function visibleFocusable(): HTMLElement[] {
    if (!rootRef.value) return []
    return Array.from(
      rootRef.value.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
    ).filter((el) => el.offsetParent !== null) // skip display:none / hidden
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key !== 'Tab') return
    const focusable = visibleFocusable()
    if (focusable.length === 0) {
      // Empty modal — swallow Tab so focus can't leak out at all.
      e.preventDefault()
      return
    }
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    const active = document.activeElement as HTMLElement | null
    const insideModal = !!rootRef.value && rootRef.value.contains(active)

    if (e.shiftKey) {
      // Shift+Tab on the first element (or focus that drifted outside)
      // wraps to the last.
      if (!insideModal || active === first) {
        e.preventDefault()
        last.focus()
      }
    } else {
      // Tab on the last element wraps to the first.
      if (!insideModal || active === last) {
        e.preventDefault()
        first.focus()
      }
    }
  }

  onMounted(() => {
    previouslyFocused = document.activeElement as HTMLElement | null
    // queueMicrotask so the DOM is fully laid out by the time we
    // query for focusables — `onMounted` fires before child refs are
    // necessarily in their final position.
    queueMicrotask(() => {
      visibleFocusable()[0]?.focus()
    })
    // Capture phase so we win against per-component listeners that
    // would otherwise also handle Tab (none today, but defensive).
    document.addEventListener('keydown', onKeydown, true)
  })

  onBeforeUnmount(() => {
    document.removeEventListener('keydown', onKeydown, true)
    // Only restore focus if the previously-focused element is still
    // in the DOM and focusable. If the user removed it (e.g. deleted
    // the card that opened the dialog) we just leave focus alone.
    if (previouslyFocused && document.body.contains(previouslyFocused)) {
      previouslyFocused.focus()
    }
  })
}
