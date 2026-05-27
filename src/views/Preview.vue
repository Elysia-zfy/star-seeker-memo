<script setup lang="ts">
defineOptions({ name: 'Preview' })

import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import {
  SkyShell,
  TitleBar,
  TagPill,
  Paper,
  Seal,
} from '@/components/ornaments'
import ModeBtn from '@/components/ModeBtn.vue'
import TagPopover from '@/components/TagPopover.vue'
import MoodPicker from '@/components/MoodPicker.vue'
import { useNotesStore } from '@/stores/notes'
import { useMarkdown } from '@/composables/useMarkdown'
import { useWindowActions } from '@/composables/useWindowActions'
import { useModeToggle } from '@/composables/useModeToggle'
import { useSaveShortcut } from '@/composables/useSaveShortcut'

useModeToggle()
useSaveShortcut()

const router = useRouter()
const notesStore = useNotesStore()
const { active } = storeToRefs(notesStore)
const { minimize, closeWindow } = useWindowActions()

const body = computed(() => active.value?.body ?? '')
const { html } = useMarkdown(body)

const tagPopOpen = ref(false)
function toggleTagPop() { tagPopOpen.value = !tagPopOpen.value }
const moodPopOpen = ref(false)
const moodAnchor = ref<{ top: number; right: number }>({ top: 36, right: 90 })
function onMoodClick(rect: DOMRect) {
  moodAnchor.value = {
    top: rect.bottom + 4,
    right: Math.max(8, window.innerWidth - rect.right),
  }
  moodPopOpen.value = !moodPopOpen.value
}

const readingTime = computed(() => {
  const count = notesStore.wordCountOf(body.value)
  const minutes = Math.max(1, Math.round(count / 300))
  return minutes
})
</script>

<template>
  <SkyShell accent="var(--xx-star)" v-if="active">
    <TitleBar
      :title="`寻星笺 · ${active.title}`"
      :pinned="active.pinned"
      accent="var(--xx-amber)"
      :mood="active.mood"
      back-label="星笺集"
      @pin="notesStore.togglePin(active.id)"
      @minimize="minimize"
      @close="closeWindow"
      @back="router.push('/dashboard')"
      @mood="onMoodClick"
    />
    <MoodPicker
      v-if="moodPopOpen"
      :current="active.mood"
      :style="{ top: moodAnchor.top + 'px', right: moodAnchor.right + 'px' }"
      @pick="notesStore.updateMood(active.id, $event)"
      @close="moodPopOpen = false"
    />

    <div class="pv__tags">
      <span class="pv__tags-label">印记</span>
      <TagPill
        v-for="t in active.tags"
        :key="t"
        :color="notesStore.tagColor(t)"
        :active="true"
      >{{ t }}</TagPill>
      <button class="pv__tag-add" :class="{ 'is-open': tagPopOpen }" @click="toggleTagPop">+ 添</button>
      <TagPopover
        v-if="tagPopOpen"
        :note-id="active.id"
        class="pv__tag-pop"
        @close="tagPopOpen = false"
      />
      <div class="pv__tags-spacer" />
      <div class="pv__modes">
        <ModeBtn @click="router.push('/editor')">编</ModeBtn>
        <ModeBtn :active="true">阅</ModeBtn>
        <ModeBtn @click="router.push('/split')">编 ∥ 阅</ModeBtn>
      </div>
    </div>

    <div class="pv__paper-wrap">
      <Paper>
        <div class="pv__paper xx-paper-scroll xx-md" v-html="html" />
      </Paper>
      <div class="pv__seal">
        <Seal text="阅" :size="32" />
      </div>
    </div>

    <div class="pv__status">
      <span>阅读模式</span>
      <span class="pv__status-dot">·</span>
      <span>≈ {{ readingTime }} 分钟</span>
      <div class="pv__status-spacer" />
      <span
        class="pv__status-save"
        :class="{ 'pv__status-save--dirty': notesStore.hasUnsaved(active.id) }"
      >
        {{ notesStore.hasUnsaved(active.id) ? '● 未归藏' : '✓ 已归藏' }}
      </span>
    </div>
  </SkyShell>
</template>

<style lang="scss" scoped>
.pv {
  &__tags {
    padding: 10px 16px 8px;
    display: flex;
    align-items: center;
    gap: 6px;
    border-bottom: 1px solid oklch(0.35 0.07 280 / 0.4);
    position: relative;
    z-index: 2;
  }

  &__tags-label {
    font-family: var(--xx-hand);
    font-size: 12px;
    color: var(--xx-text-faint);
    margin-right: 4px;
  }

  &__tags-spacer { flex: 1; }

  &__tag-add {
    padding: 2px 10px;
    background: transparent;
    border: 1px dashed oklch(0.7 0.12 78 / 0.5);
    border-radius: 999px;
    color: var(--xx-amber);
    font-family: var(--xx-body);
    font-size: 11px;
    letter-spacing: 0.05em;
    cursor: pointer;
    transition: background 0.12s, border-style 0.12s;

    &:hover, &.is-open {
      background: oklch(0.85 0.14 78 / 0.12);
      border-style: solid;
    }
  }
  &__tag-pop { top: 100%; left: 16px; margin-top: 6px; }

  &__modes {
    display: inline-flex;
    background: oklch(0.16 0.05 280 / 0.7);
    border-radius: 6px;
    padding: 2px;
    border: 1px solid oklch(0.35 0.07 280 / 0.5);
  }

  &__paper-wrap {
    flex: 1;
    padding: 16px;
    position: relative;
    min-height: 0;

    :deep(.xx-paper) {
      height: 100%;
      padding: 28px 36px;
    }
  }

  &__paper {
    height: 100%;
    overflow: auto;
    color: var(--xx-ink);
    font-family: var(--xx-body);
    font-size: 13px;
    line-height: 1.85;
  }

  &__seal {
    position: absolute;
    top: 8px;
    right: 22px;
  }

  &__status {
    padding: 8px 16px;
    display: flex;
    align-items: center;
    gap: 12px;
    border-top: 1px solid oklch(0.35 0.07 280 / 0.4);
    background: oklch(0.15 0.06 280 / 0.6);
    font-size: 10.5px;
    color: var(--xx-text-faint);
    font-family: var(--xx-mono);
    letter-spacing: 0.05em;
    position: relative;
    z-index: 2;
  }

  &__status-dot { opacity: 0.5; }
  &__status-spacer { flex: 1; }
  &__status-save {
    color: var(--xx-star);
    transition: color 0.15s;

    &--dirty { color: var(--xx-amber); }
  }
}
</style>
