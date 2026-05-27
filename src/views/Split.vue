<script setup lang="ts">
defineOptions({ name: 'Split' })

import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import {
  SkyShell,
  TitleBar,
  TagPill,
  Paper,
  Seal,
  Sigil,
} from '@/components/ornaments'
import ModeBtn from '@/components/ModeBtn.vue'
import TagPopover from '@/components/TagPopover.vue'
import MoodPicker from '@/components/MoodPicker.vue'
import { useNotesStore } from '@/stores/notes'
import { useMarkdown } from '@/composables/useMarkdown'
import { useWindowActions } from '@/composables/useWindowActions'
import { useImagePaste } from '@/composables/useImagePaste'
import { useModeToggle } from '@/composables/useModeToggle'
import { useSaveShortcut } from '@/composables/useSaveShortcut'

useModeToggle()
useSaveShortcut()

const router = useRouter()
const notesStore = useNotesStore()
const { active } = storeToRefs(notesStore)
const { minimize, closeWindow } = useWindowActions()

const body = computed({
  get: () => active.value?.body ?? '',
  set: (next: string) => {
    if (active.value) notesStore.updateBody(active.value.id, next)
  },
})

const { html } = useMarkdown(body)
const wordCount = computed(() => notesStore.wordCountOf(body.value))

const taRef = ref<HTMLTextAreaElement | null>(null)
useImagePaste(taRef, (next) => { body.value = next })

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
</script>

<template>
  <SkyShell accent="var(--xx-amber)" v-if="active">
    <TitleBar
      :title="`寻星笺 · ${active.title} · 编阅同台`"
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

    <div class="sp__tags">
      <span class="sp__tags-label">印记</span>
      <TagPill
        v-for="t in active.tags"
        :key="t"
        :color="notesStore.tagColor(t)"
        :active="true"
      >{{ t }}</TagPill>
      <button class="sp__tag-add" :class="{ 'is-open': tagPopOpen }" @click="toggleTagPop">+ 添</button>
      <TagPopover
        v-if="tagPopOpen"
        :note-id="active.id"
        class="sp__tag-pop"
        @close="tagPopOpen = false"
      />
      <div class="sp__tags-spacer" />
      <div class="sp__modes">
        <ModeBtn @click="router.push('/editor')">编</ModeBtn>
        <ModeBtn @click="router.push('/preview')">阅</ModeBtn>
        <ModeBtn :active="true">编 ∥ 阅</ModeBtn>
      </div>
    </div>

    <div class="sp__panes">
      <!-- LEFT — markdown source -->
      <div class="sp__pane">
        <div class="sp__label sp__label--left">落墨 · Markdown</div>
        <Paper :ruled="true">
          <textarea
            ref="taRef"
            class="sp__textarea xx-paper-scroll"
            v-model="body"
            spellcheck="false"
            placeholder="# 写下今夜的星图…"
          />
        </Paper>
        <div class="sp__seal"><Seal text="编" :size="26" /></div>
      </div>

      <!-- center sigil divider -->
      <div class="sp__divider">
        <div class="sp__divider-sigil">
          <Sigil :size="14" color="var(--xx-amber)" />
        </div>
      </div>

      <!-- RIGHT — rendered preview -->
      <div class="sp__pane">
        <div class="sp__label sp__label--right">即阅 · 同步</div>
        <Paper>
          <div class="sp__rendered xx-paper-scroll xx-md xx-md--compact" v-html="html" />
        </Paper>
        <div class="sp__seal"><Seal text="阅" :size="26" /></div>
      </div>
    </div>

    <div class="sp__status">
      <span>编阅同台</span>
      <span class="sp__status-dot">·</span>
      <span>{{ wordCount }} 字</span>
      <div class="sp__status-spacer" />
      <span
        class="sp__status-save"
        :class="{ 'sp__status-save--dirty': notesStore.hasUnsaved(active.id) }"
      >
        {{ notesStore.hasUnsaved(active.id) ? '● 未归藏' : '✓ 已归藏' }}
      </span>
    </div>
  </SkyShell>
</template>

<style lang="scss" scoped>
.sp {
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

  &__panes {
    flex: 1;
    display: grid;
    // minmax(0, 1fr) instead of plain 1fr — `1fr` resolves to "1 share
    // of the leftover space" but only AFTER accounting for each track's
    // intrinsic min-content width. If the rendered preview contains a
    // wide image / long unbreakable line, the right track would expand
    // beyond 50%, squeezing the editor pane down to nothing. minmax(0)
    // says "your min is 0px, you don't get to grow past your fr share."
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 14px;
    padding: 16px;
    position: relative;
    min-height: 0;
  }

  &__pane {
    position: relative;
    min-height: 0;

    :deep(.xx-paper) {
      height: 100%;
      padding: 22px 24px;
    }
  }

  &__label {
    position: absolute;
    top: -8px;
    padding: 2px 10px;
    background: oklch(0.20 0.07 280);
    border: 1px solid oklch(0.55 0.1 80 / 0.4);
    border-radius: 4px;
    font-family: var(--xx-hand);
    font-size: 11px;
    letter-spacing: 0.15em;
    color: var(--xx-amber);
    z-index: 4;

    &--left { left: 16px; }
    &--right { right: 16px; }
  }

  &__divider {
    position: absolute;
    top: 30px;
    bottom: 14px;
    left: 50%;
    transform: translateX(-50%);
    width: 1px;
    background: linear-gradient(180deg, transparent, oklch(0.7 0.12 78 / 0.55), transparent);
    z-index: 3;
    pointer-events: none;
  }

  &__divider-sigil {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    background: var(--xx-deep);
    padding: 4px;
    border-radius: 50%;
  }

  &__textarea {
    width: 100%;
    height: 100%;
    border: none;
    outline: none;
    background: transparent;
    resize: none;
    color: var(--xx-ink);
    font-family: var(--xx-mono);
    font-size: 12px;
    line-height: 24px;
    letter-spacing: 0;
    caret-color: oklch(0.55 0.18 75);
    padding: 0;

    &::placeholder {
      color: oklch(0.55 0.04 80 / 0.6);
      font-style: italic;
    }
  }

  &__rendered {
    height: 100%;
    overflow: auto;
    color: var(--xx-ink);
    font-family: var(--xx-body);
    line-height: 1.85;
  }

  &__seal {
    position: absolute;
    top: -6px;
    right: 14px;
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
