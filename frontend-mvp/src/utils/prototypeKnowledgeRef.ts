/**
 * 项目资源池对知识中心的只读访问层（B4：云端资源可以是「从知识库导入的文档」）。
 *
 * 边界（冻结口径）：
 * - 引用不复制：本模块只读，不写任何数据；文档的当前落点与同步状态始终由知识中心
 *   既有来源映射（DingTalkDocumentMapping）唯一决定，资源池条目只携带 refKbId / refItemId。
 * - 失效保留并标失效：本模块只负责「是否仍然可用」的判定，条目的去留由调用方决定。
 * - 层级口径：本期知识中心文件夹只到「知识库根 + 一层文件夹」，列文档时不假设更深层级。
 */
import { dingTalkImportTaskFixtures } from '@/mock/dingtalk-import-tasks'
import { sourceKnowledgeBases } from '@/mock/knowledge-source'
import type { DingTalkDocumentMapping, DingTalkImportTask, SourceKnowledgeBase, SourceKnowledgeNode } from '@/types/knowledge-source'

/** 与知识中心视图、智能体设置共用的持久化键；此处一律只读。 */
const knowledgeItemsStoreKey = 'tianma.prototype.knowledge-items.v2'
const importTasksStoreKey = 'tianma.prototype.knowledge-import-tasks.v2'

/** 失效术语的唯一来源，视图层不得各写一套（本期统一「来源已失效」）。 */
export const KNOWLEDGE_REF_INVALID_LABEL = '来源已失效'
/** 引用型条目的来源标识文案。 */
export const KNOWLEDGE_REF_SOURCE_LABEL = '来自知识库'

export interface KnowledgeDocumentOption {
  kbId: string
  kbName: string
  /** 所属的一层文件夹名；直接位于知识库根下的文档为空串。 */
  folderName: string
  itemId: string
  name: string
  format: string
  size: string
  /** 钉钉同步副本（有 sourceDocumentId），展示用；同步状态仍回来源映射判定。 */
  synced: boolean
}

export interface KnowledgeSnapshot {
  documents: KnowledgeDocumentOption[]
  mappings: DingTalkDocumentMapping[]
}

/** 引用型资源条目的最小输入形状（ArtifactFile 的 refKbId / refItemId 子集）。 */
export interface KnowledgeRefInput {
  refKbId?: string
  refItemId?: string
}

/**
 * 失效判定结果：
 * - none：非引用型条目（粘贴链接、历史数据），不参与失效判定；
 * - valid：文档仍在知识中心且可用；
 * - invalid：查不到文档，或其来源映射已停止同步 / 已解除关联。
 */
export type KnowledgeRefStatus = 'none' | 'valid' | 'invalid'

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object'
}

function readStoredArray<T>(key: string, isMatch: (item: Record<string, unknown>) => boolean): T[] | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (Array.isArray(saved) && saved.every(item => isRecord(item) && isMatch(item))) return saved as T[]
  } catch { /* 禁用或损坏的本地缓存回落到原型内置数据。 */ }
  return null
}

/** 只读取知识中心库树：优先本地持久化，其次内置原型数据。 */
export function readKnowledgeBases(): SourceKnowledgeBase[] {
  return readStoredArray<SourceKnowledgeBase>(
    knowledgeItemsStoreKey,
    item => typeof item.id === 'string' && Array.isArray(item.nodes),
  ) ?? structuredClone(sourceKnowledgeBases)
}

/** 只读取同步任务（用于来源映射的停止同步 / 解除关联判定）。 */
export function readImportTasks(): DingTalkImportTask[] {
  return readStoredArray<DingTalkImportTask>(
    importTasksStoreKey,
    item => typeof item.importTaskId === 'string' && Array.isArray(item.documentMappings),
  ) ?? structuredClone(dingTalkImportTaskFixtures)
}

function toDocumentOption(base: SourceKnowledgeBase, folderName: string, node: SourceKnowledgeNode): KnowledgeDocumentOption {
  return {
    kbId: base.id,
    kbName: base.name,
    folderName,
    itemId: node.id,
    name: node.name,
    format: node.format ?? (node.name.includes('.') ? node.name.split('.').pop()!.toUpperCase() : '文档'),
    size: node.size ?? '—',
    synced: typeof node.sourceDocumentId === 'string' && node.sourceDocumentId.length > 0,
  }
}

function documentsOf(base: SourceKnowledgeBase): KnowledgeDocumentOption[] {
  const result: KnowledgeDocumentOption[] = []
  for (const node of base.nodes ?? []) {
    // 层级口径：只展开「库根文件 + 一层文件夹内文件」，不递归更深层级。
    if (node.kind === 'file') result.push(toDocumentOption(base, '', node))
    else if (node.kind === 'folder') {
      for (const child of node.children ?? []) {
        if (child.kind === 'file') result.push(toDocumentOption(base, node.name, child))
      }
    }
  }
  return result
}

/** 一次读取库树 + 来源映射，供渲染期批量判定，避免逐条重复解析本地缓存。 */
export function readKnowledgeSnapshot(): KnowledgeSnapshot {
  return {
    documents: readKnowledgeBases().flatMap(base => documentsOf(base)),
    mappings: readImportTasks().flatMap(task => task.documentMappings ?? []),
  }
}

/** 按知识库分组列出可选文档（跨知识库可选，资源池引用不受移动范围约束）。 */
export function listKnowledgeDocumentGroups(snapshot: KnowledgeSnapshot = readKnowledgeSnapshot()): Array<{ kbId: string; kbName: string; documents: KnowledgeDocumentOption[] }> {
  const groups: Array<{ kbId: string; kbName: string; documents: KnowledgeDocumentOption[] }> = []
  for (const doc of snapshot.documents) {
    const group = groups.find(item => item.kbId === doc.kbId)
    if (group) group.documents.push(doc)
    else groups.push({ kbId: doc.kbId, kbName: doc.kbName, documents: [doc] })
  }
  return groups
}

export function findKnowledgeDocument(ref: KnowledgeRefInput, snapshot: KnowledgeSnapshot = readKnowledgeSnapshot()): KnowledgeDocumentOption | undefined {
  if (!ref.refKbId || !ref.refItemId) return undefined
  return snapshot.documents.find(doc => doc.kbId === ref.refKbId && doc.itemId === ref.refItemId)
}

/** 文档行稳定标识（选择器多选 / 去重用）。 */
export function knowledgeDocumentKey(doc: Pick<KnowledgeDocumentOption, 'kbId' | 'itemId'>): string {
  return `${doc.kbId}/${doc.itemId}`
}

/** 引用型条目的稳定标识：与 knowledgeDocumentKey 同构，用于把条目对回文档。 */
export function knowledgeRefKey(ref: KnowledgeRefInput): string {
  return `${ref.refKbId ?? ''}/${ref.refItemId ?? ''}`
}

/**
 * 渲染期失效判定（F1 收敛后的唯一锚点：「所指向文档是否仍在知识中心且可打开」）。
 * 判定只读，不改写任何映射；不新增用户可见状态，PRD 只定义「来源已失效」。
 *
 * 失效（invalid）只有两条路径，判定必须能区分两种「查不到」的情形：
 * - 查不到①「文档已删除」：节点已不在库树中，documentsOf 自然枚举不到；
 * - 查不到②「层级不可达」：节点落在 depth≥2 容器内，超出「库根 + 一层文件夹」
 *   的枚举口径（执行层移动校验修复后，正常操作不再产生②；仅存量旧数据可能命中）。
 *   两种情形对用户统一输出 invalid（同一文案「来源已失效」），不存在恢复出路差异。
 * - 枚举得到但映射 unboundReason === 'source_inaccessible'（来源不可访问/不可打开）。
 *
 * 不判失效（文档仍可枚举时）的映射标记：
 * - task_deleted：同步任务被删、文档仍在 → 有效；
 * - local_deleted：契约上伴文档删除，文档已被删除时走上面①；文档仍可枚举属
 *   数据不一致场景，按锚点判有效；
 * - destination_missing：落点缺失不改变「文档是否可打开」；
 * - syncStoppedAt 单独存在：停止同步 ≠ 来源失效。
 *
 * 遗留限制（已登记 LIM）：「可打开」的权限维（effectiveResourceRole/canOpenKnowledge）
 * 本期不接入：需要把用户身份与权限继承链引入聊天侧（跨模块 + 新增数据源），
 * 权限被撤回后资源池条目仍显示可用，真实语义待接后端。
 */
export function knowledgeRefStatus(ref: KnowledgeRefInput, snapshot: KnowledgeSnapshot = readKnowledgeSnapshot()): KnowledgeRefStatus {
  if (!ref.refKbId || !ref.refItemId) return 'none'
  const document = findKnowledgeDocument(ref, snapshot)
  if (!document) return 'invalid'
  const inaccessible = snapshot.mappings.some(mapping =>
    mapping.localFileId === ref.refItemId && mapping.unboundReason === 'source_inaccessible',
  )
  return inaccessible ? 'invalid' : 'valid'
}
