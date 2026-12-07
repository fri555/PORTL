import { beforeEach, describe, expect, it, vi } from 'vitest'

const PROMPT_KEY = 'tianma.prototype.daily-quick-prompts.v1'
const CASE_KEY = 'tianma.prototype.case-templates.v4'

describe('分类改名与删除的内容级联', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.resetModules()
  })

  it('首页快捷提示词来自共享列表并持久化', async () => {
    const { dailyQuickPrompts, removeDailyQuickPrompt } = await import('../dailyQuickPromptListStore')
    const seedLength = dailyQuickPrompts.length
    expect(dailyQuickPrompts.filter(item => item.group === '协同办公').length).toBeGreaterThan(0)
    removeDailyQuickPrompt(dailyQuickPrompts[0]!.id)
    expect(dailyQuickPrompts).toHaveLength(seedLength - 1)
    expect(JSON.parse(localStorage.getItem(PROMPT_KEY) ?? '[]')).toHaveLength(seedLength - 1)
  })

  it('改名把该分类下的提示词整批换名', async () => {
    const { renameDailyQuickPromptGroup, dailyQuickPrompts } = await import('../dailyQuickPromptListStore')
    renameDailyQuickPromptGroup('协同办公', '日常协同')
    expect(dailyQuickPrompts.some(item => item.group === '协同办公')).toBe(false)
    expect(dailyQuickPrompts.filter(item => item.group === '日常协同').length).toBeGreaterThan(0)
  })

  it('删除分类把该分类下的提示词连带移除', async () => {
    const { removeDailyQuickPromptsByGroup, dailyQuickPrompts } = await import('../dailyQuickPromptListStore')
    const before = dailyQuickPrompts.length
    const removed = removeDailyQuickPromptsByGroup('PPT制作')
    expect(removed).toBeGreaterThan(0)
    expect(dailyQuickPrompts).toHaveLength(before - removed)
    expect(dailyQuickPrompts.some(item => item.group === 'PPT制作')).toBe(false)
  })

  it('改名把耶虎案例的分类整批换名并落库', async () => {
    const { renameCaseCategory, prototypeCases, isDailyCase } = await import('../casePrototypeStore')
    renameCaseCategory('协同办公', '日常协同')
    expect(prototypeCases.some(item => isDailyCase(item) && item.category === '协同办公')).toBe(false)
    expect(prototypeCases.some(item => isDailyCase(item) && item.category === '日常协同')).toBe(true)
    expect(JSON.parse(localStorage.getItem(CASE_KEY) ?? '[]')).toEqual([...prototypeCases])
  })

  it('删除分类只连带移除该分类下的耶虎案例，不动专家案例', async () => {
    const { removeCasesByCategory, prototypeCases, isDailyCase } = await import('../casePrototypeStore')
    const expertBefore = prototypeCases.filter(item => !isDailyCase(item)).length
    const removed = removeCasesByCategory('PPT制作')
    expect(removed).toBeGreaterThan(0)
    expect(prototypeCases.some(item => isDailyCase(item) && item.category === 'PPT制作')).toBe(false)
    expect(prototypeCases.filter(item => !isDailyCase(item))).toHaveLength(expertBefore)
  })
})
