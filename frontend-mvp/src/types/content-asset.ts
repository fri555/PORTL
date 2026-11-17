export type AssetCategory = '视频库' | '脚本库' | '镜头库' | '直播切片库' | '图片库'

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
