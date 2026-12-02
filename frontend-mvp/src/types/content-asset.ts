export type AssetCategory = '视频库' | '脚本库' | '镜头库' | '直播切片库' | '图片库' | '字体库'

export type AssetFieldSource = '上传填写' | '系统识别' | 'AI识别' | '关联引用'

export type AssetAuthorizationStatus = '授权生效中' | '永久授权' | '即将到期' | '授权已过期' | '无需授权'

export interface AssetDetailField {
  label: string
  value: string
  source: AssetFieldSource
}

export interface AssetDetailSection {
  title: string
  fields: AssetDetailField[]
}

export interface ContentAsset {
  id: string
  name: string
  category: AssetCategory
  type: string
  extension: string
  rating: number
  size: string
  brand: string
  classification: string
  auditStatus: '已通过' | '审核中' | '已驳回'
  aiStatus: '已识别' | '识别中' | '等待识别' | '无需识别'
  authorizationStatus: AssetAuthorizationStatus
  creator: string
  createdAt: string
  updatedAt: string
  directory: string
  tags: string[]
  preview: string
  detailSections: AssetDetailSection[]
}

export interface AssetDirectoryNode {
  label: string
  children?: AssetDirectoryNode[]
}

export interface AssetTagGroup {
  name: string
  options: string[]
}

/** 字体文件变体——同一字体家族下不同格式/字重/字形的单个文件。 */
export interface FontFileVariant {
  format: 'ttf' | 'otf' | 'woff' | 'woff2'
  weight?: string
  style?: string
  fileName: string
  size?: string
  /**
   * 字体包内的相对路径（源自 File.webkitRelativePath，如 MyFont/otf/Font-Medium.otf）。
   * 「一个字体包 = 一个文件夹」的层级凭此字段保留：清单与面包屑据此渲染，下载整包时按原层级打包 zip。
   */
  relativePath?: string
  /** 静态资源可达 URL，形如 /PORTL/fonts/{folder}/{fileName} */
  url: string
}

/** 授权时长方式：永久授权（默认）/ 限时授权（限时时才有起止日期）。 */
export type FontAuthType = '永久授权' | '限时授权'

/** 可见时长：上传表单单选，永久可见（默认）/ 3 天 / 7 天 / 15 天可见。 */
export type FontVisibilityDuration = '永久可见' | '3天可见' | '7天可见' | '15天可见'

export interface FontAssetAuthorizationPeriod {
  start: string
  end: string
}

export interface FontAsset {
  id: string
  name: string
  /** 横向预览图 URL：预览改为详情抽屉内实时渲染，不再上传静态图，仅历史数据可能保留 */
  previewUrl?: string
  /** 字体包文件名（含扩展名） */
  fontFile: string
  /** 展示用分类（子分类）：中文字体取两类捆绑标签之一（‘黑体 / 创意体’ | ‘宋体 / 楷体 / 行书 / 手写体’）；英文字体无子分类，直接回填大类本身‘英文字体’ */
  category: string
  /** 文件大小显示，如 "2.4 MB" */
  size: string
  authorizationStatus: AssetAuthorizationStatus
  /** 是否可商用 */
  commercialUse?: '是' | '否'
  /** 授权方式：永久授权 / 限时授权（限时授权时 authorizationPeriod 给出起止） */
  authType?: FontAuthType
  /** 授权期限（仅限时授权有值） */
  authorizationPeriod?: FontAssetAuthorizationPeriod
  /** 授权证明标识："已关联" | "未关联" */
  authorizationDoc?: string
  /** 可见时长（上传表单单选，缺省视为永久可见） */
  visibilityDuration?: FontVisibilityDuration
  /** 标签（上传时从内容中心标签组选取，历史数据与预置字体可为空） */
  tags?: string[]
  /** 素材描述（上传表单必填） */
  description?: string

  // ─── 真实字体库扩展字段（manifest 驱动 / 用户上传） ───

  /** 一级分类：中文字体 / 英文字体 */
  categoryTop?: '中文字体' | '英文字体'
  /** 二级分类（仅中文字体有值；英文字体无子分类，留空） */
  categorySub?: string
  /** 字体包文件夹名（如 smileysans），用于拼接静态资源 URL 与展示包层级 */
  folder?: string
  /** 字体包内全部文件（一个字体包=一个文件夹，含各格式与子目录，层级见 relativePath） */
  variants?: FontFileVariant[]
  /** 字体包名（整包下载时按原层级打包为 {fontPackage}.zip） */
  fontPackage?: string
}

/**
 * 字体上传弹窗提交给父级的载荷。
 * 字体二进制已由弹窗内 saveUploadedFont 落进 IndexedDB（包内全部字体文件，按 relativePath 保留层级），
 * 本载荷回传落库主键 id 与解析结果，让父级用同一 id 把字体并入网格、后续预览/下载据此定位二进制；
 * 授权时长以「永久授权 / 限时授权 + 起止日期」表达，素材描述必填。
 */
export interface FontUploadPayload {
  /** 字体名称（取自上传文件夹名，只读、不可手填） */
  name: string
  /** 展示用分类：中文字体取子分类，英文字体取大类本身 */
  category: string
  /** 一级分类：中文字体 / 英文字体 */
  categoryTop: FontTopCategory
  /** 二级分类（仅中文字体有值，英文字体为 undefined） */
  categorySub?: string
  /** 上传目录展示值（如「中文字体 › 黑体 / 创意体」），分类即由所选目录自动派生；本期不做目录新建/管理 */
  uploadDir?: string
  /** 字体包文件夹名（一个字体包=一个文件夹） */
  folder: string
  /** 主字体文件名（优先级 ttf>otf>woff>woff2，用于名称提取与预览） */
  fileName: string
  /** 字体包大小的展示串，如 "8.5 MB"；无大小信息时为「待识别」 */
  fileSize: string
  /** 是否可商用：单选可商用/不可商用 */
  commercialUse: '是' | '否'
  /** 授权时长：单选永久授权/限时授权 */
  authType: FontAuthType
  /** 授权期限开始日（YYYY-MM-DD），仅限时授权 */
  authorizationStart?: string
  /** 授权期限结束日（YYYY-MM-DD），仅限时授权 */
  authorizationEnd?: string
  /** 可见时长：单选项，必填且默认「永久可见」 */
  visibilityDuration: FontVisibilityDuration
  /** 标签：复用内容中心标签组，至少一个 */
  tags: string[]
  /** 素材描述（表单必填） */
  description: string
  /** 字体包内全部文件变体（含包内相对路径，供清单/面包屑与整包下载） */
  variants: FontFileVariant[]
  /** 字体包名（整包下载时按原层级打包 zip） */
  fontPackage: string
  /** saveUploadedFont 落库 IndexedDB 后回传的主键（FONT-UPLOAD-xxx），供父级并入网格与后续定位二进制 */
  id?: string
}

// ─── 字体分类常量（两级结构） ───

export const FONT_TOP_CATEGORIES = ['中文字体', '英文字体'] as const
export type FontTopCategory = (typeof FONT_TOP_CATEGORIES)[number]

/**
 * 两级分类权威口径：中文字体下只有两个「捆绑标签」分类（分类本身即这两个标签，不再下钻到旧六类）；
 * 英文字体无子分类（只到一级）。分类只到类目层，具体字体仅作数据条目。
 */
export const FONT_SUB_CATEGORIES_MAP: Record<FontTopCategory, string[]> = {
  中文字体: ['黑体 / 创意体', '宋体 / 楷体 / 行书 / 手写体'],
  英文字体: [],
}

/** 所有子分类的平铺列表（仅来自中文字体；英文字体无子分类） */
export const FONT_ALL_SUB_CATEGORIES: string[] = Object.values(FONT_SUB_CATEGORIES_MAP).flat()

/** 授权时长单选项（默认永久授权；选限时授权时出现日期时间范围选择器） */
export const FONT_AUTH_TYPES: FontAuthType[] = ['永久授权', '限时授权']

/** 可见时长单选项（默认永久可见） */
export const FONT_VISIBILITY_DURATIONS: FontVisibilityDuration[] = ['永久可见', '3天可见', '7天可见', '15天可见']
