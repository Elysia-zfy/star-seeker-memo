import { defineStore } from 'pinia'
import { ref, computed, reactive, watch } from 'vue'
import type { Mood } from '@/components/ornaments'
import { currentNotesDir, getBackend, type NoteStorage } from '@/lib/storage'
import { parseFile } from '@/lib/frontmatter'

export interface Note {
  id: string
  title: string
  body: string          // raw markdown
  tags: string[]        // multi-tag (印记); colors come from the registry below
  mood: Mood
  pinned: boolean
  archived: boolean     // hidden from main view, shows in 已封存
  createdAt: number     // epoch ms
  updatedAt: number     // epoch ms
}

// First launch ships with an empty 笺集 — no seed notes. The dashboard's
// empty-state hint guides the user to 召唤诀 / 新落一笺.

// ── Helpers ───────────────────────────────────────────────────
function makeId(): string {
  return 'n_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4)
}

function snippetOf(body: string): string {
  let inFence = false
  for (const raw of body.split('\n')) {
    const line = raw.trim()
    if (line.startsWith('```')) { inFence = !inFence; continue }
    if (inFence) continue
    if (line.length === 0) continue
    if (line.startsWith('#')) continue
    if (line.startsWith('>')) continue
    const stripped = line.replace(/^[-*+]\s+(\[.\]\s+)?/, '').trim()
    if (stripped.length === 0) continue
    return stripped.slice(0, 60)
  }
  return ''
}

function titleOf(body: string, fallback = '无题之笺'): string {
  const m = body.match(/^#\s+(.+?)\s*$/m)
  return m?.[1]?.trim() || fallback
}

function wordCountOf(body: string): number {
  const stripped = body
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`]*`/g, '')
    .replace(/[#>*_\-\[\]\(\)!|]/g, '')
  const cjk = stripped.match(/[一-鿿]/g)?.length ?? 0
  const ascii = stripped.match(/[a-zA-Z0-9]+/g)?.length ?? 0
  return cjk + ascii
}

function formatDate(ts: number): string {
  const d = new Date(ts)
  const now = new Date()
  const sameDay = d.toDateString() === now.toDateString()
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  const isYesterday = d.toDateString() === yesterday.toDateString()

  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  if (sameDay) return `今日 ${hh}:${mm}`
  if (isYesterday) return `昨日`
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

// ── Store ─────────────────────────────────────────────────────
export const useNotesStore = defineStore('notes', () => {
  const notes = ref<Note[]>([])
  const activeId = ref<string>('')
  const ready = ref(false)
  // The active backend's directory. Reactive so consumers (e.g.
  // useMarkdown's asset:// base) can `watch()` it and re-resolve after
  // the user picks a new 归藏之处. `null` in browser preview.
  const notesDir = ref<string | null>(null)
  let backend: NoteStorage | null = null
  // Track ids modified since the last write so we only fsync what changed.
  // reactive() so the save-state indicator in status bars updates live —
  // Vue 3 proxies Set mutations (add/delete/clear/size) for tracking.
  const dirty = reactive(new Set<string>())
  function hasUnsaved(id: string | undefined): boolean {
    return !!id && dirty.has(id)
  }

  const active = computed<Note | undefined>(() =>
    notes.value.find((n) => n.id === activeId.value) ?? notes.value[0]
  )

  const sorted = computed<Note[]>(() =>
    [...notes.value].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
      return b.updatedAt - a.updatedAt
    })
  )

  // ── Bootstrap: load from disk; first launch starts empty ──
  async function init() {
    backend = await getBackend()
    notesDir.value = await currentNotesDir()
    notes.value = await backend.loadAll()
    activeId.value = notes.value[0]?.id ?? ''
    // Fold every tag actually used by notes into the registry — covers
    // both first-run (seeds) and migration of older user data that has
    // tags we never seeded.
    const next = new Set(knownTags.value)
    for (const n of notes.value) for (const t of n.tags) next.add(t)
    if (next.size !== knownTags.value.size) knownTags.value = next
    ready.value = true
  }

  /** Re-load all notes from disk (after the user picks a new dir).
   *  Also unions the new notes' tags into the known-tag registry so any
   *  tags present in the new directory are immediately visible everywhere
   *  (same logic as init()). */
  async function reload() {
    if (!backend) return
    // The backend's dir may have changed (migrateBackend / rebindBackend);
    // refresh our reactive copy so useMarkdown's imageBase re-resolves.
    notesDir.value = await currentNotesDir()
    const loaded = await backend.loadAll()
    notes.value = loaded
    activeId.value = loaded[0]?.id ?? ''
    // Union tags from the freshly loaded notes into the registry so the
    // tag sidebar and popovers reflect the new directory's tag namespace.
    const next = new Set(knownTags.value)
    for (const n of loaded) for (const t of n.tags) next.add(t)
    if (next.size !== knownTags.value.size) knownTags.value = next
  }

  /** Reconcile in-memory state with disk. Used when the window regains
   *  focus — picks up external deletes / edits / adds without clobbering
   *  any unsaved typing (skipped if dirty has pending writes). */
  async function syncFromDisk() {
    if (!backend) return
    if (dirty.size > 0) return // user has unsaved edits — let the watcher flush first
    const loaded = await backend.loadAll()
    const diskIds = new Set(loaded.map((n) => n.id))
    // Remove notes that vanished from disk.
    notes.value = notes.value.filter((n) => diskIds.has(n.id))
    // Update notes whose disk version is newer; add notes that appeared.
    for (const onDisk of loaded) {
      const i = notes.value.findIndex((n) => n.id === onDisk.id)
      if (i === -1) {
        notes.value.push(onDisk)
      } else if (onDisk.updatedAt > notes.value[i].updatedAt) {
        notes.value[i] = onDisk
      }
    }
    // If the active note disappeared, fall back to the first surviving one.
    if (!notes.value.find((n) => n.id === activeId.value)) {
      activeId.value = notes.value[0]?.id ?? ''
    }
  }

  // ── Mutations ──
  function open(id: string) {
    activeId.value = id
  }

  function create(): Note {
    const now = Date.now()
    const note: Note = {
      id: makeId(),
      title: '无题之笺',
      body: '# 无题之笺\n\n',
      tags: ['灵感'],
      mood: 'star',
      pinned: false,
      archived: false,
      createdAt: now,
      updatedAt: now,
    }
    notes.value = [note, ...notes.value]
    activeId.value = note.id
    dirty.add(note.id)
    return note
  }

  /** Import a `.md` opened via "Open with 寻星笺" into 归藏之处.
   *
   *  `srcPath` is only used to derive a fallback title (from the
   *  filename) and is NOT where we write — the imported copy lands in
   *  the current 归藏之处 as a fresh note, leaving the original file
   *  untouched. `content` is the raw file text (read by Rust, so the
   *  source can live anywhere on disk).
   *
   *  If the content carries our own frontmatter `id` and a note with
   *  that id is already loaded (i.e. the file already lives in 归藏之处,
   *  or was a previously-exported note), we just open the existing one
   *  instead of creating a duplicate.
   *
   *  Returns the id of the note to open, or null on failure. The new
   *  note is persisted immediately so it survives even if the user
   *  closes the window without touching it. */
  async function importMarkdown(srcPath: string, content: string): Promise<string | null> {
    if (!backend) return null
    const { meta, body } = parseFile(content)
    const hasFrontmatter = Object.keys(meta).length > 0

    // Already one of ours? Open it, don't duplicate.
    if (meta.id) {
      const existing = notes.value.find((n) => n.id === String(meta.id))
      if (existing) {
        activeId.value = existing.id
        return existing.id
      }
    }

    const now = Date.now()
    const filename = srcPath.split(/[/\\]/).pop()?.replace(/\.md$/i, '') ?? ''

    // Title: frontmatter wins, else the first heading, else the filename.
    const rawBody = hasFrontmatter ? body : content
    let title = ''
    if (meta.title) title = String(meta.title)
    else title = rawBody.match(/^#\s+(.+?)\s*$/m)?.[1]?.trim() || filename || '无题之笺'

    // Tags: comma-joined frontmatter list, else the default 灵感.
    let tags: string[] = ['灵感']
    if (typeof meta.tags === 'string' && meta.tags.length > 0) {
      const parsed = String(meta.tags).split(',').map((s) => s.trim()).filter(Boolean)
      if (parsed.length > 0) tags = parsed
    }

    // Guarantee a leading heading so the live title-from-body derivation
    // (updateBody → titleOf) stays consistent after import.
    let finalBody = rawBody
    if (!/^#\s+/m.test(finalBody)) {
      finalBody = `# ${title}\n\n${finalBody}`
    }

    const note: Note = {
      id: makeId(), // always a fresh id — an import is a copy, not a move
      title,
      body: finalBody,
      tags,
      mood: (meta.mood as Mood) ?? 'star',
      pinned: Boolean(meta.pinned ?? false),
      archived: Boolean(meta.archived ?? false),
      createdAt: Number(meta.createdAt ?? now),
      updatedAt: now,
    }
    notes.value = [note, ...notes.value]
    activeId.value = note.id
    dirty.add(note.id)

    // Fold any imported tags into the registry so they show in the sidebar.
    const nextTags = new Set(knownTags.value)
    for (const t of tags) nextTags.add(t)
    if (nextTags.size !== knownTags.value.size) knownTags.value = nextTags

    // Persist the copy into 归藏之处 right away. Swallow flush failure
    // here — the note is in memory and will retry on the next save; we
    // still want to return the id so the editor opens.
    try { await flushNow() } catch (err) { console.warn('[notes] import flush failed', err) }

    return note.id
  }

  // ── Tag registry ──
  // Seed colors for the well-known names; everything else picks the
  // next slot from this rotation so new tags get a stable, distinct hue.
  const TAG_SEED_COLORS: Record<string, string> = {
    灵感: 'var(--xx-mauve)',
    读书: 'var(--xx-star)',
    写作: 'var(--xx-amber)',
    书信: 'var(--xx-rose)',
    生活: 'var(--xx-amber)',
    梦:   'var(--xx-mauve)',
  }
  const SEED_ORDER = Object.keys(TAG_SEED_COLORS)
  const ROTATION = [
    'var(--xx-mauve)',
    'var(--xx-star)',
    'var(--xx-amber)',
    'var(--xx-rose)',
  ]

  // User-set per-tag color overrides — persisted alongside knownTags.
  const TAG_COLOR_KEY = 'xx:tag-colors:v1'
  const tagColorOverrides = ref<Record<string, string>>(loadTagColors())

  function loadTagColors(): Record<string, string> {
    try {
      const raw = localStorage.getItem(TAG_COLOR_KEY)
      if (raw) return JSON.parse(raw) ?? {}
    } catch {}
    return {}
  }

  watch(tagColorOverrides, (m) => {
    try { localStorage.setItem(TAG_COLOR_KEY, JSON.stringify(m)) } catch {}
  }, { deep: true, immediate: true })

  function tagColor(name: string): string {
    if (tagColorOverrides.value[name]) return tagColorOverrides.value[name]
    if (TAG_SEED_COLORS[name]) return TAG_SEED_COLORS[name]
    // Stable hash → rotation slot.
    let h = 0
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0
    return ROTATION[Math.abs(h) % ROTATION.length]
  }

  function setTagColor(name: string, color: string) {
    tagColorOverrides.value = { ...tagColorOverrides.value, [name]: color }
  }

  // Persistent registry of "every tag that exists" — so a tag created via
  // 新刻一印 doesn't vanish when the user un-checks it from the only note
  // using it. Stored separately from notes because it represents the
  // editable namespace, not just "tags currently in use".
  //
  // Persistence: localStorage (works in both browser preview + Tauri's
  // webview). Migration: on init we union with all tags actually used
  // by notes, so existing data flows in seamlessly.
  const KNOWN_TAGS_KEY = 'xx:known-tags:v1'
  const knownTags = ref<Set<string>>(loadKnownTags())

  function loadKnownTags(): Set<string> {
    try {
      const raw = localStorage.getItem(KNOWN_TAGS_KEY)
      if (raw) {
        const arr = JSON.parse(raw)
        if (Array.isArray(arr)) return new Set(arr.filter((x) => typeof x === 'string'))
      }
    } catch { /* fall through */ }
    return new Set(SEED_ORDER) // first run — pre-populate with seeds
  }

  function saveKnownTags(s: Set<string>) {
    try { localStorage.setItem(KNOWN_TAGS_KEY, JSON.stringify([...s])) } catch {}
  }

  watch(knownTags, (s) => saveKnownTags(s), { deep: true, immediate: true })

  /** All tags in the registry, with usage counts from current notes.
   *  Order: seeded names in declared order first, then user-created
   *  names alphabetically. Empty count is fine — popover still shows them. */
  const allTags = computed(() => {
    const counts = new Map<string, number>()
    for (const t of knownTags.value) counts.set(t, 0)
    for (const n of notes.value) {
      for (const t of n.tags) counts.set(t, (counts.get(t) ?? 0) + 1)
    }
    const known = SEED_ORDER.filter((t) => counts.has(t))
    const extras = [...counts.keys()].filter((t) => !SEED_ORDER.includes(t)).sort()
    return [...known, ...extras].map((name) => ({
      name,
      color: tagColor(name),
      count: counts.get(name) ?? 0,
    }))
  })

  function addTag(id: string, name: string) {
    const n = notes.value.find((x) => x.id === id)
    if (!n) return
    const t = name.trim()
    if (!t || n.tags.includes(t)) return
    n.tags = [...n.tags, t]
    n.updatedAt = Date.now()
    dirty.add(id)
    // Register the tag in the persistent set too, so it survives even if
    // every note that used it eventually removes it.
    if (!knownTags.value.has(t)) {
      const next = new Set(knownTags.value)
      next.add(t)
      knownTags.value = next
    }
  }

  function removeTag(id: string, name: string) {
    const n = notes.value.find((x) => x.id === id)
    if (!n) return
    if (!n.tags.includes(name)) return
    n.tags = n.tags.filter((t) => t !== name)
    n.updatedAt = Date.now()
    dirty.add(id)
  }

  function toggleTag(id: string, name: string) {
    const n = notes.value.find((x) => x.id === id)
    if (!n) return
    if (n.tags.includes(name)) removeTag(id, name)
    else addTag(id, name)
  }

  /** Add a tag to the registry without binding it to any note (for the
   *  Settings page's "+ 新刻一印" — usually you addTag(noteId, name) to
   *  apply to a specific note, but the manager just wants to surface it). */
  function registerTag(name: string) {
    const t = name.trim()
    if (!t) return
    if (knownTags.value.has(t)) return
    const next = new Set(knownTags.value)
    next.add(t)
    knownTags.value = next
  }

  /** Rename a tag everywhere — registry, every note that has it, and
   *  the color-override map. No-op if newName already exists in registry
   *  (which would mean an unintended merge). */
  function renameTag(oldName: string, newName: string): boolean {
    const next = newName.trim()
    if (!next || next === oldName) return false
    if (!knownTags.value.has(oldName)) return false
    if (knownTags.value.has(next)) return false // refuse merge collisions

    // Notes
    for (const n of notes.value) {
      if (n.tags.includes(oldName)) {
        n.tags = n.tags.map((t) => (t === oldName ? next : t))
        n.updatedAt = Date.now()
        dirty.add(n.id)
      }
    }
    // Registry
    const tags = new Set(knownTags.value)
    tags.delete(oldName)
    tags.add(next)
    knownTags.value = tags
    // Color override (carry over)
    if (tagColorOverrides.value[oldName]) {
      const colors = { ...tagColorOverrides.value }
      colors[next] = colors[oldName]
      delete colors[oldName]
      tagColorOverrides.value = colors
    }
    return true
  }

  /** Permanently delete a tag — scrub from every note + drop from registry. */
  function deleteTagGlobally(name: string) {
    for (const n of notes.value) {
      if (n.tags.includes(name)) {
        n.tags = n.tags.filter((t) => t !== name)
        n.updatedAt = Date.now()
        dirty.add(n.id)
      }
    }
    if (knownTags.value.has(name)) {
      const next = new Set(knownTags.value)
      next.delete(name)
      knownTags.value = next
    }
  }

  function updateBody(id: string, body: string) {
    const n = notes.value.find((x) => x.id === id)
    if (!n) return
    n.body = body
    n.title = titleOf(body, n.title)
    n.updatedAt = Date.now()
    dirty.add(id)
  }

  function updateTitle(id: string, title: string) {
    const n = notes.value.find((x) => x.id === id)
    if (!n) return
    n.title = title
    if (/^#\s+/.test(n.body)) {
      n.body = n.body.replace(/^#\s+.*$/m, `# ${title}`)
    } else {
      n.body = `# ${title}\n\n` + n.body
    }
    n.updatedAt = Date.now()
    dirty.add(id)
  }

  function togglePin(id: string) {
    const n = notes.value.find((x) => x.id === id)
    if (!n) return
    n.pinned = !n.pinned
    dirty.add(id)
  }

  function updateMood(id: string, mood: Mood) {
    const n = notes.value.find((x) => x.id === id)
    if (!n) return
    n.mood = mood
    n.updatedAt = Date.now()
    dirty.add(id)
  }

  function toggleArchive(id: string) {
    const n = notes.value.find((x) => x.id === id)
    if (!n) return
    n.archived = !n.archived
    // Archiving a pinned note also unpins — pinned + archived is a weird combo.
    if (n.archived) n.pinned = false
    dirty.add(id)
  }

  async function remove(id: string) {
    notes.value = notes.value.filter((n) => n.id !== id)
    if (activeId.value === id) {
      activeId.value = notes.value[0]?.id ?? ''
    }
    if (backend) await backend.remove(id)
    dirty.delete(id)
  }

  // ── Soft-delete with undo window ──
  // Hide from in-memory list but keep the .md on disk for `graceMs`.
  // Caller can call cancelSoftRemove(id) to restore. Otherwise the timer
  // fires a hard `remove()` which actually deletes the file.
  interface PendingRemove { note: Note; timer: number }
  const pending = new Map<string, PendingRemove>()

  function softRemove(id: string, graceMs = 5000): Note | null {
    const idx = notes.value.findIndex((x) => x.id === id)
    if (idx === -1) return null
    const note = notes.value[idx]
    // Snapshot + temporarily drop from the visible list
    notes.value = notes.value.filter((n) => n.id !== id)
    if (activeId.value === id) {
      activeId.value = notes.value[0]?.id ?? ''
    }
    // Schedule the hard delete
    const timer = window.setTimeout(() => {
      pending.delete(id)
      if (backend) backend.remove(id).catch((err) => console.warn('[notes] hard remove failed', err))
    }, graceMs)
    pending.set(id, { note, timer })
    return note
  }

  function cancelSoftRemove(id: string): boolean {
    const p = pending.get(id)
    if (!p) return false
    clearTimeout(p.timer)
    pending.delete(id)
    // Re-insert at the front; sorted computed will re-sort on access.
    notes.value = [p.note, ...notes.value]
    activeId.value = p.note.id
    return true
  }

  // ── Persistence ──
  // No continuous watcher / debounced writes. Saves happen explicitly via
  // flushNow() — wired into close events (route leave, window close,
  // popup close) when autoSave is on, plus Ctrl+S as the manual path.
  //
  // Failure handling: any saveOne failure leaves the id in `dirty` so
  // the next flush retries it, and the function throws — callers must
  // try/catch and surface the error to the user (toast / notify). A
  // silent console.warn here would let users lose data while believing
  // it was saved.
  async function flushNow(): Promise<void> {
    if (!backend) return
    if (dirty.size === 0) return
    const ids = [...dirty]
    // Optimistically clear — we re-add ids that fail below.
    dirty.clear()
    const failed: string[] = []
    for (const id of ids) {
      const note = notes.value.find((n) => n.id === id)
      if (!note) continue
      try {
        await backend.saveOne(note)
      } catch (err) {
        console.warn('[notes] saveOne failed', id, err)
        failed.push(id)
        dirty.add(id)
      }
    }
    try {
      await backend.saveAll(notes.value)
    } catch (err) {
      console.warn('[notes] saveAll failed', err)
      // Mark every dirty id again so the next flush retries.
      for (const id of ids) dirty.add(id)
      failed.push('__bulk__')
    }
    // Broadcast so sibling windows (the summon popup, or vice versa)
    // can reconcile their in-memory state against the new disk content.
    // Include the sender label so each window can skip its own emission —
    // Tauri 2's Event<T> no longer exposes a top-level windowLabel.
    try {
      const [{ emit }, { getCurrentWindow }] = await Promise.all([
        import('@tauri-apps/api/event'),
        import('@tauri-apps/api/window'),
      ])
      await emit('notes:disk-changed', { source: getCurrentWindow().label })
    } catch { /* not in Tauri or event unavailable — fine */ }

    if (failed.length > 0) {
      throw new Error(`归藏失败 (${failed.length} 笺)`)
    }
  }

  return {
    // state
    notes,
    activeId,
    ready,
    notesDir,
    active,
    sorted,
    // lifecycle
    init,
    reload,
    syncFromDisk,
    flushNow,
    hasUnsaved,
    // mutations
    open,
    create,
    importMarkdown,
    updateBody,
    updateTitle,
    togglePin,
    toggleArchive,
    updateMood,
    remove,
    softRemove,
    cancelSoftRemove,
    // tag registry
    allTags,
    tagColor,
    setTagColor,
    addTag,
    removeTag,
    toggleTag,
    deleteTagGlobally,
    renameTag,
    registerTag,
    // helpers
    snippetOf,
    wordCountOf,
    formatDate,
  }
})
