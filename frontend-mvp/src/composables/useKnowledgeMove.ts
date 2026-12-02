import { computed, ref, type Ref } from 'vue'
import type {
  DingTalkImportTask,
  KnowledgeSpace,
  SourceKnowledgeBase,
  SourceKnowledgeNode,
} from '@/types/knowledge-source'
import type { KnowledgeRole } from '@/types/knowledge-permission'
import { canConfigureKnowledge } from '@/types/knowledge-permission'

/**
 * PRD M4：知识中心「移动文件 + 批量操作」的原型逻辑。
 * 数据直接落在视图持有的 items 树上（原地剪切），并用 localStorage 做浏览器持久化。
 * 权限判定复用项目的「继承上级」模型：canConfigureKnowledge(role) 即写入/管理权。
 */

// ─── 对外类型 ───────────────────────────────────────────────────────────────

export type MoveItemKind = 'kb' | 'folder' | 'file'
/** 移动后可见范围：跟随目标位置（继承上级） / 保留原单独设置 */
export type VisibilityPolicy = 'follow' | 'keep'
/** 目标位置已存在同名项时：自动加（2） / 跳过 */
export type DuplicatePolicy = 'rename' | 'skip'
export type MoveStatus = 'success' | 'skipped' | 'failed'

export interface MoveSelection {
  id: string
  name: string
  kind: MoveItemKind
  space: KnowledgeSpace
  kbId: string
  kbName: string
  locationPath: string
  /** 是否取消继承、单独设过可见范围 */
  independentPermission: boolean
}

export interface MoveTargetOption {
  id: string
  name: string
  path: string
  space: KnowledgeSpace
  kind: 'kb' | 'folder'
  depth: number
  /** 本人是否有写入权 */
  writable: boolean
  kbId: string
  /** D1：与选中对象同库、深度≤1、非自身子树且可写时才可选；深层文件夹可见但置灰 */
  selectable: boolean
  /** 不可选时给用户的口径（如「本期不支持更深层级」） */
  unavailableReason?: string
}

export interface MoveSoftHint {
  sourceDocumentId: string
  /** 本批中被移动的同步副本名称 */
  documentName: string
  /** 同库内另一份副本所属任务名 */
  taskName: string
  /** 另一份副本的当前完整路径 */
  path: string
  otherCopyCount: number
}

export interface MoveAnalysis {
  count: number
  target: MoveTargetOption | null
  /** D1：移动永不跨库/跨空间，恒为 false，仅保留字段兼容既有二次确认逻辑 */
  crossSpace: boolean
  independentCount: number
  duplicateNames: string[]
  visibilityChange: string
  /** D1：本批目标与选中项是否同库 */
  sameKnowledgeBase: boolean
  /** D1：批量跨库整体阻断 */
  blockedCrossKb: boolean
  blockedCrossKbReason: string
  /** D2：本次移动将原子回写当前落点的同步副本篇数 */
  syncCopyCount: number
  /** D7：同源同库软提示（命中需勾选确认，非硬阻断） */
  softHints: MoveSoftHint[]
}

export interface MoveRequest {
  targetId: string
  policy: VisibilityPolicy
  duplicatePolicy: DuplicatePolicy
}

export interface MoveResult {
  id: string
  name: string
  status: MoveStatus
  reason?: string
  finalName?: string
  request: MoveRequest
  /** D2：本次移动命中并回写了映射当前落点 */
  syncDestinationUpdated?: boolean
  /** D3：本次删除对命中映射写入了停止标记 */
  mappingStopped?: boolean
  itemKind?: MoveItemKind
  /** 同步副本身份标识：moveOne 产出的结果恒为显式布尔（true/false）；executeDelete 不写该字段。模板判断必须用 `=== true`，不要用 `!== false`（undefined 与 false 语义一致）。 */
  isSyncCopy?: boolean
}

export interface KnowledgeMoveOptions {
  items: Ref<SourceKnowledgeBase[]>
  /** 视图已有的 effectiveResourceRole，用来判定管理/写入权 */
  roleOf: (target: SourceKnowledgeBase | SourceKnowledgeNode) => KnowledgeRole | null
  /** 注入后用于移动成功后原子回写映射当前落点、删除时收敛处置（REQ-SYNC D2/D3） */
  importTasks?: Ref<DingTalkImportTask[]>
}

// ─── 持久化（浏览器原型；测试环境不读写，避免污染既有用例） ──────────────────

const STORAGE_KEY = 'tianma.prototype.knowledge-move.v1'

function storageScope(): string {
  try {
    const raw = localStorage.getItem('tianma_ai_user')
    const user: unknown = raw ? JSON.parse(raw) : null
    if (user && typeof user === 'object' && 'id' in user && typeof (user as { id: unknown }).id === 'string') {
      return (user as { id: string }).id
    }
  } catch { /* 原型环境下可能没有登录态 */ }
  return 'anonymous'
}

function storageKey(): string {
  return `${STORAGE_KEY}:${encodeURIComponent(storageScope())}`
}

function persistenceEnabled(): boolean {
  // vitest 下 MODE 为 'test'；即便判断失效，测试也不会触发 persist，读取时 localStorage 为空。
  return import.meta.env.MODE !== 'test'
}

/** 视图初始化时调用：读到合法快照才覆盖 mock 数据。 */
export function loadKnowledgeItems(): SourceKnowledgeBase[] | null {
  if (!persistenceEnabled()) return null
  try {
    const raw = localStorage.getItem(storageKey())
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed) || parsed.length === 0) return null
    const valid = parsed.every((entry) => {
      if (!entry || typeof entry !== 'object') return false
      const item = entry as SourceKnowledgeBase
      return typeof item.id === 'string'
        && typeof item.name === 'string'
        && (item.space === 'public' || item.space === 'personal')
        && (item.nodes === undefined || Array.isArray(item.nodes))
    })
    return valid ? (parsed as SourceKnowledgeBase[]) : null
  } catch {
    return null
  }
}

// ─── 内部定位结构 ───────────────────────────────────────────────────────────

interface FoundNode {
  node: SourceKnowledgeNode
  siblings: SourceKnowledgeNode[]
  index: number
  parentChain: SourceKnowledgeNode[]
}

interface LocatedItem {
  id: string
  name: string
  kind: MoveItemKind
  kb: SourceKnowledgeBase
  space: KnowledgeSpace
  /** node 选中项时非空 */
  node: SourceKnowledgeNode | null
  /** kb 选中项时非空 */
  base: SourceKnowledgeBase | null
  /** node 所在的兄弟数组；kb 选中项为 null（用 items 本身） */
  siblings: SourceKnowledgeNode[] | null
  index: number
  locationPath: string
  independentPermission: boolean
}

function findNode(
  nodes: SourceKnowledgeNode[],
  id: string,
  parentChain: SourceKnowledgeNode[],
): FoundNode | null {
  for (let index = 0; index < nodes.length; index += 1) {
    const node = nodes[index]
    if (node.id === id) return { node, siblings: nodes, index, parentChain }
    if (node.children?.length) {
      const found = findNode(node.children, id, [...parentChain, node])
      if (found) return found
    }
  }
  return null
}

function spaceLabel(space: KnowledgeSpace): string {
  return space === 'personal' ? '个人空间' : '公共空间'
}

/** 生成「名称（2）.扩展名」形式的不冲突名称 */
function uniqueName(name: string, existing: Set<string>): string {
  const dot = name.lastIndexOf('.')
  const hasExtension = dot > 0
  const stem = hasExtension ? name.slice(0, dot) : name
  const extension = hasExtension ? name.slice(dot) : ''
  let suffix = 2
  let candidate = `${stem}（${suffix}）${extension}`
  while (existing.has(candidate)) {
    suffix += 1
    candidate = `${stem}（${suffix}）${extension}`
  }
  return candidate
}

export function useKnowledgeMove(options: KnowledgeMoveOptions) {
  const { items, roleOf, importTasks } = options

  // ─── 选择状态（跨位置保留本批选择，只有显式清空才重置） ────────────────────
  const selectedIds = ref<Set<string>>(new Set<string>())

  function toggleSelect(id: string) {
    const next = new Set(selectedIds.value)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    selectedIds.value = next
  }

  function setSelection(ids: string[], checked: boolean) {
    const next = new Set(selectedIds.value)
    for (const id of ids) {
      if (checked) next.add(id)
      else next.delete(id)
    }
    selectedIds.value = next
  }

  function replaceSelection(ids: string[]) {
    selectedIds.value = new Set(ids)
  }

  function clearSelection() {
    selectedIds.value = new Set<string>()
  }

  // ─── 定位 ────────────────────────────────────────────────────────────────
  function locate(id: string): LocatedItem | null {
    const baseIndex = items.value.findIndex((item) => item.id === id)
    if (baseIndex >= 0) {
      const base = items.value[baseIndex]
      return {
        id,
        name: base.name,
        kind: 'kb',
        kb: base,
        space: base.space,
        node: null,
        base,
        siblings: null,
        index: baseIndex,
        locationPath: base.name,
        independentPermission: base.permission?.inheritParent === false,
      }
    }
    for (const kb of items.value) {
      const found = findNode(kb.nodes ?? [], id, [])
      if (!found) continue
      return {
        id,
        name: found.node.name,
        kind: found.node.kind === 'folder' ? 'folder' : 'file',
        kb,
        space: kb.space,
        node: found.node,
        base: null,
        siblings: found.siblings,
        index: found.index,
        locationPath: [kb.name, ...found.parentChain.map((node) => node.name)].join(' / '),
        independentPermission: found.node.permission?.inheritParent === false,
      }
    }
    return null
  }

  function isWritable(target: SourceKnowledgeBase | SourceKnowledgeNode): boolean {
    const role = roleOf(target)
    return Boolean(role && canConfigureKnowledge(role))
  }

  /** 目标容器（知识库根 或 任意层级文件夹）的子节点数组 */
  function targetChildren(targetId: string): SourceKnowledgeNode[] | null {
    const base = items.value.find((item) => item.id === targetId)
    if (base) return base.nodes ?? (base.nodes = [])
    for (const kb of items.value) {
      const folder = findFolder(kb.nodes ?? [], targetId)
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

  function removeLocated(loc: LocatedItem) {
    if (loc.siblings) loc.siblings.splice(loc.index, 1)
    else items.value.splice(loc.index, 1)
  }

  // ─── 目标位置树（D1）：仅枚举与选中对象同库的节点；库根与一层文件夹可选，
  //     更深层文件夹保留在树中可见但置灰（unavailableReason），跨库目标不出现。
  const moveTargets = computed<MoveTargetOption[]>(() => {
    if (crossKbBlocked.value || selectedTargets.value.some(item => item.kind !== 'file')) return []
    const anchor = anchorKbId.value
    if (!anchor) return []
    const kb = items.value.find((item) => item.id === anchor)
    if (!kb) return []
    const list: MoveTargetOption[] = []
    const walk = (nodes: SourceKnowledgeNode[], depth: number, parentPath: string) => {
      for (const node of nodes) {
        if (node.kind !== 'folder') continue
        const path = `${parentPath} / ${node.name}`
        const writable = isWritable(node)
        const forbidden = forbiddenIds.value.has(node.id)
        const tooDeep = depth > 1
        list.push({
          id: node.id,
          name: node.name,
          path,
          space: kb.space,
          kind: 'folder',
          depth,
          writable,
          kbId: kb.id,
          selectable: writable && !forbidden && !tooDeep,
          unavailableReason: tooDeep ? '本期不支持更深层级' : forbidden ? '不能移入自身或其子文件夹' : undefined,
        })
        walk(node.children ?? [], depth + 1, path)
      }
    }
    const kbWritable = isWritable(kb)
    const kbForbidden = forbiddenIds.value.has(kb.id)
    list.push({
      id: kb.id,
      name: kb.name,
      path: kb.name,
      space: kb.space,
      kind: 'kb',
      depth: 0,
      writable: kbWritable,
      kbId: kb.id,
      selectable: kbWritable && !kbForbidden,
      unavailableReason: kbForbidden ? '不能移入自身或其子文件夹' : undefined,
    })
    walk(kb.nodes ?? [], 1, kb.name)
    return list
  })

  /** 选中文件夹（含知识库）自身及其所有后代，禁止作为移动目标，避免循环 */
  const forbiddenIds = computed<Set<string>>(() => {
    const forbidden = new Set<string>()
    const collect = (node: SourceKnowledgeNode) => {
      forbidden.add(node.id)
      node.children?.forEach(collect)
    }
    for (const id of selectedIds.value) {
      const loc = locate(id)
      if (!loc) continue
      if (loc.base) {
        forbidden.add(loc.base.id)
      } else if (loc.node?.kind === 'folder') {
        collect(loc.node)
      }
    }
    return forbidden
  })

  const selectedTargets = computed<MoveSelection[]>(() => {
    const list: MoveSelection[] = []
    for (const id of selectedIds.value) {
      const loc = locate(id)
      if (!loc) continue
      list.push({
        id,
        name: loc.name,
        kind: loc.kind,
        space: loc.space,
        kbId: loc.kb.id,
        kbName: loc.kb.name,
        locationPath: loc.locationPath,
        independentPermission: loc.independentPermission,
      })
    }
    return list
  })

  // ─── D1：本批选中项所属知识库；跨库即整体阻断 ────────────────────────────
  const selectionKbIds = computed<Set<string>>(() => new Set(selectedTargets.value.map((item) => item.kbId)))
  const crossKbBlocked = computed(() => selectionKbIds.value.size > 1)
  const anchorKbId = computed<string | null>(() => {
    const ids = [...selectionKbIds.value]
    return ids.length === 1 ? ids[0]! : null
  })

  /**
   * D7 软提示：本批选中的同步副本若在同一知识库内还有未一并移动的同源副本，
   * 提交前需勾选确认。自身映射、本批其它选中项与其它知识库的副本都不计入。
   */
  function collectSoftHints(anchor: string | null): MoveSoftHint[] {
    if (!importTasks || !anchor) return []
    const selectedResourceIds = new Set<string>()
    const selectedSyncDocs = new Map<string, string>()
    const collectSelected = (node: SourceKnowledgeNode) => {
      selectedResourceIds.add(node.id)
      if (node.kind === 'file' && node.sourceDocumentId && !selectedSyncDocs.has(node.sourceDocumentId)) {
        selectedSyncDocs.set(node.sourceDocumentId, node.name)
      }
      node.children?.forEach(collectSelected)
    }
    for (const id of selectedIds.value) {
      const loc = locate(id)
      if (loc?.node) collectSelected(loc.node)
    }

    const hints: MoveSoftHint[] = []
    for (const [sourceDocumentId, documentName] of selectedSyncDocs) {
      let otherCopyCount = 0
      let taskName = ''
      let path = ''
      for (const task of importTasks.value) {
        for (const mapping of task.documentMappings) {
          if (mapping.sourceDocumentId !== sourceDocumentId) continue
          if (selectedResourceIds.has(mapping.localFileId)) continue
          const other = locate(mapping.localFileId)
          if (!other?.node || other.node.kind !== 'file' || other.kb.id !== anchor) continue
          otherCopyCount += 1
          if (!taskName) {
            taskName = task.name || task.importTaskId
            path = `${other.locationPath} / ${other.node.name}`
          }
        }
      }
      if (otherCopyCount > 0) hints.push({ sourceDocumentId, documentName, taskName, path, otherCopyCount })
    }
    return hints
  }

  // ─── 提交前分析（驱动确认弹窗文案与二次确认） ─────────────────────────────
  function analyzeMove(targetId: string): MoveAnalysis {
    const target = moveTargets.value.find((item) => item.id === targetId) ?? null
    const selections = selectedTargets.value
    const blockedCrossKb = crossKbBlocked.value
    const blockedCrossKbReason = blockedCrossKb
      ? `已选中的 ${selections.length} 项分布在 ${selectionKbIds.value.size} 个知识库，本期移动不支持跨库，请分开操作`
      : ''
    const sameKnowledgeBase = Boolean(target) && !blockedCrossKb
    // D1：移动恒在同一知识库内发生，不再产生跨库/跨空间变化；crossSpace 恒为 false，
    //     二次确认改由「同库内可见范围变化」（独立权限项）驱动。
    const crossSpace = false
    const independentCount = selections.filter((item) => item.independentPermission).length
    const syncCopyCount = selections.reduce((total, item) => {
      const loc = locate(item.id)
      return total + (loc?.node?.sourceDocumentId ? 1 : 0)
    }, 0)
    const children = targetChildren(targetId)
    const occupied = new Set(children?.map((node) => node.name) ?? [])
    const duplicateNames = selections
      .filter((item) => {
        if (item.kind === 'kb' || !occupied.has(item.name)) return false
        // 源就是目标位置时属于「无需移动」，不算重名冲突
        const loc = locate(item.id)
        return loc?.siblings !== children
      })
      .map((item) => item.name)

    let visibilityChange = '尚未选择目标位置'
    if (target) {
      const to = spaceLabel(target.space)
      visibilityChange = `可见范围保持在「${to}」，默认跟随目标位置`
    }
    const softHints = collectSoftHints(blockedCrossKb ? null : anchorKbId.value)
    return { count: selections.length, target, crossSpace, independentCount, duplicateNames, visibilityChange, sameKnowledgeBase, blockedCrossKb, blockedCrossKbReason, syncCopyCount, softHints }
  }

  // ─── 执行移动（剪切；逐项成功/跳过/失败，不整批回滚） ─────────────────────
  function applyVisibility(node: SourceKnowledgeNode, policy: VisibilityPolicy) {
    if (policy === 'keep') return
    const previous = node.permission
    if (!previous) return // 无独立快照即天然继承上级
    node.permission = { ...previous, inheritParent: true, revision: previous.revision + 1 }
  }

  function moveOne(
    id: string,
    request: MoveRequest,
    target: MoveTargetOption | undefined,
    children: SourceKnowledgeNode[] | null,
  ): MoveResult {
    const loc = locate(id)
    // isSyncCopy 恒为显式布尔：同步副本 true，其它一律 false；供下游模板 `=== true` 判据使用。
    const resultBase = { id, name: loc?.name ?? id, request, itemKind: loc?.kind, isSyncCopy: !!loc?.node?.sourceDocumentId }

    if (!loc) {
      return { ...resultBase, status: 'failed', reason: '该项已不在原位置，可能已被他人移动或删除（并发冲突），请刷新后重试' }
    }
    const node = loc.node
    const siblings = loc.siblings
    if (loc.base || !node || !siblings || node.kind !== 'file') {
      return { ...resultBase, status: 'failed', reason: '本期仅支持文件移动，知识库与文件夹不支持移动' }
    }
    if (!isWritable(node)) {
      return { ...resultBase, status: 'failed', reason: '你在源位置没有管理权限，该项留在原地' }
    }
    if (!target || !target.writable || !children) {
      return { ...resultBase, status: 'failed', reason: '目标位置不可写，或你的写入权限已变更' }
    }
    // F1 执行层校验：展示层置灰不是安全边界，目标必须 selectable（与 moveTargets 同源），
    // 深层（tooDeep）与自树（forbidden）目标在这里统一判失败且原因非空，沿用 unavailableReason。
    if (!target.selectable) {
      return { ...resultBase, status: 'failed', reason: target.unavailableReason || '本期不支持该目标位置' }
    }
    if (siblings === children) {
      return { ...resultBase, status: 'skipped', reason: '已在目标位置，无需移动' }
    }

    const occupied = new Set(children.map((child) => child.name))
    let finalName = node.name
    if (occupied.has(finalName)) {
      // D7：同步副本在目标位置命中同名一律阻断，不得自动加「（2）」后缀（修正现状）；
      //     普通文件维持既有 rename/skip 语义，不改全局默认。
      if (node.sourceDocumentId) {
        return { ...resultBase, status: 'failed', reason: '同步副本在目标位置已存在同名文档，移动会产生重复副本，已阻断' }
      }
      if (request.duplicatePolicy === 'skip') {
        return { ...resultBase, status: 'skipped', reason: '目标位置已存在同名项，已跳过（不覆盖）' }
      }
      finalName = uniqueName(finalName, occupied)
      occupied.add(finalName)
    }

    // D1：移动不得跨库——目标必须与源同库（防御式校验，UI 已按同库枚举目标）。
    if (target.kbId !== loc.kb.id) {
      return { ...resultBase, status: 'failed', reason: '本期不支持跨知识库移动，请选择同一知识库内的目标位置' }
    }

    // 剪切：先从原位置移除，再放入目标容器
    siblings.splice(loc.index, 1)
    node.name = finalName
    applyVisibility(node, request.policy)
    children.push(node)

    // D2：剪切完成后原子回写命中映射的当前落点（同库一层内移动不触发重新同步）。
    const syncUpdated = rewriteSyncDestinations(node, target)

    return {
      ...resultBase,
      status: 'success',
      ...(finalName !== resultBase.name ? { finalName } : {}),
      ...(syncUpdated > 0 ? { syncDestinationUpdated: true } : {}),
    }
  }

  /**
   * D2/D6/D10：移动成功后，按被移动子树的新位置原子回写命中映射的当前落点。
   * 落点契约（types/knowledge-source.ts KnowledgeDestination）：当前落点恒为库根或一层文件夹。
   * 文件的当前落点＝其直接容器（库根或一层文件夹）的 id 与可读路径。
   * 未注入 importTasks 时（无同步语义的调用方）返回 0，不产生副作用。
   */
  function rewriteSyncDestinations(node: SourceKnowledgeNode, target: MoveTargetOption): number {
    if (!importTasks || node.kind !== 'file') return 0
    let count = 0
    for (const task of importTasks.value) {
      for (const mapping of task.documentMappings) {
        if (mapping.localFileId === node.id) {
          mapping.currentDestinationId = target.id
          mapping.currentDestinationPath = target.path
          count += 1
        }
      }
    }
    return count
  }

  /** 收集一次删除涉及的资源 id（自身及全部后代），用于映射处置匹配。 */
  function collectIds(loc: LocatedItem): Set<string> {
    const ids = new Set<string>()
    if (loc.base) {
      ids.add(loc.base.id)
      const walk = (nodes: SourceKnowledgeNode[]) => {
        for (const node of nodes) { ids.add(node.id); node.children && walk(node.children) }
      }
      walk(loc.base.nodes ?? [])
    } else if (loc.node) {
      const walk = (node: SourceKnowledgeNode) => { ids.add(node.id); node.children?.forEach(walk) }
      walk(loc.node)
    }
    return ids
  }

  /**
   * 单删与批删收敛为同一路径（REQ-SYNC-009）：对命中删除集合的映射写停止标记，
   * 任务一律保留、绝不连带删除；任务默认落点或逐文档当前落点被删除时记录失败但不删任务（D4）。
   * F1：返回 stoppedIds（实际被写停止标记的 localFileId 集合）供调用方逐项判定；
   * 批级 stopped 仅是计数，不得据它给每条成功行挂「同步已停止」。
   */
  function applyDeleteToMappings(deletedIds: Set<string>): { stopped: number; destinationMissing: number; stoppedIds: Set<string> } {
    if (!importTasks) return { stopped: 0, destinationMissing: 0, stoppedIds: new Set<string>() }
    let stopped = 0
    let destinationMissing = 0
    const stoppedIds = new Set<string>()
    const now = new Date().toISOString()
    for (const task of importTasks.value) {
      const currentDestinationMissing = task.documentMappings.some(mapping =>
        deletedIds.has(mapping.currentDestinationId ?? task.destinationId))
      if (deletedIds.has(task.destinationId) || currentDestinationMissing) {
        task.failureReason = task.failureReason || '落点已被删除，本期不自动迁移任务'
        destinationMissing += 1
      }
      for (const mapping of task.documentMappings) {
        if (deletedIds.has(mapping.localFileId) && !mapping.syncStoppedAt) {
          mapping.syncStoppedAt = now
          mapping.unboundReason = 'local_deleted'
          stopped += 1
          stoppedIds.add(mapping.localFileId)
        }
      }
    }
    return { stopped, destinationMissing, stoppedIds }
  }

  function executeMove(request: MoveRequest, onlyIds?: string[]): MoveResult[] {
    const ids = onlyIds ?? [...selectedIds.value]
    const located = ids.map(locate)
    if (located.some(item => item && item.kind !== 'file')) {
      return ids.map((id, index) => ({
        id,
        name: located[index]?.name ?? id,
        status: 'failed',
        reason: '本期仅支持文件移动，请取消选择知识库或文件夹后重试',
        request,
        itemKind: located[index]?.kind,
        isSyncCopy: Boolean(located[index]?.node?.sourceDocumentId),
      }))
    }
    const target = moveTargets.value.find((item) => item.id === request.targetId)
    const children = targetChildren(request.targetId)
    const results = ids.map((id) => moveOne(id, request, target, children))
    const nextSelection = new Set(selectedIds.value)
    results.filter((result) => result.status === 'success').forEach((result) => nextSelection.delete(result.id))
    selectedIds.value = nextSelection
    persist()
    return results
  }

  // ─── 批量删除 ────────────────────────────────────────────────────────────
  function executeDelete(onlyIds?: string[]): MoveResult[] {
    const ids = onlyIds ?? [...selectedIds.value]
    const request: MoveRequest = { targetId: '', policy: 'keep', duplicatePolicy: 'skip' }
    const results: MoveResult[] = []
    // 单删与批删收敛为同一路径（REQ-SYNC-009）：先收集成功删除的资源子树 id，
    // 删除完成后统一交给 applyDeleteToMappings 处置映射（写停止标记、任务保留、
    // 落点被删只记录失败不删任务）。
    const deletedIds = new Set<string>()
    for (const id of ids) {
      const loc = locate(id)
      const name = loc?.name ?? id
      if (!loc) {
        results.push({ id, name, status: 'failed', reason: '该项已不在原位置（并发冲突），请刷新后重试', request })
        continue
      }
      const resource = loc.node ?? loc.base
      if (!resource || !isWritable(resource)) {
        results.push({ id, name, status: 'failed', reason: '你对该资源没有管理权限，无法删除', request })
        continue
      }
      collectIds(loc).forEach((deleted) => deletedIds.add(deleted))
      removeLocated(loc)
      results.push({ id, name, status: 'success', request })
    }
    const { stoppedIds } = applyDeleteToMappings(deletedIds)
    // F1：逐项判定——仅当本条成功项的 id 恰是被写停止标记映射的 localFileId 才挂
    // 「同步已停止」；不再用批级 stopped > 0 给整批成功行误挂标签。
    for (const result of results) {
      if (result.status === 'success' && stoppedIds.has(result.id)) result.mappingStopped = true
    }
    persist()
    return results
  }

  function persist() {
    if (!persistenceEnabled()) return
    try {
      localStorage.setItem(storageKey(), JSON.stringify(items.value))
    } catch { /* localStorage 不可用时退化为纯内存原型 */ }
  }

  return {
    selectedIds,
    toggleSelect,
    setSelection,
    replaceSelection,
    clearSelection,
    moveTargets,
    forbiddenIds,
    selectedTargets,
    analyzeMove,
    executeMove,
    executeDelete,
    applyDeleteToMappings,
    persist,
  }
}
