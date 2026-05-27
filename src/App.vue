<script setup lang="ts">
// App shell. Single <router-view> — Tauri owns the window chrome; each
// screen renders edge-to-edge inside it. Per-screen TitleBars handle
// drag, pin, minimize, close.
//
// Flow: `/` (Onboarding) → 踏入星海 → `/dashboard` → cards open notes
// in `/editor`, etc. The 8 design screens still exist as routes but
// Summon and Tray are visual mockups only (reachable by URL for review).
import AboutDialog from '@/components/AboutDialog.vue'
import { useAboutDialog } from '@/composables/useAboutDialog'

const about = useAboutDialog()
</script>

<template>
  <!-- Keep editor/preview/split alive across the mode switcher so the
       textarea cursor + scroll position survive 编 → 阅 → 编 round-trips. -->
  <router-view v-slot="{ Component }">
    <keep-alive :include="['Editor', 'Preview', 'Split']">
      <component :is="Component" />
    </keep-alive>
  </router-view>

  <!-- App-level modal: tray menu's "关于寻星笺" opens this. -->
  <AboutDialog v-if="about.open.value" @close="about.hide()" />
</template>
