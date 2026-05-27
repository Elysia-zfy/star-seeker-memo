// Tests for the schema-migration runner. The production MIGRATIONS
// array is empty (every key is at its latest version), so we exercise
// the runner via the lower-level `runMigrationsList(...)` entry point
// with fixture migrations. This way the test stays meaningful even if
// real migrations come and go.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { runMigrationsList, type Migration } from './migrations'

beforeEach(() => {
  localStorage.clear()
  // Silence the boot log so test output stays readable.
  vi.spyOn(console, 'info').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

const upper: Migration = {
  from: 'xx:foo:v1',
  to:   'xx:foo:v2',
  description: 'uppercase the value',
  transform: (raw) => raw.toUpperCase(),
}

describe('runMigrationsList', () => {
  it('is a no-op when given an empty list', () => {
    localStorage.setItem('xx:foo:v1', 'hello')
    runMigrationsList([])
    expect(localStorage.getItem('xx:foo:v1')).toBe('hello') // untouched
  })

  it('migrates a present source key and removes it', () => {
    localStorage.setItem('xx:foo:v1', 'hello')
    runMigrationsList([upper])
    expect(localStorage.getItem('xx:foo:v2')).toBe('HELLO')
    expect(localStorage.getItem('xx:foo:v1')).toBeNull()
  })

  it('skips silently when the source key is absent', () => {
    runMigrationsList([upper])
    expect(localStorage.getItem('xx:foo:v2')).toBeNull()
  })

  it('cleans up a stale source when the target already exists', () => {
    // This is the "previous boot finished but didn't delete the source"
    // scenario — could happen if the user hand-edits, or if we ship a
    // bug. Either way, the second run should converge to a clean state.
    localStorage.setItem('xx:foo:v1', 'leftover')
    localStorage.setItem('xx:foo:v2', 'NEW VALUE')
    runMigrationsList([upper])
    expect(localStorage.getItem('xx:foo:v1')).toBeNull()
    expect(localStorage.getItem('xx:foo:v2')).toBe('NEW VALUE') // unchanged
  })

  it('is idempotent — running twice gives the same result', () => {
    localStorage.setItem('xx:foo:v1', 'hello')
    runMigrationsList([upper])
    const after1 = localStorage.getItem('xx:foo:v2')
    runMigrationsList([upper])
    const after2 = localStorage.getItem('xx:foo:v2')
    expect(after1).toBe('HELLO')
    expect(after2).toBe('HELLO')
  })

  it('does not throw when a transform throws — old key stays, other migrations still run', () => {
    const broken: Migration = {
      from: 'xx:bar:v1',
      to:   'xx:bar:v2',
      description: 'always fails',
      transform: () => { throw new Error('boom') },
    }
    localStorage.setItem('xx:bar:v1', 'irreplaceable')
    localStorage.setItem('xx:foo:v1', 'safe')

    expect(() => runMigrationsList([broken, upper])).not.toThrow()
    // Failed migration: source preserved so user can recover by hand.
    expect(localStorage.getItem('xx:bar:v1')).toBe('irreplaceable')
    expect(localStorage.getItem('xx:bar:v2')).toBeNull()
    // Independent migration still completed.
    expect(localStorage.getItem('xx:foo:v2')).toBe('SAFE')
  })

  it('runs migrations in order so chained versions converge to the latest', () => {
    // v1 → v2 → v3: only the v3 value should survive at the end.
    const v1to2: Migration = {
      from: 'xx:chain:v1', to: 'xx:chain:v2',
      description: 'pad with -v2',
      transform: (raw) => `${raw}-v2`,
    }
    const v2to3: Migration = {
      from: 'xx:chain:v2', to: 'xx:chain:v3',
      description: 'pad with -v3',
      transform: (raw) => `${raw}-v3`,
    }
    localStorage.setItem('xx:chain:v1', 'start')
    runMigrationsList([v1to2, v2to3])

    expect(localStorage.getItem('xx:chain:v1')).toBeNull()
    expect(localStorage.getItem('xx:chain:v2')).toBeNull()
    expect(localStorage.getItem('xx:chain:v3')).toBe('start-v2-v3')
  })
})
