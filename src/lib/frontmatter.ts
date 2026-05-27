// Tiny YAML-ish frontmatter handler tailored to 寻星笺's note files.
// We only emit / parse flat scalar key:value pairs (strings, numbers,
// booleans). Good enough for our note metadata and avoids pulling in
// js-yaml just for this.
//
// String encoding contract:
//   • Values that contain ':', '#', '"', '\\', '\n', or leading/trailing
//     whitespace are written as a JSON-stringified literal (`"…"`).
//     JSON is a strict subset of YAML's double-quoted scalar, so the
//     output is also valid YAML if a real parser ever reads it.
//   • Plain strings (no special chars) are written bare.
//   • On parse, any value that starts AND ends with `"` is JSON.parsed
//     back to a string — `"foo \"bar\" baz"` round-trips correctly.
//
// Earlier versions escaped `"` as `\"` on write but never unescaped on
// read, so titles containing quotes accumulated backslashes each save.
// Newlines in titles broke frontmatter entirely (the parser is line-
// based). Both fixed by going through JSON.

const DELIM = '---'

export interface Frontmatter {
  [key: string]: string | number | boolean
}

export function parseFile(text: string): { meta: Frontmatter; body: string } {
  if (!text.startsWith(DELIM)) {
    return { meta: {}, body: text }
  }
  const lines = text.split('\n')
  // First line is the opening ---. Find the closing one.
  let endIdx = -1
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === DELIM) {
      endIdx = i
      break
    }
  }
  if (endIdx === -1) return { meta: {}, body: text }

  const meta: Frontmatter = {}
  for (let i = 1; i < endIdx; i++) {
    const line = lines[i]
    const colon = line.indexOf(':')
    if (colon === -1) continue
    const key = line.slice(0, colon).trim()
    const raw = line.slice(colon + 1).trim()
    meta[key] = decodeValue(raw)
  }

  // Body starts after the closing --- (and a possible blank line)
  let bodyStart = endIdx + 1
  if (lines[bodyStart] === '') bodyStart++
  const body = lines.slice(bodyStart).join('\n')
  return { meta, body }
}

export function serializeFile(meta: Frontmatter, body: string): string {
  const lines: string[] = [DELIM]
  for (const key of Object.keys(meta)) {
    const value = meta[key]
    lines.push(`${key}: ${encodeValue(value)}`)
  }
  lines.push(DELIM)
  lines.push('')
  lines.push(body)
  return lines.join('\n')
}

/** Pattern of strings that MUST be quoted to round-trip safely.
 *  Anything outside this set is emitted bare. */
const NEEDS_QUOTE = /[:#"\\\n\r]|^\s|\s$/

function encodeValue(value: string | number | boolean): string {
  if (typeof value === 'string') {
    // Empty string also needs quoting (or it'd parse back as the
    // sentinel "empty value" which our decoder treats as '').
    if (value === '' || NEEDS_QUOTE.test(value)) {
      // JSON.stringify gives us a valid double-quoted YAML scalar:
      // backslash, quote, and control chars all properly escaped.
      return JSON.stringify(value)
    }
    return value
  }
  return String(value)
}

function decodeValue(raw: string): string | number | boolean {
  // Quoted string — JSON.parse handles `\"`, `\\`, `\n`, etc.
  if (raw.startsWith('"') && raw.endsWith('"') && raw.length >= 2) {
    try {
      return JSON.parse(raw)
    } catch {
      // Malformed quoted string — fall back to the raw inner text
      // rather than throwing. Better to keep partial data than to
      // crash on a hand-edited .md.
      return raw.slice(1, -1)
    }
  }
  if (raw === 'true') return true
  if (raw === 'false') return false
  if (raw === '') return ''
  if (/^-?\d+$/.test(raw)) return Number(raw)
  if (/^-?\d*\.\d+$/.test(raw)) return Number(raw)
  return raw
}
