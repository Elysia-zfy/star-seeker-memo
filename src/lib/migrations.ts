// localStorage schema migrations.
//
// Every `xx:*` key in localStorage is "versioned": its name ends in
// `:v1`, `:v2`, … so a future shape change can ship as a new version
// without silently corrupting old data. This file is the place where
// you tell the app "if you see :vN, convert it to :v(N+1)".
//
// ── When to add a migration ──────────────────────────────────────
//
//   • You changed the shape of data behind an xx:*:vN key
//     (added/removed/renamed a field, changed a value's type, etc.)
//   • …AND the change is not backward-compatible — a parser written
//     for the new shape would crash or silently drop fields when fed
//     the old shape.
//
// ── When you DON'T need a migration ──────────────────────────────
//
//   • Per-note .md file shape changes — those are handled lazily on
//     read in storage.ts fileToNote(). Inline-on-read migration is
//     fine for per-record formats because there are bounded records
//     to convert and they're written back in the new shape on the
//     next save.
//   • Brand-new keys with no predecessor — just use them.
//   • Pure UI / styling changes — no persisted shape involved.
//
// ── How to add one ───────────────────────────────────────────────
//
//   1. Bump the version suffix in the consumer. e.g. notes.ts has
//        const LS_KEY = 'xx:notes:v1'
//      change it to
//        const LS_KEY = 'xx:notes:v2'
//   2. Append a Migration to MIGRATIONS below describing how to turn
//      the old payload string into the new one.
//   3. Done. The migration runs once at boot on each user's machine,
//      writes the new key, and removes the old one. It's idempotent
//      — safe to keep shipping even after most users have migrated.
//
// Order matters: migrations run top-to-bottom, so if a single key
// chains across multiple versions (v1→v2→v3), list the v1→v2 entry
// above the v2→v3 entry. The v1→v2 transform writes v2 first; the
// v2→v3 entry then finds v2 ready to consume.
//
// ── Why a precedent that "bump = throw away data" is dangerous ──
//
// xx:shortcuts:v1 → :v2 was once handled by just renaming the key
// and re-seeding defaults. That was OK because shortcuts is a tiny
// settings blob the user can re-enter in 30 seconds. The same trick
// applied to xx:notes:v1 would erase every note the user ever wrote
// (they'd still exist in localStorage under the old key, but no code
// would read them). Use this file instead.

export interface Migration {
  /** localStorage key holding the OLD payload. */
  from: string
  /** localStorage key the NEW payload should live under. */
  to: string
  /** Short human-readable summary — shown in the boot log when this
   *  migration fires. Helps debugging "where did my data go?". */
  description: string
  /** Receives the raw string from `localStorage.getItem(from)`. Return
   *  the raw string to write under `to`. Throw to abort JUST this
   *  migration — the old key is left untouched so the user can recover
   *  by hand, and subsequent migrations still run. */
  transform: (rawOld: string) => string
}

const MIGRATIONS: Migration[] = [
  // No active migrations — every xx:* key is at its latest version.
  //
  // Add new entries here. Skeleton (copy + adapt):
  //
  //   {
  //     from: 'xx:notes:v1',
  //     to:   'xx:notes:v2',
  //     description: 'add per-note color field, default amber',
  //     transform: (raw) => {
  //       const notes = JSON.parse(raw) as Array<Record<string, unknown>>
  //       const next = notes.map((n) => ({ color: 'amber', ...n }))
  //       return JSON.stringify(next)
  //     },
  //   },
]

/**
 * Run any pending schema migrations against localStorage.
 *
 * Must be called AFTER initPortableStorage() (which hydrates
 * localStorage from xx-settings.json on Tauri) and BEFORE Pinia
 * stores are constructed (they read xx:* synchronously in their
 * setup functions, so the new keys must exist by then).
 *
 * Synchronous on purpose: localStorage IS sync, and we want this to
 * complete before `createApp()` returns control to Vue.
 */
export function runMigrations(): void {
  runMigrationsList(MIGRATIONS)
}

/**
 * Lower-level entry point that takes the migration list explicitly.
 * Exported so unit tests can drive it with fixture migrations without
 * mutating the production MIGRATIONS array.
 *
 * Each migration is idempotent and quietly skips when:
 *   • the `from` key is absent (already migrated, or never existed)
 *   • the `to` key already exists (a previous boot finished the work)
 *
 * Failures are logged but never thrown — a bad migration must not
 * brick the app. The user falls back to defaults for that setting
 * until a fix ships; their old payload is left in place under the
 * old key so it can be recovered by editing xx-settings.json.
 */
export function runMigrationsList(migrations: readonly Migration[]): void {
  if (migrations.length === 0) return
  for (const m of migrations) {
    try {
      const old = localStorage.getItem(m.from)
      if (old === null) continue                  // nothing to migrate
      if (localStorage.getItem(m.to) !== null) {
        // Target already populated — either a prior boot finished the
        // work and the old key lingered, or someone hand-edited. Clean
        // up the stale source so we don't keep noticing it on every
        // future boot.
        localStorage.removeItem(m.from)
        continue
      }
      const next = m.transform(old)
      localStorage.setItem(m.to, next)
      localStorage.removeItem(m.from)
      // portableStorage.installMirror() picks up these setItem /
      // removeItem calls and schedules a debounced snapshot to
      // xx-settings.json. No explicit save needed.
      console.info('[migrate]', m.from, '→', m.to, '·', m.description)
    } catch (err) {
      console.warn('[migrate] failed:', m.from, '→', m.to, err)
      // Old key stays untouched. User sees defaults for this setting
      // until we ship a fix; their data isn't lost.
    }
  }
}
