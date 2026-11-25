import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import DateRangeFilter from '../DateRangeFilter.vue'
import { EMPTY_CUSTOM_RANGE, type CustomRange } from '@/utils/dateRange'

// 固定当前时间为 2026-11-18（周三）正午，避免时区影响
const FIXED_NOW = new Date('2026-11-18T12:00:00')
const TODAY_RANGE: CustomRange = { start: '2026-11-18', end: '2026-11-18' }
const YESTERDAY_RANGE: CustomRange = { start: '2026-11-17', end: '2026-11-17' }
const WEEK_RANGE: CustomRange = { start: '2026-11-12', end: '2026-11-18' }

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(FIXED_NOW)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('DateRangeFilter 交互语义', () => {
  // ── 1. 点击快捷卡片 → 回填对应起止日期 ──────────────────────────────────
  it('点击「今日」卡片 → emit 今日区间', async () => {
    const wrapper = mount(DateRangeFilter, {
      props: { modelValue: { ...EMPTY_CUSTOM_RANGE } },
    })
    await wrapper.find('[data-testid="date-preset"][data-preset="today"]').trigger('click')
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([TODAY_RANGE])
  })

  it('点击「昨日」卡片 → emit 昨日区间', async () => {
    const wrapper = mount(DateRangeFilter, {
      props: { modelValue: { ...EMPTY_CUSTOM_RANGE } },
    })
    await wrapper.find('[data-testid="date-preset"][data-preset="yesterday"]').trigger('click')
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([YESTERDAY_RANGE])
  })

  it('点击「近一周」卡片 → emit 近一周区间', async () => {
    const wrapper = mount(DateRangeFilter, {
      props: { modelValue: { ...EMPTY_CUSTOM_RANGE } },
    })
    await wrapper.find('[data-testid="date-preset"][data-preset="week"]').trigger('click')
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([WEEK_RANGE])
  })

  // ── 2. 点击当前已选中的卡片 → 取消回空 ──────────────────────────────────
  it('「今日」已选中时再次点击 → emit 空区间', async () => {
    const wrapper = mount(DateRangeFilter, {
      props: { modelValue: { ...TODAY_RANGE } },
    })
    // 今日卡片 aria-pressed 应为 true
    const todayCard = wrapper.find('[data-testid="date-preset"][data-preset="today"]')
    expect(todayCard.attributes('aria-pressed')).toBe('true')
    await todayCard.trigger('click')
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([{ start: '', end: '' }])
  })

  // ── 3. 手动改日历后，卡片高亮自动消失（presetOf 派生）──────────────────
  it('日历选择自定义区间后，原「今日」卡片 aria-pressed 变为 false', async () => {
    const wrapper = mount(DateRangeFilter, {
      props: { modelValue: { ...TODAY_RANGE } },
    })

    // 触发按钮打开日历面板
    await wrapper.find('[data-testid="date-range-trigger"]').trigger('click')
    await flushPromises()

    // 日历面板内存在 calendar-day 节点
    const calendar = wrapper.find('[data-testid="date-range-calendar"]')
    expect(calendar.exists()).toBe(true)

    // 点击一个不在任何预设范围内的日期（2026-11-20），重新选择起点
    const day20 = wrapper.find('[data-testid="calendar-day"][data-date="2026-11-20"]')
    expect(day20.exists()).toBe(true)
    await day20.trigger('click')

    // 取最后一次 emit 的值（日历点击会 emit）
    const emits = wrapper.emitted('update:modelValue')
    const lastEmit = emits?.at(-1)?.[0] as CustomRange
    // 新值应该是只有 start 的不完整区间（重新开始选择）
    expect(lastEmit.start).toBe('2026-11-20')
    expect(lastEmit.end).toBe('')

    // 模拟父组件同步 props
    await wrapper.setProps({ modelValue: lastEmit })

    // 「今日」卡片不再是激活态
    const todayCard = wrapper.find('[data-testid="date-preset"][data-preset="today"]')
    expect(todayCard.attributes('aria-pressed')).toBe('false')
  })

  // ── 4. 点击「全部」卡片 → 清空 ─────────────────────────────────────────
  it('点击「全部」卡片 → emit 空区间', async () => {
    const wrapper = mount(DateRangeFilter, {
      props: { modelValue: { ...TODAY_RANGE } },
    })
    await wrapper.find('[data-testid="date-preset"][data-preset="all"]').trigger('click')
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual([{ start: '', end: '' }])
  })

  it('「全部」卡片在空区间时 aria-pressed=true', () => {
    const wrapper = mount(DateRangeFilter, {
      props: { modelValue: { ...EMPTY_CUSTOM_RANGE } },
    })
    const allCard = wrapper.find('[data-testid="date-preset"][data-preset="all"]')
    expect(allCard.attributes('aria-pressed')).toBe('true')
  })
})

describe('DateRangeFilter 触发按钮文案', () => {
  it('空区间时按钮文案为「全部时间」', () => {
    const wrapper = mount(DateRangeFilter, {
      props: { modelValue: { ...EMPTY_CUSTOM_RANGE } },
    })
    expect(wrapper.find('[data-testid="date-range-trigger"]').text()).toBe('全部时间')
  })

  it('今日区间时按钮文案包含「今日」', () => {
    const wrapper = mount(DateRangeFilter, {
      props: { modelValue: { ...TODAY_RANGE } },
    })
    expect(wrapper.find('[data-testid="date-range-trigger"]').text()).toContain('今日')
  })
})

describe('DateRangeFilter 状态提示', () => {
  it('[role="status"] 包含「当前已应用：」文案', () => {
    const wrapper = mount(DateRangeFilter, {
      props: { modelValue: { ...EMPTY_CUSTOM_RANGE } },
    })
    const status = wrapper.find('[role="status"]')
    expect(status.exists()).toBe(true)
    expect(status.text()).toContain('当前已应用：')
  })
})

describe('DateRangeFilter 守门断言', () => {
  it('DOM 中不存在 .el-date-editor 元素', () => {
    const wrapper = mount(DateRangeFilter, {
      props: { modelValue: { ...EMPTY_CUSTOM_RANGE } },
    })
    expect(wrapper.find('.el-date-editor').exists()).toBe(false)
  })

  it('DOM 中不存在 select[aria-label="日期范围"] 原生下拉', () => {
    const wrapper = mount(DateRangeFilter, {
      props: { modelValue: { ...EMPTY_CUSTOM_RANGE } },
    })
    expect(wrapper.find('select[aria-label="日期范围"]').exists()).toBe(false)
  })

  it('打开日历面板后，DOM 中依然不存在 .el-date-editor', async () => {
    const wrapper = mount(DateRangeFilter, {
      props: { modelValue: { ...EMPTY_CUSTOM_RANGE } },
    })
    await wrapper.find('[data-testid="date-range-trigger"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('.el-date-editor').exists()).toBe(false)
    expect(wrapper.find('select[aria-label="日期范围"]').exists()).toBe(false)
  })
})

describe('DateRangeFilter variant', () => {
  it('variant=compact 时根元素含 variant-compact 类', () => {
    const wrapper = mount(DateRangeFilter, {
      props: { modelValue: { ...EMPTY_CUSTOM_RANGE }, variant: 'compact' },
    })
    expect(wrapper.classes()).toContain('variant-compact')
  })
})

describe('DateRangeFilter 交换状态机（R1：跨面板重挂载）', () => {
  // 日历处于 v-if="open"，每次开合重新挂载。旧实现依赖内部 anchor，重挂载会复位 →
  // 产出 end < start 非法区间。新实现由 modelValue 派生交换判据，必须仍产出 {start:B, end:A}。
  it('开面板→点 A→关→再开→点更早的 B → emit {start:B, end:A}', async () => {
    const wrapper = mount(DateRangeFilter, {
      props: { modelValue: { ...EMPTY_CUSTOM_RANGE } },
    })

    // 打开面板，点起点 A = 2026-11-20
    await wrapper.find('[data-testid="date-range-trigger"]').trigger('click')
    await flushPromises()
    await wrapper.find('[data-testid="calendar-day"][data-date="2026-11-20"]').trigger('click')
    const half = wrapper.emitted('update:modelValue')!.at(-1)![0] as CustomRange
    expect(half).toEqual({ start: '2026-11-20', end: '' })
    await wrapper.setProps({ modelValue: half })

    // 关闭 → 重新打开（日历重新挂载，内部状态复位）
    await wrapper.find('[data-testid="date-range-trigger"]').trigger('click')
    await flushPromises()
    await wrapper.find('[data-testid="date-range-trigger"]').trigger('click')
    await flushPromises()

    // 点更早的 B = 2026-11-10 → 应交换为 {start:B, end:A}
    await wrapper.find('[data-testid="calendar-day"][data-date="2026-11-10"]').trigger('click')
    const swapped = wrapper.emitted('update:modelValue')!.at(-1)![0] as CustomRange
    expect(swapped).toEqual({ start: '2026-11-10', end: '2026-11-20' })
  })
})

describe('DateRangeFilter 卡片回填可见性（R5）', () => {
  it('点「近一周」后面板仍在 DOM 内，且起止日期写入日历', async () => {
    const wrapper = mount(DateRangeFilter, {
      props: { modelValue: { ...EMPTY_CUSTOM_RANGE } },
    })
    await wrapper.find('[data-testid="date-range-trigger"]').trigger('click')
    await flushPromises()

    await wrapper.find('[data-testid="date-preset"][data-preset="week"]').trigger('click')
    await flushPromises()

    // 面板保持展开（不被收起）
    expect(wrapper.find('[data-testid="date-range-calendar"]').exists()).toBe(true)
    const emitted = wrapper.emitted('update:modelValue')!.at(-1)![0] as CustomRange
    expect(emitted).toEqual(WEEK_RANGE)
    await wrapper.setProps({ modelValue: emitted })
    await flushPromises()

    // 起止日期落在日历上（aria-rangeStart / aria-rangeEnd）
    const startCell = wrapper.find('[data-testid="calendar-day"][data-date="2026-11-12"]')
    expect(startCell.attributes('aria-rangestart')).toBe('true')
    const endCell = wrapper.find('[data-testid="calendar-day"][data-date="2026-11-18"]')
    expect(endCell.attributes('aria-rangeend')).toBe('true')
  })

  it('再点同一张「近一周」卡片 → 区间清空且脱卡', async () => {
    const wrapper = mount(DateRangeFilter, {
      props: { modelValue: { ...WEEK_RANGE } },
    })
    // 当前处于 week 高亮
    expect(wrapper.find('[data-testid="date-preset"][data-preset="week"]').attributes('aria-pressed')).toBe('true')
    await wrapper.find('[data-testid="date-preset"][data-preset="week"]').trigger('click')
    const emitted = wrapper.emitted('update:modelValue')!.at(-1)![0] as CustomRange
    expect(emitted).toEqual({ start: '', end: '' })
    await wrapper.setProps({ modelValue: { start: '', end: '' } })
    expect(wrapper.find('[data-testid="date-preset"][data-preset="week"]').attributes('aria-pressed')).toBe('false')
  })

  it('手改日历日期→卡片高亮自动消失（脱卡）', async () => {
    const wrapper = mount(DateRangeFilter, {
      props: { modelValue: { ...WEEK_RANGE } },
    })
    await wrapper.find('[data-testid="date-range-trigger"]').trigger('click')
    await flushPromises()
    // 周预设态下手动重新开始选择一个不在任何预设内的日期
    await wrapper.find('[data-testid="calendar-day"][data-date="2026-11-25"]').trigger('click')
    const emitted = wrapper.emitted('update:modelValue')!.at(-1)![0] as CustomRange
    expect(emitted).toEqual({ start: '2026-11-25', end: '' })
    await wrapper.setProps({ modelValue: emitted })
    // 近一周卡片高亮自动消失
    expect(wrapper.find('[data-testid="date-preset"][data-preset="week"]').attributes('aria-pressed')).toBe('false')
  })
})

describe('DateRangeFilter initialMonth 接线（R8）', () => {
  it('已有 6 月区间时，打开面板首屏即为 6 月（无需先翻月）', async () => {
    const june: CustomRange = { start: '2026-06-10', end: '2026-06-20' }
    const wrapper = mount(DateRangeFilter, { props: { modelValue: { ...june } } })
    await wrapper.find('[data-testid="date-range-trigger"]').trigger('click')
    await flushPromises()
    const label = wrapper.find('.cal-month-label').text()
    expect(label).toContain('2026')
    expect(label).toContain('6 月')
  })
})

describe('DateRangeFilter presets prop 覆盖（R9）', () => {
  it('传入 ["all", "week"] 时只渲染 2 张卡', () => {
    const wrapper = mount(DateRangeFilter, {
      props: { modelValue: { ...EMPTY_CUSTOM_RANGE }, presets: ['all', 'week'] },
    })
    const cards = wrapper.findAll('[data-testid="date-preset"]')
    expect(cards).toHaveLength(2)
    expect(cards.map(c => c.attributes('data-preset'))).toEqual(['all', 'week'])
  })

  it('不传 presets 时默认渲染 5 张卡（DATE_PRESET_ORDER）', () => {
    const wrapper = mount(DateRangeFilter, {
      props: { modelValue: { ...EMPTY_CUSTOM_RANGE } },
    })
    expect(wrapper.findAll('[data-testid="date-preset"]')).toHaveLength(5)
  })
})

describe('DateRangeFilter 无障碍语义守护', () => {
  // 无效语义回归守护：aria-label 落在没有可映射 role 的 div/span 上时，多数读屏器会直接忽略该 label。
  it('每个带 aria-label 的元素都具备显式 role 或原生交互语义，根容器为 role="group"', () => {
    const wrapper = mount(DateRangeFilter, {
      props: { modelValue: { ...EMPTY_CUSTOM_RANGE } },
    })
    // 原生即带隐含 role 的交互元素
    const nativeRoledTags = new Set(['button', 'input', 'select', 'textarea', 'a'])
    const labeled = wrapper.findAll('[aria-label]')
    expect(labeled.length).toBeGreaterThan(0)
    for (const node of labeled) {
      const tag = node.element.tagName.toLowerCase()
      const mappable = Boolean(node.attributes('role')) || nativeRoledTags.has(tag)
      expect(mappable, `aria-label="${node.attributes('aria-label')}" 落在无 role 的 <${tag}> 上`).toBe(true)
    }
    // 根容器（variant-inline / variant-compact）必须能被读屏器识别
    expect(wrapper.attributes('role')).toBe('group')
    expect(wrapper.attributes('aria-label')).toBe('时间筛选')
  })
})
