declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<{}, {}, any>
  export default component
}

/** Injected by Vite's `define` from package.json's `version`. See
 *  vite.config.ts. Available everywhere as a literal at build time. */
declare const __APP_VERSION__: string
