import { reactive } from 'vue'
import { caseLibrarySeeds } from './caseLibraryData'

export type CaseArtKind = 'report' | 'live' | 'table' | 'poster'

export interface PrototypeCaseAsset {
  id: string
  name: string
  size: number
  dataUrl: string
}

export interface PrototypeCase {
  id: string
  agent: string
  tag: string
  title: string
  value: string
  /** 案例简介：一句话说明案例做了什么。 */
  intro?: string
  /** 已做同款人数，用于详情页「N 人做同款」。 */
  cloneCount?: number
  /** 历史数据保留；新案例不再要求选择所属部门。 */
  dept?: string
  user: string
  prompt: string
  /** 案例分类：与日常办公首页快捷提示词分类一致，仅耶虎的案例使用。 */
  category?: string
  /** 未收录提示词的案例改用做法说明。 */
  approach?: string
  /** 案例库推荐级别：精选 / 普通。 */
  level?: string
  /** 案例库推荐位：首页主推 / 本周推荐 / 今日必看。 */
  slots?: string[]
  /** 历史数据在没有上传图片时继续使用内置图形。 */
  art?: CaseArtKind
  subcategory?: string
  image?: PrototypeCaseAsset
  artifacts?: PrototypeCaseAsset[]
}

const caseTemplatesStoreKey = 'tianma.prototype.case-templates.v4'

function readStoredCases(): PrototypeCase[] | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(caseTemplatesStoreKey) ?? 'null')
    if (Array.isArray(saved) && saved.every(item => item && typeof item.id === 'string' && typeof item.title === 'string')) return saved as PrototypeCase[]
  } catch {
    // 本地缓存不可用时回退到内置案例
  }
  return null
}

export const prototypeCases = reactive<PrototypeCase[]>(readStoredCases() ?? caseLibrarySeeds.map(item => ({ ...item })))

export function persistCaseTemplates() {
  try {
    localStorage.setItem(caseTemplatesStoreKey, JSON.stringify(prototypeCases))
  } catch {
    // 存储不可用时仅保留内存态
  }
}

export function addCaseTemplate(input: Omit<PrototypeCase, 'id'>): PrototypeCase {
  const item: PrototypeCase = { ...input, id: `case-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}` }
  prototypeCases.unshift(item)
  persistCaseTemplates()
  return item
}

export function updateCaseTemplate(id: string, patch: Omit<PrototypeCase, 'id'>) {
  const index = prototypeCases.findIndex(item => item.id === id)
  if (index < 0) return
  prototypeCases.splice(index, 1, { ...patch, id })
  persistCaseTemplates()
}

export function removeCaseTemplate(id: string) {
  const index = prototypeCases.findIndex(item => item.id === id)
  if (index < 0) return
  prototypeCases.splice(index, 1)
  persistCaseTemplates()
}

export function incrementCaseClone(id: string) {
  const item = prototypeCases.find(entry => entry.id === id)
  if (!item) return
  item.cloneCount = (item.cloneCount ?? 0) + 1
  persistCaseTemplates()
}

export function countDailyCasesByCategory(category: string) {
  return prototypeCases.filter(item => isDailyCase(item) && item.category === category).length
}

/** 分类改名：只改写耶虎（日常办公）案例，专家案例沿用各自的历史分类名。 */
export function renameCaseCategory(from: string, to: string) {
  let changed = 0
  for (const item of prototypeCases) {
    if (isDailyCase(item) && item.category === from) {
      item.category = to
      changed += 1
    }
  }
  if (changed) persistCaseTemplates()
  return changed
}

/** 删除分类：连带移除该分类下的耶虎案例，返回删除条数。 */
export function removeCasesByCategory(category: string) {
  const removed = countDailyCasesByCategory(category)
  if (!removed) return 0
  const kept = prototypeCases.filter(item => !(isDailyCase(item) && item.category === category))
  prototypeCases.splice(0, prototypeCases.length, ...kept)
  persistCaseTemplates()
  return removed
}

const slotOrder = ['首页主推', '本周推荐', '今日必看']

function slotRank(item: PrototypeCase) {
  const index = slotOrder.findIndex(slot => item.slots?.includes(slot))
  return index < 0 ? slotOrder.length : index
}

export function isDailyCase(item: PrototypeCase) {
  return item.agent === '耶虎' || item.agent === '日常办公' || item.agent === '耶虎 / 日常办公'
}

/** 首页案例行：只取耶虎（日常办公）案例；给出分类时取该分类，无匹配则为空。 */
export function getDailyCases(category?: string): PrototypeCase[] {
  const ranked = [...prototypeCases]
    .filter(isDailyCase)
    .sort((a, b) => slotRank(a) - slotRank(b) || (b.cloneCount ?? 0) - (a.cloneCount ?? 0))
  if (category) return ranked.filter(item => item.category === category)
  return ranked.filter(item => (item.slots?.length ?? 0) > 0)
}
