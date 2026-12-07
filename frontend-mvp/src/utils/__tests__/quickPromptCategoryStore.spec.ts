import { beforeEach, describe, expect, it, vi } from 'vitest'

const CATEGORY_KEY = 'tianma.prototype.quick-prompt-categories.v2'
const LEGACY_CATEGORY_KEY = 'tianma.prototype.quick-prompt-categories.v1'

type CategoryStore = typeof import('../quickPromptCategoryStore')

async function loadStore(): Promise<CategoryStore> {
  vi.resetModules()
  return import('../quickPromptCategoryStore')
}

async function loadStoreWithStorage(stored: Record<string, string>) {
  localStorage.clear()
  for (const [key, value] of Object.entries(stored)) localStorage.setItem(key, value)
  return loadStore()
}

describe('快捷提示词与案例共享分类', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('默认提供 6 个分类，且整体（含内置）写入持久化', async () => {
    const store = await loadStore()
    expect([...store.quickPromptCategories]).toEqual(['协同办公', '数据分析', '内容创作', 'PPT制作', '选品找货', '知识检索'])
    store.renameQuickPromptCategory('协同办公', '日常协同')
    expect(JSON.parse(localStorage.getItem(CATEGORY_KEY) ?? '{}').categories).toContain('日常协同')
  })

  it('首次读取把旧版仅存自建的缓存并进默认分类', async () => {
    const store = await loadStoreWithStorage({ [LEGACY_CATEGORY_KEY]: JSON.stringify(['门店运营', '协同办公']) })
    expect([...store.quickPromptCategories]).toEqual(['协同办公', '数据分析', '内容创作', 'PPT制作', '选品找货', '知识检索', '门店运营'])
  })

  it('改名就地替换且保持顺序', async () => {
    const store = await loadStore()
    expect(store.renameQuickPromptCategory('数据分析', '经营分析')).toEqual({ ok: true, name: '经营分析' })
    expect([...store.quickPromptCategories]).toEqual(['协同办公', '经营分析', '内容创作', 'PPT制作', '选品找货', '知识检索'])
  })

  it('改名后旧名引用解析到新名，且不会被补建复活', async () => {
    const store = await loadStore()
    store.renameQuickPromptCategory('数据分析', '经营分析')
    expect(store.resolveQuickPromptCategory('数据分析')).toBe('经营分析')
    expect(store.ensureQuickPromptCategory('数据分析')).toBe('经营分析')
    expect(store.quickPromptCategories).not.toContain('数据分析')
  })

  it('连续改名时别名链指向最终名称', async () => {
    const store = await loadStore()
    store.renameQuickPromptCategory('数据分析', '经营分析')
    store.renameQuickPromptCategory('经营分析', '复盘分析')
    expect(store.resolveQuickPromptCategory('数据分析')).toBe('复盘分析')
    expect(store.resolveQuickPromptCategory('经营分析')).toBe('复盘分析')
  })

  it('改名为空、超长或撞已有分类时拒绝且不改动列表', async () => {
    const store = await loadStore()
    const before = [...store.quickPromptCategories]
    expect(store.renameQuickPromptCategory('数据分析', '  ').reason).toBe('empty')
    expect(store.renameQuickPromptCategory('数据分析', '一二三四五六七八九').reason).toBe('too-long')
    expect(store.renameQuickPromptCategory('数据分析', '内容创作').reason).toBe('duplicate')
    expect([...store.quickPromptCategories]).toEqual(before)
  })

  it('删除分类后返回后继分类，旧名引用不再复活', async () => {
    const store = await loadStore()
    const result = store.deleteQuickPromptCategory('数据分析')
    expect(result).toEqual({ ok: true, successor: '协同办公' })
    expect(store.quickPromptCategories).not.toContain('数据分析')
    expect(store.resolveQuickPromptCategory('数据分析')).toBe('协同办公')
    expect(store.ensureQuickPromptCategory('数据分析')).toBe('协同办公')
  })

  it('删除当前唯一的分类被拒绝', async () => {
    const store = await loadStore()
    for (const name of [...store.quickPromptCategories]) store.deleteQuickPromptCategory(name)
    expect(store.quickPromptCategories).toHaveLength(1)
    expect(store.deleteQuickPromptCategory(store.quickPromptCategories[0]!).reason).toBe('last-one')
  })

  it('新建分类仍然追加并持久化', async () => {
    const store = await loadStore()
    expect(store.ensureQuickPromptCategory('直播复盘')).toBe('直播复盘')
    expect(store.quickPromptCategories.at(-1)).toBe('直播复盘')
    expect(JSON.parse(localStorage.getItem(CATEGORY_KEY) ?? '{}').categories).toContain('直播复盘')
  })
})
