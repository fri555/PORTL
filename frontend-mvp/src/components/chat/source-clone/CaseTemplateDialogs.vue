<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Check, Copy, Download, FileText, X } from 'lucide-vue-next'
import type { PrototypeCase, PrototypeCaseAsset } from '@/utils/casePrototypeStore'
import { formatCaseAssetSize } from '@/utils/caseAssets'
import CaseArt from './CaseArt.vue'

const props = defineProps<{ detail: PrototypeCase | null }>()
const emit = defineEmits<{
  'close-detail': []
  use: [item: PrototypeCase]
}>()

const activeArtifactId = ref('')
const closedArtifactIds = ref<string[]>([])
const detailCloseButton = ref<HTMLButtonElement | null>(null)
const copiedField = ref('')
let copyResetTimer: ReturnType<typeof setTimeout> | null = null
let priorBodyOverflow = ''

function markCopied(field: string) {
  copiedField.value = field
  if (copyResetTimer) clearTimeout(copyResetTimer)
  copyResetTimer = setTimeout(() => {
    copiedField.value = ''
  }, 1600)
}

watch(() => props.detail?.id, async value => {
  activeArtifactId.value = ''
  closedArtifactIds.value = []
  copiedField.value = ''
  if (value) {
    await nextTick()
    detailCloseButton.value?.focus()
  }
})

watch(() => Boolean(props.detail), open => {
  document.body.style.overflow = open ? 'hidden' : priorBodyOverflow
})

function handleKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  if (props.detail) emit('close-detail')
}

onMounted(() => {
  priorBodyOverflow = document.body.style.overflow
  window.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
  document.body.style.overflow = priorBodyOverflow
  if (copyResetTimer) clearTimeout(copyResetTimer)
})

const visibleArtifacts = computed(() => (props.detail?.artifacts ?? []).filter(item => !closedArtifactIds.value.includes(item.id)))

const activeArtifact = computed<PrototypeCaseAsset | null>(() => {
  const list = visibleArtifacts.value
  return list.find(item => item.id === activeArtifactId.value) ?? list[0] ?? null
})

const previewAsset = computed<PrototypeCaseAsset>(() => activeArtifact.value ?? { id: '', name: '', size: 0, dataUrl: '' })

const coverUrl = computed(() => props.detail?.image?.dataUrl ?? '')

function closeArtifactTab(id: string) {
  if (!closedArtifactIds.value.includes(id)) closedArtifactIds.value.push(id)
  if (activeArtifactId.value === id) activeArtifactId.value = ''
}

function openArtifactTab(id: string) {
  closedArtifactIds.value = closedArtifactIds.value.filter(item => item !== id)
  activeArtifactId.value = id
}

function artifactKind(asset: PrototypeCaseAsset) {
  const mime = asset.dataUrl.startsWith('data:') ? asset.dataUrl.slice(5, asset.dataUrl.indexOf(';')) : ''
  if (mime.startsWith('image/')) return 'image'
  if (/\.(png|jpe?g|webp|gif|svg)$/i.test(asset.name)) return 'image'
  if (mime === 'application/pdf') return 'pdf'
  if (mime.startsWith('text/') || mime === 'application/json') return 'text'
  if (/\.(txt|md|csv|json)$/i.test(asset.name)) return 'text'
  return 'other'
}

const previewKind = computed(() => (activeArtifact.value ? artifactKind(activeArtifact.value) : ''))

const previewFormat = computed(() => {
  if (previewKind.value !== 'text') return previewKind.value
  const name = previewAsset.value.name
  if (/\.csv$/i.test(name)) return 'csv'
  if (/\.(md|markdown)$/i.test(name)) return 'markdown'
  return 'text'
})

function artifactTypeLabel(asset: PrototypeCaseAsset) {
  const kind = artifactKind(asset)
  if (kind === 'image') return asset.dataUrl.startsWith('data:image/svg+xml') ? '报告' : '图片'
  if (kind === 'pdf') return 'PDF'
  const ext = asset.name.split('.').pop()
  return ext ? ext.toUpperCase() : '文件'
}

const previewText = computed(() => {
  const asset = activeArtifact.value
  if (!asset || previewKind.value !== 'text') return ''
  const comma = asset.dataUrl.indexOf(',')
  if (comma < 0) return ''
  const meta = asset.dataUrl.slice(0, comma)
  const payload = asset.dataUrl.slice(comma + 1)
  try {
    if (meta.includes(';base64')) {
      const bytes = Uint8Array.from(atob(payload), char => char.charCodeAt(0))
      return new TextDecoder('utf-8').decode(bytes)
    }
    return decodeURIComponent(payload)
  } catch {
    return ''
  }
})

function splitDelimitedLine(line: string, delimiter: string) {
  const cells: string[] = []
  let cell = ''
  let quoted = false
  for (let index = 0; index < line.length; index++) {
    const char = line[index]
    if (quoted) {
      if (char === '"' && line[index + 1] === '"') {
        cell += '"'
        index++
      } else if (char === '"') {
        quoted = false
      } else {
        cell += char
      }
    } else if (char === '"') {
      quoted = true
    } else if (char === delimiter) {
      cells.push(cell.trim())
      cell = ''
    } else {
      cell += char
    }
  }
  cells.push(cell.trim())
  return cells
}

function splitTableRow(line: string) {
  return line.replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim())
}

const csvPreview = computed(() => {
  if (previewFormat.value !== 'csv') return null
  const rows = previewText.value
    .split(/\r?\n/)
    .filter(line => line.trim())
    .map(line => splitDelimitedLine(line, ','))
  if (!rows.length) return null
  return { head: rows[0], rows: rows.slice(1, 101), total: Math.max(rows.length - 1, 0) }
})

interface MarkdownBlock {
  type: 'heading' | 'paragraph' | 'list' | 'table'
  level?: number
  text?: string
  items?: string[]
  rows?: string[][]
}

const markdownTableSeparator = /^\|?(\s*:?-{3,}:?\s*\|)+\s*$/

function parseMarkdown(source: string): MarkdownBlock[] {
  const lines = source.split(/\r?\n/)
  const blocks: MarkdownBlock[] = []
  let index = 0
  while (index < lines.length) {
    const trimmed = lines[index].trim()
    if (!trimmed) {
      index++
      continue
    }
    const heading = /^(#{1,4})\s+(.*)$/.exec(trimmed)
    if (heading) {
      blocks.push({ type: 'heading', level: heading[1].length, text: heading[2].trim() })
      index++
      continue
    }
    if (trimmed.startsWith('|') && index + 1 < lines.length && markdownTableSeparator.test(lines[index + 1].trim())) {
      const rows: string[][] = [splitTableRow(trimmed)]
      index += 2
      while (index < lines.length && lines[index].trim().startsWith('|')) {
        rows.push(splitTableRow(lines[index].trim()))
        index++
      }
      blocks.push({ type: 'table', rows })
      continue
    }
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = []
      while (index < lines.length && /^[-*]\s+/.test(lines[index].trim())) {
        items.push(lines[index].trim().replace(/^[-*]\s+/, ''))
        index++
      }
      blocks.push({ type: 'list', items })
      continue
    }
    blocks.push({ type: 'paragraph', text: trimmed })
    index++
  }
  return blocks
}

const markdownPreview = computed(() => {
  if (previewFormat.value !== 'markdown') return []
  return parseMarkdown(previewText.value)
})

function headingTag(block: MarkdownBlock) {
  return `h${Math.min(block.level ?? 2, 4)}`
}

async function copyPrompt(item: PrototypeCase) {
  try {
    if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable')
    await navigator.clipboard.writeText(item.prompt)
    markCopied('prompt')
    toast('提示词已复制')
    return
  } catch {
    // 权限被拒或无剪贴板 API 时退回 textarea 复制
  }
  try {
    const textarea = document.createElement('textarea')
    textarea.value = item.prompt
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const copied = document.execCommand('copy')
    document.body.removeChild(textarea)
    if (copied) markCopied('prompt')
    toast(copied ? '提示词已复制' : '复制失败，请手动选择提示词')
  } catch {
    toast('复制失败，请手动选择提示词')
  }
}

async function copyApproach(item: PrototypeCase) {
  try {
    if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable')
    await navigator.clipboard.writeText(item.approach ?? '')
    markCopied('approach')
    toast('案例做法已复制')
  } catch {
    toast('复制失败，请手动选择做法')
  }
}
</script>

<template>
  <Teleport to="body">
    <div v-if="detail" class="case-mask" data-testid="case-detail-mask" @mousedown.self="emit('close-detail')">
      <div
        class="case-dialog case-dialog--split"
        :class="{ 'case-dialog--noview': !detail.artifacts?.length }"
        role="dialog"
        aria-modal="true"
        :aria-label="`案例详情：${detail.title}`"
        data-testid="case-detail-dialog"
      >
        <button ref="detailCloseButton" type="button" class="case-close" aria-label="关闭案例详情" @click="emit('close-detail')">
          <X :size="16" />
        </button>

        <div v-if="detail.artifacts?.length" class="case-preview" data-testid="case-preview">
          <div v-if="visibleArtifacts.length" class="case-preview__tabs" role="tablist" aria-label="案例产物预览" data-testid="case-preview-tabs">
            <div
              v-for="artifact in visibleArtifacts"
              :key="artifact.id"
              role="tab"
              class="case-preview__tab"
              :class="{ 'is-active': activeArtifact?.id === artifact.id }"
              :aria-selected="activeArtifact?.id === artifact.id"
              :title="artifact.name"
              data-testid="case-preview-tab"
              @click="activeArtifactId = artifact.id"
            >
              <span class="case-preview__tab-name">{{ artifact.name }}</span>
              <button
                type="button"
                class="case-preview__tab-close"
                :aria-label="`关闭 ${artifact.name}`"
                data-testid="case-preview-tab-close"
                @click.stop="closeArtifactTab(artifact.id)"
              ><X :size="12" /></button>
            </div>
          </div>
          <div class="case-preview__stage">
            <template v-if="activeArtifact">
            <img
              v-if="previewKind === 'image'"
              class="case-hero__image"
              :src="previewAsset.dataUrl"
              :alt="previewAsset.name"
              decoding="async"
            />
            <div v-else-if="previewFormat === 'csv' && csvPreview" class="case-preview__doc" data-testid="case-preview-table">
              <table>
                <thead>
                  <tr>
                    <th v-for="(cell, cellIndex) in csvPreview.head" :key="cellIndex">{{ cell }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(row, rowIndex) in csvPreview.rows" :key="rowIndex">
                    <td v-for="(cell, cellIndex) in row" :key="cellIndex">{{ cell }}</td>
                  </tr>
                </tbody>
              </table>
              <p v-if="csvPreview.total > csvPreview.rows.length" class="case-preview__more">
                仅预览前 {{ csvPreview.rows.length }} 行，下载可查看全部 {{ csvPreview.total }} 行
              </p>
            </div>
            <div
              v-else-if="previewFormat === 'markdown'"
              class="case-preview__doc case-preview__markdown"
              data-testid="case-preview-markdown"
            >
              <template v-for="(block, blockIndex) in markdownPreview" :key="blockIndex">
                <component :is="headingTag(block)" v-if="block.type === 'heading'">{{ block.text }}</component>
                <ul v-else-if="block.type === 'list'">
                  <li v-for="(listItem, itemIndex) in block.items ?? []" :key="itemIndex">{{ listItem }}</li>
                </ul>
                <table v-else-if="block.type === 'table'">
                  <tr v-for="(row, rowIndex) in block.rows ?? []" :key="rowIndex">
                    <td v-for="(cell, cellIndex) in row" :key="cellIndex">{{ cell }}</td>
                  </tr>
                </table>
                <p v-else>{{ block.text }}</p>
              </template>
            </div>
            <pre v-else-if="previewFormat === 'text'" class="case-preview__text" data-testid="case-preview-text">{{ previewText }}</pre>
            <iframe
              v-else-if="previewFormat === 'pdf'"
              class="case-preview__frame"
              :src="previewAsset.dataUrl"
              :title="previewAsset.name"
            ></iframe>
            <div v-else class="case-preview__fallback">
              <FileText :size="30" />
              <strong>{{ previewAsset.name }}</strong>
              <span>该格式暂不支持在线预览，下载后可查看完整内容。</span>
              <a
                :href="previewAsset.dataUrl"
                :download="previewAsset.name"
                class="case-btn case-btn--ghost case-btn--sm"
                data-testid="case-artifact-download"
              ><Download :size="13" />下载查看</a>
            </div>
            </template>
            <div v-else class="case-preview__cover" data-testid="case-preview-cover">
              <img v-if="coverUrl" class="case-hero__image" :src="coverUrl" :alt="detail.title" decoding="async" />
              <CaseArt v-else :kind="detail.art" />
            </div>
          </div>
        </div>

        <div class="case-side">
          <header class="case-head">
            <h3>{{ detail.title }}</h3>
            <div class="case-tags">
              <span v-if="detail.subcategory" class="case-tag">{{ detail.subcategory }}</span>
              <span
                v-if="(detail.cloneCount ?? 0) > 0"
                class="case-tag"
                data-testid="case-clone-count"
              >{{ detail.cloneCount }} 人做同款</span>
            </div>
          </header>

          <div class="case-body">
            <div class="case-block">
              <span class="case-kv__k">简介</span>
              <p class="case-value" data-testid="case-detail-intro">{{ detail.intro }}</p>
            </div>
            <div v-if="detail.value" class="case-block">
              <span class="case-kv__k">价值</span>
              <p class="case-value" data-testid="case-detail-value">{{ detail.value }}</p>
            </div>

            <div class="case-block">
              <span class="case-kv__k">落地人</span>
              <p class="case-value" data-testid="case-detail-owner">{{ detail.user || '待补充' }}</p>
            </div>

            <div v-if="detail.prompt" class="case-block">
              <div class="case-block__head">
                <span class="case-kv__k">提示词</span>
                <button
                  type="button"
                  class="case-copy"
                  :class="{ 'is-copied': copiedField === 'prompt' }"
                  :aria-label="copiedField === 'prompt' ? '提示词已复制' : '复制提示词'"
                  :title="copiedField === 'prompt' ? '已复制' : '复制提示词'"
                  data-testid="case-copy-button"
                  @click="copyPrompt(detail)"
                >
                  <Check v-if="copiedField === 'prompt'" :size="14" />
                  <Copy v-else :size="14" />
                </button>
              </div>
              <div class="case-prompt" data-testid="case-detail-prompt">{{ detail.prompt }}</div>
            </div>
            <div v-else class="case-block">
              <span class="case-kv__k">案例做法</span>
              <div class="case-prompt" data-testid="case-detail-approach">{{ detail.approach }}</div>
            </div>

            <div v-if="detail.artifacts?.length" class="case-block" data-testid="case-detail-artifacts">
              <span class="case-kv__k">相关产物</span>
              <div class="case-artifacts">
                <div
                  v-for="artifact in detail.artifacts"
                  :key="artifact.id"
                  class="case-artifact"
                  :class="{ 'is-active': activeArtifact?.id === artifact.id }"
                >
                  <button
                    type="button"
                    class="case-artifact__pick"
                    :aria-pressed="activeArtifact?.id === artifact.id"
                    @click="openArtifactTab(artifact.id)"
                  >
                    <img
                      v-if="artifactKind(artifact) === 'image'"
                      class="case-artifact__thumb"
                      :src="artifact.dataUrl"
                      alt=""
                      loading="lazy"
                      decoding="async"
                    />
                    <FileText v-else :size="15" />
                    <span>{{ artifact.name }}</span>
                    <small>{{ artifactTypeLabel(artifact) }} · {{ formatCaseAssetSize(artifact.size) }}</small>
                  </button>
                  <a
                    :href="artifact.dataUrl"
                    :download="artifact.name"
                    class="case-artifact__download"
                    :aria-label="`下载 ${artifact.name}`"
                    data-testid="case-artifact-download"
                  ><Download :size="13" /></a>
                </div>
              </div>
            </div>
          </div>

          <footer class="case-foot">
            <button
              v-if="detail.prompt"
              type="button"
              class="case-btn case-btn--primary"
              data-testid="case-use-button"
              @click="emit('use', detail)"
            >做同款</button>
            <button
              v-else
              type="button"
              class="case-btn case-btn--primary"
              data-testid="case-copy-approach-button"
              @click="copyApproach(detail)"
            >复制做法</button>
          </footer>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.case-mask {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(16, 18, 22, 0.42);
}

.case-dialog {
  display: flex;
  width: 100%;
  max-width: 720px;
  max-height: 86vh;
  flex-direction: column;
  overflow: hidden;
  border-radius: 24px;
  background: #fff;
  box-shadow: 0 18px 48px rgba(20, 22, 26, 0.14);
  font-family:
    system-ui,
    -apple-system,
    'Segoe UI',
    'PingFang SC',
    'Microsoft YaHei',
    sans-serif;
}

.case-dialog--split {
  position: relative;
  display: grid;
  max-width: 1200px;
  min-height: 540px;
  grid-template-columns: minmax(0, 1fr) 400px;
}

.case-dialog--noview {
  grid-template-columns: minmax(0, 1fr);
}

.case-dialog--split .case-head {
  padding-right: 58px;
}

.case-close {
  position: absolute;
  right: 18px;
  top: 14px;
  z-index: 2;
  display: grid;
  width: 32px;
  height: 32px;
  place-items: center;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #111;
  cursor: pointer;
}

.case-close:hover {
  background: #f6f6f6;
}

.case-close:focus {
  outline: none;
}

.case-close:focus-visible {
  box-shadow: 0 0 0 2px rgba(17, 17, 17, 0.14);
}

.case-preview {
  display: flex;
  min-width: 0;
  overflow: hidden;
  flex-direction: column;
  background: #f4f5f7;
}

.case-preview__tabs {
  display: flex;
  flex: none;
  gap: 6px;
  overflow-x: auto;
  padding: 10px 12px 0;
  scrollbar-width: none;
}

.case-preview__tabs::-webkit-scrollbar {
  display: none;
}

.case-preview__tab {
  display: flex;
  flex: none;
  max-width: 200px;
  align-items: center;
  gap: 4px;
  border-radius: 8px 8px 0 0;
  padding: 5px 6px 5px 12px;
  background: #e9ebef;
  color: #4b5261;
  font-size: 12px;
  cursor: pointer;
}

.case-preview__tab:hover {
  background: #e0e3e8;
}

.case-preview__tab.is-active {
  background: #fff;
  color: #14161a;
  font-weight: 600;
}

.case-preview__tab-name {
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.case-preview__tab-close {
  display: grid;
  width: 16px;
  height: 16px;
  flex: none;
  place-items: center;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #8a919d;
  cursor: pointer;
}

.case-preview__tab-close:hover {
  background: rgba(20, 22, 26, 0.08);
  color: #14161a;
}

.case-preview__cover {
  display: grid;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  place-items: center;
  padding: 24px;
}

.case-preview__stage {
  position: relative;
  display: grid;
  flex: 1;
  min-height: 0;
  place-items: center;
  overflow: hidden;
}

.case-preview__stage svg,
.case-hero__image {
  display: block;
  width: 100%;
  height: 100%;
}

.case-hero__image {
  object-fit: contain;
}

.case-preview__frame {
  width: 100%;
  height: 100%;
  border: 0;
  background: #fff;
}

.case-preview__doc {
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  margin: 0;
  overflow: auto;
  padding: 26px 24px 44px;
  background: #fff;
  color: #3d434d;
  font-size: 12.5px;
  line-height: 1.7;
}

.case-preview__doc table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

.case-preview__doc th {
  position: sticky;
  top: 0;
  border-bottom: 1px solid #e5e8ed;
  padding: 8px 10px;
  background: #f7f8fa;
  color: #14161a;
  font-weight: 600;
  text-align: left;
  white-space: nowrap;
}

.case-preview__doc td {
  border-bottom: 1px solid #eef0f3;
  padding: 7px 10px;
  white-space: nowrap;
}

.case-preview__doc tbody tr:nth-child(even) td {
  background: #fbfbfc;
}

.case-preview__more {
  margin: 12px 0 0;
  color: #9aa1ac;
  font-size: 11px;
}

.case-preview__markdown h1,
.case-preview__markdown h2,
.case-preview__markdown h3,
.case-preview__markdown h4 {
  margin: 18px 0 8px;
  color: #14161a;
  line-height: 1.4;
}

.case-preview__markdown h1:first-child,
.case-preview__markdown h2:first-child,
.case-preview__markdown h3:first-child {
  margin-top: 0;
}

.case-preview__markdown h1 {
  font-size: 19px;
}

.case-preview__markdown h2 {
  font-size: 16px;
}

.case-preview__markdown h3,
.case-preview__markdown h4 {
  font-size: 13.5px;
}

.case-preview__markdown p {
  margin: 0 0 10px;
}

.case-preview__markdown ul {
  margin: 0 0 12px;
  padding-left: 18px;
}

.case-preview__markdown li {
  margin-bottom: 4px;
}

.case-preview__markdown table {
  margin: 4px 0 12px;
}

.case-preview__text {
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  margin: 0;
  overflow: auto;
  padding: 28px 26px 44px;
  background: #fff;
  color: #3d434d;
  font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', monospace;
  font-size: 12px;
  line-height: 1.75;
  white-space: pre-wrap;
  word-break: break-word;
}

.case-preview__fallback {
  display: flex;
  width: min(320px, 82%);
  flex-direction: column;
  align-items: center;
  gap: 10px;
  border: 1px dashed #d5d8de;
  border-radius: 14px;
  padding: 28px 22px;
  background: #fff;
  color: #6b7280;
  text-align: center;
}

.case-preview__fallback strong {
  max-width: 100%;
  overflow: hidden;
  color: #14161a;
  font-size: 13px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.case-preview__fallback span {
  font-size: 11.5px;
  line-height: 1.6;
}

.case-side {
  display: flex;
  min-width: 0;
  flex-direction: column;
  background: #fff;
}

.case-head {
  display: flex;
  flex: 0 0 auto;
  flex-direction: column;
  gap: 8px;
  border-bottom: 1px solid #eaeaea;
  padding: 20px 24px 16px;
}

.case-head h3 {
  margin: 0;
  color: #111;
  font-size: 18px;
  font-weight: 500;
  line-height: 1.4;
}

.case-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.case-tag {
  border-radius: 4px;
  padding: 3px 5px;
  background: #f6f6f6;
  color: #888;
  font-size: 12px;
  line-height: 1.4;
}

.case-body {
  overflow-y: auto;
  padding: 20px 24px 4px;
  scrollbar-color: #d4d4d4 transparent;
  scrollbar-width: thin;
}

.case-body::-webkit-scrollbar {
  width: 6px;
}

.case-body::-webkit-scrollbar-thumb {
  border-radius: 8px;
  background: #d4d4d4;
}

.case-block {
  margin-bottom: 16px;
}

.case-block__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 2px;
}

.case-kv__k {
  display: block;
  margin-bottom: 2px;
  color: #999;
  font-size: 12px;
  line-height: 1.5;
}

.case-block__head .case-kv__k {
  margin-bottom: 0;
}

.case-value {
  margin: 0;
  color: #111;
  font-size: 14px;
  line-height: 1.6;
}

.case-prompt {
  max-height: 180px;
  overflow-y: auto;
  border-radius: 8px;
  padding: 12px;
  background: #f6f6f6;
  color: #111;
  font-size: 14px;
  line-height: 1.6;
  white-space: pre-wrap;
  scrollbar-color: #d4d4d4 transparent;
  scrollbar-width: thin;
}

.case-prompt::-webkit-scrollbar {
  width: 6px;
}

.case-prompt::-webkit-scrollbar-thumb {
  border-radius: 8px;
  background: #d4d4d4;
}

.case-copy {
  display: grid;
  width: 24px;
  height: 24px;
  place-items: center;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #999;
  cursor: pointer;
  transition: background-color 150ms ease, color 150ms ease;
}

.case-copy:hover {
  background: #f6f6f6;
  color: #111;
}

.case-copy.is-copied {
  color: #111;
}

.case-artifacts {
  display: grid;
  gap: 8px;
}

.case-artifact {
  display: flex;
  align-items: center;
  overflow: hidden;
  border: 1px solid #eaeaea;
  border-radius: 8px;
  background: #fff;
  transition: border-color 150ms ease, background-color 150ms ease;
}

.case-artifact.is-active {
  border-color: #111;
}

.case-artifact__pick {
  display: flex;
  min-width: 0;
  flex: 1;
  align-items: center;
  gap: 8px;
  border: 0;
  padding: 9px 4px 9px 11px;
  background: transparent;
  color: #111;
  font: inherit;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}

.case-artifact__pick span {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.case-artifact__pick svg {
  flex: 0 0 auto;
}

.case-artifact__thumb {
  width: 28px;
  height: 22px;
  flex: 0 0 28px;
  border-radius: 4px;
  object-fit: cover;
}

.case-artifact__pick small {
  color: #999;
}

.case-artifact__download {
  display: grid;
  width: 32px;
  height: 34px;
  flex: 0 0 32px;
  place-items: center;
  color: #999;
}

.case-artifact__download:hover {
  color: #111;
}

.case-foot {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 10px;
  margin-top: auto;
  border-top: 1px solid #eaeaea;
  padding: 17px 24px 16px;
}

.case-btn {
  border: 0;
  border-radius: 8px;
  padding: 6px 16px;
  font: inherit;
  font-size: 14px;
  cursor: pointer;
  transition: background-color 150ms ease;
}

.case-btn--primary {
  width: 100%;
  background: #111;
  color: #fff;
}

.case-btn--primary:hover {
  background: #333;
}

.case-btn--ghost {
  border: 1px solid #eaeaea;
  background: #fff;
  color: #111;
}

.case-btn--ghost:hover {
  background: #f6f6f6;
}

.case-btn--sm {
  padding: 5px 12px;
  font-size: 12px;
}

@media (max-width: 900px) {
  .case-dialog--split {
    max-width: 720px;
    grid-template-columns: 1fr;
    grid-template-rows: minmax(220px, 34vh) minmax(0, 1fr);
  }
}
</style>
