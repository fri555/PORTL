import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import MyUsageDialog from '@/components/common/MyUsageDialog.vue'

const wrappers: Array<ReturnType<typeof mount>> = []
const originalCreateObjectURL = URL.createObjectURL
const originalRevokeObjectURL = URL.revokeObjectURL

function renderDialog() {
  const wrapper = mount(MyUsageDialog, {
    props: { open: true },
    global: { stubs: { Teleport: true } },
    attachTo: document.body,
  })
  wrappers.push(wrapper)
  return wrapper
}

beforeEach(() => {
  document.body.innerHTML = ''
})
afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
  URL.createObjectURL = originalCreateObjectURL
  URL.revokeObjectURL = originalRevokeObjectURL
  vi.restoreAllMocks()
})

describe('MyUsageDialog', () => {
  it('renders the production-sized usage dialog with filters, summary, and eight rows per page', () => {
    const wrapper = renderDialog()

    expect(wrapper.get('[data-testid="my-usage-dialog"]').attributes('aria-labelledby')).toBe(
      'my-usage-title',
    )
    expect(wrapper.get('#my-usage-title').text()).toBe('我的用量')
    expect(wrapper.get('[role="group"][aria-label="用量时间范围"]').text()).toContain('今日')
    expect(wrapper.get('[role="group"][aria-label="用量时间范围"]').text()).toContain('本周')
    expect(wrapper.get('[role="group"][aria-label="用量时间范围"]').text()).toContain('本月')
    expect(wrapper.text()).toContain('本地模拟数据')
    expect(wrapper.text()).toContain('个人额度')
    expect(wrapper.text()).toContain('金额消耗')
    expect(wrapper.text()).toContain('剩余额度')
    expect(wrapper.findAll('thead th').map((cell) => cell.text())).toEqual([
      '时间',
      '请求',
      '模块',
      '智能体',
      '金额消耗',
    ])
    expect(wrapper.findAll('tbody tr[data-record-id]')).toHaveLength(8)
    expect(wrapper.get('.my-usage__footer').text()).toContain('共 22 项')
    expect(wrapper.get('.my-usage__pages').text()).toBe('1/3')
  })

  it('filters by period, module, and custom date range', async () => {
    const wrapper = renderDialog()

    await wrapper
      .get('[role="group"][aria-label="用量时间范围"] button:first-child')
      .trigger('click')
    expect(
      wrapper
        .get('[role="group"][aria-label="用量时间范围"] button:first-child')
        .attributes('aria-pressed'),
    ).toBe('true')
    const todayRows = wrapper.findAll('tbody tr[data-record-id]')
    expect(todayRows.length).toBeGreaterThan(0)
    expect(todayRows.length).toBeLessThanOrEqual(8)

    await wrapper.get('button[aria-label="筛选用量模块"]').trigger('click')
    await wrapper.findAll('[role="menuitem"]')[1].trigger('click')
    expect(wrapper.get('button[aria-label="筛选用量模块"]').text()).toContain('智能体对话')
    expect(
      wrapper
        .findAll('tbody tr[data-record-id]')
        .every((row) => row.findAll('td')[2].text() === '智能体对话'),
    ).toBe(true)

    await wrapper.get('input[aria-label="开始日期"]').setValue('2099-01-01')
    await wrapper.get('input[aria-label="开始日期"]').trigger('change')
    await wrapper.get('input[aria-label="结束日期"]').setValue('2099-01-02')
    await wrapper.get('input[aria-label="结束日期"]').trigger('change')
    expect(wrapper.get('.my-usage__empty').text()).toBe('所选范围暂无额度消耗')
    expect(wrapper.get('button.my-usage__download').attributes('disabled')).toBeDefined()
  })

  it('paginates eight records at a time and restores the first page', async () => {
    const wrapper = renderDialog()
    const firstRequest = wrapper.get('tbody tr[data-record-id] .my-usage__request').text()

    await wrapper.get('button[aria-label="下一页"]').trigger('click')
    expect(wrapper.findAll('tbody tr[data-record-id]')).toHaveLength(8)
    expect(wrapper.get('.my-usage__pages').text()).toBe('2/3')
    expect(wrapper.get('tbody tr[data-record-id] .my-usage__request').text()).not.toBe(firstRequest)

    await wrapper.get('button[aria-label="上一页"]').trigger('click')
    expect(wrapper.get('.my-usage__pages').text()).toBe('1/3')
    expect(wrapper.get('tbody tr[data-record-id] .my-usage__request').text()).toBe(firstRequest)
  })

  it('opens request details with all production fields and closes them independently', async () => {
    const wrapper = renderDialog()
    const request = wrapper.get('tbody tr[data-record-id] .my-usage__request').text()

    await wrapper.get('tbody tr[data-record-id] .my-usage__request').trigger('click')
    const detail = wrapper.get('[data-testid="my-usage-detail-dialog"]')
    expect(detail.text()).toContain('用量详情')
    expect(detail.findAll('dt').map((label) => label.text())).toEqual([
      '请求',
      '会话',
      '模型',
      '输入',
      '输出',
      '缓存 Token',
      '金额消耗',
      '数据状态',
    ])
    expect(detail.get('dd').text()).toBe(request)
    expect(detail.text()).toContain('已校准')

    await wrapper.get('button[aria-label="关闭详情"]').trigger('click')
    expect(wrapper.find('[data-testid="my-usage-detail-dialog"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="my-usage-dialog"]').exists()).toBe(true)
  })

  it('downloads only the filtered local mock records as a labelled CSV', async () => {
    let exportedBlob: Blob | null = null
    URL.createObjectURL = vi.fn((blob: Blob) => {
      exportedBlob = blob
      return 'blob:local-mock-usage'
    })
    URL.revokeObjectURL = vi.fn()
    let downloadedFilename = ''
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloadedFilename = this.download
    })
    const wrapper = renderDialog()

    await wrapper.get('button.my-usage__download').trigger('click')

    expect(URL.createObjectURL).toHaveBeenCalledOnce()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:local-mock-usage')
    expect(click).toHaveBeenCalledOnce()
    expect(downloadedFilename).toBe('我的用量-本地模拟数据.csv')
    const csv = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = reject
      reader.readAsText(exportedBlob as Blob)
    })
    expect(csv).toContain('本地模拟数据')
    expect(csv).toContain('时间,请求,模块,智能体,金额消耗')
    expect(csv).toContain('分析本周商品销售趋势')
    expect(csv).not.toContain('/web/usage')
  })
})
