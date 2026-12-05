import type { ElementReplacementInput, ReplacementSettings } from '@/types/element-replacement'

export interface ElementReplacementRetryChange {
  field: string
  label: string
  before: string
  after: string
}

export interface ElementReplacementRetryPlan {
  settings: ReplacementSettings
  changes: ElementReplacementRetryChange[]
  reason: string
  check?: string
  scope?: 'scene' | 'persons'
  personSelection?: 'all' | 'reference'
  structure?: 'surface' | 'spatial' | 'motion'
}

const modelLabels: Record<ReplacementSettings['model'], string> = {
  'seedance-2.0': 'Seedance 2.0',
  'seedance-2.0-fast': 'Seedance 2.0 Fast',
  'seedance-2.0-mini': 'Seedance 2.0 Mini',
  'seedance-2.5': 'Seedance 2.5',
}
const scopeLabels = { scene: '全画面处理', persons: '只处理人物区域' } as const
const personSelectionLabels = { all: '所有人物', reference: '指定人物' } as const
const structureLabels = { surface: '表面优先', spatial: '空间优先', motion: '动作优先' } as const

function formatValue(field: keyof ReplacementSettings, value: ReplacementSettings[keyof ReplacementSettings]) {
  if (field === 'model') return modelLabels[value as ReplacementSettings['model']]
  if (field === 'resolution') return String(value).toUpperCase()
  if (field === 'ratio') return value === 'adaptive' ? '原视频比例' : String(value)
  if (field === 'duration') return value === -1 ? '-1（跟随原视频）' : value === null ? '跟随原视频' : `${value} 秒`
  if (field === 'motionWithDepth') return value === false ? '关闭' : '开启'
  if (field === 'singleShotFrameLimit') return value === null || value === undefined ? '不设置' : String(value)
  return String(value)
}

export function planElementReplacementRetry(input: ElementReplacementInput, errorCode?: string): ElementReplacementRetryPlan {
  const settings = { ...input.settings }
  const changes: ElementReplacementRetryChange[] = []
  let reason = ''

  function apply<K extends keyof ReplacementSettings>(field: K, value: ReplacementSettings[K], label: string) {
    if (settings[field] === value) return
    changes.push({ field, label, before: formatValue(field, settings[field]), after: formatValue(field, value) })
    settings[field] = value
  }

  if (errorCode === 'Model.InvalidName') {
    apply('model', 'seedance-2.0-mini', '视频模型')
    reason = '原模型名不可用，已恢复默认模型 Seedance 2.0 Mini。'
  } else if (errorCode === 'Parameter.Invalid') {
    apply('resolution', '480p', '输出分辨率')
    if (settings.model === 'seedance-2.5') {
      apply('ratio', 'adaptive', '画面比例')
      apply('duration', -1, '时长')
    }
    reason = '原参数组合不受当前模型支持，已调整到兼容档位。'
  } else {
    const validGroups = input.groups.filter(group => group.references.length > 0 || !!group.reference).length
    if (input.replacementType === 'person' && validGroups >= 2 && settings.model !== 'seedance-2.5') {
      apply('model', 'seedance-2.5', '视频模型')
      apply('ratio', 'adaptive', '画面比例')
      apply('duration', -1, '时长')
      reason = '多人物场景建议使用 Seedance 2.5，已同步调整模型、比例和时长。'
    }
  }

  return { settings, changes, reason: changes.length ? reason : '' }
}

interface RejectionReasonPlan {
  label: string
  scope: 'scene' | 'persons'
  personSelection: 'all' | 'reference'
  structure: 'surface' | 'spatial' | 'motion'
  motionWithDepth?: boolean
  check: string
}

const rejectionReasonPlans: Record<string, RejectionReasonPlan> = {
  wrong_target: {
    label: '换错或多换对象', scope: 'persons', personSelection: 'reference', structure: 'surface',
    check: '本次只替换与参考图绑定的人物。请为每个目标人物补充正面、侧面、背面参考图，指定人物模式下侧面、背面可能漏处理。',
  },
  face_fusion: {
    label: '人脸融合', scope: 'persons', personSelection: 'all', structure: 'motion',
    check: '已按动作结构重试，动作和身份优先保留，表情可能变弱，请重点核对表情和口型。',
  },
  effect_lost: {
    label: '特效丢失', scope: 'persons', personSelection: 'all', structure: 'spatial',
    check: '已按空间结构重试，优先保留人物身前的特效和遮挡，表情可能变弱，请重点核对表情。',
  },
  face_similar_dialogue: {
    label: '人脸相似（有台词）', scope: 'scene', personSelection: 'all', structure: 'motion',
    check: '已保留台词重试，请重点核对口型和表情。',
  },
  face_similar_no_dialogue: {
    label: '人脸相似（无台词）', scope: 'scene', personSelection: 'all', structure: 'spatial',
    check: '请补充更清晰的正脸参考图，重试后重点核对脸部相似度和背景。',
  },
  hair_not_replaced: {
    label: '头发未完全替换', scope: 'persons', personSelection: 'all', structure: 'motion', motionWithDepth: false,
    check: '请补充包含后脑和发际线的参考图，重试后重点核对发色、发型和发际线。',
  },
}

const rejectionReasonPriority = ['wrong_target', 'face_fusion', 'face_similar_dialogue', 'face_similar_no_dialogue', 'effect_lost', 'hair_not_replaced']

export function planElementReplacementReasonRetry(input: ElementReplacementInput, reasonCodes: string[]): ElementReplacementRetryPlan | null {
  const selected = reasonCodes.filter(code => rejectionReasonPlans[code])
  if (!selected.length) return null
  const primaryCode = rejectionReasonPriority.find(code => selected.includes(code)) ?? selected[0]!
  const primary = rejectionReasonPlans[primaryCode]!
  const settings = { ...input.settings }
  const changes: ElementReplacementRetryChange[] = []
  const labels = selected.map(code => rejectionReasonPlans[code]!.label)

  function apply<K extends keyof ReplacementSettings>(field: K, value: ReplacementSettings[K], label: string) {
    if (settings[field] === value) return
    changes.push({ field, label, before: formatValue(field, settings[field]), after: formatValue(field, value) })
    settings[field] = value
  }

  if (input.scope !== primary.scope) changes.push({ field: 'scope', label: '作用范围', before: scopeLabels[input.scope ?? 'scene'], after: scopeLabels[primary.scope] })
  if (input.personSelection !== primary.personSelection) changes.push({ field: 'personSelection', label: '人物选择', before: personSelectionLabels[input.personSelection ?? 'all'], after: personSelectionLabels[primary.personSelection] })
  if (input.structure !== primary.structure) changes.push({ field: 'structure', label: '结构类型', before: structureLabels[input.structure ?? 'surface'], after: structureLabels[primary.structure] })
  if (primary.motionWithDepth !== undefined) apply('motionWithDepth', primary.motionWithDepth, '人物深度处理')

  const extraChecks = selected
    .filter(code => code !== primaryCode)
    .map(code => rejectionReasonPlans[code]!.check)
  const check = [primary.check, ...extraChecks].join(' ')

  return {
    settings,
    changes,
    reason: `原因：${labels.join('、')}`,
    check,
    scope: primary.scope,
    personSelection: primary.personSelection,
    structure: primary.structure,
  }
}
