// Regression coverage for the recent frontmatter rewrite. The original
// bug: `formatValue` escaped `"` as `\"` on write but `coerce` never
// unescaped on read, so titles containing quotes accumulated backslashes
// each save. Newlines in values silently broke the YAML block.
//
// These tests pin down round-trip safety for every category of "scary"
// string we know about.

import { describe, expect, it } from 'vitest'
import { parseFile, serializeFile, type Frontmatter } from './frontmatter'

function roundTrip(meta: Frontmatter, body = 'hello world') {
  const text = serializeFile(meta, body)
  const parsed = parseFile(text)
  return parsed
}

describe('frontmatter', () => {
  describe('round-trip', () => {
    it('preserves plain strings', () => {
      const out = roundTrip({ title: '简单标题' })
      expect(out.meta.title).toBe('简单标题')
    })

    it('preserves strings with embedded double quotes', () => {
      const out = roundTrip({ title: 'say "hi" please' })
      expect(out.meta.title).toBe('say "hi" please')
    })

    it('preserves strings with backslashes', () => {
      const out = roundTrip({ title: 'C:\\Users\\Elysia' })
      expect(out.meta.title).toBe('C:\\Users\\Elysia')
    })

    it('preserves strings with newlines', () => {
      // The old parser would treat the newline as a new YAML row and
      // either drop the rest of the title or assign it to a phantom key.
      const out = roundTrip({ title: 'line one\nline two' })
      expect(out.meta.title).toBe('line one\nline two')
    })

    it('preserves strings starting with colon (would otherwise look like a key)', () => {
      const out = roundTrip({ title: ': curious' })
      expect(out.meta.title).toBe(': curious')
    })

    it('preserves strings starting with #', () => {
      const out = roundTrip({ title: '#hashtag' })
      expect(out.meta.title).toBe('#hashtag')
    })

    it('preserves leading + trailing whitespace', () => {
      const out = roundTrip({ title: '  spaced  ' })
      expect(out.meta.title).toBe('  spaced  ')
    })

    it('preserves empty strings', () => {
      const out = roundTrip({ title: '' })
      expect(out.meta.title).toBe('')
    })

    it('preserves booleans', () => {
      const out = roundTrip({ pinned: true, archived: false })
      expect(out.meta.pinned).toBe(true)
      expect(out.meta.archived).toBe(false)
    })

    it('preserves numbers (int and float)', () => {
      const out = roundTrip({ count: 42, ratio: 3.14 })
      expect(out.meta.count).toBe(42)
      expect(out.meta.ratio).toBe(3.14)
    })

    it('does not accumulate backslashes across multiple saves', () => {
      // Re-serialize and re-parse three times; the title should be
      // bit-for-bit identical at the end. This is the exact failure
      // mode the old code had — each save added a `\` before each `"`.
      let meta: Frontmatter = { title: 'say "hi" please' }
      for (let i = 0; i < 3; i++) meta = roundTrip(meta).meta
      expect(meta.title).toBe('say "hi" please')
    })

    it('preserves the body verbatim', () => {
      const body = '# heading\n\nsome **markdown** with `code` and 中文.'
      const out = roundTrip({ title: 'a' }, body)
      expect(out.body).toBe(body)
    })
  })

  describe('parseFile edge cases', () => {
    it('returns the whole text as body when there is no frontmatter', () => {
      const text = 'no frontmatter here\n# Just markdown'
      const out = parseFile(text)
      expect(out.meta).toEqual({})
      expect(out.body).toBe(text)
    })

    it('returns the whole text as body when the closing --- is missing', () => {
      const text = '---\ntitle: incomplete\nno closing delimiter'
      const out = parseFile(text)
      expect(out.meta).toEqual({})
      expect(out.body).toBe(text)
    })

    it('skips frontmatter lines without colons', () => {
      const text = '---\ntitle: ok\nstray line with no colon\n---\nbody'
      const out = parseFile(text)
      expect(out.meta.title).toBe('ok')
      expect(out.body).toBe('body')
    })

    it('handles a blank line after the closing delimiter', () => {
      const text = '---\ntitle: ok\n---\n\nbody starts after blank line'
      const out = parseFile(text)
      expect(out.body).toBe('body starts after blank line')
    })

    it('falls back gracefully on malformed quoted strings', () => {
      // Hand-edited file where the closing quote is missing — we don't
      // crash, we just return the inner text. Better partial data than
      // a thrown exception that breaks the whole load.
      const text = '---\ntitle: "broken\n---\nbody'
      const out = parseFile(text)
      // Doesn't matter exactly what we get; just don't throw.
      expect(out.body).toBe('body')
    })
  })
})
