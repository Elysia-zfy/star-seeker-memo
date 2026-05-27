<script setup lang="ts">
// Mounts SummonOverlay alone for the dedicated transparent Tauri
// window. Toggles a body class so global.scss can drop the dark
// nebula/star pseudos + make the page background transparent —
// otherwise the overlay window would paint a solid dark rectangle
// over the user's desktop.
import { onMounted, onBeforeUnmount } from 'vue'
import SummonOverlay from '@/components/SummonOverlay.vue'

const CLS = 'is-overlay'

onMounted(() => {
  document.documentElement.classList.add(CLS)
  document.body.classList.add(CLS)
})

onBeforeUnmount(() => {
  document.documentElement.classList.remove(CLS)
  document.body.classList.remove(CLS)
})
</script>

<template>
  <!-- preview=false → bind to the just-created active note, allow typing -->
  <SummonOverlay :preview="false" />
</template>
