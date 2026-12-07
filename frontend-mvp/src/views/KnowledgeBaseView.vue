<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, toRaw, watch } from 'vue'
import { getActivePinia } from 'pinia'
import { useAppStore } from '@/stores/app'
import { useRoute } from 'vue-router'
import { FileText, FolderPlus, History, PanelLeftOpen, Plus, Search, Upload, X } from 'lucide-vue-next'
import KnowledgeDialogs from '@/components/knowledge/source-clone/KnowledgeDialogs.vue'
import KnowledgeQaPanel from '@/components/knowledge/source-clone/KnowledgeQaPanel.vue'
import KnowledgeSidebar from '@/components/knowledge/source-clone/KnowledgeSidebar.vue'
import KnowledgeTable from '@/components/knowledge/source-clone/KnowledgeTable.vue'
import KnowledgeDownloadAction from '@/components/knowledge/source-clone/KnowledgeDownloadAction.vue'
import KnowledgeAccessPanel from '@/components/knowledge/source-clone/KnowledgeAccessPanel.vue'
import KnowledgeInsightsPanel from '@/components/knowledge/source-clone/KnowledgeInsightsPanel.vue'
import DingTalkDocumentImport from '@/components/knowledge/source-clone/DingTalkDocumentImport.vue'
import MoveFilesDialog from '@/components/knowledge/source-clone/MoveFilesDialog.vue'
import BatchMoveResultDialog from '@/components/knowledge/source-clone/BatchMoveResultDialog.vue'
import { boundDingTalkIdentity, getPrototypeScenario, personalDingTalkDocuments, prototypeCanWriteKnowledge, type ImportableDocument } from '@/components/knowledge/source-clone/dingtalkPrototype'
import { dingTalkImportTaskFixtures, scopedDingTalkImportTasks } from '@/mock/dingtalk-import-tasks'
import { expertAgents } from '@/utils/expertPrototypeStore'
import { describeDingTalkSyncTask } from '@/services/dingtalkBackgroundSync'
import { sourceKnowledgeBases } from '@/mock/knowledge-source'
import type {
  DingTalkImportTask,
  DingTalkDocumentMapping,
  DingTalkSyncFrequency,
  KnowledgeDestination,
  KnowledgeDialogKind,
  KnowledgeSpace,
  SourceKnowledgeBase,
  SourceKnowledgeNavigation,
  SourceKnowledgeNode,
  KnowledgePermissionSnapshot,
} from '@/types/knowledge-source'
import { canConfigureKnowledge, canDeleteKnowledge, canDownloadKnowledge, canRetrieveKnowledge, knowledgeRoleForPerson, type KnowledgeRole } from '@/types/knowledge-permission'
import { canImportDingTalkSource, initializeDingTalkPermissions } from '@/utils/dingtalkPermissionInitialization'
import { applyKnowledgeOwnershipTransfer } from '@/utils/knowledgeOwnership'
import type { KnowledgeOwnershipTransfer } from '@/types/knowledge-source'
import { toast } from 'vue-sonner'
import JSZip from 'jszip'
import { useModuleSidebar } from '@/composables/useModuleSidebar'
import { useKnowledgeMove, type MoveRequest, type MoveResult } from '@/composables/useKnowledgeMove'

const knowledgeAccessIcon = `${import.meta.env.BASE_URL}assets/knowledge-source/knowledge-access.svg`
const xiaozhiIcon = `${import.meta.env.BASE_URL}assets/knowledge-source/xiaozhi16.svg`

function knowledgeTimestamp() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date())
}

const knowledgeItemsStoreKey = 'tianma.prototype.knowledge-items.v2'
function loadKnowledgeItems(): SourceKnowledgeBase[] {
  if (import.meta.env.MODE !== 'test') {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(knowledgeItemsStoreKey) ?? 'null')
      if (Array.isArray(saved) && saved.every(item => item && typeof item.id === 'string' && Array.isArray(item.nodes))) {
        return saved as SourceKnowledgeBase[]
      }
    } catch { /* A disabled or invalid local cache leaves the prototype fixtures available. */ }
  }
  return structuredClone(sourceKnowledgeBases)
}
const items = ref<SourceKnowledgeBase[]>(loadKnowledgeItems())
watch(items, knowledgeBases => {
  if (import.meta.env.MODE === 'test') return
  try { localStorage.setItem(knowledgeItemsStoreKey, JSON.stringify(knowledgeBases)) } catch { /* Prototype state remains usable for this visit. */ }
}, { deep: true })
const route = useRoute()
const roleValues: KnowledgeRole[] = ['OWNER', 'MANAGER', 'EDITOR', 'DOWNLOADER', 'READER']
const prototypeRole = computed<KnowledgeRole>(() => roleValues.includes(route?.query.permissionRole as KnowledgeRole) ? route.query.permissionRole as KnowledgeRole : appStore?.user?.role === 'admin' ? 'OWNER' : 'DOWNLOADER')
const systemKnowledgeAdmin = computed(() => !route?.query.permissionRole && appStore?.user?.role === 'admin')
const appStore = getActivePinia() ? useAppStore() : null

// ─── PRD M4：移动文件与批量操作 ───
// 说明：move 需注入 importTasks（映射当前落点回写 / 删除收敛处置），
// 故其实例化下移到 importTasks 声明之后，避免 TDZ。
const moveDialogOpen = ref(false)
const batchDeleteConfirmOpen = ref(false)
const resultOpen = ref(false)
const resultTitle = ref('移动结果')
const resultTargetName = ref('')
const resultTargetLabel = ref('')
const resultNote = ref('')
const resultKind = ref<'move' | 'delete' | 'download'>('move')
const batchResults = ref<MoveResult[]>([])

function toggleSelect(id: string) {
  move.toggleSelect(id)
}
function toggleAll(ids: string[], checked: boolean) {
  move.setSelection(ids, checked)
}
function clearSelection() {
  move.clearSelection()
}
/** 批量按钮一律可点：类型、跨库与权限都在点击后校验，失败用 toast 说明原因。 */
function openMoveDialog() {
  if (!selectedIds.value.size) return
  const targets = selectedResolvable.value
  if (targets.length !== selectedIds.value.size) {
    toast.error('部分选中项已不在原位置，请刷新后重试')
    return
  }
  if (!targets.every(isKnowledgeFile)) {
    toast.error('本期仅支持文件移动，请取消选择知识库或文件夹后重试')
    return
  }
  const analysis = move.analyzeMove()
  if (analysis.blockedCrossKb) {
    toast.error(analysis.blockedCrossKbReason)
    return
  }
  const denied = targets.filter(target => !canResourceAction('move', target))
  if (denied.length === targets.length) {
    toast.error('所选文件都没有移动权限')
    return
  }
  if (denied.length) toast.warning(`有 ${denied.length} 个文件没有移动权限，将记为失败并留在原地`)
  closeCreateMenu()
  closeMobileSidebar()
  dialog.value = null
  dialogTarget.value = null
  moveDialogOpen.value = true
}
function confirmMove(request: MoveRequest) {
  // 在 executeMove 之前快照目标路径：executeMove 会清空 selectedIds → moveTargets 重算为 []
  const targetPath = moveTargets.value.find((item) => item.id === request.targetId)?.path ?? ''
  batchResults.value = move.executeMove(request)
  resultKind.value = 'move'
  resultTitle.value = '移动结果'
  resultTargetName.value = targetPath
  resultTargetLabel.value = ''
  resultNote.value = ''
  moveDialogOpen.value = false
  resultOpen.value = true
  pruneViewState()
}
function openBatchDelete() {
  if (!selectedIds.value.size) return
  const targets = selectedResolvable.value
  if (targets.some(hasKnowledgeReferences)) {
    toast.error('文档已被智能体引用，请先解除引用')
    return
  }
  const denied = targets.filter(target => !canResourceAction('delete', target))
  if (denied.length === targets.length) {
    toast.error('所选项都没有删除权限')
    return
  }
  if (denied.length) toast.warning(`有 ${denied.length} 项没有删除权限，将记为失败`)
  closeCreateMenu()
  dialog.value = null
  dialogTarget.value = null
  batchDeleteConfirmOpen.value = true
}
function confirmBatchDelete() {
  batchResults.value = move.executeDelete()
  resultKind.value = 'delete'
  resultTitle.value = '删除结果'
  resultTargetName.value = ''
  resultTargetLabel.value = ''
  resultNote.value = ''
  batchDeleteConfirmOpen.value = false
  resultOpen.value = true
  pruneViewState()
}
function closeResult() {
  resultOpen.value = false
  if (resultKind.value === 'delete') move.clearSelection()
  else move.replaceSelection(batchResults.value.filter((item) => item.status !== 'success').map((item) => item.id))
}
/** 移动/删除后清理已失效的选中知识库、面包屑与预览引用 */
function pruneViewState() {
  if (selected.value && !items.value.some((item) => item.id === selected.value?.id)) {
    goRoot()
    return
  }
  if (previewNode.value && !nodeStillExists(previewNode.value.id)) previewNode.value = null
  if (nodePath.value.length && !nodeStillExists(nodePath.value.at(-1)!.id)) nodePath.value = []
}
function nodeStillExists(id: string) {
  return items.value.some((kb) => Boolean(findNodePath(kb.nodes ?? [], id)))
}

const localDepartmentMembers = computed<Record<string, readonly string[]>>(() => {
  const user = appStore?.user
  return user?.department ? { [user.department]: [user.displayName] } : {}
})
const scenario = getPrototypeScenario()
const createMenuOpen = ref(route?.query.menu === 'open')
const createMenuRoot = ref<HTMLElement | null>(null)
const createMenuButton = ref<HTMLButtonElement | null>(null)
const uploadMenuOpen = ref(false)
const uploadMenuRoot = ref<HTMLElement | null>(null)
const uploadMenuButton = ref<HTMLButtonElement | null>(null)
function closeCreateMenu(restoreFocus = false) {
  createMenuOpen.value = false
  if (restoreFocus) nextTick(() => createMenuButton.value?.focus())
}
function closeUploadMenu(restoreFocus = false) {
  uploadMenuOpen.value = false
  if (restoreFocus) nextTick(() => uploadMenuButton.value?.focus())
}
function closeMenuOutside(event: MouseEvent) {
  if (event.target instanceof Node && !createMenuRoot.value?.contains(event.target)) closeCreateMenu()
  if (event.target instanceof Node && !uploadMenuRoot.value?.contains(event.target)) closeUploadMenu()
}
function createMenuKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeCreateMenu(true); return }
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  createMenuOpen.value = true
  nextTick(() => {
    const buttons = Array.from(createMenuRoot.value?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [])
    const index = buttons.findIndex(button => button === document.activeElement)
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : event.key === 'ArrowDown' ? (index + 1) % buttons.length : index <= 0 ? buttons.length - 1 : index - 1
    buttons[next]?.focus()
  })
}
function uploadMenuKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeUploadMenu(true); return }
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  uploadMenuOpen.value = true
  nextTick(() => {
    const buttons = Array.from(uploadMenuRoot.value?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [])
    const index = buttons.findIndex(button => button === document.activeElement)
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : event.key === 'ArrowDown' ? (index + 1) % buttons.length : index <= 0 ? buttons.length - 1 : index - 1
    buttons[next]?.focus()
  })
}
onMounted(() => document.addEventListener('click', closeMenuOutside))
onBeforeUnmount(() => document.removeEventListener('click', closeMenuOutside))
const personalImportOpen = ref(route?.query.import === 'dingtalk' || ['personal-import', 'personal-partial', 'identity-unbound', 'identity-expired', 'export-unavailable', 'no-write-target'].includes(scenario))
const editingImportTask = ref<DingTalkImportTask | null>(null)
const canImportDingTalk = computed(() => Boolean(appStore?.user))
const demoIdentityAuthorized = ref(false)
watch(() => appStore?.user?.id, () => { demoIdentityAuthorized.value = false })
const dingTalkIdentity = computed(() => boundDingTalkIdentity(appStore?.user, demoIdentityAuthorized.value ? 'normal' : scenario))
const importTaskStoreKey = 'tianma.prototype.knowledge-import-tasks.v2'
function loadImportTasks(): DingTalkImportTask[] {
  if (import.meta.env.MODE === 'test') return structuredClone(dingTalkImportTaskFixtures)
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(importTaskStoreKey) ?? 'null')
    if (Array.isArray(saved) && saved.every(task => task && typeof task.importTaskId === 'string' && Array.isArray(task.documentMappings))) {
      return saved as DingTalkImportTask[]
    }
  } catch { /* A disabled or invalid local cache leaves the prototype fixtures available. */ }
  return structuredClone(dingTalkImportTaskFixtures)
}
const importTasks = ref<DingTalkImportTask[]>(loadImportTasks())
const move = useKnowledgeMove({ items, roleOf: effectiveResourceRole, importTasks })
const { selectedIds, moveTargets, selectedTargets } = move
// ─── PRD M4：批量操作（按钮恒可点，类型/跨库/权限在点击后校验并 toast）───
const isKnowledgeFile = (target: SourceKnowledgeBase | SourceKnowledgeNode) => 'kind' in target && target.kind === 'file'
function resolveKnowledgeTarget(id: string): SourceKnowledgeBase | SourceKnowledgeNode | null {
  const base = items.value.find(item => item.id === id)
  if (base) return base
  for (const owner of items.value) {
    const found = (findNodePath(owner.nodes ?? [], id) ?? []).at(-1)
    if (found) return found
  }
  return null
}
const selectedResolvable = computed(() => [...selectedIds.value]
  .map(resolveKnowledgeTarget)
  .filter((target): target is SourceKnowledgeBase | SourceKnowledgeNode => Boolean(target)))
function downloadFiles(files: SourceKnowledgeNode[]) {
  let started = 0
  files.forEach((file) => {
    const url = file.downloadUrl?.trim()
      ? new URL(file.downloadUrl, window.location.origin).href
      : typeof URL.createObjectURL === 'function' && file.content !== undefined
        ? URL.createObjectURL(new Blob([file.content], { type: 'text/plain;charset=utf-8' }))
        : ''
    if (!url) return
    started += 1
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = file.name
    anchor.rel = 'noopener noreferrer'
    anchor.click()
    if (!file.downloadUrl && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url)
  })
  if (started) toast.info(`已开始下载 ${started} 个文件`)
  else toast.error('暂无可下载的文件')
}
/** 批量下载的可下载内容：本地文档取正文，外链取响应体，两者都没有则返回 null。 */
async function readDownloadData(file: SourceKnowledgeNode): Promise<Blob | string | null> {
  if (file.content !== undefined) return file.content
  const url = file.downloadUrl?.trim()
  if (!url) return null
  try {
    const response = await fetch(new URL(url, window.location.origin).href)
    return response.ok ? await response.blob() : null
  } catch { /* 取不到内容时该项在结果弹窗记为失败 */ }
  return null
}
function triggerBlobDownload(blob: Blob, fileName: string) {
  if (typeof URL.createObjectURL !== 'function') return
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.rel = 'noopener noreferrer'
  anchor.click()
  if (typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url)
}
function zipEntryName(name: string, used: Set<string>) {
  if (!used.has(name)) return name
  const dot = name.lastIndexOf('.')
  const stem = dot > 0 ? name.slice(0, dot) : name
  const extension = dot > 0 ? name.slice(dot) : ''
  let index = 2
  while (used.has(`${stem} (${index})${extension}`)) index += 1
  return `${stem} (${index})${extension}`
}
/** 批量下载：逐项校验下载权限，多文件打包为 zip，单文件直下，结果在弹窗逐项展示。 */
async function downloadSelection() {
  if (!selectedIds.value.size) return
  const targets = selectedResolvable.value
  const files = targets.filter(isKnowledgeFile) as SourceKnowledgeNode[]
  if (!files.length) {
    toast.error('仅支持下载文件，请取消选择知识库或文件夹后重试')
    return
  }
  const permitted = files.filter(file => canResourceAction('download', file))
  if (!permitted.length) {
    toast.error('所选文件都没有下载权限')
    return
  }
  const deniedCount = files.length - permitted.length
  if (deniedCount) toast.warning(`有 ${deniedCount} 个文件没有下载权限，未加入本次下载`)

  const results: MoveResult[] = []
  const entries: { file: SourceKnowledgeNode; data: Blob | string }[] = []
  for (const file of files) {
    if (!permitted.includes(file)) {
      results.push({ id: file.id, name: file.name, status: 'failed', reason: '你没有该文件的下载权限，未加入下载', request: { targetId: '' } })
      continue
    }
    const data = await readDownloadData(file)
    if (data === null) {
      results.push({ id: file.id, name: file.name, status: 'failed', reason: '该文件没有可下载的内容', request: { targetId: '' } })
      continue
    }
    entries.push({ file, data })
  }

  let targetName = ''
  if (entries.length === 1) {
    const { file, data } = entries[0]!
    triggerBlobDownload(data instanceof Blob ? data : new Blob([data], { type: 'text/plain;charset=utf-8' }), file.name)
    targetName = file.name
  } else if (entries.length > 1) {
    const zip = new JSZip()
    const used = new Set<string>()
    for (const { file, data } of entries) {
      const entryName = zipEntryName(file.name, used)
      used.add(entryName)
      zip.file(entryName, data)
    }
    targetName = `知识中心批量下载-${knowledgeTimestamp().replace(/[-:]/g, '').replace(' ', '-')}.zip`
    triggerBlobDownload(await zip.generateAsync({ type: 'blob' }), targetName)
  }
  for (const { file } of entries) results.push({ id: file.id, name: file.name, status: 'success', request: { targetId: '' } })

  batchResults.value = results
  resultKind.value = 'download'
  resultTitle.value = '下载结果'
  resultTargetName.value = targetName
  resultTargetLabel.value = entries.length > 1 ? '压缩包' : '文件'
  resultNote.value = '没有下载权限或没有可下载内容的文件未加入下载，关闭后保持选中，可重新发起下载。'
  resultOpen.value = true
}
watch(importTasks, tasks => {
  if (import.meta.env.MODE === 'test') return
  try { localStorage.setItem(importTaskStoreKey, JSON.stringify(tasks)) } catch { /* Prototype state remains usable for this visit. */ }
}, { deep: true })
const executionRecordStoreKey = 'tianma.prototype.knowledge-execution-records.v2'
function loadExecutionRecords(): DingTalkImportTask[] {
  const fixtures = structuredClone(dingTalkImportTaskFixtures.filter(task => task.recordId || task.executedAt))
  if (import.meta.env.MODE === 'test') return fixtures
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(executionRecordStoreKey) ?? 'null')
    if (Array.isArray(saved) && saved.every(record => record && typeof record.importTaskId === 'string' && Array.isArray(record.documentMappings))) {
      return saved as DingTalkImportTask[]
    }
  } catch { /* Fall back to the records bundled with the prototype. */ }
  try {
    const priorTasks: unknown = JSON.parse(localStorage.getItem(importTaskStoreKey) ?? 'null')
    if (Array.isArray(priorTasks)) return priorTasks.filter((task): task is DingTalkImportTask => Boolean(task?.recordId || task?.executedAt)).map(task => structuredClone(task))
  } catch { /* Fall back to fixture records. */ }
  return fixtures
}
const executionRecords = ref<DingTalkImportTask[]>(loadExecutionRecords())
watch(executionRecords, records => {
  if (import.meta.env.MODE === 'test') return
  try { localStorage.setItem(executionRecordStoreKey, JSON.stringify(records)) } catch { /* Prototype state remains usable for this visit. */ }
}, { deep: true })
function mappingHasLiveFile(mapping: DingTalkDocumentMapping): boolean {
  return items.value.some(base => findNodePath(base.nodes ?? [], mapping.localFileId)?.at(-1)?.sourceDocumentId === mapping.sourceDocumentId)
}
const agentReferenceOptions = computed(() => expertAgents.map(agent => ({
  id: agent.id, name: agent.name,
  documentIds: [...new Set([...(agent.capabilities?.selectedDocumentIds ?? []), ...(agent.capabilities?.knowledgeDocuments ?? []).map(document => document.id)])],
})))
const visibleImportTasks = computed(() => scopedDingTalkImportTasks(importTasks.value, appStore?.user?.id, appStore?.user?.role)
  .filter(task => task.taskKind !== 'agent-reference')
  .map(task => describeDingTalkSyncTask(task, agentReferenceOptions.value, mappingHasLiveFile)))
function withCurrentMappingDestinations(record: DingTalkImportTask): DingTalkImportTask {
  const liveMappings = new Map<string, DingTalkDocumentMapping>()
  for (const task of importTasks.value) {
    for (const mapping of task.documentMappings) liveMappings.set(`${task.importTaskId}:${mapping.localFileId}`, mapping)
  }
  return {
    ...record,
    documentMappings: record.documentMappings.map(mapping => {
      const live = liveMappings.get(`${record.importTaskId}:${mapping.localFileId}`)
      return live ? { ...mapping, currentDestinationId: live.currentDestinationId ?? mapping.currentDestinationId, currentDestinationPath: live.currentDestinationPath ?? mapping.currentDestinationPath } : { ...mapping }
    }),
  }
}
const visibleExecutionRecords = computed(() => scopedDingTalkImportTasks(executionRecords.value, appStore?.user?.id, appStore?.user?.role)
  .map(record => describeDingTalkSyncTask(withCurrentMappingDestinations(record), agentReferenceOptions.value, mappingHasLiveFile)))
const writableDestinations = computed<KnowledgeDestination[]>(() => scenario === 'no-write-target' ? [] : items.value
  .filter(item => Boolean(appStore?.user) && (item.space === 'personal' ? prototypeCanWriteKnowledge(item.id, appStore?.user?.role) : Boolean(effectiveResourceRole(item) && canConfigureKnowledge(effectiveResourceRole(item)!))))
  .flatMap(item => [{ id: item.id, name: item.name, kind: 'kb' as const, path: item.name, space: item.space },
    ...(item.nodes ?? []).filter(node => node.kind === 'folder' && (item.space === 'personal' || Boolean(effectiveResourceRole(node) && canConfigureKnowledge(effectiveResourceRole(node)!)))).map(node => ({ id: node.id, name: node.name, kind: 'folder' as const, parentId: item.id, path: item.name + ' / ' + node.name, space: item.space }))]))
// 解析映射当前落点：优先使用映射自身的 currentDestinationId（D1/D6 移动后的实际位置），
// 缺省回退到任务默认落点 destinationId（D10 存量未落树的历史映射）。
// 后台同步/重新同步写入目标由此决定——内容始终落在副本当前所在位置，而非任务出生地。
function resolveMappingDestinationId(mapping: DingTalkDocumentMapping, task: DingTalkImportTask): string {
  return mapping.currentDestinationId ?? task.destinationId
}
// D7：判重双键。
// 硬阻断集＝（源文档 ID，目标父节点）：仅当同一父节点已存在该源文档副本时阻断；
// 同步副本同名一律阻断、不加「（2）」后缀（见 create 分支）。
// 软提示集＝（源文档 ID，知识库）：同库其它位置已有该源文档→黄色提示并可勾选确认。
interface ImportedSoftHint { sourceDocumentId: string; taskName: string; path: string }
const importedSourceIds = computed<Record<string, string[]>>(() => {
  const byParent: Record<string, string[]> = {}
  const walk = (parent: SourceKnowledgeBase | SourceKnowledgeNode, nodes: SourceKnowledgeNode[]) => {
    byParent[parent.id] = [...new Set([...(byParent[parent.id] ?? []), ...nodes.filter(node => node.sourceDocumentId).map(node => node.sourceDocumentId as string)])]
    for (const node of nodes) if (node.children?.length) walk(node, node.children)
  }
  for (const item of items.value) walk(item, item.nodes ?? [])
  // 兼容未落树的历史映射：按各副本的当前落点（缺省回退到任务默认落点）并入对应父节点。
  for (const task of importTasks.value) {
    for (const mapping of task.documentMappings) {
      if (!mapping.localFileId || mapping.status !== '成功') continue
      const dest = writableDestinations.value.find(item => item.id === resolveMappingDestinationId(mapping, task))
      if (!dest) continue
      const parent = dest.parentId ?? dest.id
      byParent[parent] = [...new Set([...(byParent[parent] ?? []), mapping.sourceDocumentId])]
    }
  }
  return Object.fromEntries(writableDestinations.value.map(item => [item.id, byParent[item.id] ?? []]))
})
const importedKbSourceIds = computed<Record<string, ImportedSoftHint[]>>(() => {
  const byKb: Record<string, ImportedSoftHint[]> = {}
  const push = (kbId: string, hint: ImportedSoftHint) => {
    const list = byKb[kbId] ?? (byKb[kbId] = [])
    if (!list.some(item => item.sourceDocumentId === hint.sourceDocumentId)) list.push(hint)
  }
  for (const item of items.value) {
    const collect = (nodes: SourceKnowledgeNode[], pathPrefix: string) => {
      for (const node of nodes) {
        if (node.kind === 'file' && node.sourceDocumentId) {
          const owner = importTasks.value.find(task => task.documentMappings.some(mapping => mapping.localFileId === node.id))
          push(item.id, { sourceDocumentId: node.sourceDocumentId, taskName: owner?.name ?? owner?.importTaskId ?? '同步任务', path: `${pathPrefix} / ${node.name}` })
        }
        if (node.children?.length) collect(node.children, `${pathPrefix} / ${node.name}`)
      }
    }
    collect(item.nodes ?? [], item.name)
  }
  return byKb
})
watch(canImportDingTalk, allowed => { if (!allowed) personalImportOpen.value = false })
const canManageKnowledgeAccess = computed(() => appStore?.user?.role === 'admin')
const hasKnowledgeBase = computed(() => items.value.length > 0)
const activeSpace = ref<KnowledgeSpace>('public')
const { isMobile, sidebarOpen, closeMobileSidebar } = useModuleSidebar()
const sidebarSearchRequested = ref(0)
type KnowledgePanel = 'list' | 'access' | 'records' | 'qa' | 'graph' | 'ontology' | 'data-sources'
type KnowledgeSidebarPanel = Exclude<KnowledgePanel, 'records'>
const panelTitles: Record<KnowledgePanel, string> = {
  list: '全部知识库',
  access: '知识接入',
  records: '同步记录',
  qa: '小智问答',
  graph: '全局图谱',
  ontology: '本体管理',
  'data-sources': '数据源管理',
}
function initialKnowledgePanel(): KnowledgePanel {
  if (route?.query.view === 'access' && canManageKnowledgeAccess.value) return 'access'
  if (route?.query.view === 'sync' && appStore?.user) return 'records'
  return 'list'
}
const activePanel = ref<KnowledgePanel>(initialKnowledgePanel())
const accessOpen = computed(() => activePanel.value === 'access')
const recordsOpen = computed(() => activePanel.value === 'records')
const qaOpen = computed(() => activePanel.value === 'qa')
const isMainPanelOpen = computed(() => activePanel.value !== 'list' && activePanel.value !== 'qa')
const activePanelTitle = computed(() => panelTitles[activePanel.value])
watch(canImportDingTalk, allowed => { if (!allowed && activePanel.value === 'records') activePanel.value = 'list' })
watch(canManageKnowledgeAccess, allowed => {
  if (!allowed && (activePanel.value === 'access' || activePanel.value === 'data-sources')) activePanel.value = 'list'
})
const selected = ref<SourceKnowledgeBase | null>(null)
const nodePath = ref<SourceKnowledgeNode[]>([])
const previewNode = ref<SourceKnowledgeNode | null>(null)
const previewMode = ref<'pdf' | 'markdown'>('markdown')
watch(previewNode, node => { previewMode.value = node?.content !== undefined ? 'markdown' : 'pdf' })
const dialog = ref<KnowledgeDialogKind>(null)
const dialogTarget = ref<SourceKnowledgeBase | SourceKnowledgeNode | null>(null)
const currentResourceRole = computed(() => {
  const resource = previewNode.value ?? nodePath.value.at(-1) ?? selected.value
  return resource ? effectiveResourceRole(resource) : activeSpace.value === 'personal' ? 'OWNER' : prototypeRole.value
})
const dialogActorRole = computed(() => dialogTarget.value ? effectiveResourceRole(dialogTarget.value) ?? 'READER' : currentResourceRole.value ?? 'READER')
const canRetrieveCurrentKnowledge = computed(() => canRetrieveKnowledge(currentResourceRole.value))
watch(canRetrieveCurrentKnowledge, allowed => { if (!allowed && activePanel.value === 'qa') activePanel.value = 'list' })
const query = ref('')
const listFiltered = computed(() => !!query.value.trim())
function resetListFilters() {
  query.value = ''
}
watch(() => [activeSpace.value, selected.value?.id, nodePath.value.map(node => node.id).join('/')], resetListFilters)
// 选择只在本界面内有效：搜索词会改变可见列表，切换界面或改搜索词都清空已选。
watch(query, () => move.clearSelection())
watch(() => appStore?.user?.id, (next, previous) => {
  if (next === previous) return
  items.value = loadKnowledgeItems()
  move.clearSelection()
  moveDialogOpen.value = false
  batchDeleteConfirmOpen.value = false
  resultOpen.value = false
  selected.value = null
  nodePath.value = []
  previewNode.value = null
  personalImportOpen.value = false
  activePanel.value = 'list'
  closeCreateMenu()
  closeUploadMenu()
  dialog.value = null
  dialogTarget.value = null
  query.value = ''
  activeSpace.value = 'public'
})

const visibleItems = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  const scoped = items.value.filter((item) => item.space === activeSpace.value)
  return scoped.filter(item => !keyword || item.name.toLowerCase().includes(keyword))
})

const currentNodes = computed(() => {
  if (!selected.value) return []
  return nodePath.value.length
    ? nodePath.value[nodePath.value.length - 1].children ?? []
    : selected.value.nodes ?? []
})
const filteredNodes = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  return currentNodes.value.filter(node => !keyword || node.name.toLowerCase().includes(keyword))
})

const selectedTreeId = computed(() => nodePath.value.at(-1)?.id ?? selected.value?.id)
const uploadDestinations = writableDestinations
const currentDestinationId = computed(() => nodePath.value.at(-1)?.id ?? selected.value?.id ?? '')
const mayWriteCurrent = computed(() => selected.value
  ? Boolean(currentResourceRole.value && canConfigureKnowledge(currentResourceRole.value)) && writableDestinations.value.some(item => item.id === currentDestinationId.value)
  : writableDestinations.value.some(item => item.space === activeSpace.value))
const canCreateFolderHere = computed(() => nodePath.value.length === 0 && mayWriteCurrent.value)
const showToolbarUpload = computed(() => Boolean(selected.value))
const showToolbarCreate = computed(() => !selected.value || nodePath.value.length === 0)
function openDialog(
  kind: Exclude<KnowledgeDialogKind, null>,
  target: SourceKnowledgeBase | SourceKnowledgeNode | null = null,
) {
  closeMobileSidebar()
  closeCreateMenu()
  closeUploadMenu()
  dialogTarget.value = target
  dialog.value = kind
}

function closeDialog() {
  dialog.value = null
  dialogTarget.value = null
}

function openPanel(panel: Exclude<KnowledgePanel, 'list'>) {
  if ((panel === 'access' || panel === 'data-sources') && !canManageKnowledgeAccess.value) return
  if (panel === 'records' && !appStore?.user) return
  if (panel === 'qa' && !canRetrieveCurrentKnowledge.value) return
  closeCreateMenu()
  closeUploadMenu()
  previewNode.value = null
  move.clearSelection()
  activePanel.value = panel
  closeMobileSidebar()
}

function closeQaPanel() {
  if (activePanel.value === 'qa') activePanel.value = 'list'
}

function openKnowledgeAccess() {
  openPanel('access')
}

function openSyncRecords() {
  openPanel('records')
}

function handleSidebarPanel(panel: KnowledgeSidebarPanel) {
  if (panel === 'list') goRoot()
  else openPanel(panel)
}

function openFolderDialog() {
  if (!canCreateFolderHere.value) return
  openDialog('folder', selected.value)
}

function authorizeCurrentDingTalkIdentity() {
  if (boundDingTalkIdentity(appStore?.user).status === 'bound') demoIdentityAuthorized.value = true
}
function openDingTalkImport() {
  if (!canImportDingTalk.value || !mayWriteCurrent.value) return
  closeCreateMenu()
  closeUploadMenu()
  editingImportTask.value = null
  personalImportOpen.value = true
  closeQaPanel()
  previewNode.value = null
}
function openDingTalkTaskEditor(task: DingTalkImportTask) {
  if (!canImportDingTalk.value) return
  editingImportTask.value = structuredClone(task)
  personalImportOpen.value = true
}
function executeDingTalkTask(submittedTask: DingTalkImportTask) {
  const task = importTasks.value.find(item => item.importTaskId === submittedTask.importTaskId)
  if (!task) return
  const now = Date.now()
  if (task.lastManualSubmittedAt && now - task.lastManualSubmittedAt < 10 * 60 * 1000) {
    toast.error('该同步任务正在进行中，请10分钟后重试')
    return
  }
  const executedAt = new Date(now + 8 * 60 * 60 * 1000).toISOString().slice(0, 16).replace('T', ' ')
  task.lastManualSubmittedAt = now
  task.latestSyncAt = executedAt
  const record: DingTalkImportTask = {
    ...submittedTask,
    documentMappings: submittedTask.documentMappings.map(mapping => ({ ...mapping, referencedAgentIds: mapping.referencedAgentIds ? [...mapping.referencedAgentIds] : undefined })),
    referencedAgentIds: submittedTask.referencedAgentIds ? [...submittedTask.referencedAgentIds] : undefined,
    agentIds: submittedTask.agentIds ? [...submittedTask.agentIds] : undefined,
    recordId: `R-MANUAL-${now}`,
    executedAt,
    latestSyncAt: executedAt,
    lastManualSubmittedAt: now,
    status: '同步中',
    referenceRefreshResult: submittedTask.referencedAgentIds?.length ? '待后台接入' : '无引用',
  }
  executionRecords.value.unshift(record)
  toast.success('已提交执行，请在知识接入-同步记录界面查看')
}
function closeDingTalkImport() {
  personalImportOpen.value = false
  editingImportTask.value = null
}
function updateDingTalkTaskSchedule(importTaskId: string, frequency: DingTalkSyncFrequency, schedule: string) {
  const task = importTasks.value.find(item => item.importTaskId === importTaskId)
  if (!task) return
  task.frequency = frequency
  task.schedule = schedule
  task.enabled = frequency !== '不自动同步'
}
function toggleDingTalkTask(importTaskId: string, enabled: boolean) {
  const task = importTasks.value.find(item => item.importTaskId === importTaskId)
  if (task) task.enabled = enabled
}
function deleteDingTalkTask(importTaskId: string) {
  const task = importTasks.value.find(item => item.importTaskId === importTaskId)
  if (!task) return
  // D5：删除同步任务保留已导入文件、权限与历史记录；文件转「已解除关联」、
  // 去掉「钉钉」标签（清 sourceDocumentId）且永不再被覆盖。
  for (const mapping of task.documentMappings) {
    mapping.unboundReason = 'task_deleted'
    for (const kb of items.value) {
      const node = findNodePath(kb.nodes ?? [], mapping.localFileId)?.at(-1)
      if (node && node.kind === 'file') node.sourceDocumentId = undefined
    }
  }
  // 任务转入执行历史（保留历史记录），从活动任务列表移除。
  // 使用 JSON 深克隆避免 structuredClone 无法处理 Vue 响应式 Proxy 的问题。
  const snapshot = JSON.parse(JSON.stringify(toRaw(task))) as DingTalkImportTask
  executionRecords.value = [snapshot, ...executionRecords.value.filter(record => record.importTaskId !== task.importTaskId)]
  importTasks.value = importTasks.value.filter(item => item.importTaskId !== importTaskId)
}
function resyncDocument(payload: { importTaskId: string; localFileId: string }) {
  const task = importTasks.value.find(item => item.importTaskId === payload.importTaskId)
  if (!task) return
  const mapping = task.documentMappings.find(item => item.localFileId === payload.localFileId)
  if (!mapping) return
  // D3：详情里的显式「重新打开」是清除停止标记的唯一出路，下次调度按全量覆盖重建。
  mapping.syncStoppedAt = undefined
  mapping.unboundReason = undefined
  mapping.status = '成功'
  mapping.contentResult = '已更新'
  mapping.failureReason = undefined
}
/**
 * 钉钉同步副本落树的唯一通道（F3）：新建任务与编辑态追加共用同一段代码。
 * 顺序固定为「源文档权限校验 → 目标位置同名硬阻断 → 真实写入知识库树 → 生成映射」：
 * 任何入口都不得绕过这两道硬阻断，否则会产生「有映射、树上没有文档」的影子映射（REQ-SYNC D7）。
 * 返回 null 表示目标容器不存在，调用方必须整单不落库。
 */
function plantImportedDocuments(
  destination: KnowledgeDestination,
  documents: ImportableDocument[],
  now: number,
  localFileIdFor: (index: number, document: ImportableDocument) => string,
): { mappings: DingTalkDocumentMapping[]; successfulCount: number } | null {
  const nodes = findUploadDestination(destination.id)
  const user = appStore?.user
  if (!nodes || !user) return null
  const currentDocuments = personalDingTalkDocuments(dingTalkIdentity.value, scenario)
  const existingNames = new Set(nodes.map(node => node.name))
  const mappings: DingTalkDocumentMapping[] = documents.map((document, index) => {
    let permission: KnowledgePermissionSnapshot
    try {
      const current = currentDocuments.find(source => source.id === document.id)
      if (!current?.exportable || !canImportDingTalkSource(current.sourceRole)) throw new Error('源文档查看或下载权限已变更')
      permission = destination.space === 'public'
        ? initializeDingTalkPermissions(user.displayName, current.initialPermissions)
        : { owner: user.displayName, members: [], roles: {}, inheritParent: false, revision: 1 }
    } catch (error) {
      return { sourceDocumentId: document.id, sourceName: sourceDocumentPath(document), localFileId: '', status: '失败', contentResult: '失败', permissionResult: '失败',
        failureReason: error instanceof Error ? error.message : '权限成员未完整获取，本次未导入，请重试。' }
    }
    const baseName = document.name + '.' + document.format.toLowerCase()
    // D7：同步副本在目标位置同名一律阻断，不得自动加「（2）」后缀（修正现状）；
    // 普通文件的同名自动重命名不在此导入分支内发生。
    if (existingNames.has(baseName)) {
      return { sourceDocumentId: document.id, sourceName: sourceDocumentPath(document), localFileId: '', status: '失败', contentResult: '失败', permissionResult: '失败',
        failureReason: '目标位置已存在同名同步文档，本期不自动重命名，请更换落点或删除已有副本' }
    }
    const name = baseName
    existingNames.add(name)
    const localFileId = localFileIdFor(index, document)
    nodes.push({ id: localFileId, name, kind: 'file', owner: user.displayName, updatedAt: knowledgeTimestamp(), uploadedAt: knowledgeTimestamp(), format: document.format, size: '钉钉转存 · 演示', sourceDocumentId: document.id,
      permission })
    return { sourceDocumentId: document.id, sourceName: sourceDocumentPath(document), localFileId, status: '成功' as const,
      sourceModifiedAt: document.updatedAt, lastSuccessfulModifiedAt: document.updatedAt, contentResult: '已更新' as const,
      permissionResult: destination.space === 'public' ? '首次初始化' as const : '后续不更新' as const,
      permissionSyncedAt: destination.space === 'public' ? '刚刚' : undefined,
      permissionMemberCount: permission.members.length + 1 }
  })
  return { mappings, successfulCount: mappings.filter(mapping => mapping.status === '成功').length }
}
function plantImportGroups(payload: { destinationId: string; documentDestinations?: Record<string, string>; documents: ImportableDocument[] }, appended: ImportableDocument[], idPrefix: string) {
  const groups = new Map<string, ImportableDocument[]>()
  for (const document of appended) {
    const id = payload.documentDestinations?.[document.id] || payload.destinationId
    groups.set(id, [...(groups.get(id) ?? []), document])
  }
  const mappings: DingTalkDocumentMapping[] = []
  let successfulCount = 0
  for (const [id, documents] of groups) {
    const target = writableDestinations.value.find(item => item.id === id)
    if (!target) return null
    const planted = plantImportedDocuments(target, documents, Date.now(), (_index, document) => `${idPrefix}-${document.id}`)
    if (!planted) return null
    planted.mappings.forEach(mapping => {
      mapping.currentDestinationId = target.id
      mapping.currentDestinationPath = target.path ?? target.name
    })
    mappings.push(...planted.mappings)
    successfulCount += planted.successfulCount
  }
  return { mappings, successfulCount }
}
function completeDingTalkImport(payload: { importTaskId?: string; destinationId: string; documentDestinations?: Record<string, string>; documents: ImportableDocument[]; platformUserId: string; frequency?: DingTalkSyncFrequency; schedule?: string }) {
  if (!appStore?.user || payload.platformUserId !== appStore.user.id) return
  const destination = writableDestinations.value.find(item => item.id === payload.destinationId)
  if (!destination || !payload.documents.length) return
  if (payload.importTaskId) {
    const task = importTasks.value.find(item => item.importTaskId === payload.importTaskId)
    if (!task) return
    // 存量映射（status === '成功'）一律原样保留：含 D3 已停止同步与 D10 历史上未落树的映射，
    // 编辑只刷新来源展示名，绝不去动它的当前落点与停止标记。此前失败的占位映射视作可重试追加。
    const boundSourceIds = new Set(task.documentMappings.filter(mapping => mapping.status === '成功').map(mapping => mapping.sourceDocumentId))
    const appended = payload.documents.filter(document => !boundSourceIds.has(document.id))
    // 编辑态追加走与新建完全相同的同源硬阻断：同一落点已有该源文档副本时整单不落库（沿用静默阻断交互）。
    if (appended.some(document => importedSourceIds.value[payload.documentDestinations?.[document.id] || destination.id]?.includes(document.id))) return
    const planted = plantImportGroups(payload, appended, `dingtalk-import-${task.importTaskId}`)
    if (!planted) return
    // 校验全部通过后才开始写库，避免阻断时留下半截编辑。
    // D6：编辑任务改默认落点＝复制语义。默认落点（出生地）仅决定新增文档初始位置；
    // 存量映射原样保留（含其当前落点 currentDestinationId/Path 与停止标记）并继续被更新，
    // 同一源文档可在两处各存一份、各自拥有独立映射。
    task.destinationId = destination.id
    task.destinationPath = destination.path ?? destination.name
    task.name = payload.documents.length === 1 ? payload.documents[0]!.name : `${payload.documents[0]!.name}等${payload.documents.length}份文档`
    // F3：调度三件套必须与新建分支一样真实落库。载荷带调度信息（导入对话框始终带）才回写，
    // 不带调度的登记入口保持既有字段不动；enabled 只表达「是否自动同步」，
    // 不复用「运行失败 / 等待处理」等执行态含义（与 updateDingTalkTaskSchedule 同一口径）。
    if (payload.frequency != null) {
      task.enabled = payload.frequency !== '不自动同步'
      task.frequency = payload.frequency
      task.schedule = payload.schedule
    }
    for (const document of payload.documents) {
      const existing = task.documentMappings.find(mapping => mapping.sourceDocumentId === document.id && mapping.status === '成功')
      if (existing) existing.sourceName = sourceDocumentPath(document)
    }
    // 追加结果进映射：新来源追加到末尾；此前的失败占位映射用本次重试结果原位替换，
    // 保证同一来源在任务里不会既留失败记录又留新副本。
    for (const mapping of planted.mappings) {
      const stale = task.documentMappings.findIndex(item => item.sourceDocumentId === mapping.sourceDocumentId && item.status === '失败')
      if (stale >= 0) task.documentMappings.splice(stale, 1, mapping)
      else task.documentMappings.push(mapping)
    }
    if (planted.successfulCount) {
      for (const mapping of planted.mappings.filter(item => item.status === '成功')) {
        const target = writableDestinations.value.find(item => item.id === mapping.currentDestinationId)
        if (!target) continue
        const base = items.value.find(item => item.id === (target.parentId ?? target.id))
        if (base?.count !== undefined) base.count += 1
      }
    }
    closeDingTalkImport()
    return
  }
  if (payload.documents.some(document => importedSourceIds.value[payload.documentDestinations?.[document.id] || destination.id]?.includes(document.id))) return
  const now = Date.now()
  const executedAt = new Date(now + 8 * 60 * 60 * 1000).toISOString().slice(0, 16).replace('T', ' ')
  const importTaskId = 'DT-' + now + '-' + (importTasks.value.length + 1)
  const planted = plantImportGroups(payload, payload.documents, `dingtalk-import-${now}-${importTasks.value.length + 1}`)
  if (!planted) return
  const { mappings, successfulCount } = planted
  for (const mapping of mappings.filter(item => item.status === '成功')) {
    const target = writableDestinations.value.find(item => item.id === mapping.currentDestinationId)!
    const base = items.value.find(item => item.id === (target.parentId ?? target.id))
    if (base?.count !== undefined) base.count += 1
  }
  const task: DingTalkImportTask = { importTaskId, recordId: 'R-' + now, executedAt, platformUserId: appStore.user.id, userAlias: appStore.user.displayName,
    name: payload.documents.length === 1 ? payload.documents[0]!.name : `${payload.documents[0]!.name}等${payload.documents.length}份文档`,
    taskKind: 'document-import', syncMode: 'backend-managed', syncRuntime: 'prototype',
    ...(payload.frequency != null && { enabled: payload.frequency !== '不自动同步', frequency: payload.frequency, schedule: payload.schedule }),
    referencedAgentIds: [], referenceRefreshResult: '无引用',
    destinationId: destination.id, destinationPath: destination.path ?? destination.name,
    latestSyncAt: executedAt,
    status: successfulCount === mappings.length ? '同步成功' : successfulCount ? '部分失败' : '同步失败', documentMappings: mappings }
  importTasks.value.unshift(task)
  executionRecords.value.unshift(JSON.parse(JSON.stringify(toRaw(task))) as DingTalkImportTask)
  closeDingTalkImport()
}
function sourceDocumentPath(document: ImportableDocument) {
  const paths: Record<string, string> = { onboarding: '集团制度知识库 / 人事制度', attendance: '集团制度知识库 / 人事制度', expense: '集团制度知识库', catalog: '商品运营知识库', launch: '商品运营知识库' }
  return (document.sourcePath ?? paths[document.id] ?? '钉钉文档') + ' / ' + document.name
}
function openUploadDialog() {
  if (!mayWriteCurrent.value) return
  openDialog('upload', nodePath.value.at(-1) ?? selected.value)
}

function openDocumentDialog() {
  if (!mayWriteCurrent.value) return
  openDialog('document', nodePath.value.at(-1) ?? selected.value)
}

function selectItem(item: SourceKnowledgeBase | string) {
  closeCreateMenu()
  closeUploadMenu()
  activePanel.value = 'list'
  move.clearSelection()
  const next = typeof item === 'string' ? items.value.find((entry) => entry.id === item) : item
  selected.value = next ?? null
  nodePath.value = []
  previewNode.value = null
  closeMobileSidebar()
}

function handleAction(payload: {
  kind: 'preview' | 'edit-document' | 'rename' | 'move' | 'permission' | 'delete' | 'download'
  target: SourceKnowledgeBase | SourceKnowledgeNode
}) {
  if (payload.kind === 'delete' && hasKnowledgeReferences(payload.target)) { toast.error('文档已被智能体引用，请先解除引用'); return }
  if (!canResourceAction(payload.kind, payload.target)) return
  if (payload.kind === 'download') {
    downloadFiles('kind' in payload.target && payload.target.kind === 'file' ? [payload.target] : [])
    return
  }
  if (payload.kind === 'move') {
    move.replaceSelection([payload.target.id])
    openMoveDialog()
    return
  }
  if (payload.kind === 'preview' && 'kind' in payload.target) {
    previewNode.value = payload.target
    closeQaPanel()
    return
  }
  if (payload.kind === 'preview') return
  openDialog(payload.kind, payload.target)
}
function resourceTreeIds(target: SourceKnowledgeBase | SourceKnowledgeNode): Set<string> {
  const ids = new Set<string>([target.id])
  const visit = (nodes: SourceKnowledgeNode[]) => nodes.forEach(node => { ids.add(node.id); visit(node.children ?? []) })
  visit('space' in target ? target.nodes ?? [] : target.children ?? [])
  return ids
}
function hasKnowledgeReferences(target: SourceKnowledgeBase | SourceKnowledgeNode): boolean {
  const ids = resourceTreeIds(target)
  return agentReferenceOptions.value.some(agent => agent.documentIds.some(id => ids.has(id)))
}
function canResourceAction(action: string, target: SourceKnowledgeBase | SourceKnowledgeNode) {
  if (action === 'delete' && hasKnowledgeReferences(target)) return false
  if (action === 'edit-document' && (!('kind' in target) || target.kind !== 'file' || target.content === undefined)) return false
  const base = 'space' in target ? target : items.value.find(item => Boolean(findNodePath(item.nodes ?? [], target.id)))
  const publicResource = base?.space === 'public'
  if (systemKnowledgeAdmin.value && publicResource) return true
  const role = effectiveResourceRole(target)
  if (!role) return false
  if (action === 'preview') return true
  if (action === 'download') return 'kind' in target && target.kind === 'file' && canDownloadKnowledge(role)
  if (action === 'delete') {
    return canDeleteKnowledge(role, 'space' in target || target.permission?.inheritParent === false)
  }
  return canConfigureKnowledge(role)
}

type SidebarNodeAction = 'folder' | 'document' | 'upload' | 'import' | 'preview' | 'edit-document' | 'rename' | 'move' | 'download' | 'permission' | 'delete'
function sidebarDestination(target: SourceKnowledgeBase | SourceKnowledgeNode, kbId: string): SourceKnowledgeBase | SourceKnowledgeNode | null {
  const base = items.value.find(item => item.id === kbId)
  if (!base) return null
  if ('space' in target || target.kind === 'folder') return target
  const path = findNodePath(base.nodes ?? [], target.id) ?? []
  return path.at(-2) ?? base
}
function canSidebarNodeAction(action: SidebarNodeAction, target: SourceKnowledgeBase | SourceKnowledgeNode, kbId: string) {
  if (action === 'move') return 'kind' in target && target.kind === 'file' && canResourceAction(action, target)
  if (action === 'folder') return 'space' in target && writableDestinations.value.some(item => item.id === target.id && !item.parentId)
  if (action === 'document' || action === 'upload' || action === 'import') {
    if (action === 'import' && !canImportDingTalk.value) return false
    const destination = sidebarDestination(target, kbId)
    return Boolean(destination && writableDestinations.value.some(item => item.id === destination.id && (item.parentId ?? item.id) === kbId))
  }
  if (action === 'preview' && (!('kind' in target) || target.kind !== 'file')) return false
  return canResourceAction(action, target)
}
function handleSidebarNodeAction(payload: { kind: SidebarNodeAction; target: SourceKnowledgeBase | SourceKnowledgeNode; kbId: string }) {
  if (payload.kind === 'delete' && hasKnowledgeReferences(payload.target)) { toast.error('文档已被智能体引用，请先解除引用'); return }
  if (!canSidebarNodeAction(payload.kind, payload.target, payload.kbId)) return
  const base = items.value.find(item => item.id === payload.kbId)
  if (!base) return
  move.clearSelection()
  activeSpace.value = base.space
  selected.value = base
  activePanel.value = 'list'
  previewNode.value = null
  const path = 'space' in payload.target ? [] : findNodePath(base.nodes ?? [], payload.target.id) ?? []
  nodePath.value = path.at(-1)?.kind === 'file' ? path.slice(0, -1) : path
  const destination = sidebarDestination(payload.target, payload.kbId)
  if (payload.kind === 'folder') openDialog('folder', base)
  else if (payload.kind === 'document') openDialog('document', payload.target)
  else if (payload.kind === 'upload' && destination) openDialog('upload', destination)
  else if (payload.kind === 'import') openDingTalkImport()
  else if (payload.kind === 'move') {
    move.replaceSelection([payload.target.id])
    openMoveDialog()
  }
  else if (payload.kind === 'preview' || payload.kind === 'edit-document' || payload.kind === 'rename' || payload.kind === 'permission' || payload.kind === 'delete' || payload.kind === 'download') {
    handleAction({ kind: payload.kind, target: payload.target })
  }
}

function effectiveResourceRole(target: SourceKnowledgeBase | SourceKnowledgeNode): KnowledgeRole | null {
  const base = 'space' in target ? target : items.value.find(item => Boolean(findNodePath(item.nodes ?? [], target.id)))
  if (base?.space === 'personal') return prototypeCanWriteKnowledge(base.id, appStore?.user?.role) ? 'OWNER' : null
  if (route?.query.permissionRole) return prototypeRole.value
  if (systemKnowledgeAdmin.value) return 'MANAGER'
  if (!appStore?.user) return null
  const path = 'space' in target ? [] : findNodePath(base?.nodes ?? [], target.id) ?? [target]
  const chain: (SourceKnowledgeBase | SourceKnowledgeNode)[] = [...path].reverse()
  if (base) chain.push(base)
  let strongest: KnowledgeRole | null = null
  let hasSnapshot = false
  const rank: Record<KnowledgeRole, number> = { OWNER: 3, MANAGER: 3, EDITOR: 2, DOWNLOADER: 2, READER: 1 }
  for (const resource of chain) {
    if (resource.owner === appStore.user.displayName) return 'MANAGER'
    if (!resource.permission) continue
    hasSnapshot = true
    const role = knowledgeRoleForPerson(resource.permission, appStore.user.displayName, localDepartmentMembers.value)
    if (role && (!strongest || rank[role] > rank[strongest])) strongest = role
    if (!resource.permission.inheritParent) break
  }
  return strongest ?? (hasSnapshot ? null : prototypeRole.value)
}

function findNodePath(nodes: SourceKnowledgeNode[], nodeId: string, path: SourceKnowledgeNode[] = []): SourceKnowledgeNode[] | null {
  for (const node of nodes) {
    const next = [...path, node]
    if (node.id === nodeId) return next
    const nested = node.children ? findNodePath(node.children, nodeId, next) : null
    if (nested) return nested
  }
  return null
}

function navigateNode(node: SourceKnowledgeNode) {
  if (!selected.value) return
  closeCreateMenu()
  closeUploadMenu()
  if (node.kind === 'file') {
    if (!canResourceAction('preview', node)) return
    previewNode.value = node
    closeQaPanel()
    return
  }
  move.clearSelection()
  nodePath.value = findNodePath(selected.value.nodes ?? [], node.id) ?? []
  previewNode.value = null
}

function navigateSidebar(payload: SourceKnowledgeNavigation) {
  closeCreateMenu()
  closeUploadMenu()
  activePanel.value = 'list'
  const knowledgeBase = items.value.find((item) => item.id === payload.kbId)
  if (!knowledgeBase) return
  move.clearSelection()
  selected.value = knowledgeBase
  nodePath.value = []
  previewNode.value = null
  if (payload.nodeId) {
    const path = findNodePath(knowledgeBase.nodes ?? [], payload.nodeId) ?? []
    const node = path.at(-1)
    if (node?.kind === 'file') {
      previewNode.value = node
      closeQaPanel()
    }
    else nodePath.value = path
  }
  closeMobileSidebar()
}

function switchSpace(space: KnowledgeSpace) {
  closeCreateMenu()
  closeUploadMenu()
  activePanel.value = 'list'
  move.clearSelection()
  activeSpace.value = space
  selected.value = null
  nodePath.value = []
  previewNode.value = null
  closeMobileSidebar()
}

function goRoot() {
  closeCreateMenu()
  closeUploadMenu()
  activePanel.value = 'list'
  move.clearSelection()
  selected.value = null
  nodePath.value = []
  previewNode.value = null
  closeMobileSidebar()
}

function goBreadcrumb(index: number) {
  move.clearSelection()
  nodePath.value = nodePath.value.slice(0, index + 1)
  previewNode.value = null
}

function createKnowledge(payload: { name: string; space: KnowledgeSpace }) {
  const owner = appStore?.user?.displayName ?? '当前用户'
  items.value.unshift({
    id: `local-${Date.now()}`,
    name: payload.name,
    owner,
    permission: { owner, members: [], roles: {}, inheritParent: false, revision: 1 },
    createdAt: knowledgeTimestamp(),
    space: payload.space,
    nodes: [],
  })
  closeDialog()
}

function renameKnowledge(name: string) {
  if (dialogTarget.value) {
    dialogTarget.value.name = name
  }
  closeDialog()
}

function deleteKnowledge() {
  if (dialogTarget.value) {
    if (!canResourceAction('delete', dialogTarget.value)) { toast.error('当前资源不可删除'); return }
    const deletedIds = resourceTreeIds(dialogTarget.value)
    if ('space' in dialogTarget.value) {
      items.value = items.value.filter((item) => item.id !== dialogTarget.value?.id)
      if (selected.value?.id === dialogTarget.value.id) goRoot()
    } else if (selected.value) {
      removeNode(selected.value.nodes ?? [], dialogTarget.value.id)
      nodePath.value = nodePath.value.filter((node) => node.id !== dialogTarget.value?.id)
      if (previewNode.value?.id === dialogTarget.value.id) previewNode.value = null
    }
    // 单删与批删收敛为同一路径（REQ-SYNC-009）：复用 composable 的映射处置逻辑——
    // 命中副本写停止标记、任务保留不删；落点被删只记录失败不删任务（D3/D4）。
    move.applyDeleteToMappings(deletedIds)
  }
  closeDialog()
}

function removeNode(nodes: SourceKnowledgeNode[], id: string): boolean {
  const index = nodes.findIndex((node) => node.id === id)
  if (index >= 0) {
    nodes.splice(index, 1)
    return true
  }
  return nodes.some((node) => node.children && removeNode(node.children, id))
}

function createFolder(payload: { name: string; kb: string }) {
  const destination = items.value.find(item => item.id === payload.kb)
  if (!destination || !writableDestinations.value.some(item => item.id === payload.kb && !item.parentId)) return
  const nodes = destination.nodes ?? (destination.nodes = [])
  const owner = appStore?.user?.displayName ?? '当前用户'
  nodes.push({
    id: `local-folder-${Date.now()}`,
    name: payload.name,
    kind: 'folder',
    owner,
    permission: { owner, members: [], roles: {}, inheritParent: true, revision: 1 },
    updatedAt: knowledgeTimestamp(),
    uploadedAt: knowledgeTimestamp(),
    children: [],
  })
  closeDialog()
}

function documentNameExists(name: string, destinationId: string, excludingId?: string): boolean {
  const normalized = name.trim().toLocaleLowerCase()
  if (!normalized) return false
  let siblings = destinationId ? findUploadDestination(destinationId) : null
  if (excludingId) {
    for (const base of items.value) {
      const path = findNodePath(base.nodes ?? [], excludingId)
      if (path) { siblings = path.length === 1 ? base.nodes ?? [] : path.at(-2)?.children ?? []; break }
    }
  }
  return Boolean(siblings?.some(node => node.kind === 'file' && node.id !== excludingId && node.name.trim().toLocaleLowerCase() === normalized))
}
function createDocument(payload: { name: string; content: string; destinationId: string }) {
  if (!writableDestinations.value.some(item => item.id === payload.destinationId)) return
  const destination = findUploadDestination(payload.destinationId)
  if (!destination) return
  if (documentNameExists(payload.name, payload.destinationId)) { toast.error('同一位置已有同名文档'); return }
  const owner = appStore?.user?.displayName ?? '当前用户'
  const document: SourceKnowledgeNode = {
    id: `local-document-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: payload.name,
    kind: 'file',
    owner,
    permission: { owner, members: [], roles: {}, inheritParent: true, revision: 1 },
    updatedAt: knowledgeTimestamp(),
    uploadedAt: knowledgeTimestamp(),
    format: '文档',
    size: `${payload.content.length} 字`,
    content: payload.content,
  }
  destination.push(document)
  const base = items.value.find(item => item.id === payload.destinationId || Boolean(findFolder(item.nodes ?? [], payload.destinationId)))
  if (base?.count !== undefined) base.count++
  closeDialog()
}

function editDocument(payload: { name: string; content: string }) {
  const target = dialogTarget.value
  if (!target || !('kind' in target) || target.kind !== 'file' || target.content === undefined || !canResourceAction('edit-document', target)) return
  if (documentNameExists(payload.name, '', target.id)) { toast.error('同一位置已有同名文档'); return }
  target.name = payload.name
  target.content = payload.content
  target.size = `${payload.content.length} 字`
  target.uploadedAt ??= target.updatedAt
  target.updatedAt = knowledgeTimestamp()
  closeDialog()
}

function uploadFiles(files: File[], destinationId: string, options: { monthlyReport: boolean }) {
  if (!writableDestinations.value.some(item => item.id === destinationId)) return
  const destination = findUploadDestination(destinationId)
  if (!destination) return
  const owner = appStore?.user?.displayName ?? '当前用户'
  const next = files.map<SourceKnowledgeNode>((file, index) => ({
    id: `local-file-${Date.now()}-${index}`,
    name: file.name,
    kind: 'file',
    owner,
    permission: { owner, members: [], roles: {}, inheritParent: true, revision: 1 },
    updatedAt: knowledgeTimestamp(),
    uploadedAt: knowledgeTimestamp(),
    format: file.name.split('.').pop()?.toUpperCase() ?? 'FILE',
    size: `${Math.max(1, Math.round(file.size / 1024))} KB${options.monthlyReport && /\.xlsx?$/i.test(file.name) ? ' · 月报解析' : /\.pptx?$/i.test(file.name) ? ' · PPT解析' : ''}`,
  }))
  destination.push(...next)
  files.forEach((file, index) => {
    const id = next[index]?.id
    if (!id || !/\.(txt|md|csv|json)$/i.test(file.name)) return
    void file.text().then((content) => {
      const live = destination.find(node => node.id === id)
      if (live) live.content = content
    })
  })
  closeDialog()
}

function findUploadDestination(destinationId: string): SourceKnowledgeNode[] | null {
  for (const knowledgeBase of items.value) {
    if (knowledgeBase.id === destinationId) return knowledgeBase.nodes ?? (knowledgeBase.nodes = [])
    const folder = findFolder(knowledgeBase.nodes ?? [], destinationId)
    if (folder) return folder.children ?? (folder.children = [])
  }
  return null
}

function findFolder(nodes: SourceKnowledgeNode[], id: string): SourceKnowledgeNode | null {
  for (const node of nodes) {
    if (node.kind === 'folder' && node.id === id) return node
    const nested = node.children ? findFolder(node.children, id) : null
    if (nested) return nested
  }
  return null
}

onMounted(() => {
  const kbId = typeof route?.query.kb === 'string' ? route.query.kb : ''
  const folderId = typeof route?.query.folder === 'string' ? route.query.folder : ''
  const knowledgeBase = items.value.find(item => item.id === kbId)
  if (knowledgeBase) {
    selected.value = knowledgeBase
    activeSpace.value = knowledgeBase.space
    const folder = knowledgeBase.nodes?.find(node => node.kind === 'folder' && node.id === folderId)
    nodePath.value = folder ? [folder] : []
  }
  if (route?.query.upload === 'true') openUploadDialog()
})
function savePermission(payload: KnowledgePermissionSnapshot & { resourceId: string; ownershipTransfer?: KnowledgeOwnershipTransfer }) {
  if (dialogTarget.value?.id === payload.resourceId) {
    if (payload.ownershipTransfer) {
      if (payload.owner !== payload.ownershipTransfer.newOwner) return
      try {
        applyKnowledgeOwnershipTransfer(dialogTarget.value, payload.ownershipTransfer)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : '所有权转交失败，请重试')
        return
      }
    }
    const { members, roles, owner, inheritParent, revision } = payload
    const subjectKinds = payload.subjectKinds ?? dialogTarget.value.permission?.subjectKinds
    const initialPermissionSubjects = payload.initialPermissionSubjects ?? dialogTarget.value.permission?.initialPermissionSubjects ?? Object.keys(dialogTarget.value.permission?.syncedRoles ?? {})
    dialogTarget.value.permission = structuredClone({ members, roles, owner, inheritParent, revision,
      initialPermissionSubjects: [...new Set(initialPermissionSubjects)].filter(subject => members.includes(subject) && subject !== owner),
      ...(subjectKinds ? { subjectKinds: Object.fromEntries(Object.entries(subjectKinds).filter(([subject]) => members.includes(subject))) } : {}),
    })
    dialogTarget.value.owner = payload.owner
  }
  closeDialog()
}
defineExpose({ importTasks })
</script>

<template>
  <main class="knowledge-page" data-testid="knowledge-main-pane">
    <div class="knowledge-shell" :class="{ 'sidebar-is-open': sidebarOpen, 'qa-is-open': qaOpen || previewNode }">
      <button v-if="isMobile && sidebarOpen" type="button" class="knowledge-sidebar-backdrop" aria-label="关闭知识侧栏" @click="closeMobileSidebar" />
      <KnowledgeSidebar
        :open="sidebarOpen"
        :items="items"
        :space="activeSpace"
        :search-requested="sidebarSearchRequested"
        :selected-id="selectedTreeId"
        :can-node-action="canSidebarNodeAction"
        :can-quick-upload="mayWriteCurrent"
        :can-create-folder="canCreateFolderHere"
        :can-import-ding-talk="canImportDingTalk && mayWriteCurrent"
        :can-manage-access="canManageKnowledgeAccess"
        :can-ask="canRetrieveCurrentKnowledge"
        :active-panel="activePanel === 'records' ? 'list' : activePanel"
        @node-action="handleSidebarNodeAction"
        @quick-upload="openUploadDialog"
        @create-folder="openFolderDialog"
        @import="openDingTalkImport"
        @close="sidebarOpen = false"
        @create="openDialog('create')"
        @navigate="navigateSidebar"
        @space-change="switchSpace"
        @panel-change="handleSidebarPanel"
      />

      <section class="knowledge-content">
        <header class="knowledge-toolbar">
          <div class="toolbar-leading">
            <button
              class="icon-action"
              aria-label="展开侧栏"
              :title="sidebarOpen ? '收起侧栏' : '展开侧栏'"
              @click="sidebarOpen = !sidebarOpen"
            >
              <PanelLeftOpen :size="18" />
            </button>
            <button
              class="icon-action"
              aria-label="搜索知识库"
              @click="sidebarOpen = true; sidebarSearchRequested++"
            >
              <Search :size="18" />
            </button>
            <button
              v-if="!sidebarOpen"
              class="icon-action"
              aria-label="新建知识库"
              @click="openDialog('create')"
            >
              <Plus :size="19" />
            </button>
            <div v-if="isMainPanelOpen" class="breadcrumb" data-testid="knowledge-panel-breadcrumb"><button @click="goRoot">全部知识库</button><span>›</span><strong>{{ activePanelTitle }}</strong></div>
            <div v-else-if="selected" data-testid="knowledge-breadcrumb" class="breadcrumb">
              <button @click="goRoot">全部知识库</button><span>›</span>
              <button v-if="nodePath.length" @click="goBreadcrumb(-1)">{{ selected.name }}</button>
              <strong v-else>{{ selected.name }}</strong>
              <template v-for="(node, index) in nodePath" :key="node.id">
                <span>›</span>
                <button v-if="index < nodePath.length - 1" @click="goBreadcrumb(index)">{{ node.name }}</button>
                <strong v-else>{{ node.name }}</strong>
              </template>
            </div>
            <strong v-else class="page-label">{{ qaOpen ? '小智问答' : '全部知识库' }}</strong>
          </div>

          <div v-if="!isMainPanelOpen" class="toolbar-actions" data-testid="knowledge-action-row">
            <button v-if="canManageKnowledgeAccess" type="button" class="source-button" aria-label="知识接入" :disabled="!hasKnowledgeBase" :title="!hasKnowledgeBase ? '请先新建知识库' : undefined" @click="openKnowledgeAccess">
              <img class="knowledge-action-icon" :src="knowledgeAccessIcon" alt="" /><span>知识接入</span>
            </button>
            <button v-else-if="appStore?.user" type="button" class="source-button" aria-label="同步记录" @click="openSyncRecords"><History :size="16" /><span>同步记录</span></button>
            <button v-if="!qaOpen" type="button" class="source-button qa" aria-label="小智问答" :disabled="!hasKnowledgeBase || !canRetrieveCurrentKnowledge" :title="!hasKnowledgeBase ? '请先新建知识库' : !canRetrieveCurrentKnowledge ? '暂无检索权限' : undefined" @click="openPanel('qa')">
              <img class="knowledge-action-icon xiaozhi-icon" :src="xiaozhiIcon" alt="" /><span>小智问答</span>
            </button>
            <button type="button" class="source-button" aria-label="全局图谱" @click="openPanel('graph')">
              <svg class="knowledge-action-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
                <circle cx="4" cy="4" r="1.5" fill="currentColor" stroke="none" /><circle cx="12" cy="4" r="1.5" fill="currentColor" stroke="none" /><circle cx="8" cy="12" r="1.5" fill="currentColor" stroke="none" /><path d="M4 4L12 4M4 4L8 12M12 4L8 12" />
              </svg><span>全局图谱</span>
            </button>
            <button type="button" class="source-button" aria-label="本体管理" @click="openPanel('ontology')">
              <svg class="knowledge-action-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
                <rect x="5" y="2" width="6" height="3" rx="1" fill="currentColor" stroke="none" /><rect x="2" y="8" width="4" height="3" rx="1" fill="currentColor" stroke="none" /><rect x="10" y="8" width="4" height="3" rx="1" fill="currentColor" stroke="none" /><path d="M8 5V8M8 8H4M8 8H12" />
              </svg><span>本体管理</span>
            </button>
            <button v-if="canManageKnowledgeAccess" type="button" class="source-button" aria-label="数据源管理" @click="openPanel('data-sources')">
              <svg class="knowledge-action-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
                <rect x="3" y="3" width="10" height="4" rx="1" /><rect x="3" y="9" width="10" height="4" rx="1" /><circle cx="5.5" cy="5" r="0.9" fill="currentColor" stroke="none" /><circle cx="5.5" cy="11" r="0.9" fill="currentColor" stroke="none" />
              </svg><span>数据源管理</span>
            </button>
            <div v-if="showToolbarUpload" ref="uploadMenuRoot" class="create-menu" @keydown="uploadMenuKeydown">
              <button ref="uploadMenuButton" type="button" class="source-button" aria-label="上传" aria-haspopup="menu" :aria-expanded="uploadMenuOpen" aria-controls="knowledge-upload-options" @click="closeCreateMenu(); uploadMenuOpen = !uploadMenuOpen"><Upload :size="16" /><span>上传</span></button>
              <div v-if="uploadMenuOpen" id="knowledge-upload-options" class="create-options" role="menu" aria-label="上传菜单">
                <button type="button" role="menuitem" aria-label="上传文件" :disabled="!mayWriteCurrent" @click="openUploadDialog"><Upload :size="17"/><span>上传文件</span></button>
                <button type="button" role="menuitem" aria-label="从钉钉导入" :disabled="!canImportDingTalk || !mayWriteCurrent" @click="openDingTalkImport"><span class="dingtalk-menu-icon" aria-hidden="true">钉</span><span>从钉钉导入</span></button>
              </div>
            </div>
            <div v-if="showToolbarCreate" ref="createMenuRoot" class="create-menu" @keydown="createMenuKeydown">
              <button ref="createMenuButton" type="button" class="source-button primary create-trigger" aria-label="新建" aria-haspopup="menu" :aria-expanded="createMenuOpen" aria-controls="knowledge-create-options" @click="closeUploadMenu(); createMenuOpen = !createMenuOpen"><Plus :size="16"/><span>新建</span></button>
              <div v-if="createMenuOpen" id="knowledge-create-options" class="create-options" role="menu" aria-label="新建菜单">
                <button v-if="!selected" type="button" role="menuitem" aria-label="新建知识库" @click="openDialog('create')"><Plus :size="17"/><span>新建知识库</span></button>
                <button v-if="selected && !nodePath.length" type="button" role="menuitem" aria-label="新建文件夹" :disabled="!canCreateFolderHere" @click="openFolderDialog"><FolderPlus :size="17"/><span>新建文件夹</span></button>
              </div>
            </div>
          </div>
        </header>

        <div v-if="!isMainPanelOpen" class="knowledge-query-bar" data-testid="knowledge-query-bar">
          <label class="knowledge-query-input"><Search :size="15" /><input v-model="query" aria-label="搜索当前知识列表" :placeholder="selected ? '搜索当前目录名称' : '搜索知识库名称'" /></label>
          <span class="knowledge-query-count">{{ selected ? filteredNodes.length : visibleItems.length }} 项</span>
          <button v-if="listFiltered" type="button" aria-label="重置知识列表筛选" @click="resetListFilters">重置筛选</button>
        </div>
        <KnowledgeAccessPanel
          v-if="accessOpen || recordsOpen || activePanel === 'data-sources'"
          :key="activePanel"
          :can-manage="canManageKnowledgeAccess && activePanel !== 'records'"
          :viewer-user-id="appStore?.user?.id"
          :destinations="writableDestinations"
          :records="visibleImportTasks"
          :execution-records="visibleExecutionRecords"
          :agent-reference-options="agentReferenceOptions"
          @execute-task="executeDingTalkTask"
          @edit-task="openDingTalkTaskEditor"
          @toggle-task="toggleDingTalkTask"
          @delete-task="deleteDingTalkTask"
          @resync-document="resyncDocument"
        />
        <KnowledgeInsightsPanel
          v-else-if="activePanel === 'graph' || activePanel === 'ontology'"
          :mode="activePanel === 'graph' ? 'graph' : 'ontology'"
        />
        <KnowledgeTable v-else
          :items="visibleItems"
          :detail="selected"
          :nodes="filteredNodes"
          :filtered="listFiltered"
          :can-action="canResourceAction"
          :selected-ids="selectedIds"
          @select="selectItem"
          @navigate-node="navigateNode"
          @action="handleAction"
          @toggle-select="toggleSelect"
          @toggle-all="toggleAll"
          @move="openMoveDialog"
          @batch-download="downloadSelection"
          @batch-delete="openBatchDelete"
          @clear-selection="clearSelection"
        />
      </section>

      <KnowledgeQaPanel v-if="qaOpen && canRetrieveCurrentKnowledge" @close="closeQaPanel" />

      <aside v-if="previewNode" class="knowledge-preview" data-testid="knowledge-file-preview" aria-label="文件预览">
        <header>
          <span class="preview-file-icon"><FileText :size="18" /></span>
          <div><strong>{{ previewNode.name }}</strong><small>{{ previewNode.format }} · {{ previewNode.size }}</small></div>
          <button type="button" aria-label="关闭文件预览" title="关闭" @click="previewNode = null"><X :size="18" /></button>
        </header>
        <div v-if="previewNode.content !== undefined || currentResourceRole" class="preview-actions">
          <button v-if="previewNode.content !== undefined && canResourceAction('edit-document', previewNode)" type="button" class="preview-edit" aria-label="编辑文档" @click="openDialog('edit-document', previewNode)">编辑文档</button>
          <KnowledgeDownloadAction v-else-if="previewNode.content === undefined" :role="currentResourceRole" :download-url="previewNode.downloadUrl" :file-name="previewNode.name" />
        </div>
        <div class="preview-viewer-toolbar" aria-label="预览方式">
          <button type="button" :class="{ active: previewMode === 'pdf' }" :aria-pressed="previewMode === 'pdf'" @click="previewMode = 'pdf'">PDF</button>
          <button type="button" :class="{ active: previewMode === 'markdown' }" :aria-pressed="previewMode === 'markdown'" :disabled="previewNode.content === undefined" @click="previewMode = 'markdown'">Markdown</button>
        </div>
        <div class="preview-paper">
          <small>{{ selected?.name }}</small>
          <h2>{{ previewNode.content !== undefined ? previewNode.name : previewNode.name.replace(/\.[^.]+$/, '') }}</h2>
          <div v-if="previewMode === 'pdf'" class="pdf-preview-placeholder" data-testid="knowledge-pdf-preview"><FileText :size="40" /><strong>PDF 文档预览</strong><span>{{ previewNode.name }}</span><small>本地原型展示文档信息，下载请使用上方下载操作</small></div>
          <div v-else-if="previewNode.content !== undefined" class="document-preview-content" data-testid="knowledge-document-content">{{ previewNode.content }}</div>
          <section>
            <h3>文件信息</h3>
            <dl><dt>创建者</dt><dd>{{ previewNode.owner }}</dd><dt>更新时间</dt><dd>{{ previewNode.updatedAt }}</dd><dt>文件大小</dt><dd>{{ previewNode.size }}</dd></dl>
          </section>
        </div>
      </aside>
    </div>

    <DingTalkDocumentImport v-if="personalImportOpen && canImportDingTalk" :key="`${dingTalkIdentity.platformUserId}:${editingImportTask?.importTaskId ?? 'new'}`" :identity="dingTalkIdentity" :space="activeSpace" :destinations="writableDestinations" :existing-source-ids="importedSourceIds" :existing-kb-source-ids="importedKbSourceIds" :default-destination-id="currentDestinationId" :initial-task="editingImportTask ?? undefined" :application-available="!['credentials-expired', 'permission-denied', 'unknown', 'disconnected'].includes(scenario)" @close="closeDingTalkImport" @authorize="authorizeCurrentDingTalkIdentity" @complete="completeDingTalkImport" @failed="completeDingTalkImport" />
    <KnowledgeDialogs
      :kind="dialog"
      :target="dialogTarget"
      :document-name-exists="documentNameExists"
      :destinations="uploadDestinations"
      :default-space="activeSpace"
      :actor-role="dialogActorRole"
      :system-admin="systemKnowledgeAdmin && activeSpace === 'public'"
      @close="closeDialog"
      @create="createKnowledge"
      @folder="createFolder"
      @document="createDocument"
      @edit-document="editDocument"
      @upload="uploadFiles"
      @rename="renameKnowledge"
      @permission="savePermission"
      @confirm-delete="deleteKnowledge"
    />

    <!-- PRD M4：移动文件与批量操作 -->
    <MoveFilesDialog
      v-if="moveDialogOpen"
      :targets="moveTargets"
      :selections="selectedTargets"
      :analyze="move.analyzeMove"
      @close="moveDialogOpen = false"
      @confirm="confirmMove"
    />
    <BatchMoveResultDialog
      v-if="resultOpen"
      :results="batchResults"
      :title="resultTitle"
      :target-name="resultTargetName"
      :target-label="resultTargetLabel || undefined"
      :note="resultNote || undefined"
      @close="closeResult"
    />
    <div v-if="batchDeleteConfirmOpen" class="batch-delete-overlay" @mousedown.self="batchDeleteConfirmOpen = false">
      <section class="batch-delete-surface" role="dialog" aria-modal="true" aria-labelledby="batch-delete-title" data-testid="batch-delete-dialog">
        <header class="batch-delete-header">
          <h2 id="batch-delete-title">批量删除</h2>
          <button class="batch-close" type="button" aria-label="关闭批量删除确认" @click="batchDeleteConfirmOpen = false"><X :size="19" /></button>
        </header>
        <div class="batch-delete-body">
          <p>确定要删除已选中的 <strong>{{ selectedIds.size }}</strong> 项吗？</p>
          <p class="batch-delete-note">删除后不可恢复，所选资源及其下级内容将一并移除。</p>
        </div>
        <footer class="batch-delete-footer">
          <button class="batch-btn secondary" type="button" @click="batchDeleteConfirmOpen = false">取消</button>
          <button class="batch-btn danger" type="button" @click="confirmBatchDelete">确定删除</button>
        </footer>
      </section>
    </div>
  </main>
</template>

<style scoped>
.knowledge-query-bar{display:flex;align-items:center;flex-wrap:nowrap;gap:12px;min-height:56px;padding:12px 0}.knowledge-query-input{display:flex;align-items:center;gap:7px;width:240px;max-width:100%;height:32px;padding:0 12px;box-sizing:border-box;border:1px solid #eaeaea;border-radius:8px;color:#999;background:#fff;flex-shrink:0}.knowledge-query-input input{width:100%;min-width:0;border:0;outline:0;font:inherit;font-size:13px;color:#111}.knowledge-query-input input::placeholder{color:#999}.knowledge-query-input:focus-within{border-color:#111;outline:none}.knowledge-query-count{margin-left:auto;font-size:12px;color:#666;white-space:nowrap}.knowledge-query-bar>button{border:0;background:transparent;color:#1677ff;font-size:12px;cursor:pointer}.knowledge-query-bar>button:focus-visible{outline:2px solid #85b4f6;outline-offset:2px}
.knowledge-page {
  position: relative;
  box-sizing: border-box;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  padding: 0 8px 8px 0;
  background: #f9fafb;
  color: #111;
  font-family: var(--figma-font-family);
}
.knowledge-shell {
  display: grid;
  height: 100%;
  grid-template-columns: 0 minmax(0, 1fr);
  transition: grid-template-columns 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}
.knowledge-shell.sidebar-is-open {
  grid-template-columns: 270px minmax(0, 1fr);
}
.knowledge-shell.qa-is-open {
  grid-template-columns: 0 minmax(0, 1fr) auto;
}
.knowledge-shell.sidebar-is-open.qa-is-open {
  grid-template-columns: 270px minmax(0, 1fr) auto;
}
.knowledge-content {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid #edeef1;
  border-radius: 12px;
  background: #fff;
  padding: 0 30px;
  transition: padding 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}
.knowledge-shell:not(.sidebar-is-open) .knowledge-content {
  padding-left: 30px;
}
.knowledge-toolbar {
  display: flex;
  min-height: 32px;
  align-items: center;
  gap: 20px;
  padding-top: 14px;
}
.toolbar-leading,
.toolbar-actions {
  display: flex;
  align-items: center;
}
.toolbar-leading {
  min-width: 0;
  flex: 1;
  gap: 4px;
  overflow: hidden;
}
.toolbar-actions {
  flex: 0 0 auto;
  margin-left: auto;
  gap: 12px;
}
.icon-action {
  display: grid;
  width: 32px;
  height: 32px;
  place-items: center;
  border-radius: 8px;
  color: #3f3f3f;
  transition: background 0.15s;
}
.icon-action:hover {
  background: #f7f7f9;
}
.page-label {
  margin-left: 6px;
  white-space: nowrap;
  font-size: 14px;
  font-weight: 600;
}
.breadcrumb {
  display: flex;
  min-width: 0;
  overflow: hidden;
  align-items: center;
  gap: 8px;
  margin-left: 4px;
  font-size: 14px;
  white-space: nowrap;
}
.breadcrumb button {
  min-width: 0;
  overflow: hidden;
  color: #777;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.breadcrumb strong {
  max-width: 260px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}
.create-menu{position:relative}.create-menu .create-trigger{border-radius:8px;padding:0 16px}.create-options{position:absolute;z-index:30;top:calc(100% + 6px);right:0;width:204px;border:1px solid #e2e4e8;border-radius:12px;background:#fff;padding:7px;box-shadow:0 10px 28px rgba(0,0,0,.12)}.create-options button{display:flex;width:100%;min-height:40px;align-items:center;gap:11px;border:0;border-radius: 8px;background:#fff;padding:9px 12px;color:#30343a;font-size:13px;text-align:left;cursor:pointer}.create-options button:hover,.create-options button:focus-visible{background:#f5f6f8}.create-options button:disabled{opacity:.45;cursor:not-allowed}.create-options button>svg{color:#707b89}.create-divider{height:1px;margin:5px 5px;background:#eceef1}.dingtalk-menu-icon{display:grid;width:18px;height:18px;flex:none;place-items:center;border-radius:4px;background:#e9f3ff;color:#1677ff;font-size:11px;font-weight:700}
.source-button {
  display: flex;
  box-sizing: border-box;
  height: 32px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  white-space: nowrap;
  border: 0;
  border-radius: 8px;
  padding: 0 16px;
  background: #fff;
  box-shadow: inset 0 0 0 1px #d3d3d3;
  color: #111;
  font-size: 14px;
  line-height: 22px;
  cursor: pointer;
  transition: background 0.15s;
}
.source-button > svg,
.knowledge-action-icon {
  display: block;
  width: 16px;
  height: 16px;
  flex: none;
}
.source-button:disabled {
  color: #999;
  box-shadow: inset 0 0 0 1px #d3d3d3;
  cursor: not-allowed;
}
.source-button:disabled .knowledge-action-icon {
  opacity: 0.45;
}
.source-button:hover:not(:disabled) {
  background: #f6f6f6;
}
.source-button.primary {
  background: #111;
  box-shadow: none;
  color: #fff;
}
.source-button.primary:hover:not(:disabled) {
  background: #333;
}
.source-button.qa {
  min-width: 112px;
}
.knowledge-preview{width:376px;min-width:376px;border-left:1px solid #e8e8e8;background:#f6f7f8;box-shadow:-2px 0 10px rgba(0,0,0,.025);overflow:auto}.knowledge-preview>header{display:grid;height:64px;grid-template-columns:32px minmax(0,1fr) 30px;align-items:center;gap:8px;border-bottom:1px solid #eee;background:#fff;padding:0 18px}.knowledge-preview>header>div{min-width:0}.knowledge-preview strong,.knowledge-preview small{display:block}.knowledge-preview>header strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px}.knowledge-preview>header small{margin-top:3px;color:#999;font-size:11px}.knowledge-preview>header button{display:grid;width:30px;height:30px;place-items:center;border:0;border-radius: 8px;background:transparent;color:#777}.knowledge-preview>header button:hover{background:#f3f3f3}.preview-file-icon{display:grid;width:30px;height:30px;place-items:center;border-radius: 8px;background:#edf4ff;color:#4b82d0}.preview-paper{margin:20px;border-radius:4px;background:#fff;padding:28px 24px;box-shadow:0 3px 18px rgba(0,0,0,.08);color:#303846}.preview-paper>small{color:#8090a0;font-size:10px;letter-spacing:.8px}.preview-paper h2{margin:8px 0 16px;font-size:20px}.preview-paper>p{margin:0;color:#6b7581;font-size:12px;line-height:1.8}.preview-paper section{margin-top:24px;border-top:1px solid #edf0f3;padding-top:18px}.preview-paper h3{margin:0 0 12px;font-size:13px}.preview-paper dl{display:grid;grid-template-columns:70px 1fr;gap:9px;margin:0;font-size:11px}.preview-paper dt{color:#929ba7}.preview-paper dd{margin:0;color:#4d5662}
@media (min-width: 721px) and (max-width: 1200px) {
  .toolbar-actions {
    gap: 8px;
  }
  .source-button {
    padding: 0 12px;
  }
  .source-button.qa {
    min-width: auto;
  }
}
@media (min-width: 721px) and (max-width: 1000px) {
  .toolbar-actions {
    gap: 8px;
  }
  .source-button,
  .create-menu .create-trigger {
    width: 32px;
    padding: 0;
    font-size: 0;
  }
  .source-button.qa {
    min-width: 32px;
  }
}
@media (max-width: 900px) {
  .knowledge-query-bar {
    flex-wrap: wrap;
  }
  .toolbar-actions {
    gap: 8px;
  }
  .source-button {
    padding: 0 12px;
  }
  .source-button.qa {
    min-width: auto;
  }
  .knowledge-content {
    padding-right: 32px;
  }
  .knowledge-preview{position:fixed;z-index:250;inset:56px 0 0 auto;width:min(376px,100vw);min-width:0;box-shadow:-8px 0 26px rgba(0,0,0,.12)}
}
.knowledge-sidebar-backdrop{position:fixed;inset:56px 0 0;z-index:190;border:0;background:rgba(0,0,0,.2)}
@media (max-width: 720px) {
  .knowledge-page {
    height: 100%;
    min-height: 0;
    padding: 0;
  }
  .knowledge-content {
    border: 0;
    border-radius: 0;
  }
  .knowledge-shell,
  .knowledge-shell.sidebar-is-open,
  .knowledge-shell.qa-is-open,
  .knowledge-shell.sidebar-is-open.qa-is-open {
    display: block;
  }
  .knowledge-content,
  .knowledge-shell:not(.sidebar-is-open) .knowledge-content {
    height: 100%;
    padding: 92px 12px 0;
  }
  .knowledge-toolbar {
    position: absolute;
    left: 12px;
    right: 12px;
    top: 60px;
    z-index: 1;
    flex-wrap: wrap;
  }
  .toolbar-leading {
    width: 100%;
  }
  .toolbar-actions {
    position: absolute;
    right: 0;
    top: 0;
  }
  .page-label,
  .breadcrumb {
    display: none;
  }
  .source-button {
    width: 32px;
    padding: 0;
    font-size: 0;
  }
  .source-button svg {
    display: block;
  }
  .source-button.qa {
    min-width: 32px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .knowledge-shell,
  .knowledge-content,
  .source-button,
  .icon-action {
    transition: none;
  }
}
.preview-viewer-toolbar{display:flex;gap:4px;padding:8px 16px;border-bottom:1px solid #eaeaea;background:#fff}.preview-viewer-toolbar button{height:28px;padding:0 12px;border:0;border-radius:6px;background:transparent;color:#777;font-size:14px}.preview-viewer-toolbar button.active{background:#f7f7f9;color:#111;font-weight:500}.preview-viewer-toolbar button:disabled{opacity:.4;cursor:not-allowed}.preview-paper{margin:0;border-radius:0;padding:24px;box-shadow:none;background:#fff}.pdf-preview-placeholder{display:flex;min-height:320px;align-items:center;justify-content:center;flex-direction:column;gap:8px;color:#999;text-align:center}.pdf-preview-placeholder strong{color:#111;font-size:16px}.pdf-preview-placeholder span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pdf-preview-placeholder small{font-size:12px}.preview-actions{display:flex;justify-content:flex-end;padding:12px 18px 0}.preview-actions:empty{display:none}
.preview-edit{border:1px solid #e3e5e8;border-radius: 8px;background:#fff;padding:6px 10px;color:#444;font:12px/18px inherit;cursor:pointer}.preview-edit:hover{background:#f7f8fa}.document-preview-content{min-height:80px;white-space:pre-wrap;overflow-wrap:anywhere;color:#394250;font-size:13px;line-height:1.85}


/* ─── PRD M4：批量删除二次确认 ─── */
.batch-delete-overlay {
  position: fixed;
  inset: 0;
  z-index: 500;
  display: grid;
  place-items: center;
  padding: 12px;
  background: rgba(0, 0, 0, 0.4);
}
.batch-delete-surface {
  width: min(440px, calc(100vw - 24px));
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 20px 56px rgba(0, 0, 0, 0.18);
}
.batch-delete-header {
  display: flex;
  min-height: 66px;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
}
.batch-delete-header h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}
.batch-close {
  display: grid;
  width: 30px;
  height: 30px;
  place-items: center;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #777;
  cursor: pointer;
}
.batch-close:hover {
  background: #f6f6f7;
  color: #111;
}
.batch-delete-body {
  padding: 0 24px;
  color: #333;
  font-size: 14px;
  line-height: 22px;
}
.batch-delete-body p {
  margin: 0;
}
.batch-delete-body strong {
  color: #d92d20;
}
.batch-delete-body .batch-delete-note {
  margin-top: 10px;
  border-radius: 8px;
  background: #fff5f5;
  padding: 9px 12px;
  color: #b42318;
  font-size: 13px;
}
.batch-delete-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 24px;
}
.batch-btn {
  height: 34px;
  min-width: 80px;
  border-radius: 8px;
  padding: 0 16px;
  font-size: 14px;
  cursor: pointer;
}
.batch-btn.secondary {
  border: 1px solid #d9dce1;
  background: #fff;
  color: #4e5969;
}
.batch-btn.danger {
  border: 1px solid #d92d20;
  background: #d92d20;
  color: #fff;
}
.batch-btn.danger:hover {
  background: #b42318;
}
</style>



