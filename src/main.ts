import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { useNotesStore } from './stores/notes'
import { initPortableStorage } from './lib/portableStorage'
import { runMigrations } from './lib/migrations'
import './styles/global.scss'
import './styles/markdown.scss'

// Boot order matters:
//   1. initPortableStorage()  — hydrate localStorage from the portable
//      xx-settings.json file (Tauri only; no-op in browser).
//   2. runMigrations()        — upgrade any xx:*:vN keys that have moved
//      to a newer version since this user last ran the app.
//   3. createApp / Pinia      — stores read xx:* synchronously during
//      their setup, so the disk-derived AND migrated values must both
//      be in place by now.
await initPortableStorage()
runMigrations()

// Block the WebView's default "navigate to dropped file" behavior at
// the document level. Without this, dropping an image anywhere outside
// the textarea (title bar, tags row, paper margin, status bar...)
// causes Chromium/WebView2 to replace the entire app with that image,
// which looks indistinguishable from a crash.
//
// The textarea's own paste/drop handler in useImagePaste is bound on
// the textarea element itself (bubble phase, so it fires first when
// the drop targets the textarea), preventDefaults if it processed the
// files, and short-circuits this listener. If the drop misses the
// textarea, this fallback fires and just suppresses the default — the
// drop is silently ignored rather than blowing up the app. That's a
// worse outcome than "image saved to assets/" but a much better one
// than "the whole UI is gone."
function blockFileDropDefault(e: DragEvent) {
  if (e.dataTransfer?.types.includes('Files')) {
    e.preventDefault()
  }
}
document.addEventListener('dragover', blockFileDropDefault)
document.addEventListener('drop', blockFileDropDefault)

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.mount('#app')

// Kick off the storage layer — loads existing notes from disk
// (Tauri) or localStorage (browser), or writes the seed if empty.
const notes = useNotesStore()
notes
  .init()
  .then(async () => {
    const [
      { setupFocusSync },
      { setupTrayBridge },
      { setupCloseFlush },
      { setupHotkeys },
      { setupFileOpen },
    ] = await Promise.all([
      import('./composables/useTauriFocusSync'),
      import('./composables/useTrayBridge'),
      import('./composables/useCloseFlush'),
      import('./composables/useHotkeys'),
      import('./composables/useFileOpen'),
    ])
    await setupFocusSync()
    await setupTrayBridge(router)
    await setupCloseFlush()
    await setupHotkeys()
    // Last: attach the file-open listener, then it invokes frontend_ready
    // which flushes any cold-start "open with" queue. notes.init() above
    // has already finished, so an opened file that lives inside 归藏之处
    // is matched (not duplicated) by importMarkdown.
    await setupFileOpen(router)
  })
  .catch((err) => {
    console.error('[main] notes init failed', err)
  })
