<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowLeft, Check, Cloud, FileText, FolderPlus, ImagePlus, Info, Link, MessageSquarePlus, Pencil, Search, Trash2, UploadCloud, X } from 'lucide-vue-next'
import {
  PROJECT_NAME_ISSUE_LABEL,
  PROJECT_NAME_MAX_LENGTH,
  projectNameLength,
  useProjectsStore,
  type ArtifactFile,
  type ProjectNameIssue,
  type ProjectResourceCategory,
} from '@/stores/projects'
import { listPrototypeChatSessions } from '@/utils/prototypeChatStore'
import {
  KNOWLEDGE_REF_INVALID_LABEL,
  KNOWLEDGE_REF_SOURCE_LABEL,
  findKnowledgeDocument,
  knowledgeDocumentKey,
  knowledgeRefStatus,
  listKnowledgeDocumentGroups,
  readKnowledgeSnapshot,
  type KnowledgeSnapshot,
} from '@/utils/prototypeKnowledgeRef'

const props = defineProps<{ projectId: string }>()
const emit = defineEmits<{
  close: []
  'open-session': [sessionId: string]
  'new-session': [projectId: string]
  'delete-project': [projectId: string]
}>()

const store = useProjectsStore()
const project = computed(() => store.projects.find(item => item.id === props.projectId))
const sharedFiles = computed(() => store.projectSharedFiles(props.projectId))

/* R1：重命名的校验结果取 store，不再静默丢弃空值 */
const renaming = ref(false)
const renameValue = ref('')
const renameTouched = ref(false)
const renameChars = computed(() => projectNameLength(renameValue.value))
const renameIssue = computed<ProjectNameIssue | ''>(() => {
  const check = store.validateName(renameValue.value, props.projectId)
  return check.ok ? '' : check.reason ?? 'empty'
})
const renameError = computed(() => (renameIssue.value ? PROJECT_NAME_ISSUE_LABEL[renameIssue.value] : ''))
function startRename() {
  if (!project.value) return
  renameValue.value = project.value.name
  renameTouched.value = false
  renaming.value = true
}
function cancelRename() {
  renaming.value = false
  renameTouched.value = false
}
function saveRename() {
  renameTouched.value = true
  const result = store.renameProject(props.projectId, renameValue.value)
  if (result.ok) cancelRename()
}

/* R8：项目提示词只计数、不设前端长度上限（与智能体角色设定保持一致），名称字段仍按 R1 限 20 字 */
const promptDraft = ref(project.value?.systemPrompt ?? '')
watch(() => props.projectId, () => { promptDraft.value = project.value?.systemPrompt ?? '' })
const promptChars = computed(() => Array.from(promptDraft.value).length)
function savePrompt() {
  store.setProjectSystemPrompt(props.projectId, promptDraft.value)
}

const candidateSessions = computed(() => {
  const local = listPrototypeChatSessions().map(item => ({ id: item.id, title: item.prompt || item.id }))
  const presets = [
    { id: 'daily-default', title: '天马智擎助手 通用助手' },
    { id: 'daily-auth', title: '获取下我钉钉上相关信息' },
    { id: 'daily-document', title: '看下这个文档和附件' },
    { id: 'expert-capability', title: '你能做什么' },
    { id: 'expert-profit', title: '店铺利润情况分析' },
  ]
  return [...local, ...presets].filter((item, index, list) => list.findIndex(other => other.id === item.id) === index)
})
const pickedSession = ref('')
function addPickedSession() {
  if (!pickedSession.value) return
  // R6：移入只变更归属，会话历史文件不会因此进入项目资源池。
  store.addSessionToProject(pickedSession.value, props.projectId)
  pickedSession.value = ''
}
function detach(sessionId: string) {
  store.removeSessionFromProject(sessionId)
}

/* R9：资源池三类入口（文件 / 图片 / 云端资源），池内条目删除不弹二次确认 */
const resourceEntries: ReadonlyArray<{ category: ProjectResourceCategory; label: string; hint: string }> = [
  { category: 'file', label: '添加文件', hint: '表格 / 文档 / 报告' },
  { category: 'image', label: '添加图片', hint: '主图 / 截图 / 设计稿' },
  { category: 'cloud', label: '添加云端资源', hint: '知识库文档 / 钉钉文档链接' },
]
const RESOURCE_LABEL: Record<ProjectResourceCategory, string> = { file: '文件', image: '图片', cloud: '云端资源' }
function categoryOf(file: ArtifactFile): ProjectResourceCategory {
  return file.category ?? 'file'
}
function addResource(category: ProjectResourceCategory) {
  /* 云端资源先选来源（知识库文档引用 / 粘贴钉钉链接），其余两类保持一键新增 */
  if (category === 'cloud') { openCloudSourceDialog(); return }
  const index = sharedFiles.value.filter(file => categoryOf(file) === category).length + 1
  if (category === 'image') {
    store.addFileToProject(props.projectId, {
      name: `项目图片_${index}.png`, size: `${(320 + index * 46.5).toFixed(1)} KB`, kind: 'PNG', category: 'image',
      preview: `项目图片 ${index}｜原型演示图片`,
    })
    return
  }
  store.addFileToProject(props.projectId, {
    name: `项目资料_${index}.xlsx`, size: `${(18 + index * 2.4).toFixed(1)} KB`, kind: 'XLSX', category: 'file',
    preview: `项目资料 ${index}｜原型演示文件`,
  })
}
function removeResource(fileId: string) {
  store.removeProjectFile(fileId)
}

/*
 * B4：「添加云端资源」双来源并存（不是取代）。
 * - 从知识库选择文档：只建引用，不复制正文、不生成新的来源映射、不新增第二套落点记录；
 * - 粘贴钉钉文档 / 在线表格链接：保留原有行为（留空时沿用 seed 占位链接）。
 */
const cloudSourceOpen = ref(false)
const cloudSourceTab = ref<'library' | 'link'>('library')
const pickerKeyword = ref('')
const pickedDocs = ref<string[]>([])
const linkDraft = ref('')
/** 知识中心是唯一数据源：条目增删或重新打开弹窗时只读回查，不在本地缓存文档状态。 */
const knowledgeRefresh = ref(0)
const knowledgeSnapshot = computed<KnowledgeSnapshot>(() => {
  void store.files
  void knowledgeRefresh.value
  return readKnowledgeSnapshot()
})
const pickerGroups = computed(() => {
  const term = pickerKeyword.value.trim().toLowerCase()
  return listKnowledgeDocumentGroups(knowledgeSnapshot.value)
    .map(group => ({
      ...group,
      documents: group.documents.filter(doc => !term || `${doc.name} ${group.kbName} ${doc.folderName}`.toLowerCase().includes(term)),
    }))
    .filter(group => group.documents.length)
})
const pickedCount = computed(() => pickedDocs.value.length)
function statusOf(file: ArtifactFile) {
  return knowledgeRefStatus(file, knowledgeSnapshot.value)
}
/** 展示用路径：每次渲染回知识中心取，不落库，避免变成第二套落点记录。 */
function refPathOf(file: ArtifactFile) {
  const hit = findKnowledgeDocument(file, knowledgeSnapshot.value)
  if (!hit) return ''
  return hit.folderName ? `${hit.kbName} / ${hit.folderName}` : hit.kbName
}
function openCloudSourceDialog() {
  cloudSourceTab.value = 'library'
  pickerKeyword.value = ''
  pickedDocs.value = []
  linkDraft.value = ''
  knowledgeRefresh.value += 1
  cloudSourceOpen.value = true
}
function closeCloudSourceDialog() { cloudSourceOpen.value = false }
function togglePickedDoc(key: string) {
  pickedDocs.value = pickedDocs.value.includes(key) ? pickedDocs.value.filter(item => item !== key) : [...pickedDocs.value, key]
}
function confirmPickKnowledgeDocs() {
  const picked = knowledgeSnapshot.value.documents.filter(doc => pickedDocs.value.includes(knowledgeDocumentKey(doc)))
  /* 倒序入池，使先勾选的文档排在资源池更上方。 */
  picked.slice().reverse().forEach(doc => store.addFileToProject(props.projectId, {
    name: doc.name,
    size: doc.size,
    kind: 'LINK',
    category: 'cloud',
    refKbId: doc.kbId,
    refItemId: doc.itemId,
  }))
  knowledgeRefresh.value += 1
  closeCloudSourceDialog()
}
/** 粘贴链接子来源：保持既有 seed 方式，未填写链接时使用原型占位链接。 */
function addLinkedCloudResource(url: string) {
  const index = sharedFiles.value.filter(file => categoryOf(file) === 'cloud').length + 1
  store.addFileToProject(props.projectId, {
    name: `云端文档_${index}`, size: '—', kind: 'LINK', category: 'cloud',
    preview: url || `https://alidocs.dingtalk.com/i/nodes/prototype-resource-${index}`,
  })
}
function confirmAddLinkedResource() {
  addLinkedCloudResource(linkDraft.value.trim())
  knowledgeRefresh.value += 1
  closeCloudSourceDialog()
}
</script>

<template>
  <div class="project-detail" data-testid="project-detail">
    <header class="project-detail__head">
      <button class="project-detail__back" type="button" @click="emit('close')"><ArrowLeft :size="17" />返回</button>
      <div class="project-detail__title">
        <template v-if="renaming">
          <div class="project-detail__rename">
            <div class="project-detail__rename-row">
              <input
                v-model="renameValue"
                :maxlength="PROJECT_NAME_MAX_LENGTH"
                aria-label="项目名称"
                data-testid="panel-rename-input"
                :aria-invalid="renameTouched && renameIssue ? 'true' : 'false'"
                @keyup.enter="saveRename"
              />
              <span class="project-detail__count" data-testid="panel-rename-count">{{ renameChars }} / {{ PROJECT_NAME_MAX_LENGTH }}</span>
              <button type="button" data-testid="panel-rename-save" @click="saveRename">保存</button>
              <button type="button" aria-label="取消重命名" @click="cancelRename"><X :size="15" /></button>
            </div>
            <p v-if="renameTouched && renameError" class="project-detail__error" role="alert" data-testid="panel-rename-error">{{ renameError }}</p>
          </div>
        </template>
        <template v-else>
          <h1>{{ project?.name ?? '项目不存在' }}</h1>
          <button type="button" title="重命名项目" aria-label="重命名项目" @click="startRename"><Pencil :size="15" /></button>
        </template>
        <p>项目里的多个对话共用同一个资源池；资源只对本人的这些对话可见。</p>
      </div>
      <button v-if="project" class="project-detail__delete" type="button" @click="emit('delete-project', projectId)"><Trash2 :size="15" />删除项目</button>
    </header>

    <div v-if="project" class="project-detail__body">
      <section class="project-block">
        <header><strong>项目内对话</strong><span>{{ project.sessionIds.length }} 个</span></header>
        <div class="project-actions">
          <button class="project-primary" type="button" @click="emit('new-session', projectId)"><MessageSquarePlus :size="15" />新建对话</button>
          <select v-model="pickedSession" aria-label="选择要移入的会话">
            <option value="">选择已有会话移入…</option>
            <option v-for="item in candidateSessions" :key="item.id" :value="item.id">{{ item.title }}</option>
          </select>
          <button type="button" :disabled="!pickedSession" @click="addPickedSession">移入项目</button>
        </div>
        <ul class="project-sessions">
          <li v-for="sid in project.sessionIds" :key="sid">
            <button type="button" @click="emit('open-session', sid)"><FolderPlus :size="14" />{{ sid }}</button>
            <button type="button" title="移出项目" aria-label="移出项目" @click="detach(sid)"><X :size="14" /></button>
          </li>
          <li v-if="!project.sessionIds.length" class="project-empty">还没有对话，点「新建对话」开始。</li>
        </ul>
      </section>

      <section class="project-block" data-testid="project-prompt-block">
        <header><strong>项目提示词</strong><span data-testid="project-prompt-count">{{ promptChars }} 字符</span></header>
        <textarea
          v-model="promptDraft"
          class="project-prompt"
          rows="4"
          aria-label="项目提示词"
          data-testid="project-prompt-input"
          placeholder="例如：输出结论前先说明数据口径与时间范围；金额保留两位小数。"
          @input="savePrompt"
        />
        <p class="project-block__note"><Info :size="12" />仅对项目内新建会话生效，拼接在智能体系统提示词之后；已移入的对话不追加。</p>
      </section>

      <section class="project-block" data-testid="project-resources">
        <header><strong>项目资源池</strong><span>{{ sharedFiles.length }} 个</span></header>
        <div class="project-actions project-actions--resources">
          <button
            v-for="entry in resourceEntries"
            :key="entry.category"
            class="resource-entry"
            type="button"
            :title="entry.hint"
            :data-testid="'resource-add-' + entry.category"
            @click="addResource(entry.category)"
          >
            <component :is="entry.category === 'image' ? ImagePlus : entry.category === 'cloud' ? Cloud : UploadCloud" :size="15" />{{ entry.label }}
          </button>
          <small class="resource-scope">项目内新建对话产生的产物会进入这里；移入的对话不会自动带入其历史素材</small>
        </div>
        <ul class="project-files">
          <li
            v-for="file in sharedFiles"
            :key="file.id"
            :class="{ 'is-invalid': statusOf(file) === 'invalid' }"
            :aria-disabled="statusOf(file) === 'invalid' ? 'true' : undefined"
            :data-testid="'resource-item-' + file.id"
          >
            <component :is="categoryOf(file) === 'image' ? ImagePlus : categoryOf(file) === 'cloud' ? Cloud : FileText" :size="16" />
            <span>
              <strong>{{ file.name }}</strong>
              <small>
                {{ RESOURCE_LABEL[categoryOf(file)] }} · {{ file.kind }} · {{ file.size }} · {{ file.createdAt }}
                <em v-if="statusOf(file) === 'invalid'" class="resource-flag resource-flag--invalid" :data-testid="'resource-invalid-label-' + file.id">{{ KNOWLEDGE_REF_INVALID_LABEL }}</em>
                <em v-else-if="file.refItemId" class="resource-flag" :data-testid="'resource-ref-label-' + file.id">{{ KNOWLEDGE_REF_SOURCE_LABEL }}<template v-if="refPathOf(file)"> · {{ refPathOf(file) }}</template></em>
              </small>
            </span>
            <button
              class="resource-remove"
              type="button"
              title="从资源池删除"
              :aria-label="'从资源池删除 ' + file.name"
              :data-testid="'resource-remove-' + file.id"
              @click="removeResource(file.id)"
            ><Trash2 :size="14" /></button>
          </li>
          <li v-if="!sharedFiles.length" class="project-empty">资源池还是空的，用上面三个入口添加文件、图片或云端资源。</li>
        </ul>
      </section>
    </div>
    <div v-else class="project-detail__missing">项目不存在或已被删除。<button type="button" @click="emit('close')">返回会话</button></div>

    <!-- B4：添加云端资源先选来源，两个子来源并存（知识库文档引用 / 粘贴钉钉链接） -->
    <div v-if="cloudSourceOpen" class="cloud-dialog-overlay" data-testid="cloud-source-dialog" @mousedown.self="closeCloudSourceDialog">
      <section class="cloud-dialog" role="dialog" aria-modal="true" aria-label="添加云端资源">
        <header>
          <strong>添加云端资源</strong>
          <button type="button" aria-label="关闭" @click="closeCloudSourceDialog"><X :size="17" /></button>
        </header>
        <div class="cloud-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            data-testid="cloud-source-tab-library"
            :aria-selected="cloudSourceTab === 'library'"
            :class="{ 'is-active': cloudSourceTab === 'library' }"
            @click="cloudSourceTab = 'library'"
          >从知识库选择文档</button>
          <button
            type="button"
            role="tab"
            data-testid="cloud-source-tab-link"
            :aria-selected="cloudSourceTab === 'link'"
            :class="{ 'is-active': cloudSourceTab === 'link' }"
            @click="cloudSourceTab = 'link'"
          >粘贴钉钉文档链接</button>
        </div>

        <template v-if="cloudSourceTab === 'library'">
          <p class="cloud-dialog__hint">引用知识中心已导入的文档（含钉钉同步副本）：只建引用，不复制文件；文档的当前落点与同步状态仍以知识中心为准，可跨知识库选择。</p>
          <label class="cloud-picker__search">
            <Search :size="13" />
            <input v-model="pickerKeyword" aria-label="搜索知识库文档" placeholder="按文档名或知识库筛选" data-testid="cloud-picker-search" />
          </label>
          <div class="cloud-picker" data-testid="cloud-picker-groups">
            <section v-for="group in pickerGroups" :key="group.kbId" class="cloud-picker__group">
              <h4>{{ group.kbName }}<small>{{ group.documents.length }} 篇</small></h4>
              <label v-for="doc in group.documents" :key="doc.itemId" class="cloud-picker__doc" :data-testid="'cloud-picker-doc-' + doc.kbId + '/' + doc.itemId">
                <input type="checkbox" :checked="pickedDocs.includes(knowledgeDocumentKey(doc))" :aria-label="'选择 ' + doc.name" @change="togglePickedDoc(knowledgeDocumentKey(doc))" />
                <span>
                  <strong :title="doc.name">{{ doc.name }}</strong>
                  <small>{{ doc.folderName ? group.kbName + ' / ' + doc.folderName : group.kbName }} · {{ doc.format }}<em v-if="doc.synced" class="resource-flag resource-flag--sync">钉钉同步</em></small>
                </span>
              </label>
            </section>
            <p v-if="!pickerGroups.length" class="cloud-dialog__empty">没有匹配的知识库文档。</p>
          </div>
        </template>

        <template v-else>
          <p class="cloud-dialog__hint">沿用现有方式新增一条钉钉文档 / 在线表格链接；留空则使用原型示例链接。</p>
          <label class="cloud-dialog__field">
            <span>钉钉文档链接</span>
            <input v-model="linkDraft" type="url" aria-label="钉钉文档链接" placeholder="https://alidocs.dingtalk.com/i/nodes/..." data-testid="cloud-link-input" />
          </label>
        </template>

        <footer>
          <button type="button" @click="closeCloudSourceDialog">取消</button>
          <button
            v-if="cloudSourceTab === 'library'"
            class="primary"
            type="button"
            data-testid="cloud-picker-confirm"
            :disabled="!pickedCount"
            @click="confirmPickKnowledgeDocs"
          ><Check :size="13" />添加到资源池{{ pickedCount ? ' · ' + pickedCount + ' 篇' : '' }}</button>
          <button v-else class="primary" type="button" data-testid="cloud-link-confirm" @click="confirmAddLinkedResource"><Link :size="13" />添加链接</button>
        </footer>
      </section>
    </div>
  </div>
</template>

<style scoped>
.project-detail { display: flex; height: 100%; min-height: 0; flex-direction: column; overflow: hidden; background: #fff; font-family: system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; }
.project-detail__head { display: flex; align-items: flex-start; gap: 16px; padding: 24px 30px 18px; border-bottom: 1px solid #ededed; }
.project-detail__back { display: inline-flex; align-items: center; gap: 5px; padding: 6px 10px; border: 1px solid #e6e8eb; border-radius: 8px; color: #555; background: #fff; font-size: 12px; cursor: pointer; }
.project-detail__back:hover { background: #f7f8fa; }
.project-detail__title { flex: 1; min-width: 0; }
.project-detail__title h1 { display: inline-block; margin: 0 8px 0 0; font-size: 20px; font-weight: 600; }
.project-detail__title p { margin: 7px 0 0; color: #8a9099; font-size: 12px; }
.project-detail__title button { display: inline-grid; place-items: center; width: 26px; height: 26px; margin-right: 5px; border: 0; border-radius: 6px; color: #777; background: transparent; cursor: pointer; }
.project-detail__title button:hover { background: #f2f3f5; }
.project-detail__title input { height: 30px; padding: 0 9px; border: 1px solid #d9dde3; border-radius: 7px; font-size: 15px; }
.project-detail__title input[aria-invalid="true"] { border-color: #df342e; }
.project-detail__rename { display: grid; gap: 6px; width: 100%; max-width: 420px; }
.project-detail__rename-row { display: flex; align-items: center; gap: 8px; }
.project-detail__rename-row input { flex: 1; min-width: 0; }
.project-detail__count { color: #a0a5ad; font-size: 11px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.project-detail__error { margin: 0; color: #df342e; font-size: 12px; line-height: 17px; }
.project-detail__delete { display: inline-flex; align-items: center; gap: 5px; padding: 6px 10px; border: 1px solid #f3d3d3; border-radius: 8px; color: #c53b3b; background: #fff; font-size: 12px; cursor: pointer; }
.project-detail__delete:hover { background: #fff5f5; }
.project-detail__body { flex: 1; min-height: 0; overflow-y: auto; padding: 20px 30px 40px; }
.project-block { margin-bottom: 22px; padding: 18px; border: 1px solid #eceef1; border-radius: 12px; }
.project-block > header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }
.project-block > header strong { font-size: 14px; font-weight: 600; }
.project-block > header span { color: #9aa0a8; font-size: 12px; }
.project-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
.project-actions button, .project-actions select { height: 31px; padding: 0 11px; border: 1px solid #e4e6ea; border-radius: 8px; color: #555; background: #fff; font-size: 12px; cursor: pointer; }
.project-actions button:disabled { color: #b6bbc3; cursor: not-allowed; }
.project-actions .project-primary { display: inline-flex; align-items: center; gap: 5px; border-color: #1c1c1e; color: #fff; background: #1c1c1e; }
.project-actions small { color: #9aa0a8; font-size: 11px; }
.project-actions--resources .resource-entry { display: inline-flex; align-items: center; gap: 5px; }
.project-actions--resources .resource-scope { flex: 1 0 100%; line-height: 17px; }
.project-prompt { box-sizing: border-box; width: 100%; min-height: 92px; margin-bottom: 8px; padding: 9px 11px; border: 1px solid #e4e6ea; border-radius: 9px; color: #333; background: #fcfcfd; font: 12px/20px inherit; resize: vertical; outline: none; }
.project-prompt:focus { border-color: #c9d8f0; background: #fff; }
.project-block__note { display: flex; align-items: flex-start; gap: 5px; margin: 0; color: #9aa0a8; font-size: 11px; line-height: 17px; }
.project-block__note svg { flex: 0 0 12px; margin-top: 3px; }
.project-sessions, .project-files { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.project-sessions li { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 8px; background: #f7f8fa; }
.project-sessions li button:first-child { display: inline-flex; flex: 1; min-width: 0; align-items: center; gap: 7px; overflow: hidden; border: 0; color: #333; background: transparent; font-size: 12px; text-align: left; text-overflow: ellipsis; white-space: nowrap; cursor: pointer; }
.project-sessions li button:last-child { display: grid; place-items: center; width: 22px; height: 22px; border: 0; border-radius: 6px; color: #999; background: transparent; cursor: pointer; }
.project-sessions li button:last-child:hover { background: #e9ebef; color: #c53b3b; }
.project-files li { display: flex; align-items: center; gap: 10px; padding: 10px; border-bottom: 1px solid #f2f3f5; color: #6c7683; }
.project-files li > svg:first-child { flex: 0 0 16px; color: #8b96a5; }
.project-files li span { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 3px; }
.project-files li strong { overflow: hidden; color: #333; font-size: 12px; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.project-files li small { color: #9aa0a8; font-size: 11px; }
.resource-remove { display: grid; width: 24px; height: 24px; flex: 0 0 24px; place-items: center; border: 0; border-radius: 6px; color: #b6bbc3; background: transparent; cursor: pointer; opacity: 0; transition: opacity 0.15s ease, background-color 0.15s ease, color 0.15s ease; }
.project-files li:hover .resource-remove, .resource-remove:focus-visible { opacity: 1; }
.resource-remove:hover { color: #c53b3b; background: #fdecec; }
.project-empty { padding: 14px 0 !important; color: #a0a5ad; background: transparent !important; font-size: 12px; }
.project-detail__missing { padding: 60px 30px; text-align: center; color: #888; font-size: 13px; }
.project-detail__missing button { margin-left: 8px; padding: 5px 10px; border: 1px solid #e4e6ea; border-radius: 7px; background: #fff; cursor: pointer; }
/* B4：引用型条目的可视区分与失效置灰（条目不消失，只标失效） */
.resource-flag { margin-left: 6px; padding: 1px 6px; border-radius: 5px; background: #f1f3f6; color: #7a828c; font-size: 10px; font-style: normal; }
.resource-flag--sync { background: #eef4ff; color: #2f6bc0; }
.resource-flag--invalid { border: 1px solid #f0d7d5; background: #fdf2f1; color: #b4453f; }
.project-files li.is-invalid { opacity: 0.62; }
.project-files li.is-invalid strong { color: #8a9099; }
.cloud-dialog-overlay { position: fixed; z-index: 700; inset: 0; display: flex; align-items: flex-start; justify-content: center; padding-top: 9vh; background: rgba(0, 0, 0, 0.28); }
.cloud-dialog { box-sizing: border-box; width: min(560px, calc(100vw - 24px)); max-height: 78vh; display: flex; flex-direction: column; padding: 18px 20px 16px; border-radius: 12px; background: #fff; box-shadow: 0 18px 55px rgba(0, 0, 0, 0.2); }
.cloud-dialog header { display: flex; align-items: center; justify-content: space-between; }
.cloud-dialog header strong { font-size: 15px; font-weight: 600; }
.cloud-dialog header button { display: grid; width: 28px; height: 28px; place-items: center; border: 0; border-radius: 7px; background: transparent; cursor: pointer; }
.cloud-dialog header button:hover { background: #f2f3f5; }
.cloud-tabs { display: flex; gap: 6px; margin: 14px 0 12px; }
.cloud-tabs button { height: 30px; padding: 0 12px; border: 1px solid #e4e6ea; border-radius: 8px; color: #555; background: #fff; font-size: 12px; cursor: pointer; }
.cloud-tabs button.is-active { border-color: #1c1c1e; color: #fff; background: #1c1c1e; }
.cloud-dialog__hint { margin: 0 0 10px; color: #8a9099; font-size: 11px; line-height: 18px; }
.cloud-dialog__field { display: grid; gap: 6px; margin: 4px 0 8px; }
.cloud-dialog__field span { color: #8a9099; font-size: 12px; }
.cloud-dialog__field input { box-sizing: border-box; width: 100%; height: 34px; padding: 0 10px; border: 1px solid #dfe2e7; border-radius: 8px; color: #333; background: #fff; font-size: 13px; }
.cloud-picker__search { display: flex; align-items: center; gap: 6px; height: 32px; margin-bottom: 10px; padding: 0 10px; border: 1px solid #dfe2e7; border-radius: 8px; color: #9aa0a8; }
.cloud-picker__search input { min-width: 0; flex: 1; border: 0; outline: none; font-size: 12px; }
.cloud-picker { flex: 1; min-height: 0; overflow-y: auto; display: grid; gap: 12px; padding-right: 4px; }
.cloud-picker__group h4 { display: flex; align-items: baseline; gap: 6px; margin: 0 0 4px; color: #4a505a; font-size: 12px; font-weight: 600; }
.cloud-picker__group h4 small { color: #9aa0a8; font-size: 10px; font-weight: 400; }
.cloud-picker__doc { display: flex; align-items: flex-start; gap: 8px; padding: 6px 8px; border-radius: 7px; cursor: pointer; }
.cloud-picker__doc:hover { background: #f7f8fa; }
.cloud-picker__doc input { margin-top: 3px; }
.cloud-picker__doc span { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 2px; }
.cloud-picker__doc strong { overflow: hidden; color: #333; font-size: 12px; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.cloud-picker__doc small { color: #9aa0a8; font-size: 11px; }
.cloud-dialog__empty { margin: 12px 0; color: #a0a5ad; font-size: 12px; text-align: center; }
.cloud-dialog footer { display: flex; justify-content: flex-end; gap: 9px; margin-top: 16px; }
.cloud-dialog footer button { display: inline-flex; align-items: center; gap: 5px; height: 32px; min-width: 68px; padding: 0 12px; border: 1px solid #ddd; border-radius: 7px; background: #fff; color: #555; font-size: 12px; cursor: pointer; }
.cloud-dialog footer .primary { border-color: #111; background: #111; color: #fff; }
.cloud-dialog footer button:disabled { border-color: #e4e6ea; background: #f5f6f8; color: #b6bbc3; cursor: not-allowed; }
</style>
