import { reactive } from 'vue'
import { quickPromptGroupOptions } from './dailyQuickPromptStore'

/** 分类名上限，设置页行内新建、行内改名与弹窗内新建共用。 */
export const categoryNameMaxLength = 8

const categoryStoreKey = 'tianma.prototype.quick-prompt-categories.v2'
const legacyCategoryStoreKey = 'tianma.prototype.quick-prompt-categories.v1'

type CategoryReject = 'empty' | 'too-long' | 'duplicate' | 'unknown' | 'last-one'
export interface CategoryMutationResult {
  ok: boolean
  name: string
  reason?: CategoryReject
}

const defaultCategories: string[] = [...quickPromptGroupOptions]

function toNames(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((item): item is string => typeof item === 'string' && Boolean(item.trim())))]
}

function readStoredState(): { categories: string[]; aliases: Record<string, string> } {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(categoryStoreKey) ?? 'null')
    if (saved && typeof saved === 'object' && Array.isArray((saved as { categories?: unknown }).categories)) {
      const record = saved as { categories: unknown; aliases?: unknown }
      const categories = toNames(record.categories)
      if (categories.length) {
        const rawAliases = record.aliases
        const aliases: Record<string, string> = {}
        if (rawAliases && typeof rawAliases === 'object' && !Array.isArray(rawAliases)) {
          for (const [name, target] of Object.entries(rawAliases as Record<string, unknown>)) {
            if (typeof target === 'string') aliases[name] = target
          }
        }
        return { categories, aliases }
      }
    }
    // 旧版本只持久化自建分类，并进默认分类后升级；此时内置分类还没有被改过名。
    const legacy: unknown = JSON.parse(localStorage.getItem(legacyCategoryStoreKey) ?? 'null')
    const custom = toNames(legacy).filter(name => !defaultCategories.includes(name))
    return { categories: [...defaultCategories, ...custom], aliases: {} }
  } catch {
    // 本地缓存不可用时回退到默认分类
    return { categories: [...defaultCategories], aliases: {} }
  }
}

const initialState = readStoredState()

/** 快捷提示词与案例共用的分类：可整体新建、改名、删除。 */
export const quickPromptCategories = reactive<string[]>(initialState.categories)

/**
 * 历史分类名 → 现分类名；空串表示该分类已被删除。
 * 存量数据（其他智能体已保存的提示词配置、案例）仍写着旧名，读取时靠它归位，
 * 否则 syncCategories 会把改名前的旧名当新分类补建出来。
 */
const categoryAliases: Record<string, string> = initialState.aliases

function persistCategories() {
  try {
    localStorage.setItem(categoryStoreKey, JSON.stringify({ categories: [...quickPromptCategories], aliases: categoryAliases }))
  } catch {
    // 存储不可用时仅保留内存态
  }
}

/** 把可能过期的分类名解析成现存分类名；没有改名记录时原样返回。 */
export function resolveQuickPromptCategory(raw: string): string {
  let current = raw
  const seen = new Set<string>()
  while (Object.prototype.hasOwnProperty.call(categoryAliases, current) && !seen.has(current)) {
    seen.add(current)
    const target = categoryAliases[current]
    // 已删除分类的引用归入第一个现存分类。
    if (!target) return quickPromptCategories[0] ?? raw
    current = target
  }
  return current
}

/** 存量数据用的分类落点：先解析改名与删除，再补建缺失分类；返回最终分类名。 */
export function ensureQuickPromptCategory(raw: string) {
  const name = resolveQuickPromptCategory(raw.trim())
  if (!name || quickPromptCategories.includes(name)) return name
  quickPromptCategories.push(name)
  persistCategories()
  return name
}

/** 用户显式新建分类：按输入的原名创建，允许复用被删除分类的名字。 */
export function createQuickPromptCategory(raw: string): CategoryMutationResult {
  const name = raw.trim()
  if (!name) return { ok: false, name: '', reason: 'empty' }
  if (name.length > categoryNameMaxLength) return { ok: false, name: '', reason: 'too-long' }
  delete categoryAliases[name]
  if (quickPromptCategories.includes(name)) return { ok: true, name }
  quickPromptCategories.push(name)
  persistCategories()
  return { ok: true, name }
}

export function renameQuickPromptCategory(from: string, rawTo: string): CategoryMutationResult {
  const name = rawTo.trim()
  if (!name) return { ok: false, name: '', reason: 'empty' }
  if (name.length > categoryNameMaxLength) return { ok: false, name: '', reason: 'too-long' }
  if (!quickPromptCategories.includes(from)) return { ok: false, name: from, reason: 'unknown' }
  if (name === from) return { ok: true, name }
  if (quickPromptCategories.includes(name)) return { ok: false, name: '', reason: 'duplicate' }
  quickPromptCategories.splice(quickPromptCategories.indexOf(from), 1, name)
  for (const [key, value] of Object.entries(categoryAliases)) {
    if (value === from) categoryAliases[key] = name
  }
  categoryAliases[from] = name
  delete categoryAliases[name]
  persistCategories()
  return { ok: true, name }
}

/** 删除分类本身；分类下的内容由调用方连带清理，历史引用解析到剩余第一个分类。 */
export function deleteQuickPromptCategory(name: string): { ok: boolean; successor: string; reason?: CategoryReject } {
  if (!quickPromptCategories.includes(name)) return { ok: false, successor: name, reason: 'unknown' }
  if (quickPromptCategories.length <= 1) return { ok: false, successor: name, reason: 'last-one' }
  quickPromptCategories.splice(quickPromptCategories.indexOf(name), 1)
  const successor = quickPromptCategories[0]
  for (const [key, value] of Object.entries(categoryAliases)) {
    if (value === name) categoryAliases[key] = ''
  }
  categoryAliases[name] = ''
  persistCategories()
  return { ok: true, successor }
}
