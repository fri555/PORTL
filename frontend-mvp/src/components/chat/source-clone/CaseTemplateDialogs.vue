<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import { Copy, Download, FileText, X } from 'lucide-vue-next'
import type { PrototypeCase, PrototypeCaseAsset } from '@/utils/casePrototypeStore'
import CaseArt from './CaseArt.vue'
import CaseCard from './CaseCard.vue'

const props = defineProps<{ detail: PrototypeCase | null; allOpen: boolean; cases: PrototypeCase[] }>()
const emit = defineEmits<{
  'close-detail': []
  'close-all': []
  pick: [item: PrototypeCase]
  use: [item: PrototypeCase]
}>()

const activeArtifactId = ref('')
const detailCloseButton = ref<HTMLButtonElement | null>(null)
let priorBodyOverflow = ''

watch(() => props.detail?.id, async value => {
  activeArtifactId.value = ''
  if (value) {
    await nextTick()
    detailCloseButton.value?.focus()
  }
})

watch(() => Boolean(props.detail || props.allOpen), open => {
  document.body.style.overflow = open ? 'hidden' : priorBodyOverflow
})

function handleKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  if (props.detail) emit('close-detail')
  else if (props.allOpen) emit('close-all')
}

onMounted(() => {
  priorBodyOverflow = document.body.style.overflow
  window.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
  document.body.style.overflow = priorBodyOverflow
})

const activeArtifact = computed<PrototypeCaseAsset | null>(() => {
  const list = props.detail?.artifacts ?? []
  return list.find(item => item.id === activeArtifactId.value) ?? list[0] ?? null
})

function artifactKind(asset: PrototypeCaseAsset) {
  const mime = asset.dataUrl.startsWith('data:') ? asset.dataUrl.slice(5, asset.dataUrl.indexOf(';')) : ''
  if (mime.startsWith('image/')) return 'image'
  if (mime === 'application/pdf') return 'pdf'
  if (mime.startsWith('text/') || mime === 'application/json') return 'text'
  if (/\.(txt|md|csv|json)$/i.test(asset.name)) return 'text'
  return 'other'
}

const previewKind = computed(() => (activeArtifact.value ? artifactKind(activeArtifact.value) : ''))

const previewFormat = computed(() => {
  if (previewKind.value !== 'text') return previewKind.value
  const name = activeArtifact.value?.name ?? ''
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

function formatKb(size: number) {
  return `${Math.max(1, Math.round(size / 1024))} KB`
}

async function copyPrompt(item: PrototypeCase) {
  try {
    if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable')
    await navigator.clipboard.writeText(item.prompt)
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
    toast(copied ? '提示词已复制' : '复制失败，请手动选择提示词')
  } catch {
    toast('复制失败，请手动选择提示词')
  }
}
</script>

<template>
  <Teleport to="body">
    <div v-if="detail" class="case-mask" data-testid="case-detail-mask" @mousedown.self="emit('close-detail')">
      <div
        class="case-dialog case-dialog--split"
        role="dialog"
        aria-modal="true"
        :aria-label="`案例详情：${detail.title}`"
        data-testid="case-detail-dialog"
      >
        <button ref="detailCloseButton" type="button" class="case-close" aria-label="关闭案例详情" @click="emit('close-detail')">
          <X :size="16" />
        </button>

        <div class="case-preview" data-testid="case-preview">
          <template v-if="activeArtifact">
            <img
              v-if="previewKind === 'image'"
              class="case-hero__image"
              :src="activeArtifact.dataUrl"
              :alt="activeArtifact.name"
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
              :src="activeArtifact.dataUrl"
              :title="activeArtifact.name"
            ></iframe>
            <div v-else class="case-preview__fallback">
              <FileText :size="30" />
              <strong>{{ activeArtifact.name }}</strong>
              <span>该格式暂不支持在线预览，下载后可查看完整内容。</span>
              <a
                :href="activeArtifact.dataUrl"
                :download="activeArtifact.name"
                class="case-btn case-btn--ghost case-btn--sm"
                data-testid="case-artifact-download"
              ><Download :size="13" />下载查看</a>
            </div>
            <span class="case-preview__label">{{ activeArtifact.name }}</span>
          </template>
          <template v-else>
            <img v-if="detail.image" class="case-hero__image" :src="detail.image.dataUrl" :alt="detail.title" />
            <CaseArt v-else :kind="detail.art" />
            <span class="case-preview__label">案例海报</span>
          </template>
        </div>

        <div class="case-side">
          <header class="case-head">
            <h3>{{ detail.title }}</h3>
            <div class="case-tags">
              <span class="case-tag case-tag--hl">{{ detail.tag }}</span>
              <span v-if="detail.subcategory" class="case-tag">{{ detail.subcategory }}</span>
              <span v-if="detail.artifacts?.length" class="case-tag case-tag--artifact">{{ detail.artifacts.length }} 个产物</span>
            </div>
          </header>

          <div class="case-body">
            <p class="case-intro" data-testid="case-detail-intro">{{ detail.intro || detail.value }}</p>

            <div class="case-author">
              <span class="case-author__avatar">{{ (detail.user || '同').slice(0, 1) }}</span>
              <span class="case-author__name">{{ detail.user ? `落地人 · ${detail.user}` : '落地人待补充' }}</span>
              <span class="case-author__count" data-testid="case-clone-count">{{ detail.cloneCount ?? 0 }} 人做同款</span>
            </div>

            <div class="case-block">
              <span class="case-kv__k">提示词</span>
              <div class="case-prompt" data-testid="case-detail-prompt">{{ detail.prompt }}</div>
              <button type="button" class="case-copy" data-testid="case-copy-button" @click="copyPrompt(detail)">
                <Copy :size="12" />复制提示词
              </button>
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
                    @click="activeArtifactId = artifact.id"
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
                    <small>{{ artifactTypeLabel(artifact) }} · {{ formatKb(artifact.size) }}</small>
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
            <button type="button" class="case-btn case-btn--primary" data-testid="case-use-button" @click="emit('use', detail)">做同款</button>
          </footer>
        </div>
      </div>
    </div>

    <div v-if="allOpen" class="case-mask" data-testid="case-all-mask" @mousedown.self="emit('close-all')">
      <div
        class="case-dialog case-dialog--wide"
        role="dialog"
        aria-modal="true"
        aria-label="全部案例"
        data-testid="case-all-dialog"
      >
        <header class="case-head">
          <div>
            <h3>全部案例</h3>
            <div class="case-tags"><span class="case-tag">按部门匹配与热度排序</span></div>
          </div>
          <button type="button" class="case-close case-close--inline" aria-label="关闭全部案例" @click="emit('close-all')">
            <X :size="16" />
          </button>
        </header>
        <div class="case-body case-body--grid">
          <CaseCard
            v-for="item in cases"
            :key="item.id"
            :item="item"
            data-testid="case-all-card"
            @open="emit('pick', item)"
          />
        </div>
        <footer class="case-foot">
          <button type="button" class="case-btn case-btn--ghost" @click="emit('close-all')">关闭</button>
        </footer>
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
  border-radius: 18px;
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

.case-dialog--wide {
  max-width: 780px;
}

.case-dialog--split {
  position: relative;
  display: grid;
  max-width: 1040px;
  min-height: 540px;
  grid-template-columns: minmax(0, 1fr) 430px;
}

.case-dialog--split .case-head {
  padding-right: 54px;
}

.case-close {
  position: absolute;
  right: 14px;
  top: 14px;
  z-index: 2;
  display: grid;
  width: 30px;
  height: 30px;
  place-items: center;
  border: 0;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.86);
  color: #6b7280;
  cursor: pointer;
}

.case-close:hover {
  background: #fff;
  color: #14161a;
}

.case-close--inline {
  position: static;
  margin-left: auto;
  background: transparent;
}

.case-close--inline:hover {
  background: #f7f8fa;
}

.case-preview {
  position: relative;
  display: grid;
  min-width: 0;
  place-items: center;
  overflow: hidden;
  background: #f4f5f7;
}

.case-preview svg,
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

.case-preview__label {
  position: absolute;
  left: 16px;
  bottom: 14px;
  max-width: calc(100% - 32px);
  overflow: hidden;
  border-radius: 6px;
  padding: 4px 8px;
  background: rgba(20, 22, 26, 0.62);
  color: #fff;
  font-size: 10.5px;
  text-overflow: ellipsis;
  white-space: nowrap;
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
  align-items: flex-start;
  gap: 10px;
  padding: 26px 24px 12px;
}

.case-head h3 {
  margin: 0;
  color: #14161a;
  font-size: 19px;
  font-weight: 700;
  line-height: 1.4;
}

.case-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 9px;
}

.case-tag {
  border-radius: 6px;
  padding: 3px 8px;
  background: #f7f8fa;
  color: #3d434d;
  font-size: 11px;
}

.case-tag--hl {
  background: #fff2e9;
  color: #e85a0c;
  font-weight: 600;
}

.case-tag--artifact {
  background: #eef4ff;
  color: #2f6fed;
}

.case-body {
  overflow-y: auto;
  padding: 0 24px;
}

.case-body--grid {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  padding-bottom: 4px;
}

.case-intro {
  margin: 4px 0 14px;
  color: #4b5261;
  font-size: 13px;
  line-height: 1.7;
}

.case-author {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 18px;
  color: #6b7280;
  font-size: 12px;
}

.case-author__avatar {
  display: grid;
  width: 24px;
  height: 24px;
  place-items: center;
  border-radius: 50%;
  background: #f0f2f6;
  color: #3d434d;
  font-size: 11px;
  font-weight: 600;
}

.case-author__count {
  margin-left: auto;
  border-radius: 999px;
  padding: 3px 9px;
  background: #fff2e9;
  color: #e85a0c;
  font-weight: 600;
}

.case-block {
  margin-bottom: 18px;
}

.case-kv__k {
  display: block;
  margin-bottom: 7px;
  color: #9aa1ac;
  font-size: 11.5px;
}

.case-prompt {
  max-height: 128px;
  overflow-y: auto;
  border: 1px solid #f1f3f6;
  border-radius: 11px;
  padding: 12px 13px;
  background: #f7f8fa;
  color: #3d434d;
  font-size: 12.5px;
  line-height: 1.7;
  white-space: pre-wrap;
}

.case-copy {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-top: 8px;
  border: 0;
  border-radius: 7px;
  padding: 5px 9px;
  background: transparent;
  color: #6b7280;
  font: inherit;
  font-size: 11.5px;
  cursor: pointer;
}

.case-copy:hover {
  background: #f7f8fa;
  color: #14161a;
}

.case-artifacts {
  display: grid;
  gap: 7px;
}

.case-artifact {
  display: flex;
  align-items: center;
  overflow: hidden;
  border: 1px solid #e8eaee;
  border-radius: 9px;
  background: #fff;
  transition: border-color 150ms ease, background-color 150ms ease;
}

.case-artifact.is-active {
  border-color: #ffc7a6;
  background: #fff8f3;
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
  color: #3d434d;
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
  color: #9aa1ac;
}

.case-artifact__download {
  display: grid;
  width: 32px;
  height: 34px;
  flex: 0 0 32px;
  place-items: center;
  color: #9aa1ac;
}

.case-artifact__download:hover {
  color: #e85a0c;
}

.case-foot {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 10px;
  margin-top: auto;
  border-top: 1px solid #f1f3f6;
  padding: 16px 24px 20px;
}

.case-btn {
  border: 0;
  border-radius: 10px;
  padding: 9px 16px;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 150ms ease;
}

.case-btn--primary {
  background: #ff6b1a;
  color: #fff;
}

.case-btn--primary:hover {
  background: #e85a0c;
}

.case-btn--ghost {
  border: 1px solid #e8eaee;
  background: #fff;
  color: #3d434d;
}

.case-btn--ghost:hover {
  background: #f7f8fa;
}

.case-btn--sm {
  padding: 6px 12px;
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
