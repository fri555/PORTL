import { reactive } from 'vue'
import { quickPromptGroupOptions } from './dailyQuickPromptStore'

/** 分类名上限，设置页行内新建与弹窗内新建共用。 */
export const categoryNameMaxLength = 8

const customCategoryStoreKey = 'tianma.prototype.quick-prompt-categories.v1'

function isBuiltInCategory(name: string) {
  return (quickPromptGroupOptions as readonly string[]).includes(name)
}

function readStoredCategories(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(customCategoryStoreKey) ?? 'null')
    if (Array.isArray(saved)) return saved.filter((item): item is string => typeof item === 'string' && Boolean(item.trim()))
  } catch {
    // 本地缓存不可用时仅保留固定分类
  }
  return []
}

/** 快捷提示词与案例共用的分类：固定分类 + 管理员自建分类。 */
export const quickPromptCategories = reactive<string[]>([
  ...quickPromptGroupOptions,
  ...readStoredCategories().filter(name => !isBuiltInCategory(name)),
])

function persistCustomCategories() {
  try {
    localStorage.setItem(customCategoryStoreKey, JSON.stringify(quickPromptCategories.filter(name => !isBuiltInCategory(name))))
  } catch {
    // 存储不可用时仅保留内存态
  }
}

/** 分类已存在则直接复用，不存在则追加并持久化；返回最终分类名。 */
export function ensureQuickPromptCategory(name: string) {
  if (!name || quickPromptCategories.includes(name)) return name
  quickPromptCategories.push(name)
  persistCustomCategories()
  return name
}
