// Attach image-paste + image-drop handlers to a textarea ref.
// Inserts `![](assets/...)` at the cursor position; updates the bound
// model value via a setter the caller provides (so the v-model reactor
// in the consuming component picks it up).
//
// Usage:
//   const textareaRef = ref<HTMLTextAreaElement | null>(null)
//   useImagePaste(textareaRef, (next) => body.value = next)

import { onActivated, onBeforeUnmount, onDeactivated, onMounted, type Ref } from 'vue'
import { saveImageToAssets } from '@/lib/image'

type SetBody = (next: string) => void

function isImageFile(f: File | Blob | null | undefined): f is File {
  if (!f) return false
  return /^image\//.test(f.type)
}

function insertAtCursor(ta: HTMLTextAreaElement, snippet: string): { value: string; cursorEnd: number } {
  const start = ta.selectionStart ?? ta.value.length
  const end = ta.selectionEnd ?? ta.value.length
  const before = ta.value.slice(0, start)
  const after = ta.value.slice(end)
  // Sandwich snippet with newlines if mid-line, so the image stands on
  // its own paragraph — matches what most markdown editors do.
  let s = snippet
  if (before.length > 0 && !before.endsWith('\n')) s = '\n' + s
  if (after.length > 0 && !after.startsWith('\n')) s = s + '\n'
  const next = before + s + after
  const cursorEnd = before.length + s.length
  return { value: next, cursorEnd }
}

async function handleFiles(
  ta: HTMLTextAreaElement,
  files: FileList | File[],
  setBody: SetBody
) {
  const arr = Array.from(files).filter(isImageFile)
  if (arr.length === 0) return false

  for (const f of arr) {
    const ref = await saveImageToAssets(f)
    if (!ref) continue
    const md = `![](${ref})`
    const { value, cursorEnd } = insertAtCursor(ta, md)
    setBody(value)
    // Restore cursor after the inserted snippet on next tick so the
    // textarea has the new value already.
    await new Promise((r) => requestAnimationFrame(() => r(null)))
    ta.focus()
    ta.setSelectionRange(cursorEnd, cursorEnd)
  }
  return true
}

export function useImagePaste(
  taRef: Ref<HTMLTextAreaElement | null>,
  setBody: SetBody
) {
  async function onPaste(e: ClipboardEvent) {
    const data = e.clipboardData
    if (!data) return
    // Files first — clipboard image paste arrives here.
    if (data.files && data.files.length > 0) {
      const ta = taRef.value
      if (!ta) return
      const handled = await handleFiles(ta, data.files, setBody)
      if (handled) e.preventDefault()
      return
    }
    // Fallback: some platforms put images in items
    if (data.items && data.items.length > 0) {
      const files: File[] = []
      for (let i = 0; i < data.items.length; i++) {
        const it = data.items[i]
        if (it.kind === 'file') {
          const f = it.getAsFile()
          if (f) files.push(f)
        }
      }
      if (files.length > 0) {
        const ta = taRef.value
        if (!ta) return
        const handled = await handleFiles(ta, files, setBody)
        if (handled) e.preventDefault()
      }
    }
  }

  function onDragOver(e: DragEvent) {
    if (!e.dataTransfer) return
    // Show a copy cursor only if the drop carries files.
    if ([...e.dataTransfer.types].includes('Files')) {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
    }
  }

  async function onDrop(e: DragEvent) {
    if (!e.dataTransfer) return
    const files = e.dataTransfer.files
    if (!files || files.length === 0) return
    const ta = taRef.value
    if (!ta) return
    const handled = await handleFiles(ta, files, setBody)
    if (handled) e.preventDefault()
  }

  // We could attach inline via @paste/@drop in the template, but doing
  // it via a single composable keeps the call site to one line and
  // avoids each view re-implementing the cursor math.
  function bind(ta: HTMLTextAreaElement) {
    ta.addEventListener('paste', onPaste)
    ta.addEventListener('dragover', onDragOver)
    ta.addEventListener('drop', onDrop)
  }
  function unbind(ta: HTMLTextAreaElement) {
    ta.removeEventListener('paste', onPaste)
    ta.removeEventListener('dragover', onDragOver)
    ta.removeEventListener('drop', onDrop)
  }

  // Watch the ref: bind when mounted, rebind if it re-renders.
  // Uses both onBeforeUnmount (non-KeepAlive) and onActivated/onDeactivated
  // (KeepAlive) so the polling interval doesn't accumulate across mode
  // switches — see the same pattern in useModeToggle.ts for the rationale.
  let bound: HTMLTextAreaElement | null = null
  let intervalId: number | null = null

  function startInterval() {
    if (intervalId !== null) return
    intervalId = window.setInterval(() => {
      const next = taRef.value
      if (next === bound) return
      if (bound) unbind(bound)
      if (next) bind(next)
      bound = next
    }, 200)
  }

  function stopInterval() {
    if (intervalId !== null) {
      window.clearInterval(intervalId)
      intervalId = null
    }
  }

  startInterval()

  onMounted(() => startInterval())
  onBeforeUnmount(() => {
    stopInterval()
    if (bound) unbind(bound)
    bound = null
  })
  onActivated(() => startInterval())
  onDeactivated(() => stopInterval())
}
