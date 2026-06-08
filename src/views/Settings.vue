<script setup lang="ts">
import {
  SkyShell,
  TitleBar,
  StarTitle,
  StarButton,
  DiamondDivider,
} from '@/components/ornaments'
import KeyCapture from '@/components/KeyCapture.vue'
import TagManager from '@/components/TagManager.vue'
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useThemeStore } from '@/stores/theme'
import { useWindowActions } from '@/composables/useWindowActions'
import { useNotesStore } from '@/stores/notes'
import { currentNotesDir, migrateBackend } from '@/lib/storage'
import { isTauri } from '@/composables/useIsTauri'
import { notify } from '@/composables/useNotify'

const router = useRouter()
const themeStore = useThemeStore()
const notesStore = useNotesStore()
const { minimize, closeWindow } = useWindowActions()

// Build-time inject from package.json — see vite.config.ts.
const version = __APP_VERSION__

const storagePath = ref<string>('localStorage')

// Open-on-boot. Source of truth is the OS (registry Run key on Windows,
// LaunchAgent on macOS) via the autostart plugin — NOT the portable
// settings file, since a registry entry points at a specific exe path
// and wouldn't travel with a copied install anyway. We query the plugin
// on mount and reflect the actual resulting state after each toggle.
const autostartOn = ref(false)
const autostartBusy = ref(false)

onMounted(async () => {
  const dir = await currentNotesDir()
  if (dir) storagePath.value = dir
  if (isTauri()) {
    try {
      const { isEnabled } = await import('@tauri-apps/plugin-autostart')
      autostartOn.value = await isEnabled()
    } catch (err) {
      console.warn('[settings] autostart isEnabled failed', err)
    }
  }
})

async function toggleAutostart() {
  if (!isTauri()) {
    notify({ title: '仅桌面版可用', body: '开机自启动需在桌面应用中设置' })
    return
  }
  if (autostartBusy.value) return
  autostartBusy.value = true
  const target = !autostartOn.value
  try {
    const { enable, disable, isEnabled } = await import('@tauri-apps/plugin-autostart')
    if (target) await enable()
    else await disable()
    // Reflect the OS's actual state rather than assuming the call stuck.
    autostartOn.value = await isEnabled()
    notify({
      title: autostartOn.value ? '已随系统开机' : '已不再自启',
      body: autostartOn.value ? '寻星笺将静栖于托盘候你召唤' : '',
    })
  } catch (err) {
    console.warn('[settings] autostart toggle failed', err)
    notify({ title: '自启设置未成', body: (err as Error)?.message ?? '未知缘由' })
  } finally {
    autostartBusy.value = false
  }
}

function replayOnboarding() {
  try { localStorage.removeItem('xx:seen-onboarding') } catch {}
  router.push('/')
}

async function pickFolder() {
  if (!isTauri()) {
    // Browser preview: no real picker. Show a hint instead.
    storagePath.value = '（仅 Tauri 模式可选）'
    return
  }
  const { open } = await import('@tauri-apps/plugin-dialog')
  const picked = await open({
    directory: true,
    multiple: false,
    title: '选一处归藏之地',
  })
  if (!picked || typeof picked !== 'string') return

  // Migrate: snapshot in-memory notes, write them to the new dir, then
  // remove the originals from the old dir. The backend tracks which
  // files belonged to which note id, so cleanup is precise.
  //
  // Wrapped in try/catch because migration can fail for real reasons —
  // picked path outside the fs:scope capability, disk full, permission
  // denied, etc. Without this, the user clicks 择… and nothing visibly
  // happens (the storagePath / notify lines below are skipped), which
  // is the worst class of UX bug for a setting that touches their data.
  try {
    const snapshot = [...notesStore.notes]
    await migrateBackend(picked, snapshot)
    // Reload so the dashboard reflects (just-migrated notes) ∪
    // (notes already living in the picked folder).
    await notesStore.reload()
  } catch (err) {
    console.warn('[settings] migrate failed', err)
    notify({
      title: '迁徙未成',
      body: `${picked} · ${(err as Error)?.message ?? '未知缘由'}`,
    })
    return
  }

  storagePath.value = picked

  notify({
    title: '归藏之处已迁',
    body: picked,
  })
}
</script>

<template>
  <SkyShell accent="var(--xx-star)">
    <TitleBar
      title="寻星笺 · 枢机阁"
      :pinned="false"
      :show-pin="false"
      :show-mood="false"
      accent="var(--xx-star)"
      back-label="星笺集"
      @minimize="minimize"
      @close="closeWindow"
      @back="router.push('/dashboard')"
    />

    <div class="st xx-paper-scroll">
      <div class="st__head">
        <StarTitle :size="22" sub="设置 · 调律">枢机阁</StarTitle>
      </div>

      <DiamondDivider width="100%" color="var(--xx-amber)" label="归藏" />
      <div class="group">
        <div class="row">
          <div class="row__label">
            <div class="row__title">归藏之处</div>
            <div class="row__hint">便签将被静静存放于此目录。</div>
          </div>
          <div class="row__control row__control--path">
            <div class="path" :title="storagePath">
              <svg width="12" height="12" viewBox="0 0 14 14" class="path__icon">
                <path d="M1 4 L1 12 L13 12 L13 5 L7 5 L6 4 Z" stroke="currentColor" stroke-width="1" fill="none" />
              </svg>
              <span class="path__text">{{ storagePath }}</span>
            </div>
            <StarButton variant="ghost" accent="var(--xx-amber)" size="sm" @click="pickFolder">择…</StarButton>
          </div>
        </div>

        <div class="row">
          <div class="row__label">
            <div class="row__title">文件格式</div>
            <div class="row__hint">每笺存为独立的 .md 文件，可随时被其他应用打开。</div>
          </div>
          <div class="row__control">
            <span class="chip chip--active">.md</span>
          </div>
        </div>

        <div class="row">
          <div class="row__label">
            <div class="row__title">自动归藏</div>
            <div class="row__hint">关窗 / 切阅时自动落盘。关闭则需按 Ctrl+S 手动归藏。</div>
          </div>
          <div class="row__control">
            <span
              :class="['toggle', { 'toggle--on': themeStore.autoSave }]"
              @click="themeStore.setAutoSave(!themeStore.autoSave)"
            >
              <span class="toggle__dot" />
            </span>
          </div>
        </div>
      </div>

      <div class="st__gap" />
      <DiamondDivider width="100%" color="var(--xx-amber)" label="栖居" />
      <div class="group">
        <div class="row">
          <div class="row__label">
            <div class="row__title">开机自启</div>
            <div class="row__hint">随系统开机，寻星笺静栖于托盘，候你召唤；不弹窗扰你。</div>
          </div>
          <div class="row__control">
            <span
              :class="['toggle', { 'toggle--on': autostartOn, 'toggle--busy': autostartBusy }]"
              @click="toggleAutostart"
            >
              <span class="toggle__dot" />
            </span>
          </div>
        </div>
      </div>

      <div class="st__gap" />
      <DiamondDivider width="100%" color="var(--xx-amber)" label="召唤诀" />
      <div class="group">
        <div class="row">
          <div class="row__label">
            <div class="row__title">新建一笺</div>
            <div class="row__hint">任何时候，三键齐落，便有空笺浮现。</div>
          </div>
          <div class="row__control">
            <KeyCapture
              :accel="themeStore.shortcuts.summonNote"
              @update="themeStore.setShortcut('summonNote', $event)"
            />
          </div>
        </div>
        <div class="row">
          <div class="row__label">
            <div class="row__title">切换阅 / 编</div>
            <div class="row__hint">在编辑器中按下即在编 / 阅 / 编 ∥ 阅 间循环。</div>
          </div>
          <div class="row__control">
            <KeyCapture
              :accel="themeStore.shortcuts.toggleMode"
              @update="themeStore.setShortcut('toggleMode', $event)"
            />
          </div>
        </div>
        <div class="row">
          <div class="row__label">
            <div class="row__title">召唤态常驻顶层</div>
            <div class="row__hint">关闭后召唤的小笺与普通窗口同级，可被其他窗口遮挡。</div>
          </div>
          <div class="row__control">
            <span
              :class="['toggle', { 'toggle--on': themeStore.summonPin }]"
              @click="themeStore.setSummonPin(!themeStore.summonPin)"
            >
              <span class="toggle__dot" />
            </span>
          </div>
        </div>
      </div>

      <div class="st__gap" />
      <DiamondDivider width="100%" color="var(--xx-amber)" label="印记" />
      <div class="group">
        <TagManager />
      </div>

      <div class="st__gap" />
      <DiamondDivider width="100%" color="var(--xx-amber)" label="主题" />
      <div class="group">
        <div class="row">
          <div class="row__label">
            <div class="row__title">星夜配色</div>
            <div class="row__hint">深空 · 琥珀夜（更多主题在路上）</div>
          </div>
          <div class="row__control">
            <div class="swatch-wrap">
              <div
                class="swatch swatch--active"
                style="background: linear-gradient(135deg, var(--xx-amber), var(--xx-deep)); box-shadow: 0 0 12px var(--xx-amber);"
              />
              <span class="swatch-label">琥珀夜</span>
            </div>
          </div>
        </div>
      </div>

      <div class="st__foot">
        <button class="st__replay" @click="replayOnboarding">重看引导</button>
        <span class="st__foot-dot">·</span>
        寻星笺 v{{ version }} · 拾笔者：Elysia-zfy
      </div>
    </div>
  </SkyShell>
</template>

<style lang="scss" scoped>
.st {
  flex: 1;
  padding: 24px 36px;
  overflow: auto;
  position: relative;
  z-index: 2;

  &__head { margin-bottom: 24px; }
  &__gap { height: 28px; }

  &__foot {
    margin-top: 32px;
    text-align: center;
    color: var(--xx-text-faint);
    font-size: 10.5px;
    letter-spacing: 0.2em;
    font-family: var(--xx-hand);
  }

  &__foot-dot { margin: 0 8px; opacity: 0.5; }

  &__replay {
    background: transparent;
    border: none;
    padding: 0;
    color: var(--xx-amber);
    font-family: var(--xx-hand);
    font-size: 10.5px;
    letter-spacing: 0.2em;
    cursor: pointer;
    text-decoration: underline;
    text-decoration-color: oklch(0.85 0.14 78 / 0.4);
    text-underline-offset: 3px;

    &:hover { color: oklch(0.92 0.13 78); }
  }
}

.group {
  margin-top: 12px;
  background: oklch(0.18 0.06 280 / 0.5);
  border: 1px solid oklch(0.38 0.08 280 / 0.4);
  border-radius: 8px;
  padding: 4px 16px;
}

.row {
  padding: 14px 0;
  border-bottom: 1px solid oklch(0.3 0.06 280 / 0.3);
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 16px;
  align-items: center;

  &:last-child { border-bottom: none; }

  &__label {}
  &__title {
    font-family: var(--xx-body);
    font-size: 12.5px;
    color: var(--xx-text);
    letter-spacing: 0.05em;
  }
  &__hint {
    font-family: var(--xx-hand);
    font-size: 11.5px;
    color: var(--xx-text-faint);
    margin-top: 4px;
  }

  &__control {
    display: flex;
    align-items: center;
    gap: 6px;

    &--path { width: 100%; }
  }
}

.path {
  flex: 1;
  min-width: 0;
  padding: 7px 12px;
  background: oklch(0.16 0.05 280 / 0.6);
  border: 1px solid oklch(0.4 0.08 280 / 0.5);
  border-radius: 5px;
  font-family: var(--xx-mono);
  font-size: 11.5px;
  color: var(--xx-text-dim);
  letter-spacing: 0.02em;
  display: flex;
  align-items: center;
  gap: 8px;

  &__icon { color: var(--xx-amber); flex-shrink: 0; }
  &__text {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    direction: rtl; // truncate from the LEFT so the filename is always visible
    text-align: left;
  }
}

.chip {
  padding: 4px 10px;
  font-family: var(--xx-mono);
  font-size: 11px;
  border-radius: 4px;
  background: transparent;
  color: var(--xx-text-dim);
  border: 1px solid oklch(0.4 0.08 280 / 0.6);
  cursor: pointer;

  &--active {
    background: oklch(0.85 0.14 78);
    color: var(--xx-void);
    border-color: oklch(0.85 0.14 78 / 0.6);
  }
}

.toggle {
  width: 38px;
  height: 20px;
  border-radius: 10px;
  background: oklch(0.3 0.05 280);
  position: relative;
  border: 1px solid oklch(0.4 0.08 280 / 0.6);
  cursor: pointer;
  transition: background 0.2s, box-shadow 0.2s;
  display: inline-block;

  &__dot {
    position: absolute;
    top: 1px;
    left: 2px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: oklch(0.95 0.02 80);
    transition: left 0.2s;
    box-shadow: 0 1px 4px oklch(0 0 0 / 0.3);
  }

  &--on {
    background: linear-gradient(90deg, oklch(0.85 0.14 78), oklch(0.78 0.13 78));
    box-shadow: 0 0 10px oklch(0.85 0.14 78 / 0.4);

    .toggle__dot { left: 18px; }
  }

  // Dim + ignore clicks while an async enable/disable is in flight
  // (autostart toggle awaits an OS call before its state settles).
  &--busy {
    opacity: 0.5;
    pointer-events: none;
  }
}

.micro {
  padding: 2px 8px;
  margin-left: 6px;
  background: transparent;
  border: 1px solid oklch(0.4 0.08 280 / 0.5);
  color: var(--xx-text-faint);
  border-radius: 4px;
  cursor: pointer;
  font-family: var(--xx-hand);
  font-size: 11px;
}

.swatch-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  padding: 0 4px;
}

.swatch {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  border: 1px solid oklch(0.4 0.08 280);
  transition: transform 0.15s, box-shadow 0.15s;

  &--active { border: 2px solid var(--xx-amber); }
  &:hover { transform: scale(1.08); }
}

.swatch-label {
  font-size: 9.5px;
  color: var(--xx-text-faint);
  font-family: var(--xx-hand);
}
</style>
