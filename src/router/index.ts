import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'
import { isTauri } from '@/composables/useIsTauri'

// Each route declares the window size that fits it.
// - Onboarding: aspect tuned so the outer window roughly matches the
//   inner card (~400×450 with the orbit sigil → buttons → 召唤诀 stack).
//   Going from 1:1.33 portrait to 1:1.12 nearly-square removes the
//   awkward empty band below the card.
// - Everything else uses one shared size so navigating between
//   Dashboard / Editor / Preview / Split / Settings doesn't make the
//   window pulse. Dashboard's sidebar + 3-col grid sets this number.
type WinSize = { width: number; height: number }
const COMPACT: WinSize = { width: 500, height: 560 }
const ROOMY:   WinSize = { width: 920, height: 680 }

declare module 'vue-router' {
  interface RouteMeta {
    /** Window size to apply on enter — see the afterEach hook below.
     *  Omit for routes that piggyback on the previous route's size
     *  (e.g. the standalone summon-overlay window). */
    windowSize?: WinSize
  }
}

const SCREEN_ROUTES: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'onboarding',
    component: () => import('@/views/Onboarding.vue'),
    meta: { windowSize: COMPACT },
  },
  {
    path: '/editor',
    name: 'editor',
    component: () => import('@/views/Editor.vue'),
    meta: { windowSize: ROOMY },
  },
  {
    path: '/preview',
    name: 'preview',
    component: () => import('@/views/Preview.vue'),
    meta: { windowSize: ROOMY },
  },
  {
    path: '/split',
    name: 'split',
    component: () => import('@/views/Split.vue'),
    meta: { windowSize: ROOMY },
  },
  {
    path: '/dashboard',
    name: 'dashboard',
    component: () => import('@/views/Dashboard.vue'),
    meta: { windowSize: ROOMY },
  },
  {
    path: '/settings',
    name: 'settings',
    component: () => import('@/views/Settings.vue'),
    meta: { windowSize: ROOMY },
  },
  // Loaded into the standalone transparent Tauri window spawned on
  // 召唤诀. Not part of the in-app nav — only reached via direct URL.
  {
    path: '/summon-overlay',
    name: 'summon-overlay',
    component: () => import('@/views/SummonOverlayRoute.vue'),
  },
]

const router = createRouter({
  history: createWebHashHistory(),
  routes: SCREEN_ROUTES,
})

// Skip Onboarding on subsequent launches — once the user crosses the
// threshold via 踏入星海 we persist a flag and short-circuit '/'.
// Settings has a "重看引导" link that clears it.
const SEEN_KEY = 'xx:seen-onboarding'
router.beforeEach((to) => {
  if (to.path !== '/') return
  try {
    if (localStorage.getItem(SEEN_KEY) === '1') return '/dashboard'
  } catch {
    /* localStorage unavailable — fall through and show Onboarding */
  }
})

// Auto-save on leaving an editor-like route (Editor / Preview / Split).
// Gated by the user's 自动归藏 toggle — when off, only Ctrl+S saves.
// Routes are leaf navigations within the same window; this hook does NOT
// fire for the popup overlay window (separate Vue instance).
const EDITOR_ROUTES = new Set(['editor', 'preview', 'split'])
router.afterEach(async (_to, from) => {
  const wasEditor = typeof from.name === 'string' && EDITOR_ROUTES.has(from.name)
  if (!wasEditor) return
  try {
    const { useThemeStore } = await import('@/stores/theme')
    const { useNotesStore } = await import('@/stores/notes')
    if (!useThemeStore().autoSave) return
    await useNotesStore().flushNow()
  } catch (err) {
    // Save failed — tell the user via system notification rather than
    // silently letting them navigate away thinking it saved. The notes
    // store has already re-marked the failed ids as dirty, so the next
    // explicit Ctrl+S will retry.
    console.warn('[router] auto-save on leave failed', err)
    const { notify } = await import('@/composables/useNotify')
    void notify({
      title: '归藏受阻',
      body: '切阅时一笺未能落定，请按 Ctrl+S 重试。',
    })
  }
})

// Tauri-only: resize the OS window to match the route's declared size.
// Keep the last applied size so we don't thrash the WM on route changes
// that don't actually change dimensions.
//
// NOTE: `lastSize` deliberately tracks what WE last *applied*, not the
// current actual window size. If the user manually resizes between
// routes that share a target size, the equality check below skips the
// programmatic resize and their manual size survives. Listening to
// onResized to keep `lastSize` "accurate" would break this — every
// nav would then re-impose the route's declared size on top of the
// user's preference.
let lastSize: WinSize | null = null
router.afterEach(async (to) => {
  if (!isTauri()) return
  const target = to.meta.windowSize as WinSize | undefined
  if (!target) return
  if (lastSize && lastSize.width === target.width && lastSize.height === target.height) return
  try {
    const { getCurrentWindow, LogicalSize } = await import('@tauri-apps/api/window')
    const win = getCurrentWindow()
    await win.setSize(new LogicalSize(target.width, target.height))
    await win.center()
    lastSize = target
  } catch (err) {
    // Tauri APIs can fail during cold boot / hot reload — log but don't
    // break navigation.
    console.warn('[router] failed to apply window size', err)
  }
})

export default router
