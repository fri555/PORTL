import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import CaseCard from '../CaseCard.vue'
import CaseTemplateDialogs from '../CaseTemplateDialogs.vue'
import type { PrototypeCase } from '@/utils/casePrototypeStore'
import { prototypeCases } from '@/utils/casePrototypeStore'
import { formatCaseAssetSize, MAX_CASE_ARTIFACTS, MAX_CASE_ARTIFACT_BYTES, MAX_CASE_IMAGE_BYTES, readCaseArtifacts, readCaseImage } from '@/utils/caseAssets'

/** 构造一个仅用于校验超限的文件，避免为测试真实分配几十 MB 内容。 */
function oversized(name: string, type: string, bytes: number) {
  const file = new File(['x'], name, { type })
  Object.defineProperty(file, 'size', { value: bytes + 1 })
  return file
}

const item: PrototypeCase = {
  id: 'case-image', agent: '耶虎', tag: '办公', subcategory: '文案创作', title: '周会纪要', value: '10 分钟完成',
  intro: '把周会录音整理成结构化纪要。', cloneCount: 128,
  user: '朝暮', prompt: '整理周会纪要', image: { id: 'img-1', name: 'cover.png', size: 1024, dataUrl: 'data:image/png;base64,AA==' },
  artifacts: [{ id: 'file-1', name: '周会纪要.docx', size: 2048, dataUrl: 'data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,AA==' }],
}

describe('case asset validation', () => {
  it('rejects image formats outside the advertised upload list', async () => {
    await expect(readCaseImage(new File(['<svg/>'], 'cover.svg', { type: 'image/svg+xml' }))).rejects.toThrow('JPG、PNG、WebP 或 GIF')
  })

  it('rejects case images larger than 10MB', async () => {
    await expect(readCaseImage(oversized('cover.png', 'image/png', MAX_CASE_IMAGE_BYTES))).rejects.toThrow('案例图片不能超过 10MB')
  })

  it('rejects oversized artifact files before reading them', async () => {
    await expect(readCaseArtifacts([oversized('large.pdf', 'application/pdf', MAX_CASE_ARTIFACT_BYTES)])).rejects.toThrow('产物文件「large.pdf」不能超过 50MB')
  })

  it('rejects more than ten artifact files for one case', async () => {
    const files = Array.from({ length: MAX_CASE_ARTIFACTS + 1 }, (_, i) => new File(['x'], `file-${i}.txt`, { type: 'text/plain' }))
    await expect(readCaseArtifacts(files)).rejects.toThrow('每个案例最多上传 10 个产物文件')
  })

  it('switches size labels from KB to MB once a file exceeds 1MB', () => {
    expect(formatCaseAssetSize(43 * 1024)).toBe('43 KB')
    expect(formatCaseAssetSize(50 * 1024 * 1024)).toBe('50.0 MB')
  })
})

describe('case image and artifact display', () => {
  it('loads the real case library with local covers and artifacts', () => {
    expect(prototypeCases).toHaveLength(46)
    const withCover = prototypeCases.filter(entry => entry.image)
    expect(withCover).toHaveLength(43)
    for (const entry of withCover) {
      expect(entry.image!.dataUrl).toContain('/cases/')
      expect(entry.artifacts?.[0]?.name).toMatch(/\.jpg$/)
      expect(entry.artifacts?.[0]?.dataUrl).toBe(entry.image!.dataUrl)
    }
  })

  it('renders an uploaded image instead of the legacy generated art', () => {
    const wrapper = mount(CaseCard, { props: { item }, global: { stubs: { Teleport: true } } })
    expect(wrapper.get('img.case-card__image').attributes('src')).toBe(item.image!.dataUrl)
    expect(wrapper.findComponent({ name: 'CaseArt' }).exists()).toBe(false)
  })

  it('shows intro, owner, clone count and downloadable artifacts in case detail', () => {
    const wrapper = mount(CaseTemplateDialogs, { props: { detail: item, allOpen: false, cases: [item] }, global: { stubs: { Teleport: true } } })
    expect(wrapper.text()).toContain('文案创作')
    expect(wrapper.get('[data-testid="case-detail-intro"]').text()).toContain('结构化纪要')
    expect(wrapper.get('[data-testid="case-clone-count"]').text()).toBe('128 人做同款')
    expect(wrapper.text()).toContain('落地人')
    expect(wrapper.get('[data-testid="case-detail-owner"]').text()).toBe('朝暮')
    expect(wrapper.get('[data-testid="case-preview"]').text()).toContain('周会纪要.docx')
    const download = wrapper.get('[data-testid="case-artifact-download"]')
    expect(download.attributes('download')).toBe('周会纪要.docx')
    expect(download.attributes('href')).toBe(item.artifacts![0]!.dataUrl)
  })

  it('hides the preview column when the case has no artifacts', () => {
    const posterCase: PrototypeCase = { ...item, artifacts: [] }
    const wrapper = mount(CaseTemplateDialogs, { props: { detail: posterCase, allOpen: false, cases: [posterCase] }, global: { stubs: { Teleport: true } } })
    expect(wrapper.find('[data-testid="case-preview"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('案例海报')
    expect(wrapper.find('[data-testid="case-detail-artifacts"]').exists()).toBe(false)
  })

  it('switches the left preview through artifact tabs', async () => {
    const multiCase: PrototypeCase = {
      ...item,
      artifacts: [
        { id: 't-1', name: '周报.txt', size: 128, dataUrl: `data:text/plain,${encodeURIComponent('第一份内容')}` },
        { id: 't-2', name: '纪要.txt', size: 128, dataUrl: `data:text/plain,${encodeURIComponent('第二份内容')}` },
      ],
    }
    const wrapper = mount(CaseTemplateDialogs, { props: { detail: multiCase, allOpen: false, cases: [multiCase] }, global: { stubs: { Teleport: true } } })
    const tabs = wrapper.findAll('[data-testid="case-preview-tab"]')
    expect(tabs.map(tab => tab.text())).toEqual(['周报.txt', '纪要.txt'])
    expect(wrapper.get('[data-testid="case-preview-text"]').text()).toBe('第一份内容')
    expect(tabs[0]!.classes()).toContain('is-active')
    await tabs[1]!.trigger('click')
    expect(wrapper.get('[data-testid="case-preview-text"]').text()).toBe('第二份内容')
    expect(wrapper.findAll('[data-testid="case-preview-tab"]')[1]!.classes()).toContain('is-active')
  })

  it('closes preview tabs and falls back to the case cover', async () => {
    const multiCase: PrototypeCase = {
      ...item,
      artifacts: [
        { id: 't-1', name: '周报.txt', size: 128, dataUrl: `data:text/plain,${encodeURIComponent('第一份内容')}` },
        { id: 't-2', name: '纪要.txt', size: 128, dataUrl: `data:text/plain,${encodeURIComponent('第二份内容')}` },
      ],
    }
    const wrapper = mount(CaseTemplateDialogs, { props: { detail: multiCase, allOpen: false, cases: [multiCase] }, global: { stubs: { Teleport: true } } })
    await wrapper.findAll('[data-testid="case-preview-tab-close"]')[0]!.trigger('click')
    expect(wrapper.findAll('[data-testid="case-preview-tab"]').map(tab => tab.text())).toEqual(['纪要.txt'])
    expect(wrapper.get('[data-testid="case-preview-text"]').text()).toBe('第二份内容')

    await wrapper.findAll('[data-testid="case-preview-tab-close"]')[0]!.trigger('click')
    expect(wrapper.find('[data-testid="case-preview-tabs"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="case-preview-cover"] img').attributes('src')).toBe(item.image!.dataUrl)

    await wrapper.findAll('.case-artifact__pick')[0]!.trigger('click')
    expect(wrapper.findAll('[data-testid="case-preview-tab"]').map(tab => tab.text())).toEqual(['周报.txt'])
  })

  it('previews a text artifact in the left panel', () => {
    const textCase: PrototypeCase = {
      ...item,
      artifacts: [{ id: 'text-1', name: '周报.txt', size: 128, dataUrl: `data:text/plain,${encodeURIComponent('门店周报：华东一店环比 +12%')}` }],
    }
    const wrapper = mount(CaseTemplateDialogs, { props: { detail: textCase, allOpen: false, cases: [textCase] }, global: { stubs: { Teleport: true } } })
    expect(wrapper.get('[data-testid="case-preview-text"]').text()).toBe('门店周报：华东一店环比 +12%')
    expect(wrapper.get('[data-testid="case-artifact-download"]').attributes('download')).toBe('周报.txt')
  })

  it('previews a CSV artifact as a table', () => {
    const csvCase: PrototypeCase = {
      ...item,
      artifacts: [{ id: 'csv-1', name: '分货方案.csv', size: 256, dataUrl: `data:text/csv;charset=utf-8,${encodeURIComponent('货号,数量,优先级\nA1023,24,高\nA1088,16,中')}` }],
    }
    const wrapper = mount(CaseTemplateDialogs, { props: { detail: csvCase, allOpen: false, cases: [csvCase] }, global: { stubs: { Teleport: true } } })
    const table = wrapper.get('[data-testid="case-preview-table"]')
    expect(table.findAll('th').map(cell => cell.text())).toEqual(['货号', '数量', '优先级'])
    expect(table.findAll('tbody td').map(cell => cell.text())).toEqual(['A1023', '24', '高', 'A1088', '16', '中'])
    expect(wrapper.find('[data-testid="case-preview-text"]').exists()).toBe(false)
  })

  it('renders a Markdown artifact as a formatted report', () => {
    const markdownCase: PrototypeCase = {
      ...item,
      artifacts: [{
        id: 'md-1',
        name: '复盘报告.md',
        size: 512,
        dataUrl: `data:text/plain;charset=utf-8,${encodeURIComponent('# 大促复盘\n\n## 结论\n\n- 华东增长 12%\n\n| 店铺 | 状态 |\n| --- | --- |\n| 一店 | 正常 |')}`,
      }],
    }
    const wrapper = mount(CaseTemplateDialogs, { props: { detail: markdownCase, allOpen: false, cases: [markdownCase] }, global: { stubs: { Teleport: true } } })
    const report = wrapper.get('[data-testid="case-preview-markdown"]')
    expect(report.find('h1').text()).toBe('大促复盘')
    expect(report.find('h2').text()).toBe('结论')
    expect(report.findAll('li').map(entry => entry.text())).toEqual(['华东增长 12%'])
    expect(report.findAll('table td').map(cell => cell.text())).toEqual(['店铺', '状态', '一店', '正常'])
  })

  it('keeps the case card poster-style with tag only, moving value and artifact count to the detail', () => {
    const wrapper = mount(CaseCard, { props: { item }, global: { stubs: { Teleport: true } } })
    expect(wrapper.get('.case-card__badge').text()).toBe(item.tag)
    expect(wrapper.get('.case-card__title').text()).toBe(item.title)
    expect(wrapper.find('.case-card__artifact').exists()).toBe(false)
    expect(wrapper.text()).not.toContain(item.value)
    const dialog = mount(CaseTemplateDialogs, { props: { detail: item, allOpen: false, cases: [item] }, global: { stubs: { Teleport: true } } })
    expect(dialog.get('[data-testid="case-detail-value"]').text()).toBe(item.value)
  })

  it('closes the detail with Escape', () => {
    const wrapper = mount(CaseTemplateDialogs, { props: { detail: item, allOpen: false, cases: [item] }, global: { stubs: { Teleport: true } } })
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.emitted('close-detail')).toBeTruthy()
  })
})
