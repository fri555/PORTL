<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { Boxes, FileText, Mic, Trash2, Upload, X } from 'lucide-vue-next'
import { listVideoTasks } from '@/composables/useVideoPrototype'
import MaterialDrawer from '../materials/MaterialDrawer.vue'
import AssetLibraryImportDialog from '../materials/AssetLibraryImportDialog.vue'
import type { MaterialCategory } from '../materials/material-types'
import type { VideoTask } from '@/types/video-generation'

interface ReferenceImage {
  name: string
  uri: string
  stitching?: boolean
  category?: MaterialCategory
  source?: 'local' | 'task' | 'hang' | 'asset'
  origin?: string
}
function stripMaterialMentions(value: string) {
  return value
    .replace(/@[\w.-]+/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}
const props = defineProps<{ initialData?: Record<string, any>; initialName?: string }>()
const emit = defineEmits<{
  submit: [payload: Record<string, any>, name?: string]
  'update-name': [name: string]
}>()
const taskName = ref(String(props.initialName ?? '').slice(0, 20))
const requirements = ref(
  String(props.initialData?.parameters?.requirements ?? props.initialData?.requirements ?? ''),
)
const references = ref<ReferenceImage[]>(
  (Array.isArray(props.initialData?.references) ? props.initialData.references : [])
    .filter((item: any) => typeof item?.name === 'string' && typeof item?.uri === 'string')
    .slice(0, 9)
    .map((item: any) => ({
      name: item.name,
      uri: item.uri,
      ...(item.category ? { category: item.category as MaterialCategory } : {}),
    })),
)
const convertedFrom = ref(props.initialData?.convertedFrom ?? null)
const error = ref('')
const reading = ref(false)
const requirementInput = ref<HTMLTextAreaElement | null>(null)
const mentionOpen = ref(false)
const mentionQuery = ref('')
const composing = ref(false)
const importedPrompt = ref(String(props.initialData?.importedPrompt ?? ''))
const importedName = ref(String(props.initialData?.importedName ?? ''))
const importedReferences = ref<ReferenceImage[]>(props.initialData?.importedReferences ?? [])
const normalizedPrompt = ref(
  String(
    props.initialData?.parameters?.normalizedPrompt ??
      (typeof props.initialData?.prompt === 'string'
        ? stripMaterialMentions(props.initialData.prompt)
        : ''),
  ),
)
const importOpen = ref(false)
/** 素材管理抽屉：添加/货号导入收敛到抽屉内，与 references 共享同一响应式数组 */
const materialDrawerOpen = ref(false)
/** 入口行第 3 颗按钮：从素材库导入 */
const assetImportOpen = ref(false)
const reverseTasks = ref<VideoTask[]>([])
const canSubmit = computed(
  () =>
    Boolean(requirements.value.trim() || importedPrompt.value.trim() || normalizedPrompt.value.trim()) &&
    !reading.value,
)
const mentionGroups = computed(() => {
  // R5: 拼接占位行（stitching=true）内容尚未就继，不得出现在 @ 候选列表
  const matches = references.value.filter(
    (item) => !item.stitching && item.name.includes(mentionQuery.value),
  )
  return [
    { label: '场景', prefix: 'sc_' },
    { label: '人物', prefix: 'char_' },
    { label: '物品', prefix: 'prop_' },
    { label: '图片', prefix: '' },
  ]
    .map((group) => ({
      label: group.label,
      items: matches.filter((item) =>
        group.prefix ? item.name.startsWith(group.prefix) : !/^(sc_|char_|prop_)/.test(item.name),
      ),
    }))
    .filter((group) => group.items.length)
})

function updateMention() {
  if (composing.value) return
  const input = requirementInput.value
  const before = requirements.value.slice(0, input?.selectionStart ?? requirements.value.length)
  const token = before.match(/@([^@\s]*)$/)
  mentionOpen.value = Boolean(token)
  mentionQuery.value = token?.[1] ?? ''
}
function finishComposition() {
  composing.value = false
  updateMention()
}
function selectMention(name: string) {
  const input = requirementInput.value
  const caret = input?.selectionStart ?? requirements.value.length
  const start = requirements.value.slice(0, caret).lastIndexOf('@')
  if (start < 0) return
  requirements.value =
    requirements.value.slice(0, start) + '@' + name + ' ' + requirements.value.slice(caret)
  mentionOpen.value = false
  nextTick(() => {
    input?.focus()
    input?.setSelectionRange(start + name.length + 2, start + name.length + 2)
  })
}
function openImport() {
  reverseTasks.value = listVideoTasks().filter(
    (task) => task.operator === 'prompt-reverse' && task.status === 'completed',
  )
  importOpen.value = true
}
function reverseResults(
  task: VideoTask,
): { segmentId: string; prompt: string; references: ReferenceImage[] }[] {
  const results = Array.isArray(task.input.results)
    ? task.input.results
    : typeof task.input.prompt === 'string'
      ? [{ prompt: task.input.prompt, segmentId: task.id }]
      : []
  return results
    .filter((item: any) => typeof item?.prompt === 'string' && item.prompt.trim())
    .map((item: any) => ({
      segmentId: String(item.segmentId ?? ''),
      prompt: item.prompt,
      references: (Array.isArray(item.references) ? item.references : []).filter(
        (image: any) => typeof image?.name === 'string' && typeof image?.uri === 'string',
      ),
    }))
}
function importTask(task: VideoTask) {
  const results = reverseResults(task)
  if (!results.length) {
    error.value = '所选任务暂未保存逆向提示词，请先打开该任务结果'
    return
  }
  importedPrompt.value = results.map((item) => item.prompt).join('\n\n')
  importedName.value = task.name
  const byName = new Map<string, ReferenceImage>()
  results
    .flatMap((item) => item.references)
    .forEach((image) => byName.set(image.name, { name: image.name, uri: image.uri }))
  importedReferences.value = [...byName.values()]
  for (const image of importedReferences.value) {
    if (references.value.length >= 9) break
    if (!references.value.some((item) => item.name === image.name || item.uri === image.uri))
      references.value.push({ ...image })
  }
  normalizedPrompt.value = stripMaterialMentions(importedPrompt.value)
  convertedFrom.value =
    results.length === 1 ? { reverseTaskId: task.id, segmentId: results[0]!.segmentId } : null
  error.value = ''
  importOpen.value = false
}
/** 从素材库导入：图片按弹窗选定分类入档，同名同图不重复加（避开提交时的「参考图名称不能重复」校验） */
function importLibraryAssets(
  items: Array<{ name: string; uri: string; type: string; category: MaterialCategory }>,
) {
  for (const item of items) {
    if (references.value.length >= 9) break
    if (references.value.some((image) => image.uri === item.uri && image.name === item.name)) continue
    references.value.push({ name: item.name, uri: item.uri, category: item.category, source: 'asset', origin: item.name })
  }
}
function submit() {
  if (!canSubmit.value) return
  const activeRefs = references.value.filter((item) => !item.stitching)
  if (activeRefs.some((item) => !item.name.trim())) {
    error.value = '请填写参考图名称'
    return
  }
  if (new Set(activeRefs.map((item) => item.name.trim())).size !== activeRefs.length) {
    error.value = '参考图名称不能重复'
    return
  }
  error.value = ''
  emit('submit', {
    templateId: 'video-prompt-from-requirements',
    parameters: {
      locale: 'zh-CN',
      requirements: requirements.value.trim() || importedPrompt.value.trim(),
      ...(normalizedPrompt.value.trim()
        ? { normalizedPrompt: normalizedPrompt.value.trim() }
        : {}),
    },
    references: activeRefs.map((item, index) => ({
      referenceId: `ref-${index + 1}`,
      position: index + 1,
      type: 'image',
      name: item.name.trim(),
      uri: item.uri,
    })),
    convertedFrom: convertedFrom.value,
    ...(importedPrompt.value
      ? {
          importedPrompt: importedPrompt.value,
          importedName: importedName.value,
          importedReferences: importedReferences.value,
        }
      : {}),
  }, taskName.value.trim() || undefined)
}
</script>

<template>
  <form class="prompt-config" @submit.prevent="submit">
    <section v-if="initialName" class="config-section">
      <h2><label for="prompt-task-name">任务名称</label></h2>
      <input
        id="prompt-task-name"
        v-model="taskName"
        class="task-name-input"
        aria-label="任务名称"
        maxlength="20"
        @input="emit('update-name', taskName)"
      />
    </section>
    <section class="config-section">
      <h2>选择模板</h2>
      <div class="template-grid">
        <button
          class="template-card template-card--active"
          type="button"
          aria-pressed="true"
          data-testid="template-card"
        >
          <FileText :size="20" /><strong>通用需求模板</strong
          ><small>输入创作需求描述，生成通用视频 Prompt</small>
        </button>
        <button class="template-card" type="button" disabled data-testid="template-card-spoken">
          <Mic :size="20" /><strong>口播分镜模板</strong
          ><small>输入口播分镜信息，生成口播视频 Prompt（本期不做）</small>
        </button>
      </div>
    </section>
    <section class="config-section requirement-section">
      <div class="label-row">
        <h2><label for="prompt-requirement">创作需求</label></h2>
        <!-- 线上实测：提示词输入区上方右对齐三颗入口——素材管理 (N) / 从提示词任务导入 / 从素材库导入 -->
        <div class="pcfg__import-btns">
          <button
            type="button"
            class="pcfg__entry-btn"
            data-testid="asset-drawer-open"
            @click="materialDrawerOpen = true"
          >
            <Boxes :size="15" />素材管理 ({{ references.length }})
          </button>
          <button
            type="button"
            class="pcfg__entry-btn"
            data-testid="import-reverse-btn"
            @click="openImport"
          >
            <FileText :size="15" />从提示词任务导入
          </button>
          <button
            type="button"
            class="pcfg__entry-btn"
            data-testid="asset-library-import-btn"
            @click="assetImportOpen = true"
          >
            <Upload :size="15" />从素材库导入
          </button>
        </div>
      </div>
      <textarea
        id="prompt-requirement"
        ref="requirementInput"
        v-model="requirements"
        rows="5"
        maxlength="32000"
        data-testid="requirement-input"
        placeholder="示例：复刻一段 FILA FUSION 羽绒服展示视频，突出羽绒服的保暖与时尚感……"
        @input="updateMention"
        @keyup="updateMention"
        @click="updateMention"
        @keydown.esc="mentionOpen = false"
        @compositionstart="composing = true"
        @compositionend="finishComposition"
      />
      <div v-if="mentionOpen" class="mention-menu" data-testid="mention-popover">
        <div v-for="group in mentionGroups" :key="group.label">
          <small>{{ group.label }}</small
          ><button
            v-for="item in group.items"
            :key="item.name"
            type="button"
            data-testid="mention-item"
            @mousedown.prevent
            @click="selectMention(item.name)"
          >
            <img :src="item.uri" alt="" />{{ item.name }}
          </button>
        </div>
        <p v-if="!mentionGroups.length">无匹配素材</p>
      </div>
      <div v-if="importedPrompt" class="imported-prompt" data-testid="imported-prompt">
        <small>已导入：{{ importedName }}</small>
        <div v-if="importedReferences.length" class="imported-tags">
          <span v-for="image in importedReferences" :key="image.name"
            ><img :src="image.uri" alt="" />{{ image.name }}</span
          >
        </div>
        <p>{{ importedPrompt }}</p>
      </div>
    </section>
    <section class="config-section">
      <h2><label for="normalized-prompt">常态化提示词</label></h2>
      <textarea
        id="normalized-prompt"
        v-model="normalizedPrompt"
        rows="4"
        maxlength="32000"
        data-testid="normalized-prompt-input"
        placeholder="去除 @素材引用后，可继续调整常态化提示词"
      />
    </section>
    <section class="config-section">
      <div class="section-heading">
        <h2>参考图片</h2>
        <span class="reference-count">{{ references.length }}/9</span>
      </div>
      <div
        v-for="(image, index) in references"
        :key="index"
        class="reference-row"
        :class="{ 'is-stitching': image.stitching }"
        data-testid="reference-row"
      >
        <template v-if="image.stitching">
          <div class="stitching-preview">
            <span class="loading-dot" />
          </div>
          <span class="stitching-label">拼接中…</span>
        </template>
        <template v-else>
          <img :src="image.uri" alt="参考图片" /><input
            v-model="image.name"
            :aria-label="`参考图名称 ${index + 1}`"
            maxlength="80"
          /><button
            type="button"
            class="icon-button"
            :aria-label="`移除参考图 ${index + 1}`"
            @click="references.splice(index, 1)"
          >
            <Trash2 :size="15" />
          </button>
        </template>
      </div>
      <p class="field-hint">最多 9 张，每张不超过 10MB；输入 @ 可引用参考图；添加与导入均在「素材管理」抽屉中完成。</p>
      <p class="material-notice">如果是提示词逆向任务导入的素材，在素材被替换后再删除原素材。</p>
    </section>
    <p v-if="error" role="alert" class="form-error">{{ error }}</p>
    <button
      class="submit-button"
      type="submit"
      :disabled="!canSubmit"
      data-testid="promptgen-submit"
    >
      生成 Prompt
    </button>
    <div
      v-if="importOpen"
      class="modal-overlay"
      @click.self="importOpen = false"
      @keydown.esc="importOpen = false"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="从提示词任务导入"
        class="import-dialog"
      >
        <header>
          <h2>从提示词任务导入</h2>
          <button
            type="button"
            class="icon-button"
            aria-label="关闭导入"
            @click="importOpen = false"
          >
            <X :size="18" />
          </button>
        </header>
        <div class="reverse-list">
          <button
            v-for="task in reverseTasks"
            :key="task.id"
            type="button"
            class="reverse-item"
            data-testid="import-reverse-item"
            @click="importTask(task)"
          >
            <strong>{{ task.name }}</strong
            ><small>{{ reverseResults(task).length }} 个片段 Prompt</small>
          </button>
        </div>
        <p v-if="!reverseTasks.length" class="empty-text">暂无已完成的提示词任务</p>
        <p v-if="error" role="alert" class="form-error">{{ error }}</p>
        <footer>
          <button type="button" class="secondary-button" @click="importOpen = false">取消</button>
        </footer>
      </section>
    </div>

    <!-- 素材管理右侧抽屉：人物/场景/物品 3 tab，货号导入入口在其内 -->
    <MaterialDrawer
      :open="materialDrawerOpen"
      mode="prompt"
      :items="references"
      :limit="9"
      :current-count="() => references.length"
      strict-images
      @close="materialDrawerOpen = false"
    />

    <!-- 入口行第 3 颗按钮：从素材库导入（prompt 模式只给图片素材） -->
    <AssetLibraryImportDialog
      :open="assetImportOpen"
      mode="prompt"
      :remaining="9 - references.length"
      @close="assetImportOpen = false"
      @complete="importLibraryAssets"
    />
  </form>
</template>

<style scoped>
.prompt-config {
  box-sizing: border-box;
  display: flex;
  width: 100%;
  min-width: 0;
  flex-direction: column;
  gap: 24px;
  padding-bottom: 24px;
  color: #0a0a0a;
  font-size: 14px;
}
.config-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.config-section h2,
.import-dialog h2 {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}
.template-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.template-card {
  display: flex;
  align-items: flex-start;
  flex-direction: column;
  gap: 8px;
  min-height: 120px;
  border: 1px solid #f1f1f1;
  border-radius: 16px;
  padding: 16px;
  background: #fff;
  box-shadow: 0 3px 16px 0 #f8f8f8;
  text-align: left;
  font: inherit;
  cursor: pointer;
  transition: border-color .16s, box-shadow .16s;
}
.template-card:hover:not(.template-card--active):not(:disabled) {
  border-color: #e5e5e5;
  box-shadow: 0 4px 20px 0 rgba(0, 0, 0, .06);
}
.template-card--active {
  border-color: #111;
  box-shadow: none;
}
.template-card svg {
  color: #737373;
}
.template-card small {
  font-size: 12px;
  color: #999;
  line-height: 1.6;
}
.template-card:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}
.label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.text-button {
  border: 0;
  background: transparent;
  padding: 4px 0;
  color: #737373;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.text-button:hover {
  color: #111;
}
.prompt-config textarea,
.reference-row input,
.task-name-input {
  box-sizing: border-box;
  width: 100%;
  border: 1px solid #dfe2e6;
  border-radius: 8px;
  background: #fff;
  padding: 10px 12px;
  outline: none;
  font: inherit;
  line-height: 1.6;
}
.prompt-config textarea {
  min-height: 124px;
  resize: vertical;
}
.prompt-config textarea:focus,
.reference-row input:focus,
.task-name-input:focus {
  border-color: #111;
  box-shadow: 0 0 0 2px rgba(17, 17, 17, .08);
}
.prompt-config textarea::placeholder {
  color: #999;
}
.reference-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.reference-row > img {
  width: 48px;
  height: 32px;
  object-fit: cover;
  border-radius: 6px;
}
.reference-row input {
  min-width: 0;
  flex: 1;
  padding: 7px 10px;
}
.task-name-input {
  height: 32px;
}
.icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  flex: none;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #999;
  cursor: pointer;
}
.icon-button:hover {
  background: #f5f5f5;
  color: #111;
}
.field-hint,
.material-notice {
  margin: 0;
  color: #999;
  font-size: 12px;
}
.material-notice {
  color: #737373;
  line-height: 1.6;
}
.submit-button {
  height: 36px;
  border: 0;
  border-radius: 8px;
  background: #111;
  color: #fff;
  font: inherit;
  font-size: 14px;
  cursor: pointer;
}
.submit-button:hover:not(:disabled) {
  background: #000;
}
.submit-button:disabled {
  background: #e5e5e5;
  color: #999;
  cursor: not-allowed;
}
.form-error {
  margin: 0;
  color: #e7000b;
  font-size: 12px;
}
.requirement-section {
  position: relative;
}
.mention-menu {
  position: absolute;
  left: 0;
  top: 100%;
  z-index: 10;
  min-width: 200px;
  max-height: 280px;
  overflow: auto;
  border: 1px solid #e5e5e5;
  border-radius: 12px;
  background: #fff;
  padding: 8px;
  box-shadow: 0 8px 24px -8px rgba(0, 0, 0, .16);
}
.mention-menu small {
  display: block;
  padding: 4px 8px;
  color: #999;
}
.mention-menu button {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  border: 0;
  border-radius: 4px;
  padding: 6px 8px;
  background: transparent;
  text-align: left;
  cursor: pointer;
}
.mention-menu button:hover {
  background: #f5f5f5;
}
.mention-menu img {
  width: 24px;
  height: 24px;
  object-fit: cover;
  border-radius: 4px;
}
.mention-menu p {
  padding: 4px 12px;
  font-size: 12px;
  color: #999;
}
.imported-prompt {
  border: 1px solid #f1f1f1;
  border-radius: 12px;
  padding: 16px;
  background: #fbfbfb;
  font-size: 12px;
}
.imported-prompt small {
  color: #737373;
}
.imported-prompt p {
  white-space: pre-wrap;
  line-height: 1.6;
}
.modal-overlay {
  position: fixed;
  z-index: 100;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, .45);
  padding: 20px;
}
.import-dialog {
  box-sizing: border-box;
  width: 480px;
  max-width: 100%;
  border-radius: 24px;
  background: #fff;
  padding: 24px;
  box-shadow: 0 24px 60px -20px rgba(0, 0, 0, .25), 0 8px 20px -8px rgba(0, 0, 0, .12);
}
.import-dialog header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.import-dialog footer {
  display: flex;
  justify-content: flex-end;
  margin-top: 20px;
}
.secondary-button {
  height: 32px;
  border: 1px solid #dfe2e6;
  border-radius: 8px;
  padding: 0 16px;
  background: #fbfbfb;
  color: #111;
  font: inherit;
  font-size: 14px;
  cursor: pointer;
}
.secondary-button:hover {
  border-color: #d4d4d4;
  background: #f5f5f5;
}
.empty-text {
  padding: 24px 0;
  text-align: center;
  color: #999;
  font-size: 12px;
}
@media (max-width: 600px) {
  .template-grid {
    grid-template-columns: 1fr;
  }
  .label-row {
    align-items: flex-start;
    flex-direction: column;
    gap: 5px;
  }
}
.imported-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}
.imported-tags span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 1px solid #e5e5e5;
  border-radius: 6px;
  background: #fff;
  padding: 3px 6px;
  font-size: 12px;
}
.imported-tags img {
  width: 20px;
  height: 20px;
  object-fit: cover;
  border-radius: 4px;
}
.reverse-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 400px;
  overflow: auto;
  margin-top: 20px;
}
.reverse-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  border: 1px solid #f1f1f1;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 3px 16px 0 #f8f8f8;
  padding: 16px;
  text-align: left;
  font: inherit;
  font-size: 14px;
  cursor: pointer;
  transition: border-color .16s, box-shadow .16s;
}
.reverse-item:hover {
  border-color: #e5e5e5;
  box-shadow: 0 4px 20px 0 rgba(0, 0, 0, .06);
}
.reverse-item small {
  font-size: 12px;
  color: #999;
}

/* ── 入口行（线上实测：位于创作需求标题右侧、右对齐、h32 / 7px 14px / radius 8 / #d3d3d3）── */
.pcfg__import-btns {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
}
.pcfg__entry-btn {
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
.pcfg__entry-btn:hover {
  border-color: #111;
  background: #fbfbfb;
}

/* ── section-heading: 参考图片区域的标题 + 计数 ──────────────────── */
.section-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.reference-count {
  font-size: 12px;
  color: #999;
  font-variant-numeric: tabular-nums;
}

/* ── 拼接中临时行 ──────────────────────────────────────────────────────── */
.reference-row.is-stitching {
  opacity: .6;
  pointer-events: none;
}
.stitching-preview {
  width: 48px;
  height: 32px;
  border-radius: 6px;
  background: #f5f5f5;
  display: grid;
  place-items: center;
  flex: none;
}
.loading-dot {
  display: inline-block;
  width: 9px;
  height: 9px;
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
   与视频生成页同一口径：根容器保持整块滚动区，仅内容块限宽 + margin-inline:auto。 */
.prompt-config > .config-section,
.prompt-config > .form-error,
.prompt-config > .submit-button {
  box-sizing: border-box;
  width: 100%;
  max-width: 720px;
  margin-inline: auto;
}
</style>
