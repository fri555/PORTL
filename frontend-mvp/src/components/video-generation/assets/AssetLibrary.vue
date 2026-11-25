<script setup lang="ts">
import { computed, reactive, ref, toRaw, watch } from 'vue'
import { useRoute } from 'vue-router'
import {
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  Folder,
  Loader2,
  Play,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-vue-next'
import { assetCategories, assetDirectories, assetTagGroups, initialContentAssets } from '@/mock/content-assets'
import type { AssetCategory, AssetAuthorizationStatus, AssetDetailField, AssetDetailSection, ContentAsset, FontAsset, FontUploadPayload } from '@/types/content-asset'
import { type FontTopCategory } from '@/types/content-asset'
import FontCategoryCascader from './FontCategoryCascader.vue'
import FontUploadDialog from './FontUploadDialog.vue'
import { useFontLibrary } from '@/composables/useFontLibrary'

const route = useRoute()
const assets = ref<ContentAsset[]>(initialContentAssets.map(item => ({ ...item })))
const activeCategory = ref<AssetCategory>('镜头库')
const query = ref('')
const authorizationFilter = ref('')
const uploadOpen = ref(false)
const directoryOpen = ref(false)
const tagOpen = ref(false)
const customTagOpen = ref(false)
const customTag = ref('')
const selectedDirectoryDraft = ref('')
const selectedTagsDraft = ref<string[]>([])
const detailAsset = ref<ContentAsset | null>(null)
const uploadError = ref('')
const statusMessage = ref('')
// 字体分类级联选择：[大类, 子分类]；['','']=全部（只选大类=筛该大类全部，选到子类=筛具体子类）。
const fontCategoryPath = ref<[string, string]>(['', ''])
const detailFont = ref<FontAsset | null>(null)
const fontUploadOpen = ref(false)

// ─── 字体库真实数据源 ───
const { fonts: fontAssets, loading: fontLoading, loadManifest, loadFont, downloadFont: downloadFontReal, deleteUploadedFont, topCategories, subCategories } = useFontLibrary()
/** 级联选择器需要 (top:string)=>子分类 的适配签名；useFontLibrary 的 subCategories 形参为 FontTopCategory 联合，此处做一次窄化转发。 */
const fontSubCategories = (top: string) => subCategories(top as FontTopCategory)
let fontManifestLoaded = false

const form = reactive({
  file: null as File | null,
  directory: '',
  tags: [] as string[],
  itemCode: '',
  authorizationDuration: '永久有效',
  description: '',
  commercial: '是',
  visibility: '永久可见',
})

/** 字体库 tab 的懒加载：首次切换到字体库时触发 manifest 加载 + IndexedDB 合并。 */
watch(activeCategory, async (cat) => {
  if (cat === '字体库' && !fontManifestLoaded) {
    fontManifestLoaded = true
    await loadManifest()
  }
}, { immediate: true })

const categoryLabel = computed(() => activeCategory.value.replace('库', ''))
const isOnlyShot = computed(() => route.query.only === 'shot')
const visibleCategories = computed<AssetCategory[]>(() => {
  if (isOnlyShot.value) return ['镜头库'] as AssetCategory[]
  return assetCategories
})
const categoryCount = (category: AssetCategory) => category === '字体库' ? fontAssets.value.length : assets.value.filter(item => item.category === category).length
/** 字体库 tab 的隐藏不变量：字体由原内容中心维护，本页只读展示，因此走独立的筛选/卡片/详情/下载路径，不进入视频类上传与 meta-label 契约。 */
const isFontSection = computed(() => activeCategory.value === '字体库')
const visibleAssets = computed(() => {
  if (isFontSection.value) return [] as ContentAsset[]
  const keyword = query.value.trim().toLowerCase()
  return assets.value.filter(item => {
    if (item.category !== activeCategory.value) return false
    if (authorizationFilter.value && item.authorizationStatus !== authorizationFilter.value) return false
    if (!keyword) return true
    return [item.name, item.extension, item.brand, item.classification, item.creator, item.tags.join(' '), ...item.detailSections.flatMap(section => section.fields.map(detail => detail.value))].join(' ').toLowerCase().includes(keyword)
  })
})
const visibleFonts = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  const [topFilter, subFilter] = fontCategoryPath.value
  return fontAssets.value.filter(font => {
    if (topFilter && font.categoryTop !== topFilter) return false
    if (subFilter && font.category !== subFilter) return false
    if (!keyword) return true
    return `${font.name} ${font.fontFile}`.toLowerCase().includes(keyword)
  })
})
const resultCount = computed(() => (isFontSection.value ? visibleFonts.value.length : visibleAssets.value.length))

/** 分类 → CSS 字体族回退映射：真实字体加载失败时的近似降级预览。 */
const FONT_CATEGORY_FAMILIES: Record<string, string> = {
  '黑体 / 创意体': '"Microsoft YaHei", "PingFang SC", sans-serif',
  '宋体 / 楷体 / 行书 / 手写体': '"SimSun", "Songti SC", serif',
  // 旧六类分类名（历史数据兼容）
  黑体: '"Microsoft YaHei", "PingFang SC", sans-serif',
  宋体: '"SimSun", "Songti SC", serif',
  楷体: '"KaiTi", "STKaiti", serif',
  行书: '"STXingkai", "KaiTi", cursive',
  手写体: '"STXingkai", "KaiTi", cursive',
  英文字体: 'Arial, Helvetica, sans-serif',
  创意体: '"SimHei", "Microsoft YaHei", sans-serif',
}

const FONT_FAMILY_OVERRIDES: Record<string, string> = {
  '思源黑体 CN': '"Microsoft YaHei", "PingFang SC", sans-serif',
  '方正兰亭黑': '"SimHei", "Microsoft YaHei", sans-serif',
  '霞鹜文楷': '"KaiTi", "STKaiti", serif',
  'Adobe 宋体': '"SimSun", "Songti SC", serif',
  '站酷庆科黄油体': '"SimHei", "Microsoft YaHei", sans-serif',
  'Helvetica Neue': '"Helvetica Neue", Arial, sans-serif',
}

function fontPreviewFamily(font: FontAsset) {
  return FONT_FAMILY_OVERRIDES[font.name] ?? FONT_CATEGORY_FAMILIES[font.category] ?? 'sans-serif'
}

// ─── FontFace 真实预览状态 ───
const fontFaceLoading = ref(false)
const fontFaceFamily = ref<string | null>(null)
const fontFaceError = ref(false)

function isFontExpired(font: FontAsset | null) {
  return font?.authorizationStatus === '授权已过期'
}

async function openFontDetail(font: FontAsset) {
  detailFont.value = font
  fontPreviewText.value = ''
  fontFaceFamily.value = null
  fontFaceError.value = false
  fontFaceLoading.value = true
  try {
    const family = await loadFont(font)
    fontFaceFamily.value = family
  } catch {
    fontFaceError.value = true
  } finally {
    fontFaceLoading.value = false
  }
}

/** 抽屉内实时预览：优先用真实 FontFace family，失败时降级回 CSS 近似。 */
const fontPreviewText = ref('')
const currentFontFamily = computed(() => {
  if (!detailFont.value) return 'sans-serif'
  if (fontFaceFamily.value) return `"${fontFaceFamily.value}"`
  return fontPreviewFamily(detailFont.value)
})

/**
 * 抽屉补充字段文案：缺省口径与上传表单默认值保持一致（可商用 / 永久授权），
 * 老数据没有 authType 时按「有授权期限即限时」推断，避免抽屉出现空白字段。
 */
function fontCommercialText(font: FontAsset) {
  return font.commercialUse === '否' ? '不可商用' : '可商用'
}

function fontAuthTypeText(font: FontAsset) {
  return font.authType ?? (font.authorizationPeriod ? '限时授权' : '永久授权')
}

/** 素材描述：历史数据无该字段时展示占位，不用空段落撑坏抽屉节奏。 */
function fontDescriptionText(font: FontAsset) {
  return font.description?.trim() || '—'
}

function fontAuthorizationPeriodText(font: FontAsset) {
  return font.authorizationPeriod ? `${font.authorizationPeriod.start} ~ ${font.authorizationPeriod.end}` : '—'
}

/** 字体包名：取消 zip 后一个字体包=一个文件夹，展示与下载均以包名（文件夹名）为准，历史数据回落主文件名。 */
function fontPackageLabel(font: FontAsset) {
  return font.fontPackage || font.fontFile
}

/** 真实下载：调用 composable 的 downloadFont（支持预置 fetch + 用户上传 IndexedDB + 多格式 zip 打包）。 */
async function downloadFontAction(font: FontAsset) {
  if (isFontExpired(font)) {
    statusMessage.value = `${font.name} 授权已过期，字体包已下架，无法下载`
    return
  }
  statusMessage.value = `${font.name} 字体包（${fontPackageLabel(font)}）开始下载`
  try {
    await downloadFontReal(font)
  } catch (e: unknown) {
    statusMessage.value = `${font.name} 下载失败：${e instanceof Error ? e.message : '未知错误'}`
  }
}

/** 真实删除只面向用户上传字体（id 前缀 FONT-UPLOAD-）；预置 manifest 字体不可删，卡片与抽屉均不展示删除入口。 */
const isUserFont = (font: FontAsset) => font.id.startsWith('FONT-UPLOAD-')

/** 待删除字体：非空即弹出确认弹窗（与线上一致：危险色二次确认，确认后才落库删除）。 */
const fontDeleteTarget = ref<FontAsset | null>(null)

function requestDeleteFont(font: FontAsset) {
  // toRaw 剥离响应式 Proxy，避免后续把代理对象传入 IndexedDB 相关链路触发结构化克隆失败
  fontDeleteTarget.value = toRaw(font)
}

async function confirmDeleteFont() {
  const target = fontDeleteTarget.value
  if (!target) return
  const id = toRaw(target).id
  fontDeleteTarget.value = null
  try {
    await deleteUploadedFont(id)
    if (detailFont.value && detailFont.value.id === id) detailFont.value = null
    statusMessage.value = `${target.name} 已删除`
  } catch (e: unknown) {
    statusMessage.value = `${target.name} 删除失败：${e instanceof Error ? e.message : '未知错误'}`
  }
}

/**
 * 由上传载荷推导授权状态：授权时长选「永久授权」（或未填期限）即永久授权；限时授权按结束日判定 已过期 / 30 天内到期 / 生效中。
 * 参照日期沿用本仓库 mock 时间线（与 submitUpload 里的 now 一致），接入后端后改读服务端时钟。
 */
function deriveFontAuthorizationStatus(payload: FontUploadPayload): AssetAuthorizationStatus {
  if (payload.authType === '永久授权' || (!payload.authorizationStart && !payload.authorizationEnd)) return '永久授权'
  const today = '2026-11-15'
  if (!payload.authorizationEnd) return '授权生效中'
  if (payload.authorizationEnd < today) return '授权已过期'
  const soon = new Date(`${today}T00:00:00`)
  soon.setDate(soon.getDate() + 30)
  if (new Date(`${payload.authorizationEnd}T00:00:00`) <= soon) return '即将到期'
  return '授权生效中'
}

/**
 * 提交字体上传：字体二进制已由弹窗内 saveUploadedFont 落进 IndexedDB，这里把回传的真实主键与变体并入网格
 * （追加到网格末尾，与刷新加载的 [...manifest, ...user] 固定顺序一致；审核状态由授权角标体现）、关闭弹窗、给出反馈。
 * Task 15 的预览/下载据此 id 从 IndexedDB 取回真实字体；删除入口据此前缀判定是否展示。
 */
function onFontUploadSubmit(payload: FontUploadPayload) {
  // 无论落库成功还是失败，都将字体并入 AssetLibrary 自己的网格（因为弹窗和父级各有独立的 useFontLibrary 实例）。
  // payload.id 存在=落库成功，后续刷新可从 IndexedDB 恢复；不存在=落库失败，仅本次会话内存可见。
  const newFont: FontAsset = {
    id: payload.id ?? `FONT-UPLOAD-${Date.now()}`,
    name: payload.name,
    fontFile: payload.fileName,
    category: payload.category,
    categoryTop: payload.categoryTop,
    categorySub: payload.categorySub,
    folder: payload.folder,
    variants: payload.variants,
    fontPackage: payload.fontPackage,
    size: payload.fileSize,
    authorizationStatus: deriveFontAuthorizationStatus(payload),
    commercialUse: payload.commercialUse,
    authType: payload.authType,
    authorizationPeriod: payload.authorizationStart && payload.authorizationEnd
      ? { start: payload.authorizationStart, end: payload.authorizationEnd }
      : undefined,
    authorizationDoc: '未关联',
    description: payload.description,
  }
  // 固定排序：用户上传字体始终排在预置 manifest 字体之后，新上传追加到 user 段末尾，提交即时与刷新后顺序一致。
  fontAssets.value = [...fontAssets.value, newFont]
  fontUploadOpen.value = false
  statusMessage.value = `${payload.name} 已提交，进入审核队列`
}

const supportedExtensions = ['MP4', 'AVI', 'MOV', 'WMV', 'FLV']

/**
 * 名称长度上限 50：沿用原「素材名称」输入框的 maxlength=50。
 * PRD 提到的 upload_config.max_file_name_length 尚未在本仓库落地，接入后端配置后在此改读配置项。
 */
const ASSET_NAME_MAX_LENGTH = 50
/** 文件名剥掉扩展名后只剩点号（如 `..mp4`）时的稳定占位名；绝不回退成原始文件名，否则列表会渲染出 `.mp4.MP4` 这种把扩展名当名称的结果。 */
const UNNAMED_ASSET_NAME = '未命名素材'

/**
 * 由文件名推导素材名称：去尾部扩展名 → 去前导点 → 按 Unicode 码点截断（避免 emoji / CJK 扩展区字符被 slice 切成半个代理对）。
 * 整段就是扩展名（如 `.mp4`、` .mp4`）时返回空串，由 submitUpload 拦截并提示重命名。
 */
function assetNameFromFile(file: File) {
  const stem = file.name.replace(/\.[^.]+$/, '').trim()
  if (!stem) return ''
  const cleaned = stem.replace(/^\.+/, '').trim() || UNNAMED_ASSET_NAME
  return Array.from(cleaned).slice(0, ASSET_NAME_MAX_LENGTH).join('')
}

function detailValue(asset: ContentAsset, label: string) {
  return asset.detailSections.flatMap(section => section.fields).find(detail => detail.label === label)?.value ?? ''
}

function assetDuration(asset: ContentAsset) {
  return detailValue(asset, '实际时长') || detailValue(asset, '时长')
}

/**
 * 卡片元信息只展示「货号 + 时长」两项。
 * 字段名在卡片上用短写「货号」（详情抽屉仍保留完整字段名「关联货号」）：4 列卡宽约 208px、
 * 元数据可用宽约 186px，「关联货号」这 4 字会吃掉约 22px，导致短值（时长 3.4s / 00:15）被省略号截断不可读，
 * 参考图同样使用短字段名，这是为可读性做的文案取舍。
 * 值缺失或为占位符「—」时整项不渲染，分隔符也不会残留（大小/尺寸仍只在详情抽屉展示）。
 */
function assetCardMetaEntries(asset: ContentAsset) {
  return [
    { label: '货号', value: detailValue(asset, '关联货号') },
    { label: '时长', value: assetDuration(asset) },
  ].map(entry => ({ ...entry, value: entry.value.trim() })).filter(entry => entry.value && entry.value !== '—')
}

function uploadAuthorizationStatus() {
  if (form.commercial === '否') return '授权已过期' as const
  if (form.authorizationDuration === '永久有效') return '永久授权' as const
  return '授权生效中' as const
}

const uploadDetailField = (label: string, value: string, source: AssetDetailField['source']): AssetDetailField => ({ label, value, source })

function uploadedCategoryFields(): AssetDetailField[] {
  if (activeCategory.value === '视频库') return [
    uploadDetailField('视频类型', '待填写', '上传填写'),
    uploadDetailField('制作方式', '待识别', '系统识别'),
    uploadDetailField('时长', '待识别', '系统识别'),
    uploadDetailField('分辨率 / 比例', '待识别', '系统识别'),
    uploadDetailField('视频用途', '待填写', '上传填写'),
    uploadDetailField('视频封面', '待识别', '系统识别'),
    uploadDetailField('字幕 / 工程文件', '—', '上传填写'),
    uploadDetailField('帧率', '待识别', '系统识别'),
    uploadDetailField('人物来源', '待识别', 'AI识别'),
    uploadDetailField('配音来源', '待识别', 'AI识别'),
    uploadDetailField('台词内容（分段时间轴）', '等待 AI 识别', 'AI识别'),
    uploadDetailField('画面关键帧（按镜头）', '等待 AI 识别', 'AI识别'),
    uploadDetailField('画面文字（字幕·卖点·价格）', '等待 AI 识别', 'AI识别'),
    uploadDetailField('素材描述', form.description || '—', '上传填写'),
    uploadDetailField('可见保护期', form.visibility, '上传填写'),
  ]
  if (activeCategory.value === '脚本库') return [
    uploadDetailField('脚本类型', '待填写', '上传填写'),
    uploadDetailField('脚本版本', 'v1.0', '上传填写'),
    uploadDetailField('脚本族', '待分配', '系统识别'),
    uploadDetailField('是否当前版本', '是', '系统识别'),
    uploadDetailField('版本说明', '—', '上传填写'),
    uploadDetailField('时长规划', '—', '上传填写'),
    uploadDetailField('结构分段', '—', '上传填写'),
    uploadDetailField('脚本来源', '人工上传', '上传填写'),
    uploadDetailField('脚本正文', '等待解析', '系统识别'),
    uploadDetailField('素材描述', form.description || '—', '上传填写'),
    uploadDetailField('可见保护期', form.visibility, '上传填写'),
  ]
  if (activeCategory.value === '直播切片库') return [
    uploadDetailField('母带时间码', '待识别', '系统识别'),
    uploadDetailField('切片类型', '待填写', '上传填写'),
    uploadDetailField('关联段落号', '—', '关联引用'),
    uploadDetailField('出镜人物', '等待 AI 识别', 'AI识别'),
    uploadDetailField('时长', '待识别', '系统识别'),
    uploadDetailField('口播文案（说话人·分段时间轴）', '等待 AI 识别', 'AI识别'),
    uploadDetailField('字幕文案（画面内嵌）', '等待 AI 识别', 'AI识别'),
    uploadDetailField('音效（AI 识别）', '等待 AI 识别', 'AI识别'),
    uploadDetailField('BGM（AI 识别）', '等待 AI 识别', 'AI识别'),
    uploadDetailField('素材描述', form.description || '—', '上传填写'),
    uploadDetailField('可见保护期', form.visibility, '上传填写'),
  ]
  if (activeCategory.value === '图片库') return [
    uploadDetailField('图片用途', '待填写', '上传填写'),
    uploadDetailField('提示词来源', '无提示词', '上传填写'),
    uploadDetailField('生成提示词', '—', '关联引用'),
    uploadDetailField('负向提示词', '—', '关联引用'),
    uploadDetailField('生成参数', '—', '关联引用'),
    uploadDetailField('模特来源', '待识别', 'AI识别'),
    uploadDetailField('出镜模特', '待识别', 'AI识别'),
    uploadDetailField('OCR 文本', '等待 AI 识别', 'AI识别'),
    uploadDetailField('素材描述', form.description || '—', '上传填写'),
    uploadDetailField('可见保护期', form.visibility, '上传填写'),
  ]
  return [
    uploadDetailField('镜号', '待填写', '上传填写'),
    uploadDetailField('实际时长', '待识别', '系统识别'),
    uploadDetailField('景别', '等待 AI 识别', 'AI识别'),
    uploadDetailField('运镜', '等待 AI 识别', 'AI识别'),
    uploadDetailField('画面描述', '等待 AI 识别', 'AI识别'),
    uploadDetailField('实现方式', '待识别', '系统识别'),
    uploadDetailField('口播文案（说话人·分段时间轴）', '等待 AI 识别', 'AI识别'),
    uploadDetailField('字幕文案（画面内嵌）', '等待 AI 识别', 'AI识别'),
    uploadDetailField('音效（AI 识别）', '等待 AI 识别', 'AI识别'),
    uploadDetailField('BGM（AI 识别）', '等待 AI 识别', 'AI识别'),
    uploadDetailField('生成提示词', '—', '关联引用'),
    uploadDetailField('可复用标记', '是', '上传填写'),
    uploadDetailField('素材描述', form.description || '—', '上传填写'),
    uploadDetailField('可见保护期', form.visibility, '上传填写'),
  ]
}

function uploadedDetailSections(extension: string, size: string, now: string): AssetDetailSection[] {
  const metric = activeCategory.value === '图片库'
    ? [uploadDetailField('尺寸', '待识别', '系统识别')]
    : activeCategory.value === '脚本库'
      ? []
      : [uploadDetailField('时长', '待识别', '系统识别')]
  return [
    { title: '关联内容', fields: [] },
    { title: '基础信息', fields: [
      uploadDetailField('内容类型', categoryLabel.value, '系统识别'),
      uploadDetailField('归属库', `资产库 / ${activeCategory.value}`, '系统识别'),
      uploadDetailField('归属文件夹', form.directory, '上传填写'),
      uploadDetailField('审核状态', '审核中', '系统识别'),
      uploadDetailField('格式 / 大小', `${extension} · ${size}`, '系统识别'),
      ...metric,
      uploadDetailField('关联货号', form.itemCode.trim(), '上传填写'),
      uploadDetailField('创建人', `当前用户 · ${now}`, '系统识别'),
    ] },
    { title: `${activeCategory.value}属性`, fields: uploadedCategoryFields() },
    { title: '标签', fields: [] },
    { title: '授权状态', fields: [
      uploadDetailField('状态', uploadAuthorizationStatus(), '系统识别'),
      uploadDetailField('授权来源', '直接授权（上传填写）', '上传填写'),
      uploadDetailField('授权时长', form.authorizationDuration, '上传填写'),
      uploadDetailField('是否可商用', form.commercial, '上传填写'),
    ] },
  ]
}

function resetForm() {
  Object.assign(form, { file: null, directory: '', tags: [], itemCode: '', authorizationDuration: '永久有效', description: '', commercial: '是', visibility: '永久可见' })
  uploadError.value = ''
  customTag.value = ''
  customTagOpen.value = false
}

function openUpload() {
  resetForm()
  uploadOpen.value = true
  statusMessage.value = ''
}

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  if (!file) return
  const extension = file.name.split('.').pop()?.toUpperCase() ?? ''
  if (!supportedExtensions.includes(extension)) {
    form.file = null
    uploadError.value = '文件格式不支持'
    input.value = ''
    return
  }
  form.file = file
  uploadError.value = ''
}

function openDirectoryPicker() {
  selectedDirectoryDraft.value = form.directory
  directoryOpen.value = true
}

function chooseDirectory(root: string, child: string) {
  selectedDirectoryDraft.value = `资产库 / ${root} / ${child}`
}

function confirmDirectory() {
  if (!selectedDirectoryDraft.value) return
  form.directory = selectedDirectoryDraft.value
  directoryOpen.value = false
}

function openTagPicker() {
  selectedTagsDraft.value = [...form.tags]
  customTagOpen.value = false
  customTag.value = ''
  tagOpen.value = true
}

function toggleTag(tag: string) {
  selectedTagsDraft.value = selectedTagsDraft.value.includes(tag)
    ? selectedTagsDraft.value.filter(item => item !== tag)
    : [...selectedTagsDraft.value, tag]
}

function addCustomTag() {
  const value = customTag.value.trim()
  if (!value) return
  if (!selectedTagsDraft.value.includes(value)) selectedTagsDraft.value.push(value)
  customTag.value = ''
}

function confirmTags() {
  form.tags = [...selectedTagsDraft.value]
  tagOpen.value = false
}

function submitUpload() {
  if (!form.file || !form.directory || form.tags.length === 0 || !form.itemCode.trim()) {
    uploadError.value = '请补充文件、上传目录、标签和关联货号'
    return
  }
  const name = assetNameFromFile(form.file)
  if (!name) {
    uploadError.value = '文件名无法生成素材名称，请重命名后上传'
    return
  }
  const extension = form.file.name.split('.').pop()?.toUpperCase() ?? 'MP4'
  const now = '2026-11-15 18:30:00'
  const size = form.file.size ? `${Math.max(0.01, form.file.size / 1024 / 1024).toFixed(2)} MB` : '待识别'
  const newAsset: ContentAsset = {
    id: `UPLOAD-${Date.now()}`,
    name,
    category: activeCategory.value,
    type: categoryLabel.value,
    extension,
    rating: 0,
    size,
    brand: '待识别',
    classification: form.tags.find(tag => ['冲锋衣', '徒步鞋', '卫衣', '板鞋'].includes(tag)) ?? '未分类',
    auditStatus: '审核中',
    aiStatus: '等待识别',
    authorizationStatus: uploadAuthorizationStatus(),
    creator: '当前用户',
    createdAt: now,
    updatedAt: now,
    directory: form.directory,
    tags: [...form.tags],
    preview: '/PORTL/assets/video-generation/element-replace/source-poster.png',
    detailSections: uploadedDetailSections(extension, size, now),
  }
  assets.value = [newAsset, ...assets.value]
  uploadOpen.value = false
  statusMessage.value = `${newAsset.name} 已进入审核队列`
}

function detailTitle(asset: ContentAsset) {
  return `${asset.category.replace('库', '')}详情`
}

function isLongDetail(value: string) {
  return value.includes('\n') || value.length >= 88
}
</script>

<template>
  <section class="asset-library" data-testid="asset-library">
    <header class="asset-header">
      <h1 data-testid="asset-library-title">{{ isOnlyShot ? '资产库' : '素材库' }}</h1>
    </header>

    <div class="asset-tabs" role="tablist" aria-label="资产子库">
      <button
        v-for="category in visibleCategories"
        :key="category"
        role="tab"
        :aria-selected="activeCategory === category"
        :class="{ active: activeCategory === category }"
        @click="activeCategory = category; authorizationFilter = ''; fontCategoryPath = ['', '']; statusMessage = ''; if (category === '字体库') { query = '' }"
      >
        {{ category }}<span>{{ categoryCount(category) }}</span>
      </button>
    </div>

    <div class="asset-toolbar">
      <label class="search-box">
        <Search :size="16" />
        <input v-if="isFontSection" v-model="query" aria-label="搜索字体名称" placeholder="搜索字体名称" />
        <input v-else v-model="query" aria-label="搜索资产" placeholder="搜索名称、台词/口播、画面、画面文字、提示词" />
      </label>
      <FontCategoryCascader
        v-if="isFontSection"
        v-model="fontCategoryPath"
        :top-categories="topCategories"
        :get-sub-categories="fontSubCategories"
        allow-all
        all-label="全部大类"
        placeholder="全部大类"
        aria-label="字体分类"
        test-id="font-category-cascader"
      />
      <!-- 授权状态只面向非字体库：不能写 v-else，否则选英文字体隐去子分类下拉时会落到 else 分支、把授权筛选塞进字体库工具栏 -->
      <select v-if="!isFontSection" v-model="authorizationFilter" aria-label="授权状态">
        <option value="">授权：全部</option>
        <option>授权生效中</option>
        <option>永久授权</option>
        <option>即将到期</option>
        <option>授权已过期</option>
        <option>无需授权</option>
      </select>
      <button v-if="isFontSection" class="primary-button" @click="() => {}">查询</button>
      <button v-if="isFontSection" class="primary-button" data-testid="font-upload-btn" @click="fontUploadOpen = true"><Upload :size="16" />上传字体</button>
      <button v-else class="primary-button" data-testid="open-asset-upload" @click="openUpload"><Upload :size="16" />上传{{ categoryLabel }}</button>
    </div>

    <div v-if="statusMessage" class="queue-message" role="status"><Check :size="16" />{{ statusMessage }}</div>

    <div class="result-bar">共 {{ resultCount }} 项 · {{ activeCategory }}</div>

    <div v-if="isFontSection && fontLoading" class="asset-empty"><Loader2 :size="18" class="spin" />加载中…</div>
    <div v-else-if="isFontSection" class="font-grid" data-testid="font-grid">
      <article v-for="font in visibleFonts" :key="font.id" class="font-card" data-testid="font-card" @click="openFontDetail(font)">
        <div class="font-preview">
          <span class="font-sample" :style="{ fontFamily: fontPreviewFamily(font) }">{{ font.name }}</span>
        </div>
        <div class="font-card-body">
          <div class="font-card-title">
            <strong :title="font.name">{{ font.name }}</strong>
            <span class="chip" :class="`authorization-${font.authorizationStatus}`">{{ font.authorizationStatus }}</span>
          </div>
          <div class="font-card-meta">
            <span class="font-category">{{ font.category }}</span>
            <span class="font-size">{{ font.size }}</span>
          </div>
        </div>
      </article>
    </div>
    <div v-else class="asset-grid" data-testid="asset-grid">
      <button v-for="asset in visibleAssets" :key="asset.id" class="asset-card" data-testid="asset-card" @click="detailAsset = asset">
        <div class="asset-card__preview">
          <img :src="asset.preview" :alt="asset.name" />
          <span class="authorization-badge" :class="`authorization-${asset.authorizationStatus}`">{{ asset.authorizationStatus }}</span>
          <i v-if="asset.auditStatus !== '已通过'" class="status-chip" :class="`audit-${asset.auditStatus}`">{{ asset.auditStatus }}</i>
          <span v-if="asset.type === '镜头' || asset.type === '视频'" class="play-button"><Play :size="15" fill="currentColor" /></span>
        </div>
        <div class="asset-card__body">
          <strong>{{ asset.name }}.{{ asset.extension }}</strong>
          <div class="asset-card__meta">
            <template v-for="(entry, entryIndex) in assetCardMetaEntries(asset)" :key="entry.label">
              <span v-if="entryIndex > 0" class="meta-divider" aria-hidden="true"></span>
              <span class="meta-item" :class="entryIndex === 0 ? 'meta-item--lead' : 'meta-item--fixed'"><span class="meta-label">{{ entry.label }}</span><span class="meta-value">{{ entry.value }}</span></span>
            </template>
          </div>
        </div>
      </button>
    </div>

    <div v-if="isFontSection && !fontLoading && visibleFonts.length === 0" class="asset-empty">未找到符合条件的字体</div>
    <div v-else-if="!isFontSection && visibleAssets.length === 0" class="asset-empty">未找到符合条件的资产</div>

    <div v-if="uploadOpen" class="modal-layer" @click.self="uploadOpen = false">
      <section class="modal upload-modal" role="dialog" :aria-label="`上传${categoryLabel}`" aria-modal="true">
        <header><div><h2>上传{{ categoryLabel }}</h2><span class="review-flow">提交后进入审核队列</span></div><button aria-label="关闭上传弹窗" @click="uploadOpen = false"><X :size="20" /></button></header>
        <div class="upload-body">
          <label class="upload-drop">
            <input data-testid="asset-upload-file" type="file" accept=".mp4,.avi,.mov,.wmv,.flv,video/mp4,video/x-msvideo,video/quicktime,video/x-ms-wmv,video/x-flv" @change="onFileChange" />
            <Upload :size="22" />
            <strong>{{ form.file?.name || '选择视频文件' }}</strong>
            <span>MP4、AVI、MOV、WMV、FLV</span>
          </label>
          <div class="form-grid">
            <div class="form-field form-field--full"><span>上传目录 <b>*</b></span><button class="select-field" data-testid="open-directory-picker" @click="openDirectoryPicker"><span>{{ form.directory || '请选择目录' }}</span><ChevronRight :size="16" /></button></div>
            <div class="form-field form-field--full"><span>标签 <b>*</b></span><button class="select-field" data-testid="open-tag-picker" @click="openTagPicker"><span data-testid="selected-tags">{{ form.tags.length ? form.tags.join('、') : '请选择标签' }}</span><Plus :size="16" /></button></div>
            <label class="form-field" data-testid="asset-item-code-field"><span>关联货号 <b>*</b></span><input v-model="form.itemCode" placeholder="输入货号，多个货号；间隔" /></label>
            <label class="form-field"><span>是否可商用</span><select v-model="form.commercial"><option>是</option><option>否</option><option>授权期内可用</option></select></label>
            <label class="form-field" data-testid="asset-authorization-duration-field"><span>授权时长</span><select v-model="form.authorizationDuration" aria-label="授权时长"><option>永久有效</option><option>限时有效</option></select></label>
            <label class="form-field" data-testid="asset-visibility-field"><span>可见保护期</span><select v-model="form.visibility" aria-label="可见保护期"><option>永久可见</option><option>3 天</option><option>7 天</option><option>15 天</option><option>永久保护（仅本部门）</option></select></label>
            <label class="form-field form-field--full" data-testid="asset-description-field"><span>素材描述</span><textarea v-model="form.description" rows="3" maxlength="300" placeholder="画面内容、适用场景或制作要点" /></label>
          </div>
          <p v-if="uploadError" class="form-error">{{ uploadError }}</p>
        </div>
        <footer><button class="plain-button" @click="uploadOpen = false">取消</button><button class="primary-button" data-testid="submit-asset-upload" @click="submitUpload">提交审核</button></footer>
      </section>
    </div>

    <div v-if="directoryOpen" class="modal-layer modal-layer--nested" @click.self="directoryOpen = false">
      <section class="modal picker-modal" role="dialog" aria-label="选择上传目录" aria-modal="true">
        <header><h2>选择上传目录</h2><button aria-label="关闭目录选择" @click="directoryOpen = false"><X :size="20" /></button></header>
        <div class="directory-tree" role="tree">
          <section v-for="node in assetDirectories" :key="node.label" class="directory-group">
            <div class="directory-root"><ChevronDown :size="15" /><Folder :size="16" />{{ node.label }}</div>
            <button
              v-for="child in node.children"
              :key="`${node.label}-${child.label}`"
              role="treeitem"
              :aria-selected="selectedDirectoryDraft === `资产库 / ${node.label} / ${child.label}`"
              :class="{ selected: selectedDirectoryDraft === `资产库 / ${node.label} / ${child.label}` }"
              @click="chooseDirectory(node.label, child.label)"
            ><span></span>{{ child.label }}<Check v-if="selectedDirectoryDraft === `资产库 / ${node.label} / ${child.label}`" :size="15" /></button>
          </section>
        </div>
        <footer><button class="plain-button" @click="directoryOpen = false">取消</button><button class="primary-button" data-testid="confirm-directory" :disabled="!selectedDirectoryDraft" @click="confirmDirectory">确认</button></footer>
      </section>
    </div>

    <div v-if="tagOpen" class="modal-layer modal-layer--nested" @click.self="tagOpen = false">
      <section class="modal tag-modal" role="dialog" aria-label="添加标签" aria-modal="true">
        <header><h2>添加标签</h2><button aria-label="关闭标签选择" @click="tagOpen = false"><X :size="20" /></button></header>
        <div class="tag-search-row">
          <label><Search :size="16" /><input aria-label="标签搜索" placeholder="搜索标签" /></label>
          <button data-testid="show-custom-tag" @click="customTagOpen = !customTagOpen"><Plus :size="16" />添加自定义标签</button>
        </div>
        <div v-if="customTagOpen" class="custom-tag-row"><input v-model="customTag" data-testid="custom-tag-input" maxlength="20" placeholder="输入自定义标签" @keydown.enter.prevent="addCustomTag" /><button data-testid="add-custom-tag" @click="addCustomTag">添加</button></div>
        <div class="tag-groups">
          <section v-for="group in assetTagGroups" :key="group.name" class="tag-group">
            <strong data-testid="tag-group-title">{{ group.name }}</strong>
            <div><button v-for="tag in group.options" :key="tag" data-testid="tag-option" :class="{ selected: selectedTagsDraft.includes(tag) }" @click="toggleTag(tag)">{{ tag }}<Check v-if="selectedTagsDraft.includes(tag)" :size="13" /></button></div>
          </section>
        </div>
        <div v-if="selectedTagsDraft.length" class="tag-selection"><span v-for="tag in selectedTagsDraft" :key="tag">{{ tag }}<button :aria-label="`移除标签 ${tag}`" @click="toggleTag(tag)"><X :size="12" /></button></span></div>
        <footer><button class="plain-button" @click="tagOpen = false">取消</button><button class="primary-button" data-testid="confirm-tags" @click="confirmTags">确认</button></footer>
      </section>
    </div>

    <div v-if="detailFont" class="drawer-layer" @click.self="detailFont = null">
      <aside class="detail-drawer" role="dialog" aria-label="字体详情" aria-modal="true">
        <header><div><h2 :title="detailFont.name">{{ detailFont.name }}</h2><span>{{ detailFont.id }}</span></div><button aria-label="关闭详情" @click="detailFont = null"><X :size="20" /></button></header>
        <div class="detail-scroll">
          <div class="font-detail-preview"><span :style="{ fontFamily: currentFontFamily }">{{ detailFont.name }}</span><small>{{ detailFont.category }} · {{ detailFont.size }}</small></div>
          <div class="font-live-preview">
            <h4>实时预览</h4>
            <input
              v-model="fontPreviewText"
              type="text"
              class="preview-input"
              maxlength="50"
              placeholder="输入文字预览字体效果"
              data-testid="font-preview-input"
            />
            <div v-if="fontFaceLoading" class="preview-render preview-loading"><Loader2 :size="16" class="spin" />加载字体文件中…</div>
            <div v-else class="preview-render" :style="{ fontFamily: currentFontFamily }">{{ fontPreviewText || '预设预览文字' }}</div>
            <span v-if="fontFaceError" class="preview-fallback-hint">真实字体加载失败，已降级为系统近似预览</span>
            <span class="char-count">{{ fontPreviewText.length }}/50</span>
          </div>
          <h3 class="detail-group-title" data-testid="font-detail-group-basic">基础信息</h3>
          <dl class="detail-kv">
            <div><dt>字体名称</dt><dd>{{ detailFont.name }}</dd></div>
            <div><dt>分类</dt><dd>{{ detailFont.category }}</dd></div>
            <div><dt>文件大小</dt><dd>{{ detailFont.size }}</dd></div>
          </dl>
          <!-- 单选字段与授权期限：.detail-kv 三行被单测逐行锁定，因此新增展示做成独立块 -->
          <dl class="font-extra-meta" data-testid="font-extra-meta">
            <div><dt>是否可商用</dt><dd>{{ fontCommercialText(detailFont) }}</dd></div>
            <div><dt>授权时长</dt><dd>{{ fontAuthTypeText(detailFont) }}</dd></div>
            <div><dt>授权期限</dt><dd>{{ fontAuthorizationPeriodText(detailFont) }}</dd></div>
          </dl>
          <dl class="font-desc-block" data-testid="font-desc-block">
            <dt>素材描述</dt>
            <dd>{{ fontDescriptionText(detailFont) }}</dd>
          </dl>
        </div>
        <footer class="detail-actions">
          <button class="btn-download btn-download--full" :disabled="isFontExpired(detailFont)" aria-label="下载字体包" @click="downloadFontAction(detailFont)"><Download :size="15" />下载字体包</button>
          <button v-if="isUserFont(detailFont)" class="btn-delete-font" data-testid="font-delete-btn" aria-label="删除字体" @click="requestDeleteFont(detailFont)"><Trash2 :size="15" />删除</button>
        </footer>
      </aside>
    </div>

    <div v-else-if="detailAsset" class="drawer-layer" @click.self="detailAsset = null">
      <aside class="detail-drawer" role="dialog" :aria-label="detailTitle(detailAsset)" aria-modal="true">
        <header><div><h2 :title="`${detailAsset.name}.${detailAsset.extension}`">{{ detailAsset.name }}.{{ detailAsset.extension }}</h2><span>{{ detailAsset.id }}</span></div><button aria-label="关闭详情" @click="detailAsset = null"><X :size="20" /></button></header>
        <div class="detail-scroll">
          <div class="detail-preview" data-testid="detail-preview">
            <img :src="detailAsset.preview" :alt="detailAsset.name" />
            <span v-if="detailAsset.type === '镜头' || detailAsset.type === '视频'" class="detail-play"><Play :size="22" fill="currentColor" /></span>
          </div>
          <section v-for="section in detailAsset.detailSections" :key="section.title" class="detail-section">
            <h3 data-testid="detail-section-title">{{ section.title }}</h3>
            <div v-if="section.title === '标签'" class="detail-tags">
              <small data-testid="field-source">（上传填写）</small>
              <span v-for="tag in detailAsset.tags" :key="tag">{{ tag }}</span>
            </div>
            <p v-else-if="section.title === '关联内容' && section.fields.length === 0" class="detail-empty" data-testid="empty-relations">暂无关联关系</p>
            <dl v-else :class="{ 'relation-list': section.title === '关联内容' }">
              <div v-for="detail in section.fields" :key="detail.label" :data-testid="section.title === '关联内容' ? 'relation-field' : section.title === '生成来源' ? 'generation-field' : 'detail-field'">
                <dt><span data-testid="field-label">{{ detail.label }}</span><small data-testid="field-source">（{{ detail.source }}）</small></dt>
                <dd :class="{ 'detail-long-value': isLongDetail(detail.value) }">{{ detail.value }}</dd>
              </div>
            </dl>
          </section>
        </div>
        <footer class="detail-actions"><button class="primary-button">下载</button></footer>
      </aside>
    </div>

    <FontUploadDialog :open="fontUploadOpen" @close="fontUploadOpen = false" @submit="onFontUploadSubmit" />

    <!-- 删除上传字体确认弹窗：modal-layer--nested（z-index 90）盖在详情抽屉（85）之上 -->
    <div v-if="fontDeleteTarget" class="modal-layer modal-layer--nested" @click.self="fontDeleteTarget = null">
      <section class="modal font-delete-modal" role="alertdialog" aria-label="删除字体确认" aria-modal="true">
        <header><h2>删除字体</h2><button aria-label="关闭删除确认" @click="fontDeleteTarget = null"><X :size="20" /></button></header>
        <p class="font-delete-desc">删除后「{{ fontDeleteTarget.name }}」将从字体库中移除，本地存储的字体文件一并删除，此操作不可撤销。</p>
        <footer><button class="plain-button" @click="fontDeleteTarget = null">取消</button><button class="danger-button" data-testid="font-delete-confirm" @click="confirmDeleteFont">确认删除</button></footer>
      </section>
    </div>
  </section>
</template>

<style scoped>
.asset-library{display:flex;min-height:0;flex:1;flex-direction:column;color:#0a0a0a;background:#fff}.asset-header{display:flex;align-items:flex-start;justify-content:space-between;padding:22px 28px 0;border-bottom:1px solid #eceef1}.asset-header h1{margin:0;font-size:20px;line-height:28px;font-weight:600}.asset-tabs{display:flex;gap:24px;margin-top:18px}.asset-tabs button{position:relative;height:38px;border:0;background:transparent;padding:0 0 12px;color:#7a7d83;font-size:14px;cursor:pointer}.asset-tabs button span{margin-left:5px;color:#999;font-size:12px}.asset-tabs button.active{color:#111;font-weight:600}.primary-button,.plain-button{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:32px;border-radius:8px;padding:0 16px;font-size:14px;font-weight:500;cursor:pointer}.primary-button{border:1px solid transparent;background:#111;color:#fff}.primary-button:disabled{background:#e5e5e5;color:#999;cursor:not-allowed}.plain-button{border:1px solid #dfe2e6;background:#fbfbfb;color:#111}.asset-header>.primary-button{margin-top:2px}.asset-toolbar{display:flex;align-items:center;gap:10px;padding:14px 28px}.search-box{display:flex;align-items:center;gap:8px;width:min(380px,42vw);height:32px;border:1px solid #dfe2e6;border-radius:8px;padding:0 12px;color:#999;background:#fff}.search-box:focus-within{border-color:#111;box-shadow:0 0 0 2px rgba(17,17,17,.08)}.search-box input{width:100%;border:0;outline:0;font-size:14px;background:transparent}.asset-toolbar select,.form-field select{height:32px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;padding:0 30px 0 12px;color:#111;font-size:14px}.view-switch{display:flex;margin-left:auto;border:1px solid #dfe1e5;border-radius:7px;padding:2px}.view-switch button{display:grid;width:30px;height:30px;place-items:center;border:0;border-radius:5px;background:transparent;color:#7b7f86;cursor:pointer}.view-switch button.active{background:#eff0f2;color:#171717}.queue-message{display:flex;align-items:center;gap:7px;margin:0 28px 10px;border:1px solid #e5e5e5;border-radius:8px;background:#f5f5f5;padding:10px 12px;color:#111;font-size:12px}.asset-table-wrap{min-height:0;flex:1;overflow:auto;border-top:1px solid #f0f1f3}.asset-table{min-width:1540px}.asset-table__head,.asset-row{display:grid;grid-template-columns:minmax(260px,1.7fr) 80px 120px 90px 110px 120px 100px 100px 90px 150px 150px;align-items:center;column-gap:14px;padding:0 28px}.asset-table__head{position:sticky;top:0;z-index:1;height:46px;background:#fafbfc;color:#8b8f96;font-size:12px}.asset-row{width:100%;min-height:66px;border:0;border-bottom:1px solid #f0f1f3;background:#fff;color:#555;font-size:13px;text-align:left;cursor:pointer}.asset-row:hover{background:#f8f9fa}.asset-row>span{min-width:0;overflow:hidden;text-overflow:ellipsis}.asset-name{display:flex;align-items:center;gap:11px;color:#2492e8}.asset-name>span{display:flex;min-width:0;flex-direction:column;gap:3px}.asset-name strong{overflow:hidden;color:#2e3033;font-size:13px;font-weight:500;text-overflow:ellipsis;white-space:nowrap}.asset-name small{color:#a1a4aa;font-size:11px}.rating{display:flex;gap:2px;color:#e6e8eb}.rating svg.filled{fill:#ffc442;color:#ffc442}.status-chip{display:inline-flex;height:22px;align-items:center;border-radius:4px;background:#f1f2f4;padding:0 7px;color:#60646b;font-size:11px;font-style:normal;white-space:nowrap}.status-chip.audit-已通过{background:#eef8f1;color:#2d7c4b}.status-chip.audit-审核中{background:#fff6e7;color:#a76700}.status-chip.audit-已驳回{background:#fff0f0;color:#c94747}.status-chip.ai{background:#eef5ff;color:#2d69b8}.asset-grid{display:grid;min-height:0;flex:1;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;overflow:auto;padding:4px 28px 28px}.asset-card{overflow:hidden;border:1px solid #f1f1f1;border-radius:16px;background:#fff;padding:0;text-align:left;cursor:pointer}.asset-card:hover{border-color:#c9ccd1;box-shadow:0 8px 24px #11111110}.asset-card img{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;background:#f0f1f3}.asset-card__body{padding:12px}.asset-card__body>strong{display:block;overflow:hidden;font-size:14px;font-weight:600;text-overflow:ellipsis;white-space:nowrap}.asset-card__meta{display:flex;align-items:center;gap:8px;margin-top:12px;color:#94979d;font-size:11px}.asset-empty{display:grid;flex:1;place-items:center;color:#999;font-size:14px}.modal-layer,.drawer-layer{position:fixed;inset:0;z-index:80;display:grid;place-items:center;background:rgba(0,0,0,.45);padding:24px}.modal-layer--nested{z-index:90;background:rgba(0,0,0,.35)}.modal{display:flex;max-height:calc(100dvh - 48px);flex-direction:column;border-radius:24px;background:#fff;box-shadow:0 24px 60px -20px rgba(0,0,0,.25),0 8px 20px -8px rgba(0,0,0,.12)}.modal>header,.detail-drawer>header{display:flex;align-items:center;justify-content:space-between;min-height:68px;border-bottom:1px solid #e5e5e5;padding:0 24px}.modal h2,.detail-drawer h2{margin:0;font-size:16px;font-weight:600}.modal header button,.detail-drawer header button{display:grid;width:34px;height:34px;place-items:center;border:0;background:transparent;color:#8b8f96;cursor:pointer}.upload-modal{width:min(740px,calc(100vw - 40px))}.upload-modal header>div{display:flex;align-items:center;gap:10px}.review-flow{border-radius:4px;background:#f5f5f5;padding:2px 7px;color:#737373;font-size:12px}.upload-body{overflow:auto;padding:20px 24px}.upload-drop{display:flex;height:98px;align-items:center;justify-content:center;flex-direction:column;gap:4px;border:1px dashed #dfe2e6;border-radius:12px;background:#fbfbfb;cursor:pointer}.upload-drop input{position:absolute;width:1px;height:1px;opacity:0}.upload-drop strong{font-size:14px;font-weight:500}.upload-drop span{color:#999;font-size:12px}.form-grid{display:grid;grid-template-columns:1fr 1fr;gap:15px 18px;margin-top:18px}.form-field{display:flex;min-width:0;flex-direction:column;gap:7px}.form-field--full{grid-column:1/-1}.form-field>span{color:#737373;font-size:12px}.form-field b{color:#e7000b}.form-field em{color:#999;font-size:10px;font-style:normal}.form-field input,.form-field textarea,.custom-tag-row input{width:100%;box-sizing:border-box;border:1px solid #dfe2e6;border-radius:8px;outline:0;background:#fff;padding:5px 12px;font:inherit;font-size:14px}.form-field input{height:32px}.form-field textarea{resize:vertical;padding-top:9px}.form-field input:focus,.form-field textarea:focus,.custom-tag-row input:focus{border-color:#111;box-shadow:0 0 0 2px rgba(17,17,17,.08)}.select-field{display:flex;height:32px;align-items:center;justify-content:space-between;border:1px solid #dfe2e6;border-radius:8px;background:#fff;padding:0 12px;color:#111;font-size:14px;cursor:pointer;text-align:left}.select-field span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.form-error{margin:12px 0 0;color:#e7000b;font-size:12px}.modal>footer{display:flex;justify-content:flex-end;gap:10px;border-top:1px solid #e5e5e5;padding:16px 24px}.picker-modal{width:min(520px,calc(100vw - 40px))}.directory-tree{overflow:auto;padding:14px 24px}.directory-group+.directory-group{margin-top:8px}.directory-root{display:flex;height:34px;align-items:center;gap:7px;color:#111;font-size:14px;font-weight:600}.directory-group>button{display:flex;width:100%;height:34px;align-items:center;gap:8px;border:0;border-radius:10px;background:transparent;padding:0 10px 0 28px;color:#111;font-size:14px;cursor:pointer;text-align:left}.directory-group>button:hover,.directory-group>button.selected{background:#f5f5f5;color:#111}.directory-group>button span{width:10px;height:10px;border-left:1px solid #dfe2e6;border-bottom:1px solid #dfe2e6}.directory-group>button svg{margin-left:auto;color:#111}.tag-modal{width:min(820px,calc(100vw - 40px))}.tag-search-row{display:flex;gap:14px;padding:18px 24px 10px}.tag-search-row label{display:flex;height:32px;flex:1;align-items:center;gap:8px;border-radius:8px;background:#f5f5f5;padding:0 12px;color:#999}.tag-search-row input{width:100%;border:0;outline:0;background:transparent;font-size:14px}.tag-search-row>button{display:inline-flex;height:32px;align-items:center;justify-content:center;gap:6px;border:1px solid #dfe2e6;border-radius:8px;background:#fbfbfb;padding:0 16px;color:#111;font-size:14px;font-weight:500;cursor:pointer}.custom-tag-row{display:flex;gap:8px;padding:0 24px 8px}.custom-tag-row input{height:32px}.custom-tag-row button{height:32px;border:0;border-radius:8px;background:#111;padding:0 16px;color:#fff;font-size:14px;cursor:pointer}.tag-groups{max-height:350px;overflow:auto;padding:8px 24px 4px}.tag-group{display:grid;grid-template-columns:90px 1fr;align-items:start;padding:12px 0}.tag-group>strong{padding-top:7px;color:#737373;font-size:12px;font-weight:600}.tag-group>div{display:flex;flex-wrap:wrap;gap:8px}.tag-group button{display:flex;height:32px;align-items:center;gap:4px;border:1px solid transparent;border-radius:6px;background:#f5f5f5;padding:0 12px;color:#111;font-size:12px;cursor:pointer}.tag-group button.selected{border-color:#111;background:#fff;color:#111}.tag-selection{display:flex;flex-wrap:wrap;gap:6px;border-top:1px solid #f0f1f3;padding:12px 24px}.tag-selection>span{display:flex;height:24px;align-items:center;gap:4px;border-radius:6px;background:#f5f5f5;padding:0 5px 0 8px;color:#111;font-size:12px}.tag-selection button{display:grid;width:18px;height:18px;place-items:center;border:0;background:transparent;color:inherit;cursor:pointer}.drawer-layer{z-index:85;place-items:stretch end;padding:0}.detail-drawer{display:flex;width:min(680px,100vw);height:100%;flex-direction:column;background:#fff;box-shadow:-16px 1px 32px -16px rgba(0,0,0,.12)}.detail-drawer header{min-height:76px}.detail-drawer header>div>span{color:#999;font-size:12px}.detail-drawer header h2{margin-top:4px}.detail-summary{display:grid;grid-template-columns:150px 1fr;gap:16px;border-bottom:1px solid #eceef1;padding:18px 24px}.detail-summary img{width:150px;aspect-ratio:16/10;border-radius:6px;object-fit:cover}.detail-summary>div{display:flex;min-width:0;flex-direction:column;gap:9px;color:#70747b;font-size:12px}.detail-summary>div>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.detail-summary>div>div{display:flex;flex-wrap:wrap;gap:5px}.detail-summary i{border-radius:3px;background:#f1f2f4;padding:3px 6px;font-size:10px;font-style:normal}.detail-scroll{overflow:auto;padding:6px 24px 28px}.detail-section h3{margin:20px 0 10px;font-size:14px}.detail-section dl{display:grid;grid-template-columns:1fr 1fr;margin:0;border-top:1px solid #eceef1;border-left:1px solid #eceef1}.detail-section dl>div{min-width:0;border-right:1px solid #eceef1;border-bottom:1px solid #eceef1;padding:10px 12px}.detail-section dt{display:flex;flex-wrap:wrap;align-items:center;gap:4px;color:#999;font-size:12px}.detail-section dt small{color:#737373;font-size:10px;font-weight:400}.detail-section dd{margin:7px 0 0;color:#2f3236;font-size:12px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere}@media(max-width:1200px){.asset-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:760px){.asset-header{padding:16px 16px 0}.asset-header>.primary-button{padding:0 10px}.asset-tabs{max-width:calc(100vw - 32px);gap:18px;overflow-x:auto}.asset-tabs button{flex:0 0 auto}.asset-toolbar{padding:12px 16px}.search-box{width:auto;flex:1}.asset-toolbar select{display:none}.asset-grid{grid-template-columns:repeat(2,minmax(0,1fr));padding:4px 16px 20px}.form-grid{grid-template-columns:1fr}.form-field--full{grid-column:auto}.modal-layer{padding:12px}.detail-section dl{grid-template-columns:1fr}.detail-summary{grid-template-columns:100px 1fr}.detail-summary img{width:100px}.tag-group{grid-template-columns:1fr;gap:8px}}
.detail-section dl.relation-list{grid-template-columns:1fr}.detail-section dl.relation-list dd{color:#111}.detail-section dl.timeline-list{grid-template-columns:1fr}.detail-section dl.timeline-list>div{background:#fbfbfc}.detail-tags{display:flex;flex-wrap:wrap;gap:7px;border:1px solid #eceef1;padding:12px}.detail-tags span{border-radius:4px;background:#f1f2f4;padding:5px 8px;color:#555a61;font-size:11px}

/* Restore the established content-center asset library layout. */
.asset-library{background:#fff}
/* 线上 aiwork Token：全局内容区左右 gutter 30px（窄屏回落 16px）；主色 #111；蓝色仅小标签 #1d77ff on #e6f4ff。 */
.asset-header{align-items:flex-start;border-bottom:0;padding:20px 30px 0}
.asset-heading-copy h1{font-size:20px;line-height:28px;font-weight:600}
.asset-heading-copy p{margin:6px 0 0;color:#999;font-size:12px}
.context-badge{margin-top:2px;border:1px solid #d3e7ff;border-radius:4px;background:#e6f4ff;padding:3px 7px;color:#1d77ff;font-size:12px;white-space:nowrap}
.asset-tabs{min-height:34px;margin:12px 30px 0;gap:8px;overflow-x:auto}
.asset-tabs button{height:28px;padding:3px 12px;border-radius:6px;background:transparent;color:#737373;font-size:14px;white-space:nowrap}
.asset-tabs button.active{background:#f7f7f9;color:#111;font-weight:600}
.asset-tabs button.active span{color:#737373}
.asset-toolbar{margin:16px 30px 0;padding:0;gap:10px;flex-wrap:nowrap}
.search-box{width:min(360px,32vw);min-width:240px;height:32px;border-color:#dfe2e6;border-radius:8px;padding:0 12px}
.search-box input{font-size:14px}
.asset-toolbar select{height:32px;border-color:#dfe2e6;border-radius:8px;font-size:14px}
.view-switch{height:32px;margin-left:auto;border-color:#dfe2e6;border-radius:8px;padding:2px}
.view-switch button{width:30px;height:26px;border-radius:6px}
.view-switch button.active{background:#f5f5f5;color:#111}
.primary-button,.plain-button{height:32px;border-radius:8px;font-size:14px}
.primary-button:hover:not(:disabled){background:#000}
.plain-button:hover:not(:disabled){border-color:#d4d4d4;background:#f5f5f5}
.result-bar{min-height:34px;padding:10px 30px 8px;color:#999;font-size:12px}
.queue-message{margin:10px 30px 0}
.asset-grid{grid-template-columns:repeat(4,minmax(190px,1fr));grid-auto-rows:max-content;align-content:start;gap:18px;padding:0 30px 60px}
.asset-card{overflow:hidden;border-color:#f1f1f1;border-radius:16px;box-shadow:0 3px 16px 0 #f8f8f8;transition:border-color .16s,box-shadow .16s,transform .16s}
.asset-card:hover{border-color:#e5e5e5;box-shadow:0 4px 20px 0 rgba(0,0,0,.06);transform:translateY(-2px)}
.asset-card__preview{position:relative;overflow:hidden;aspect-ratio:16/10;background:#f5f5f5}
.asset-card__preview img{display:block;width:100%;height:100%;aspect-ratio:auto;object-fit:cover}
/* 角标可读性的「最小必要补偿」。本仓库 mock 缩略图偏暗偏杂（最坏采样底 rgb(147,132,118)，还有近黑像素带），
   参考图那种近白商品底上「纯文字角标」才天然成立，所以这里需要一层补偿；不用白底药丸是因为参考图没有药丸，
   上一轮已特意把 background/border-radius/padding/backdrop-filter/box-shadow 从 .authorization-badge 删掉并写进回归断言。
   三层分工：① 1px 四向不透明白硬描边（地图标注式）负责字形边缘，对比 7~8.4，与底色无关，覆盖近黑像素带；
   ② 授权色本身压到相对亮度 ≤.065（见下方 .authorization-*）；③ 本层贴角白只负责把角标背后那一小片底色抬到 WCAG AA 4.5 以上。
   因为 ② 已经把文字压暗，白只需峰值 .46 / 高原 .41@60%、椭圆 76×40（锚点 34,18）：角标文字盒 x10~65、y10~26（含 3px 柔光到 68,29，归一化半径 0.52）
   整幅落在 ≥.41 的高原区内，而全预览区不再出现 α>.5 的像素。pointer-events:none 保证卡片仍可点击。 */
.asset-card__preview::before{position:absolute;inset:0;z-index:1;content:"";pointer-events:none;background:radial-gradient(76px 40px at 34px 18px,rgba(255,255,255,.46),rgba(255,255,255,.41) 60%,rgba(255,255,255,0) 100%)}
.authorization-badge{position:absolute;z-index:2;top:10px;left:10px;font-size:11px;line-height:16px;font-weight:600;text-shadow:1px 0 0 rgba(255,255,255,.95),-1px 0 0 rgba(255,255,255,.95),0 1px 0 rgba(255,255,255,.95),0 -1px 0 rgba(255,255,255,.95),0 0 3px rgba(255,255,255,.8)}
.play-button{position:absolute;z-index:2;inset:50% auto auto 50%;display:grid;width:34px;height:34px;place-items:center;border-radius:50%;background:rgba(0,0,0,.55);color:#fff;box-shadow:0 2px 10px rgba(0,0,0,.28);transform:translate(-50%,-50%);backdrop-filter:blur(4px)}
.asset-card__preview .status-chip{position:absolute;z-index:2;top:10px;right:10px;height:20px;padding:0 6px;font-size:10px;line-height:20px;box-shadow:0 1px 4px rgba(0,0,0,.1)}
.asset-card__body{padding:10px 10px 12px}
.asset-card__body>strong{font-size:14px;line-height:20px;font-weight:600;color:#111}
.asset-card__meta{display:flex;align-items:center;gap:5px;margin-top:6px;color:#999;font-size:11px}
.meta-item{display:inline-flex;min-width:0;align-items:baseline;gap:3px;white-space:nowrap}
.meta-item--fixed{flex:0 0 auto}
.meta-item--lead{min-width:0;flex:0 1 auto}
.meta-label{flex:0 0 auto;color:#999}
.meta-value{min-width:0;overflow:hidden;color:#737373;font-weight:500;text-overflow:ellipsis;white-space:nowrap}
.meta-divider{flex:0 0 auto;width:1px;height:10px;background:#e5e5e5}
.authorization-chip{display:inline-flex;height:22px;align-items:center;border-radius:4px;background:#f1f2f4;padding:0 7px;color:#60646b;font-size:11px;font-style:normal;white-space:nowrap}
/* 授权状态色：亮度再压一档（相对亮度全部 ≤.065），色相族保留所以五种状态仍可区分。
   这一步是为了把贴角白从峰值 .62 降到 .46 后仍能守住 AA 4.5——文字亮度越低，白雾只需越少；若回退本组色值，白色补偿必须同时回到 .62/.58。 */
.authorization-授权生效中{color:#10512f!important}
.authorization-永久授权{color:#0a4a66!important}
.authorization-即将到期{color:#6b3d00!important}
.authorization-授权已过期{color:#8a1f1f!important}
.authorization-无需授权{color:#45484d!important}
.asset-table-wrap{border-top:0;padding:0 30px 48px}
.asset-table{min-width:1480px;border:1px solid #f1f1f1;border-radius:12px;overflow:hidden}
.asset-table__head,.asset-row{grid-template-columns:minmax(250px,1.5fr) 80px 130px 100px 150px 110px 120px 100px 150px 150px;padding:0 16px}
.asset-table__head{height:42px;background:#fbfbfb;color:#737373;font-size:12px}
.asset-row{min-height:60px;border-bottom:1px solid #f1f1f1;color:#111;font-size:14px}
.asset-row:hover{background:#fbfbfb}
.asset-name{color:#111}
.asset-name strong{color:#111;font-size:14px;font-weight:500}
.asset-name small{color:#999;font-size:12px}
.list-thumb{display:grid!important;width:36px;height:36px;flex:0 0 36px;place-items:center;border-radius:8px;background:#f5f5f5;color:#737373}
.detail-drawer{width:min(600px,100vw)}

@media (min-width:1500px){.asset-grid{grid-template-columns:repeat(5,minmax(190px,1fr))}}
@media (max-width:1180px){.asset-grid{grid-template-columns:repeat(3,minmax(190px,1fr))}}
@media (max-width:760px){.asset-header{padding:15px 16px 0}.asset-heading-copy p,.context-badge{display:none}.asset-tabs{margin-right:16px;margin-left:16px}.asset-toolbar{margin:12px 16px 0;flex-wrap:wrap}.search-box{order:-1;width:100%;min-width:0}.asset-toolbar select{display:block;flex:1;min-width:0}.view-switch{margin-left:0}.result-bar{padding-right:16px;padding-left:16px}.queue-message{margin-right:16px;margin-left:16px}.asset-grid{grid-template-columns:repeat(2,minmax(160px,1fr));gap:12px;padding-right:16px;padding-left:16px}.asset-table-wrap{padding-right:16px;padding-left:16px}}
@media (max-width:520px){.asset-grid{grid-template-columns:1fr}.view-switch{display:none}.asset-toolbar>.primary-button{margin-left:auto}}

/* Detail drawer follows the latest standalone asset prototype. */
.detail-drawer{width:min(520px,100vw);min-height:0}
.detail-drawer>header{min-height:58px;flex:0 0 auto;padding:10px 20px}
.detail-drawer>header>div{display:flex;min-width:0;flex:1;align-items:center;gap:10px}
.detail-drawer>header h2{display:-webkit-box;overflow:hidden;flex:1;margin:0;font-size:16px;font-weight:600;line-height:1.4;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow-wrap:anywhere;white-space:normal}
.detail-drawer>header>div>span{flex:0 0 auto;color:#999;font-size:12px}
.detail-scroll{min-height:0;flex:1;overflow-y:scroll;scrollbar-gutter:stable;scrollbar-width:thin;scrollbar-color:#c7cbd1 transparent;padding:16px 14px 30px 20px}
.detail-scroll::-webkit-scrollbar{width:10px}
.detail-scroll::-webkit-scrollbar-track{background:transparent}
.detail-scroll::-webkit-scrollbar-thumb{border:3px solid transparent;border-radius:999px;background:#c7cbd1;background-clip:content-box}
.detail-scroll::-webkit-scrollbar-thumb:hover{background:#aeb4bc;background-clip:content-box}
.detail-preview{position:relative;display:grid;height:170px;place-items:center;overflow:hidden;margin-bottom:18px;border-radius:12px;background:#f5f5f5}
.detail-preview img{width:100%;height:100%;object-fit:cover}
.detail-play{position:absolute;display:grid;width:42px;height:42px;place-items:center;border-radius:50%;background:rgba(0,0,0,.55);color:#fff}
.detail-section{margin-bottom:18px}
.detail-section h3{margin:0 0 8px;color:#111;font-size:14px;font-weight:600}
.detail-section dl{display:grid;grid-template-columns:116px minmax(0,1fr);gap:8px 12px;margin:0;border:0}
.detail-section dl>div{display:contents}
.detail-section dt{display:block;min-width:0;padding:2px 0;border:0;color:#999;font-size:12px;line-height:1.45}
.detail-section dt small{display:block;margin-top:2px;color:#737373;font-size:10px}
.detail-section dd{min-width:0;margin:0;padding:2px 0;border:0;color:#111;font-size:14px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere}
.detail-section dl.relation-list{grid-template-columns:116px minmax(0,1fr);gap:9px 12px;border:1px solid #f1f1f1;border-radius:12px;background:#fbfbfb;padding:16px}
.detail-section dl.relation-list dd{color:#111}
.detail-empty{margin:0;border:1px solid #f1f1f1;border-radius:12px;background:#fbfbfb;padding:16px;color:#999;font-size:12px}
.detail-long-value{max-height:132px;overflow-y:auto;border:1px solid #dfe2e6!important;border-radius:8px;background:#fbfbfb;padding:10px 12px!important;color:#111!important;font-size:12px!important}
.detail-tags{display:flex;flex-wrap:wrap;align-items:center;gap:6px;border:0;padding:0}
.detail-tags small{color:#737373;font-size:10px}
.detail-tags span{border-radius:6px;background:#f5f5f5;padding:3px 9px;color:#111;font-size:12px}
.detail-actions{display:flex;justify-content:flex-start;border-top:1px solid #e5e5e5;padding:12px 20px}
.detail-actions .primary-button{flex:1}

@media (max-width:520px){.detail-section dl,.detail-section dl.relation-list{grid-template-columns:100px minmax(0,1fr)}.detail-preview{height:150px}}

/* 字体库（资产库只读 tab）：横向字体预览卡 + 独立筛选与详情路径。字体卡片刻意不使用 .meta-label/.asset-card 体系，避免与视频卡片的契约测试交叉。 */
.asset-toolbar .search-box:has(input[aria-label="搜索字体名称"]){width:min(300px,32vw)}
.font-grid{display:grid;min-height:0;flex:1;grid-template-columns:repeat(3,minmax(0,1fr));grid-auto-rows:max-content;align-content:start;gap:18px;overflow:auto;padding:0 30px 60px}
.font-card{display:flex;flex-direction:column;overflow:hidden;border:1px solid #f1f1f1;border-radius:16px;background:#fff;box-shadow:0 3px 16px 0 #f8f8f8;text-align:left;cursor:pointer;transition:border-color .16s,box-shadow .16s,transform .16s}
.font-card:hover{border-color:#e5e5e5;box-shadow:0 4px 20px 0 rgba(0,0,0,.06);transform:translateY(-2px)}
.font-preview{display:grid;height:120px;place-items:center;overflow:hidden;background:#f5f5f5;border-bottom:1px solid #f1f1f1;padding:0 16px}
.font-sample{max-width:100%;overflow:hidden;color:#111;font-size:26px;line-height:1.35;text-overflow:ellipsis;white-space:nowrap}
.font-card-body{display:flex;flex:1;flex-direction:column;gap:8px;padding:16px}
.font-card-title{display:flex;align-items:center;justify-content:space-between;gap:8px}
.font-card-title>strong{min-width:0;overflow:hidden;font-size:14px;font-weight:600;color:#111;text-overflow:ellipsis;white-space:nowrap}
.font-card-meta{display:flex;align-items:center;gap:8px;color:#999;font-size:12px}
.font-card-meta .font-category{border-radius:4px;background:#f5f5f5;padding:2px 7px;color:#737373;font-size:12px}
.chip{display:inline-flex;flex:0 0 auto;height:22px;align-items:center;border-radius:4px;background:#f3f4f6;padding:0 7px;color:#60646b;font-size:11px;white-space:nowrap}
/* 字体卡操作：下载为次按钮，抽屉内铺满时升级为主按钮（大按钮 36px）。disabled 统一走 #e5e5e5 + #999。 */
.btn-download{display:inline-flex;height:32px;align-items:center;justify-content:center;gap:6px;align-self:flex-start;border:1px solid #dfe2e6;border-radius:8px;background:#fbfbfb;padding:0 16px;color:#111;font-size:14px;font-weight:500;cursor:pointer;transition:border-color .16s,background .16s}
.btn-download:hover:not(:disabled){border-color:#d4d4d4;background:#f5f5f5}
.btn-download:disabled{opacity:.5;border-color:#e5e5e5;background:#e5e5e5;color:#999;cursor:not-allowed}
.btn-download--full{align-self:auto;width:100%;height:36px;border-color:transparent;background:#111;color:#fff}
.btn-download--full:hover:not(:disabled){border-color:transparent;background:#000}
.btn-download--full:disabled{background:#e5e5e5;color:#999}
.detail-kv{display:grid;grid-template-columns:116px minmax(0,1fr);gap:9px 12px;margin:0}
.detail-kv>div{display:contents}
.detail-kv dt{color:#999;font-size:12px;line-height:1.6}
.detail-kv dd{margin:0;color:#111;font-size:14px;line-height:1.6;overflow-wrap:anywhere}
.detail-group-title{margin:6px 0 12px;color:#111;font-size:14px;font-weight:600;line-height:1.4}
.font-detail-preview{display:flex;height:150px;flex-direction:column;align-items:center;justify-content:center;gap:8px;margin-bottom:18px;border:1px solid #f1f1f1;border-radius:12px;background:#f5f5f5}
.font-detail-preview>span{max-width:90%;overflow:hidden;color:#111;font-size:34px;line-height:1.3;text-overflow:ellipsis;white-space:nowrap}
.font-detail-preview>small{color:#999;font-size:12px}
/* 抽屉实时预览：线上 Token—输入框 32px/8px/#dfe2e6，标题 14px/600，预览区 16px/12px/#f5f5f5。 */
.font-live-preview{margin-bottom:18px}
.font-live-preview h4{margin:0 0 8px;color:#111;font-size:14px;font-weight:600;line-height:1.4}
.font-live-preview .preview-input{width:100%;box-sizing:border-box;height:32px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;padding:0 12px;font:inherit;font-size:14px;color:#111;outline:0;transition:border-color .12s,box-shadow .12s}
.font-live-preview .preview-input::placeholder{color:#999}
.font-live-preview .preview-input:focus{border-color:#111;box-shadow:0 0 0 2px rgba(17,17,17,.08)}
.font-live-preview .preview-render{margin-top:10px;border:1px solid #f1f1f1;border-radius:12px;background:#f5f5f5;padding:16px;color:#111;font-size:28px;line-height:1.5;overflow-wrap:anywhere;min-height:64px;word-break:break-all}
.font-live-preview .char-count{display:block;margin-top:6px;color:#999;font-size:12px;text-align:right}
@media (max-width:1180px){.font-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:760px){.asset-toolbar .search-box:has(input[aria-label="搜索字体名称"]){width:100%}.font-grid{grid-template-columns:1fr;padding-right:16px;padding-left:16px}}

/* FontFace 加载态与降级提示 */
.spin{animation:spin-rotate .8s linear infinite}
@keyframes spin-rotate{to{transform:rotate(360deg)}}
.preview-loading{display:flex;align-items:center;gap:8px;color:#999;font-size:14px}
.preview-fallback-hint{display:block;margin-top:6px;color:#a76700;font-size:12px}

/* 抽屉补充字段区块（是否可商用 / 授权时长）：与线上 Token 一致，字段名 12px/#999、值 14px/#111。 */
.font-extra-meta{display:grid;grid-template-columns:116px minmax(0,1fr);gap:9px 12px;margin:18px 0 0}
.font-extra-meta>div{display:contents}
.font-extra-meta dt{color:#999;font-size:12px;line-height:1.6}
.font-extra-meta dd{margin:0;color:#111;font-size:14px;line-height:1.6;overflow-wrap:anywhere}
.font-desc-block{margin:18px 0 0;border-top:1px dashed #e5e5e5;padding-top:12px}
.font-desc-block dt{color:#999;font-size:12px;line-height:1.6}
.font-desc-block dd{margin:4px 0 0;color:#111;font-size:13px;line-height:1.7;overflow-wrap:anywhere;white-space:pre-wrap}

/* 用户上传字体删除：抽屉内危险色入口 + 二次确认弹窗（线上删除交互，危险色 #ff3c3c）。删除按钮只在用户上传字体的抽屉底部出现，预置字体不渲染。 */
.detail-actions .btn-download--full{flex:1;min-width:0}
.btn-delete-font{display:inline-flex;height:32px;flex:0 0 auto;align-items:center;justify-content:center;gap:6px;border:1px solid #ffd6d9;border-radius:8px;background:#fff;padding:0 16px;color:#ff3c3c;font-size:14px;font-weight:500;cursor:pointer;transition:border-color .16s,background .16s}
.btn-delete-font:hover{border-color:#ff3c3c;background:#fff5f5}
.font-delete-modal{width:min(420px,calc(100vw - 40px))}
.font-delete-desc{margin:18px 24px 8px;color:#333;font-size:13px;line-height:21px}
.danger-button{display:inline-flex;height:32px;align-items:center;justify-content:center;border:1px solid #ff3c3c;border-radius:8px;background:#ff3c3c;padding:0 16px;color:#fff;font-size:14px;font-weight:500;cursor:pointer;transition:border-color .16s,background .16s}
.danger-button:hover{border-color:#e62f2f;background:#e62f2f}
</style>
