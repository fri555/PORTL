import type { ReplacementGroup, ReplacementType } from '@/types/element-replacement'

export interface PromptSegment {
  text: string
  highlight: boolean
  image?: number
}

interface TemplateSlotDefaults {
  source: string
  target: string
}

const IMAGE_TOKEN = /@图片\d+(?:\s*[、,，]\s*@图片\d+)*/g

export const templateSlotDefaults: Record<ReplacementType, TemplateSlotDefaults> = {
  person: { source: '穿红色外套、站在画面左侧', target: '' },
  product: { source: '画面中的商品', target: '黄色中等大小的水杯' },
  background: { source: '人物身后的场景', target: '洒满金光的舞蹈室' },
}

export const templateHints: Partial<Record<ReplacementType, string>> = {
  product: '目标商品需写清颜色、大小、形状等特征，商品特殊点与业务在意的点必须写明。',
  background: '目标背景需写清场景特征，尤其是特殊点，例如「洒满金光的舞蹈室」。',
}

const sourcePatterns: Record<ReplacementType, RegExp> = {
  person: /将\s*@视频1\s*中\s*([\s\S]+?)\s*的人物替换为/,
  product: /将\s*@视频1\s*中\s*([\s\S]+?)\s*的物体替换为/,
  background: /将\s*@视频1\s*中\s*([\s\S]+?)\s*的背景替换为/,
}

const targetPatterns: Partial<Record<ReplacementType, RegExp>> = {
  product: /@图片\d+(?:\s*[、,，]\s*@图片\d+)*\s*中\s*([\s\S]+?)\s*。\s*物体的大小/,
  background: /@图片\d+(?:\s*[、,，]\s*@图片\d+)*\s*中的?\s*([\s\S]+?)\s*背景。\s*背景必须为/,
}

function layoutTemplate(text: string): string {
  return text.split(/(?<=[。；])/).map((part) => part.trim()).filter(Boolean).join('\n')
}

export function isTemplatePlaceholder(type: ReplacementType, kind: 'source' | 'target', value: string): boolean {
  const placeholder = templateSlotDefaults[type][kind].trim()
  return !!placeholder && value.trim() === placeholder
}

export function buildReplacementTemplate(type: ReplacementType, source: string, target: string, imageLabel: string): string {
  const defaults = templateSlotDefaults[type]
  const sourceText = source.trim() || defaults.source
  const targetText = target.trim() || defaults.target
  const image = imageLabel || '@图片1'
  if (type === 'product') {
    return layoutTemplate(`将@视频1 中 ${sourceText} 的物体替换为 ${image} 中 ${targetText}。物体的大小、颜色、形状均以 ${image} 为准，其余运动镜头、环境都和原视频保持一致。`)
  }
  if (type === 'background') {
    return layoutTemplate(`将@视频1 中 ${sourceText} 的背景替换为 ${image} 中的 ${targetText} 背景。背景必须为${image} 的背景，其余运动镜头、人物、物体都和原视频保持一致。`)
  }
  return layoutTemplate(`将@视频1 中 ${sourceText} 的人物替换为 ${image} 中的人物。目标人物的脸型、五官、发型与发色、肤色、年龄、体型均以 ${image} 为准，服装和@视频1 保持一致；保持原视频的人物数量、位置、动作、姿势、遮挡关系、镜头运动、背景与时间线不变，其余人物不做改动。`)
}

export function parseReplacementTemplate(type: ReplacementType, prompt: string): { source: string; target: string } {
  const sourceMatch = prompt.match(sourcePatterns[type])
  let target = ''
  const targetPattern = targetPatterns[type]
  if (targetPattern) {
    const match = prompt.match(targetPattern)
    target = match?.[1]?.trim() ?? ''
  }
  return { source: sourceMatch?.[1]?.trim() ?? '', target }
}

export function segmentReplacementTemplate(type: ReplacementType, prompt: string): PromptSegment[] {
  const patterns = [sourcePatterns[type]]
  const targetPattern = targetPatterns[type]
  if (targetPattern) patterns.push(targetPattern)
  const ranges: Array<{ start: number; end: number; image?: number }> = []
  for (const pattern of patterns) {
    const match = pattern.exec(prompt)
    if (!match || !match[1]) continue
    const start = match.index + match[0].indexOf(match[1])
    ranges.push({ start, end: start + match[1].length })
  }
  for (const match of prompt.matchAll(/@图片(\d+)/g)) {
    ranges.push({ start: match.index, end: match.index + match[0].length, image: Number(match[1]) })
  }
  ranges.sort((a, b) => a.start - b.start)
  const segments: PromptSegment[] = []
  let cursor = 0
  for (const range of ranges) {
    if (range.start < cursor) continue
    if (range.start > cursor) segments.push({ text: prompt.slice(cursor, range.start), highlight: false })
    if (range.image === undefined) segments.push({ text: prompt.slice(range.start, range.end), highlight: true })
    else segments.push({ text: prompt.slice(range.start, range.end), highlight: false, image: range.image })
    cursor = range.end
  }
  if (cursor < prompt.length) segments.push({ text: prompt.slice(cursor), highlight: false })
  return segments
}

export function replaceImageTokens(prompt: string, imageLabel: string): string {
  if (!imageLabel) return prompt
  return prompt.replace(IMAGE_TOKEN, imageLabel)
}

export function renumberGroupPrompts(groups: Array<Pick<ReplacementGroup, 'prompt'>>, counts: number[]): void {
  let cursor = 1
  groups.forEach((group, index) => {
    const count = Math.max(0, counts[index] ?? 0)
    const label = count
      ? Array.from({ length: count }, (_, offset) => `@图片${cursor + offset}`).join('、')
      : `@图片${cursor}`
    group.prompt = replaceImageTokens(group.prompt ?? '', label)
    cursor += count
  })
}

export function composeElementReplacementPrompt(groups: Array<Pick<ReplacementGroup, 'prompt' | 'supplement'>>): string {
  const parts: string[] = []
  for (const group of groups) {
    const base = (group.prompt ?? '').trim().replace(/[。；;]\s*$/, '')
    const supplement = (group.supplement ?? '').trim()
    if (base) parts.push(supplement ? `${base}；${supplement}` : base)
    else if (supplement) parts.push(supplement)
  }
  parts.push('保持原视频时长和时间线')
  return parts.join('；')
}
