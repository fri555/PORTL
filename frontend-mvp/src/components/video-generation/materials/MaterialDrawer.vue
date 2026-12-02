<script setup lang="ts">
/**
 * 素材管理 - 右侧侧边抽屉（对齐线上 aiwork.tianmagroup.com 实测结构）
 *
 * 使用方：VideoGenerateConfig（视频生成，5 tab）、PromptConfig（视频提示词生成，3 tab）。
 * items 直接透传父级响应式数组并原地增删（保存/关闭即回写，不做深拷贝，避免
 * Vue 响应式对象被 structuredClone 后同步失效的历史问题）；上限与既有计数口径由父级沿用。
 * 图片类 tab 提供两颗动作按钮：添加X图片 / 从货号导入（「从图片生成任务导入」已按批注下线）。
 * 关闭：右上角 Close、「保存」，或点击抽屉外的空白遮罩。
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { Film, ImageOff, Music, Plus, ScanLine, Trash2, X } from 'lucide-vue-next'
import HangImportDialog from '../import/HangImportDialog.vue'
import type { ImportCompletePayload } from '@/composables/useHangImport'
import {
  IMAGE_CATEGORIES,
  PROMPT_TABS,
  VIDEO_GENERATE_TABS,
  type DrawerMaterial,
  type MaterialCategory,
} from './material-types'

/** 卡片名称输入框的字数上限（线上实测：框内右下角 N/32） */
const NAME_MAX_LENGTH = 32

const props = withDefaults(
  defineProps<{
    open: boolean
    /** video-generate=人物/场景/物品/视频/音频；prompt=人物/场景/物品 */
    mode: 'video-generate' | 'prompt'
    /** 父级 materials / references 数组本体（原地增删） */
    items: DrawerMaterial[]
    /** 素材总量上限（人物+场景+物品等合计），沿用两页既有限额 9 */
    limit?: number
    /** 从货号导入弹窗的槽位计数口径（与迁移前保持同一表达式） */
    currentCount: () => number
    /** prompt 模式：参考图需要扩展名与 10MB 校验、名称去重 */
    strictImages?: boolean
  }>(),
  { limit: 9, strictImages: false },
)
const emit = defineEmits<{ close: [] }>()

// ─── tab 与分类 ──────────────────────────────────────────────────────────────
const tabs = computed<MaterialCategory[]>(() =>
  props.mode === 'prompt' ? PROMPT_TABS : VIDEO_GENERATE_TABS,
)
const activeTab = ref<MaterialCategory>('人物')
const isImageTab = computed(() => IMAGE_CATEGORIES.includes(activeTab.value))

function categoryOf(item: DrawerMaterial): MaterialCategory {
  if (item.category) return item.category
  if (item.type?.startsWith('video/')) return '视频'
  if (item.type?.startsWith('audio/')) return '音频'
  return '物品'
}
const countOf = (category: MaterialCategory) =>
  props.items.filter((item) => categoryOf(item) === category).length
/**
 * 当前 tab 的行列表：index 始终指向 items 数组本体（删除/改名直接回写父级响应式数组），
 * ordinal 是该素材在所属分类内的序号，用作 aria-label 与删除提示。
 */
const tabItems = computed(() => {
  const rows: Array<{ item: DrawerMaterial; index: number; ordinal: number }> = []
  const seen = new Map<MaterialCategory, number>()
  props.items.forEach((item, index) => {
    const category = categoryOf(item)
    if (category !== activeTab.value) return
    const ordinal = (seen.get(category) ?? 0) + 1
    seen.set(category, ordinal)
    rows.push({ item, index, ordinal })
  })
  return rows
})

/**
 * 新素材的默认名称 = 当前分类内的序号（截图里输入框显示的就是序号）。
 * prompt 模式下名称会参与 @提及与「参考图名称不能重复」校验，所以跨分类也要保证唯一。
 */
function nextOrdinalName(category: MaterialCategory): string {
  const taken = new Set(props.items.map((item) => item.name))
  let ordinal = props.items.filter((item) => categoryOf(item) === category).length + 1
  if (props.strictImages) {
    while (taken.has(String(ordinal))) ordinal += 1
  }
  return String(ordinal)
}

/** 卡片下方状态标签文案：按加入通路区分「已添加 / 已导入 / 拼接中」
 * source='task' 是历史素材（旧「从图片生成任务导入」入口遗留）的只读回显取值，
 * 该入口已下线，此处仅保留展示映射，不再有写入方。 */
function statusText(item: DrawerMaterial): string {
  if (item.stitching) return '拼接中'
  return item.source === 'local' ? '已添加' : '已导入'
}

// ─── 提示文案 ────────────────────────────────────────────────────────────────
const addLabel = computed(() =>
  isImageTab.value ? `添加${activeTab.value}图片` : activeTab.value === '视频' ? '添加视频' : '添加音频',
)
const acceptOf = computed(() =>
  isImageTab.value ? 'image/*' : activeTab.value === '视频' ? 'video/*' : 'audio/*',
)
const limitText = computed(() =>
  isImageTab.value
    ? `人物/场景/物品合计最多${props.limit}张，单张≤10MB，支持JPG/PNG`
    : `素材合计最多 ${props.limit} 个`,
)
const emptyText = computed(() =>
  isImageTab.value ? `暂无${activeTab.value}素材，点击上方按钮添加或导入` : `暂无${activeTab.value}素材，点击上方按钮添加`,
)

// ─── 本地添加（隐藏 file input，按当前 tab 校验） ────────────────────────────
const fileInput = ref<HTMLInputElement | null>(null)
const reading = ref(false)
const notice = ref('')

function readDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('读取失败'))
    reader.readAsDataURL(file)
  })
}

function triggerAdd() {
  fileInput.value?.click()
}

async function onFiles(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  notice.value = ''
  reading.value = true
  const errors: string[] = []
  try {
    for (const file of files) {
      if (props.items.length >= props.limit) {
        errors.push(props.strictImages ? `参考图最多 ${props.limit} 张` : `素材最多 ${props.limit} 个`)
        break
      }
      if (isImageTab.value) {
        if (props.strictImages) {
          if (!/\.(jpg|jpeg|png|webp|gif|bmp)$/i.test(file.name)) {
            errors.push(`${file.name}：仅支持 jpg/jpeg/png/webp/gif/bmp 图片`)
            continue
          }
          if (file.size > 10 * 1024 * 1024) {
            errors.push(`${file.name}：图片大小不能超过 10MB`)
            continue
          }
        } else if (!file.type.startsWith('image/')) {
          errors.push(`${file.name}：当前分类仅支持图片`)
          continue
        }
      } else if (
        activeTab.value === '视频' &&
        !file.type.startsWith('video/')
      ) {
        errors.push(`${file.name}：当前分类仅支持视频`)
        continue
      } else if (
        activeTab.value === '音频' &&
        !file.type.startsWith('audio/')
      ) {
        errors.push(`${file.name}：当前分类仅支持音频`)
        continue
      }
      try {
        const uri = await readDataUrl(file)
        const category = activeTab.value
        props.items.push({
          name: nextOrdinalName(category),
          uri,
          type: file.type,
          category,
          source: 'local',
          origin: file.name,
          // 人物类本地图片在原型里视为已通过真人认证（对齐线上卡片上的绿色认证标签）
          verified: category === '人物',
        })
      } catch {
        errors.push(`${file.name}：读取失败，请重新选择`)
      }
    }
  } finally {
    reading.value = false
    input.value = ''
    notice.value = errors.join('；')
  }
}

// ─── 从货号导入（抽屉内图片类 tab 的第 2 颗动作按钮） ──────────────────────
const hangOpen = ref(false)

/**
 * 拼接模拟定时器集合。
 * 本期不依赖 localStorage 恢复，离页或组件卸载时 clear。
 */
const stitchTimers = new Set<number>()

/** 拼接占位行的溯源 key（用于定时器回调中定位条目，比 index 更鲁棒）
 * R6：回退统一采用完整 taskId，避免长 ID 时 slice(-4) 后缀碰撞导致定位错位。 */
function stitchKeyOf(payload: ImportCompletePayload): string {
  return payload.taskName ?? `拼接任务 ${payload.taskId ?? ''}`
}

/** 代表图为空时的可见占位（R8）：灰底 + 山形/太阳图标，与 1×1 透明像素区分，避免“图已到位却看不见”的误判 */
const STITCH_FALLBACK_PLACEHOLDER = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 96 96'>" +
    "<rect width='96' height='96' fill='#f5f5f5'/>" +
    "<path d='M22 70l20-24 14 16 10-12 14 20z' fill='#a3a3a3'/>" +
    "<circle cx='34' cy='32' r='6' fill='#a3a3a3'/>" +
    "</svg>",
)}`

/** 拼接完成后的代表图：取参与拼接的第一张原始图 URL；空图时回退为可见占位 SVG（非透明 1×1） */
function stitchRepresentative(payload: ImportCompletePayload): string {
  return payload.images[0]?.url ?? STITCH_FALLBACK_PLACEHOLDER
}

/**
 * 货号导入语义上产出「物品素材」：统一落到物品 tab 并切换过去，避免停留在人物/场景页签却看不到结果。
 *
 * 判重策略（决策2）：
 * - direct/existing/raw-direct：按 URL（uri 字段）与现有物品列表比对，命中已存在则跳过；
 * - stitch：按 taskName（origin 字段）比对，同名任务已存在则跳过。
 * 跳过数量 > 0 时写入 notice 提示「已跳过 N 项重复导入」；全部有效导入时清空 notice。
 *
 * 拼接模拟闭环（决策1）：
 * - stitch 建占位行后，起一个 3s 定时器模拟异步完成，把该行的 stitching 置为 false、
 *   uri 填入参与拼接的代表图，状态文案随之由「拼接中」变为「已导入」；
 * - 定时器在组件卸载时全部 clear；本期不做离页恢复与跨会话持久化。
 */
function onHangComplete(payload: ImportCompletePayload) {
  // R7：每次回调进入先重置 notice，避免上一轮提示残留到本次无提示的分支
  notice.value = ''
  // direct（直接导入：已拼接结果 + 原始图均原样入库、不拼接），以及历史的 existing / raw-direct，
  // 都是带图的成品素材，逐张入库；靠 origin 文案（-已拼接 / -原始图直导 / 原始名）区分来源，悬浮可回溯。
  if (payload.type === 'direct' || payload.type === 'existing' || payload.type === 'raw-direct') {
    // 收集现有 URI 集合，用于判重（URL 优先）
    const existingUris = new Set(
      props.items.map((item) => item.uri).filter((u): u is string => Boolean(u)),
    )
    let skipped = 0
    let added = 0
    for (const img of payload.images) {
      if (props.items.length >= props.limit) break
      // 判重：URL 命中已存在条目则跳过，不新增
      if (img.url && existingUris.has(img.url)) {
        skipped++
        continue
      }
      if (img.url) existingUris.add(img.url)
      props.items.push({
        name: nextOrdinalName('物品'),
        uri: img.url,
        type: 'image',
        category: '物品',
        source: 'hang',
        origin: img.name,
      })
      added++
    }
    // R7：满额丢弃与判重跳过同时存在时，两段提示拼接，不默默吞回尾部条目
    const droppedByLimit = Math.max(0, payload.images.length - skipped - added)
    const tips: string[] = []
    if (skipped > 0) tips.push(`已跳过 ${skipped} 项重复导入`)
    if (droppedByLimit > 0) {
      tips.push(`素材管理最多 ${props.limit} 张，剩余 ${droppedByLimit} 项未导入，请先移除部分素材`)
    }
    notice.value = tips.join('；')
  } else if (payload.type === 'stitch') {
    // 拼接任务名（origin 溯源 key）：用于判重与定时器回调定位
    const taskName = payload.taskName
    const originKey = stitchKeyOf(payload)
    // 判重：同 taskName 已入库则跳过（无论是否仍拼接中，避免重复占槽）
    const isDuplicate = Boolean(taskName) && props.items.some((item) => item.origin === taskName)
    if (isDuplicate) {
      notice.value = '已跳过 1 项重复导入'
    } else if (props.items.length >= props.limit) {
      // R7：满额时新建拼接任务会被静默丢弃，给统一口径的拒绝提示
      notice.value = `素材管理最多 ${props.limit} 个素材，无法再新建拼接任务，请先移除部分素材`
    } else {
      // 拼接任务名同时作为卡片「名称」输入框的默认值与 tooltip 溯源字段（仍可编辑）；
      // 无 taskName 的旧载荷回退：名称用序号、origin 用短 ID 文案，保持向后兼容
      const representativeUri = stitchRepresentative(payload)
      props.items.push({
        name: taskName ?? nextOrdinalName('物品'),
        uri: '',
        type: 'image',
        stitching: true,
        category: '物品',
        source: 'hang',
        origin: originKey,
      })
      // 决策1：3s 定时器模拟异步拼接完成，将占位行转为可用图片素材
      const timer = window.setTimeout(() => {
        stitchTimers.delete(timer)
        // 按 origin key 查找（比 index 更鲁棒：期间用户可能删除其他条目）
        const idx = props.items.findIndex(
          (item) => item.stitching && item.origin === originKey,
        )
        if (idx !== -1) {
          // 通过索引替换触发 Vue 响应式更新，状态文案「拼接中」→「已导入」
          props.items[idx] = {
            ...props.items[idx]!,
            stitching: false,
            uri: representativeUri,
          }
        }
      }, 3000)
      stitchTimers.add(timer)
    }
  }
  hangOpen.value = false
  activeTab.value = '物品'
}

// ─── 组件卸载：清理所有待触发的拼接模拟定时器 ──────────────────────────────
onBeforeUnmount(() => {
  for (const timer of stitchTimers) {
    clearTimeout(timer)
  }
  stitchTimers.clear()
})

// ─── 开关同步：每次打开回到默认「人物」tab ──────────────────────────────────
watch(
  () => props.open,
  (value) => {
    if (value) {
      activeTab.value = '人物'
      hangOpen.value = false
      notice.value = ''
    }
  },
)
</script>

<template>
  <div v-if="open" class="vg-asset-mask">
    <div class="vg-asset-mask__overlay" aria-hidden="true" @click="emit('close')" />
    <section class="vg-asset" role="dialog" aria-modal="true" aria-label="素材管理" data-testid="material-drawer">
      <header class="vg-asset__head">
        <h2>素材管理</h2>
      </header>
      <button type="button" class="vg-asset__close" aria-label="Close" data-testid="material-drawer-close" @click="emit('close')">
        <X :size="20" />
      </button>

      <div class="vg-asset__tabs" role="tablist" aria-label="素材分类">
        <button
          v-for="tab in tabs"
          :key="tab"
          type="button"
          role="tab"
          class="vg-asset__tab"
          :class="{ active: activeTab === tab }"
          :aria-selected="activeTab === tab"
          @click="activeTab = tab"
        >
          <span class="vg-asset__tab-label">{{ tab }}</span>
          <span class="vg-asset__tab-count">{{ countOf(tab) }}</span>
        </button>
      </div>

      <div class="vg-asset__actions-row">
        <button
          type="button"
          class="vg-asset__add-btn"
          data-testid="local-upload-btn"
          :disabled="reading"
          @click="triggerAdd"
        >
          <Plus :size="16" />{{ reading ? '正在读取…' : addLabel }}
        </button>
        <template v-if="isImageTab">
          <button
            type="button"
            class="vg-asset__import-btn"
            data-testid="hang-import-btn"
            @click="hangOpen = true"
          >
            <ScanLine :size="16" />从货号导入
          </button>
        </template>
      </div>

      <input
        ref="fileInput"
        type="file"
        :accept="acceptOf"
        multiple
        class="vg-asset__file"
        aria-hidden="true"
        :disabled="reading"
        @change="onFiles"
      />

      <p v-if="notice" role="alert" class="vg-asset__notice">{{ notice }}</p>
      <p v-else class="vg-asset__limit">{{ limitText }}</p>

      <div class="vg-asset__body">
        <!-- 橙色提示条（线上实测）：历史任务导入的素材，替换后再删原素材。不带 role="alert"，避免与错误提示抢语义 -->
        <p v-if="isImageTab" class="vg-asset__warn">如果是通过历史任务导入的素材，在素材被替换后再删除原素材</p>

        <!-- 图片类 tab：横向行卡片（左方形缩略图 + 右序号输入框 + 状态标签 + 右上垃圾桶） -->
        <div v-if="tabItems.length && isImageTab" class="vg-asset__rows">
          <article
            v-for="entry in tabItems"
            :key="`${entry.item.name}-${entry.index}`"
            class="vg-asset__row"
            :class="{ 'is-stitching': entry.item.stitching }"
            data-testid="drawer-material-item"
          >
            <div class="vg-asset__row-thumb">
              <span v-if="entry.item.stitching" class="vg-asset__loading-dot" />
              <img v-else :src="entry.item.uri" :alt="entry.item.origin || entry.item.name" />
            </div>
            <div class="vg-asset__row-main">
              <div class="vg-asset__row-input">
                <input
                  v-model="entry.item.name"
                  class="vg-asset__name"
                  :maxlength="NAME_MAX_LENGTH"
                  :aria-label="`${activeTab}素材名称 ${entry.ordinal}`"
                  :title="entry.item.origin || entry.item.name"
                /><span class="vg-asset__counter">{{ entry.item.name.length }}/{{ NAME_MAX_LENGTH }}</span>
              </div>
              <div class="vg-asset__row-tags">
                <span class="vg-asset__tag is-link">{{ statusText(entry.item) }}</span>
                <span v-if="entry.item.verified" class="vg-asset__tag is-success">真人认证通过</span>
              </div>
            </div>
            <button
              v-if="!entry.item.stitching"
              type="button"
              class="vg-asset__row-remove"
              :aria-label="`移除${activeTab}素材 ${entry.ordinal}`"
              data-testid="drawer-material-remove"
              @click="items.splice(entry.index, 1)"
            >
              <Trash2 :size="16" />
            </button>
          </article>
        </div>

        <!-- 视频 / 音频 tab：沿用方形网格卡片 -->
        <div v-else-if="tabItems.length" class="vg-asset__grid">
          <article
            v-for="entry in tabItems"
            :key="`${entry.item.name}-${entry.index}`"
            class="vg-asset__item"
            :class="{ 'is-stitching': entry.item.stitching }"
            data-testid="drawer-material-item"
          >
            <div class="vg-asset__thumb">
              <template v-if="entry.item.stitching">
                <span class="vg-asset__loading-dot" />
              </template>
              <img
                v-else-if="categoryOf(entry.item) === '人物' || categoryOf(entry.item) === '场景' || categoryOf(entry.item) === '物品' || entry.item.type?.startsWith('image/')"
                :src="entry.item.uri"
                :alt="entry.item.name"
              />
              <Film v-else-if="categoryOf(entry.item) === '视频' || entry.item.type?.startsWith('video/')" :size="20" />
              <Music v-else :size="20" />
            </div>
            <span class="vg-asset__item-name" :title="entry.item.name">
              {{ entry.item.stitching ? '拼接中…' : entry.item.name }}
            </span>
            <button
              v-if="!entry.item.stitching"
              type="button"
              class="vg-asset__item-remove"
              :aria-label="`移除${categoryOf(entry.item)}素材 ${entry.index + 1}`"
              @click="items.splice(entry.index, 1)"
            >
              <Trash2 :size="13" />
            </button>
          </article>
        </div>
        <div v-else class="vg-asset__empty">
          <span class="vg-asset__empty-icon">
            <Film v-if="activeTab === '视频'" :size="32" />
            <Music v-else-if="activeTab === '音频'" :size="32" />
            <ImageOff v-else :size="32" />
          </span>
          <p>{{ emptyText }}</p>
        </div>
      </div>

      <footer class="vg-asset__footer">
        <button type="button" class="vg-asset__save" data-testid="material-drawer-save" @click="emit('close')">保存</button>
      </footer>

      <!-- 从货号导入弹窗：沿用 useHangImport 逻辑与槽位口径，完成回调在本组件回写 items -->
      <HangImportDialog
        :open="hangOpen"
        :current-count="currentCount"
        @close="hangOpen = false"
        @complete="onHangComplete"
      />
    </section>
  </div>
</template>

<style scoped>
/* ── 遮罩与抽屉骨架（线上实测：640px 贴边全屏高、radius 0、遮罩 .4、z-index 2000） ── */
.vg-asset-mask {
  position: fixed;
  inset: 0;
  z-index: 2000;
  box-sizing: border-box;
}
.vg-asset-mask__overlay {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
}
.vg-asset {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  width: min(640px, 100vw);
  border-radius: 0;
  background: #fff;
  box-shadow: -16px 1px 32px -16px rgba(0, 0, 0, 0.12);
  color: #111;
  font-size: 14px;
  box-sizing: border-box;
}

/* ── 头部 64px + Close 32×32（top16/right16，glyph 20） ── */
.vg-asset__head {
  display: flex;
  align-items: center;
  height: 64px;
  flex: none;
  padding: 0 20px;
}
.vg-asset__head h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 500;
  color: #111;
}
.vg-asset__close {
  position: absolute;
  top: 16px;
  right: 16px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #111;
  cursor: pointer;
}
.vg-asset__close:hover { background: #f5f5f5; }

/* ── pill 型 tab：h28 / padding 3px 12px / radius 6px / gap 8px ── */
.vg-asset__tabs {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
  margin: 8px 24px 12px;
}
.vg-asset__tab {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  border: 0;
  border-radius: 6px;
  padding: 3px 12px;
  background: transparent;
  cursor: pointer;
  font: inherit;
}
.vg-asset__tab-label {
  font-size: 14px;
  line-height: 22px;
  color: #777;
}
.vg-asset__tab-count {
  font-size: 12px;
  line-height: 20px;
  color: #999;
  font-variant-numeric: tabular-nums;
}
.vg-asset__tab.active { background: #f7f7f9; }
.vg-asset__tab.active .vg-asset__tab-label { font-weight: 500; color: #111; }
.vg-asset__tab.active .vg-asset__tab-count { color: #666; }

/* ── 动作行：h32 / gap 12 / padding 0 24 ── */
.vg-asset__actions-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: none;
  height: 32px;
  padding: 0 24px;
}
.vg-asset__add-btn,
.vg-asset__import-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  border-radius: 8px;
  padding: 0 16px;
  font: inherit;
  font-size: 14px;
  color: #111;
  cursor: pointer;
  box-sizing: border-box;
  transition: border-color .15s, background .15s;
}
/* 添加X图片：白底 #d4d4d4 描边 */
.vg-asset__add-btn {
  border: 1px solid #d4d4d4;
  background: transparent;
}
.vg-asset__add-btn:hover:not(:disabled) { background: #f5f5f5; }
.vg-asset__add-btn:disabled { border-color: #e5e5e5; color: #999; cursor: not-allowed; }
/* 从货号导入：#fbfbfb 底 #dfe2e6 描边（线上 import-btn 范式） */
.vg-asset__import-btn {
  border: 1px solid #dfe2e6;
  background: #fbfbfb;
}
.vg-asset__import-btn:hover { border-color: #d4d4d4; background: #f5f5f5; }
.vg-asset__file {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
}

/* ── 限制提示 / 错误提示：12px #999（错误用危险色） ── */
.vg-asset__limit,
.vg-asset__notice {
  flex: none;
  margin: 8px 24px 0;
  font-size: 12px;
  line-height: 20px;
}
.vg-asset__limit { color: #999; }
.vg-asset__notice { color: #ff3c3c; }

/* 「从图片生成任务导入」入口已下线：import-tip / task-list / task-item / task-pick / task-empty 样式随之移除 */

/* ── 内容区：flex 1 / gap 12 / padding 0 24 / overflow auto / 顶部 12px 透明分隔 ── */
.vg-asset__body {
  display: flex;
  flex: 1;
  min-height: 0;
  flex-direction: column;
  gap: 12px;
  overflow: auto;
  border-top: 12px solid transparent;
  padding: 0 24px;
  box-sizing: border-box;
}

/* ── 橙色提示条（线上实测：#fff8ec 底 / #ffd9a0 描边 / radius 8 / 14px） ── */
.vg-asset__warn {
  flex: none;
  margin: 0;
  border: 1px solid #ffdf9e;
  border-radius: 8px;
  background: #fff8ec;
  padding: 8px 12px;
  font-size: 14px;
  line-height: 22px;
  color: #111;
}

/* ── 图片类 tab：横向行卡片 ── */
.vg-asset__rows {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-bottom: 16px;
}
.vg-asset__row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 16px;
  border: 1px solid #f1f1f1;
  border-radius: 12px;
  background: #fff;
  padding: 16px;
  box-sizing: border-box;
}
.vg-asset__row.is-stitching { opacity: .6; }
.vg-asset__row-thumb {
  display: grid;
  place-items: center;
  width: 88px;
  height: 88px;
  flex: none;
  border-radius: 8px;
  background: #f5f5f5;
  color: #999;
  overflow: hidden;
}
.vg-asset__row-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.vg-asset__row-main {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 8px;
}
/* 输入框 + 右下角字数计数（线上实测：h40 / radius 8 / 计数在框内右侧） */
.vg-asset__row-input {
  position: relative;
  display: flex;
  align-items: center;
}
.vg-asset__name {
  box-sizing: border-box;
  width: 100%;
  height: 40px;
  border: 1px solid #dfe2e6;
  border-radius: 8px;
  background: #fff;
  padding: 0 56px 0 12px;
  outline: none;
  font: inherit;
  font-size: 14px;
  color: #111;
}
.vg-asset__name:hover { border-color: #c9c9c9; }
.vg-asset__name:focus {
  border-color: #111;
  box-shadow: 0 0 0 2px rgba(17, 17, 17, .08);
}
.vg-asset__counter {
  position: absolute;
  right: 12px;
  font-size: 12px;
  line-height: 20px;
  color: #999;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}
/* 状态标签：蓝字来源标记 + 绿色描边真人认证 */
.vg-asset__row-tags {
  display: flex;
  align-items: center;
  gap: 8px;
}
.vg-asset__tag {
  font-size: 12px;
  line-height: 18px;
}
.vg-asset__tag.is-link { color: #1677ff; }
.vg-asset__tag.is-success {
  border: 1px solid #52c41a;
  border-radius: 4px;
  padding: 0 6px;
  color: #52c41a;
  background: #fff;
}
/* 垃圾桶：卡片右上角，常显（线上实测删除色 #ff3c3c） */
.vg-asset__row-remove {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  flex: none;
  align-self: flex-start;
  margin-top: 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #999;
  cursor: pointer;
  transition: color .15s, background .15s;
}
.vg-asset__row-remove:hover {
  background: #fff1f1;
  color: #ff3c3c;
}

.vg-asset__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
  gap: 12px;
  align-content: start;
  padding-bottom: 16px;
}
.vg-asset__item {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 6px;
  border: 1px solid #f1f1f1;
  border-radius: 12px;
  background: #fff;
  padding: 8px;
}
.vg-asset__item.is-stitching { opacity: .6; }
.vg-asset__thumb {
  display: grid;
  place-items: center;
  aspect-ratio: 1 / 1;
  border-radius: 8px;
  background: #f5f5f5;
  color: #999;
  overflow: hidden;
}
.vg-asset__thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.vg-asset__item-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: #111;
}
.vg-asset__item-remove {
  position: absolute;
  top: 4px;
  right: 4px;
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border: 0;
  border-radius: 6px;
  background: rgba(255, 255, 255, .9);
  color: #999;
  cursor: pointer;
  opacity: 0;
  transition: opacity .15s, color .15s;
}
.vg-asset__item:hover .vg-asset__item-remove,
.vg-asset__item-remove:focus-visible { opacity: 1; }
.vg-asset__item-remove:hover { color: #ff3c3c; }
.vg-asset__loading-dot {
  display: inline-block;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #d4d4d4;
  animation: vg-pulse-dot 1s ease-in-out infinite;
}
@keyframes vg-pulse-dot {
  0%, 100% { opacity: .35; transform: scale(.8); }
  50%      { opacity: 1;   transform: scale(1.1); }
}

/* ── 空态：80×80 图标 + 14px #999 文案随 tab 变 ── */
.vg-asset__empty {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  padding-bottom: 40px;
  color: #999;
}
.vg-asset__empty-icon {
  display: grid;
  place-items: center;
  width: 80px;
  height: 80px;
  border-radius: 16px;
  background: #f7f7f9;
  color: #999;
}
.vg-asset__empty p {
  margin: 0;
  font-size: 14px;
}

/* ── 底部：64px，右对齐，仅「保存」主按钮 ── */
.vg-asset__footer {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: flex-end;
  height: 64px;
  padding: 16px 24px;
  box-sizing: border-box;
}
.vg-asset__save {
  height: 32px;
  border: 0;
  border-radius: 8px;
  background: #111;
  padding: 5px 16px;
  color: #fff;
  font: inherit;
  font-size: 14px;
  cursor: pointer;
}
.vg-asset__save:hover { opacity: .85; }
.vg-asset__save:disabled { background: #a8a8a8; cursor: not-allowed; }

@media (prefers-reduced-motion: reduce) {
  .vg-asset__loading-dot { animation: none; }
}
</style>
