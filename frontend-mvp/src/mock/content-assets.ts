import type { AssetCategory, AssetDetailField, AssetDirectoryNode, AssetTagGroup, ContentAsset, FontAsset } from '@/types/content-asset'

const poster = '/PORTL/assets/video-generation/element-replace/source-poster.png'
const personA = '/PORTL/assets/video-generation/element-replace/person-a.png'
const personB = '/PORTL/assets/video-generation/element-replace/person-b.png'

const field = (label: string, value: string, source: AssetDetailField['source']): AssetDetailField => ({ label, value, source })

interface VideoDetailMock {
  id: string
  name: string
  extension: string
  size: string
  preview: string
  classification: string
  duration: string
  ratio: string
  resolution: string
  fps: string
  folder: string
  itemCode: string
  platform: string
  creator: string
  createdAt: string
  videoType: string
  productionMethod: string
  videoUse: string
  cover: string
  projectFiles: string
  characterSource: string
  voiceSource: string
  transcript: string
  keyframes: string
  screenText: string
  prompt: string
  negativePrompt: string
  parameters: string
  promptSource: string
  commercial: string
  description: string
  protection: string
  openDate: string
  relations: AssetDetailField[]
  generationTask?: string
}

const videoBasic = (video: VideoDetailMock) => [
  field('内容类型', '视频', '系统识别'),
  field('归属库', '资产库 / 视频库', '系统识别'),
  field('归属文件夹', video.folder, '上传填写'),
  field('审核状态', '已通过', '系统识别'),
  field('格式 / 大小', `${video.extension} · ${video.size}`, '系统识别'),
  field('时长', video.duration, '系统识别'),
  field('比例', video.ratio, '系统识别'),
  field('关联货号', video.itemCode, '上传填写'),
  field('适用平台', video.platform, '上传填写'),
  field('创建人', `${video.creator} · ${video.createdAt}`, '系统识别'),
]

const videoProperties = (video: VideoDetailMock) => [
  field('视频类型', video.videoType, '上传填写'),
  field('制作方式', video.productionMethod, '上传填写'),
  field('时长', video.duration, '系统识别'),
  field('分辨率 / 比例', `${video.resolution} · ${video.ratio}`, '系统识别'),
  field('视频用途', video.videoUse, '上传填写'),
  field('视频封面', video.cover, '上传填写'),
  field('字幕 / 工程文件', video.projectFiles, '上传填写'),
  field('帧率', video.fps, '系统识别'),
  field('人物来源', video.characterSource, '上传填写'),
  field('配音来源', video.voiceSource, '上传填写'),
  field('命名编号', video.id, '上传填写'),
  field('台词内容（分段时间轴）', video.transcript, 'AI识别'),
  field('画面关键帧（按镜头）', video.keyframes, 'AI识别'),
  field('画面文字（字幕·卖点·价格）', video.screenText, 'AI识别'),
  field('生成提示词', video.prompt, '上传填写'),
  field('负向提示词', video.negativePrompt, '上传填写'),
  field('生成参数', video.parameters, '系统识别'),
  field('提示词来源', video.promptSource, '上传填写'),
  field('是否可商用', video.commercial, '上传填写'),
  field('素材描述', video.description, '上传填写'),
  field('可见保护期', video.protection, '上传填写'),
  field('开放日期', video.openDate, '系统识别'),
]

const videoAuthorization = [
  field('状态', '授权有效', '关联引用'),
  field('授权来源', '继承自 M-1002 模特-林小雨-正面全身', '关联引用'),
  field('说明', '肖像授权 2026-12-05 到期，到期前需续期或下架', '关联引用'),
]

const videoDetailSections = (video: VideoDetailMock) => [
  ...(video.generationTask ? [{ title: '生成来源', fields: [field('生成任务', video.generationTask, '系统识别')] }] : []),
  { title: '关联内容', fields: video.relations },
  { title: '基础信息', fields: videoBasic(video) },
  { title: '视频库属性', fields: videoProperties(video) },
  { title: '标签', fields: [] },
  { title: '授权状态', fields: videoAuthorization },
]

interface BasicDetailMock {
  type: string
  category: AssetCategory
  directory: string
  auditStatus: ContentAsset['auditStatus']
  extension: string
  size: string
  metricLabel?: '时长' | '尺寸'
  metric?: string
  ratio?: string
  itemCode: string
  platform?: string
  creator: string
  createdAt: string
}

const basicFields = (item: BasicDetailMock) => [
  field('内容类型', item.type, '系统识别'),
  field('归属库', `资产库 / ${item.category}`, '系统识别'),
  field('归属文件夹', item.directory, '上传填写'),
  field('审核状态', item.auditStatus, '系统识别'),
  field('格式 / 大小', `${item.extension} · ${item.size}`, '系统识别'),
  ...(item.metricLabel && item.metric ? [field(item.metricLabel, item.metric, '系统识别')] : []),
  ...(item.ratio ? [field('比例', item.ratio, '系统识别')] : []),
  field('关联货号', item.itemCode, '上传填写'),
  ...(item.platform ? [field('适用平台', item.platform, '上传填写')] : []),
  field('创建人', `${item.creator} · ${item.createdAt}`, '系统识别'),
]

const authorizationFields = (status: ContentAsset['authorizationStatus'], source: string, note?: string) => [
  field('状态', status, '关联引用'),
  field('授权来源', source, '关联引用'),
  ...(note ? [field('说明', note, '关联引用')] : []),
]

const shotSpeech: Record<string, string> = {
  'SH-4101': '00:00–00:03  口播·旁白｜这件冲锋衣零下 20 度实测，水珠直接滚落',
  'SH-4102': '00:00–00:05  口播·旁白｜普通冲锋衣一淋就透，湿冷贴背',
  'SH-4105': '00:00–00:05  口播·旁白｜冰水泼上去，里面还是干的\n00:05–00:10  口播·旁白｜点击左下角，链接就在那里',
}

const shotSubtitle: Record<string, string> = {
  'SH-4101': '00:01–00:03  防水 10000mm',
  'SH-4105': '00:05–00:10  点击左下角 · 新品立减 100',
}

const shotSound: Record<string, string> = {
  'SH-4101': '水滴声 · 衣料摩擦声',
  'SH-4102': '踩雪声 · 环境风声',
  'SH-4103': '—（素材复用，无独立音轨）',
  'SH-4104': '雪山环境风声',
  'SH-4105': '泼水声 · 转场唰',
  'SH-4201': '棚拍环境底噪',
  'SH-4202': '水滴声 · 鞋底摩擦声',
  'SH-4203': '山路脚步声 · 环境风声',
}

const shotBgm: Record<string, string> = {
  'SH-4101': '秋冬上新BGM-轻快节奏',
  'SH-4102': '秋冬上新BGM-轻快节奏',
  'SH-4103': '—（素材复用，无独立音轨）',
  'SH-4104': '—（无 BGM · 环境音纪实）',
  'SH-4105': '秋冬上新BGM-轻快节奏',
  'SH-4201': '—（无 BGM · 棚拍原声）',
  'SH-4202': '—（无 BGM · 产品实拍）',
  'SH-4203': 'Trail Motion · 轻节奏',
}

const shotRelations = (id: string) => {
  const isJacket = id.startsWith('SH-41')
  const script = isJacket
    ? 'S-4001 · 冲锋衣开箱30s分镜脚本 · v2.1'
    : 'S-4002 · 徒步鞋详情页脚本 · v1.0'
  const refs: Record<string, string> = {
    'SH-4101': 'A-2002 · 冲锋衣场景图-雪景氛围 · M-1005 · 场景模板-雪山晨光',
    'SH-4102': 'M-1002 · 模特-林小雨-正面全身 · M-1005 · 场景模板-雪山晨光',
    'SH-4103': 'A-2002 · 冲锋衣场景图-雪景氛围（局部裁切）',
    'SH-4104': 'M-1005 · 场景模板-雪山晨光 · M-1007 · 生图案例-雪山冲锋衣',
    'SH-4105': 'A-2002 · 冲锋衣场景图-雪景氛围 · M-1002 · 模特-林小雨-正面全身',
    'SH-4201': 'M-1003 · 模特-陈昊-侧面',
    'SH-4202': 'A-2004 · 徒步鞋鞋底-俯拍细节',
    'SH-4203': 'M-1003 · 模特-陈昊-侧面 · 场景模板-山路晨雾',
  }
  return [
    field('所属脚本', script, '关联引用'),
    field('引用素材', refs[id] ?? '暂无引用素材', '关联引用'),
    ...(id === 'SH-4103' ? [field('素材文件', 'A-2002 · 冲锋衣场景图-雪景氛围（局部裁切）', '关联引用')] : []),
  ]
}

const shotDetailSections = (shot: {
  id: string
  extension: string
  size: string
  no: string
  scene: string
  movement: string
  description: string
  duration: string
  directory: string
  auditStatus: ContentAsset['auditStatus']
  authorizationStatus: ContentAsset['authorizationStatus']
}) => {
  const isJacket = shot.id.startsWith('SH-41')
  const authorizationSource = shot.authorizationStatus === '无需授权'
    ? '无需授权'
    : shot.authorizationStatus === '即将到期'
      ? '继承自 M-1002 · 模特-林小雨-正面全身'
      : '继承自关联人物与商品素材'
  return [
    { title: '关联内容', fields: shotRelations(shot.id) },
    { title: '基础信息', fields: basicFields({
      type: '镜头', category: '镜头库', directory: shot.directory, auditStatus: shot.auditStatus,
      extension: shot.extension, size: shot.size, metricLabel: '时长', metric: shot.duration,
      itemCode: isJacket ? 'PL-JF-2026-1103' : 'TX-SH-2026-1029', creator: '小鹿', createdAt: '2026-11-03 19:11:26',
    }) },
    { title: '镜头库属性', fields: [
      field('镜号', shot.no, '上传填写'),
      field('实际时长', shot.duration, '系统识别'),
      field('景别', shot.scene, 'AI识别'),
      field('运镜', shot.movement, 'AI识别'),
      field('画面描述', shot.description, 'AI识别'),
      field('实现方式', shot.id === 'SH-4103' ? '素材复用' : '实拍', '上传填写'),
      field('口播文案（说话人·分段时间轴）', shotSpeech[shot.id] ?? '—（无口播）', 'AI识别'),
      field('字幕文案（画面内嵌）', shotSubtitle[shot.id] ?? '—（无画面字幕）', 'AI识别'),
      field('音效（AI 识别）', shotSound[shot.id] ?? '—', 'AI识别'),
      field('BGM（AI 识别）', shotBgm[shot.id] ?? '—', 'AI识别'),
      field('生成提示词', '—（实拍，不适用）', '关联引用'),
      field('可复用标记', '是', '上传填写'),
    ] },
    { title: '标签', fields: [] },
    { title: '授权状态', fields: authorizationFields(
      shot.authorizationStatus,
      authorizationSource,
      shot.authorizationStatus === '即将到期' ? '引用模特林小雨，肖像授权 2026-12-05 到期' : undefined,
    ) },
  ]
}

const common = {
  rating: 4,
  brand: 'PeakLine',
  classification: '冲锋衣',
  auditStatus: '已通过' as const,
  aiStatus: '已识别' as const,
  authorizationStatus: '无需授权' as const,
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
].map(([id, name, extension, size, no, scene, movement, description, duration, preview], index) => {
  const authorizationStatus = id === 'SH-4102' ? '即将到期' as const : (id === 'SH-4201' || id === 'SH-4203') ? '授权生效中' as const : '无需授权' as const
  const directory = id.startsWith('SH-41') ? '资产库 / 镜头库 / 冲锋衣系列' : '资产库 / 镜头库 / 徒步鞋详情页'
  return {
    ...common,
    id,
    name,
    category: '镜头库',
    type: '镜头',
    extension,
    size,
    rating: index % 3 === 0 ? 5 : 4,
    authorizationStatus,
    directory,
    preview,
    detailSections: shotDetailSections({
      id, extension, size, no, scene, movement, description, duration, directory,
      auditStatus: common.auditStatus,
      authorizationStatus,
    }),
  }
})

const videoMocks: VideoDetailMock[] = [
  {
    id: 'V-3002', name: '冲锋衣开箱-30s竖版成片', extension: 'MP4', size: '58 MB', preview: poster, classification: '信息流素材',
    duration: '00:30', ratio: '9:16', resolution: '1080×1920', fps: '30fps', folder: '冲锋衣系列', itemCode: 'PL-JF-2026-1103', platform: '抖音', creator: '阿哲', createdAt: '2026-11-03 19:11:26',
    videoType: '成片', productionMethod: '混剪', videoUse: '信息流素材', cover: 'cover-V3002.jpg · 取帧 00:03', projectFiles: 'V3002.srt ／ V3002.prproj', characterSource: '真人拍摄', voiceSource: 'AI 合成配音（需标识）',
    transcript: '00:00–00:03  这件冲锋衣零下 20 度实测，水珠直接滚落\n00:03–00:08  普通冲锋衣一淋就透，湿冷贴背\n00:08–00:20  防水 10000mm，压胶拉链，可拆内胆\n00:20–00:30  冰水泼溅实测，产品定格，点击左下角小黄车',
    keyframes: '00:00–00:03  S01 防水测试特写｜水珠滚落特写，荷叶效应\n00:03–00:08  S02 模特走入雪地｜雪山晨光侧逆光，模特穿冲锋衣走入雪坡\n00:08–00:14  S03 拉链细节｜压胶防水拉链局部裁切放大\n00:14–00:20  S04 雪山远景｜雪山全景横摇，模特位于右下三分线\n00:20–00:30  S05 实测与 CTA 定格｜冰水泼溅实测，产品正面定格',
    screenText: '00:08–00:20  防水 10000mm · 压胶拉链 · 可拆内胆\n00:20–00:30  零下20度实测 · 前500件立减100 · 左下角小黄车',
    prompt: '—（真人实拍混剪，无生成环节）', negativePrompt: '—（真人实拍混剪，无生成环节）', parameters: '—（真人实拍混剪，无生成环节）', promptSource: '无提示词', commercial: '是（引用素材授权均有效；模特肖像 2026-12-05 到期）', description: '15s 钩子 + 三段卖点 + CTA，剪自母带并混剪素材库片段', protection: '无保护', openDate: '2026-11-03',
    relations: [field('关联脚本', 'S-4001 · 冲锋衣开箱30s分镜脚本 · v2.1', '关联引用'), field('镜头组成', 'S01 防水测试特写 · S02 模特走入雪地 · S03 拉链细节 · S04 雪山远景 · S05 实测与 CTA 定格', '关联引用'), field('引用素材', '场景模板 M-1005 · 商品图 A-2002 · BGM M-1006 · 音效 M-1008 · 切片 C-5003', '关联引用'), field('出镜人物', 'M-1002 · 模特-林小雨-正面全身', '关联引用'), field('母带', 'V-3001 · 冲锋衣开箱-母带-3min', '关联引用')],
  },
  {
    id: 'V-3001', name: '冲锋衣开箱-母带-3min', extension: 'MOV', size: '486 MB', preview: personA, classification: '母带',
    duration: '03:12', ratio: '9:16', resolution: '1080×1920', fps: '25fps', folder: '冲锋衣系列', itemCode: 'PL-JF-2026-1103', platform: '抖音', creator: '阿哲', createdAt: '2026-11-03 18:42:10',
    videoType: '母带', productionMethod: '实拍', videoUse: '其他', cover: 'cover-V3001.jpg · 取帧 00:05', projectFiles: '—（母带无字幕）／ V3001.prproj', characterSource: '真人拍摄', voiceSource: '真人原声', transcript: '—（未生成分段台词）', keyframes: '00:12–00:15  S01 防水测试｜水流冲衣面，水珠滚落\n00:15–00:20  S02 模特走入雪地｜雪山晨光侧逆光', screenText: '—（无画面文字）', prompt: '—（实拍，无生成环节）', negativePrompt: '—（实拍，无生成环节）', parameters: '—（实拍，无生成环节）', promptSource: '无提示词', commercial: '是（模特肖像授权期内）', description: '冲锋衣开箱原始母带，供下游成片和镜头拆解使用', protection: '无保护', openDate: '2026-11-03',
    relations: [field('关联脚本', 'S-4001 · 冲锋衣开箱30s分镜脚本 · v2.1', '关联引用'), field('引用素材', '场景模板 M-1005 · BGM M-1006', '关联引用'), field('出镜人物', 'M-1002 · 模特-林小雨-正面全身', '关联引用')],
  },
  {
    id: 'V-3005', name: '冲锋衣开箱-15s抖音变体', extension: 'MP4', size: '29 MB', preview: personB, classification: '主图视频',
    duration: '00:15', ratio: '9:16', resolution: '1080×1920', fps: '30fps', folder: '冲锋衣系列', itemCode: 'PL-JF-2026-1103', platform: '抖音', creator: '阿哲', createdAt: '2026-11-04 10:08:35',
    videoType: '变体', productionMethod: '混剪', videoUse: '主图视频', cover: 'cover-V3005.jpg · 取帧 00:02', projectFiles: 'V3005.srt ／ V3005.prproj', characterSource: '真人拍摄', voiceSource: '无配音', transcript: '00:00–00:03  这件冲锋衣零下 20 度实测\n00:03–00:15  冰水泼溅实测，点击左下角小黄车', keyframes: '00:00–00:03  S01 防水测试特写\n00:03–00:08  S03 拉链细节\n00:08–00:15  S05 实测与 CTA 定格', screenText: '00:00–00:03  零下20度实测\n00:08–00:15  左下角小黄车 · 前500件立减100', prompt: '—（真人实拍混剪，无生成环节）', negativePrompt: '—（真人实拍混剪，无生成环节）', parameters: '—（真人实拍混剪，无生成环节）', promptSource: '无提示词', commercial: '是（继承成片授权关系）', description: '30s 成片压缩为 15s 抖音主图变体', protection: '无保护', openDate: '2026-11-04',
    relations: [field('关联脚本', 'S-4001 · 冲锋衣开箱30s分镜脚本 · v2.1', '关联引用'), field('镜头组成', 'S01 防水测试特写 · S03 拉链细节 · S05 实测与 CTA 定格', '关联引用'), field('引用素材', 'BGM M-1006', '关联引用'), field('出镜人物', 'M-1002 · 模特-林小雨-正面全身', '关联引用'), field('所属成片', 'V-3002 · 冲锋衣开箱-30s竖版成片', '关联引用')],
  },
  {
    id: 'V-3003', name: '卫衣双11主图视频-15s', extension: 'AVI', size: '32 MB', preview: poster, classification: '主图视频',
    duration: '00:15', ratio: '1:1', resolution: '800×800', fps: '24fps', folder: '卫衣', itemCode: 'UT-HD-2026-1102', platform: '天猫', creator: '多多', createdAt: '2026-11-02 16:20:08',
    videoType: '成片', productionMethod: 'AIGC 图生视频', videoUse: '主图视频', cover: 'cover-V3003.jpg · 取帧 00:00', projectFiles: '—（无字幕）／ V3003.timeline.json', characterSource: '无人物', voiceSource: '无配音', transcript: '—（无人声 / 无字幕）', keyframes: '00:00–00:15  单镜头推近｜白底深灰连帽卫衣平铺，镜头推近面料绒感纹理', screenText: '00:00–00:15  双11 前500件立减100', prompt: '白色无缝背景，深灰连帽卫衣平铺居中，镜头从全身平铺缓慢推近至胸部面料纹理细节，左上方柔光，商业产品广告质感，8k 超清细节。', negativePrompt: '文字、水印、logo、形态变形、多余结构、模糊、低分辨率、过度褶皱', parameters: 'MotionCraft v2 · seed 884512 · 15s · 1:1 · 24fps · 首帧 M-1001', promptSource: '引用模板后人工改写（P-6002 v3）', commercial: '是（引用素材授权有效）', description: '卫衣双11白底主图视频，突出面料纹理与促销信息', protection: '永久保护 · 仅内容部', openDate: '2026-11-02', generationTask: 'T-88510 · MotionCraft v2（图生视频）',
    relations: [field('关联脚本', '未关联脚本', '关联引用'), field('引用素材', 'M-1001 · 连帽卫衣男款-正面白底视图 · P-6002 Prompt 模板 · M-1006 BGM', '关联引用'), field('出镜人物', '无人物出镜', '关联引用')],
  },
  {
    id: 'V-3004', name: '徒步鞋详情页视频-45s', extension: 'WMV', size: '86 MB', preview: personA, classification: '详情页视频',
    duration: '00:45', ratio: '16:9', resolution: '1920×1080', fps: '25fps', folder: '徒步鞋系列', itemCode: 'TX-SH-2026-1029', platform: '天猫', creator: '阿哲', createdAt: '2026-10-29 14:36:20',
    videoType: '成片', productionMethod: '实拍', videoUse: '详情页视频', cover: 'cover-V3004.jpg · 取帧 00:06', projectFiles: 'V3004.srt ／ V3004.prproj', characterSource: '真人拍摄', voiceSource: '真人原声', transcript: '00:00–00:12  这双鞋的大底纹路，走山路不打滑\n00:12–00:26  鞋面走线与鞋底纹路，湿滑路面抓地\n00:26–00:45  湿滑石板路抓地实测，结尾品牌标与购买入口', keyframes: '00:00–00:12  S01 鞋身侧影｜鞋身 45 度环绕展示\n00:12–00:26  S02 鞋底纹路特写｜水渍与细沙颗粒\n00:26–00:45  S03 山路行走全景｜湿滑石板路跟拍', screenText: '00:26–00:45  抓地实测 · 湿滑路面不打滑', prompt: '—（实拍，无生成环节）', negativePrompt: '—（实拍，无生成环节）', parameters: '—（实拍，无生成环节）', promptSource: '无提示词', commercial: '是（模特与商品图授权有效）', description: '徒步鞋详情页卖点视频，展示鞋底抓地与山路实测', protection: '无保护', openDate: '2026-10-29',
    relations: [field('关联脚本', 'S-4002 · 徒步鞋详情页脚本 · v1.0', '关联引用'), field('镜头组成', 'S01 鞋身侧影 · S02 鞋底纹路特写 · S03 山路行走全景', '关联引用'), field('引用素材', 'A-2004 · 徒步鞋鞋底-俯拍细节', '关联引用'), field('出镜人物', 'M-1003 · 模特-陈昊-侧面', '关联引用'), field('母带', 'V-3007 · 徒步鞋详情页-母带-50s', '关联引用')],
  },
]

const videos: ContentAsset[] = videoMocks.map((video, index) => ({
  ...common,
  id: video.id,
  name: video.name,
  category: '视频库' as const,
  type: '视频',
  extension: video.extension,
  size: video.size,
  preview: video.preview,
  classification: video.classification,
  rating: 5 - (index % 2),
  authorizationStatus: index === 1 ? '永久授权' as const : '授权生效中' as const,
  directory: `资产库 / 视频库 / ${video.folder}`,
  detailSections: videoDetailSections(video),
}))

const scriptDetailSections = () => [
  { title: '关联内容', fields: [
    field('镜头清单', 'SH-4101 S01 防水测试特写 · SH-4102 S02 模特走入雪地 · SH-4103 S03 拉链细节 · SH-4104 S04 雪山远景 · SH-4105 S05 实测与 CTA 定格', '关联引用'),
    field('产出视频', 'V-3002 · 冲锋衣开箱-30s竖版成片 · V-3005 · 冲锋衣开箱-15s抖音变体', '关联引用'),
  ] },
  { title: '基础信息', fields: basicFields({
    type: '文档', category: '脚本库', directory: '资产库 / 脚本库 / 冲锋衣系列', auditStatus: '已通过',
    extension: 'DOCX', size: '32 KB', itemCode: 'PL-JF-2026-1103', platform: '抖音', creator: '小鹿', createdAt: '2026-11-03 19:11:26',
  }) },
  { title: '脚本库属性', fields: [
    field('脚本类型', '分镜脚本', '上传填写'),
    field('脚本版本', 'v2.1', '上传填写'),
    field('脚本族', 'SF-2201（同族 3 个版本：v1.0 / v2.0 / v2.1，仅本版为当前版）', '系统识别'),
    field('是否当前版本', '是', '系统识别'),
    field('版本说明', 'v2.1：钩子由提问式改为价格对比式；卖点段从 2 个加到 3 个；总时长由 45s 压到 30s，砍掉片尾门店信息', '上传填写'),
    field('时长规划', '30 秒（S01–S05 计划时长合计；实际合计 30.9s）', '系统识别'),
    field('结构分段', '① 钩子 0–3s｜零下 20 度，这件冲锋衣扛得住吗｜S01\n② 痛点 3–8s｜普通冲锋衣一淋就透，湿冷贴背｜S02\n③ 卖点 8–20s｜防水 10000mm · 压胶拉链 · 可拆内胆｜S03–S04\n④ 证明＋CTA 20–30s｜冰水泼溅实测 → 产品定格「左下角小黄车」｜S05', '上传填写'),
    field('适用用途', '信息流素材 · 主图视频', '上传填写'),
    field('适配比例', '9:16', '上传填写'),
    field('脚本来源', '人工撰写', '上传填写'),
    field('参考素材', '对标视频：抖音·冲锋衣冰水测试（外部链接，120w 赞）\n卖点文档：PeakLine 冲锋衣 SPU 卖点页（商品库）', '关联引用'),
    field('生成提示词', '—（人工撰写，不适用）', '关联引用'),
    field('口播字数', '—（分镜脚本不适用）', '系统识别'),
    field('语速', '—（分镜脚本不适用）', '上传填写'),
    field('脚本正文', '附件：冲锋衣开箱30s分镜脚本_v2.1.docx（32 KB · 4 页，含手绘分镜图）', '上传填写'),
    field('页数', '4', '系统识别'),
    field('素材描述', '抖音信息流主推脚本，绑定 v2.1 后不再回溯', '上传填写'),
    field('可见保护期', '无保护', '上传填写'),
  ] },
  { title: '标签', fields: [] },
  { title: '授权状态', fields: authorizationFields('无需授权', '无需授权') },
]

const clipDetailSections = () => [
  { title: '关联内容', fields: [
    field('关联脚本', 'S-4003 · 卫衣口播脚本 · v1.3 · 关联段落 P01', '关联引用'),
    field('直播回放', 'LIVE-1024 · 10月24日专场直播回放', '关联引用'),
    field('转写脚本', 'C-5003_AI转写脚本.txt · AI 生成（口播 / 字幕 / 音效 / BGM）', 'AI识别'),
  ] },
  { title: '基础信息', fields: basicFields({
    type: '视频', category: '直播切片库', directory: '资产库 / 直播切片库 / 11月直播', auditStatus: '已通过',
    extension: 'MP4', size: '41 MB', metricLabel: '时长', metric: '00:30', ratio: '9:16', itemCode: 'UT-HD-2026-1102', platform: '抖音', creator: '阿哲', createdAt: '2026-11-03 19:11:26',
  }) },
  { title: '直播切片库属性', fields: [
    field('母带时间码', '00:08:12–00:08:42', '系统识别'),
    field('切片类型', '试用演示', '上传填写'),
    field('关联段落号', 'P01（卖点直述段：加绒不臃肿）', '关联引用'),
    field('出镜人物', 'M-1003 · 陈昊（模特档案）', '关联引用'),
    field('时长', '00:30', '系统识别'),
    field('口播文案（说话人·分段时间轴）', '00:00–00:15  口播·模特｜这个卫衣是 380 克重磅摇粒绒，你看这个垂感\n00:15–00:30  口播·模特｜肩线是落肩设计，穿起来不显肩宽', 'AI识别'),
    field('字幕文案（画面内嵌）', '00:05–00:12  380g 重磅摇粒绒', 'AI识别'),
    field('音效（AI 识别）', '布料摩擦声 · 直播间环境底噪', 'AI识别'),
    field('BGM（AI 识别）', '—（直播原声 · 无 BGM）', 'AI识别'),
  ] },
  { title: '标签', fields: [] },
  { title: '授权状态', fields: authorizationFields('授权生效中', '直接授权 · 直播回放与出镜人物授权有效') },
]

const imageDetailSections = () => [
  { title: '生成来源', fields: [field('生成任务', 'T-88231 · DreamEngine v3', '系统识别')] },
  { title: '关联内容', fields: [
    field('引用素材', 'M-1002 · 模特-林小雨-正面全身 · M-1007 · 生图案例-雪山冲锋衣 · P-6001 · 雪山晨光·侧逆光氛围词', '关联引用'),
  ] },
  { title: '基础信息', fields: basicFields({
    type: '图片', category: '图片库', directory: '资产库 / 图片库 / 冲锋衣系列', auditStatus: '已通过',
    extension: 'JPG', size: '3.6 MB', metricLabel: '尺寸', metric: '1600×2000', ratio: '4:5', itemCode: 'PL-JF-2026-1103', platform: '抖音', creator: '多多', createdAt: '2026-10-24 10:18:35',
  }) },
  { title: '图片库属性', fields: [
    field('图片用途', '场景图', '上传填写'),
    field('提示词来源', '引用模板后人工改写（P-6001 → 加入模特回望动作）', '上传填写'),
    field('生成提示词', '雪山晨光场景，低角度仰拍。主体：模特身着深色冲锋衣站在雪坡中段，身体略向右转回望镜头。环境：清晨雪坡，远处山脊被晨光点亮。光线：45° 侧逆光，雪面冷调柔光补光。镜头：85mm，f/2.0，浅景深。画质：8k 细节，商业户外广告色调。', '关联引用'),
    field('负向提示词', '文字、水印、logo、面部畸变、多余手指、低分辨率', '关联引用'),
    field('生成参数', 'DreamEngine v3 · seed 421877 · 30 步 · Euler a · 3:4 · 参考图 M-1004 + M-1007 · 重绘幅度 0.45', '关联引用'),
    field('命名编号', '—', '上传填写'),
    field('模特来源', '引用模特库 · 林小雨（M-1002）', '关联引用'),
    field('出镜模特', '林小雨', '关联引用'),
    field('OCR 文本', '防风防水 · 零下20度实测', 'AI识别'),
    field('是否可商用', '是（模特肖像授权 2026-12-05 到期，需在到期前下架或续期）', '关联引用'),
    field('可见保护期', '15 天', '上传填写'),
    field('开放日期', '2026-11-08', '系统识别'),
  ] },
  { title: '标签', fields: [] },
  { title: '授权状态', fields: authorizationFields('即将到期', '继承自 M-1002 · 模特-林小雨-正面全身', '肖像授权 2026-12-05 到期，到期前需续期或下架') },
]

const supporting: ContentAsset[] = [
  { ...common, id: 'S-4001', name: '冲锋衣开箱30s分镜脚本', category: '脚本库', type: '文档', extension: 'DOCX', size: '32 KB', preview: poster, classification: '分镜脚本', aiStatus: '无需识别', directory: '资产库 / 脚本库 / 冲锋衣系列', tags: ['可复用素材', '冲锋衣'], detailSections: scriptDetailSections() },
  { ...common, id: 'C-5003', name: '直播切片-卫衣上身效果-30s', category: '直播切片库', type: '视频', extension: 'MP4', size: '41 MB', preview: personB, classification: '试用演示', directory: '资产库 / 直播切片库 / 11月直播', tags: ['可分发内容', '直播拆条'], authorizationStatus: '授权生效中', detailSections: clipDetailSections() },
  { ...common, id: 'A-2002', name: '冲锋衣场景图-雪景氛围', category: '图片库', type: '图片', extension: 'JPG', size: '3.6 MB', preview: personA, classification: '场景图', creator: '多多', createdAt: '2026-10-24 10:18:35', directory: '资产库 / 图片库 / 冲锋衣系列', tags: ['可分发内容', '户外'], authorizationStatus: '即将到期', detailSections: imageDetailSections() },
]

export const initialContentAssets: ContentAsset[] = [...shots, ...videos, ...supporting]

export const assetCategories: AssetCategory[] = ['视频库', '脚本库', '镜头库', '直播切片库', '图片库', '字体库']

export const assetDirectories: AssetDirectoryNode[] = [
  { label: '视频库', children: [{ label: '冲锋衣系列' }, { label: '徒步鞋详情页' }, { label: '卫衣双11' }] },
  { label: '脚本库', children: [{ label: '冲锋衣系列' }, { label: '徒步鞋详情页' }] },
  { label: '镜头库', children: [{ label: '冲锋衣系列' }, { label: '徒步鞋详情页' }, { label: '直播拆条' }] },
  { label: '直播切片库', children: [{ label: '11月直播' }, { label: '历史直播' }] },
  { label: '图片库', children: [{ label: '冲锋衣系列' }, { label: '徒步鞋详情页' }] },
  { label: '字体库', children: [{ label: '黑体' }, { label: '宋体' }, { label: '楷体' }, { label: '英文字体' }, { label: '创意体' }] },
]

export const assetTagGroups: AssetTagGroup[] = [
  { name: '用途', options: ['可复用素材', '可分发内容', '信息流素材', '主图视频'] },
  { name: '业务', options: ['秋冬上新', '双11', '新品首发', '直播拆条'] },
  { name: '场景', options: ['户外', '棚拍', '雪山', '直播间'] },
  { name: '品类', options: ['冲锋衣', '徒步鞋', '卫衣', '板鞋'] },
  { name: '平台', options: ['抖音', '天猫', '小红书', '视频号'] },
]

/**
 * 测试用的字体库固定数据源（浏览器里网格走 manifest.json + IndexedDB，本常量只被 FontLibrary.spec.ts /
 * VideoGenerationView.spec.ts 作为 seed，因此必须与 public/fonts/manifest.json 的字段口径保持一致：
 * 一个字体包 = 一个文件夹（fontPackage/folder），包内文件用 variants + relativePath 表达层级，
 * 并携带上传表单采集的 authType / visibilityDuration / commercialUse / description。
 * 数量固定为 6 条，VideoGenerationView.spec.ts 按toHaveLength(6) 锁定。
 */
export const initialFontAssets: FontAsset[] = [
  {
    id: 'font-001',
    name: '思源黑体 CN',
    fontFile: 'SourceHanSansCN-Bold.ttf',
    category: '黑体 / 创意体',
    categoryTop: '中文字体',
    categorySub: '黑体 / 创意体',
    folder: 'SourceHanSansCN',
    fontPackage: 'SourceHanSansCN',
    variants: [
      { format: 'ttf', weight: 'Bold', style: 'Normal', fileName: 'SourceHanSansCN-Bold.ttf', relativePath: 'SourceHanSansCN/ttf/SourceHanSansCN-Bold.ttf', size: '8.2 MB', url: '/PORTL/fonts/SourceHanSansCN/ttf/SourceHanSansCN-Bold.ttf' },
      { format: 'otf', weight: 'Bold', style: 'Normal', fileName: 'SourceHanSansCN-Bold.otf', relativePath: 'SourceHanSansCN/otf/SourceHanSansCN-Bold.otf', size: '8.6 MB', url: '/PORTL/fonts/SourceHanSansCN/otf/SourceHanSansCN-Bold.otf' },
      { format: 'woff2', weight: 'Bold', style: 'Normal', fileName: 'SourceHanSansCN-Bold.woff2', relativePath: 'SourceHanSansCN/web/SourceHanSansCN-Bold.woff2', size: '3.1 MB', url: '/PORTL/fonts/SourceHanSansCN/web/SourceHanSansCN-Bold.woff2' },
    ],
    size: '12.8 MB',
    authorizationStatus: '永久授权',
    commercialUse: '是',
    authType: '永久授权',
    authorizationDoc: '已关联',
    visibilityDuration: '永久可见',
    description: '思源黑体 CN 整包，包内按 ttf／otf／web 三个子目录分层，适合详情页标题与正文混排。',
  },
  {
    id: 'font-002',
    name: '站酷庆科黄油体',
    fontFile: 'ZCOOLQingKeHuangYou-Regular.ttf',
    category: '黑体 / 创意体',
    categoryTop: '中文字体',
    categorySub: '黑体 / 创意体',
    folder: 'zcoolqingkehuangyou',
    fontPackage: 'zcoolqingkehuangyou',
    variants: [
      { format: 'ttf', weight: 'Regular', style: 'Normal', fileName: 'ZCOOLQingKeHuangYou-Regular.ttf', relativePath: 'zcoolqingkehuangyou/ZCOOLQingKeHuangYou-Regular.ttf', size: '3.2 MB', url: '/PORTL/fonts/zcoolqingkehuangyou/ZCOOLQingKeHuangYou-Regular.ttf' },
    ],
    size: '3.2 MB',
    authorizationStatus: '无需授权',
    commercialUse: '是',
    authType: '永久授权',
    authorizationDoc: '已关联',
    visibilityDuration: '永久可见',
    description: '厚重黄油质感创意体，大字号主视觉与促销海报常用。',
  },
  {
    id: 'font-003',
    name: '霞鹜文楷',
    fontFile: 'LXGWWenKai-Regular.ttf',
    category: '宋体 / 楷体 / 行书 / 手写体',
    categoryTop: '中文字体',
    categorySub: '宋体 / 楷体 / 行书 / 手写体',
    folder: 'LXGWWenKai',
    fontPackage: 'LXGWWenKai',
    variants: [
      { format: 'ttf', weight: 'Regular', style: 'Normal', fileName: 'LXGWWenKai-Regular.ttf', relativePath: 'LXGWWenKai/ttf/LXGWWenKai-Regular.ttf', size: '5.4 MB', url: '/PORTL/fonts/LXGWWenKai/ttf/LXGWWenKai-Regular.ttf' },
      { format: 'otf', weight: 'Regular', style: 'Normal', fileName: 'LXGWWenKai-Regular.otf', relativePath: 'LXGWWenKai/otf/LXGWWenKai-Regular.otf', size: '5.8 MB', url: '/PORTL/fonts/LXGWWenKai/otf/LXGWWenKai-Regular.otf' },
      { format: 'woff2', weight: 'Regular', style: 'Normal', fileName: 'LXGWWenKai-Regular.woff2', relativePath: 'LXGWWenKai/web/LXGWWenKai-Regular.woff2', size: '2.1 MB', url: '/PORTL/fonts/LXGWWenKai/web/LXGWWenKai-Regular.woff2' },
    ],
    size: '8.5 MB',
    authorizationStatus: '授权生效中',
    commercialUse: '是',
    authType: '限时授权',
    authorizationPeriod: { start: '2025-01-01', end: '2027-12-31' },
    authorizationDoc: '已关联',
    visibilityDuration: '永久可见',
    description: '霞鹜文楷整包，手写楷书笔意，适合国风版面与长文正文。',
  },
  {
    id: 'font-004',
    name: 'Adobe 宋体',
    fontFile: 'AdobeSongStd-Light.otf',
    category: '宋体 / 楷体 / 行书 / 手写体',
    categoryTop: '中文字体',
    categorySub: '宋体 / 楷体 / 行书 / 手写体',
    folder: 'AdobeSongStd',
    fontPackage: 'AdobeSongStd',
    variants: [
      { format: 'otf', weight: 'Light', style: 'Normal', fileName: 'AdobeSongStd-Light.otf', relativePath: 'AdobeSongStd/AdobeSongStd-Light.otf', size: '6.1 MB', url: '/PORTL/fonts/AdobeSongStd/AdobeSongStd-Light.otf' },
    ],
    size: '6.1 MB',
    authorizationStatus: '即将到期',
    commercialUse: '是',
    authType: '限时授权',
    authorizationPeriod: { start: '2024-06-01', end: '2026-12-31' },
    authorizationDoc: '已关联',
    visibilityDuration: '15天可见',
    description: '细笔画宋体，文艺类正文与海报小字常用，授权即将到期。',
  },
  {
    id: 'font-005',
    name: '方正兰亭黑',
    fontFile: 'FZLanTingHei-R-GBK.ttf',
    category: '黑体 / 创意体',
    categoryTop: '中文字体',
    categorySub: '黑体 / 创意体',
    folder: 'FZLanTingHei',
    fontPackage: 'FZLanTingHei',
    variants: [
      { format: 'ttf', weight: 'Regular', style: 'Normal', fileName: 'FZLanTingHei-R-GBK.ttf', relativePath: 'FZLanTingHei/FZLanTingHei-R-GBK.ttf', size: '4.7 MB', url: '/PORTL/fonts/FZLanTingHei/FZLanTingHei-R-GBK.ttf' },
    ],
    size: '4.7 MB',
    authorizationStatus: '授权已过期',
    commercialUse: '否',
    authType: '限时授权',
    authorizationPeriod: { start: '2022-01-01', end: '2025-12-31' },
    authorizationDoc: '未关联',
    visibilityDuration: '3天可见',
    description: '方正兰亭黑，不可商用且授权已过期，仅作历史版本留存。',
  },
  {
    id: 'font-006',
    name: 'Helvetica Neue',
    fontFile: 'HelveticaNeue.ttf',
    category: '英文字体',
    categoryTop: '英文字体',
    folder: 'HelveticaNeue',
    fontPackage: 'HelveticaNeue',
    variants: [
      { format: 'ttf', weight: 'Regular', style: 'Normal', fileName: 'HelveticaNeue.ttf', relativePath: 'HelveticaNeue/HelveticaNeue.ttf', size: '1.6 MB', url: '/PORTL/fonts/HelveticaNeue/HelveticaNeue.ttf' },
      { format: 'woff2', weight: 'Regular', style: 'Normal', fileName: 'HelveticaNeue.woff2', relativePath: 'HelveticaNeue/web/HelveticaNeue.woff2', size: '0.8 MB', url: '/PORTL/fonts/HelveticaNeue/web/HelveticaNeue.woff2' },
    ],
    size: '2.4 MB',
    authorizationStatus: '无需授权',
    commercialUse: '是',
    authType: '永久授权',
    authorizationDoc: '已关联',
    visibilityDuration: '永久可见',
    description: '无衬线西文正文族，英文字体只到一级分类、不细分二级。',
  },
]
