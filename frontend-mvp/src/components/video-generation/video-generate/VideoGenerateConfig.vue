<script setup lang="ts">
import { computed, ref } from 'vue'
import { Boxes, FileText, Trash2, Upload } from 'lucide-vue-next'
import MaterialDrawer from '../materials/MaterialDrawer.vue'
import PromptTaskImportDialog from '../materials/PromptTaskImportDialog.vue'
import AssetLibraryImportDialog from '../materials/AssetLibraryImportDialog.vue'
import type { MaterialCategory } from '../materials/material-types'

interface ReferenceMaterial {
  name: string
  uri: string
  type?: string
  stitching?: boolean
  category?: MaterialCategory
  source?: 'local' | 'task' | 'hang' | 'asset'
  origin?: string
}

const props = defineProps<{
  initialData?: Record<string, any>
  initialName?: string
  submitting?: boolean
}>()
const emit = defineEmits<{
  submit: [payload: Record<string, any>, name: string]
  'update-name': [name: string]
  back: []
}>()

const name = ref(String(props.initialName ?? '').slice(0, 20))
const model = ref(String(props.initialData?.model ?? 'seedance-2.0-mini'))
const mode = ref(String(props.initialData?.mode ?? 'multimodal-reference'))
const description = ref(String(props.initialData?.description ?? ''))
const resolution = ref(String(props.initialData?.resolution ?? '480p'))
const ratio = ref(String(props.initialData?.ratio ?? '9:16'))
const duration = ref(Number(props.initialData?.duration ?? 5))
const generateAudio = ref(
  typeof props.initialData?.generateAudio === 'boolean' ? props.initialData.generateAudio : true,
)
const materials = ref<ReferenceMaterial[]>(
  (Array.isArray(props.initialData?.materials) ? props.initialData.materials : [])
    .filter((item: any) => typeof item?.name === 'string' && typeof item?.uri === 'string')
    .map((item: any) => ({
      name: item.name,
      uri: item.uri,
      type: item.type,
      ...(item.category ? { category: item.category as MaterialCategory } : {}),
    })),
)
const error = ref('')
/** 素材管理抽屉：添加/导入动作全部收敛到抽屉内，抽屉与 materials 共享同一响应式数组 */
const materialDrawerOpen = ref(false)
/** 入口行另外两颗按钮：从提示词任务导入 / 从素材库导入 */
const promptTaskOpen = ref(false)
const assetImportOpen = ref(false)
const canSubmit = computed(
  () => Boolean(name.value.trim() && description.value.trim()) && !props.submitting,
)

/**
 * 入口徒章计数 = 全量 items.length（含拼接占位行），与 currentCount() 同口径。
 * 拼接占位行确实占用一个 9 槽位，以全量长度计数才不会造成徒章少于实际占用。
 */
const imageMaterialCount = computed(() => materials.value.length)

/** 从提示词任务导入：把已完成提示词任务的 Prompt 写入视频描述（已有内容时追加） */
function importPromptTask(payload: { name: string; prompt: string }) {
  const current = description.value.trim()
  description.value = current ? `${current}\n\n${payload.prompt}` : payload.prompt
  error.value = ''
  promptTaskOpen.value = false
}

/** 从素材库导入：图片按弹窗选定分类入档，视频固定归到「视频」分类；同名同图不重复加 */
function importLibraryAssets(items: Array<{ name: string; uri: string; type: string; category: MaterialCategory }>) {
  for (const item of items) {
    if (materials.value.length >= 9) break
    if (materials.value.some((material) => material.uri === item.uri && material.name === item.name)) continue
    materials.value.push({ ...item, source: 'asset', origin: item.name })
  }
}

function submit() {
  const taskName = name.value.trim()
  if (!taskName || taskName.length > 20) {
    error.value = '请输入 20 个字符以内的任务名称'
    return
  }
  if (!description.value.trim()) {
    error.value = '请输入视频描述'
    return
  }
  error.value = ''
  emit(
    'submit',
    {
      model: model.value,
      mode: mode.value,
      description: description.value.trim(),
      materials: materials.value
        .filter((item) => !item.stitching)
        .map((item) => ({ name: item.name, uri: item.uri, type: item.type, category: item.category })),
      resolution: resolution.value,
      ratio: ratio.value,
      duration: duration.value,
      generateAudio: generateAudio.value,
    },
    taskName,
  )
}
</script>

<template>
  <form class="video-generate-config" @submit.prevent="submit">
    <section class="config-section">
      <h2>任务信息</h2>
      <label class="field">
        <span>任务名称</span>
        <input
          v-model="name"
          aria-label="任务名称"
          maxlength="20"
          placeholder="请输入任务名称"
          @input="emit('update-name', name); error = ''"
        />
      </label>
    </section>

    <section class="config-section two-columns">
      <label class="field">
        <span>模型选择</span>
        <select v-model="model" aria-label="模型选择">
          <option value="seedance-2.0-mini">Seedance 2.0 Mini</option>
          <option value="seedance-2.0-fast">Seedance 2.0 Fast</option>
          <option value="seedance-2.0">Seedance 2.0</option>
        </select>
      </label>
      <label class="field">
        <span>生成模式</span>
        <select v-model="mode" aria-label="生成模式">
          <option value="multimodal-reference">多模态参考</option>
        </select>
      </label>
    </section>

    <section class="config-section">
      <!-- 线上实测：「视频描述」标题同一行右对齐三颗入口——素材管理 (N) / 从提示词任务导入 / 从素材库导入 -->
      <div class="section-heading">
        <h2>视频描述</h2>
        <div class="vg-cfg__import-btns">
          <button
            type="button"
            class="vg-cfg__entry-btn"
            data-testid="asset-drawer-open"
            @click="materialDrawerOpen = true"
          >
            <Boxes :size="15" />素材管理 ({{ imageMaterialCount }})
          </button>
          <button
            type="button"
            class="vg-cfg__entry-btn"
            data-testid="prompt-task-import-btn"
            @click="promptTaskOpen = true"
          >
            <FileText :size="15" />从提示词任务导入
          </button>
          <button
            type="button"
            class="vg-cfg__entry-btn"
            data-testid="asset-library-import-btn"
            @click="assetImportOpen = true"
          >
            <Upload :size="15" />从素材库导入
          </button>
        </div>
      </div>
      <textarea
        v-model="description"
        rows="6"
        maxlength="32000"
        aria-label="视频描述"
        placeholder="描述主体、动作、场景、镜头和画面风格"
        @input="error = ''"
      />
    </section>

    <section class="config-section">
      <div class="section-heading">
        <h2>参考素材</h2>
        <span class="material-count">{{ imageMaterialCount }}/9</span>
      </div>
      <div v-if="materials.length" class="material-grid">
        <article
          v-for="(item, index) in materials"
          :key="`${item.name}-${index}`"
          :class="{ 'is-stitching': item.stitching }"
        >
          <template v-if="item.stitching">
            <div class="stitching-placeholder">
              <span class="loading-dot" />
            </div>
            <span class="stitching-label">拼接中…</span>
          </template>
          <template v-else>
            <img v-if="item.type?.startsWith('image')" :src="item.uri" alt="" />
            <div v-else class="video-placeholder">视频</div>
            <span>{{ item.name }}</span>
            <button
              type="button"
              :aria-label="`移除素材 ${index + 1}`"
              @click="materials.splice(index, 1)"
            >
              <Trash2 :size="14" />
            </button>
          </template>
        </article>
      </div>
      <p v-else class="material-empty">暂无参考素材，点击上方「素材管理」添加或导入</p>
      <p class="material-hint">添加、本地上传与货号导入均在「素材管理」抽屉中完成。</p>
    </section>

    <section class="config-section">
      <h2>输出参数</h2>
      <div class="three-columns">
        <label class="field">
          <span>分辨率</span>
          <select v-model="resolution" aria-label="分辨率">
            <option value="480p">480P</option>
            <option value="720p">720P</option>
            <option value="1080p">1080P</option>
          </select>
        </label>
        <label class="field">
          <span>画面比例</span>
          <select v-model="ratio" aria-label="画面比例">
            <option value="9:16">9:16</option>
            <option value="16:9">16:9</option>
            <option value="1:1">1:1</option>
          </select>
        </label>
        <label class="field">
          <span>视频时长</span>
          <select v-model="duration" aria-label="视频时长">
            <option :value="5">5 秒</option>
            <option :value="10">10 秒</option>
          </select>
        </label>
      </div>
      <label class="audio-option">
        <span><strong>生成同步音频</strong></span>
        <input
          v-model="generateAudio"
          type="checkbox"
          role="switch"
          aria-label="生成同步音频"
        />
      </label>
    </section>

    <p v-if="error" role="alert" class="form-error">{{ error }}</p>
    <footer>
      <button type="button" @click="emit('back')">取消</button>
      <button class="primary" type="submit" :disabled="!canSubmit">开始生成</button>
    </footer>

    <!-- 素材管理右侧抽屉：人物/场景/物品/视频/音频 5 tab，货号导入入口在其内 -->
    <MaterialDrawer
      :open="materialDrawerOpen"
      mode="video-generate"
      :items="materials"
      :limit="9"
      :current-count="() => materials.length"
      @close="materialDrawerOpen = false"
    />

    <!-- 入口行另外两颗按钮的弹窗 -->
    <PromptTaskImportDialog
      :open="promptTaskOpen"
      @close="promptTaskOpen = false"
      @select="importPromptTask"
    />
    <AssetLibraryImportDialog
      :open="assetImportOpen"
      mode="video-generate"
      :remaining="9 - materials.length"
      @close="assetImportOpen = false"
      @complete="importLibraryAssets"
    />
  </form>
</template>

<style scoped>
.video-generate-config{box-sizing:border-box;display:flex;width:100%;min-width:0;flex-direction:column;gap:28px;padding:0 0 28px;color:#0a0a0a;font-size:14px}.config-section{display:flex;flex-direction:column;gap:14px}.config-section h2{margin:0;font-size:14px;font-weight:600}.section-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}.two-columns,.three-columns{display:grid}.two-columns{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.three-columns{grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.field{display:flex;min-width:0;flex-direction:column;gap:8px}.field input,.field select,.video-generate-config textarea{box-sizing:border-box;width:100%;border:1px solid #dfe2e6;border-radius:8px;background:#fff;padding:5px 12px;outline:none;font:inherit;font-size:14px}.field input,.field select{height:32px}.video-generate-config textarea{min-height:130px;resize:vertical;line-height:1.7}.field input:focus,.field select:focus,.video-generate-config textarea:focus{border-color:#111;box-shadow:0 0 0 2px rgba(17,17,17,.08)}.material-empty{margin:0;border:1px dashed #dfe2e6;border-radius:12px;background:#fbfbfb;padding:28px 16px;text-align:center;color:#999}.material-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.material-grid article{position:relative;display:grid;grid-template-columns:48px minmax(0,1fr) 28px;align-items:center;gap:10px;border:1px solid #f1f1f1;border-radius:12px;padding:12px}.material-grid img,.video-placeholder{width:48px;height:48px;border-radius:8px;object-fit:cover;background:#f5f5f5}.video-placeholder{display:grid;place-items:center;color:#999;font-size:12px}.material-grid span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px}.material-grid button{display:grid;width:28px;height:28px;place-items:center;border:0;border-radius:6px;background:transparent;color:#999;cursor:pointer}.audio-option{display:flex;min-height:52px;align-items:center;justify-content:space-between;gap:12px;border:1px solid #f1f1f1;border-radius:12px;padding:0 16px}.audio-option strong{font-weight:500}.audio-option input{position:relative;width:36px;height:20px;appearance:none;border-radius:999px;background:#e5e5e5;cursor:pointer}.audio-option input::after{position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 3px #0003;content:'';transition:transform .16s}.audio-option input:checked{background:#111}.audio-option input:checked::after{transform:translateX(16px)}.form-error{margin:0;color:#e7000b;font-size:12px}.video-generate-config footer{display:flex;justify-content:flex-end;gap:10px}.video-generate-config footer button{height:36px;min-width:82px;border:1px solid #dfe2e6;border-radius:8px;background:#fbfbfb;color:#111;font:inherit;cursor:pointer}.video-generate-config footer .primary{border-color:transparent;background:#111;color:#fff}.video-generate-config footer .primary:hover:not(:disabled){background:#000}.video-generate-config footer button:disabled{cursor:not-allowed;opacity:.6}.video-generate-config footer .primary:disabled{border-color:transparent;background:#e5e5e5;color:#999;opacity:1}@media(max-width:760px){.two-columns,.three-columns,.material-grid{grid-template-columns:1fr}}

/* ── 入口行（线上实测：位于视频描述标题右侧、右对齐、h32 / 7px 14px / radius 8 / #d3d3d3）── */
.vg-cfg__import-btns {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
}
.vg-cfg__entry-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  border: 1px solid #d3d3d3;
  border-radius: 8px;
  background: #fff;
  padding: 7px 14px;
  color: #111;
  font: inherit;
  font-size: 14px;
  cursor: pointer;
  box-sizing: border-box;
  transition: border-color .15s, background .15s;
}
.vg-cfg__entry-btn:hover {
  border-color: #111;
  background: #fbfbfb;
}

/* ── 参考素材：计数徽章与去向提示（动作已收敛到抽屉）────────────── */
.material-count {
  font-size: 12px;
  color: #999;
  font-variant-numeric: tabular-nums;
}
.material-hint {
  margin: 0;
  font-size: 12px;
  line-height: 20px;
  color: #999;
}

/* ── 拼接中临时行 ──────────────────────────────────────────────────────── */
.is-stitching {
  opacity: .6;
  pointer-events: none;
  cursor: default;
}
.stitching-placeholder {
  width: 48px;
  height: 48px;
  border-radius: 8px;
  background: #f5f5f5;
  display: grid;
  place-items: center;
}
.loading-dot {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #d4d4d4;
  animation: pulse-dot 1s ease-in-out infinite;
}
.stitching-label {
  font-size: 12px;
  color: #999;
  letter-spacing: .3px;
}
@keyframes pulse-dot {
  0%, 100% { opacity: .35; transform: scale(.8); }
  50%       { opacity: 1;   transform: scale(1.1); }
}

/* ── 自适应居中（线上实测：主内容列在左侧栏右边的可用区域内水平居中、左右留白对称）──
   根容器保持整块滚动区（width:100%），只给内容块限宽 + margin-inline:auto，
   这样窗口变宽时留白对称增长，也不会出现“居中后两侧空白无法滚动”的死区。 */
.video-generate-config > .config-section,
.video-generate-config > .form-error,
.video-generate-config > footer {
  box-sizing: border-box;
  width: 100%;
  max-width: 880px;
  margin-inline: auto;
}
</style>
