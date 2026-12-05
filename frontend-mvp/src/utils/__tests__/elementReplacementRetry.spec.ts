import { describe, expect, it } from 'vitest'
import type { ElementReplacementInput } from '@/types/element-replacement'
import { planElementReplacementRetry } from '../elementReplacementRetry'

function input(): ElementReplacementInput {
  const reference = { id: 'reference-1', kind: 'image' as const, source: 'url' as const, name: '人物参考图', url: 'https://example.com/person.png' }
  return {
    replacementType: 'person',
    sourceVideo: { id: 'source', kind: 'video', source: 'url', name: 'source.mp4', url: 'https://example.com/source.mp4' },
    groups: [{ id: 'group-1', description: '左侧人物', prompt: '将@视频1 中 左侧人物 的人物替换为 @图片1 中的人物', supplement: '', references: [reference], reference }],
    preservePrompt: '保持原视频的动作、镜头和背景',
    settings: { model: 'seedance-2.0', resolution: '720p', ratio: '16:9', generateAudio: true, duration: 6, watermark: false, returnLastFrame: true, priority: 0, executionExpiresAfter: 172800 },
    audioUrls: [],
    prototypeDemo: true,
  }
}

describe('element replacement retry parameter plan', () => {
  it('recommends Seedance 2.5 with adaptive ratio and source duration for multiple people', () => {
    const initial = input()
    initial.groups.push({ ...initial.groups[0]!, id: 'group-2', description: '右侧人物' })
    const plan = planElementReplacementRetry(initial)
    expect(plan.settings).toMatchObject({ model: 'seedance-2.5', ratio: 'adaptive', duration: -1 })
    expect(plan.changes.map(change => change.field)).toEqual(['model', 'ratio', 'duration'])
    expect(plan.reason).toContain('多人物场景')
    expect(initial.settings).toMatchObject({ model: 'seedance-2.0', ratio: '16:9', duration: 6 })
  })

  it('lowers an invalid parameter combination to a compatible resolution', () => {
    const plan = planElementReplacementRetry(input(), 'Parameter.Invalid')
    expect(plan.settings.resolution).toBe('480p')
    expect(plan.changes.map(change => change.field)).toEqual(['resolution'])
    expect(plan.reason).toContain('参数组合')
  })

  it('also repairs Seedance 2.5 ratio and duration for an invalid parameter combination', () => {
    const initial = input()
    initial.settings.model = 'seedance-2.5'
    const plan = planElementReplacementRetry(initial, 'Parameter.Invalid')
    expect(plan.settings).toMatchObject({ resolution: '480p', ratio: 'adaptive', duration: -1 })
  })

  it('restores the default model for an invalid model name before considering other recommendations', () => {
    const initial = input()
    initial.groups.push({ ...initial.groups[0]!, id: 'group-2' })
    const plan = planElementReplacementRetry(initial, 'Model.InvalidName')
    expect(plan.settings.model).toBe('seedance-2.0-mini')
    expect(plan.settings.ratio).toBe('16:9')
    expect(plan.changes.map(change => change.field)).toEqual(['model'])
    expect(plan.reason).toContain('模型名')
  })

  it('does not recommend the multi-person model for a product replacement', () => {
    const initial = input()
    initial.replacementType = 'product'
    initial.groups.push({ ...initial.groups[0]!, id: 'group-2' })
    expect(planElementReplacementRetry(initial).changes).toEqual([])
  })

  it.each(['Generation.Failed', 'Timeout', 'Content.Invalid', 'Authentication.Failed', 'Review.Failed'])('keeps parameters unchanged for %s', (errorCode) => {
    expect(planElementReplacementRetry(input(), errorCode)).toMatchObject({ changes: [], reason: '' })
  })

  it('does not repeat a recommendation when the settings already match', () => {
    const initial = input()
    initial.settings.model = 'seedance-2.5'
    initial.settings.ratio = 'adaptive'
    initial.settings.duration = -1
    initial.groups.push({ ...initial.groups[0]!, id: 'group-2' })
    expect(planElementReplacementRetry(initial).changes).toEqual([])
  })
})
