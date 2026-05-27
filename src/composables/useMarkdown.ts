import MarkdownIt from 'markdown-it'
import { computed, ref, watch, type Ref } from 'vue'
import { useNotesStore } from '@/stores/notes'
import { isTauri } from '@/composables/useIsTauri'

// Shared md instance — cheap to share, no per-call state.
const md = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: true,
  typographer: true,
})

// Render `- [ ]` and `- [x]` as styled task-list items.
md.core.ruler.after('inline', 'xx_task_list', (state) => {
  const tokens = state.tokens
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].type !== 'inline') continue
    const parent = tokens[i - 1]
    if (!parent || parent.type !== 'paragraph_open') continue
    const liOpen = tokens[i - 2]
    if (!liOpen || liOpen.type !== 'list_item_open') continue

    const text = tokens[i].content
    const match = text.match(/^\[( |x|X)\]\s*(.*)$/s)
    if (!match) continue

    const checked = match[1].toLowerCase() === 'x'
    const rest = match[2]
    liOpen.attrJoin('class', checked ? 'xx-task xx-task--done' : 'xx-task')
    tokens[i].children = [
      Object.assign(new state.Token('html_inline', '', 0), {
        content: `<span class="xx-task-check${checked ? ' xx-task-check--done' : ''}">${checked ? '✓' : ''}</span>`,
      }),
      Object.assign(new state.Token('text', '', 0), { content: ' ' + rest }),
    ]
    tokens[i].content = rest
  }
  return true
})

const defaultBulletOpen = md.renderer.rules.bullet_list_open
md.renderer.rules.bullet_list_open = (tokens, idx, options, env, self) => {
  let depth = 0
  for (let i = idx; i < tokens.length; i++) {
    const t = tokens[i]
    if (t.type === 'bullet_list_open') depth++
    if (t.type === 'bullet_list_close') {
      depth--
      if (depth === 0) break
    }
    if (depth === 1 && t.type === 'list_item_open') {
      const cls = t.attrGet('class')
      if (cls && cls.includes('xx-task')) {
        tokens[idx].attrJoin('class', 'xx-tasks')
        break
      }
    }
  }
  return defaultBulletOpen
    ? defaultBulletOpen(tokens, idx, options, env, self)
    : self.renderToken(tokens, idx, options)
}

// Rewrite image `src` so relative `assets/...` references resolve against
// the notes directory via Tauri's asset:// protocol. env.imageBase is a
// pre-built URL prefix (e.g. "asset://localhost/Users/.../笺集"), or null
// in browser preview.
const defaultImage = md.renderer.rules.image
md.renderer.rules.image = (tokens, idx, options, env, self) => {
  const token = tokens[idx]
  const srcIdx = token.attrIndex('src')
  if (srcIdx !== -1 && env?.imageBase) {
    const src = token.attrs![srcIdx][1]
    // Only rewrite local relative paths, not http(s):// or data:.
    if (!/^[a-z]+:\/\//.test(src) && !src.startsWith('data:') && !src.startsWith('/')) {
      token.attrs![srcIdx][1] = `${env.imageBase}/${src}`
    }
  }
  return defaultImage
    ? defaultImage(tokens, idx, options, env, self)
    : self.renderToken(tokens, idx, options)
}

export function renderMarkdown(source: string, env?: { imageBase?: string | null }): string {
  return md.render(source ?? '', env)
}

export function useMarkdown(source: Ref<string>) {
  // `imageBase` mirrors the active notes dir so relative `assets/...`
  // paths in markdown resolve to a Tauri asset:// URL. Previously this
  // was resolved once in an async IIFE at composable init, which meant
  // that picking a new 归藏之处 left the preview pane pointing at the
  // old directory until the component remounted.
  //
  // Now we watch the notes store's reactive `notesDir` ref: any time
  // it changes (boot init → reload after migrateBackend), we re-resolve
  // the prefix via Tauri's convertFileSrc. The watcher is `immediate`
  // so the initial value is picked up on first render.
  const notesStore = useNotesStore()
  const imageBase = ref<string | null>(null)

  async function resolveImageBase(dir: string | null) {
    if (!dir || !isTauri()) {
      imageBase.value = null
      return
    }
    try {
      const { convertFileSrc } = await import('@tauri-apps/api/core')
      imageBase.value = convertFileSrc(dir).replace(/\/+$/, '')
    } catch (err) {
      console.warn('[md] imageBase resolve failed', err)
      imageBase.value = null
    }
  }

  watch(
    () => notesStore.notesDir,
    (next) => { void resolveImageBase(next) },
    { immediate: true }
  )

  const html = computed(() => renderMarkdown(source.value, { imageBase: imageBase.value }))
  return { html }
}
