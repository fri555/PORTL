import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import DateRangeCalendar from '../DateRangeCalendar.vue'
import { EMPTY_CUSTOM_RANGE, type CustomRange } from '@/utils/dateRange'

// 固定当前时间为 2026-11-18（周三）正午，避免时区影响
const FIXED_NOW = new Date('2026-11-18T12:00:00')
const TODAY_KEY = '2026-11-18'

function mountCalendar(modelValue: CustomRange) {
  return mount(DateRangeCalendar, { props: { modelValue } })
}

/** 点击某天，并把 emit 回填给 props，模拟受控父组件（选满即生效）。 */
async function clickDay(wrapper: ReturnType<typeof mountCalendar>, date: string) {
  await wrapper.get(`[data-testid="calendar-day"][data-date="${date}"]`).trigger('click')
  const emitted = wrapper.emitted('update:modelValue')!.at(-1)![0] as CustomRange
  await wrapper.setProps({ modelValue: emitted })
  await flushPromises()
  return emitted
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(FIXED_NOW)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('DateRangeCalendar 网格结构契约', () => {
  // ① 42 格恒等 + 跨月补位
  it('① calendar-day 恒为 42 个，且含跨月补位（is-other-month）', () => {
    const wrapper = mountCalendar({ ...EMPTY_CUSTOM_RANGE })
    const days = wrapper.findAll('[data-testid="calendar-day"]')
    expect(days).toHaveLength(42)
    // 2026-11-01 是周日，周一起始网格从 2026-10-26 补位
    const first = days[0]
    expect(first.attributes('data-date')).toBe('2026-10-26')
    expect(first.classes()).toContain('is-other-month')
    // 至少存在跨月补位格
    expect(days.filter(d => d.classes().includes('is-other-month')).length).toBeGreaterThan(0)
  })

  // ② 表头周一起始 + 与 buildMonthDays 的首列一致
  it('② 星期表头以周一起始，且网格首列为周一', () => {
    const wrapper = mountCalendar({ ...EMPTY_CUSTOM_RANGE })
    const weekdays = wrapper.findAll('.cal-weekday').map(w => w.text())
    expect(weekdays).toEqual(['一', '二', '三', '四', '五', '六', '日'])
    const days = wrapper.findAll('[data-testid="calendar-day"]')
    // 每行首格（索引 0,7,14,21,28,35）应为周一
    for (const idx of [0, 7, 14, 21, 28, 35]) {
      const key = days[idx].attributes('data-date')!
      expect(new Date(key + 'T00:00:00').getDay()).toBe(1)
    }
  })

  // ⑤ 翻月后 data-date 集合变化
  it('⑤ 翻到下一月后 data-date 集合发生变化、月份标签更新', async () => {
    const wrapper = mountCalendar({ ...EMPTY_CUSTOM_RANGE })
    const before = wrapper.findAll('[data-testid="calendar-day"]').map(d => d.attributes('data-date'))
    expect(wrapper.find('.cal-month-label').text()).toContain('11 月')

    await wrapper.get('[data-testid="calendar-next-month"]').trigger('click')
    const after = wrapper.findAll('[data-testid="calendar-day"]').map(d => d.attributes('data-date'))
    expect(after).not.toEqual(before)
    expect(after).not.toContain(TODAY_KEY)
    expect(wrapper.find('.cal-month-label').text()).toContain('12 月')

    await wrapper.get('[data-testid="calendar-prev-month"]').trigger('click')
    const back = wrapper.findAll('[data-testid="calendar-day"]').map(d => d.attributes('data-date'))
    expect(back).toEqual(before)
  })
})

describe('DateRangeCalendar 点选三态与交换（C3）', () => {
  // ③ 空→半程→交换→填满 全序列 emit 值
  it('③ 起点→更晚填充 end；起点→更早触发交换；选满后重新开始', async () => {
    const wrapper = mountCalendar({ ...EMPTY_CUSTOM_RANGE })

    // 空区间点 A → 重新开始，仅 start
    const a = await clickDay(wrapper, '2026-11-20')
    expect(a).toEqual({ start: '2026-11-20', end: '' })

    // 半程点更早 B → 交换为 {start:B, end:A}
    const b = await clickDay(wrapper, '2026-11-10')
    expect(b).toEqual({ start: '2026-11-10', end: '2026-11-20' })

    // 已选满，点 C → 重新开始（清掉旧 end）
    const c = await clickDay(wrapper, '2026-11-25')
    expect(c).toEqual({ start: '2026-11-25', end: '' })

    // 半程点更晚 D → 填充 end
    const d = await clickDay(wrapper, '2026-11-28')
    expect(d).toEqual({ start: '2026-11-25', end: '2026-11-28' })

    // 半程点等于 start → 填充为单日区间（相等不交换）
    await clickDay(wrapper, '2026-12-01') // 重新开始
    const same = await clickDay(wrapper, '2026-12-01')
    expect(same).toEqual({ start: '2026-12-01', end: '2026-12-01' })
  })

  // 交换判据由 modelValue 派生，与内部状态无关（重挂载安全的核心逻辑）
  it('③b 交换判据来自 modelValue（半程）而非内部 anchor', async () => {
    // 直接以「半程」区间挂载：只有 start 无 end
    const wrapper = mountCalendar({ start: '2026-11-15', end: '' })
    const swapped = await clickDay(wrapper, '2026-11-05')
    expect(swapped).toEqual({ start: '2026-11-05', end: '2026-11-15' })
  })
})

describe('DateRangeCalendar 视觉状态与 ARIA', () => {
  const RANGE: CustomRange = { start: '2026-11-16', end: '2026-11-20' }

  // ④ is-today 与 aria-selected / aria-rangeStart / aria-rangeEnd
  it('④ 今日格带 is-today；区间端点与内部标记 aria 正确', () => {
    const wrapper = mountCalendar({ ...RANGE })

    // is-today 落在 2026-11-18（buildMonthDays 显式传入 today）
    const todayCell = wrapper.get(`[data-testid="calendar-day"][data-date="${TODAY_KEY}"]`)
    expect(todayCell.classes()).toContain('is-today')

    // 区间内 aria-selected=true，区间外=false
    expect(todayCell.attributes('aria-selected')).toBe('true')
    const outside = wrapper.get('[data-testid="calendar-day"][data-date="2026-11-25"]')
    expect(outside.attributes('aria-selected')).toBe('false')

    // 起点 / 终点标记
    expect(wrapper.get('[data-testid="calendar-day"][data-date="2026-11-16"]').attributes('aria-rangestart')).toBe('true')
    expect(wrapper.get('[data-testid="calendar-day"][data-date="2026-11-20"]').attributes('aria-rangeend')).toBe('true')
    expect(wrapper.get('[data-testid="calendar-day"][data-date="2026-11-18"]').attributes('aria-rangestart')).toBe('false')
  })

  it('④b 半程区间仅起点高亮（aria-selected 命中 start）', () => {
    const wrapper = mountCalendar({ start: '2026-11-16', end: '' })
    expect(wrapper.get('[data-testid="calendar-day"][data-date="2026-11-16"]').attributes('aria-selected')).toBe('true')
    expect(wrapper.get('[data-testid="calendar-day"][data-date="2026-11-20"]').attributes('aria-selected')).toBe('false')
  })
})

describe('DateRangeCalendar 状态提示与清空', () => {
  // ⑥ 清空 → emit 空区间 且状态回到「当前已应用：全部时间」
  it('⑥ calendar-clear 触发空区间 emit，回填后状态为全部时间', async () => {
    const wrapper = mountCalendar({ start: '2026-11-16', end: '2026-11-20' })
    await wrapper.get('[data-testid="calendar-clear"]').trigger('click')
    const cleared = wrapper.emitted('update:modelValue')!.at(-1)![0] as CustomRange
    expect(cleared).toEqual({ start: '', end: '' })

    await wrapper.setProps({ modelValue: cleared })
    await flushPromises()
    expect(wrapper.get('[role="status"]').text()).toBe('当前已应用：全部时间')
  })

  // ⑦ 区间不完整 → 状态含「请选择开始日期和结束日期」
  it('⑦ 区间不完整时 [role=status] 含恢复指引，不含当前已应用承诺', () => {
    const wrapper = mountCalendar({ start: '2026-11-18', end: '' })
    const status = wrapper.get('[role="status"]').text()
    expect(status).toContain('请选择开始日期和结束日期')
    expect(status).not.toContain('当前已应用')
  })
})

describe('DateRangeCalendar 键盘无障碍（R7 roving tabindex）', () => {
  // ⑧a 仅一个格子 tabindex=0，优先今日
  it('⑧a 网格内唯一 tabindex=0 落在今日', () => {
    const wrapper = mountCalendar({ ...EMPTY_CUSTOM_RANGE })
    const cells = wrapper.findAll('[data-testid="calendar-day"]')
    const tabbable = cells.filter(c => c.attributes('tabindex') === '0')
    expect(tabbable).toHaveLength(1)
    expect(tabbable[0].attributes('data-date')).toBe(TODAY_KEY)
    // 其余全部 -1
    expect(cells.filter(c => c.attributes('tabindex') === '-1')).toHaveLength(41)
  })

  it('⑧b 无今日时 tabindex=0 落在区间起点', () => {
    // 翻到没有今日的月份（2026-12），并给出该月内的起点
    const wrapper = mountCalendar({ start: '2026-12-10', end: '2026-12-12' })
    const tabbable = wrapper
      .findAll('[data-testid="calendar-day"]')
      .filter(c => c.attributes('tabindex') === '0')
    expect(tabbable).toHaveLength(1)
    expect(tabbable[0].attributes('data-date')).toBe('2026-12-10')
  })

  // ⑧c 方向键跨周移动焦点（不越界）
  it('⑧c ArrowDown 使焦点下移一周、tabindex=0 随之迁移', async () => {
    const wrapper = mountCalendar({ ...EMPTY_CUSTOM_RANGE })
    // 今日 2026-11-18 下移 7 天 = 2026-11-25
    await wrapper.get('[role="grid"]').trigger('keydown', { key: 'ArrowDown' })
    await flushPromises()
    expect(wrapper.get('[data-date="2026-11-25"]').attributes('tabindex')).toBe('0')
    expect(wrapper.get(`[data-date="${TODAY_KEY}"]`).attributes('tabindex')).toBe('-1')
  })

  it('⑧d ArrowRight 跨月边界翻到相邻月而非报错', async () => {
    // 默认焦点落在今日，需先把焦点移到月末 2026-11-30，再 ArrowRight 越入 12 月
    const wrapper = mountCalendar({ start: '2026-11-30', end: '2026-11-30' })
    expect(wrapper.find('.cal-month-label').text()).toContain('11 月')
    await wrapper.get('[data-date="2026-11-30"]').trigger('focus') // @focus 同步 focusKey
    await wrapper.get('[role="grid"]').trigger('keydown', { key: 'ArrowRight' })
    await flushPromises()
    // 焦点迁移到 12-01，网格随之翻到 12 月
    expect(wrapper.find('.cal-month-label').text()).toContain('12 月')
    expect(wrapper.get('[data-date="2026-12-01"]').attributes('tabindex')).toBe('0')
  })

  it('⑧e trigger("click") 类交互不受 roving tabindex 影响', async () => {
    const wrapper = mountCalendar({ ...EMPTY_CUSTOM_RANGE })
    // tabindex=-1 的格子依然可用 click 选中
    const cell = wrapper.get('[data-testid="calendar-day"][data-date="2026-11-27"]')
    expect(cell.attributes('tabindex')).toBe('-1')
    await cell.trigger('click')
    expect(wrapper.emitted('update:modelValue')!.at(-1)![0]).toEqual({ start: '2026-11-27', end: '' })
  })
})

describe('DateRangeCalendar 无障碍语义守护', () => {
  // 无效语义回归守护：aria-label 落在没有可映射 role 的 div 上时，多数读屏器会直接忽略该 label。
  it('每个带 aria-label 的元素都具备显式 role 或原生交互语义，根容器为 role="group"', () => {
    const wrapper = mountCalendar({ ...EMPTY_CUSTOM_RANGE })
    const nativeRoledTags = new Set(['button', 'input', 'select', 'textarea', 'a'])
    const labeled = wrapper.findAll('[aria-label]')
    expect(labeled.length).toBeGreaterThan(0)
    for (const node of labeled) {
      const tag = node.element.tagName.toLowerCase()
      const mappable = Boolean(node.attributes('role')) || nativeRoledTags.has(tag)
      expect(mappable, `aria-label="${node.attributes('aria-label')}" 落在无 role 的 <${tag}> 上`).toBe(true)
    }
    // 根容器 label 保留且拥有合法 role；不影响内部 grid/row/gridcell 结构
    expect(wrapper.attributes('role')).toBe('group')
    expect(wrapper.attributes('aria-label')).toBe('日期区间日历')
    expect(wrapper.get('[role="grid"]').findAll('[role="row"]')).toHaveLength(6)
  })
})
