export type AdoptionCapability = 'viral-replicate' | 'element-replace'
export type AdoptionRating = 'adopt' | 'reject'
export type AdoptionSource = 'voluntary' | 'download_gate'
export type AdoptionBehaviorType = 'download' | 'copy_url' | 'save_material' | 'regenerate' | 'delete_version' | 'play' | 'complete_play'

/** 评价对象：元素替换为任务版本；爆款复刻为分镜版本。 */
export interface AdoptionTarget {
  capability: AdoptionCapability
  taskId: string
  shotId?: string
  shotNo?: number
  versionId?: string
  versionLabel?: string
}

export interface AdoptionReviewRecord extends AdoptionTarget {
  id: string
  rating: AdoptionRating
  reasonCodes: string[]
  reasonLabel: string
  customReason: string
  comment: string
  videoUrl: string
  source: AdoptionSource
  reviewerId: string
  reviewerName: string
  department: string
  firstSubmittedAt: string
  updatedAt: string
  editCount: number
  configSnapshot: Record<string, unknown>
}

export interface AdoptionBehaviorRecord extends AdoptionTarget {
  id: string
  actionType: AdoptionBehaviorType
  entry: string
  count: number
  firstAt: string
  lastAt: string
  reviewerId: string
  reviewerName: string
  department: string
}

export interface AdoptionReviewInput {
  target: AdoptionTarget
  rating: AdoptionRating
  reasonCodes?: string[]
  customReason?: string
  comment?: string
  source: AdoptionSource
  videoUrl: string
  configSnapshot?: Record<string, unknown>
}

export interface AdoptionReasonOption {
  code: string
  label: string
  description: string
}

export const REJECT_REASON_OPTIONS: readonly AdoptionReasonOption[] = [
  { code: 'reference_mismatch', label: '复刻原片效果差', description: '人物、商品、场景不像参考，或与待复刻原片不一致' },
  { code: 'deformed', label: '画面变形穿模', description: '结构崩坏、穿模、边缘或形体异常' },
  { code: 'motion_issue', label: '动作表情异常', description: '动作、口型、表情不自然或被改变' },
  { code: 'prompt_mismatch', label: '与提示词不符', description: '未按提示词或补充要求生成' },
  { code: 'ai_look', label: 'AI感重', description: '质感不真实，容易识别为 AI 生成' },
  { code: 'low_quality', label: '清晰度低', description: '模糊、噪点、压缩痕迹明显' },
]

export const ELEMENT_REJECT_REASON_OPTIONS: readonly AdoptionReasonOption[] = [
  { code: 'element_reference_mismatch', label: '元素替换效果差', description: '替换结果与参考图的主体、形态对不上' },
  { code: 'product_detail_changed', label: '商品细节改变', description: '商品 logo、材质、字母等细节被改变' },
  { code: 'background_jump', label: '背景跳切变换', description: '背景出现不连续的突然切换' },
  { code: 'background_black', label: '背景消失', description: '背景消失或直接变成黑屏' },
  { code: 'background_gray', label: '画面变为灰度', description: '背景失去颜色，变成灰度画面' },
  { code: 'wrong_target', label: '换错或多换对象', description: '两人同框只换一人，但换错人或多换了人' },
  { code: 'face_fusion', label: '人脸融合', description: '结果像两张脸叠在一起' },
  { code: 'effect_lost', label: '特效丢失', description: '人物身前的喷气、烟雾、遮挡物没有保留' },
  { code: 'face_similar_dialogue', label: '人脸相似（有台词）', description: '人脸仍像原人物，且有台词、需要口型' },
  { code: 'face_similar_no_dialogue', label: '人脸相似（无台词）', description: '人脸仍像原人物，但无台词、口型要求低' },
  { code: 'hair_not_replaced', label: '头发未完全替换', description: '头发、发色、发型、发际线或后脑勺没有替换干净' },
]

export const OTHER_REASON_OPTION: AdoptionReasonOption = {
  code: 'other',
  label: '其他',
  description: '选项未覆盖的问题可在补充说明中填写',
}

export type RejectReasonCode = (typeof REJECT_REASON_OPTIONS)[number]['code'] | (typeof ELEMENT_REJECT_REASON_OPTIONS)[number]['code']

export const ADOPTION_COMMENT_LIMIT = 200
