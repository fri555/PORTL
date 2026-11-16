import type { AssetCategory, AssetDetailField, AssetDirectoryNode, AssetTagGroup, ContentAsset } from '@/types/content-asset'

const poster = '/PORTL/assets/video-generation/element-replace/source-poster.png'
const personA = '/PORTL/assets/video-generation/element-replace/person-a.png'
const personB = '/PORTL/assets/video-generation/element-replace/person-b.png'

const field = (label: string, value: string, source: AssetDetailField['source']): AssetDetailField => ({ label, value, source })

const videoRelations = [
  field('关联脚本（含版本）', 'S-4001 · v2.1（冲锋衣开箱30s分镜脚本）', '关联引用'),
  field('镜头组成', 'S01 防水测试特写 · S02 模特走入雪地 · S03 拉链细节 · S04 雪山远景 · S05 实测与 CTA 定格', '关联引用'),
  field('引用素材', '模特 M-1002 · 场景模板 M-1005 · 商品图 A-2002 · BGM M-1006 · 音效 M-1008 · 切片 C-5003', '关联引用'),
  field('母带关系', 'V-3001 冲锋衣开箱-母带-3min', '关联引用'),
  field('出镜人物', 'M-1002 林小雨', '关联引用'),
]

const videoBasic = [
  field('内容类型', '视频', '系统识别'),
  field('归属库', '资产库 / 视频库', '系统识别'),
  field('归属文件夹', '冲锋衣系列', '上传填写'),
  field('审核状态', '已通过', '系统识别'),
  field('格式 / 大小', 'MP4 · 58 MB', '系统识别'),
  field('时长', '00:30', '系统识别'),
  field('比例', '9:16', '系统识别'),
  field('关联货号', 'PL-JF-2026-1103', '上传填写'),
  field('适用平台', '抖音', '上传填写'),
  field('创建人 / 创建时间', '阿哲 · 2026-11-03 19:11:26', '系统识别'),
]

const videoProperties = [
  field('视频类型', '成片', '上传填写'),
  field('制作方式', '混剪', '上传填写'),
  field('视频用途', '信息流素材', '上传填写'),
  field('分辨率 / 比例', '1080P · 1080×1920 · 9:16', '系统识别'),
  field('帧率', '30fps', '系统识别'),
  field('形状', '竖版', '系统识别'),
  field('视频封面', 'cover-V3002.jpg · 取帧 00:03', '上传填写'),
  field('字幕 / 工程文件', 'V3002.srt ／ V3002.prproj', '上传填写'),
  field('人物来源', '真人拍摄', '上传填写'),
  field('配音来源', 'AI 合成配音（需标识）', '上传填写'),
  field('命名编号', 'V-3002', '上传填写'),
  field('生成提示词', '—（真人实拍混剪，无生成环节）', '上传填写'),
  field('负向提示词', '—（真人实拍混剪，无生成环节）', '上传填写'),
  field('生成参数', '—（真人实拍混剪，无生成环节）', '系统识别'),
  field('提示词来源', '无提示词', '上传填写'),
  field('生成任务号', '—（真人实拍混剪，无生成环节）', '系统识别'),
  field('是否可商用', '是（引用素材授权均有效；模特肖像 2026-12-05 到期）', '上传填写'),
  field('素材描述', '15s 钩子 + 三段卖点 + CTA，剪自母带并混剪素材库片段', '上传填写'),
  field('可见保护期', '无保护', '上传填写'),
  field('开放日期', '2026-11-03', '系统识别'),
]

const videoAiContent = [
  field('台词内容', '00:00–00:03｜这件冲锋衣零下 20 度实测，水珠直接滚落\n00:03–00:08｜普通冲锋衣一淋就透，湿冷贴背\n00:08–00:20｜防水 10000mm，压胶拉链，可拆内胆', 'AI识别'),
  field('画面关键帧', '00:00–00:03｜水珠滚落特写，荷叶效应\n00:03–00:08｜雪山晨光侧逆光，模特走入雪坡\n00:08–00:14｜压胶防水拉链局部放大', 'AI识别'),
  field('画面文字', '00:08–00:20｜防水 10000mm · 压胶拉链 · 可拆内胆\n00:20–00:30｜零下20度实测 · 前500件立减100', 'AI识别'),
]

const videoAuthorization = [
  field('状态', '授权有效', '系统识别'),
  field('授权来源', '继承自 M-1002 模特-林小雨-正面全身', '关联引用'),
  field('说明', '肖像授权 2026-12-05 到期，到期前需续期或下架', '关联引用'),
]

const shotFields = (no: string, scene: string, movement: string, description: string, duration: string) => [
  field('镜号', no, '上传填写'),
  field('所属脚本', 'S-4001 · v2.1', '关联引用'),
  field('实际时长', duration, '系统识别'),
  field('景别', scene, 'AI识别'),
  field('运镜', movement, 'AI识别'),
  field('画面描述', description, 'AI识别'),
  field('口播文案', '这件冲锋衣零下 20 度实测，水珠直接滚落', 'AI识别'),
  field('字幕文案', '防水 10000mm', 'AI识别'),
  field('音效', '水滴声 · 衣料摩擦声', 'AI识别'),
  field('BGM', '秋冬上新BGM-轻快节奏', 'AI识别'),
  field('引用素材', '商品图 A-2002 / 场景模板 M-1005', '关联引用'),
  field('关联货号', 'PL-JF-2026-1103', '上传填写'),
]

const common = {
  rating: 4,
  brand: 'PeakLine',
  classification: '冲锋衣',
  auditStatus: '已通过' as const,
  aiStatus: '已识别' as const,
  creator: '小鹿',
  createdAt: '2026-11-03 19:11:26',
  updatedAt: '2026-11-13 19:11:26',
  directory: '资产库 / 镜头库 / 冲锋衣系列',
  tags: ['可复用素材', '户外', '冲锋衣'],
}

const shots: ContentAsset[] = [
  ['SH-4101', '防水测试特写', 'MP4', '12 MB', 'S01', '特写', '推', '水流冲在冲锋衣表面，水珠滚落形成荷叶效应', '3.4s', poster],
  ['SH-4102', '模特走入雪地', 'MOV', '18 MB', 'S02', '中景', '跟', '模特穿冲锋衣从雪坡走入画面，正面转向镜头', '5.2s', personA],
  ['SH-4103', '压胶拉链细节', 'MP4', '9 MB', 'S03', '大特写', '固定', '拉链局部裁切放大，花字标注压胶防水拉链', '6.0s', personB],
  ['SH-4104', '雪山远景横摇', 'AVI', '29 MB', 'S04', '全景', '摇', '雪山全景横摇，模特位于画面右下三分线', '5.9s', poster],
  ['SH-4105', '实测与 CTA 定格', 'WMV', '41 MB', 'S05', '近景', '固定', '冰水泼溅实测后切产品正面定格', '10.4s', personA],
  ['SH-4201', '鞋身侧影环绕', 'MP4', '62 MB', 'S01', '中景', '环绕', '鞋身 45 度环绕展示，侧光突出轮廓', '12.3s', personB],
  ['SH-4202', '鞋底纹路特写', 'FLV', '34 MB', 'S02', '大特写', '推', '鞋底纹路微距，配合水渍表现防滑', '14.0s', poster],
  ['SH-4203', '山路行走全景', 'MOV', '95 MB', 'S03', '全景', '跟', '山路行走跟拍，结尾切品牌标', '19.2s', personA],
].map(([id, name, extension, size, no, scene, movement, description, duration, preview], index) => ({
  ...common,
  id,
  name,
  category: '镜头库',
  type: '镜头',
  extension,
  size,
  rating: index % 3 === 0 ? 5 : 4,
  preview,
  detailSections: [{ title: '镜头信息', fields: shotFields(no, scene, movement, description, duration) }],
}))

const videos: ContentAsset[] = [
  ['V-3002', '冲锋衣开箱-30s竖版成片', 'MP4', '58 MB', poster, '信息流素材'],
  ['V-3001', '冲锋衣开箱-母带-3min', 'MOV', '486 MB', personA, '母带'],
  ['V-3005', '冲锋衣开箱-15s抖音变体', 'MP4', '29 MB', personB, '主图视频'],
  ['V-3003', '卫衣双11主图视频-15s', 'AVI', '32 MB', poster, '主图视频'],
  ['V-3004', '徒步鞋详情页视频-45s', 'WMV', '86 MB', personA, '详情页视频'],
].map(([id, name, extension, size, preview, classification], index) => ({
  ...common,
  id,
  name,
  category: '视频库' as const,
  type: '视频',
  extension,
  size,
  preview,
  classification,
  rating: 5 - (index % 2),
  directory: '资产库 / 视频库 / 冲锋衣系列',
  detailSections: [
    { title: '关联内容', fields: videoRelations },
    { title: '基础信息', fields: videoBasic },
    { title: '视频库属性', fields: videoProperties },
    { title: 'AI 识别内容', fields: videoAiContent },
    { title: '标签', fields: [] },
    { title: '授权状态', fields: videoAuthorization },
  ],
}))

const supporting: ContentAsset[] = [
  { ...common, id: 'S-4001', name: '冲锋衣开箱30s分镜脚本', category: '脚本库', type: '文档', extension: 'DOCX', size: '32 KB', preview: poster, classification: '分镜脚本', aiStatus: '无需识别', directory: '资产库 / 脚本库 / 冲锋衣系列', detailSections: [{ title: '脚本信息', fields: [field('脚本版本', 'v2.1', '上传填写'), field('镜头清单', 'S01–S05', '关联引用')] }] },
  { ...common, id: 'C-5003', name: '直播切片-卫衣上身效果-30s', category: '直播切片库', type: '视频', extension: 'MP4', size: '41 MB', preview: personB, classification: '试用演示', directory: '资产库 / 直播切片库 / 11月直播', detailSections: [{ title: '切片信息', fields: [field('直播回放 ID', 'LIVE-1024', '关联引用'), field('语音转写文本', '这个卫衣是 380 克重磅摇粒绒', 'AI识别')] }] },
  { ...common, id: 'A-2002', name: '冲锋衣场景图-雪景氛围', category: '图片库', type: '图片', extension: 'JPG', size: '3.6 MB', preview: personA, classification: '场景图', directory: '资产库 / 图片库 / 冲锋衣系列', detailSections: [{ title: '图片信息', fields: [field('图片用途', '场景图', '上传填写'), field('分辨率', '1600×2000', '系统识别')] }] },
]

export const initialContentAssets: ContentAsset[] = [...shots, ...videos, ...supporting]

export const assetCategories: AssetCategory[] = ['视频库', '脚本库', '镜头库', '直播切片库', '图片库']

export const assetDirectories: AssetDirectoryNode[] = [
  { label: '视频库', children: [{ label: '冲锋衣系列' }, { label: '徒步鞋详情页' }, { label: '卫衣双11' }] },
  { label: '脚本库', children: [{ label: '冲锋衣系列' }, { label: '徒步鞋详情页' }] },
  { label: '镜头库', children: [{ label: '冲锋衣系列' }, { label: '徒步鞋详情页' }, { label: '直播拆条' }] },
  { label: '直播切片库', children: [{ label: '11月直播' }, { label: '历史直播' }] },
  { label: '图片库', children: [{ label: '冲锋衣系列' }, { label: '徒步鞋详情页' }] },
]

export const assetTagGroups: AssetTagGroup[] = [
  { name: '用途', options: ['可复用素材', '可分发内容', '信息流素材', '主图视频'] },
  { name: '业务', options: ['秋冬上新', '双11', '新品首发', '直播拆条'] },
  { name: '场景', options: ['户外', '棚拍', '雪山', '直播间'] },
  { name: '品类', options: ['冲锋衣', '徒步鞋', '卫衣', '板鞋'] },
  { name: '平台', options: ['抖音', '天猫', '小红书', '视频号'] },
]
