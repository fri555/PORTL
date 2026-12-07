import { reactive } from 'vue'
import { defaultDailyQuickPrompts, type DailyQuickPrompt } from './dailyQuickPromptStore'

const dailyQuickPromptStoreKey = 'tianma.prototype.daily-quick-prompts.v1'

function isPrompt(value: unknown): value is DailyQuickPrompt {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<DailyQuickPrompt>
  return typeof item.id === 'string' && typeof item.name === 'string' && typeof item.group === 'string' && typeof item.body === 'string'
}

function readStoredPrompts(): DailyQuickPrompt[] | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(dailyQuickPromptStoreKey) ?? 'null')
    if (Array.isArray(saved) && saved.every(isPrompt)) return saved as DailyQuickPrompt[]
  } catch {
    // 本地缓存不可用时回退到内置提示词
  }
  return null
}

/**
 * 日常办公快捷提示词的唯一列表：设置页与首页共用同一份，
 * 分类改名或删除需要就地改写它的 group，因此必须共享并持久化。
 */
export const dailyQuickPrompts = reactive<DailyQuickPrompt[]>(readStoredPrompts() ?? defaultDailyQuickPrompts.map(item => ({ ...item })))

export function persistDailyQuickPrompts() {
  try {
    localStorage.setItem(dailyQuickPromptStoreKey, JSON.stringify(dailyQuickPrompts))
  } catch {
    // 存储不可用时仅保留内存态
  }
}

export function addDailyQuickPrompt(item: DailyQuickPrompt) {
  dailyQuickPrompts.push(item)
  persistDailyQuickPrompts()
}

export function updateDailyQuickPrompt(item: DailyQuickPrompt) {
  const index = dailyQuickPrompts.findIndex(entry => entry.id === item.id)
  if (index < 0) return
  dailyQuickPrompts.splice(index, 1, item)
  persistDailyQuickPrompts()
}

export function removeDailyQuickPrompt(id: string) {
  const index = dailyQuickPrompts.findIndex(entry => entry.id === id)
  if (index < 0) return
  dailyQuickPrompts.splice(index, 1)
  persistDailyQuickPrompts()
}

export function countDailyQuickPromptsByGroup(group: string) {
  return dailyQuickPrompts.filter(item => item.group === group).length
}

export function renameDailyQuickPromptGroup(from: string, to: string) {
  let changed = 0
  for (const item of dailyQuickPrompts) {
    if (item.group === from) {
      item.group = to
      changed += 1
    }
  }
  if (changed) persistDailyQuickPrompts()
  return changed
}

export function removeDailyQuickPromptsByGroup(group: string) {
  const removed = countDailyQuickPromptsByGroup(group)
  if (!removed) return 0
  dailyQuickPrompts.splice(0, dailyQuickPrompts.length, ...dailyQuickPrompts.filter(item => item.group !== group))
  persistDailyQuickPrompts()
  return removed
}
