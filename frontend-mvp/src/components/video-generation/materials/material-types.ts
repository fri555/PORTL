/**
 * 素材管理抽屉的共享类型。
 * VideoGenerateConfig（人物/场景/物品/视频/音频 5 tab）与
 * PromptConfig（人物/场景/物品 3 tab）共用同一抽屉组件。
 */
export type MaterialCategory = '人物' | '场景' | '物品' | '视频' | '音频'

export interface DrawerMaterial {
  name: string
  uri: string
  type?: string
  /** 货号拼接任务的临时项，提交前由父级过滤 */
  stitching?: boolean
  /** 归属抽屉 tab；缺省按 type 推导（image→物品、video→视频、audio→音频） */
  category?: MaterialCategory
  /** 加入抽屉的来源，决定卡片下方状态标签（本地添加=已添加，任务/货号导入=已导入） */
  source?: MaterialSource
  /** 来源素材的本名（文件名 / 任务名 / 货号图名），抽屉卡片悬浮提示用 */
  origin?: string
  /** 人物类素材的真人认证状态（原型里本地添加的人物图默认视为认证通过） */
  verified?: boolean
}

/** 素材加入抽屉的四条通路（除本地添加外，卡片状态标签统一显示「已导入」） */
export type MaterialSource = 'local' | 'task' | 'hang' | 'asset'

/** 抽屉 tab 全集（图片类在前，与线上素材管理抽屉顺序一致） */
export const IMAGE_CATEGORIES: MaterialCategory[] = ['人物', '场景', '物品']
export const VIDEO_GENERATE_TABS: MaterialCategory[] = [...IMAGE_CATEGORIES, '视频', '音频']
export const PROMPT_TABS: MaterialCategory[] = [...IMAGE_CATEGORIES]
