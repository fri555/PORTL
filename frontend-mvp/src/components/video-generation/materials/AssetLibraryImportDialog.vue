<script setup lang="ts">
/**
 * 从素材库导入 - 配置页入口行的轻量选择弹窗
 *
 * 数据源与「素材库」页面同源（src/mock/content-assets.ts 的 initialContentAssets），本组件只读不改；
 * prompt 模式（提示词生成）只提供图片素材，video-generate 模式额外提供镜头/视频素材。
 * 图片素材由用户指定落到 人物 / 场景 / 物品 哪个分类，视频素材固定落到「视频」分类。
 */
import { computed, ref, watch } from 'vue'
import { Check, Film, ImageOff, Search, X } from 'lucide-vue-next'
import { initialContentAssets } from '@/mock/content-assets'
import type { MaterialCategory } from './material-types'

interface PickedAsset {
  name: string
  uri: string
  type: string
  category: MaterialCategory
}

const props = defineProps<{
  open: boolean
  /** prompt 模式只允许图片；video-generate 模式允许视频素材落到「视频」分类 */
  mode: 'video-generate' | 'prompt'
  /** 剩余可添加槽位（父级 limit - 已占用数量） */
  remaining: number
}>()

const emit = defineEmits<{
  close: []
  complete: [items: PickedAsset[]]
}>()

const IMAGE_CATEGORIES: MaterialCategory[] = ['人物', '场景', '物品']

const query = ref('')
const selectedIds = ref<string[]>([])
const targetCategory = ref<MaterialCategory>('物品')

const candidates = computed(() => {
  if (!props.open) return []
  const keyword = query.value.trim()
  return initialContentAssets
    .filter((asset) => {
      if (!asset.preview) return false
      if (asset.type === '图片') return true
      return props.mode === 'video-generate' && asset.type === '视频'
    })
    .filter((asset) => asset.category !== '字体库')
    .filter(
      (asset) =>
        !keyword ||
        asset.name.includes(keyword) ||
        asset.id.includes(keyword) ||
        asset.directory.includes(keyword),
    )
})

const isVideo = (asset: { type: string }) => asset.type !== '图片'
const isSelected = (id: string) => selectedIds.value.includes(id)
const pickedCount = computed(() => selectedIds.value.length)
/** 还能不能继续勾选（槽位没满），与“能不能提交”区分开，避免未选时整片置灰 */
const canPickMore = computed(() => props.remaining > 0 && pickedCount.value < props.remaining)
const canConfirm = computed(() => pickedCount.value > 0 && props.remaining > 0)

function toggle(asset: { id: string }) {
  const index = selectedIds.value.indexOf(asset.id)
  if (index >= 0) {
    selectedIds.value.splice(index, 1)
    return
  }
  if (!canPickMore.value) return
  selectedIds.value.push(asset.id)
}

const failed = ref<Set<string>>(new Set())

function confirm() {
  if (!canConfirm.value) return
  const items: PickedAsset[] = candidates.value
    .filter((asset) => isSelected(asset.id))
    .slice(0, props.remaining)
    .map((asset) => ({
      name: asset.name,
      uri: asset.preview,
      type: isVideo(asset) ? 'video/mp4' : 'image/png',
      category: isVideo(asset) ? '视频' : targetCategory.value,
    }))
  emit('complete', items)
  emit('close')
}

watch(
  () => props.open,
  (value) => {
    if (value) {
      query.value = ''
      selectedIds.value = []
      targetCategory.value = '物品'
      failed.value = new Set()
    }
  },
)
</script>

<template>
  <div v-if="open" class="ali-mask" @click.self="emit('close')">
    <section
      class="ali-panel"
      role="dialog"
      aria-modal="true"
      aria-label="从素材库导入"
      data-testid="asset-library-import-dialog"
    >
      <header class="ali-head">
        <h2>从素材库导入</h2>
        <button type="button" class="ali-close" aria-label="关闭" @click="emit('close')"><X :size="18" /></button>
      </header>

      <div class="ali-search">
        <Search :size="15" />
        <input v-model="query" type="text" aria-label="搜索素材库" placeholder="搜索素材名称、编号或目录" />
      </div>

      <div class="ali-body">
        <div v-if="candidates.length" class="ali-grid">
          <button
            v-for="asset in candidates"
            :key="asset.id"
            type="button"
            class="ali-card"
            :class="{ selected: isSelected(asset.id), 'is-disabled': !isSelected(asset.id) && !canPickMore }"
            data-testid="asset-library-choice"
            @click="toggle(asset)"
          >
            <span class="ali-thumb">
              <img
                v-if="!failed.has(asset.id)"
                :src="asset.preview"
                :alt="asset.name"
                loading="lazy"
                @error="failed.add(asset.id)"
              />
              <ImageOff v-else-if="!isVideo(asset)" :size="24" />
              <Film v-else :size="24" />
              <span v-if="isSelected(asset.id)" class="ali-mark" aria-hidden="true"><Check :size="12" /></span>
            </span>
            <span class="ali-meta">
              <strong :title="asset.name">{{ asset.name }}</strong>
              <small>{{ asset.category }} · {{ asset.extension }} · {{ asset.size }}</small>
            </span>
          </button>
        </div>
        <p v-else class="ali-empty">暂无符合条件的素材</p>
      </div>

      <footer class="ali-foot">
        <div class="ali-left">
          <div class="ali-target" role="group" aria-label="导入到分类">
            <button
              v-for="category in IMAGE_CATEGORIES"
              :key="category"
              type="button"
              class="ali-target__pill"
              :class="{ active: targetCategory === category }"
              :aria-pressed="targetCategory === category"
              @click="targetCategory = category"
            >
              {{ category }}
            </button>
          </div>
          <span class="ali-summary">已选 {{ pickedCount }} 个 · 剩余 {{ Math.max(0, remaining) }} 个槽位</span>
        </div>
        <div class="ali-actions">
          <button type="button" class="ali-cancel" @click="emit('close')">取消</button>
          <button
            type="button"
            class="ali-confirm"
            :disabled="!canConfirm"
            data-testid="asset-library-confirm"
            @click="confirm"
          >
            导入
          </button>
        </div>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.ali-mask {
  position: fixed;
  inset: 0;
  z-index: 2200;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, .45);
  padding: 20px;
  box-sizing: border-box;
}
.ali-panel {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  width: min(680px, 100%);
  max-height: min(680px, 100%);
  border-radius: 24px;
  background: #fff;
  padding: 24px;
  color: #111;
  font-size: 14px;
  box-shadow: 0 24px 60px -20px rgba(0, 0, 0, .25);
}
.ali-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex: none;
}
.ali-head h2 { margin: 0; font-size: 16px; font-weight: 500; }
.ali-close {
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
.ali-close:hover { background: #f5f5f5; }
.ali-search {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
  height: 32px;
  margin: 16px 0 12px;
  border: 1px solid #dfe2e6;
  border-radius: 8px;
  padding: 0 10px;
  color: #999;
}
.ali-search input {
  width: 100%;
  border: 0;
  outline: none;
  background: transparent;
  font: inherit;
  color: #111;
}
.ali-body {
  flex: 1;
  min-height: 120px;
  overflow: auto;
}
.ali-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(148px, 1fr));
  gap: 12px;
  align-content: start;
}
.ali-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  border: 1px solid #f1f1f1;
  border-radius: 12px;
  background: #fff;
  padding: 8px;
  text-align: left;
  font: inherit;
  cursor: pointer;
  transition: border-color .15s, box-shadow .15s;
}
.ali-card:hover { border-color: #d4d4d4; box-shadow: 0 4px 20px 0 rgba(0, 0, 0, .06); }
.ali-card.selected { border-color: #111; }
.ali-card.is-disabled { opacity: .55; }
.ali-thumb {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 4 / 3;
  border-radius: 8px;
  background: #f5f5f5;
  color: #999;
  overflow: hidden;
}
.ali-thumb img { width: 100%; height: 100%; object-fit: cover; }
.ali-mark {
  position: absolute;
  right: 6px;
  top: 6px;
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #111;
  color: #fff;
}
.ali-meta {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}
.ali-meta strong {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  font-weight: 500;
}
.ali-meta small { color: #999; font-size: 12px; }
.ali-empty {
  margin: 40px 0;
  text-align: center;
  color: #999;
  font-size: 12px;
}
.ali-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex: none;
  padding-top: 16px;
}
.ali-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.ali-target {
  display: flex;
  align-items: center;
  gap: 4px;
}
.ali-target__pill {
  height: 28px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  padding: 3px 12px;
  color: #777;
  font: inherit;
  font-size: 14px;
  cursor: pointer;
}
.ali-target__pill.active {
  background: #f7f7f9;
  color: #111;
  font-weight: 500;
}
.ali-summary { color: #999; font-size: 12px; white-space: nowrap; }
.ali-actions { display: flex; align-items: center; gap: 10px; }
.ali-cancel {
  height: 32px;
  border: 1px solid #dfe2e6;
  border-radius: 8px;
  background: #fbfbfb;
  padding: 0 16px;
  color: #111;
  font: inherit;
  font-size: 14px;
  cursor: pointer;
}
.ali-cancel:hover { border-color: #d4d4d4; background: #f5f5f5; }
.ali-confirm {
  height: 32px;
  border: 0;
  border-radius: 8px;
  background: #111;
  padding: 0 16px;
  color: #fff;
  font: inherit;
  font-size: 14px;
  cursor: pointer;
}
.ali-confirm:hover:not(:disabled) { background: #000; }
.ali-confirm:disabled { background: #e5e5e5; color: #999; cursor: not-allowed; }
</style>
