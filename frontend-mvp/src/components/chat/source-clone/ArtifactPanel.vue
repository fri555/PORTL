<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Download, FileSpreadsheet, FileText, FileWarning, Maximize2, Minimize2, MoreHorizontal, PanelRightClose, Plus, Presentation, Search, X } from 'lucide-vue-next'
import { useProjectsStore, type ArtifactFile, type ArtifactKind } from '@/stores/projects'
import { brandDailyReportHtml } from '@/utils/artifactReportHtml'
import { KNOWLEDGE_REF_INVALID_LABEL, knowledgeRefStatus, readKnowledgeBases, readKnowledgeSnapshot } from '@/utils/prototypeKnowledgeRef'
import type { KnowledgeDestination } from '@/types/knowledge-source'
import ArtifactRowMenu from './ArtifactRowMenu.vue'

const props = defineProps<{ sessionId: string }>()
const emit = defineEmits<{ close: []; 'fullscreen-change': [fullscreen: boolean] }>()

const store = useProjectsStore()
store.defaultSessionArtifacts(props.sessionId)

const artifacts = computed(() => store.artifactsForSession(props.sessionId))

/*
 * A1：任务文件列表与已打开文件同为标签，可并存多个列表标签；「+」新增列表标签。
 * 列表标签名沿用线上文案「新标签页」，内容是本会话产物与本项目共享文件列表。
 */
type PanelTab = { id: string; type: 'list' | 'file'; name: string; fileId?: string }
let tabSeq = 0
function nextId(prefix: string) {
  tabSeq += 1
  return `${prefix}-${tabSeq}`
}
function newListTab(): PanelTab {
  return { id: nextId('list'), type: 'list', name: '新标签页' }
}

const tabs = ref<PanelTab[]>([newListTab()])
const activeTabId = ref(tabs.value[0].id)
const activeTab = computed(() => tabs.value.find(tab => tab.id === activeTabId.value) ?? tabs.value[0])
const view = computed(() => (activeTab.value.type === 'file' ? 'preview' : 'list'))
watch(activeTabId, () => { fullscreen.value = false })

const activeFile = computed(() => {
  if (activeTab.value.type !== 'file' || !activeTab.value.fileId) return undefined
  const current = [...artifacts.value.session, ...artifacts.value.project].find(file => file.id === activeTab.value.fileId)
  // 保留标签用于切换，但不继续展示已从当前可见列表撤回的文件内容。
  return current ?? { id: activeTab.value.fileId, name: activeTab.value.name, available: false } as ArtifactFile
})

const notice = ref('')
/* A3：列表顶部按文件名搜索，搜索词在列表标签之间共用，清空即恢复完整列表。 */
const query = ref('')
function matchName(name: string) {
  const keyword = query.value.trim().toLowerCase()
  return !keyword || name.toLowerCase().includes(keyword)
}
const sessionList = computed(() => artifacts.value.session.filter(file => matchName(file.name)))
const projectList = computed(() => artifacts.value.project.filter(file => matchName(file.name)))
// 本项目共享文件分组随项目模式交付，会话不属于项目时不显示该分组。
const projectGroupVisible = computed(() => Boolean(artifacts.value.projectName || artifacts.value.project.length))
const noMatch = computed(() => Boolean(query.value.trim()) && !sessionList.value.length && !projectList.value.length)
const previewHtml = computed(() => {
  if (!activeFile.value) return '<p>暂无预览内容</p>'
  if (activeFile.value.template === 'brand-daily') return brandDailyReportHtml()
  return activeFile.value.preview || '<p>暂无预览内容</p>'
})

/* A2：页面内全屏，覆盖左侧会话列表与对话区，保留顶部全局导航；Esc 或再次点击退出。 */
const fullscreen = ref(false)
watch(fullscreen, value => emit('fullscreen-change', value))
function toggleFullscreen() { fullscreen.value = !fullscreen.value }
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && fullscreen.value) fullscreen.value = false
}
onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('click', closeMenu)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('click', closeMenu)
  emit('fullscreen-change', false)
})

/*
 * A4：行内「···」菜单承载下载与保存到知识库，同一时刻只展开一行。
 * 落点口径与知识中心可写落点一致：个人知识库根目录与其下一层目录。
 */
const menuFileId = ref('')
const savedPaths = ref<Record<string, string>>({})
const knowledgeDestinations = computed<KnowledgeDestination[]>(() => {
  void store.files
  return readKnowledgeBases().filter(base => base.space === 'personal').flatMap(base => [
    { id: base.id, name: base.name, kind: 'kb' as const, path: base.name, space: base.space },
    ...(base.nodes ?? []).filter(node => node.kind === 'folder')
      .map(node => ({ id: node.id, name: node.name, kind: 'folder' as const, parentId: base.id, path: `${base.name} / ${node.name}`, space: base.space })),
  ])
})
function toggleMenu(file: ArtifactFile) {
  menuFileId.value = menuFileId.value === file.id ? '' : file.id
}
function closeMenu() { menuFileId.value = '' }
function saveToKnowledge(file: ArtifactFile, destination: KnowledgeDestination) {
  const path = destination.path || destination.name
  savedPaths.value = { ...savedPaths.value, [file.id]: path }
  notice.value = `「${file.name}」已保存到「${path}」`
}

function openFile(file: ArtifactFile) {
  closeMenu()
  // 来源已失效：不进入预览，只在列表下方提示，条目本身仍然保留在资源池中。
  if (isInvalidKnowledgeRef(file)) { notice.value = `${file.name}：${KNOWLEDGE_REF_INVALID_LABEL}`; return }
  const existing = tabs.value.find(tab => tab.fileId === file.id)
  if (!existing) tabs.value = [...tabs.value, { id: nextId('file'), type: 'file', name: file.name, fileId: file.id }]
  else if (existing.name !== file.name) tabs.value = tabs.value.map(tab => (tab.id === existing.id ? { ...tab, name: file.name } : tab))
  activeTabId.value = (existing ?? tabs.value.at(-1)!).id
  notice.value = ''
}
function switchTab(id: string) { activeTabId.value = id }
function closeTab(id: string) {
  const index = tabs.value.findIndex(tab => tab.id === id)
  const next = tabs.value.filter(tab => tab.id !== id)
  tabs.value = next.length ? next : [newListTab()]
  if (activeTabId.value === id) activeTabId.value = (next[index - 1] ?? next[0] ?? tabs.value[0]).id
}
function addListTab() {
  const tab = newListTab()
  tabs.value = [...tabs.value, tab]
  activeTabId.value = tab.id
}
function showList() {
  const list = tabs.value.find(tab => tab.type === 'list')
  if (list) activeTabId.value = list.id
  else addListTab()
}

/*
 * B4：资源池里的知识库引用失效后条目保留，但不可打开。
 * 失效判定只读回知识中心，不在产物栏另存一份状态或落点。
 */
const knowledgeSnapshot = computed(() => {
  void store.files
  return readKnowledgeSnapshot()
})
function isInvalidKnowledgeRef(file: ArtifactFile) {
  return knowledgeRefStatus(file, knowledgeSnapshot.value) === 'invalid'
}

function iconFor(kind: ArtifactKind) {
  if (kind === 'XLSX') return FileSpreadsheet
  if (kind === 'PPTX') return Presentation
  if (kind === 'PDF') return FileText
  return FileText
}

function download(file: ArtifactFile) {
  if (!file.available) { notice.value = '该文件暂不可预览或下载'; return }
  const body = `${file.name}\n${file.preview ?? '本地原型演示文件'}`
  const blob = new Blob([body], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = file.name.replace(/\.[^.]+$/, '.txt')
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  notice.value = '已开始下载'
}
</script>

<template>
  <div class="artifact-panel" :class="{ 'is-fullscreen': fullscreen }" data-testid="artifact-panel">
    <div class="artifact-panel__tabs">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        class="artifact-tab"
        :class="{ 'artifact-tab--list': tab.type === 'list', 'is-active': tab.id === activeTab.id }"
        type="button"
        :title="tab.name"
        :data-testid="tab.type === 'list' ? 'artifact-list-tab' : 'artifact-file-tab'"
        @click="switchTab(tab.id)"
      >
        <span>{{ tab.name }}</span>
        <X :size="12" @click.stop="closeTab(tab.id)" />
      </button>
      <button class="artifact-tab-add" type="button" title="新标签页" data-testid="artifact-add-tab" @click="addListTab"><Plus :size="14" /></button>
      <div class="artifact-tab-actions">
        <button class="artifact-tab-fullscreen" type="button" data-testid="artifact-fullscreen" :aria-label="fullscreen ? '退出全屏' : '全屏预览'" :title="fullscreen ? '退出全屏' : '全屏预览'" @click="toggleFullscreen">
          <Minimize2 v-if="fullscreen" :size="15" /><Maximize2 v-else :size="15" />
        </button>
        <button v-if="!fullscreen" class="artifact-tab-collapse" type="button" aria-label="收起产物栏" title="收起产物栏" data-testid="artifact-collapse" @click="emit('close')"><PanelRightClose :size="15" /></button>
      </div>
    </div>

    <header v-if="view === 'preview' && activeFile" class="artifact-panel__head">
      <div class="artifact-file-meta">
        <span class="artifact-file-icon"><FileText :size="16" /></span>
        <strong class="artifact-file-name" :title="activeFile.name">{{ activeFile.name }}</strong>
      </div>
      <div class="artifact-head-actions">
        <button type="button" title="下载文件" :disabled="!activeFile.available" @click="download(activeFile)"><Download :size="14" />下载</button>
        <button type="button" aria-label="关闭当前文件" title="关闭" @click="closeTab(activeTab.id)"><X :size="18" /></button>
      </div>
    </header>

    <div v-if="view === 'list'" class="artifact-panel__body">
      <div class="artifact-search">
        <Search :size="14" />
        <input v-model="query" type="search" placeholder="搜索文件…" aria-label="搜索文件" data-testid="artifact-search" />
      </div>

      <section v-if="sessionList.length || !query.trim()" class="artifact-group">
        <div v-for="file in sessionList" :key="file.id" class="artifact-row" role="button" tabindex="0" :data-testid="'artifact-session-row-' + file.id" @click="openFile(file)" @keydown.enter="openFile(file)">
          <component :is="iconFor(file.kind)" :size="16" />
          <strong>{{ file.name }}</strong>
          <FileWarning v-if="!file.available" :size="14" class="artifact-row__warn" />
          <em v-if="savedPaths[file.id]" class="artifact-row__saved" :title="'已保存到 ' + savedPaths[file.id]">已保存</em>
          <button class="artifact-row__more" :class="{ 'is-open': menuFileId === file.id }" type="button" aria-label="更多操作" title="更多操作" data-testid="artifact-row-more" @click.stop="toggleMenu(file)"><MoreHorizontal :size="14" /></button>
          <ArtifactRowMenu
            v-if="menuFileId === file.id"
            :file-name="file.name"
            :destinations="knowledgeDestinations"
            @download="closeMenu(); download(file)"
            @save="closeMenu(); saveToKnowledge(file, $event)"
          />
        </div>
        <p v-if="!artifacts.session.length" class="artifact-empty">本次会话还没有产物</p>
      </section>

      <section v-if="projectGroupVisible" class="artifact-group">
        <h3>本项目共享文件 <em>{{ projectList.length }}</em></h3>
        <p v-if="artifacts.projectName" class="artifact-group__hint">来自项目「{{ artifacts.projectName }}」，项目内其他对话也能使用</p>
        <div
          v-for="file in projectList"
          :key="file.id"
          class="artifact-row"
          :class="{ 'is-disabled': isInvalidKnowledgeRef(file) }"
          :data-testid="'artifact-project-row-' + file.id"
          @click="openFile(file)"
        >
          <component :is="iconFor(file.kind)" :size="16" />
          <strong>{{ file.name }}</strong>
          <em v-if="isInvalidKnowledgeRef(file)" class="artifact-row__invalid">{{ KNOWLEDGE_REF_INVALID_LABEL }}</em>
        </div>
        <p v-if="!artifacts.project.length" class="artifact-empty">本项目还没有共享文件</p>
      </section>

      <p v-if="noMatch" class="artifact-empty">没有匹配的文件</p>

      <p v-if="notice" class="artifact-notice" role="status">{{ notice }}</p>
    </div>

    <div v-else class="artifact-panel__body artifact-panel__preview" :key="activeTab.id">
      <template v-if="activeFile">
        <div v-if="!activeFile.available" class="artifact-preview__missing">
          <FileWarning :size="26" />
          <strong>该文件暂不可预览</strong>
          <p>可切换到其他文件或打开文件列表</p>
          <div><button type="button" @click="showList">打开文件列表</button></div>
        </div>
        <iframe
          v-else-if="activeFile.kind === 'HTML'"
          class="artifact-preview__frame"
          :srcdoc="previewHtml"
          sandbox="allow-scripts"
          title="文件预览"
        />
        <div v-else class="artifact-preview__doc">
          <component :is="iconFor(activeFile.kind)" :size="34" />
          <h4>{{ activeFile.name }}</h4>
          <p>{{ activeFile.preview || '本地原型演示文件' }}</p>
          <small>{{ activeFile.kind }} · {{ activeFile.size }} · {{ activeFile.createdAt }}</small>
        </div>
      </template>
      <p v-else class="artifact-empty">选择一个文件开始预览</p>
      <p v-if="notice" class="artifact-notice" role="status">{{ notice }}</p>
    </div>
  </div>
</template>

<style scoped>
.artifact-panel { display: flex; width: 100%; min-width: 0; height: 100%; flex: 1 1 auto; flex-direction: column; font-family: system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; }
/* 页面内全屏：盖住左侧会话列表与中间对话区，顶部全局导航保持可见。 */
.artifact-panel.is-fullscreen { position: fixed; top: 57px; right: 0; bottom: 0; left: 0; height: auto; z-index: 1100; border-left: 0; background: #fff; }
.artifact-panel__head { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 46px; padding: 8px 18px; border-bottom: 1px solid #ededed; }
.artifact-panel__head > div:first-child { min-width: 0; }
.artifact-panel__head > button,
.artifact-head-actions > button:last-child { display: grid; place-items: center; width: 28px; height: 28px; border: 0; border-radius: 7px; color: #666; background: transparent; cursor: pointer; }
.artifact-panel__head > button:hover,
.artifact-head-actions > button:last-child:hover { background: #f2f3f5; }
.artifact-file-meta { display: flex; min-width: 0; align-items: center; gap: 10px; }
.artifact-file-icon { display: grid; width: 30px; height: 30px; flex: 0 0 30px; place-items: center; border-radius: 8px; color: #fff; background: #8b5cf6; }
.artifact-file-name { overflow: hidden; min-width: 0; font-size: 13px; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.artifact-head-actions { display: flex; flex: 0 0 auto; align-items: center; gap: 8px; }
.artifact-head-actions > button:not(:last-child) { display: inline-flex; align-items: center; gap: 5px; padding: 5px 8px; border: 0; border-radius: 7px; color: #555; background: transparent; font-size: 12px; cursor: pointer; }
.artifact-head-actions > button:not(:last-child):hover { background: #f2f3f5; }
.artifact-head-actions > button:disabled { color: #b6bbc3; cursor: not-allowed; }
.artifact-panel__tabs { display: flex; gap: 4px; overflow-x: auto; padding: 9px 14px; border-bottom: 1px solid #f0f1f3; scrollbar-width: none; }
.artifact-panel__tabs::-webkit-scrollbar { display: none; }
.artifact-tab { display: inline-flex; flex: 0 0 auto; align-items: center; gap: 5px; max-width: 150px; height: 27px; padding: 0 8px; border: 1px solid #e8e9ec; border-radius: 7px; color: #666; background: #fff; font-size: 11px; cursor: pointer; }
.artifact-tab span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.artifact-tab.is-active { border-color: #b9cdf0; color: #2469c8; background: #f2f7ff; }
.artifact-tab--list { color: #444; }
.artifact-tab-actions { display: flex; flex: 0 0 auto; align-items: center; gap: 4px; margin-left: auto; }
.artifact-tab-add,
.artifact-tab-fullscreen,
.artifact-tab-collapse { display: grid; flex: 0 0 auto; width: 26px; height: 27px; place-items: center; border: 0; border-radius: 7px; color: #666; background: transparent; cursor: pointer; }
.artifact-tab-add { margin-left: 2px; }
.artifact-tab-add:hover,
.artifact-tab-fullscreen:hover,
.artifact-tab-collapse:hover { background: #f2f3f5; }
/* 滚动条贴面板右缘：滚动容器自身不留左右内边距，缩进改由行内边距承担。 */
.artifact-panel__body { flex: 1; min-height: 0; overflow-y: auto; padding: 14px 0 24px; }
.artifact-search { display: flex; align-items: center; gap: 7px; margin: 0 18px 12px; padding: 7px 10px; border: 1px solid #e6e8ec; border-radius: 8px; color: #9aa0a8; background: #f7f8fa; }
.artifact-search input { min-width: 0; flex: 1; border: 0; outline: none; color: #333; background: transparent; font-size: 12px; }
.artifact-search input::-webkit-search-cancel-button { display: none; }
.artifact-search input::placeholder { color: #a8adb5; }
.artifact-group { margin-bottom: 14px; }
.artifact-group h3 { display: flex; align-items: center; gap: 6px; margin: 0 0 8px; padding: 0 18px; color: #4a505a; font-size: 12px; font-weight: 600; }
.artifact-group h3 em { color: #9aa0a8; font-size: 11px; font-style: normal; }
.artifact-group__hint { margin: -2px 0 9px; padding: 0 18px; color: #9aa0a8; font-size: 11px; line-height: 17px; }
/* 扁平列表：一行一个文件，只展示文件名；「···」菜单贴右缘展开。 */
.artifact-row { position: relative; display: flex; width: 100%; align-items: center; gap: 9px; padding: 11px 18px; border: 0; border-bottom: 1px solid #f2f3f5; color: #6c7683; background: transparent; cursor: pointer; text-align: left; }
.artifact-row:hover { background: #f7f9fc; }
.artifact-row:focus-visible { outline: 2px solid #b9cdf0; outline-offset: -2px; }
.artifact-row > svg:first-child { flex: 0 0 16px; }
.artifact-row strong { overflow: hidden; min-width: 0; flex: 1; color: #333; font-size: 12.5px; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.artifact-row__warn { flex: 0 0 14px; color: #d99a2b; }
.artifact-row__more { display: grid; width: 24px; height: 24px; flex: 0 0 24px; place-items: center; border: 0; border-radius: 6px; color: #8a9099; background: transparent; opacity: 0; cursor: pointer; }
.artifact-row:hover .artifact-row__more,
.artifact-row__more:focus-visible,
.artifact-row__more.is-open { opacity: 1; }
.artifact-row__more:hover { color: #333; background: #eef0f4; }
.artifact-row__saved { flex: 0 0 auto; padding: 1px 6px; border-radius: 5px; background: #eef7f0; color: #2f8a4c; font-size: 10px; font-style: normal; }
.artifact-row.is-disabled { opacity: 0.6; cursor: not-allowed; }
.artifact-row.is-disabled:hover { background: transparent; }
.artifact-row.is-disabled strong { color: #8a9099; }
.artifact-row__invalid { flex: 0 0 auto; padding: 1px 6px; border: 1px solid #f0d7d5; border-radius: 5px; background: #fdf2f1; color: #b4453f; font-size: 10px; font-style: normal; }
.artifact-empty { margin: 12px 18px; color: #a0a5ad; font-size: 11px; line-height: 18px; }
.artifact-panel__preview { display: flex; flex-direction: column; padding: 0; }
.artifact-preview__frame { flex: 1; min-height: 320px; width: 100%; border: 0; border-radius: 0; background: #f5f7fb; }
.artifact-panel.is-fullscreen .artifact-preview__frame { min-height: 0; }
.artifact-preview__doc { display: flex; flex: 1; flex-direction: column; align-items: center; justify-content: center; gap: 10px; margin: 16px 18px; padding: 24px; border: 1px solid #eceef1; border-radius: 9px; background: #fafbfc; text-align: center; color: #8a9099; }
.artifact-preview__doc h4 { margin: 0; color: #333; font-size: 13px; font-weight: 500; }
.artifact-preview__doc p { margin: 0; font-size: 12px; line-height: 19px; }
.artifact-preview__doc small { font-size: 10px; }
.artifact-preview__missing { display: flex; flex: 1; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 30px 18px; color: #9aa0a8; text-align: center; }
.artifact-preview__missing strong { color: #444; font-size: 13px; font-weight: 500; }
.artifact-preview__missing p { margin: 0; font-size: 11px; }
.artifact-preview__missing div { display: flex; gap: 8px; margin-top: 8px; }
.artifact-preview__missing div button { padding: 6px 10px; border: 1px solid #e4e6ea; border-radius: 7px; background: #fff; color: #555; font-size: 11px; cursor: pointer; }
.artifact-notice { margin: 0; padding: 8px 18px; color: #2469c8; font-size: 11px; }
</style>
