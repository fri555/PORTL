<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { AlertTriangle, ChevronRight, FileSearch, FileText, FolderOpen, Search, Upload, X } from 'lucide-vue-next'
import { ElButton, ElDialog } from 'element-plus'
import KnowledgeDestinationSelect from './KnowledgeDestinationSelect.vue'
import type { DingTalkImportTask, DingTalkSyncFrequency, KnowledgeDestination, KnowledgeSpace } from '@/types/knowledge-source'
import { canImportDingTalkSource, initializeDingTalkPermissions } from '@/utils/dingtalkPermissionInitialization'
import { documents as documentHierarchy, myDocuments, getPrototypeScenario, personalDingTalkDocuments, type BoundDingTalkIdentity, type ImportableDocument } from './dingtalkPrototype'

type ImportedSoftHint = { sourceDocumentId: string; taskName: string; path: string }
type ImportAttempt = { importTaskId?: string; destinationId: string; documentDestinations: Record<string, string>; documents: ImportableDocument[]; platformUserId: string; frequency: DingTalkSyncFrequency; schedule: string }
const props = withDefaults(defineProps<{
  identity: BoundDingTalkIdentity
  destinations: KnowledgeDestination[]
  space?: KnowledgeSpace
  applicationAvailable?: boolean
  defaultDestinationId?: string
  existingSourceIds?: Record<string, string[]>
  /** D7 软提示集：同库其它位置已同步的源文档（命中需勾选确认，非硬阻断） */
  existingKbSourceIds?: Record<string, ImportedSoftHint[]>
  initialTask?: DingTalkImportTask
}>(), { applicationAvailable: true, defaultDestinationId: '', space: 'public', initialTask: undefined, existingKbSourceIds: undefined })
const emit = defineEmits<{ close: []; authorize: []; complete: [record: ImportAttempt]; failed: [record: ImportAttempt] }>()
const scenario = getPrototypeScenario()
const destination = ref(props.initialTask?.destinationId ?? props.defaultDestinationId)
const keyword = ref('')
const selectedIds = ref(props.initialTask?.documentMappings.map(item => item.sourceDocumentId) ?? [])
const pickerOpen = ref(false), importing = ref(false), error = ref('')
const MAX_IMPORT_DOCUMENTS = 100
const pickerError = ref('')
const publicConfirmOpen = ref(false)
const frequency = ref<DingTalkSyncFrequency>(props.initialTask?.frequency ?? '每天')
const selectedWeekDays = ref<string[]>(['周一']), selectedMonthDays = ref<string[]>(['1日']), schedule = ref('00:00')
const weekDays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const monthDays = Array.from({ length: 31 }, (_, index) => `${index + 1}日`)
const weekPickerOpen = ref(false), monthPickerOpen = ref(false)
const editing = computed(() => Boolean(props.initialTask))
const documentDestinations = ref<Record<string, string>>({})

function hydrateSchedule(task?: DingTalkImportTask) {
  frequency.value = task?.frequency ?? '每天'
  const parts = (task?.schedule ?? '').split(' ')
  schedule.value = parts.find(part => /^\d{2}:\d{2}$/.test(part)) ?? '00:00'
  const scheduleText = parts.filter(part => !/^\d{2}:\d{2}$/.test(part)).join(' ')
  const tokens = scheduleText.split(/[、,，]/).map(part => part.trim()).filter(Boolean)
  selectedWeekDays.value = weekDays.filter(day => tokens.some(part => part.startsWith(day)))
  selectedMonthDays.value = monthDays.filter(day => tokens.some(part => part === day || part.startsWith(day + '、')))
  if (!selectedWeekDays.value.length) selectedWeekDays.value = ['周一']
  if (!selectedMonthDays.value.length) selectedMonthDays.value = ['1日']
}
function hydrateDocumentDestinations(task?: DingTalkImportTask) {
  documentDestinations.value = Object.fromEntries((task?.documentMappings ?? []).map(mapping => [mapping.sourceDocumentId, mapping.currentDestinationId ?? task?.destinationId ?? props.defaultDestinationId]))
}
hydrateSchedule(props.initialTask)
hydrateDocumentDestinations(props.initialTask)

const documents = computed(() => props.applicationAvailable ? personalDingTalkDocuments(props.identity, scenario).filter(document => canImportDingTalkSource(document.sourceRole)) : [])
const PICKER_ROOTS = [{ id: 'picker-root-mine', name: '我的文档', sources: myDocuments }, { id: 'picker-root-knowledge', name: '知识库', sources: documentHierarchy }] as const
interface SourceNode { id: string; label?: string; type: string; children?: SourceNode[] }
interface PickerNode { id: string; name: string; document?: ImportableDocument; children: PickerNode[] }
interface PickerRow { node: PickerNode; depth: number; expanded: boolean }
const expandedIds = ref<string[]>([])
const pickerSelectedIds = ref<string[]>([])
const pickerTree = computed<PickerNode[]>(() => {
  const allowed = new Map(documents.value.map(document => [document.id, document]))
  const build = (source: SourceNode): PickerNode | null => {
    if (source.type === 'doc') {
      const document = allowed.get(source.id)
      return document ? { id: document.id, name: document.name, document, children: [] } : null
    }
    const sources = source.id === 'products' ? [...(source.children ?? []), { id: 'native-table', type: 'doc' }] : source.children ?? []
    const children = sources.map(build).filter((node): node is PickerNode => node !== null)
    return children.length ? { id: source.id, name: source.label ?? source.id, children } : null
  }
  return PICKER_ROOTS.map((root): PickerNode | null => {
    const children = root.sources.map(build).filter((node): node is PickerNode => node !== null)
    return children.length ? { id: root.id, name: root.name, children } : null
  }).filter((node): node is PickerNode => node !== null)
})
const filteredTree = computed(() => {
  const search = keyword.value.trim().toLocaleLowerCase()
  const filter = (node: PickerNode): PickerNode | null => {
    if (!search || node.name.toLocaleLowerCase().includes(search)) return node
    const children = node.children.map(filter).filter((child): child is PickerNode => child !== null)
    return children.length ? { ...node, children } : null
  }
  return pickerTree.value.map(filter).filter((node): node is PickerNode => node !== null)
})
const pickerRows = computed(() => {
  const rows: PickerRow[] = []
  const visit = (node: PickerNode, depth: number) => {
    const expanded = !node.document && (!!keyword.value.trim() || expandedIds.value.includes(node.id))
    rows.push({ node, depth, expanded })
    if (expanded) node.children.forEach(child => visit(child, depth + 1))
  }
  filteredTree.value.forEach(node => visit(node, 0))
  return rows
})
function documentIds(node: PickerNode): string[] { return node.document ? [node.id] : node.children.flatMap(documentIds) }
function completeNode(node: PickerNode): PickerNode {
  const find = (nodes: PickerNode[]): PickerNode | undefined => {
    for (const candidate of nodes) {
      if (candidate.id === node.id) return candidate
      const child = find(candidate.children)
      if (child) return child
    }
  }
  return find(pickerTree.value) ?? node
}
function selectionState(node: PickerNode): 'none' | 'some' | 'all' {
  const ids = documentIds(completeNode(node))
  const count = ids.filter(id => pickerSelectedIds.value.includes(id)).length
  return count === 0 ? 'none' : count === ids.length ? 'all' : 'some'
}
function toggleNode(node: PickerNode, event?: Event) {
  const ids = documentIds(completeNode(node))
  const state = selectionState(node)
  const next = state === 'all' ? pickerSelectedIds.value.filter(id => !ids.includes(id)) : [...new Set([...pickerSelectedIds.value, ...ids])]
  if (next.length > MAX_IMPORT_DOCUMENTS) {
    if (event?.target instanceof HTMLInputElement) event.target.checked = state === 'all'
    pickerError.value = `单次最多选择 ${MAX_IMPORT_DOCUMENTS} 篇文档`
    return
  }
  pickerSelectedIds.value = next
  pickerError.value = ''
}
const sectionDocumentIds = computed(() => pickerTree.value.flatMap(documentIds))
const allSectionState = computed<'none' | 'some' | 'all'>(() => {
  const ids = sectionDocumentIds.value
  const count = ids.filter(id => pickerSelectedIds.value.includes(id)).length
  return count === 0 ? 'none' : count === ids.length && ids.length > 0 ? 'all' : 'some'
})
function toggleAllSection(event: Event) {
  const checked = (event.target as HTMLInputElement).checked
  const next = checked ? [...new Set([...pickerSelectedIds.value, ...sectionDocumentIds.value])] : pickerSelectedIds.value.filter(id => !sectionDocumentIds.value.includes(id))
  if (next.length > MAX_IMPORT_DOCUMENTS) {
    pickerError.value = `单次最多选择 ${MAX_IMPORT_DOCUMENTS} 篇文档`
    return
  }
  pickerSelectedIds.value = next
  pickerError.value = ''
}
function toggleFolder(node: PickerNode) { expandedIds.value = expandedIds.value.includes(node.id) ? expandedIds.value.filter(id => id !== node.id) : [...expandedIds.value, node.id] }
function openPicker() { pickerSelectedIds.value = [...selectedIds.value]; pickerError.value = ''; keyword.value = ''; expandedIds.value = pickerTree.value.map(node => node.id); pickerOpen.value = true }
function clearKeyword() { keyword.value = '' }
function nameParts(name: string): { text: string; hit: boolean }[] {
  const search = keyword.value.trim()
  if (!search) return [{ text: name, hit: false }]
  const parts: { text: string; hit: boolean }[] = []
  const lowerName = name.toLocaleLowerCase(), lowerSearch = search.toLocaleLowerCase()
  let cursor = 0
  while (cursor < name.length) {
    const index = lowerName.indexOf(lowerSearch, cursor)
    if (index < 0) { parts.push({ text: name.slice(cursor), hit: false }); break }
    if (index > cursor) parts.push({ text: name.slice(cursor, index), hit: false })
    parts.push({ text: name.slice(index, index + search.length), hit: true })
    cursor = index + search.length
  }
  return parts
}
function confirmPicker() {
  selectedIds.value = [...pickerSelectedIds.value]
  pickerOpen.value = false
  error.value = ''
}
function rowKeydown(event: KeyboardEvent, row: PickerRow) {
  if (event.target !== event.currentTarget) return
  if (event.key === ' ') { event.preventDefault(); toggleNode(row.node) }
  if (!row.node.document && !keyword.value.trim() && ((event.key === 'ArrowRight' && !row.expanded) || (event.key === 'ArrowLeft' && row.expanded))) { event.preventDefault(); toggleFolder(row.node) }
}

const selectedDocuments = computed(() => selectedIds.value.map(id => documents.value.find(item => item.id === id)).filter(Boolean) as ImportableDocument[])
const initialSourceIds = computed(() => new Set(props.initialTask?.documentMappings.map(item => item.sourceDocumentId) ?? []))
function destinationIdFor(documentId: string) { return documentDestinations.value[documentId] || destination.value }
function destinationFor(documentId: string) { return props.destinations.find(item => item.id === destinationIdFor(documentId)) }
function isExistingDocument(documentId: string) { return Boolean(props.initialTask?.documentMappings.some(mapping => mapping.sourceDocumentId === documentId && mapping.status === '成功')) }
function setDocumentDestination(documentId: string, value: string) { if (value && props.destinations.some(item => item.id === value)) documentDestinations.value = { ...documentDestinations.value, [documentId]: value }; softConfirmed.value = false }
const publicDocuments = computed(() => selectedDocuments.value.filter(document => (destinationFor(document.id)?.space ?? props.space) === 'public'))
const unsupportedCount = computed(() => selectedDocuments.value.filter(item => !item.exportable).length)
const skippedGroupCount = computed(() => publicDocuments.value.reduce((count, document) => count + (document.initialPermissions?.grants.filter(grant => grant.kind === 'group').length ?? 0), 0))
const duplicateIds = computed(() => selectedDocuments.value.filter(item => !initialSourceIds.value.has(item.id) && props.existingSourceIds?.[destinationIdFor(item.id)]?.includes(item.id)).map(item => item.id))
// D7 软提示：按每个文档自己的落点检查同库其它位置，命中需勾选确认。
const softHints = computed<ImportedSoftHint[]>(() => selectedDocuments.value.flatMap(document => {
  if (initialSourceIds.value.has(document.id)) return []
  const target = destinationFor(document.id)
  const kbId = target?.parentId ?? target?.id ?? ''
  const hardIds = props.existingSourceIds?.[target?.id ?? ''] ?? []
  return (props.existingKbSourceIds?.[kbId] ?? []).filter(hint => hint.sourceDocumentId === document.id && !hardIds.includes(document.id))
}))
const softConfirmed = ref(false)
watch(destination, () => { softConfirmed.value = false })
const validDestinationId = (id: string) => props.destinations.some(item => item.id === id)
const hasDefaultDestination = computed(() => validDestinationId(destination.value))
// 保存位置口径：要么设了默认导入位置，要么每篇文档各自指定；显式指定优先于默认，且不因之后设置默认而改变。
const missingDestination = computed<ImportableDocument[]>(() => hasDefaultDestination.value ? [] : selectedDocuments.value.filter(document => !validDestinationId(documentDestinations.value[document.id] ?? '')))
const ready = computed(() => props.applicationAvailable && props.identity.status === 'bound')
const validSchedule = computed(() => frequency.value === '不自动同步' || (/^([01]\d|2[0-3]):[0-5]\d$/.test(schedule.value) && (frequency.value !== '每周' || selectedWeekDays.value.length > 0) && (frequency.value !== '每月' || selectedMonthDays.value.length > 0)))
const canImport = computed(() => ready.value && selectedDocuments.value.length > 0 && selectedDocuments.value.length <= MAX_IMPORT_DOCUMENTS && !missingDestination.value.length && selectedDocuments.value.every(document => validDestinationId(destinationIdFor(document.id))) && !unsupportedCount.value && !duplicateIds.value.length && validSchedule.value && !importing.value && (softHints.value.length === 0 || softConfirmed.value))
watch(() => props.defaultDestinationId, id => { if (!editing.value && id && props.destinations.some(item => item.id === id)) destination.value = id })
watch(() => props.destinations, () => {
  if (!validDestinationId(destination.value)) destination.value = ''
  const stale = Object.entries(documentDestinations.value).filter(([, id]) => !validDestinationId(id)).map(([documentId]) => documentId)
  if (stale.length) documentDestinations.value = Object.fromEntries(Object.entries(documentDestinations.value).filter(([documentId]) => !stale.includes(documentId)))
}, { deep: true })
watch(() => props.initialTask, task => { destination.value = task?.destinationId ?? props.defaultDestinationId; selectedIds.value = task?.documentMappings.map(item => item.sourceDocumentId) ?? []; hydrateSchedule(task); hydrateDocumentDestinations(task) }, { deep: true })
function removeDocument(id: string) { selectedIds.value = selectedIds.value.filter(item => item !== id); delete documentDestinations.value[id] }
function clearSelected() {
  selectedIds.value = []
  const mapped = new Set(props.initialTask?.documentMappings.map(item => item.sourceDocumentId) ?? [])
  documentDestinations.value = Object.fromEntries(Object.entries(documentDestinations.value).filter(([id]) => mapped.has(id)))
}
function toggleWeekDay(day: string) { selectedWeekDays.value = selectedWeekDays.value.includes(day) ? selectedWeekDays.value.filter(item => item !== day) : weekDays.filter(item => item === day || selectedWeekDays.value.includes(item)) }
function toggleMonthDay(day: string) { selectedMonthDays.value = selectedMonthDays.value.includes(day) ? selectedMonthDays.value.filter(item => item !== day) : monthDays.filter(item => item === day || selectedMonthDays.value.includes(item)) }
let importTimer: number | undefined
watch(() => [props.identity.platformUserId, props.identity.dingUserId, props.identity.status], () => { if (importTimer) window.clearTimeout(importTimer); importing.value = false; pickerOpen.value = false })
onBeforeUnmount(() => { if (importTimer) window.clearTimeout(importTimer) })
function currentSchedule() {
  if (frequency.value === '不自动同步') return '—'
  if (frequency.value === '每周') return `${selectedWeekDays.value.join('、')} ${schedule.value}`
  if (frequency.value === '每月') return `${selectedMonthDays.value.join('、')} ${schedule.value}`
  return schedule.value
}
function submit() {
  if (!canImport.value) return
  if (!editing.value && publicDocuments.value.length) { publicConfirmOpen.value = true; return }
  runImport()
}
function runImport() {
  publicConfirmOpen.value = false
  if (!canImport.value) return
  const selected = [...selectedDocuments.value]
  const platformUserId = props.identity.platformUserId
  // 未设默认导入位置时，任务级落点取首篇文档的保存位置，仅作为后续新增文档的兜底出生地。
  const destinationId = validDestinationId(destination.value) ? destination.value : destinationIdFor(selected[0]?.id ?? '')
  const documentDestinationsSnapshot = Object.fromEntries(selected.map(document => [document.id, destinationIdFor(document.id)]))
  const attempt: ImportAttempt = { importTaskId: props.initialTask?.importTaskId, destinationId, documentDestinations: documentDestinationsSnapshot, documents: selected, platformUserId, frequency: frequency.value, schedule: currentSchedule() }
  importing.value = true
  importTimer = window.setTimeout(() => {
    importing.value = false
    if (!ready.value || props.identity.platformUserId !== platformUserId || selected.length > MAX_IMPORT_DOCUMENTS
      || selected.some(item => !props.destinations.some(dest => dest.id === documentDestinationsSnapshot[item.id]))
      || selected.some(item => !initialSourceIds.value.has(item.id) && props.existingSourceIds?.[documentDestinationsSnapshot[item.id]!]?.includes(item.id))
      || selected.some(item => !personalDingTalkDocuments(props.identity, scenario).some(current => current.id === item.id && current.exportable && canImportDingTalkSource(current.sourceRole)))) {
      error.value = '权限或连接已变更，本次未保存，请重新选择。'
      return
    }
    const failures: string[] = []
    if (!editing.value) {
      selected.forEach(document => {
        if (props.destinations.find(item => item.id === documentDestinationsSnapshot[document.id])?.space !== 'public') return
        try { initializeDingTalkPermissions(props.identity.displayName, document.initialPermissions) } catch (cause) { failures.push(cause instanceof Error ? cause.message : '权限成员未完整获取，本次未导入，请重试。') }
      })
    }
    if (failures.length === selected.length) { error.value = failures[0]!; emit('failed', attempt); return }
    emit('complete', attempt)
    emit('close')
  }, 500)
}
</script>

<template>
<ElDialog v-model="publicConfirmOpen" title="确认导入" width="420px" align-center append-to-body><p>确认同步文档到公共空间中吗，有权限的用户可以访问相关内容</p><template #footer><ElButton @click="publicConfirmOpen = false">取消</ElButton><ElButton type="primary" @click="runImport">确认</ElButton></template></ElDialog>

<ElDialog :model-value="true" :title="editing ? '编辑任务' : '导入文件'" class="dingtalk-import-dialog" width="min(740px,95vw)" align-center :close-on-click-modal="false" @close="emit('close')">
  <div class="import-body" data-testid="dingtalk-personal-import">
    <label class="field-label">默认导入至</label>
    <KnowledgeDestinationSelect v-model="destination" :destinations="destinations" label="默认导入至" :disabled="importing" :required="false" />
    <p v-if="missingDestination.length" class="inline-warning" data-testid="dingtalk-destination-hint"><AlertTriangle :size="15"/>已选 {{ missingDestination.length }} 篇文档还没有保存位置，请设置默认导入至，或为每篇文档分别指定保存位置。</p>
    <div v-if="!destinations.length" class="inline-warning"><AlertTriangle :size="15"/>{{ space === 'public' ? '暂无可管理的公共位置，请联系管理员申请权限。' : '暂无个人知识库，请先创建个人知识库。' }}</div>

    <label class="field-label">同步频率 <b>*</b></label>
    <div class="sync-row" :class="{ expanded: frequency === '每周' || frequency === '每月' }">
      <select v-model="frequency" aria-label="同步频率"><option value="不自动同步">不自动同步</option><option value="每天">每天</option><option value="每周">每周</option><option value="每月">每月</option></select>
      <div v-if="frequency === '每周'" class="multi-select">
        <button type="button" class="multi-select__trigger" aria-label="同步星期" :aria-expanded="weekPickerOpen" @click="weekPickerOpen = !weekPickerOpen"><span>{{ selectedWeekDays.join('、') || '选择星期' }}</span><ChevronRight :size="14" :class="{ expanded: weekPickerOpen }"/></button>
        <div v-if="weekPickerOpen" class="multi-select__panel" role="group" aria-label="同步星期选项"><button v-for="day in weekDays" :key="day" type="button" :aria-pressed="selectedWeekDays.includes(day)" @click="toggleWeekDay(day)">{{ day }}</button></div>
      </div>
      <div v-if="frequency === '每月'" class="multi-select">
        <button type="button" class="multi-select__trigger" aria-label="同步日期" :aria-expanded="monthPickerOpen" @click="monthPickerOpen = !monthPickerOpen"><span>{{ selectedMonthDays.join('、') || '选择日期' }}</span><ChevronRight :size="14" :class="{ expanded: monthPickerOpen }"/></button>
        <div v-if="monthPickerOpen" class="multi-select__panel multi-select__panel--days" role="group" aria-label="同步日期选项"><button v-for="day in monthDays" :key="day" type="button" :aria-pressed="selectedMonthDays.includes(day)" @click="toggleMonthDay(day)">{{ day }}</button></div>
      </div>
      <input v-if="frequency !== '不自动同步'" v-model="schedule" type="time" aria-label="同步执行时间"/>
    </div>

    <button type="button" class="choose-area" data-testid="choose-dingtalk-documents" :class="{ disabled: !ready }" :disabled="!ready || importing" @click="openPicker"><span class="upload-icon"><Upload :size="21"/></span><strong>选择钉钉文档</strong><small>支持 pdf、doc、docx、xls、xlsx、csv、txt、md、pptx，单文件 ≤ 50MB，单次最多{{ MAX_IMPORT_DOCUMENTS }}个</small><small>仅展示当前登录用户可查看并下载的文档</small></button>

    <section class="selected-panel" aria-label="已选钉钉文档">
      <template v-if="selectedDocuments.length">
        <div class="selected-head"><strong>导入文件（{{ selectedDocuments.length }}）</strong><button type="button" data-testid="clear-selected-documents" :disabled="importing" @click="clearSelected">清空</button></div>
        <div class="selected-list"><article v-for="document in selectedDocuments" :key="document.id" class="selected-item" :class="{ unsupported: !document.exportable }"><div class="selected-document"><FileText :size="18"/><div class="selected-document__info"><strong>{{ document.name }}</strong><small>{{ document.format }} · {{ document.updatedAt }}</small><em v-if="!document.exportable">暂不支持：{{ document.exportReason }}</em></div><button type="button" :aria-label="`移除${document.name}`" @click="removeDocument(document.id)"><X :size="14"/></button></div><div class="document-destination"><label :for="`document-destination-${document.id}`">此文档保存位置</label><KnowledgeDestinationSelect :id="`document-destination-${document.id}`" :model-value="destinationIdFor(document.id)" :destinations="destinations" label="此文档保存位置" :disabled="importing || (editing && isExistingDocument(document.id))" @update:model-value="setDocumentDestination(document.id, $event)"/><small v-if="editing && isExistingDocument(document.id)">已同步副本保留原保存位置；修改不会移动已有文件。</small></div></article></div>
      </template>
      <div v-else class="empty-selected"><FileSearch :size="46"/><strong>暂无钉钉文件</strong><span>请在上方选择钉钉文档</span></div>
    </section>
    <p v-if="skippedGroupCount" class="inline-warning" data-testid="dingtalk-group-skipped"><AlertTriangle :size="15"/>群授权暂未导入（{{ skippedGroupCount }} 项）。</p>
    <p v-if="unsupportedCount" class="inline-warning"><AlertTriangle :size="15"/>有 {{ unsupportedCount }} 个文件格式暂不支持，请移除后导入。</p>
    <p v-if="duplicateIds.length" class="inline-warning"><AlertTriangle :size="15"/>目标位置已存在同份同步文档，已阻断重复导入，请移除重复项或更换保存位置。</p>
        <div v-if="softHints.length" class="inline-warning" data-testid="dingtalk-soft-duplicate">
          <AlertTriangle :size="15" />
          <span>该文档已由任务「{{ softHints[0]!.taskName }}」同步至〈{{ softHints[0]!.path }}〉，继续将产生第二份副本。</span>
          <label class="dingtalk-soft-confirm"><input v-model="softConfirmed" type="checkbox" aria-label="确认产生第二份副本" />我了解这将产生第二份副本，并拥有各自独立的同步映射</label>
        </div>
    <p v-if="error" class="inline-warning"><AlertTriangle :size="15"/>{{ error }}</p>
  </div>
  <template #footer><ElButton @click="emit('close')">取消</ElButton><ElButton data-testid="submit-import" type="primary" :disabled="!canImport" :loading="importing" @click="submit">{{ editing ? '保存' : '确定' }}</ElButton></template>
</ElDialog>

<ElDialog v-model="pickerOpen" title="选择钉钉文档" class="dingtalk-picker-dialog" width="min(480px,92vw)" align-center append-to-body>
  <div class="picker">
    <div class="picker-toolbar"><label class="select-all"><input type="checkbox" aria-label="全选钉钉文档" :checked="allSectionState === 'all'" :indeterminate="allSectionState === 'some'" @change="toggleAllSection"/>全选</label><label class="picker-search"><Search :size="15"/><input v-model="keyword" placeholder="搜索文件或文件夹名称..." aria-label="搜索钉钉文档"/><button v-if="keyword" type="button" class="picker-search__clear" aria-label="清空搜索" @click="clearKeyword"><X :size="13"/></button></label></div>
    <div class="picker-tree" role="tree" aria-label="钉钉文档目录" aria-multiselectable="true"><div v-for="row in pickerRows" :key="row.node.id" class="picker-tree-row" :class="{ selected: selectionState(row.node) === 'all', root: row.depth === 0 }" role="treeitem" :aria-level="row.depth + 1" :aria-expanded="row.node.document ? undefined : row.expanded" :aria-checked="selectionState(row.node) === 'some' ? 'mixed' : selectionState(row.node) === 'all'" :style="{ paddingLeft: (12 + row.depth * 24) + 'px' }" tabindex="0" @keydown="rowKeydown($event, row)"><button v-if="!row.node.document" type="button" class="tree-expand" :aria-label="(row.expanded ? '收起' : '展开') + row.node.name" @click="toggleFolder(row.node)"><ChevronRight :size="15" :class="{ expanded: row.expanded }"/></button><span v-else class="tree-spacer"/><label class="tree-choice"><input type="checkbox" :aria-label="'选择' + row.node.name" :checked="selectionState(row.node) === 'all'" :indeterminate="selectionState(row.node) === 'some'" @change="toggleNode(row.node, $event)"/><FileText v-if="row.node.document" :size="17"/><FolderOpen v-else :size="18"/><span class="tree-name"><template v-for="(part, index) in nameParts(row.node.name)" :key="index"><em v-if="part.hit" class="tree-hit">{{ part.text }}</em><template v-else>{{ part.text }}</template></template></span></label></div><p v-if="!pickerRows.length" class="tree-empty">{{ keyword.trim() ? '没有匹配的文档' : '暂无可导入文档' }}</p></div>
    <p v-if="pickerError" class="picker-warning" role="alert">{{ pickerError }}</p>
  </div>
  <template #footer><ElButton data-testid="cancel-document-picker" @click="pickerOpen = false">取消</ElButton><ElButton data-testid="confirm-document-picker" type="primary" :disabled="!pickerSelectedIds.length || pickerSelectedIds.length > MAX_IMPORT_DOCUMENTS" @click="confirmPicker">确定</ElButton></template>
</ElDialog>
</template>

<style scoped>
.import-body{display:grid;gap:12px;color:#28313d}.field-label{margin-top:2px;font-size:14px}.field-label b{color:#f63434}.sync-row{display:grid;grid-template-columns:1fr 1fr;gap:14px}.sync-row.expanded{grid-template-columns:1fr 1fr 1fr}.sync-row select,.sync-row input{height:34px;border:1px solid #dcdfe6;border-radius:7px;background:#fff;padding:0 12px;color:#303846;font:14px inherit}.choose-area{display:flex;min-height:148px;flex-direction:column;align-items:center;justify-content:center;gap:8px;border:1px dashed #dcdcdc;border-radius:12px;background:#fff;color:#657181;cursor:pointer}.choose-area .upload-icon{display:grid;width:44px;height:44px;place-items:center;border-radius:50%;background:#f6f7f9;color:#111}.choose-area strong{color:#0066ff;font-size:14px}.choose-area small{color:#999;font-size:12px;line-height:18px}.choose-area.disabled{opacity:.55;cursor:not-allowed}.selected-panel{display:flex;min-height:230px;flex-direction:column;border:1px solid #e4e8ed;border-radius:12px;padding:0;overflow:hidden}.selected-head{display:flex;flex:none;min-height:44px;align-items:center;justify-content:space-between;gap:12px;padding:10px 14px;border-bottom:1px solid #f0f2f5;background:#fbfcfd;font-size:14px}.selected-head button{border:0;background:transparent;color:#666;font:14px inherit;cursor:pointer}.selected-head button:disabled{color:#b7bec8;cursor:not-allowed}.selected-list{display:grid;flex:1;align-content:start;gap:2px;max-height:280px;overflow:auto;padding:6px}.selected-item{display:grid;gap:8px;border-radius:9px;padding:8px 10px}.selected-item:hover{background:#f8f9fb}.selected-document{display:grid;grid-template-columns:22px minmax(0,1fr) 24px;gap:8px}.selected-document>svg,.selected-document__info>svg{color:#4182cf}.selected-document__info{min-width:0}.selected-document strong,.selected-document small,.selected-document em{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.selected-document strong{font-size:14px}.selected-document small{margin-top:3px;color:#999;font-size:12px}.selected-document em{margin-top:4px;color:#c26148;font-size:10px;font-style:normal}.selected-document>button{display:grid;width:22px;height:22px;place-items:center;border:0;background:transparent;color:#9199a4}.document-destination{display:grid;grid-template-columns:84px minmax(0,1fr);align-items:center;gap:8px;border-top:1px solid #f0f2f5;padding-top:8px}.document-destination>label{font-size:11px;color:#687383}.document-destination>small{grid-column:2;color:#929aa5;font-size:10px;line-height:1.5}.document-destination :deep(.destination-trigger){height:30px;font-size:11px}.multi-select{position:relative;min-width:0}.multi-select__trigger{display:flex;width:100%;height:34px;align-items:center;justify-content:space-between;gap:8px;border:1px solid #dcdfe6;border-radius:7px;background:#fff;padding:0 12px;color:#303846;font:14px inherit;cursor:pointer}.multi-select__trigger span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.multi-select__trigger svg{flex:none;transition:transform .15s}.multi-select__trigger svg.expanded{transform:rotate(90deg)}.multi-select__panel{position:absolute;z-index:20;top:calc(100% + 5px);left:0;right:0;display:grid;grid-template-columns:repeat(4,1fr);gap:5px;max-height:220px;overflow:auto;border:1px solid #e4e7eb;border-radius:9px;background:#fff;padding:8px;box-shadow:0 7px 22px rgba(0,0,0,.12)}.multi-select__panel button{height:28px;border:1px solid #e5e8ec;border-radius:5px;background:#fff;color:#657181;font-size:11px;cursor:pointer}.multi-select__panel button[aria-pressed=true]{border-color:#1677ff;background:#eef6ff;color:#1677ff}.multi-select__panel--days{grid-template-columns:repeat(6,1fr)}.empty-selected{display:flex;min-height:200px;flex-direction:column;align-items:center;justify-content:center;gap:7px;color:#999}.empty-selected svg{color:#333}.empty-selected strong{color:#333;font-size:12px}.empty-selected span{font-size:11px}.inline-warning{display:flex;align-items:flex-start;gap:7px;margin:0;border-radius:8px;background:#fff7ed;padding:9px 11px;color:#a86622;font-size:11px}.picker{display:grid;gap:0;color:#374151}.picker-toolbar{display:flex;align-items:center;gap:16px}.select-all{display:flex;align-items:center;gap:8px;font-size:14px;white-space:nowrap}.select-all input,.tree-choice input{width:16px;height:16px;accent-color:#111}.picker-search{position:relative;display:flex;height:36px;flex:1;align-items:center;gap:7px;border:1px solid #dce1e7;border-radius:8px;padding:0 30px 0 10px;color:#929aa5}.picker-search input{min-width:0;flex:1;border:0;outline:0;font:14px inherit}.picker-search__clear{position:absolute;right:8px;display:grid;width:18px;height:18px;place-items:center;border:0;border-radius:50%;background:#eef0f3;color:#6b7280;cursor:pointer}.picker-tree{min-height:350px;max-height:390px;overflow:auto;margin-top:12px;border-top:1px solid #eee;padding:7px 0}.picker-tree-row{display:flex;min-height:36px;align-items:center;gap:8px;border-radius:8px;padding:0 12px;color:#111}.picker-tree-row.root{font-weight:500}.picker-tree-row:hover,.picker-tree-row.selected{background:#f5f6f8}.tree-expand{display:grid;width:20px;height:26px;place-items:center;border:0;background:transparent;color:#89939e}.tree-expand svg.expanded{transform:rotate(90deg)}.tree-spacer{width:20px}.tree-choice{display:flex;min-width:0;flex:1;align-items:center;gap:10px}.tree-choice>svg{color:#2787e8}.tree-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px}.tree-hit{color:#1677ff;font-style:normal}.tree-empty{padding:80px 12px;text-align:center;color:#999;font-size:12px}.picker-warning{color:#bf4b3e;font-size:12px}@media(max-width:640px){.sync-row,.sync-row.expanded{grid-template-columns:1fr}}
:global(.dingtalk-import-dialog){border-radius:24px}:global(.dingtalk-picker-dialog){border-radius:12px;border:.5px solid #eaeaea;box-shadow:0 6px 24px rgba(0,0,0,.12)}:global(.dingtalk-import-dialog .el-dialog__title){font-size:18px;font-weight:500;color:#111}:global(.dingtalk-picker-dialog .el-dialog__title){font-size:16px;font-weight:500;color:#111}:global(.dingtalk-import-dialog .el-dialog__footer),:global(.dingtalk-picker-dialog .el-dialog__footer){border-top:1px solid #eee;padding-top:16px}:global(.dingtalk-import-dialog .el-dialog__footer .el-button),:global(.dingtalk-picker-dialog .el-dialog__footer .el-button){border-radius:8px;font-size:14px}:global(.dingtalk-import-dialog .el-dialog__footer .el-button--primary:not(.is-disabled)),:global(.dingtalk-picker-dialog .el-dialog__footer .el-button--primary:not(.is-disabled)){background:#111;border-color:#111;color:#fff}
</style>
