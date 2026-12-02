import type { ReplacementType } from '../types/element-replacement'

const structureClauses: Record<'surface' | 'spatial' | 'motion', string> = {
  surface: '保持原视频的动作、表情、镜头和背景不变',
  spatial: '保持人物身前的特效、遮挡、镜头和背景不变；表情允许适度调整',
  motion: '优先保持原视频的动作、身份和镜头；表情允许适度调整',
}

const redundantDefaults = ['保持原视频的动作、镜头和背景', '保持原视频的人物、动作和镜头']

export function composeReplacementPrompt(type: ReplacementType, descriptions: string[], instructions: string, referenceCounts: number[] = [], structure?: 'surface' | 'spatial' | 'motion'): string {
  const target = type === 'person' ? '人物' : type === 'background' ? '背景' : '产品'
  let referenceIndex = 1
  const requirements = descriptions.map((description, index) => {
    const count = Math.max(1, referenceCounts[index] ?? 1)
    const labels = Array.from({ length: count }, () => `@图片${referenceIndex++}`).join('、')
    return `将@视频1中的${description.trim() || '【原元素说明】'}${type === 'person' ? '完整' : ''}替换为${labels}中的${target}`
  })
  const supplement = structure && redundantDefaults.includes(instructions.trim()) ? '' : instructions.trim()
  return [
    ...requirements,
    structure ? structureClauses[structure] : '',
    supplement,
    '保持原视频时长和时间线',
  ].filter(Boolean).join('；')
}

export function replacementSourceDuration(duration: unknown): number | null {
  return typeof duration === 'number' && Number.isFinite(duration) && duration > 0 ? Math.max(1, Math.round(duration)) : null
}
