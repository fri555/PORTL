<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, toRaw, watch } from 'vue'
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
/** 本地确定性镜头数据：保留原始 8 条，再补足 4 页，验证真实分页与去重。 */
const deterministicShots: ContentAsset[] = Array.from({ length: 32 }, (_, index) => {
  const base = initialContentAssets[index % 8]!
  const sequence = index + 9
  return {
    ...base,
    id: `SH-LOCAL-${String(sequence).padStart(3, '0')}`,
    name: `${['防水', '雪地', '细节', '远景', '实测', '鞋身', '鞋底', '山路'][index % 8]}素材 ${String(sequence).padStart(2, '0')}`,
    preview: base.preview,
    size: `${8 + (index * 7) % 48} MB`,
    authorizationStatus: (['无需授权', '永久授权', '授权生效中', '即将到期'] as const)[index % 4]!,
    tags: [...base.tags, index % 2 ? '秋冬上新' : '户外'],
  }
})
const assets = ref<ContentAsset[]>([...initialContentAssets.map(item => ({ ...item })), ...deterministicShots])
const activeCategory = ref<AssetCategory>(route.query.category === 'font' ? '字体库' : '镜头库')
const query = ref('')
const appliedQuery = ref('')
const authorizationFilter = ref('')
const uploadOpen = ref(false)
const directoryOpen = ref(false)
const tagOpen = ref(false)
const customTagOpen = ref(false)
const customTag = ref('')
const selectedDirectoryDraft = ref('')
const selectedTagsDraft = ref<string[]>([])
const detailAsset = ref<ContentAsset | null>(null)
const detailLoading = ref(false)
const detailError = ref(false)
const downloadPending = ref(false)
const previewOpen = ref(false)
const previewError = ref(false)
const previewRetry = ref(0)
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
// 默认严格复刻线上「镜头库」；?legacy=1 保留本地六类资产与字体库扩展入口。
const legacyMode = computed(() => route.query.legacy === '1' || route.query.category === 'font')
const libraryTitle = computed(() => legacyMode.value ? (isOnlyShot.value ? '资产库' : '素材库') : '镜头库')
const visibleCategories = computed<AssetCategory[]>(() => {
  if (!legacyMode.value || isOnlyShot.value) return ['镜头库'] as AssetCategory[]
  return assetCategories
})
const categoryCount = (category: AssetCategory) => category === '字体库' ? fontAssets.value.length : assets.value.filter(item => item.category === category).length
/** 字体库 tab 的隐藏不变量：字体由原内容中心维护，本页只读展示，因此走独立的筛选/卡片/详情/下载路径，不进入视频类上传与 meta-label 契约。 */
const isFontSection = computed(() => activeCategory.value === '字体库')
const filteredAssets = computed(() => {
  if (isFontSection.value) return [] as ContentAsset[]
  const keyword = appliedQuery.value.trim().toLowerCase()
  return assets.value.filter(item => {
    if (item.category !== activeCategory.value) return false
    if (authorizationFilter.value && item.authorizationStatus !== authorizationFilter.value) return false
    if (!keyword) return true
    return [item.name, item.extension, item.brand, item.classification, item.creator, item.tags.join(' '), ...item.detailSections.flatMap(section => section.fields.map(detail => detail.value))].join(' ').toLowerCase().includes(keyword)
  })
})
const libraryAssets = computed(() => assets.value.filter(item => item.category === activeCategory.value))
const isLibraryEmpty = computed(() => !isFontSection.value && (libraryAssets.value.length === 0 || demoState.value === 'empty'))
const PAGE_SIZE = 20
const visibleAssets = ref<ContentAsset[]>([])
const pageNum = ref(0)
const totalCount = ref(0)
const listLoading = ref(true)
const listLoadingMore = ref(false)
const initialError = ref(false)
const pageError = ref(false)
let listRequest = 0
let listTimer: ReturnType<typeof setTimeout> | undefined
const demoState = computed(() => String(route.query.demoState ?? ''))
const hasMore = computed(() => visibleAssets.value.length < totalCount.value)

async function loadPage(reset = false) {
  if (!reset && (listLoading.value || listLoadingMore.value || !hasMore.value || isFontSection.value)) return
  const request = ++listRequest
  if (reset) {
    listLoading.value = true
    pageNum.value = 0
    visibleAssets.value = []
  } else {
    listLoadingMore.value = true
  }
  initialError.value = false
  pageError.value = false
  await new Promise<void>(resolve => { listTimer = setTimeout(resolve, 80) })
  if (request !== listRequest) return
  const nextPage = reset ? 1 : pageNum.value + 1
  if (demoState.value === 'error' || (demoState.value === 'pagination-error' && nextPage > 1)) {
    if (reset) initialError.value = true
    else pageError.value = true
  } else {
    const source = filteredAssets.value
    const list = source.slice((nextPage - 1) * PAGE_SIZE, nextPage * PAGE_SIZE)
    // materialId 对应本地 ContentAsset.id；跨页重复数据不进入网格。
    const seen = new Set(visibleAssets.value.map(item => item.id))
    visibleAssets.value = reset ? list : [...visibleAssets.value, ...list.filter(item => !seen.has(item.id))]
    pageNum.value = nextPage
    totalCount.value = source.length
  }
  listLoading.value = false
  listLoadingMore.value = false
}
watch([activeCategory, authorizationFilter, appliedQuery, demoState], () => { void loadPage(true) }, { immediate: true })
onBeforeUnmount(() => { listRequest += 1; clearTimeout(listTimer) })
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
const resultCount = computed(() => (isFontSection.value ? visibleFonts.value.length : totalCount.value))
function applySearch() {
  if (!isFontSection.value) appliedQuery.value = query.value.trim()
}
function onSearchInput() {
  if (!query.value) appliedQuery.value = ''
}
function clearSearch() {
  query.value = ''
  appliedQuery.value = ''
}
function changeCategory(category: AssetCategory) {
  activeCategory.value = category
  authorizationFilter.value = ''
  fontCategoryPath.value = ['', '']
  statusMessage.value = ''
  query.value = ''
  appliedQuery.value = ''
}
const assetScrollEl = ref<HTMLElement | null>(null)
function onAssetScroll() {
  const element = assetScrollEl.value
  if (element && element.scrollHeight - element.scrollTop - element.clientHeight < 160) void loadPage()
}
function onDropFiles(event: DragEvent) {
  uploadDragging.value = false
  void addFiles(Array.from(event.dataTransfer?.files ?? []))
}
function uploadStageText(item: UploadItem) {
  if (item.stage === 'validating') return '正在校验'
  if (item.stage === 'uploading') return '正在上传文件'
  if (item.stage === 'submitting') return '文件已上传，正在提交审核'
  if (item.stage === 'submitted') return '已提交审核'
  if (item.stage === 'failed') return item.error || '文件上传失败'
  return `${Math.max(0.1, item.file.size / 1024 / 1024).toFixed(1)}MB · 待提交`
}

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
const fontPreviewText = ref('')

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
    fontFaceFamily.value = await loadFont(font)
  } catch {
    fontFaceError.value = true
  } finally {
    fontFaceLoading.value = false
  }
}

/** 详情抽屉字体名预览：优先用真实 FontFace family，失败时降级回 CSS 近似。 */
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
    visibilityDuration: payload.visibilityDuration,
    tags: payload.tags,
    description: payload.description,
  }
  // 固定排序：用户上传字体始终排在预置 manifest 字体之后，新上传追加到 user 段末尾，提交即时与刷新后顺序一致。
  fontAssets.value = [...fontAssets.value, newFont]
  fontUploadOpen.value = false
  statusMessage.value = `${payload.name} 已提交，进入审核队列`
}

const supportedExtensions = ['MP4', 'AVI', 'MOV', 'WMV', 'FLV']
const fileAccept = '.mp4,.avi,.mov,.wmv,.flv,video/mp4,video/x-msvideo,video/quicktime,video/x-ms-wmv,video/x-flv'
type UploadStage = 'validating' | 'ready' | 'uploading' | 'submitting' | 'submitted' | 'failed'
interface UploadItem {
  key: string
  file: File
  stage: UploadStage
  error: string
  result?: ContentAsset
}
const uploadItems = ref<UploadItem[]>([])
const assetFileInput = ref<HTMLInputElement | null>(null)
const assetFolderInput = ref<HTMLInputElement | null>(null)
const uploadDragging = ref(false)
const uploadSubmitting = ref(false)
const formTouched = ref(false)
const validating = computed(() => uploadItems.value.some(item => item.stage === 'validating'))
const uploadBusy = computed(() => uploadSubmitting.value || uploadItems.value.some(item => ['uploading', 'submitting'].includes(item.stage)))
const failedUploadCount = computed(() => uploadItems.value.filter(item => item.stage === 'failed').length)
const canSubmitUpload = computed(() => uploadItems.value.length > 0 && !validating.value && !uploadBusy.value)
const uploadSubmitLabel = computed(() => uploadSubmitting.value ? '正在提交' : failedUploadCount.value ? '重试失败文件' : '提交审核')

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
  uploadItems.value = []
  uploadSubmitting.value = false
  formTouched.value = false
  uploadError.value = ''
  customTag.value = ''
  customTagOpen.value = false
}

function openUpload() {
  resetForm()
  uploadOpen.value = true
  statusMessage.value = ''
}

async function addFiles(files: File[]) {
  if (uploadBusy.value) return
  const additions: UploadItem[] = []
  for (const file of files) {
    const key = `${file.webkitRelativePath || file.name}:${file.size}:${file.lastModified}`
    if (uploadItems.value.some(item => item.key === key)) continue
    const item: UploadItem = { key, file, stage: 'validating', error: '' }
    uploadItems.value.push(item)
    additions.push(item)
  }
  form.file = uploadItems.value[0]?.file ?? null
  await Promise.all(additions.map(async (item) => {
    const extension = item.file.name.split('.').pop()?.toUpperCase() ?? ''
    const message = !assetNameFromFile(item.file)
      ? '文件名无法生成素材名称，请重命名后上传'
      : !supportedExtensions.includes(extension)
        ? '文件格式不支持'
        : !item.file.size
          ? '文件为空，请重新选择'
          : item.file.size > 50 * 1024 * 1024
            ? '单个视频不能超过 50MB'
            : ''
    if (message) {
      uploadItems.value = uploadItems.value.filter(entry => entry.key !== item.key)
      uploadError.value = `${item.file.name}：${message}`
    } else {
      item.stage = 'ready'
    }
  }))
}

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  void addFiles(Array.from(input.files ?? []))
  input.value = ''
}

function removeUploadItem(key: string) {
  if (uploadBusy.value) return
  uploadItems.value = uploadItems.value.filter(item => item.key !== key)
  form.file = uploadItems.value[0]?.file ?? null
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

async function submitUpload() {
  formTouched.value = true
  if (!canSubmitUpload.value) return
  // 目录、标签、描述是生产必填；关联货号保留为本地扩展必填，不能因视觉对齐而丢失。
  if (!form.directory || form.tags.length === 0 || !form.description.trim() || !form.itemCode.trim()) {
    uploadError.value = !form.directory ? '请选择上传目录' : !form.tags.length ? '请至少选择一个标签' : !form.description.trim() ? '请输入素材描述' : '请填写关联货号'
    return
  }
  uploadError.value = ''
  uploadSubmitting.value = true
  const pending = uploadItems.value.filter(item => item.stage === 'ready' || item.stage === 'failed')
  const succeeded: ContentAsset[] = []
  for (const item of pending) {
    item.error = ''
    item.stage = 'uploading'
    await new Promise<void>(resolve => setTimeout(resolve, 40))
    item.stage = 'submitting'
    await new Promise<void>(resolve => setTimeout(resolve, 40))
    const name = assetNameFromFile(item.file)
    if (!name) {
      item.stage = 'failed'
      item.error = '文件名无法生成素材名称，请重命名后上传'
      continue
    }
    const extension = item.file.name.split('.').pop()?.toUpperCase() ?? 'MP4'
    const now = '2026-11-15 18:30:00'
    const size = item.file.size ? `${Math.max(0.01, item.file.size / 1024 / 1024).toFixed(2)} MB` : '待识别'
    const newAsset: ContentAsset = {
      id: `UPLOAD-${Date.now()}-${item.key.length}`,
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
    item.result = newAsset
    item.stage = 'submitted'
    succeeded.push(newAsset)
  }
  assets.value = [...succeeded.reverse(), ...assets.value]
  uploadSubmitting.value = false
  if (succeeded.length === pending.length && uploadItems.value.every(item => item.stage === 'submitted')) {
    uploadOpen.value = false
    void loadPage(true)
    statusMessage.value = `${succeeded.map(item => item.name).join('、')} 已进入审核队列`
  } else {
    uploadError.value = '部分文件提交失败，请重试失败文件'
  }
}

function detailTitle(asset: ContentAsset) {
  return `${asset.category.replace('库', '')}详情`
}

const productionDetail = computed(() => {
  const asset = detailAsset.value
  if (!asset || asset.category !== '镜头库') return null
  const section = (title: string) => asset.detailSections.find(item => item.title === title)
  const legacyBasic = section('基础信息')?.fields ?? []
  const legacyAttrs = section('镜头库属性')?.fields ?? []
  const basicValue = (label: string, fallback = '—') => detailValue(asset, label).trim() || fallback
  const attrValue = (label: string, fallback = '—') => legacyAttrs.find(field => field.label === label)?.value.trim() || fallback
  const formatSize = basicValue('格式 / 大小')
  const creatorAndTime = asset.creator === '当前用户' ? asset.creator : asset.creator
  return {
    related: [
      { label: '关联货号', value: basicValue('关联货号'), source: '上传填写' as const },
      ...(section('关联内容')?.fields.filter(field => field.label !== '关联货号') ?? []),
    ],
    basic: [
      { label: '存储位置', value: asset.directory || basicValue('归属文件夹'), source: '上传填写' as const },
      { label: '格式/大小', value: formatSize, source: '系统识别' as const },
      { label: '尺寸', value: basicValue('尺寸', '1920×1080'), source: '系统识别' as const },
      { label: '时长', value: assetDuration(asset) || '—', source: '系统识别' as const },
      { label: '分辨率', value: basicValue('分辨率', '1920×1080'), source: '系统识别' as const },
      { label: '帧率（帧/秒）', value: basicValue('帧率（帧/秒）', basicValue('帧率', '25')), source: '系统识别' as const },
      { label: '创建人', value: creatorAndTime, source: '系统识别' as const },
      { label: '创建时间', value: asset.createdAt || basicValue('创建时间'), source: '系统识别' as const },
    ],
    attrs: [
      { label: '类型', value: asset.type || '镜头', source: '系统识别' as const },
      { label: '景别', value: attrValue('景别'), source: 'AI识别' as const },
      { label: '场景', value: attrValue('场景', asset.classification), source: 'AI识别' as const },
      { label: '模特', value: attrValue('模特', '无人物出镜'), source: 'AI识别' as const },
      { label: '素材描述', value: attrValue('素材描述'), source: '上传填写' as const },
      { label: '画面描述', value: attrValue('画面描述'), source: 'AI识别' as const },
      { label: '标签', value: asset.tags.join('、'), source: '上传填写' as const },
    ],
    extraGroups: [
      { title: '基础信息', fields: legacyBasic.filter(field => !['存储位置', '归属文件夹', '格式 / 大小', '尺寸', '时长', '分辨率', '帧率', '帧率（帧/秒）', '创建人', '关联货号'].includes(field.label)) },
      { title: '镜头库属性', fields: legacyAttrs.filter(field => !['景别', '场景', '模特', '素材描述', '画面描述', '实际时长'].includes(field.label)) },
      { title: '标签', fields: section('标签')?.fields ?? [] },
      { title: '授权状态', fields: section('授权状态')?.fields ?? [] },
    ].filter(group => group.fields.length > 0),
    legacyLabels: new Set([...legacyBasic, ...legacyAttrs].map(field => field.label)),
  }
})

let detailRequest = 0
async function openDetail(asset: ContentAsset) {
  const request = ++detailRequest
  detailAsset.value = asset
  detailLoading.value = true
  detailError.value = false
  previewOpen.value = false
  previewError.value = false
  await new Promise<void>(resolve => setTimeout(resolve, 100))
  if (request !== detailRequest) return
  detailError.value = demoState.value === 'detail-error'
  detailLoading.value = false
}
function closeDetail() {
  detailRequest += 1
  detailAsset.value = null
  previewOpen.value = false
}
function assetResolution(asset: ContentAsset) {
  return detailValue(asset, '分辨率') || detailValue(asset, '分辨率 / 比例').split('·')[0]?.trim() || (asset.category === '镜头库' ? '1920×1080' : '—')
}
const assetVideoUrl = '/PORTL/assets/video-generation/element-replace/demo-source.mp4'
async function downloadAsset() {
  if (!detailAsset.value || downloadPending.value) return
  downloadPending.value = true
  try {
    await new Promise<void>(resolve => setTimeout(resolve, 250))
    const anchor = document.createElement('a')
    anchor.href = assetVideoUrl
    anchor.download = `${detailAsset.value.name}.${detailAsset.value.extension.toLowerCase()}`
    anchor.click()
  } finally {
    downloadPending.value = false
  }
}

function isLongDetail(value: string) {
  return value.includes('\n') || value.length >= 88
}
</script>

<template>
  <main class="asset-library" data-testid="asset-library">
    <header class="asset-header">
      <h1 data-testid="asset-library-title">{{ libraryTitle }}</h1>
      <button v-if="!isLibraryEmpty" class="primary-button" :data-testid="isFontSection ? 'font-upload-open' : 'open-asset-upload'" @click="isFontSection ? fontUploadOpen = true : openUpload()"><Upload :size="16" />上传{{ isFontSection ? '字体' : categoryLabel }}</button>
    </header>

    <form v-if="!isLibraryEmpty" class="asset-library__search" @submit.prevent="applySearch">
      <label class="search-box">
        <Search :size="16" />
        <input v-if="isFontSection" v-model="query" aria-label="搜索字体名称" placeholder="搜索字体名称" />
        <input v-else v-model="query" aria-label="搜索镜头" placeholder="搜索具体镜头……" @input="onSearchInput" />
        <button v-if="!isFontSection && query" type="button" aria-label="清空搜索" @click="clearSearch"><X :size="14" /></button>
      </label>
      <button class="primary-button" type="submit">{{ isFontSection ? '查询' : '查询' }}</button>
      <button v-if="isFontSection" class="primary-button" type="button" data-testid="font-upload-btn" @click="fontUploadOpen = true"><Upload :size="16" />上传字体</button>
    </form>

    <div v-if="legacyMode" class="asset-extension-row">
      <div class="asset-tabs" role="tablist" aria-label="资产子库">
        <button
          v-for="category in visibleCategories"
          :key="category"
          type="button"
          role="tab"
          :aria-selected="activeCategory === category"
          :class="{ active: activeCategory === category }"
          @click="changeCategory(category)"
        >
          {{ category }}<span>{{ categoryCount(category) }}</span>
        </button>
      </div>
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
      <select v-if="!isFontSection && !isLibraryEmpty" v-model="authorizationFilter" aria-label="授权状态">
        <option value="">授权：全部</option>
        <option>授权生效中</option>
        <option>永久授权</option>
        <option>即将到期</option>
        <option>授权已过期</option>
        <option>无需授权</option>
      </select>
    </div>

    <div v-if="statusMessage" class="queue-message" role="status"><Check :size="16" />{{ statusMessage }}</div>
    <div v-if="legacyMode" class="result-bar">共 {{ resultCount }} 项 · {{ activeCategory }}</div>

    <div v-if="isFontSection" class="asset-scroll">
      <div v-if="fontLoading" class="asset-empty"><Loader2 :size="18" class="spin" />加载中…</div>
      <div v-else class="font-grid" data-testid="font-grid">
        <article v-for="font in visibleFonts" :key="font.id" class="font-card" data-testid="font-card" @click="openFontDetail(font)">
          <div class="font-preview"><span class="font-sample" :style="{ fontFamily: fontPreviewFamily(font) }">{{ font.name }}</span></div>
          <div class="font-card-body">
            <div class="font-card-title"><strong :title="font.name">{{ font.name }}</strong><span class="chip" :class="`authorization-${font.authorizationStatus}`">{{ font.authorizationStatus }}</span></div>
            <div class="font-card-meta"><span class="font-category">{{ font.category }}</span><span class="font-size">{{ font.size }}</span></div>
          </div>
        </article>
      </div>
      <div v-if="!fontLoading && visibleFonts.length === 0" class="asset-empty">未找到符合条件的字体</div>
    </div>

    <div v-else-if="isLibraryEmpty" class="asset-library__empty">
      <Folder :size="48" :stroke-width="1.2" />
      <h2>暂无镜头库</h2>
      <p>请点击「上传镜头」按钮开始上传第一个镜头</p>
      <button class="primary-button" @click="openUpload"><Upload :size="16" />上传镜头</button>
    </div>

    <div v-else ref="assetScrollEl" class="asset-scroll" data-testid="asset-scroll" @scroll.passive="onAssetScroll">
      <div v-if="listLoading" class="asset-grid" aria-busy="true" aria-label="正在加载镜头">
        <div v-for="n in 10" :key="n" class="asset-skeleton"><span></span><span></span><span></span></div>
      </div>
      <div v-else-if="initialError" class="asset-state">
        <h2>镜头加载失败</h2><p>请稍后重试</p><button class="primary-button" @click="loadPage(true)">重新加载</button>
      </div>
      <template v-else>
        <div v-if="visibleAssets.length" class="asset-grid" data-testid="asset-grid">
          <article
            v-for="asset in visibleAssets"
            :key="asset.id"
            class="asset-card"
            data-testid="asset-card"
            role="button"
            tabindex="0"
            :aria-label="`查看 ${asset.name}.${asset.extension}`"
            @click="openDetail(asset)"
            @keydown.enter.prevent="openDetail(asset)"
            @keydown.space.prevent="openDetail(asset)"
          >
            <div class="asset-card__preview">
              <img :src="asset.preview" :alt="asset.name" loading="lazy" />
              <span class="authorization-badge" :class="`authorization-${asset.authorizationStatus}`">{{ asset.authorizationStatus }}</span>
              <i v-if="asset.auditStatus !== '已通过'" class="status-chip" :class="`audit-${asset.auditStatus}`">{{ asset.auditStatus }}</i>
              <span v-if="asset.type === '镜头' || asset.type === '视频'" class="play-button"><Play :size="15" fill="currentColor" /></span>
            </div>
            <div class="asset-card__body">
              <strong :title="`${asset.name}.${asset.extension}`">{{ asset.name }}.{{ asset.extension }}</strong>
              <div class="asset-card__meta">
                <span class="meta-resolution">{{ assetResolution(asset) }}</span>
                <template v-for="(entry, entryIndex) in assetCardMetaEntries(asset)" :key="entry.label">
                  <span v-if="entryIndex === 0" class="meta-divider" aria-hidden="true"></span>
                  <span class="meta-item" :class="entryIndex === 0 ? 'meta-item--lead' : 'meta-item--fixed'"><span class="meta-label">{{ entry.label }}</span><span class="meta-value">{{ entry.value }}</span></span>
                </template>
              </div>
            </div>
          </article>
        </div>
        <div v-else class="asset-state"><h2>暂无搜索结果</h2><p>请尝试其他关键词</p></div>
        <div v-if="visibleAssets.length" class="asset-library__more">
          <span v-if="listLoadingMore"><Loader2 :size="16" class="spin" />正在加载</span>
          <div v-else-if="pageError" class="pagination-error" role="alert"><span>加载失败，已保留当前镜头</span><button class="plain-button" @click="loadPage()">重新加载</button></div>
          <button v-else-if="hasMore" class="plain-button" @click="loadPage()">加载更多</button>
          <span v-else>已展示全部镜头</span>
        </div>
      </template>
    </div>

    <div v-if="uploadOpen" class="modal-layer" @click.self="uploadOpen = false">
      <section class="modal upload-modal" role="dialog" :aria-label="`上传${categoryLabel}`" aria-modal="true" data-testid="asset-upload">
        <header><div><h2>上传{{ categoryLabel }}</h2><span class="review-flow">提交后进入审核队列</span></div><button aria-label="关闭上传弹窗" @click="uploadOpen = false"><X :size="20" /></button></header>
        <div class="upload-body">
          <div class="upload-drop" @dragover.prevent="uploadDragging = true" @dragleave.prevent="uploadDragging = false" @drop.prevent="onDropFiles">
            <Upload :size="22" /><strong>上传视频或文件夹</strong><span>支持 MP4、AVI、MOV、WMV、FLV，单文件不超过 50MB</span>
            <div class="upload-drop__actions">
              <button class="plain-button" @click="assetFileInput?.click()">选择视频</button>
              <button class="plain-button" data-testid="asset-folder-chooser" @click="assetFolderInput?.click()">选择文件夹</button>
            </div>
            <input ref="assetFileInput" data-testid="asset-upload-file" type="file" multiple :accept="fileAccept" @change="onFileChange" />
            <input ref="assetFolderInput" data-testid="asset-upload-folder" type="file" multiple webkitdirectory :accept="fileAccept" @change="onFileChange" />
          </div>
          <div class="upload-files">
            <div class="upload-files__header"><span>添加附件（{{ uploadItems.length }}）</span><button v-if="uploadItems.length" class="text-button" @click="uploadItems = []; form.file = null">清空</button></div>
            <div class="upload-files__list">
              <div v-for="item in uploadItems" :key="item.key" class="upload-file" data-testid="asset-upload-file-row">
                <FileText :size="28" />
                <div class="upload-file__copy">
                  <strong :title="item.file.webkitRelativePath || item.file.name">{{ item.file.webkitRelativePath || item.file.name }}</strong>
                  <span :class="{ 'upload-file__error': item.stage === 'failed' }" :role="item.stage === 'failed' ? 'alert' : 'status'">
                    <Loader2 v-if="['validating', 'uploading', 'submitting'].includes(item.stage)" :size="13" class="spin" />
                    {{ uploadStageText(item) }}
                  </span>
                </div>
                <button class="icon-button" :aria-label="`移除 ${item.file.name}`" :disabled="uploadBusy" @click="removeUploadItem(item.key)"><Trash2 :size="16" /></button>
              </div>
              <div v-if="!uploadItems.length" class="upload-files__empty">暂无本地文件，请在上方点击或拖拽文件</div>
            </div>
          </div>
          <div class="form-grid">
            <div class="form-field form-field--full" data-testid="asset-folder-trigger"><span>上传目录 <b>*</b></span><button class="select-field" data-testid="open-directory-picker" :aria-invalid="formTouched && !form.directory" @click="openDirectoryPicker"><span>{{ form.directory || '请选择目录' }}</span><ChevronRight :size="16" /></button></div>
            <div class="form-field form-field--full" data-testid="asset-label-picker"><span>标签 <b>*</b></span><button class="select-field" data-testid="open-tag-picker" :aria-invalid="formTouched && !form.tags.length" @click="openTagPicker"><span data-testid="selected-tags">{{ form.tags.length ? form.tags.join('、') : '请选择标签' }}</span><Plus :size="16" /></button></div>
            <label class="form-field" data-testid="asset-item-code-field"><span>关联货号 <b>*</b></span><input v-model="form.itemCode" placeholder="输入货号，多个货号；间隔" /></label>
            <label class="form-field"><span>是否可商用</span><select v-model="form.commercial"><option>是</option><option>否</option><option>授权期内可用</option></select></label>
            <label class="form-field" data-testid="asset-authorization-duration-field"><span>授权时长</span><select v-model="form.authorizationDuration" aria-label="授权时长"><option>永久有效</option><option>限时有效</option></select></label>
            <label class="form-field" data-testid="asset-visibility-field"><span>可见保护期</span><select v-model="form.visibility" aria-label="可见保护期"><option>永久可见</option><option>3 天</option><option>7 天</option><option>15 天</option><option>永久保护（仅本部门）</option></select></label>
            <label class="form-field form-field--full" data-testid="asset-description-field"><span>素材描述 <b>*</b><small>{{ form.description.length }}/200</small></span><textarea v-model="form.description" rows="3" maxlength="200" required placeholder="请输入素材描述：画面内容/适用场景/制作要点" /></label>
          </div>
          <p v-if="uploadError" class="form-error" role="alert">{{ uploadError }}</p>
        </div>
        <footer><span v-if="uploadItems.length" class="upload-progress">已提交 {{ uploadItems.filter(item => item.stage === 'submitted').length }}/{{ uploadItems.length }} 个文件</span><button class="plain-button" :disabled="uploadSubmitting" @click="uploadOpen = false">取消</button><button class="primary-button" data-testid="submit-asset-upload" :disabled="!canSubmitUpload" @click="submitUpload"><Loader2 v-if="uploadSubmitting" :size="15" class="spin" />{{ uploadSubmitLabel }}</button></footer>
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
            <input v-model="fontPreviewText" type="text" class="preview-input" maxlength="50" placeholder="输入文字预览字体效果" data-testid="font-preview-input" />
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

    <div v-else-if="detailAsset" class="drawer-layer" @click.self="closeDetail">
      <aside class="detail-drawer" role="dialog" :aria-label="detailTitle(detailAsset)" aria-modal="true" data-testid="asset-detail">
        <header><div><h2 :title="`${detailAsset.name}.${detailAsset.extension}`">{{ detailAsset.name }}.{{ detailAsset.extension }}</h2><span>{{ detailAsset.id }}</span></div><button aria-label="关闭详情" @click="closeDetail"><X :size="20" /></button></header>
        <div class="detail-scroll">
          <div class="detail-preview" data-testid="detail-preview">
            <img :src="detailAsset.preview" :alt="detailAsset.name" />
            <button v-if="detailAsset.type === '镜头' || detailAsset.type === '视频'" class="detail-play" aria-label="预览视频" @click="previewOpen = true; previewError = false"><Play :size="22" fill="currentColor" /></button>
          </div>
          <div v-if="detailLoading" class="detail-loading" aria-busy="true"><Loader2 :size="20" class="spin" />正在加载镜头详情…</div>
          <div v-else-if="detailError" class="asset-state"><h2>详情加载失败</h2><p>请稍后重试</p><button class="primary-button" @click="openDetail(detailAsset)">重新加载</button></div>
          <template v-else-if="productionDetail">
            <section class="detail-related">
              <span class="detail-related__label">关联内容</span>
              <dl v-if="productionDetail.related.length">
                <div v-for="field in productionDetail.related" :key="field.label" data-testid="relation-field">
                  <dt><span data-testid="field-label">{{ field.label }}</span><small data-testid="field-source">（{{ field.source }}）</small></dt>
                  <dd>{{ field.value }}</dd>
                </div>
              </dl>
              <p v-else class="detail-empty" data-testid="empty-relations">暂无关联关系</p>
            </section>
            <section class="detail-section">
              <h3 data-testid="detail-section-title">基础信息</h3>
              <dl class="detail-fields">
                <div v-for="field in productionDetail.basic" :key="field.label" :class="{ 'detail-field--wide': field.label === '存储位置' }" data-testid="detail-field">
                  <dt>{{ field.label }}</dt><dd>{{ field.value }}</dd>
                </div>
              </dl>
            </section>
            <section class="detail-section" data-testid="asset-lens-attrs">
              <h3 data-testid="detail-section-title">镜头库属性</h3>
              <dl class="detail-fields">
                <div v-for="field in productionDetail.attrs" :key="field.label" :class="{ 'detail-field--wide': ['素材描述', '画面描述', '标签'].includes(field.label) }" data-testid="detail-field">
                  <dt>{{ field.label }}</dt><dd :class="{ 'detail-long-value': isLongDetail(field.value) }">{{ field.value }}</dd>
                </div>
              </dl>
            </section>
            <details v-if="productionDetail.extraGroups.length" class="detail-extra">
              <summary>更多本地信息</summary>
              <section v-for="group in productionDetail.extraGroups" :key="group.title" class="detail-extra-group">
                <h4>{{ group.title }}</h4>
                <dl class="detail-fields">
                  <div v-for="field in group.fields" :key="field.label" data-testid="detail-field">
                    <dt><span data-testid="field-label">{{ field.label }}</span><small data-testid="field-source">（{{ field.source }}）</small></dt>
                    <dd>{{ field.value }}</dd>
                  </div>
                </dl>
              </section>
            </details>
          </template>
          <template v-else>
            <section v-for="section in detailAsset.detailSections" :key="section.title" class="detail-section">
              <h3 data-testid="detail-section-title">{{ section.title }}</h3>
              <div v-if="section.title === '标签'" class="detail-tags"><small data-testid="field-source">（上传填写）</small><span v-for="tag in detailAsset.tags" :key="tag">{{ tag }}</span></div>
              <p v-else-if="section.title === '关联内容' && section.fields.length === 0" class="detail-empty" data-testid="empty-relations">暂无关联关系</p>
              <dl v-else :class="{ 'relation-list': section.title === '关联内容' }">
                <div v-for="detail in section.fields" :key="detail.label" :data-testid="section.title === '关联内容' ? 'relation-field' : section.title === '生成来源' ? 'generation-field' : 'detail-field'">
                  <dt><span data-testid="field-label">{{ detail.label }}</span><small data-testid="field-source">（{{ detail.source }}）</small></dt>
                  <dd :class="{ 'detail-long-value': isLongDetail(detail.value) }">{{ detail.value }}</dd>
                </div>
              </dl>
            </section>
          </template>
        </div>
        <footer class="detail-actions"><button class="primary-button" data-testid="download-asset" :disabled="downloadPending" @click="downloadAsset"><Loader2 v-if="downloadPending" :size="15" class="spin" />{{ downloadPending ? '正在下载' : '下载' }}</button></footer>
      </aside>
    </div>

    <div v-if="previewOpen && detailAsset" class="modal-layer preview-layer" @click.self="previewOpen = false">
      <section class="asset-preview" role="dialog" aria-modal="true" aria-label="视频预览" data-testid="asset-preview">
        <header><h2>{{ detailAsset.name }}</h2><button aria-label="关闭视频预览" @click="previewOpen = false"><X :size="20" /></button></header>
        <div class="asset-preview__body">
          <div v-if="previewError" class="asset-state"><h2>暂无法播放此视频</h2><p>可以重新加载或下载后查看</p><button class="plain-button" @click="previewError = false; previewRetry += 1">重新加载</button></div>
          <video v-else :key="previewRetry" :src="assetVideoUrl" :poster="detailAsset.preview" controls autoplay playsinline @error="previewError = true"></video>
        </div>
      </section>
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
  </main>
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
@media (max-width:1180px){.font-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:760px){.asset-toolbar .search-box:has(input[aria-label="搜索字体名称"]){width:100%}.font-grid{grid-template-columns:1fr;padding-right:16px;padding-left:16px}}

/* 列表加载态图标旋转 */
.spin{animation:spin-rotate .8s linear infinite}
@keyframes spin-rotate{to{transform:rotate(360deg)}}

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

/* Production /video-gen/asset-library alignment. Local extensions live in the separated filter row. */
.asset-library{height:100%;min-height:0;overflow:hidden;color:#111;background:#fff}
.asset-header{display:flex;min-height:64px;flex:0 0 auto;align-items:center;justify-content:space-between;padding:16px 32px;border:0}
.asset-header h1{margin:0;color:#111;font-size:20px;line-height:28px;font-weight:600}
.asset-library__search{display:flex;flex:0 0 auto;align-items:center;gap:12px;padding:0 32px 16px}
.asset-library__search .search-box{box-sizing:border-box;width:240px;min-width:240px;height:32px;border-color:#d3d3d3;border-radius:8px;padding:0 10px}
.asset-library__search .search-box input{min-width:0;height:30px;color:#111;font-size:14px;line-height:20px}
.asset-library__search .search-box input::placeholder{color:#999}
.asset-library__search .search-box>button{display:grid;flex:0 0 20px;width:20px;height:20px;place-items:center;border:0;background:transparent;color:#999;cursor:pointer}
.asset-library__search>.primary-button{min-width:64px}
.asset-extension-row{display:flex;min-height:48px;flex:0 0 auto;align-items:center;gap:12px;margin:0 32px 12px;border-top:1px solid #eaeaea;padding-top:8px}
.asset-tabs{min-height:32px;flex:1;gap:4px;margin:0;overflow-x:auto}
.asset-tabs button{height:32px;flex:0 0 auto;border-radius:8px;padding:0 12px;color:#666;font-size:14px;line-height:20px}
.asset-tabs button.active{background:#f7f7f9;color:#111;font-weight:500}
.asset-toolbar{display:none}
.asset-extension-row select{height:32px;border-color:#d3d3d3;border-radius:8px;color:#666;font-size:12px}
.result-bar{min-height:32px;flex:0 0 auto;padding:0 32px 8px;color:#999;font-size:12px;line-height:20px}
.queue-message{flex:0 0 auto;margin:0 32px 8px;border-color:#eaeaea;background:#f7f7f9;color:#111}
.asset-scroll{min-height:0;flex:1;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;scrollbar-gutter:stable}
.asset-grid{display:grid;min-height:0;flex:none;grid-template-columns:repeat(5,minmax(0,1fr));grid-auto-rows:max-content;align-content:start;column-gap:16px;row-gap:20px;overflow:visible;padding:0 32px 24px}
.asset-card{display:block;min-width:0;overflow:visible;border:0;border-radius:0;background:#fff;padding:0;box-shadow:none;cursor:pointer;transition:none}
.asset-card:hover{border:0;box-shadow:none;transform:none}
.asset-card:focus-visible{outline:2px solid #111;outline-offset:4px;border-radius:12px}
.asset-card__preview{position:relative;overflow:hidden;width:100%;aspect-ratio:16/9;border-radius:12px;background:#f7f7f9}
.asset-card__preview img{display:block;width:100%;height:100%;aspect-ratio:auto;object-fit:cover}
.asset-card__body{padding:0}
.asset-card__body>strong{display:block;overflow:hidden;margin-top:12px;color:#111;font-size:14px;line-height:22px;font-weight:500;text-overflow:ellipsis;white-space:nowrap}
.asset-card__meta{display:flex;align-items:center;gap:5px;overflow:hidden;margin-top:4px;color:#999;font-size:12px;line-height:20px}
.meta-resolution{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.asset-library__more{display:flex;min-height:56px;align-items:center;justify-content:center;padding:8px 32px 24px;color:#999;font-size:12px}
.asset-library__more>span{display:inline-flex;align-items:center;gap:6px}
.pagination-error{display:flex;align-items:center;gap:12px;color:#666}
.asset-library__empty,.asset-state{display:flex;min-height:280px;flex:1;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:48px 32px;color:#999;text-align:center}
.asset-library__empty h2,.asset-state h2{margin:0;color:#111;font-size:16px;line-height:24px;font-weight:500}
.asset-library__empty p,.asset-state p{margin:0;color:#999;font-size:14px;line-height:22px}
.asset-skeleton{display:flex;flex-direction:column;gap:8px}
.asset-skeleton span{display:block;border-radius:8px;background:#f7f7f9;animation:skeleton-pulse 1.2s ease-in-out infinite alternate}
.asset-skeleton span:first-child{aspect-ratio:16/9;border-radius:12px}
.asset-skeleton span:nth-child(2){width:70%;height:16px}
.asset-skeleton span:nth-child(3){width:45%;height:14px}
@keyframes skeleton-pulse{to{opacity:.45}}
@media(max-width:1600px){.asset-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:1280px){.asset-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:900px){.asset-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:760px){
  .asset-header{padding:12px 16px}
  .asset-library__search{padding:0 16px 12px}
  .asset-extension-row{margin:0 16px 8px;flex-wrap:wrap}
  .asset-tabs{flex-basis:100%}
  .result-bar{padding-right:16px;padding-left:16px}
  .asset-grid{column-gap:12px;row-gap:16px;padding-right:16px;padding-left:16px}
  .asset-card__meta{font-size:11px}
  .asset-card__meta .meta-item--fixed{display:none}
}
.modal-layer,.drawer-layer{background:rgba(0,0,0,.45)}
.modal{color:#111;border-radius:24px;box-shadow:0 16px 48px rgba(0,0,0,.16)}
.modal>header,.detail-drawer>header{box-sizing:border-box;min-height:61px;height:61px;flex:0 0 61px;border-bottom-color:#eaeaea;padding:0 24px}
.modal h2,.detail-drawer h2{color:#111;font-size:18px;line-height:26px;font-weight:500}
.modal header button,.detail-drawer header button{width:32px;height:32px;color:#666}
.upload-modal{width:740px;height:806px;max-width:calc(100vw - 32px);max-height:calc(100dvh - 32px)}
.upload-modal>header>div{display:flex;align-items:center;gap:12px}
.review-flow{border:0;background:transparent;padding:0;color:#999;font-size:12px}
.upload-body{min-height:0;flex:1;padding:20px 24px}
.upload-drop{position:relative;display:flex;box-sizing:border-box;height:160px;align-items:center;justify-content:center;flex-direction:column;gap:6px;border:1px dashed #d3d3d3;border-radius:12px;background:#f7f7f9;cursor:pointer}
.upload-drop.is-dragging{border-color:#111;background:#f0f0f2}
.upload-drop>svg{color:#666}
.upload-drop strong{font-size:14px;line-height:22px;font-weight:500}
.upload-drop>span{color:#999;font-size:12px;line-height:18px}
.upload-drop__actions{display:flex;gap:8px;margin-top:4px}
.upload-drop input{position:absolute;width:1px;height:1px;opacity:0}
.upload-files{margin-top:16px;border:1px solid #eaeaea;border-radius:12px;overflow:hidden}
.upload-files__header{display:flex;height:40px;align-items:center;justify-content:space-between;border-bottom:1px solid #eaeaea;padding:0 12px;color:#666;font-size:12px}
.upload-files__list{height:280px;overflow-y:auto;padding:0 12px}
.upload-file{display:flex;align-items:center;gap:12px;border-bottom:1px solid #f0f0f0;padding:12px 0;color:#666}
.upload-file:last-child{border-bottom:0}
.upload-file__copy{display:flex;min-width:0;flex:1;flex-direction:column;gap:4px}
.upload-file__copy strong{overflow:hidden;color:#111;font-size:13px;line-height:20px;font-weight:400;text-overflow:ellipsis;white-space:nowrap}
.upload-file__copy span{display:flex;align-items:center;gap:4px;color:#999;font-size:12px;line-height:18px}
.upload-file__copy .upload-file__error{color:#d7000f}
.upload-files__empty{display:grid;height:100%;place-items:center;color:#999;font-size:12px}
.icon-button,.text-button{border:0;background:transparent;color:#999;cursor:pointer}
.icon-button{display:grid;width:28px;height:28px;place-items:center}
.text-button{font-size:12px}
.form-grid{grid-template-columns:1fr 1fr;gap:16px;margin-top:20px}
.form-field{gap:8px}
.form-field>span{display:flex;align-items:center;gap:4px;color:#666;font-size:13px;line-height:20px}
.form-field>span small{margin-left:auto;color:#999;font-size:12px}
.form-field b{color:#d7000f;font-weight:400}
.form-field input,.form-field textarea,.select-field{height:36px;border-color:#d3d3d3;border-radius:8px;color:#111;font-size:14px}
.form-field textarea{height:auto;min-height:76px}
.select-field span{color:#111}
.select-field[aria-invalid="true"],.form-field textarea[required]:invalid{border-color:#d7000f}
.form-error{margin-top:12px;color:#d7000f;font-size:12px}
.upload-modal>footer{display:flex;min-height:72px;align-items:center;gap:12px;border-top-color:#eaeaea;padding:16px 24px}
.upload-progress{margin-right:auto;color:#999;font-size:12px}
.primary-button,.plain-button{height:36px;border-radius:8px;font-size:14px;line-height:20px}
.primary-button:disabled{border-color:#eaeaea;background:#eaeaea;color:#999}
.asset-library__search .primary-button,.asset-header .primary-button{height:32px}
.detail-drawer{width:640px;max-width:100vw;height:100dvh;min-height:0}
.detail-drawer>header{padding:0 24px}
.detail-drawer>header>div{min-width:0}
.detail-drawer>header h2{margin:0;font-size:18px;line-height:26px;font-weight:500}
.detail-drawer>header>div>span{display:none}
.detail-scroll{flex:1;padding:20px 24px 32px}
.detail-preview{width:100%;height:auto;aspect-ratio:592/331;margin-bottom:24px;border-radius:12px;background:#f7f7f9}
.detail-preview img{width:100%;height:100%;object-fit:cover}
.detail-play{width:48px;height:48px;border:0;background:rgba(0,0,0,.55);cursor:pointer}
.detail-related{display:flex;flex-direction:column;gap:12px;margin-bottom:24px;border-radius:12px;background:#f7f7f9;padding:16px}
.detail-related__label{color:#666;font-size:13px;line-height:20px}
.detail-related dl{display:grid;gap:8px;margin:0}
.detail-related dl>div{display:grid;grid-template-columns:88px minmax(0,1fr);gap:16px;align-items:start}
.detail-related dt{display:flex;gap:4px;color:#999;font-size:12px;line-height:20px}
.detail-related dt small{color:#999;font-size:10px}
.detail-related dd{margin:0;color:#111;font-size:14px;line-height:20px;overflow-wrap:anywhere}
.detail-section{margin-bottom:24px}
.detail-section h3{margin:0 0 12px;color:#111;font-size:14px;line-height:22px;font-weight:500}
.detail-fields{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;margin:0}
.detail-fields>div{min-width:0}
.detail-fields>div.detail-field--wide{grid-column:1/-1}
.detail-fields dt{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 4px;padding:0;border:0;color:#999;font-size:12px;line-height:18px}
.detail-fields dt small{color:#999;font-size:10px}
.detail-fields dd{min-width:0;margin:0;padding:0;border:0;color:#111;font-size:14px;line-height:22px;white-space:pre-wrap;overflow-wrap:anywhere}
.detail-long-value{max-height:132px;overflow-y:auto;border:0!important;border-radius:0;background:transparent;padding:0!important;font-size:14px!important}
.detail-loading{display:flex;min-height:160px;align-items:center;justify-content:center;gap:8px;color:#999;font-size:14px}
.detail-extra{border-top:1px solid #eaeaea;padding-top:16px;color:#666;font-size:13px}
.detail-extra summary{cursor:pointer}
.detail-extra .detail-fields{margin-top:16px}
.detail-extra-group+.detail-extra-group{margin-top:22px}
.detail-extra-group h4{margin:18px 0 0;color:#111;font-size:14px;font-weight:600;line-height:1.5}
.detail-empty{margin:0;color:#999;font-size:13px;line-height:1.6}
.detail-actions{min-height:64px;flex:0 0 auto;justify-content:flex-end;border-top-color:#eaeaea;padding:12px 24px}
.detail-actions .primary-button{min-width:120px}
.asset-preview{display:flex;width:740px;max-width:calc(100vw - 32px);max-height:calc(100dvh - 32px);flex-direction:column;border-radius:24px;background:#fff;overflow:hidden}
.asset-preview>header{display:flex;height:61px;flex:0 0 61px;align-items:center;justify-content:space-between;border-bottom:1px solid #eaeaea;padding:0 24px}
.asset-preview h2{margin:0;font-size:18px;line-height:26px;font-weight:500}
.asset-preview header button{display:grid;width:32px;height:32px;place-items:center;border:0;background:transparent;color:#666}
.asset-preview__body{display:grid;height:380px;place-items:center;background:#111}
.asset-preview video{width:100%;height:100%;object-fit:contain}
.font-grid{grid-template-columns:repeat(5,minmax(0,1fr));column-gap:16px;row-gap:20px;padding:0 32px 24px}
.font-card{border:0;border-radius:0;box-shadow:none}
.font-card:hover{border:0;box-shadow:none;transform:none}
.font-preview{height:120px;border:0;border-radius:12px;background:#f7f7f9}
.font-card-body{padding:12px 0 0}
.font-live-preview{margin-bottom:18px}
.font-live-preview h4{margin:0 0 8px;color:#111;font-size:14px;font-weight:600;line-height:1.4}
.font-live-preview .preview-input{width:100%;box-sizing:border-box;height:32px;border:1px solid #dfe2e6;border-radius:8px;background:#fff;padding:0 12px;font:inherit;font-size:14px;color:#111;outline:0;transition:border-color .12s,box-shadow .12s}
.font-live-preview .preview-input::placeholder{color:#999}
.font-live-preview .preview-input:focus{border-color:#111;box-shadow:0 0 0 2px rgba(17,17,17,.08)}
.font-live-preview .preview-render{display:flex;align-items:center;gap:8px;margin-top:10px;border:1px solid #f1f1f1;border-radius:12px;background:#f5f5f5;padding:16px;color:#111;font-size:28px;line-height:1.5;overflow-wrap:anywhere;min-height:64px;word-break:break-all}
.font-live-preview .char-count{display:block;margin-top:6px;color:#999;font-size:12px;text-align:right}
.preview-fallback-hint{display:block;margin-top:6px;color:#a76700;font-size:12px}
.spin{animation:spin-rotate .8s linear infinite}
@keyframes spin-rotate{to{transform:rotate(360deg)}}
@media(max-width:1600px){.font-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:1280px){.font-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:900px){.font-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:760px){
  .asset-library__search .search-box{width:100%;min-width:0;flex:1}
  .asset-library__search{flex-wrap:wrap}
  .asset-library__search>.primary-button{margin-left:auto}
  .upload-modal{height:auto;max-height:calc(100dvh - 24px)}
  .upload-files__list{height:200px}
  .form-grid{grid-template-columns:1fr}
  .form-field--full{grid-column:auto}
  .detail-scroll{padding:16px}
  .detail-fields{grid-template-columns:1fr}
  .detail-related dl>div{grid-template-columns:1fr;gap:4px}
  .font-grid{grid-template-columns:1fr;padding-right:16px;padding-left:16px}
}
</style>
