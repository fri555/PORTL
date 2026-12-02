import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import DouyinHotVideo from '../DouyinHotVideo.vue'
import {
  buildFashionAssetRequest,
  normalizeDouyinQueryForm,
  type DouyinQueryForm,
} from '../douyin-hot-video-query'

const SEED_KEY = 'tianma-douyin-demo-seed-v2'
const TASK_KEY = 'tianma-douyin-prototype-v1'

interface StoredSeed {
  version: number
  items: Array<{
    id: string
    name: string
    status: string
    form: DouyinQueryForm
    query: unknown
  }>
  deletedIds: string[]
}

function readSeed(): StoredSeed {
  return JSON.parse(localStorage.getItem(SEED_KEY) ?? '{}') as StoredSeed
}

describe('DouyinHotVideo versioned demo seed', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('seeds six viewable business queries with normalized forms and built requests only', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = mount(DouyinHotVideo)
    const seed = readSeed()

    expect(seed.version).toBe(2)
    expect(seed.items).toHaveLength(6)
    expect(new Set(seed.items.map((item) => item.id)).size).toBe(6)
    expect(new Set(seed.items.map((item) => item.status))).toEqual(
      new Set(['saved', 'QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED']),
    )
    expect(wrapper.findAll('[data-testid="douyin-task-card"]')).toHaveLength(6)
    expect(localStorage.getItem(TASK_KEY)).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()

    for (const item of seed.items) {
      expect(item.form).toEqual(normalizeDouyinQueryForm(item.form))
      expect(item.query).toEqual(
        buildFashionAssetRequest(item.form, { text: item.form.text, image: item.form.image }),
      )
      expect(item.form.text).toMatch(/羽绒服|徒步鞋|卫衣/)
    }

    await wrapper.get('[data-testid="douyin-task-open"]').trigger('click')
    expect(wrapper.get('[data-testid="query-summary"]').text()).toContain('羽绒服')
    expect(wrapper.findAll('[data-testid="douyin-result-card"]')).toHaveLength(0)
    expect(fetchMock).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('is idempotent across remounts without duplicating or rewriting demo IDs', () => {
    const first = mount(DouyinHotVideo)
    const snapshot = localStorage.getItem(SEED_KEY)
    first.unmount()

    const second = mount(DouyinHotVideo)
    expect(localStorage.getItem(SEED_KEY)).toBe(snapshot)
    expect(second.findAll('[data-testid="douyin-task-card"]')).toHaveLength(6)
    expect(new Set(readSeed().items.map((item) => item.id)).size).toBe(6)
    second.unmount()
  })

  it('upgrades by adding only missing IDs while preserving edits and deleted IDs', () => {
    const initial = mount(DouyinHotVideo)
    const existing = { ...readSeed().items[0], name: '用户修改过的演示名称' }
    initial.unmount()
    localStorage.setItem(
      SEED_KEY,
      JSON.stringify({
        version: 1,
        items: [existing],
        deletedIds: ['demo-hoodie-succeeded'],
      }),
    )

    const wrapper = mount(DouyinHotVideo)
    const upgraded = readSeed()
    expect(upgraded.version).toBe(2)
    expect(upgraded.items).toHaveLength(5)
    expect(upgraded.items.find((item) => item.id === existing.id)?.name).toBe(
      '用户修改过的演示名称',
    )
    expect(upgraded.items.some((item) => item.id === 'demo-hoodie-succeeded')).toBe(false)
    expect(upgraded.deletedIds).toContain('demo-hoodie-succeeded')
    expect(new Set(upgraded.items.map((item) => item.id)).size).toBe(upgraded.items.length)
    expect(wrapper.findAll('[data-testid="douyin-task-card"]')).toHaveLength(5)
    wrapper.unmount()
  })

  it('does not restore a deleted demo after remount or a later catalog upgrade', async () => {
    const first = mount(DouyinHotVideo)
    await first.get('[data-testid="douyin-task-delete"]').trigger('click')
    await first.get('[data-testid="douyin-confirm-delete"]').trigger('click')
    expect(first.findAll('[data-testid="douyin-task-card"]')).toHaveLength(5)
    expect(readSeed().deletedIds).toContain('demo-down-jacket-saved')
    first.unmount()

    const seed = readSeed()
    localStorage.setItem(
      SEED_KEY,
      JSON.stringify({ ...seed, version: 1, items: [...seed.items, seed.items[0]] }),
    )
    const second = mount(DouyinHotVideo)
    expect(second.text()).not.toContain('羽绒服·轻暖通勤爆款查询')
    expect(second.findAll('[data-testid="douyin-task-card"]')).toHaveLength(5)
    expect(readSeed().deletedIds).toContain('demo-down-jacket-saved')
    second.unmount()
  })
})
