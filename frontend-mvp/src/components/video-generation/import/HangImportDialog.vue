<script setup lang="ts">
/**
 * 从货号导入物品素材 - 可复用弹窗（业务模型：商品提取）
 *
 * 使用方：VideoGenerateConfig、PromptConfig 两个算子。
 * - 「已拼接的货号」= 已完成的「商品提取」图片素材任务（生成方式=图片拼接/AI提取），
 *   可多选勾选，确认后作为物品素材导入素材管理；
 * - 「原始图片」= 按货号拉取的原始商品图，勾选 ≤ 9 张后「开始拼接」= 新建一个
 *   商品提取（图片拼接）任务；
 * - 两类提交都会校验素材管理 9 上限（人物+场景+物品合计），超限提示并阻止提交。
 * 通过 currentCount() 反馈已占用槽位；完成后向父级 emit('complete', payload)。
 */
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { AlertTriangle, ImageIcon, Loader, RefreshCw, Search, X } from 'lucide-vue-next'
import { useHangImport, type ImportCompletePayload } from '@/composables/useHangImport'
import { GENERATION_METHOD_LABEL } from '@/mock/hang-import'

const props = defineProps<{
  open: boolean
  /** 当前已占用图片位数量（人物+场景+物品合计），用于计算剩余可选槽位 */
  currentCount: () => number
}>()

const emit = defineEmits<{
  close: []
  complete: [payload: ImportCompletePayload]
}>()

// ─── Composable 集成（解构以保持模板自动 unwrap Ref） ─────────────────────────
const {
  hangCode,
  searching,
  searchError,
  existingResults,
  rawImageGroups,
  selectedExisting,
  selectedRawImages,
  stitchTaskName,
  submitting,
  maxSelectableRawImages,
  open: openInternal,
  close: closeInternal,
  search,
  toggleExisting,
  toggleRawImage,
  submitStitch,
  submitDirectImport,
} = useHangImport({
  currentCount: () => props.currentCount(),
  onComplete: (payload) => {
    emit('complete', payload)
    emit('close')
  },
})

// ─── DOM 引用与生命周期 ──────────────────────────────────────────────────────
const dialogRef = ref<HTMLElement | null>(null)
const bodyRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)
let previousFocus: HTMLElement | null = null

// ─── 派生状态 ────────────────────────────────────────────────────────────────
const hasSearchedOnce = ref(false)

const totalRawCount = computed(() =>
  rawImageGroups.value.reduce((sum, g) => sum + g.images.length, 0),
)
/** 白底图与细节图合并成一个「原始图片」分组：按分组原顺序平铺，勾选与上限逻辑不变 */
const allRawImages = computed(() => rawImageGroups.value.flatMap((group) => group.images))
const hasResults = computed(
  () => existingResults.value.length > 0 || totalRawCount.value > 0,
)
const isSearchFailedState = computed(
  () => !searching.value && hasSearchedOnce.value && !hasResults.value && Boolean(searchError.value),
)
const isLimitWarning = computed(
  () => !searching.value && hasResults.value && Boolean(searchError.value),
)
const hardLimitReached = computed(() => maxSelectableRawImages.value === 0)

const selectionCount = computed(
  () => selectedExisting.value.length + selectedRawImages.value.length,
)
const selectedExistingCount = computed(() => selectedExisting.value.length)
const selectedRawCount = computed(() => selectedRawImages.value.length)
const summaryText = computed(() => {
  if (!selectionCount.value) return '尚未选择任何素材'
  const parts: string[] = []
  if (selectedExistingCount.value) parts.push(`已拼接 ${selectedExistingCount.value} 个`)
  if (selectedRawCount.value) parts.push(`原始图 ${selectedRawCount.value} 张`)
  return `已选 ${parts.join(' · ')}`
})
/** 直接导入：把所有已勾选条目原样入库，(已拼接 + 原始) > 0 且非忙时可点 */
const canDirectImport = computed(
  () => selectionCount.value > 0 && !submitting.value && !searching.value,
)
/** 拼接导入：仅作用于已勾选原始图，勾选原始图 > 0 且非忙时可点 */
const canStitch = computed(
  () => selectedRawCount.value > 0 && !submitting.value && !searching.value,
)

/** 单条已拼接任务是否处于勾选状态 */
function isExistingSelected(id: string): boolean {
  return selectedExisting.value.includes(id)
}

/** 单张原始图是否处于勾选状态 */
function isRawSelected(id: string): boolean {
  return selectedRawImages.value.includes(id)
}

// ─── 缩略图放大预览（lightbox）：已拼接缩略图与原始图缩略图都可点击预览 ────────
const previewSrc = ref('')
const previewAlt = ref('')
function openPreview(src: string, alt: string) {
  if (!src) return
  previewSrc.value = src
  previewAlt.value = alt
}
function closePreview() {
  previewSrc.value = ''
  previewAlt.value = ''
}

// 提交时 9 上限校验被阻止：错误提示渲染在 body 尾部，滚动到底保证可见（jsdom 无 scrollTo 时自动跳过）
watch(searchError, async (message) => {
  if (!message || searching.value || !hasResults.value) return
  await nextTick()
  const el = bodyRef.value
  if (el && typeof el.scrollTo === 'function') {
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }
})

// ─── 弹窗开关与外部 props 同步（同时接绑 keydown 监听）─────────────────────
watch(
  () => props.open,
  async (value) => {
    if (value) {
      hasSearchedOnce.value = false
      openInternal()
      previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
      window.addEventListener('keydown', keydown)
      await nextTick()
      inputRef.value?.focus()
    } else {
      window.removeEventListener('keydown', keydown)
      closeInternal()
      previousFocus?.focus()
      previousFocus = null
    }
  },
  { immediate: true },
)

// ─── 交互动作 ────────────────────────────────────────────────────────────────
async function runSearch() {
  hasSearchedOnce.value = true
  await search()
}

async function retrySearch() {
  await search()
}

/** 直接导入（不拼接）：把所有已勾选条目（已拼接 + 原始图）原样入库为素材 */
async function handleDirectImport() {
  if (!canDirectImport.value) return
  await submitDirectImport()
}

/** 拼接导入：仅对已勾选原始图新建一个商品提取·图片拼接任务 */
async function handleStitch() {
  if (!canStitch.value) return
  await submitStitch()
}

function handleOverlayClick(event: MouseEvent) {
  if (event.target !== event.currentTarget) return
  emit('close')
}

// ─── 键盘：Escape 关闭 + Tab 焦点陷阱 ────────────────────────────────────────
function keydown(event: KeyboardEvent) {
  if (!props.open) return
  if (event.key === 'Escape') {
    // 预览打开时，Esc 先关闭预览，不连带关掉整个弹窗
    if (previewSrc.value) {
      event.preventDefault()
      closePreview()
      return
    }
    event.preventDefault()
    emit('close')
    return
  }
  if (event.key !== 'Tab' || !dialogRef.value) return
  const focusables = Array.from(
    dialogRef.value.querySelectorAll<HTMLElement>(
      'button:not(:disabled),input:not(:disabled),[tabindex="0"]',
    ),
  ).filter((el) => el.tabIndex >= 0 && !el.hasAttribute('aria-hidden'))
  if (!focusables.length) return
  const first = focusables[0]
  const last = focusables[focusables.length - 1]
  const active = document.activeElement
  if (event.shiftKey && (active === first || active === dialogRef.value)) {
    event.preventDefault()
    last?.focus()
  } else if (!event.shiftKey && active === last) {
    event.preventDefault()
    first?.focus()
  }
}

onBeforeUnmount(() => {
  window.removeEventListener('keydown', keydown)
  if (props.open) previousFocus?.focus()
})
</script>

<template>
  <div v-if="open" class="hang-import-mask" @click.self="handleOverlayClick">
      <section
        ref="dialogRef"
        class="modal-layer"
        role="dialog"
        aria-modal="true"
        aria-label="从货号导入"
        data-testid="hang-import-dialog"
        tabindex="-1"
      >
        <header class="dlg-header">
          <h2>从货号导入</h2>
          <button type="button" class="icon-btn" aria-label="关闭" @click="emit('close')">
            <X :size="20" />
          </button>
        </header>

        <div ref="bodyRef" class="dlg-body">
          <!-- 检索行 -->
          <div class="search-row">
            <div class="search-field" :class="{ 'is-searching': searching }">
              <Search :size="15" />
              <input
                ref="inputRef"
                v-model="hangCode"
                type="text"
                data-testid="hang-code-input"
                placeholder="输入货号，如 EG4958 / KB2466"
                autocomplete="off"
                spellcheck="false"
                @keydown.enter.prevent="runSearch"
              />
              <kbd v-if="!hangCode" class="search-hint-kbd">Enter</kbd>
            </div>
            <button
              type="button"
              class="btn-search"
              data-testid="hang-search-btn"
              :disabled="searching || !hangCode.trim()"
              @click="runSearch"
            >
              <Loader v-if="searching" :size="14" class="spin" />
              <span>{{ searching ? '搜索中' : '搜索' }}</span>
            </button>
          </div>

          <!-- 已达上限的静态提示 -->
          <p v-if="hardLimitReached" class="cap-hint" role="status">
            <AlertTriangle :size="13" />
            <span>已达 9 张上限，请先移除其他素材</span>
          </p>

          <!-- 上限软提示（数据已返回时）：提交被 9 上限拦截时以 assertive 播报，屏幕阅读器可取到文本 -->
          <p v-else-if="isLimitWarning" class="warn-hint" role="alert">
            <AlertTriangle :size="13" />
            <span>{{ searchError }}</span>
          </p>

          <!-- 三态：检索中 -->
          <div v-if="searching" class="state-skeleton" aria-hidden="true">
            <div class="skeleton-block skeleton-row-lg"></div>
            <div class="skeleton-grid">
              <div v-for="n in 6" :key="n" class="skeleton-card" :style="{ animationDelay: `${(n - 1) * 60}ms` }"></div>
            </div>
          </div>

          <!-- 三态：检索失败（无结果 + error） -->
          <div v-else-if="isSearchFailedState" class="state-error" role="alert">
            <div class="state-error-icon"><AlertTriangle :size="20" /></div>
            <div class="state-error-body">
              <p class="state-error-msg">{{ searchError }}</p>
              <p class="state-error-hint">检查货号拼写或稍后重试</p>
            </div>
            <button type="button" class="btn-retry" @click="retrySearch">
              <RefreshCw :size="13" />
              <span>重试</span>
            </button>
          </div>

          <!-- 首次进入未检索 -->
          <div v-else-if="!hasSearchedOnce" class="state-idle">
            <div class="state-idle-art"><ImageIcon :size="22" /></div>
            <p class="state-idle-title">输入货号开始搜索</p>
            <p class="state-idle-sub">勾选原始图片直接导入或新建拼接任务</p>
          </div>

          <!-- 有结果 -->
          <template v-else>
            <!-- 已拼接结果：已完成的「商品提取」图片素材任务，可多选勾选后直接导入 -->
            <section class="group-existing">
              <header class="section-head">
                <h4>已拼接的货号</h4>
                <span class="count-badge">{{ existingResults.length }}</span>
              </header>
              <div v-if="existingResults.length" class="existing-list">
                <label
                  v-for="result in existingResults"
                  :key="result.id"
                  class="radio-item"
                  :class="{ selected: isExistingSelected(result.id) }"
                  data-testid="hang-existing-item"
                >
                  <input
                    type="checkbox"
                    :checked="isExistingSelected(result.id)"
                    :disabled="hardLimitReached"
                    @change="toggleExisting(result.id)"
                  />
                  <span class="thumb-wrap">
                    <img
                      :src="result.thumbnail"
                      :alt="result.id"
                      loading="lazy"
                      class="zoomable"
                      title="点击预览"
                      data-testid="hang-existing-thumb"
                      @click.prevent.stop="openPreview(result.thumbnail, result.id)"
                    />
                  </span>
                  <span class="existing-meta">
                    <span class="existing-time">{{ result.completedAt }}</span>
                    <span class="method-badge">{{ GENERATION_METHOD_LABEL[result.generationMethod] }}</span>
                    <span class="existing-task-id" data-testid="hang-existing-task-id">任务ID：{{ result.id }}</span>
                  </span>
                </label>
              </div>
              <p v-else class="empty-inline">该货号暂无已拼接结果</p>
            </section>

            <!-- 原始图片：按货号拉取（白底+细节已合并为一组），可多选，拼接或直接导入均仅作用于已勾选原始图 -->
            <section class="group-raw">
              <header class="section-head">
                <h4>原始图片</h4>
                <span class="count-badge">{{ totalRawCount }}</span>
              </header>
              <div v-if="totalRawCount" class="image-grid">
                <label
                  v-for="img in allRawImages"
                  :key="img.id"
                  class="image-check"
                  :class="{
                    selected: isRawSelected(img.id),
                    disabled: hardLimitReached,
                  }"
                  data-testid="hang-raw-image-item"
                >
                  <input
                    type="checkbox"
                    class="img-checkbox"
                    :checked="isRawSelected(img.id)"
                    :disabled="hardLimitReached"
                    data-testid="hang-raw-checkbox"
                    @click.stop
                    @change="toggleRawImage(img.id)"
                  />
                  <span class="img-frame">
                    <img
                      :src="img.url"
                      :alt="img.name"
                      loading="lazy"
                      class="zoomable"
                      title="点击预览"
                      data-testid="hang-raw-thumb"
                      @click.prevent.stop="openPreview(img.url, img.name)"
                    />
                  </span>
                  <span class="img-caption">
                    <span class="img-name" :title="img.source || img.name">{{ img.name }}</span>
                    <small class="img-kind">{{ img.imageKind }}</small>
                  </span>
                </label>
              </div>
              <p v-else class="empty-inline">该货号暂无可用原始图片</p>
            </section>
          </template>
        </div>

        <footer class="dlg-footer">
          <!-- 拼接任务配置：仅当已勾选原始图时出现，任务名默认含货号+时间戳、可编辑 -->
          <div v-if="selectedRawCount > 0" class="stitch-config">
            <label class="stitch-name-field">
              <span>拼接任务名称</span>
              <input
                v-model="stitchTaskName"
                type="text"
                data-testid="hang-stitch-name-input"
                placeholder="输入拼接任务名称"
                autocomplete="off"
                spellcheck="false"
              />
            </label>
            <p class="stitch-hint">拼接导入仅作用于已勾选的商品白底图/素材图，已拼接结果请使用直接导入。</p>
          </div>
          <div class="footer-bar">
            <span class="selection-summary" :class="{ 'is-empty': !selectionCount }">
              {{ summaryText }}
            </span>
            <div class="footer-actions">
              <button type="button" class="btn-cancel" :disabled="submitting" @click="emit('close')">
                取消
              </button>
              <!-- 直接导入：常驻，(已拼接+原始)>0 可点，否则置灰 -->
              <button
                type="button"
                class="btn-secondary"
                data-testid="hang-direct-import-btn"
                :disabled="!canDirectImport"
                @click="handleDirectImport"
              >
                直接导入
              </button>
              <!-- 拼接导入帮助图标 + 按钮 -->
              <span class="stitch-help-wrap" data-testid="hang-stitch-help-icon">
                <span class="stitch-help-icon" aria-label="拼接导入说明">?</span>
                <span class="stitch-help-tooltip" role="tooltip" data-testid="hang-stitch-tooltip-text">拼接导入只带入原始图片进行拼接，支持2-9张图片</span>
              </span>
              <!-- 拼接导入：常驻，仅已勾选原始图>0 可点，否则置灰 -->
              <button
                type="button"
                class="btn-primary"
                data-testid="hang-submit-btn"
                :disabled="!canStitch"
                @click="handleStitch"
              >
                <Loader v-if="submitting" :size="14" class="spin" />
                <span>{{ submitting ? '处理中' : '拼接导入' }}</span>
              </button>
            </div>
          </div>
        </footer>
      </section>

      <!-- 缩略图放大预览（lightbox）：已拼接/原始图缩略图点击后展示 -->
      <div
        v-if="previewSrc"
        class="hang-preview-overlay"
        data-testid="hang-image-preview"
        role="dialog"
        aria-modal="true"
        aria-label="图片预览"
        @click.self="closePreview"
      >
        <button
          type="button"
          class="hang-preview-close"
          aria-label="关闭预览"
          data-testid="hang-image-preview-close"
          @click="closePreview"
        >
          <X :size="22" />
        </button>
        <img :src="previewSrc" :alt="previewAlt" class="hang-preview-img" />
        <p v-if="previewAlt" class="hang-preview-caption">{{ previewAlt }}</p>
      </div>
  </div>
</template>

<style scoped>
/* ── Palette（对齐线上 aiwork 设计规范：近黑主色 + 中性灰阶，蓝色不参与主色） ── */
.hang-import-mask {
  --hi-accent: #111;
  --hi-accent-strong: #000;
  --hi-accent-soft: #f5f5f5;
  --hi-accent-ring: rgba(17, 17, 17, 0.12);
  --hi-border: #e5e5e5;
  --hi-border-strong: #dfe2e6;
  --hi-border-card: #f1f1f1;
  --hi-surface: #fbfbfb;
  --hi-surface-muted: #f5f5f5;
  --hi-text: #0a0a0a;
  --hi-text-muted: #737373;
  --hi-text-subtle: #999;
  --hi-danger: #e7000b;
  --hi-warn-bg: #fef2f2;
  --hi-warn-fg: #b91c1c;
  /* 圆角阶梯：弹窗 24 / 中型容器 12 / 控件 8 / 小标签 4-6 */
  --hi-radius: 12px;
  --hi-radius-sm: 8px;
  --hi-radius-modal: 24px;
  --hi-shadow-card: 0 3px 16px 0 #f8f8f8;
  --hi-shadow-card-hover: 0 4px 20px 0 rgba(0, 0, 0, 0.06);
}

/* ── Mask & Panel ──────────────────────────────────────────────────────────── */
.hang-import-mask {
  position: fixed;
  inset: 0;
  z-index: 2100; /* 盖过素材管理抽屉（2000）：货号弹窗从抽屉内打开 */
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(15, 23, 42, 0.42);
  backdrop-filter: blur(2px);
  box-sizing: border-box;
}
.modal-layer {
  display: flex;
  flex-direction: column;
  width: min(740px, calc(100vw - 48px));
  max-height: min(806px, calc(100vh - 48px));
  background: #fff;
  border: 1px solid var(--hi-border-card);
  border-radius: var(--hi-radius-modal);
  box-shadow: 0 24px 60px -20px rgba(0, 0, 0, 0.25), 0 8px 20px -8px rgba(0, 0, 0, 0.12);
  color: var(--hi-text);
  font-size: 14px;
  line-height: 1.5;
  overflow: hidden;
  outline: none;
  box-sizing: border-box;
}

/* ── Header（线上 .vg-import 实测：标题 18px/500/26px，Close 绝对定位 top14/right18）── */
.dlg-header {
  position: relative;
  display: flex;
  align-items: center;
  min-height: 56px;
  gap: 16px;
  padding: 17px 64px 15px 24px;
  border-bottom: 1px solid #eaeaea;
  flex-shrink: 0;
  box-sizing: border-box;
}
.dlg-header h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 500;
  line-height: 26px;
  color: #111;
}
.dlg-header .icon-btn {
  position: absolute;
  top: 14px;
  right: 18px;
  width: 32px;
  height: 32px;
}
.icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: var(--hi-radius-sm);
  background: transparent;
  color: var(--hi-text-muted);
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}
.icon-btn:hover { background: var(--hi-surface-muted); color: var(--hi-text); }
.icon-btn:focus-visible { outline: 2px solid var(--hi-accent); outline-offset: 2px; }

/* ── Body ──────────────────────────────────────────────────────────────────── */
.dlg-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 20px 24px 8px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

/* Search row */
.search-row {
  display: flex;
  gap: 10px;
  align-items: stretch;
}
.search-field {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 12px;
  border: 1px solid var(--hi-border-strong);
  border-radius: var(--hi-radius-sm);
  background: #fff;
  color: var(--hi-text-muted);
  transition: border-color 120ms ease, box-shadow 120ms ease;
}
.search-field:focus-within {
  border-color: var(--hi-accent);
  box-shadow: 0 0 0 3px var(--hi-accent-ring);
}
.search-field.is-searching { border-color: var(--hi-accent); }
.search-field input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: 0;
  outline: none;
  background: transparent;
  font: inherit;
  font-size: 14px;
  color: var(--hi-text);
}
.search-field input::placeholder { color: var(--hi-text-subtle); }
.search-hint-kbd {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10px;
  padding: 2px 6px;
  border: 1px solid var(--hi-border);
  border-radius: 4px;
  color: var(--hi-text-subtle);
  background: var(--hi-surface-muted);
}
.btn-search {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  padding: 0 16px;
  border: 1px solid transparent;
  border-radius: var(--hi-radius-sm);
  background: var(--hi-accent);
  color: #fff;
  font: inherit;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 120ms ease, transform 80ms ease;
}
.btn-search:hover:not(:disabled) { background: var(--hi-accent-strong); border-color: var(--hi-accent-strong); }
.btn-search:active:not(:disabled) { transform: translateY(1px); }
.btn-search:disabled { background: #e5e5e5; border-color: #e5e5e5; color: var(--hi-text-subtle); cursor: not-allowed; }
.btn-search:focus-visible { outline: 2px solid var(--hi-accent); outline-offset: 2px; }

/* Cap hint */
.cap-hint,
.warn-hint {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: -6px 0 0;
  padding: 8px 12px;
  border-radius: var(--hi-radius-sm);
  font-size: 12px;
  line-height: 18px;
}
.cap-hint {
  background: var(--hi-surface-muted);
  color: var(--hi-text-muted);
}
.warn-hint {
  background: var(--hi-warn-bg);
  color: var(--hi-warn-fg);
}

/* ── Skeleton ──────────────────────────────────────────────────────────────── */
.state-skeleton {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.skeleton-block,
.skeleton-card {
  background: linear-gradient(90deg, #f5f5f5 0%, #ebebeb 40%, #f5f5f5 80%);
  background-size: 400px 100%;
  border-radius: var(--hi-radius-sm);
  animation: hi-shimmer 1.4s linear infinite;
}
.skeleton-row-lg { height: 56px; }
.skeleton-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.skeleton-card { height: 128px; }
@keyframes hi-shimmer {
  0%   { background-position: -400px 0; }
  100% { background-position: 400px 0; }
}

/* ── Error state ───────────────────────────────────────────────────────────── */
.state-error {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
  border: 1px solid #fbd5d5;
  border-radius: var(--hi-radius);
  background: var(--hi-warn-bg);
}
.state-error-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: #fee2e2;
  color: var(--hi-danger);
  flex-shrink: 0;
}
.state-error-body { flex: 1; min-width: 0; }
.state-error-msg { margin: 0; color: var(--hi-warn-fg); font-weight: 500; }
.state-error-hint { margin: 2px 0 0; color: var(--hi-text-muted); font-size: 12px; }
.btn-retry {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 32px;
  padding: 0 16px;
  border: 1px solid var(--hi-border-strong);
  border-radius: var(--hi-radius-sm);
  background: var(--hi-surface);
  color: var(--hi-accent);
  font: inherit;
  font-size: 14px;
  cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease;
}
.btn-retry:hover { background: var(--hi-surface-muted); border-color: var(--hi-border); }
.btn-retry:focus-visible { outline: 2px solid var(--hi-accent); outline-offset: 2px; }

/* ── Idle state ────────────────────────────────────────────────────────────── */
.state-idle {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 44px 20px 36px;
  text-align: center;
}
.state-idle-art {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: var(--hi-surface-muted);
  color: var(--hi-text-muted);
  margin-bottom: 6px;
}
.state-idle-title { margin: 0; font-size: 14px; font-weight: 500; color: var(--hi-text); }
.state-idle-sub { margin: 0; font-size: 12px; color: var(--hi-text-muted); }

/* ── Sections ──────────────────────────────────────────────────────────────── */
.group-existing,
.group-raw {
  display: flex;
  flex-direction: column;
  gap: 10px;
  animation: hi-rise 320ms ease-out both;
}
.group-raw { animation-delay: 60ms; }
.section-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
}
.section-head h4 {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--hi-text);
  letter-spacing: -0.005em;
}
.count-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 4px;
  background: var(--hi-surface-muted);
  color: var(--hi-text-muted);
  font-size: 12px;
  font-weight: 600;
  line-height: 18px;
}
.empty-inline {
  margin: 0;
  padding: 20px 12px;
  border: 1px dashed var(--hi-border-strong);
  border-radius: var(--hi-radius);
  text-align: center;
  color: var(--hi-text-muted);
  font-size: 12px;
}
@keyframes hi-rise {
  from { opacity: 0; transform: translateY(6px); }
  to   { opacity: 1; transform: none; }
}

/* Existing list */
.existing-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.radio-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border: 1px solid var(--hi-border-card);
  border-radius: var(--hi-radius);
  background: #fff;
  box-shadow: var(--hi-shadow-card);
  cursor: pointer;
  transition: border-color 120ms ease, background-color 120ms ease, box-shadow 120ms ease;
}
.radio-item:hover {
  border-color: var(--hi-border);
  box-shadow: var(--hi-shadow-card-hover);
}
.radio-item.selected {
  border-color: var(--hi-accent);
  background: var(--hi-accent-soft);
  box-shadow: none;
}
.radio-item input[type='checkbox'] {
  appearance: none;
  -webkit-appearance: none;
  width: 16px;
  height: 16px;
  margin: 0;
  border: 1.5px solid var(--hi-border-strong);
  border-radius: 4px;
  background: #fff;
  flex-shrink: 0;
  position: relative;
  cursor: pointer;
  transition: border-color 120ms ease, background-color 120ms ease;
}
.radio-item input[type='checkbox']:checked {
  border-color: var(--hi-accent);
  background: var(--hi-accent);
}
.radio-item input[type='checkbox']:checked::after {
  content: '';
  position: absolute;
  left: 4.5px;
  top: 1.5px;
  width: 5px;
  height: 9px;
  border: solid #fff;
  border-width: 0 1.8px 1.8px 0;
  transform: rotate(45deg);
  box-sizing: border-box;
}
.radio-item input[type='checkbox']:disabled {
  cursor: not-allowed;
  background: var(--hi-surface-muted);
  border-color: var(--hi-border);
}
.radio-item input[type='checkbox']:focus-visible {
  outline: 2px solid var(--hi-accent);
  outline-offset: 2px;
}
.thumb-wrap {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: var(--hi-radius-sm);
  overflow: hidden;
  background: var(--hi-surface-muted);
  flex-shrink: 0;
}
.thumb-wrap img { width: 100%; height: 100%; object-fit: cover; }
.zoomable { cursor: zoom-in; }
.existing-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
  color: var(--hi-text-muted);
}
.existing-time {
  font-variant-numeric: tabular-nums;
  color: var(--hi-text);
}
.method-badge {
  display: inline-flex;
  align-items: center;
  padding: 0 6px;
  border: 1px solid var(--hi-border);
  border-radius: 4px;
  background: var(--hi-surface-muted);
  color: var(--hi-text-muted);
  font-size: 10px;
  line-height: 16px;
  flex-shrink: 0;
}
.existing-task-id {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  color: var(--hi-text-subtle);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 55%;
}

/* Raw image grid */
.image-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.image-check {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  padding: 12px;
  border: 1px solid var(--hi-border-card);
  border-radius: var(--hi-radius);
  background: #fff;
  box-shadow: var(--hi-shadow-card);
  cursor: pointer;
  transition: border-color 120ms ease, background-color 120ms ease, box-shadow 120ms ease;
}
.image-check:hover:not(.disabled) {
  border-color: var(--hi-border);
  box-shadow: var(--hi-shadow-card-hover);
}
.image-check.selected {
  border-color: var(--hi-accent);
  background: var(--hi-accent-soft);
  box-shadow: none;
}
.image-check.disabled {
  cursor: not-allowed;
  opacity: 0.5;
}
.image-check input[type='checkbox'] {
  position: absolute;
  top: 18px;
  left: 18px;
  z-index: 2;
  appearance: none;
  -webkit-appearance: none;
  width: 18px;
  height: 18px;
  margin: 0;
  border: 1.8px solid rgba(255, 255, 255, 0.85);
  border-radius: 4px;
  background: rgba(255, 255, 255, 0.7);
  backdrop-filter: blur(2px);
  cursor: pointer;
  transition: border-color 120ms ease, background-color 120ms ease, box-shadow 120ms ease;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.12);
}
/* hover 轻反馈仅作用于未选中项：:not(:checked) 收窄特异性，避免白底盖过选中态主题色（回归修复） */
.image-check input[type='checkbox']:not(:checked):hover:not(:disabled) {
  border-color: var(--hi-accent);
  background: #fff;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.16);
}
.image-check input[type='checkbox']:checked {
  border-color: var(--hi-accent);
  background: var(--hi-accent);
}
/* 选中态在悬停下保持主题色（box-shadow 提升手感，background/border 不被 hover 白底覆盖） */
.image-check input[type='checkbox']:checked:hover:not(:disabled) {
  border-color: var(--hi-accent);
  background: var(--hi-accent);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.16);
}
.image-check input[type='checkbox']:checked::after {
  content: '';
  position: absolute;
  left: 5px;
  top: 1.5px;
  width: 5.5px;
  height: 10px;
  border: solid #fff;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
  box-sizing: border-box;
}
.image-check input[type='checkbox']:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}
.image-check input[type='checkbox']:focus-visible {
  outline: 2px solid var(--hi-accent);
  outline-offset: 2px;
}
.img-frame {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  aspect-ratio: 1 / 1;
  border-radius: var(--hi-radius-sm);
  overflow: hidden;
  background: var(--hi-surface-muted);
  color: var(--hi-text-subtle);
}
.img-frame img { width: 100%; height: 100%; object-fit: cover; }
.img-caption {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 1px;
}
.img-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: var(--hi-text);
}
.img-kind {
  font-size: 10px;
  color: var(--hi-text-subtle);
}

/* ── Footer（两颗常驻按钮 + 拼接任务配置区，纵向堆叠）──────────────────────── */
.dlg-footer {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px 24px 20px;
  border-top: 1px solid var(--hi-border);
  background: var(--hi-surface);
  flex-shrink: 0;
}
/* 拼接任务配置区：仅当已勾选原始图时出现（任务名 + 提示小字）*/
.stitch-config {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid var(--hi-border-card);
  border-radius: var(--hi-radius-sm);
  background: #fff;
}
.stitch-name-field {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  color: var(--hi-text-muted);
}
.stitch-name-field > span { flex-shrink: 0; }
.stitch-name-field input {
  flex: 1;
  min-width: 0;
  height: 30px;
  padding: 0 10px;
  border: 1px solid var(--hi-border-strong);
  border-radius: 6px;
  background: var(--hi-surface);
  color: var(--hi-text);
  font: inherit;
  font-size: 13px;
  outline: none;
}
.stitch-name-field input:focus-visible {
  border-color: var(--hi-accent);
  box-shadow: 0 0 0 3px var(--hi-accent-ring);
}
.stitch-hint {
  margin: 0;
  font-size: 11px;
  line-height: 1.5;
  color: var(--hi-text-subtle);
}
/* 主操作行：左统计摘要、右按钮组（承接原 footer 横向布局）*/
.footer-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.selection-summary {
  font-size: 12px;
  color: var(--hi-text-muted);
  font-variant-numeric: tabular-nums;
}
.selection-summary.is-empty { color: var(--hi-text-subtle); }
.footer-actions { display: flex; align-items: center; gap: 8px; }
/* 拼接导入帮助图标 + CSS hover tooltip */
.stitch-help-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
}
.stitch-help-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 1.2px solid var(--hi-text-muted);
  color: var(--hi-text-muted);
  font-size: 10px;
  font-weight: 700;
  line-height: 1;
  cursor: help;
  user-select: none;
  transition: color 120ms ease, border-color 120ms ease;
}
.stitch-help-icon:hover {
  color: var(--hi-accent);
  border-color: var(--hi-accent);
}
.stitch-help-tooltip {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 50%;
  transform: translateX(-50%);
  white-space: nowrap;
  padding: 6px 10px;
  border-radius: 6px;
  background: var(--hi-accent);
  color: #fff;
  font-size: 11px;
  font-weight: 400;
  line-height: 1.4;
  pointer-events: none;
  opacity: 0;
  transition: opacity 140ms ease;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.18);
}
.stitch-help-tooltip::after {
  content: '';
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translateX(-50%);
  border: 5px solid transparent;
  border-top-color: var(--hi-accent);
}
.stitch-help-wrap:hover .stitch-help-tooltip {
  opacity: 1;
}
.btn-cancel,
.btn-primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  min-width: 76px;
  padding: 0 16px;
  border-radius: var(--hi-radius-sm);
  font: inherit;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease, transform 80ms ease;
}
.btn-cancel {
  border: 1px solid var(--hi-border-strong);
  background: var(--hi-surface);
  color: var(--hi-accent);
}
.btn-cancel:hover:not(:disabled) { background: var(--hi-surface-muted); border-color: var(--hi-border); }
.btn-cancel:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-primary {
  border: 1px solid transparent;
  background: var(--hi-accent);
  color: #fff;
}
.btn-primary:hover:not(:disabled) {
  background: var(--hi-accent-strong);
  border-color: var(--hi-accent-strong);
}
.btn-primary:active:not(:disabled) { transform: translateY(1px); }
.btn-primary:disabled {
  background: #e5e5e5;
  border-color: #e5e5e5;
  color: var(--hi-text-subtle);
  cursor: not-allowed;
}
.btn-secondary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  min-width: 76px;
  padding: 0 16px;
  border: 1px solid var(--hi-accent);
  border-radius: var(--hi-radius-sm);
  background: #fff;
  color: var(--hi-accent);
  font: inherit;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease, transform 80ms ease;
}
.btn-secondary:hover:not(:disabled) { background: var(--hi-accent-soft); }
.btn-secondary:active:not(:disabled) { transform: translateY(1px); }
.btn-secondary:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-secondary:focus-visible {
  outline: 2px solid var(--hi-accent);
  outline-offset: 2px;
}
.btn-cancel:focus-visible,
.btn-primary:focus-visible,
.btn-search:focus-visible {
  outline: 2px solid var(--hi-accent);
  outline-offset: 2px;
}

/* ── 缩略图放大预览（lightbox，层级高于弹窗 2100）───────────────────── */
.hang-preview-overlay {
  position: fixed;
  inset: 0;
  z-index: 2200;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding: 48px;
  background: rgba(10, 10, 10, 0.72);
  backdrop-filter: blur(3px);
  box-sizing: border-box;
}
.hang-preview-img {
  max-width: min(90vw, 900px);
  max-height: 78vh;
  object-fit: contain;
  border-radius: 8px;
  background: #fff;
  box-shadow: 0 24px 60px -20px rgba(0, 0, 0, 0.5);
}
.hang-preview-caption {
  margin: 0;
  max-width: 90vw;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.86);
  word-break: break-all;
}
.hang-preview-close {
  position: absolute;
  top: 20px;
  right: 24px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border: 0;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
  cursor: pointer;
  transition: background-color 120ms ease;
}
.hang-preview-close:hover { background: rgba(255, 255, 255, 0.26); }
.hang-preview-close:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 2px;
}

/* ── Motion reduction ──────────────────────────────────────────────────────── */
@media (prefers-reduced-motion: reduce) {
  .skeleton-block, .skeleton-card, .group-existing, .group-raw, .stitch-help-tooltip {
    animation: none !important;
    transition: none !important;
  }
}

/* ── Responsive ────────────────────────────────────────────────────────────── */
@media (max-width: 600px) {
  .hang-import-mask { padding: 12px; }
  .modal-layer { border-radius: 16px; }
  .dlg-header, .dlg-body, .dlg-footer { padding-left: 16px; padding-right: 16px; }
  .image-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .search-row { flex-direction: column; }
  .dlg-footer { flex-direction: column; align-items: stretch; }
  .footer-actions { justify-content: flex-end; }
}
</style>
