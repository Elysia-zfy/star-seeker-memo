/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath, URL } from 'node:url'
import { readFileSync } from 'node:fs'

// Read package.json version at build time so the UI never drifts
// from package.json / tauri.conf.json / Cargo.toml. Statically inlined
// — `__APP_VERSION__` becomes a literal string in the bundle.
// Type declaration lives in src/shims-vue.d.ts.
const pkg = JSON.parse(
  readFileSync(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf-8')
) as { version: string }

export default defineConfig({
  plugins: [vue()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  // Tauri ships modern Chromium (WebView2 on Windows, WebKit on macOS),
  // so we can target esnext and use top-level await for boot hydration.
  build: {
    target: 'esnext',
  },
  server: {
    port: 5173,
    strictPort: false,
  },
  css: {
    preprocessorOptions: {
      scss: {
        additionalData: `@use "@/styles/tokens.scss" as *;`,
        api: 'modern-compiler',
      },
    },
  },
  // Vitest config — single config file keeps the test/build pipelines
  // sharing the same alias + plugin setup. jsdom is enough for the
  // pure-logic + composable tests we have today; switch to happy-dom
  // if startup time on CI becomes a problem.
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['src/**/*.test.ts'],
  },
})
