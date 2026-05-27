// Save an image Blob/File into the notes dir's `assets/` subfolder and
// return the relative path for embedding into markdown (`assets/foo.png`).
// In browser preview there's no fs; we fall back to a data: URL so the
// surface still works for testing the paste UX.

import { isTauri } from '@/composables/useIsTauri'
import { notify } from '@/composables/useNotify'
import { currentNotesDir } from '@/lib/storage'

// 10 MB — sized for a sticky-note memo app. Bigger than a screenshot
// (typically < 1 MB), comfortably above a phone photo (3-5 MB), but
// under the threshold where dragging in a giant video frame or RAW
// silently fills the user's disk. Matches Notion's per-image free
// tier; less generous than Obsidian's "configurable" default.
const MAX_IMAGE_BYTES = 10 * 1024 * 1024

// Authoritative MIME → extension mapping. File.name is user-controlled
// (clipboard / drag) and may not even have an extension — we resolve
// the saved filename's suffix from MIME alone so we never write, e.g.,
// `cute.exe` because the source file happened to be named that way.
const EXT_FROM_TYPE: Record<string, string> = {
  'image/png':     'png',
  'image/jpeg':    'jpg',
  'image/jpg':     'jpg',
  'image/gif':     'gif',
  'image/webp':    'webp',
  'image/bmp':     'bmp',
  'image/svg+xml': 'svg',
  'image/heic':    'heic',
  'image/heif':    'heif',
  'image/avif':    'avif',
}

function randomTag(): string {
  return Math.random().toString(36).slice(2, 8)
}

/**
 * Persist an image and return the markdown-safe relative path
 * (e.g. "assets/img-ts-abc.png"). Returns null on rejection or on
 * browser preview without a notes dir; the caller can simply `continue`
 * past null results since user-facing toast was already fired here.
 */
export async function saveImageToAssets(file: File | Blob): Promise<string | null> {
  // MIME whitelist — reject anything we don't have a known extension
  // for, regardless of what the source filename suggests. This also
  // catches the case where the clipboard hands us `application/...`
  // by accident.
  const ext = EXT_FROM_TYPE[file.type]
  if (!ext) {
    void notify({
      title: '此图未能落定',
      body: `不识此类: ${file.type || '未知'}`,
    })
    return null
  }

  // Size cap — protects the user's disk + the editor's responsiveness
  // (a 50 MB blob would hang the textarea while it base64-encodes for
  // the data: fallback, and would bloat the notes folder otherwise).
  if (file.size > MAX_IMAGE_BYTES) {
    const mb = (file.size / 1024 / 1024).toFixed(1)
    void notify({
      title: '此图过大',
      body: `${mb} MB 超出 ${MAX_IMAGE_BYTES / 1024 / 1024} MB 之限`,
    })
    return null
  }

  if (!isTauri()) {
    // Browser preview: no fs, embed as data URL so the paste UX still
    // surfaces something visible.
    const buf = await file.arrayBuffer()
    const bytes = new Uint8Array(buf)
    let bin = ''
    for (let i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i])
    return `data:${file.type};base64,${btoa(bin)}`
  }

  const dir = await currentNotesDir()
  if (!dir) return null

  const [{ writeFile, mkdir, exists }, { join }] = await Promise.all([
    import('@tauri-apps/plugin-fs'),
    import('@tauri-apps/api/path'),
  ])

  // Wrapped so a Tauri fs:scope rejection (e.g. user picked a folder
  // outside the capability's allow list) surfaces as a toast rather
  // than a console-only "Uncaught Promise" silence. The thrown
  // message from Tauri usually says exactly which path was denied,
  // which we forward to the user verbatim so the cause is debuggable
  // without opening DevTools.
  try {
    const assetsDir = await join(dir, 'assets')
    if (!(await exists(assetsDir))) {
      await mkdir(assetsDir, { recursive: true })
    }

    const name = `img-${Date.now()}-${randomTag()}.${ext}`
    const full = await join(assetsDir, name)
    const buf = new Uint8Array(await file.arrayBuffer())
    await writeFile(full, buf)

    return `assets/${name}`
  } catch (err) {
    console.warn('[image] save failed', { dir, err })
    void notify({
      title: '此图未能落定',
      body: `${dir} · ${(err as Error)?.message ?? '未知缘由'}`,
    })
    return null
  }
}
