<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import {
  SkyShell,
  TitleBar,
  TagPill,
  Sigil,
  MoodMark,
  StarTitle,
  StarButton,
  DiamondDivider,
  Kbd,
  PinIcon,
  ArchiveIcon,
} from '@/components/ornaments'
import BurnDialog from '@/components/BurnDialog.vue'
import UndoToast from '@/components/UndoToast.vue'
import { useNotesStore, type Note } from '@/stores/notes'
import { useWindowActions } from '@/composables/useWindowActions'
import { notify } from '@/composables/useNotify'

const router = useRouter()
const notesStore = useNotesStore()
const { minimize, closeWindow } = useWindowActions()
const { sorted, allTags } = storeToRefs(notesStore)

// 焚去 confirm — null = closed, Note = dialog targets that note.
const burningNote = ref<Note | null>(null)
function askBurn(note: Note) { burningNote.value = note }
// Soft-delete + 5s undo toast. Hard removal happens inside softRemove
// after the timer if the user doesn't click 撤销.
interface PendingBurn { id: string; title: string }
const pendingBurn = ref<PendingBurn | null>(null)

function confirmBurn() {
  const target = burningNote.value
  burningNote.value = null
  if (!target) return
  notesStore.softRemove(target.id)
  pendingBurn.value = { id: target.id, title: target.title }
}

function undoBurn() {
  if (!pendingBurn.value) return
  notesStore.cancelSoftRemove(pendingBurn.value.id)
  pendingBurn.value = null
}

function onBurnExpired() {
  // softRemove's own timer has fired the hard delete by now; nothing to do
  // except notify the user it's gone for real.
  if (!pendingBurn.value) return
  notify({ title: '已焚去一笺', body: pendingBurn.value.title })
  pendingBurn.value = null
}

// Which sidebar bucket is selected. Tag filters use the tag's name.
type View = 'all' | 'pinned' | 'recent' | 'archived' | { tag: string }
const view = ref<View>('all')

function viewKey(v: View): string {
  return typeof v === 'string' ? v : `tag:${v.tag}`
}
function isViewActive(v: View): boolean {
  return viewKey(view.value) === viewKey(v)
}
function setView(v: View) { view.value = v }

// ── Search ──
const query = ref('')
const searchInput = ref<HTMLInputElement | null>(null)

// Keyboard nav: `/` focuses search; arrow keys move card focus; Enter
// opens the focused card; Esc clears focus. Skipped when typing in an
// input / textarea / contentEditable.
const focusedIdx = ref(-1)

function isTypingInField(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
}

// `delta` is already a card-count offset (callers pass ±1 horizontally,
// ±3 vertically to match the 3-col grid). Kept simple — if the grid
// becomes responsive, the call sites should pass the live column count.
function moveFocus(delta: number) {
  const total = visible.value.length
  if (total === 0) return
  const cur = focusedIdx.value < 0 ? 0 : focusedIdx.value
  let next = cur + delta
  if (next < 0) next = 0
  else if (next >= total) next = total - 1
  focusedIdx.value = next
}

function onGlobalKey(e: KeyboardEvent) {
  if (isTypingInField(e.target)) return

  if (e.key === '/') {
    e.preventDefault()
    searchInput.value?.focus()
    searchInput.value?.select()
    return
  }
  if (e.key === 'Escape') {
    focusedIdx.value = -1
    return
  }
  // Arrow nav across the 3-col grid
  if (e.key === 'ArrowRight') { e.preventDefault(); moveFocus(1); return }
  if (e.key === 'ArrowLeft')  { e.preventDefault(); moveFocus(-1); return }
  if (e.key === 'ArrowDown')  { e.preventDefault(); moveFocus(3); return }
  if (e.key === 'ArrowUp')    { e.preventDefault(); moveFocus(-3); return }
  if (e.key === 'Enter') {
    if (focusedIdx.value < 0) return
    const n = visible.value[focusedIdx.value]
    if (n) {
      e.preventDefault()
      openNote(n.id)
    }
  }
}

function onSearchKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    query.value = ''
    ;(e.target as HTMLInputElement).blur()
  }
}

onMounted(() => window.addEventListener('keydown', onGlobalKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onGlobalKey))

// Sidebar tag list comes from the store's registry now (multi-tag aware).
const tagGroups = computed(() =>
  allTags.value.map((t) => ({ name: t.name, color: t.color, n: t.count }))
)

const pinnedCount = computed(() => notesStore.notes.filter((n) => n.pinned && !n.archived).length)
const recentCount = computed(() => {
  const sevenDays = Date.now() - 7 * 24 * 60 * 60 * 1000
  return notesStore.notes.filter((n) => n.updatedAt >= sevenDays && !n.archived).length
})
const archivedCount = computed(() => notesStore.notes.filter((n) => n.archived).length)
const allCount = computed(() => notesStore.notes.filter((n) => !n.archived).length)

// View bucket filter — what the sidebar picks.
function matchesView(n: Note, v: View): boolean {
  if (typeof v === 'object') return n.tags.includes(v.tag) && !n.archived
  switch (v) {
    case 'all':      return !n.archived
    case 'pinned':   return n.pinned && !n.archived
    case 'recent':   return n.updatedAt >= Date.now() - 7 * 24 * 60 * 60 * 1000 && !n.archived
    case 'archived': return n.archived
  }
}

// Search filter — substring on title + body, case-insensitive. Applied
// AFTER the view filter, so "search within current bucket" semantics.
function matchesQuery(n: Note, q: string): boolean {
  if (!q) return true
  return (
    n.title.toLowerCase().includes(q) ||
    n.body.toLowerCase().includes(q) ||
    n.tags.some((t) => t.toLowerCase().includes(q))
  )
}

const visible = computed(() => {
  const v = view.value
  const q = query.value.trim().toLowerCase()
  return sorted.value.filter((n) => matchesView(n, v) && matchesQuery(n, q))
})

// Heading + meta reflect current bucket; if searching, prepend "搜索".
const viewLabel = computed(() => {
  const v = view.value
  const base =
    typeof v === 'object'
      ? v.tag
      : { all: '星笺集', pinned: '置顶的', recent: '近七日', archived: '已封存' }[v]
  return query.value.trim() ? `${base} · 搜寻中` : base
})

function openNote(id: string) {
  notesStore.open(id)
  router.push('/editor')
}

function createAndOpen() {
  const note = notesStore.create()
  router.push('/editor')
  notify({
    title: '新的星笺已浮现',
    body: `${note.title} · 拾笔留星`,
  })
}
</script>

<template>
  <SkyShell accent="var(--xx-amber)">
    <TitleBar
      title="寻星笺 · 星笺集"
      :pinned="false"
      :show-pin="false"
      :show-mood="false"
      accent="var(--xx-amber)"
      @minimize="minimize"
      @close="closeWindow"
    />

    <div class="ds">
      <!-- sidebar -->
      <aside class="ds__sidebar xx-paper-scroll">
        <div class="ds__search" :class="{ 'ds__search--active': query }">
          <svg width="12" height="12" viewBox="0 0 14 14">
            <circle cx="6" cy="6" r="4" stroke="currentColor" stroke-width="1.2" fill="none" />
            <path d="M9 9 L12 12" stroke="currentColor" stroke-width="1.2" />
          </svg>
          <input
            ref="searchInput"
            v-model="query"
            class="ds__search-input"
            type="text"
            placeholder="觅笺…"
            spellcheck="false"
            @keydown="onSearchKey"
          />
          <button
            v-if="query"
            class="ds__search-clear"
            title="清空"
            @click="query = ''"
          >×</button>
          <Kbd v-else>/</Kbd>
        </div>

        <div>
          <div class="ds__group-label">星海</div>
          <div :class="['ds__item', { 'ds__item--active': isViewActive('all') }]" @click="setView('all')">
            <span class="ds__item-icon"><Sigil :size="11" color="var(--xx-amber)" /></span>
            <span class="ds__item-text">所有笺</span>
            <span class="ds__item-count">{{ allCount }}</span>
          </div>
          <div :class="['ds__item', { 'ds__item--active': isViewActive('pinned') }]" @click="setView('pinned')">
            <span class="ds__item-icon">
              <PinIcon :size="11" :filled="true" color="var(--xx-amber)" />
            </span>
            <span class="ds__item-text">置顶的</span>
            <span class="ds__item-count">{{ pinnedCount }}</span>
          </div>
          <div :class="['ds__item', { 'ds__item--active': isViewActive('recent') }]" @click="setView('recent')">
            <span class="ds__item-icon"><MoodMark mood="moon" :size="11" /></span>
            <span class="ds__item-text">近七日</span>
            <span class="ds__item-count">{{ recentCount }}</span>
          </div>
          <div :class="['ds__item', { 'ds__item--active': isViewActive('archived') }]" @click="setView('archived')">
            <span class="ds__item-icon">
              <ArchiveIcon :size="11" color="currentColor" />
            </span>
            <span class="ds__item-text">已封存</span>
            <span class="ds__item-count">{{ archivedCount }}</span>
          </div>
        </div>

        <div>
          <div class="ds__group-label">印记</div>
          <div
            v-for="t in tagGroups"
            :key="t.name"
            :class="['ds__item', { 'ds__item--active': isViewActive({ tag: t.name }) }]"
            @click="setView({ tag: t.name })"
          >
            <span class="ds__item-icon">
              <span class="ds__dot" :style="{ background: t.color, boxShadow: `0 0 6px ${t.color}` }" />
            </span>
            <span class="ds__item-text">{{ t.name }}</span>
            <span class="ds__item-count">{{ t.n }}</span>
          </div>
        </div>

        <div class="ds__bottom">
          <DiamondDivider width="100%" color="var(--xx-amber)" />
          <div class="ds__bottom-actions">
            <StarButton
              variant="ghost"
              accent="var(--xx-amber)"
              size="sm"
              @click="router.push('/settings')"
            >设置</StarButton>
            <StarButton
              variant="primary"
              accent="var(--xx-amber)"
              size="sm"
              @click="createAndOpen"
            >＋ 落笺</StarButton>
          </div>
        </div>
      </aside>

      <!-- main grid -->
      <main class="ds__main xx-paper-scroll">
        <div class="ds__head">
          <StarTitle :size="22">{{ viewLabel }}</StarTitle>
          <span class="ds__head-meta">共 {{ visible?.length ?? 0 }} 笺 · {{ tagGroups?.length ?? 0 }} 印</span>
        </div>

        <div v-if="(visible?.length ?? 0) === 0" class="ds__empty">
          此处尚无笺
        </div>
        <div v-else class="ds__grid">
          <div
            v-for="(n, i) in visible"
            :key="n.id"
            class="card"
            :class="{
              'card--pinned': n.pinned,
              'card--archived': n.archived,
              'card--focused': i === focusedIdx,
            }"
            @click="openNote(n.id)"
            @mouseenter="focusedIdx = i"
          >
            <div class="card__head">
              <MoodMark :mood="n.mood" :size="13" />
              <div class="card__title">{{ n.title }}</div>
              <button
                class="card__action card__action--pin"
                :class="{ 'is-active': n.pinned }"
                :title="n.pinned ? '取消置顶' : '钉到桌面'"
                @click.stop="notesStore.togglePin(n.id)"
              >
                <PinIcon
                  :size="13"
                  :filled="n.pinned"
                  :color="n.pinned ? 'var(--xx-amber)' : 'currentColor'"
                />
              </button>
              <button
                class="card__action card__action--archive"
                :class="{ 'is-active': n.archived }"
                :title="n.archived ? '取出封存' : '封存此笺'"
                @click.stop="notesStore.toggleArchive(n.id)"
              >
                <ArchiveIcon :size="13" color="currentColor" />
              </button>
              <button
                class="card__action card__action--burn"
                title="焚去此笺"
                @click.stop="askBurn(n)"
              >
                <svg width="12" height="12" viewBox="0 0 14 14">
                  <!-- lid -->
                  <path d="M2.5 3 L11.5 3 M5 3 L5 2 Q5 1.4 5.6 1.4 L8.4 1.4 Q9 1.4 9 2 L9 3"
                        stroke="currentColor" stroke-width="1" fill="none" stroke-linecap="round" />
                  <!-- body -->
                  <path d="M3 4 L11 4 L10.3 12 Q10.2 12.7 9.5 12.7 L4.5 12.7 Q3.8 12.7 3.7 12 Z"
                        stroke="currentColor" stroke-width="1" fill="none" />
                  <!-- ribs -->
                  <path d="M5.5 5.5 L5.5 11 M7 5.5 L7 11 M8.5 5.5 L8.5 11"
                        stroke="currentColor" stroke-width="0.7" opacity="0.6" />
                </svg>
              </button>
            </div>
            <div class="card__snippet">{{ notesStore.snippetOf(n.body) }}</div>
            <div class="card__foot">
              <TagPill
                v-for="t in n.tags"
                :key="t"
                :color="notesStore.tagColor(t)"
              >{{ t }}</TagPill>
              <div class="card__spacer" />
              <span class="card__date">{{ notesStore.formatDate(n.updatedAt) }}</span>
            </div>
            <Sigil :size="10" color="var(--xx-amber)" class="card__spark" />
          </div>
        </div>
      </main>
    </div>

    <BurnDialog
      v-if="burningNote"
      :title="burningNote.title"
      :mood="burningNote.mood"
      @confirm="confirmBurn"
      @cancel="burningNote = null"
    />

    <UndoToast
      v-if="pendingBurn"
      :title="`已焚去「${pendingBurn.title}」`"
      body="5 秒内可撤"
      action-label="撤销"
      @action="undoBurn"
      @expire="onBurnExpired"
    />
  </SkyShell>
</template>

<style lang="scss" scoped>
.ds {
  flex: 1;
  display: grid;
  grid-template-columns: 220px 1fr;
  min-height: 0;
  position: relative;
  z-index: 2;

  &__sidebar {
    border-right: 1px solid oklch(0.35 0.07 280 / 0.4);
    padding: 18px 14px;
    display: flex;
    flex-direction: column;
    gap: 18px;
    background: oklch(0.14 0.06 280 / 0.4);
    overflow: auto;
  }

  &__search {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 7px 10px;
    background: oklch(0.22 0.07 280 / 0.6);
    border: 1px solid oklch(0.4 0.08 280 / 0.5);
    border-radius: 6px;
    color: var(--xx-text-faint);
    font-size: 11.5px;
    transition: border-color 0.15s, box-shadow 0.15s;

    &:focus-within {
      border-color: oklch(0.7 0.12 78 / 0.6);
      box-shadow: 0 0 10px oklch(0.85 0.14 78 / 0.2);
    }
    &--active {
      border-color: oklch(0.7 0.12 78 / 0.6);
    }
  }

  &__search-input {
    flex: 1;
    min-width: 0;
    border: none;
    outline: none;
    background: transparent;
    font-family: var(--xx-hand);
    font-size: 12px;
    color: var(--xx-text);
    padding: 0;
    letter-spacing: 0.04em;
    caret-color: var(--xx-amber);

    &::placeholder { color: var(--xx-text-faint); font-style: normal; }
  }

  &__search-clear {
    background: transparent;
    border: none;
    color: var(--xx-text-faint);
    cursor: pointer;
    font-size: 14px;
    line-height: 1;
    padding: 0 4px;
    flex-shrink: 0;

    &:hover { color: var(--xx-amber); }
  }

  &__spacer { flex: 1; }

  &__group-label {
    font-family: var(--xx-title);
    font-size: 11px;
    letter-spacing: 0.3em;
    color: var(--xx-amber);
    padding: 0 4px 8px;
    border-bottom: 1px solid oklch(0.4 0.08 280 / 0.3);
    margin-bottom: 6px;
  }

  &__item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 8px;
    border-radius: 5px;
    font-size: 12px;
    color: var(--xx-text-dim);
    border-left: 2px solid transparent;
    font-family: var(--xx-body);
    letter-spacing: 0.05em;
    cursor: pointer;
    transition: background 0.15s, color 0.15s;

    &:hover { color: var(--xx-text); }

    &--active {
      color: var(--xx-text);
      background: linear-gradient(90deg, oklch(0.55 0.18 75 / 0.18), transparent);
      border-left: 2px solid var(--xx-amber);
    }
  }

  &__item-icon {
    width: 14px;
    display: inline-flex;
    justify-content: center;
  }

  &__item-text { flex: 1; }

  &__item-count {
    font-size: 10px;
    color: var(--xx-text-faint);
    font-family: var(--xx-mono);
  }

  &__dot {
    width: 7px;
    height: 7px;
    border-radius: 999px;
  }

  &__bottom { margin-top: auto; }

  &__bottom-actions {
    display: flex;
    gap: 6px;
    margin-top: 12px;

    :deep(.xx-btn) {
      flex: 1;
      justify-content: center;
    }
  }

  &__main {
    padding: 20px 24px;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  &__head {
    display: flex;
    align-items: baseline;
    gap: 12px;
  }

  &__head-meta {
    font-family: var(--xx-hand);
    font-size: 14px;
    color: var(--xx-text-faint);
    margin-left: auto;
  }

  &__grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 14px;
  }

  &__empty {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--xx-text-faint);
    font-family: var(--xx-hand);
    font-size: 14px;
    letter-spacing: 0.2em;
    padding: 80px 0;
  }

  &__item { cursor: pointer; }
}

.card {
  padding: 14px 14px 12px;
  background: linear-gradient(180deg, oklch(0.22 0.07 280 / 0.7), oklch(0.18 0.07 282 / 0.85));
  border: 1px solid oklch(0.4 0.08 280 / 0.45);
  border-radius: 10px;
  position: relative;
  min-height: 130px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  cursor: pointer;
  transition: transform 0.2s, box-shadow 0.2s, border-color 0.2s;

  &--pinned {
    border-color: oklch(0.78 0.12 78 / 0.45);
    box-shadow: 0 0 16px oklch(0.85 0.14 78 / 0.12);
  }

  &--focused {
    border-color: oklch(0.85 0.14 78 / 0.85);
    box-shadow: 0 0 0 1px oklch(0.85 0.14 78 / 0.4), 0 0 18px oklch(0.85 0.14 78 / 0.25);
  }

  &:hover {
    transform: translateY(-2px);
    border-color: oklch(0.55 0.13 290 / 0.65);
    box-shadow: 0 12px 30px -10px oklch(0.5 0.18 285 / 0.4);
  }

  &__head {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  &__title {
    font-family: var(--xx-title);
    font-size: 14px;
    color: var(--xx-text);
    letter-spacing: 0.05em;
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__action {
    width: 26px;
    height: 26px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: oklch(0.15 0.06 280 / 0.5);
    border: 1px solid oklch(0.4 0.08 280 / 0.5);
    border-radius: 6px;
    cursor: pointer;
    flex-shrink: 0;
    transition: background 0.15s, border-color 0.15s, color 0.15s, box-shadow 0.15s;
    color: var(--xx-text-faint);

    &:hover { color: var(--xx-text); border-color: oklch(0.55 0.13 290 / 0.6); }

    &--pin.is-active {
      background: oklch(0.85 0.14 78 / 0.16);
      border-color: oklch(0.85 0.14 78 / 0.6);
      box-shadow: 0 0 10px oklch(0.85 0.14 78 / 0.35);
    }

    &--archive {
      color: var(--xx-text-faint);

      &:hover {
        color: var(--xx-star);
        border-color: oklch(0.85 0.13 200 / 0.55);
        box-shadow: 0 0 10px oklch(0.85 0.13 200 / 0.3);
      }

      &.is-active {
        color: var(--xx-star);
        background: oklch(0.85 0.13 200 / 0.14);
        border-color: oklch(0.85 0.13 200 / 0.55);
        box-shadow: 0 0 10px oklch(0.85 0.13 200 / 0.3);
      }
    }

    &--burn {
      color: oklch(0.7 0.14 18 / 0.85);

      &:hover {
        color: var(--xx-rose);
        background: oklch(0.55 0.18 18 / 0.18);
        border-color: oklch(0.78 0.13 18 / 0.6);
        box-shadow: 0 0 10px oklch(0.78 0.13 18 / 0.4);
      }
    }
  }

  &__snippet {
    font-family: var(--xx-hand);
    font-size: 12.5px;
    color: var(--xx-text-dim);
    line-height: 1.6;
    flex: 1;
    overflow: hidden;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
  }

  &__foot {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  &__spacer { flex: 1; }

  &__date {
    font-family: var(--xx-mono);
    font-size: 9.5px;
    color: var(--xx-text-faint);
  }

  &__spark {
    position: absolute;
    top: 6px;
    right: 6px;
    opacity: 0.3;
  }
}
</style>
