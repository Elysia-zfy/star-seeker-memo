<script setup lang="ts">
defineOptions({ name: 'Editor' })

import { computed, onActivated, onMounted, ref } from 'vue'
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
import { useWindowActions } from '@/composables/useWindowActions'
import { useModeToggle } from '@/composables/useModeToggle'
import { useSaveShortcut } from '@/composables/useSaveShortcut'
import { useImagePaste } from '@/composables/useImagePaste'
import { currentNotesDir } from '@/lib/storage'

useModeToggle()
useSaveShortcut()

// Reflect the actual notes directory in the status bar. Re-fetched on
// each activation so a mid-session path change is picked up immediately.
const notesDir = ref<string | null>(null)
async function refreshNotesDir() {
  notesDir.value = await currentNotesDir()
}
onMounted(refreshNotesDir)
onActivated(refreshNotesDir)

const taRef = ref<HTMLTextAreaElement | null>(null)
useImagePaste(taRef, (next) => { body.value = next })

const router = useRouter()
const notesStore = useNotesStore()
const { active } = storeToRefs(notesStore)
const { minimize, closeWindow } = useWindowActions()

// Bind active note body to a textarea — typing updates the store, which
// auto-saves to localStorage. Title is derived from the first `# heading`.
const body = computed({
  get: () => active.value?.body ?? '',
  set: (next: string) => {
    if (active.value) notesStore.updateBody(active.value.id, next)
  },
})

const wordCount = computed(() => notesStore.wordCountOf(body.value))
const updatedAgo = computed(() => {
  if (!active.value) return '—'
  const seconds = Math.max(0, Math.floor((Date.now() - active.value.updatedAt) / 1000))
  if (seconds < 60) return `${seconds}s 前`
  const mins = Math.floor(seconds / 60)
  if (mins < 60) return `${mins} 分钟前`
  const hours = Math.floor(mins / 60)
  return `${hours} 小时前`
})

function switchMode(next: 'edit' | 'read' | 'split') {
  if (next === 'read') router.push('/preview')
  else if (next === 'split') router.push('/split')
}

// 印记 popover
const tagPopOpen = ref(false)
function toggleTagPop() { tagPopOpen.value = !tagPopOpen.value }

// 心境 popover — anchor computed from the mood button's rect on click,
// so it follows the button regardless of other titlebar buttons.
const moodPopOpen = ref(false)
const moodAnchor = ref<{ top: number; right: number }>({ top: 36, right: 90 })
function onMoodClick(rect: DOMRect) {
  moodAnchor.value = {
    top: rect.bottom + 4,
    right: Math.max(8, window.innerWidth - rect.right),
  }
  moodPopOpen.value = !moodPopOpen.value
}
</script>

<template>
  <SkyShell accent="var(--xx-amber)" v-if="active">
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

    <!-- tag row -->
    <div class="ed__tags">
      <span class="ed__tags-label">印记</span>
      <TagPill
        v-for="t in active.tags"
        :key="t"
        :color="notesStore.tagColor(t)"
        :active="true"
      >{{ t }}</TagPill>
      <button class="ed__tag-add" :class="{ 'is-open': tagPopOpen }" @click="toggleTagPop">+ 添</button>
      <TagPopover
        v-if="tagPopOpen"
        :note-id="active.id"
        class="ed__tag-pop"
        @close="tagPopOpen = false"
      />
      <div class="ed__tags-spacer" />
      <div class="ed__modes">
        <ModeBtn :active="true">编</ModeBtn>
        <ModeBtn @click="switchMode('read')">阅</ModeBtn>
        <ModeBtn @click="switchMode('split')">编 ∥ 阅</ModeBtn>
      </div>
    </div>

    <!-- paper writing area -->
    <div class="ed__paper-wrap">
      <Paper :ruled="true">
        <div class="ed__paper xx-paper-scroll">
          <textarea
            ref="taRef"
            class="ed__textarea"
            v-model="body"
            spellcheck="false"
            placeholder="# 写下今夜的星图…"
          />
        </div>
      </Paper>
      <div class="ed__seal">
        <Seal text="寻" :size="32" />
      </div>
    </div>

    <!-- status bar -->
    <div class="ed__status">
      <span>{{ wordCount }} 字</span>
      <span class="ed__status-dot">·</span>
      <span class="ed__status-path" :title="notesDir ?? 'localStorage'">{{ notesDir ?? 'localStorage' }}</span>
      <div class="ed__status-spacer" />
      <span
        class="ed__status-save"
        :class="{ 'ed__status-save--dirty': notesStore.hasUnsaved(active.id) }"
      >
        <template v-if="notesStore.hasUnsaved(active.id)">● 未归藏</template>
        <template v-else>✓ 已归藏 · {{ updatedAgo }}</template>
      </span>
    </div>
  </SkyShell>
</template>

<style lang="scss" scoped>
.ed {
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
    transition: background 0.12s, border-color 0.12s;

    &:hover, &.is-open {
      background: oklch(0.85 0.14 78 / 0.12);
      border-style: solid;
    }
  }

  &__tag-pop {
    top: 100%;
    left: 16px;
    margin-top: 6px;
  }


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
      padding: 24px 30px;
    }
  }

  &__paper {
    height: 100%;
    overflow: auto;
    position: relative;
  }

  &__textarea {
    width: 100%;
    height: 100%;
    min-height: 100%;
    border: none;
    outline: none;
    background: transparent;
    resize: none;
    color: var(--xx-ink);
    font-family: var(--xx-hand);
    font-size: 16px;
    line-height: 26px;
    letter-spacing: 0.02em;
    caret-color: oklch(0.55 0.18 75);
    padding: 0;

    &::placeholder {
      color: oklch(0.55 0.04 80 / 0.6);
      font-style: italic;
    }

    // Hide scrollbar inside textarea (the Paper container scrolls instead)
    &::-webkit-scrollbar { display: none; }
    scrollbar-width: none;
  }

  &__seal {
    position: absolute;
    top: 8px;
    right: 22px;
    z-index: 2;
    pointer-events: none;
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
  &__status-path {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 220px;
  }
  &__status-save {
    color: var(--xx-star);
    transition: color 0.15s;

    &--dirty { color: var(--xx-amber); }
  }
}
</style>
