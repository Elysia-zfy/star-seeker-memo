// Storage backends for notes.
//
// Two implementations behind a common `NoteStorage` interface:
//   - LocalStorageBackend: used in the browser preview (everything stays
//     in localStorage; same shape as the prototype phase).
//   - TauriFsBackend: per-note .md files inside 归藏之处, with YAML
//     frontmatter for metadata. The user can pick the folder; default is
//     `appConfigDir/笺集/`.
//
// Browser preview gracefully falls back to LocalStorage; in the Tauri
// shell we pick FsBackend automatically on boot.

import type { Note } from '@/stores/notes'
import { isTauri } from '@/composables/useIsTauri'
import { parseFile, serializeFile } from '@/lib/frontmatter'

export interface NoteStorage {
  /** Read all notes from this backend. */
  loadAll(): Promise<Note[]>
  /** Write a single note (create or update). */
  saveOne(note: Note): Promise<void>
  /** Delete a note by id. */
  remove(id: string): Promise<void>
  /** Bulk-replace storage with the provided notes (used for migration). */
  saveAll(notes: Note[]): Promise<void>
  /** Human-readable display of where this backend stores things. */
  describe(): Promise<string>
}

// ── localStorage (web preview) ─────────────────────────────────
const LS_KEY = 'xx:notes:v1'

export class LocalStorageBackend implements NoteStorage {
  async loadAll(): Promise<Note[]> {
    try {
      const raw = localStorage.getItem(LS_KEY)
      if (!raw) return []
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? (parsed as Note[]) : []
    } catch {
      return []
    }
  }

  async saveOne(_note: Note): Promise<void> {
    // localStorage is whole-blob; saveAll handles persistence. saveOne is
    // a no-op here — caller still re-emits a saveAll via watcher.
  }

  async saveAll(notes: Note[]): Promise<void> {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(notes))
    } catch {
      /* quota or private mode — silently ignore */
    }
  }

  async remove(_id: string): Promise<void> {
    /* handled by saveAll */
  }

  async describe(): Promise<string> {
    return 'localStorage'
  }
}

// ── Tauri fs (.md files) ───────────────────────────────────────

// Lazy-imported so the browser bundle doesn't try to resolve Tauri APIs.
async function tauri() {
  const [fs, path] = await Promise.all([
    import('@tauri-apps/plugin-fs'),
    import('@tauri-apps/api/path'),
  ])
  return { fs, path }
}

function noteToFile(note: Note): string {
  const meta = {
    id: note.id,
    title: note.title,
    // Comma-joined list — readable in any editor + parses cleanly.
    tags: note.tags.join(', '),
    mood: note.mood,
    pinned: note.pinned,
    archived: note.archived,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
  }
  return serializeFile(meta, note.body)
}

function fileToNote(text: string, fallbackId: string): Note | null {
  const { meta, body } = parseFile(text)
  if (!meta.id) return null
  // Migration: pre-multi-tag .md files have `tag: foo` (singular) and an
  // accompanying `tagColor`. Map to a single-element tags array.
  let tags: string[]
  if (typeof meta.tags === 'string' && meta.tags.length > 0) {
    tags = String(meta.tags).split(',').map((s) => s.trim()).filter(Boolean)
  } else if (typeof meta.tag === 'string' && meta.tag.length > 0) {
    tags = [String(meta.tag).trim()]
  } else {
    tags = ['灵感']
  }
  return {
    id: String(meta.id ?? fallbackId),
    title: String(meta.title ?? '无题之笺'),
    body,
    tags,
    mood: (meta.mood as Note['mood']) ?? 'star',
    pinned: Boolean(meta.pinned ?? false),
    archived: Boolean(meta.archived ?? false),
    createdAt: Number(meta.createdAt ?? Date.now()),
    updatedAt: Number(meta.updatedAt ?? Date.now()),
  }
}

// Reserved/illegal filesystem characters on Windows + macOS combined.
// We replace these with underscore so a title is safe to use as a name.
const ILLEGAL_FS_CHARS = /[\\/:*?"<>|\x00-\x1f]/g

function sanitizeTitle(title: string): string {
  return title
    .replace(ILLEGAL_FS_CHARS, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+|\.+$/g, '') // no leading/trailing dots — Windows hates them
    .slice(0, 80) // cap length so the .md filename stays reasonable
}

export class TauriFsBackend implements NoteStorage {
  // Tracks which file currently holds each note id, so a title change
  // can rename (write new → delete old) rather than leak old files.
  private fileById = new Map<string, string>()

  constructor(private dir: string) {}

  /** Re-point this backend at a different folder (for picker changes).
   *  Clears the filename cache — it'll be repopulated on next loadAll. */
  setDir(dir: string) {
    this.dir = dir
    this.fileById.clear()
  }

  getDir(): string {
    return this.dir
  }

  async ensureDir(): Promise<void> {
    const { fs } = await tauri()
    const exists = await fs.exists(this.dir)
    if (!exists) await fs.mkdir(this.dir, { recursive: true })
  }

  async loadAll(): Promise<Note[]> {
    const { fs, path } = await tauri()
    await this.ensureDir()
    const entries = await fs.readDir(this.dir)
    const notes: Note[] = []
    this.fileById.clear()
    for (const entry of entries) {
      if (!entry.isFile) continue
      if (!entry.name.endsWith('.md')) continue
      const full = await path.join(this.dir, entry.name)
      try {
        const text = await fs.readTextFile(full)
        const fallbackId = entry.name.replace(/\.md$/, '')
        const note = fileToNote(text, fallbackId)
        if (note) {
          notes.push(note)
          this.fileById.set(note.id, entry.name)
        }
      } catch (err) {
        console.warn('[storage] failed to read', full, err)
      }
    }
    return notes
  }

  /** Pick a filesystem-safe filename derived from the note's title.
   *  Collisions (another note already owns this filename) get an id-
   *  suffix so each note keeps a stable file.
   *
   *  Two layers of collision check:
   *    1. THIS backend's in-memory fileById map — catches collisions
   *       between notes loaded in the same window.
   *    2. The actual filesystem — catches collisions with notes written
   *       by SIBLING windows (e.g. multiple summon popups created in
   *       quick succession, each with its own backend instance, each
   *       starting an empty fileById). Without (2), every popup that
   *       holds an untitled note tries to write "无题之笺.md" and they
   *       silently overwrite each other; only the last writer's note
   *       survives. The user reports this as "I opened 5 popups, closed
   *       them all, only 1 ended up in the dashboard."
   */
  private async computeFileName(note: Note): Promise<string> {
    const base = sanitizeTitle(note.title) || note.id
    const candidate = `${base}.md`
    const suffix = () => `${base}-${note.id.slice(2, 8)}.md`

    // Layer 1: our own in-memory map.
    for (const [otherId, otherName] of this.fileById) {
      if (otherId === note.id) continue
      if (otherName === candidate) return suffix()
    }

    // Layer 2: the actual filesystem. If a file with our candidate name
    // exists and belongs to a different note id, suffix to avoid clobber.
    try {
      const { fs, path } = await tauri()
      const candidatePath = await path.join(this.dir, candidate)
      if (await fs.exists(candidatePath)) {
        const text = await fs.readTextFile(candidatePath)
        const { meta } = parseFile(text)
        const diskId = String(meta.id ?? '')
        if (diskId && diskId !== note.id) return suffix()
      }
    } catch {
      // fs probe failed — fall through with the bare candidate. Better
      // to attempt the write than to suffix-spam if I/O is briefly down.
    }
    return candidate
  }

  async saveOne(note: Note): Promise<void> {
    const { fs, path } = await tauri()
    await this.ensureDir()

    // Concurrent-edit guard: if another window (or an external editor /
    // sync tool) has written a NEWER version of this note's file, refuse
    // to overwrite. Caller sees an exception and surfaces a toast; the
    // in-memory dirty bit stays set so the user can decide whether to
    // retry. This is the cheapest safe option short of true CRDT — it
    // prevents the worst outcome (silent data loss) while leaving
    // resolution to the human.
    const existingName = this.fileById.get(note.id)
    if (existingName) {
      const existingPath = await path.join(this.dir, existingName)
      try {
        if (await fs.exists(existingPath)) {
          const text = await fs.readTextFile(existingPath)
          const onDisk = fileToNote(text, note.id)
          if (onDisk && onDisk.updatedAt > note.updatedAt) {
            const err = new Error(
              `归藏冲突：「${note.title}」已被外部更动`
            )
            ;(err as Error & { code?: string }).code = 'CONFLICT'
            throw err
          }
        }
      } catch (err) {
        // Re-throw our own conflict; swallow read failures (better to
        // risk overwriting an unreadable file than to refuse to save
        // the user's work over a transient I/O blip).
        if ((err as Error & { code?: string })?.code === 'CONFLICT') throw err
      }
    }

    const newName = await this.computeFileName(note)
    const newPath = await path.join(this.dir, newName)

    // Write the new file first so the data is durable before we touch
    // the old one. If the user just renamed, we still need to clean up
    // the stale file at the previous name.
    await fs.writeTextFile(newPath, noteToFile(note))

    const oldName = this.fileById.get(note.id)
    if (oldName && oldName !== newName) {
      try {
        const oldPath = await path.join(this.dir, oldName)
        await fs.remove(oldPath)
      } catch {
        /* old file already gone — fine */
      }
    }
    this.fileById.set(note.id, newName)
  }

  async saveAll(notes: Note[]): Promise<void> {
    await this.ensureDir()
    // Write sequentially so the filename-collision check in
    // computeFileName sees the previous writes' bookkeeping.
    for (const n of notes) await this.saveOne(n)
  }

  /** Re-point at `newDir`, write `notes` there, then remove the .md files
   *  that lived in the old dir. Order matters: durable write first, then
   *  cleanup — if cleanup throws, the data is still safe at the new path. */
  async migrateTo(newDir: string, notes: Note[]): Promise<void> {
    const oldDir = this.dir
    const oldNames = new Map(this.fileById)
    if (oldDir === newDir) {
      // Same path — just re-save in place; nothing to clean up.
      await this.saveAll(notes)
      return
    }
    this.setDir(newDir)
    await this.saveAll(notes)
    const { fs, path } = await tauri()
    for (const name of oldNames.values()) {
      try {
        const full = await path.join(oldDir, name)
        await fs.remove(full)
      } catch {
        /* file already gone — fine */
      }
    }
  }

  async remove(id: string): Promise<void> {
    const { fs, path } = await tauri()
    const name = this.fileById.get(id) ?? `${id}.md`
    try {
      const full = await path.join(this.dir, name)
      await fs.remove(full)
    } catch {
      /* already gone — fine */
    }
    this.fileById.delete(id)
  }

  async describe(): Promise<string> {
    return this.dir
  }
}

// ── Backend factory ────────────────────────────────────────────
// Picks Tauri fs when available; otherwise localStorage.

let _backend: NoteStorage | null = null

export async function getBackend(): Promise<NoteStorage> {
  if (_backend) return _backend
  if (isTauri()) {
    const { path } = await tauri()
    // loadStoredPath() is synchronous — portableStorage.hydrate() already
    // restored this key from disk before app mount (see main.ts).
    const dir = loadStoredPath() ?? (await defaultNoteDir(path))
    _backend = new TauriFsBackend(dir)
  } else {
    _backend = new LocalStorageBackend()
  }
  return _backend
}

/** Force a new directory (called by the path picker). Mutates the same
 *  backend instance so any cached references (e.g. inside the notes
 *  store) automatically see the new path. */
export async function rebindBackend(newDir: string): Promise<NoteStorage> {
  if (!isTauri()) return getBackend()
  const backend = await getBackend()
  if (backend instanceof TauriFsBackend) {
    backend.setDir(newDir)
  }
  saveStoredPath(newDir)
  return backend
}

/** Move user's notes from the current dir to `newDir` — writes everything
 *  to the new location, then removes the originals. Persists the new
 *  dir to settings. Falls back to plain rebind in browser preview. */
export async function migrateBackend(
  newDir: string,
  notes: Note[]
): Promise<NoteStorage> {
  if (!isTauri()) return getBackend()
  const backend = await getBackend()
  if (backend instanceof TauriFsBackend) {
    await backend.migrateTo(newDir, notes)
  }
  saveStoredPath(newDir)
  return backend
}

async function defaultNoteDir(
  path: typeof import('@tauri-apps/api/path')
): Promise<string> {
  const base = await path.appConfigDir()
  return path.join(base, '笺集')
}

// ── Path persistence (where the user picked their notes folder) ──
// Stored as an xx:* localStorage key so portableStorage.ts mirrors it
// to xx-settings.json automatically — no second Tauri store instance.
//
// Why localStorage instead of a separate Tauri store?
//   portableStorage and this module previously both opened the same
//   xx-settings.json file via tauri-plugin-store. Because each instance
//   keeps its own in-memory cache, autoSave caused each to overwrite the
//   file with ITS view — so portableStorage.persist() would erase the
//   notesDir key and vice-versa. On the next restart loadStoredPath()
//   found nothing and silently fell back to the default (old) directory.
//
//   By storing the path as xx:notes-dir:v1 in localStorage we get:
//   • portableStorage.installMirror() detects the xx:* write and
//     schedules a debounced persist() that snapshots ALL xx:* keys (no
//     race between two store instances).
//   • portableStorage.hydrate() runs pre-mount (main.ts awaits it before
//     createApp), so loadStoredPath() reads from localStorage synchronously
//     — guaranteed to be up to date before getBackend() is first called.
const PATH_LS_KEY = 'xx:notes-dir:v1'

function loadStoredPath(): string | null {
  try {
    return localStorage.getItem(PATH_LS_KEY) || null
  } catch {
    return null
  }
}

function saveStoredPath(dir: string): void {
  try {
    localStorage.setItem(PATH_LS_KEY, dir)
    // portableStorage.installMirror() will detect this xx:* write and
    // persist it to xx-settings.json via its debounced snapshot.
  } catch (err) {
    console.warn('[storage] failed to save notes dir', err)
  }
}

/** Exposed so the Settings view can read+show the current path. */
export async function currentNotesDir(): Promise<string | null> {
  const backend = await getBackend()
  if (backend instanceof TauriFsBackend) return backend.getDir()
  return null
}
