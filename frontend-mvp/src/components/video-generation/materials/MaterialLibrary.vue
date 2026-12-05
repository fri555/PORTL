<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { routeLocationKey } from 'vue-router'

type LibraryType = 'PRODUCT' | 'MODEL' | 'SCENE' | 'BGM'
type AuthStatus = 'ACTIVE' | 'PENDING' | 'PERMANENT' | 'EXPIRED' | 'NEEDLESS'
type CertStatus = 'Active' | 'Processing' | 'Failed' | 'Init'

interface Material {
  libraryType: LibraryType
  materialId: string
  materialName: string
  materialUrl: string
  sourceImageUrlList: { url: string }[]
  authStatus: AuthStatus
  enabled: boolean
  canEnable: boolean
  canEdit: boolean
  approveStatusName: string
  fileSizeText: string
  width?: number
  height?: number
  createUserName: string
  createTime: string
  goodsNo?: string
  categoryName?: string
  goodsName?: string
  brand?: string
  season?: string
  sexText?: string
  color?: string
  description?: string
  sourceTypeName?: string
  shopNames?: string
  modelType?: number
  certStatus?: CertStatus
  modelExtra?: Record<string, string>
  abilityTags?: string[]
  styleTags?: string[]
  applicableCategories?: string[]
  employmentTypeName?: string
  portraitLicenseTypeName?: string
  portraitExpireDate?: string
  licenseExpireDate?: string
  visibleDurationName?: string
}

const AUTH_LABELS: Record<AuthStatus, string> = {
  ACTIVE: '授权生效中', PENDING: '授权待生效', PERMANENT: '永久授权', EXPIRED: '授权已过期', NEEDLESS: '无需授权',
}
const AUTH_OPTIONS = [{ value: 'ALL', label: '全部授权' }, ...Object.entries(AUTH_LABELS).map(([value, label]) => ({ value, label }))]
const TABS: { value: LibraryType; label: string }[] = [
  { value: 'PRODUCT', label: '商品多视图' }, { value: 'MODEL', label: '模特库' }, { value: 'SCENE', label: '场景模板' }, { value: 'BGM', label: 'BGM' },
]
const PLACEHOLDERS: Record<LibraryType, string> = {
  PRODUCT: '搜索货号、素材名（如EG4958）', MODEL: '搜索模特名称', SCENE: '搜索模板名称', BGM: '搜索音乐名称、风格或标签',
}
const EMPTY_COPY: Record<LibraryType, string> = {
  PRODUCT: '暂无商品多视图', MODEL: '暂无模特素材', SCENE: '暂无场景模板', BGM: '暂无背景音乐，点击「上传 BGM」添加',
}
const AUTH_SEQUENCE: AuthStatus[] = ['ACTIVE', 'PERMANENT', 'PENDING', 'NEEDLESS', 'EXPIRED']
const CERT_LABELS: Record<CertStatus, string> = { Init: '—', Active: '校验通过', Processing: '校验中', Failed: '校验未通过' }
const PAGE_SIZE = 20

const route = inject(routeLocationKey, null)
const initialTab = (): LibraryType => {
  const queryTab = route?.query.tab ?? new URLSearchParams(window.location.search).get('tab')
  return queryTab === 'model' ? 'MODEL' : queryTab === 'scene' ? 'SCENE' : queryTab === 'bgm' ? 'BGM' : 'PRODUCT'
}
const activeTab = ref<LibraryType>(initialTab())
const searchInput = ref('')
const keyword = ref('')
const authFilter = ref('ALL')
const loading = ref(true)
const initialError = ref(false)
const loadingMore = ref(false)
const loadMoreError = ref(false)
const items = ref<Material[]>([])
const total = ref(0)
const page = ref(1)
const loadMoreRef = ref<HTMLElement | null>(null)
const scrollRef = ref<HTMLElement | null>(null)
const demoError = new URLSearchParams(window.location.search).get('demoState') === 'error'
let demoErrorConsumed = false
let requestId = 0
let observer: IntersectionObserver | undefined

// Deterministic local artwork: no remote requests, stable between visits.
const svgArt = (a: string, b: string, accent: string, index: number) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient><linearGradient id="s"><stop stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity=".08"/></linearGradient></defs><rect width="800" height="800" fill="url(#g)"/><circle cx="${590 - index * 7}" cy="150" r="95" fill="${accent}" opacity=".6"/><path d="M0 610L330 270l210 240 130-120 130 130v280H0z" fill="#18222c" opacity=".22"/><rect x="95" y="115" width="225" height="430" rx="110" fill="url(#s)"/><rect x="360" y="215" width="330" height="330" rx="8" fill="#fff" opacity=".22"/><path d="M390 530V270h270" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="10"/><rect y="690" width="800" height="110" fill="#111" opacity=".12"/></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
const productArt = (index: number) => {
  const goods = ['EG4958', 'KB2466']
  const sets = [
    ['/PORTL/hang-import/EG4958/stitched.jpg', '/PORTL/hang-import/EG4958/white/EG4958(B1).jpg', '/PORTL/hang-import/EG4958/detail/EG4958(C1).jpg'],
    ['/PORTL/hang-import/KB2466/stitched-2026.jpg', '/PORTL/hang-import/KB2466/white/KB2466(B1).jpg', '/PORTL/hang-import/KB2466/detail/KB2466(C1).jpg'],
  ]
  return sets[goods.findIndex((name) => name === `EG${4958 + index}`) >= 0 ? 0 : index % sets.length]!
}
const modelArt = (index: number) => [
  '/PORTL/assets/video-generation/element-replace/person-a.png',
  '/PORTL/assets/video-generation/element-replace/person-b.png',
][index % 2]!
const scenePalettes = [
  ['#d9c8b4', '#7d8d89', '#ead9bd'], ['#c5d5de', '#577b91', '#f2e6ce'], ['#d8c7ca', '#765a68', '#e8cdb8'],
  ['#c9d1bd', '#5e7558', '#efe3b7'], ['#d8d1c2', '#726957', '#f1e6d3'], ['#c4c8d4', '#575f7d', '#e3d5c4'],
]
const productNames = ['轻氧通勤衬衫', '云感羊毛针织开衫', '城市机能短款夹克', '复古水洗直筒牛仔裤', '极简真丝方领衬衫', '暖绒半高领打底衫', '柔雾垂感西装外套', '法式条纹长袖上衣']
const modelNames = ['林夏 · 都市通勤', '陈默 · 极简棚拍', '苏晚 · 秋冬氛围', '周屿 · 运动户外', '许知 · 轻奢质感', '江澄 · 日常休闲', '沈星 · 甜酷时尚', '顾言 · 商务休闲']
const sceneNames = ['奶油色极简影棚', '晨光原木工作室', '复古砖墙摄影空间', '雾感水泥工业场景', '暖调沙发生活场景', '城市天际线露台']

function makeMaterial(type: LibraryType, index: number): Material {
  const id = `${type.toLowerCase()}-${String(index + 1).padStart(3, '0')}`
  const authStatus = AUTH_SEQUENCE[index % AUTH_SEQUENCE.length]!
  const base: Material = {
    libraryType: type, materialId: id, materialName: '', materialUrl: '', sourceImageUrlList: [],
    authStatus, enabled: index % 4 !== 0, canEnable: true, canEdit: true,
    approveStatusName: index % 7 === 0 ? '审核通过' : '已通过', fileSizeText: `${(1.2 + (index % 8) * 0.37).toFixed(1)} MB`,
    width: index % 7 === 6 ? undefined : 1200, height: index % 7 === 6 ? undefined : 1600,
    createUserName: ['林小满', '陈序', '周可'][index % 3]!,
    createTime: `2026-11-${String(28 - index % 20).padStart(2, '0')} 14:32:18`,
    description: '适用于品牌上新、短视频与详情页展示；画面干净，主体完整，保留自然纹理与细节。',
  }
  if (type === 'PRODUCT') {
    const art = productArt(index)
    const goodsNo = `EG${4958 + (index % 12) * 7}`
    base.materialName = `${goodsNo} · ${productNames[index % productNames.length]}`
    base.materialUrl = art[0]!
    base.sourceImageUrlList = art.map((url) => ({ url }))
    Object.assign(base, {
      goodsNo, categoryName: ['女装 / 衬衫', '女装 / 针织', '男装 / 夹克', '女装 / 裤装'][index % 4],
      goodsName: productNames[index % productNames.length], brand: ['MOKA', 'SOARE', 'NOVA'][index % 3],
      season: '2026 秋冬', sexText: index % 2 ? '女款' : '中性', color: ['燕麦白', '雾霾蓝', '曜石黑'][index % 3],
      visibleDurationName: '无保护', sourceTypeName: '商品任务',
    })
  } else if (type === 'MODEL') {
    base.materialName = modelNames[index % modelNames.length]!
    base.materialUrl = modelArt(index)
    base.sourceImageUrlList = [0, 1, 2].map((offset) => ({ url: modelArt(index + offset) }))
    Object.assign(base, {
      modelType: index % 4 === 3 ? 2 : 1, certStatus: (['Active', 'Active', 'Failed', 'Active', 'Init'] as CertStatus[])[index % 5],
      shopNames: index % 3 === 0 ? '天马旗舰店 / 杭州店' : '杭州天马旗舰店',
      modelExtra: { gender: index % 3 === 0 ? '男' : '女', bodyType: ['标准', '苗条', '健壮'][index % 3]!, ageRange: ['18-25', '26-35', '36-45'][index % 3]!, applicableGender: ['女装', '男装', '中性通用'][index % 3]! },
      abilityTags: ['站姿', '坐姿', '手持'], styleTags: ['通勤', '极简'], applicableCategories: ['女装', '男装'],
      employmentTypeName: index % 4 === 3 ? '不适用' : index % 2 ? '全职' : '兼职', portraitLicenseTypeName: index % 2 ? '限时商用' : '永久买断',
      portraitExpireDate: index % 2 ? '2027-06-30 23:59:59' : '', licenseExpireDate: index % 2 ? '2027-06-30 23:59:59' : '',
      visibleDurationName: '7 天', sourceTypeName: '店铺上传',
    })
  } else if (type === 'BGM') {
    const names = ['轻快日常', '都市通勤', '温暖民谣', '极简氛围', '活力上新', '质感大片', '慵懒爵士', '夏日海风']
    base.materialName = `${names[index % names.length]} · BGM ${String(index + 1).padStart(2, '0')}`
    base.materialUrl = '/PORTL/assets/video-generation/speech-synthesis/demo.mp3'
    base.fileSizeText = `${(2.4 + (index % 6) * 0.8).toFixed(1)} MB`
    base.width = undefined
    base.height = undefined
    Object.assign(base, {
      description: '适用于商品展示、门店日常与短视频剪辑的背景音乐。',
      modelExtra: { duration: `${35 + index % 5 * 11} 秒`, bpm: `${82 + index % 6 * 12} BPM`, mood: ['轻快', '温暖', '简约', '活力'][index % 4] },
      styleTags: ['通勤', '轻快'], applicableCategories: ['女装', '男装', '鞋靴'], sourceTypeName: '音乐素材',
    })
  } else {
    const palette = scenePalettes[index % scenePalettes.length]!
    base.materialName = `${sceneNames[index % sceneNames.length]} ${String(index + 1).padStart(2, '0')}`
    base.materialUrl = svgArt(palette[0]!, palette[1]!, palette[2]!, index)
    base.sourceImageUrlList = [0, 1, 2].map((offset) => ({ url: svgArt(palette[0]!, palette[1]!, palette[2]!, index + offset) }))
    Object.assign(base, { sourceTypeName: index % 3 === 0 ? '' : '场景任务', licenseExpireDate: index % 2 ? '2027-01-01 00:00:00' : '', visibleDurationName: ['无保护', '3 天', '7 天', '15 天'][index % 4]! })
  }
  return base
}

const mocks = reactive<Record<LibraryType, Material[]>>({
  PRODUCT: Array.from({ length: 43 }, (_, index) => makeMaterial('PRODUCT', index)),
  MODEL: Array.from({ length: 41 }, (_, index) => makeMaterial('MODEL', index)),
  SCENE: Array.from({ length: 39 }, (_, index) => makeMaterial('SCENE', index)),
  BGM: Array.from({ length: 24 }, (_, index) => makeMaterial('BGM', index)),
})
const hasFilters = computed(() => Boolean(keyword.value) || authFilter.value !== 'ALL')
const filtered = computed(() => mocks[activeTab.value].filter((item) => {
  const search = keyword.value.replace(/\s+/g, '').toLowerCase()
  const text = [item.materialName, item.goodsNo, item.categoryName].filter(Boolean).join(' ').toLowerCase().replace(/\s+/g, '')
  return (authFilter.value === 'ALL' || item.authStatus === authFilter.value) && (!search || text.includes(search))
}))
const hasMore = computed(() => items.value.length < total.value)

function sourceText(item: Material) {
  return item.sourceTypeName?.trim() || '人工上传'
}
function dimensionText(item: Material) {
  return item.width && item.height ? `${item.width}*${item.height}` : '—'
}
function text(value?: string | number) {
  return value !== undefined && String(value).trim() ? String(value) : '—'
}
function modelName(item: Material) {
  return item.materialName.replace(/\.[^.]+$/, '')
}
function certText(status?: CertStatus) {
  return status ? CERT_LABELS[status] : '—'
}
function certifyText(status?: CertStatus) {
  return status === 'Processing' ? '校验中' : status === 'Failed' ? '重新校验' : '真人校验'
}
async function fetchPage(targetPage: number, request: number) {
  await new Promise((resolve) => setTimeout(resolve, targetPage === 1 ? 180 : 450))
  if (request !== requestId) return false
  if (demoError && targetPage === 2 && !demoErrorConsumed) {
    demoErrorConsumed = true
    throw new Error('本地演示：加载失败')
  }
  const start = (targetPage - 1) * PAGE_SIZE
  const list = filtered.value.slice(start, start + PAGE_SIZE)
  if (targetPage === 1) items.value = list
  else items.value = [...items.value, ...list]
  total.value = filtered.value.length
  page.value = targetPage
  return true
}
async function loadFirstPage() {
  const request = ++requestId
  loading.value = true
  initialError.value = false
  loadMoreError.value = false
  loadingMore.value = false
  items.value = []
  if (typeof scrollRef.value?.scrollTo === 'function') scrollRef.value.scrollTo({ top: 0 })
  else if (scrollRef.value) scrollRef.value.scrollTop = 0
  try { await fetchPage(1, request) } catch { if (request === requestId) initialError.value = true }
  finally { if (request === requestId) loading.value = false }
}
async function loadMore() {
  if (loading.value || loadingMore.value || initialError.value || !hasMore.value) return
  const request = requestId
  loadingMore.value = true
  loadMoreError.value = false
  try { await fetchPage(page.value + 1, request) } catch { if (request === requestId) loadMoreError.value = true }
  finally { if (request === requestId) loadingMore.value = false }
}
function setupObserver() {
  observer?.disconnect()
  if (!loadMoreRef.value) return
  observer = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting) void loadMore() }, { root: scrollRef.value, rootMargin: '80px', threshold: 0 })
  observer.observe(loadMoreRef.value)
}
watch([loading, hasMore, loadMoreError], () => watchLoadMore(), { flush: 'post' })
function watchLoadMore() {
  nextTick(() => {
    if (loadMoreRef.value && !observer) setupObserver()
    else if (loadMoreRef.value) observer?.observe(loadMoreRef.value)
    else observer?.disconnect()
  })
}
function applyQuery() {
  keyword.value = searchInput.value.trim().replace(/\s+/g, '')
  void loadFirstPage()
}
function switchTab(type: LibraryType) {
  if (type === activeTab.value) return
  activeTab.value = type
  searchInput.value = ''
  keyword.value = ''
  authFilter.value = 'ALL'
  void loadFirstPage()
}

// Detail and local mutations
const detailOpen = ref(false)
const detail = ref<Material | null>(null)
const detailAudio = ref<HTMLAudioElement | null>(null)
const detailBusy = ref(false)
const certifying = ref(false)
const editOpen = ref(false)
const editing = ref<Material | null>(null)
const editBusy = ref(false)
const notice = ref('')
let noticeTimer: ReturnType<typeof setTimeout> | undefined
function toast(message: string) {
  notice.value = message
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => { notice.value = '' }, 2600)
}
function openDetail(item: Material) {
  // 只复制顶层字段：Vue Proxy 不能直接进入 structuredClone/IndexedDB 链路。
  detail.value = { ...item }
  detailOpen.value = true
}
function closeDetail() {
  detailAudio.value?.pause()
  detailOpen.value = false
}
function toggleCardAudio(item: Material, event: MouseEvent) {
  event.stopPropagation()
  const audio = (event.currentTarget as HTMLElement).parentElement?.querySelector('audio') as HTMLAudioElement | null
  document.querySelectorAll<HTMLAudioElement>('.mat-lib audio').forEach((entry) => { if (entry !== audio) entry.pause() })
  if (audio?.paused) void audio.play().catch(() => toast('浏览器暂时无法播放该音频'))
}
const basicFields = computed(() => detail.value ? [
  ['内容类型', detail.value.libraryType === 'BGM' ? '音频' : '图片'], ['审核状态', detail.value.approveStatusName], ['格式/大小', detail.value.fileSizeText],
  ['尺寸', dimensionText(detail.value)], ['创建人', detail.value.createUserName], ['创建时间', detail.value.createTime],
] : [])
const attrFields = computed(() => {
  const item = detail.value
  if (!item) return []
  if (item.libraryType === 'PRODUCT') return [
    ['关联商品', item.goodsName], ['是否可商用', item.authStatus === 'NEEDLESS' ? '不可商用' : '可商用'], ['品牌', item.brand], ['货季', item.season],
    ['性别', item.sexText], ['货号', item.goodsNo], ['品类', item.categoryName], ['颜色', item.color], ['素材描述', item.description], ['可见保护期', item.visibleDurationName],
  ]
  if (item.libraryType === 'MODEL') return [
    ['模特名', modelName(item)], ['模特类型', item.modelType === 2 ? 'AI 模特' : '真人模特'], ['真人校验', certText(item.certStatus)],
    ['模特性别', item.modelExtra?.gender], ['体型', item.modelExtra?.bodyType], ['适用年龄段', item.modelExtra?.ageRange],
    ['适用性别', item.modelExtra?.applicableGender], ['能力标签', item.abilityTags?.join('/')], ['风格标签', item.styleTags?.join('/')],
    ['适用品类', item.applicableCategories?.join('/')], ['用工性质', item.employmentTypeName], ['归属店铺', item.shopNames],
    ...(item.modelType === 2 ? [] : [['是否可商用', item.authStatus === 'NEEDLESS' ? '不可商用' : '可商用']]), ['素材描述', item.description],
  ]
  if (item.libraryType === 'BGM') return [
    ['时长', item.modelExtra?.duration], ['BPM', item.modelExtra?.bpm], ['风格', item.modelExtra?.mood],
    ['适用品类', item.applicableCategories?.join('/')], ['是否可商用', item.authStatus === 'NEEDLESS' ? '不可商用' : '可商用'], ['素材描述', item.description],
  ]
  return [['是否可商用', item.authStatus === 'NEEDLESS' ? '不可商用' : '可商用'], ['素材描述', item.description], ['可见保护期', item.visibleDurationName]]
})
const attrTitle = computed(() => ({ PRODUCT: '商品多视图属性', MODEL: '模特库属性', SCENE: '场景模板属性', BGM: 'BGM 属性' })[detail.value?.libraryType ?? 'PRODUCT'])
const authNote = computed(() => detail.value?.libraryType === 'MODEL' ? detail.value.licenseExpireDate?.slice(0, 10) || detail.value.portraitExpireDate?.slice(0, 10) ? `内容授权 ${(detail.value.licenseExpireDate || detail.value.portraitExpireDate)!.slice(0, 10)} 到期` : detail.value.portraitLicenseTypeName : undefined)
function syncItem(updated: Material) {
  const index = items.value.findIndex((item) => item.materialId === updated.materialId)
  if (index >= 0) items.value[index] = { ...updated }
}
async function toggleEnabled(value: boolean) {
  if (!detail.value) return
  detailBusy.value = true
  detail.value.enabled = value
  syncItem(detail.value)
  detailBusy.value = false
  toast(value ? '已启用' : '已停用')
}
async function certify() {
  if (!detail.value || detail.value.libraryType !== 'MODEL' || certifying.value || detail.value.certStatus === 'Processing') return
  detail.value.certStatus = 'Processing'
  syncItem(detail.value)
  certifying.value = true
  await new Promise((resolve) => setTimeout(resolve, 800))
  if (detail.value) { detail.value.certStatus = 'Active'; syncItem(detail.value) }
  certifying.value = false
  toast('真人校验已通过')
}

function downloadUrl(url: string, name: string) {
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
}
function downloadMaterial() {
  if (!detail.value) return
  const urls = detail.value.sourceImageUrlList.map((source) => source.url)
  if (detail.value.materialUrl) urls.unshift(detail.value.materialUrl)
  urls.forEach((url, index) => downloadUrl(url, `${detail.value!.materialName}${urls.length > 1 ? `_${index + 1}` : ''}`))
  toast('已开始下载')
}

// Forms: shared by upload and edit, all writes stay in local component state.
const emptyModelForm = () => ({
  materialUrl: '', fileName: '', modelName: '', modelType: 1, portraitLicenseType: 1, portraitExpireDate: '',
  gender: '女', bodyType: '标准', ageRange: '18-25', applicableGender: '女装', employmentType: 'PART_TIME',
  abilityTags: [] as string[], styleTags: [] as string[], applicableCategories: [] as string[], description: '',
  authStatus: 'ACTIVE' as AuthStatus, licenseDuration: 1, licenseExpireDate: '', commercialFlag: 1, visibleDuration: 'NONE',
})
const emptySceneForm = () => ({ materialUrl: '', fileName: '', templateName: '', commercialFlag: 1, licenseDuration: 1, licenseExpireDate: '', visibleDuration: 'NONE', description: '' })
const emptyProductForm = () => ({ materialUrl: '', fileName: '', productName: '', goodsNo: '', categoryName: '女装 / 衬衫', description: '' })
const modelForm = reactive(emptyModelForm())
const sceneForm = reactive(emptySceneForm())
const productForm = reactive(emptyProductForm())
const emptyBgmForm = () => ({ materialUrl: '', fileName: '', fileSize: 0, musicName: '', duration: '30', bpm: '90', mood: '轻快', applicableCategories: [] as string[], description: '', commercialFlag: 1 })
const bgmForm = reactive(emptyBgmForm())
const BGM_STORAGE_KEY = 'tianma-material-library-bgm-uploads-v1'
const formErrors = ref<Record<string, string>>({})
const uploadOpen = ref(false)
const uploadType = ref<LibraryType>('MODEL')
const uploadBusy = ref(false)
const uploadObjectUrl = ref('')
const tagOptions = {
  abilityTags: ['站姿', '坐姿', '行走', '手持', '半身', '全身'], styleTags: ['通勤', '极简', '复古', '运动', '甜美', '轻奢'],
  applicableCategories: ['女装', '男装', '鞋靴', '箱包', '配饰', '中性通用'],
}
const activeUploadImage = computed(() => uploadType.value === 'MODEL' ? modelForm.materialUrl : uploadType.value === 'SCENE' ? sceneForm.materialUrl : uploadType.value === 'BGM' ? bgmForm.materialUrl : productForm.materialUrl)
const activeEditImage = computed(() => editing.value?.libraryType === 'MODEL' ? modelForm.materialUrl : editing.value?.libraryType === 'SCENE' ? sceneForm.materialUrl : editing.value?.libraryType === 'BGM' ? bgmForm.materialUrl : '')
function clearErrors() { formErrors.value = {} }
function validateImage(file?: File, type: LibraryType = uploadType.value) {
  if (!file) return type === 'BGM' ? '请上传音频' : '请上传图片'
  const ext = file.name.split('.').pop()?.toLowerCase() || ''
  if (type === 'BGM') {
    if (!['mp3', 'wav', 'm4a', 'aac', 'ogg'].includes(ext)) return '音频格式不支持，仅支持MP3/WAV/M4A/AAC/OGG'
    if (file.size > 20 * 1024 * 1024) return '音频大小不能超过20MB'
    return ''
  }
  if (!['jpg', 'jpeg', 'png'].includes(ext)) return '图片格式不支持，仅支持JPG/PNG'
  if (file.size > 10 * 1024 * 1024) return '图片大小不能超过10MB'
  return ''
}
function readLocalFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(new Error('读取文件失败'))
    reader.readAsDataURL(file)
  })
}
function persistBgmUploads() {
  const localOnly = mocks.BGM.filter((item) => item.materialId.startsWith('bgm-local-'))
  try { localStorage.setItem(BGM_STORAGE_KEY, JSON.stringify(localOnly)) }
  catch { toast('文件较大，已加入当前页面；浏览器未允许持久保存') }
}
function restoreBgmUploads() {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(BGM_STORAGE_KEY) || '[]')
    if (!Array.isArray(saved)) return
    const valid = saved.filter((item): item is Material => Boolean(item && typeof item === 'object' && item.libraryType === 'BGM' && typeof item.materialId === 'string' && typeof item.materialName === 'string' && typeof item.materialUrl === 'string'))
    mocks.BGM.unshift(...valid.map((item) => ({ ...item, sourceImageUrlList: [], enabled: true, canEnable: true, canEdit: true })))
  } catch { /* 忽略损坏的本地演示数据，保留默认 Mock。 */ }
}
function revokeUpload() {
  if (uploadObjectUrl.value) URL.revokeObjectURL(uploadObjectUrl.value)
  uploadObjectUrl.value = ''
}
function setUploadImage(file?: File) {
  const error = validateImage(file)
  if (error || !file) { formErrors.value.materialUrl = error; toast(error || (uploadType.value === 'BGM' ? '请选择音频' : '请选择图片')); return }
  revokeUpload()
  uploadObjectUrl.value = URL.createObjectURL(file)
  const target = uploadType.value === 'MODEL' ? modelForm : uploadType.value === 'SCENE' ? sceneForm : uploadType.value === 'BGM' ? bgmForm : productForm
  target.materialUrl = uploadObjectUrl.value
  target.fileName = file.name
  if (target === bgmForm) bgmForm.fileSize = file.size
  delete formErrors.value.materialUrl
}
function removeUploadImage() {
  revokeUpload()
  const target = uploadType.value === 'MODEL' ? modelForm : uploadType.value === 'SCENE' ? sceneForm : uploadType.value === 'BGM' ? bgmForm : productForm
  target.materialUrl = ''
}
function onFileChange(event: Event) {
  setUploadImage((event.target as HTMLInputElement).files?.[0])
  ;(event.target as HTMLInputElement).value = ''
}
function onFileDrop(event: DragEvent) {
  setUploadImage(event.dataTransfer?.files[0])
}
function openUpload(type: LibraryType) {
  uploadType.value = type
  Object.assign(modelForm, emptyModelForm())
  Object.assign(sceneForm, emptySceneForm())
  Object.assign(productForm, emptyProductForm())
  Object.assign(bgmForm, emptyBgmForm())
  clearErrors()
  uploadOpen.value = true
}
function validateModel(mode: 'create' | 'edit') {
  const errors: Record<string, string> = {}
  if (mode === 'create' && !modelForm.materialUrl) errors.materialUrl = '请上传模特图片'
  if (!modelForm.modelName.trim()) errors.modelName = '请输入模特名'
  else if (modelForm.modelName.trim().length > 20) errors.modelName = '模特名不能超过 20 字'
  if (mode === 'create' && modelForm.modelType === 1 && modelForm.portraitLicenseType === 1 && !modelForm.portraitExpireDate) errors.portraitExpireDate = '请选择肖像授权到期日'
  if (mode === 'edit' && modelForm.licenseDuration === 2 && !modelForm.licenseExpireDate) errors.licenseExpireDate = '请选择内容授权到期日'
  if (modelForm.description.length > 300) errors.description = '素材描述不能超过 300 字'
  return errors
}
function validateScene(mode: 'create' | 'edit') {
  const errors: Record<string, string> = {}
  if (mode === 'create' && !sceneForm.materialUrl) errors.materialUrl = '请上传场景模板图片'
  if (!sceneForm.templateName.trim()) errors.templateName = '请输入素材名'
  else if (sceneForm.templateName.trim().length > 50) errors.templateName = '素材名不能超过 50 字'
  if (sceneForm.commercialFlag === 1 && sceneForm.licenseDuration === 2 && !sceneForm.licenseExpireDate) errors.licenseExpireDate = '请选择内容授权到期日'
  if (sceneForm.description.length > 300) errors.description = '素材描述不能超过 300 字'
  return errors
}
async function submitUpload() {
  let errors: Record<string, string>
  if (uploadType.value === 'BGM') {
    errors = {}
    if (!bgmForm.materialUrl) errors.materialUrl = '请上传音频'
    if (!bgmForm.musicName.trim()) errors.musicName = '请输入音乐名称'
    else if (bgmForm.musicName.trim().length > 50) errors.musicName = '音乐名称不能超过 50 字'
    if (!Number.isFinite(Number(bgmForm.duration)) || Number(bgmForm.duration) <= 0) errors.duration = '请输入有效时长'
    if (!Number.isFinite(Number(bgmForm.bpm)) || Number(bgmForm.bpm) <= 0) errors.bpm = '请输入有效 BPM'
  } else {
    errors = uploadType.value === 'MODEL' ? validateModel('create') : uploadType.value === 'SCENE' ? validateScene('create') : !productForm.materialUrl ? { materialUrl: '请上传商品图片' } : !productForm.productName.trim() ? { productName: '请输入素材名' } : !productForm.goodsNo.trim() ? { goodsNo: '请输入货号' } : {}
  }
  formErrors.value = errors
  if (Object.keys(errors).length) return
  uploadBusy.value = true
  const type = uploadType.value
  const index = mocks[type].length
  const base = makeMaterial(type, index)
  if (type === 'PRODUCT') Object.assign(base, { materialName: `${productForm.goodsNo} · ${productForm.productName}`, materialUrl: productForm.materialUrl, sourceImageUrlList: [{ url: productForm.materialUrl }], goodsNo: productForm.goodsNo, goodsName: productForm.productName, categoryName: productForm.categoryName, description: productForm.description })
  if (type === 'MODEL') Object.assign(base, { materialName: modelForm.modelName, materialUrl: modelForm.materialUrl, sourceImageUrlList: [{ url: modelForm.materialUrl }], modelType: modelForm.modelType, certStatus: 'Active', modelExtra: { gender: modelForm.gender, bodyType: modelForm.bodyType, ageRange: modelForm.ageRange, applicableGender: modelForm.applicableGender }, abilityTags: modelForm.abilityTags, styleTags: modelForm.styleTags, applicableCategories: modelForm.applicableCategories, employmentTypeName: modelForm.modelType === 2 ? '不适用' : modelForm.employmentType === 'FULL_TIME' ? '全职' : '兼职', description: modelForm.description, licenseExpireDate: modelForm.licenseExpireDate, portraitExpireDate: modelForm.portraitExpireDate, portraitLicenseTypeName: modelForm.portraitLicenseType === 2 ? '永久买断' : '限时商用' })
  if (type === 'SCENE') Object.assign(base, { materialName: sceneForm.templateName, materialUrl: sceneForm.materialUrl, sourceImageUrlList: [{ url: sceneForm.materialUrl }], description: sceneForm.description, visibleDurationName: sceneForm.visibleDuration === 'NONE' ? '无保护' : sceneForm.visibleDuration })
  if (type === 'BGM') {
    Object.assign(base, {
      materialId: `bgm-local-${Date.now()}-${index}`, materialName: bgmForm.musicName.trim(),
      fileSizeText: `${(bgmForm.fileSize / 1024 / 1024).toFixed(1)} MB`,
      modelExtra: { duration: `${bgmForm.duration} 秒`, bpm: `${bgmForm.bpm} BPM`, mood: bgmForm.mood },
      applicableCategories: [...bgmForm.applicableCategories], styleTags: [bgmForm.mood], description: bgmForm.description,
      authStatus: bgmForm.commercialFlag === 1 ? 'ACTIVE' : 'NEEDLESS', sourceTypeName: '本地上传',
    })
    // 将原始 Blob 转为 data URL，刷新后仍可播放；不依赖临时对象 URL。
    const blob = await fetch(bgmForm.materialUrl).then((response) => response.blob()).catch(() => null)
    if (blob) base.materialUrl = await readLocalFile(blob as File)
  }
  mocks[type].unshift(base)
  if (type === 'BGM') persistBgmUploads()
  uploadBusy.value = false
  uploadOpen.value = false
  toast('上传成功')
  void loadFirstPage()
}
function openEdit() {
  const item = detail.value
  if (!item || item.libraryType === 'PRODUCT' || !item.canEdit) return
  editing.value = item
  clearErrors()
  if (item.libraryType === 'MODEL') {
    Object.assign(modelForm, emptyModelForm(), {
      materialUrl: item.materialUrl, fileName: item.materialName, modelName: modelName(item), modelType: item.modelType ?? 1,
      gender: item.modelExtra?.gender || '女', bodyType: item.modelExtra?.bodyType || '标准', ageRange: item.modelExtra?.ageRange || '18-25',
      applicableGender: item.modelExtra?.applicableGender || '女装', employmentType: item.employmentTypeName === '全职' ? 'FULL_TIME' : 'PART_TIME',
      abilityTags: [...item.abilityTags ?? []], styleTags: [...item.styleTags ?? []], applicableCategories: [...item.applicableCategories ?? []],
      description: item.description || '', authStatus: item.authStatus, licenseDuration: item.licenseExpireDate ? 2 : item.authStatus === 'PERMANENT' || item.authStatus === 'NEEDLESS' ? 1 : 2,
      licenseExpireDate: item.licenseExpireDate?.slice(0, 10) || '', portraitLicenseType: item.portraitLicenseTypeName === '永久买断' ? 2 : 1,
      portraitExpireDate: item.portraitExpireDate?.slice(0, 10) || '',
    })
  } else if (item.libraryType === 'BGM') {
    Object.assign(bgmForm, emptyBgmForm(), {
      materialUrl: item.materialUrl, fileName: item.materialName, musicName: modelName(item), description: item.description || '',
      duration: String(item.modelExtra?.duration ?? '30').replace(/[^\d.]/g, '') || '30', bpm: String(item.modelExtra?.bpm ?? '90').replace(/[^\d.]/g, '') || '90',
      mood: item.modelExtra?.mood || '轻快', applicableCategories: [...item.applicableCategories ?? []], commercialFlag: item.authStatus === 'NEEDLESS' ? 0 : 1,
    })
  } else {
    Object.assign(sceneForm, emptySceneForm(), { materialUrl: item.materialUrl, fileName: item.materialName, templateName: modelName(item), description: item.description || '', visibleDuration: item.visibleDurationName === '无保护' ? 'NONE' : item.visibleDurationName || 'NONE', licenseDuration: item.authStatus === 'PERMANENT' ? 1 : 2, licenseExpireDate: item.licenseExpireDate?.slice(0, 10) || '' })
  }
  editOpen.value = true
  detailOpen.value = false
}
function submitEdit() {
  const item = editing.value
  if (!item) return
  const errors = item.libraryType === 'MODEL' ? validateModel('edit') : item.libraryType === 'BGM' ? !bgmForm.musicName.trim() ? { musicName: '请输入音乐名称' } : !Number.isFinite(Number(bgmForm.duration)) || Number(bgmForm.duration) <= 0 ? { duration: '请输入有效时长' } : !Number.isFinite(Number(bgmForm.bpm)) || Number(bgmForm.bpm) <= 0 ? { bpm: '请输入有效 BPM' } : {} : validateScene('edit')
  formErrors.value = errors
  if (Object.keys(errors).length) return
  if (item.libraryType === 'MODEL') Object.assign(item, { materialName: modelForm.modelName, modelType: modelForm.modelType, modelExtra: { gender: modelForm.gender, bodyType: modelForm.bodyType, ageRange: modelForm.ageRange, applicableGender: modelForm.applicableGender }, abilityTags: [...modelForm.abilityTags], styleTags: [...modelForm.styleTags], applicableCategories: [...modelForm.applicableCategories], description: modelForm.description })
  else if (item.libraryType === 'BGM') Object.assign(item, { materialName: bgmForm.musicName.trim(), description: bgmForm.description, modelExtra: { duration: `${bgmForm.duration} 秒`, bpm: `${bgmForm.bpm} BPM`, mood: bgmForm.mood }, styleTags: [bgmForm.mood], applicableCategories: [...bgmForm.applicableCategories], authStatus: bgmForm.commercialFlag === 1 ? 'ACTIVE' : 'NEEDLESS' })
  else Object.assign(item, { materialName: sceneForm.templateName, description: sceneForm.description, visibleDurationName: sceneForm.visibleDuration === 'NONE' ? '无保护' : sceneForm.visibleDuration })
  const original = mocks[item.libraryType].find((entry) => entry.materialId === item.materialId)
  if (original) Object.assign(original, item)
  syncItem(item)
  if (item.libraryType === 'BGM') persistBgmUploads()
  detail.value = { ...item }
  editOpen.value = false
  editing.value = null
  detailOpen.value = true
  toast('保存成功')
}

// Image viewer
const viewerOpen = ref(false)
const viewerIndex = ref(0)
const viewerImages = ref<string[]>([])
const viewerZoom = ref(1)
const viewerRotation = ref(0)
const viewerStage = ref<HTMLElement | null>(null)
function openPreview(index: number | null) {
  if (!detail.value) return
  viewerImages.value = index === null ? [detail.value.materialUrl] : detail.value.sourceImageUrlList.map((source) => source.url)
  viewerIndex.value = index ?? 0
  viewerOpen.value = true
}
function movePreview(delta: number) {
  viewerIndex.value = Math.max(0, Math.min(viewerImages.value.length - 1, viewerIndex.value + delta))
}
function zoom(delta: number) { viewerZoom.value = Math.max(0.2, Math.min(5, Number((viewerZoom.value + delta).toFixed(2)))) }
function rotate(delta: number) { viewerRotation.value = (viewerRotation.value + delta * 90) % 360 }
async function fullscreen() {
  try { if (document.fullscreenElement) await document.exitFullscreen(); else await viewerStage.value?.requestFullscreen() } catch { toast('当前环境不支持全屏') }
}
function onViewerKey(event: KeyboardEvent) {
  if (!viewerOpen.value) return
  if (event.key === 'Escape') { event.preventDefault(); viewerOpen.value = false }
  if (event.key === 'ArrowLeft') { event.preventDefault(); movePreview(-1) }
  if (event.key === 'ArrowRight') { event.preventDefault(); movePreview(1) }
}

const storeManageOpen = ref(false)
onMounted(() => {
  window.addEventListener('keydown', onViewerKey, true)
  restoreBgmUploads()
  void loadFirstPage()
})
onBeforeUnmount(() => {
  requestId++
  observer?.disconnect()
  revokeUpload()
  clearTimeout(noticeTimer)
  window.removeEventListener('keydown', onViewerKey, true)
})
</script>

<template>
  <div ref="scrollRef" class="mat-lib">
    <header class="mat-lib__header">
      <span class="mat-lib__title" data-testid="material-breadcrumb">素材库</span>
      <div class="mat-lib__actions">
        <button v-if="activeTab === 'MODEL'" class="ml-btn ml-btn--outline mat-lib__wide" data-testid="material-store-manage" @click="storeManageOpen = true">
          <span class="ml-icon">⌂</span>店铺管理
        </button>
        <button v-if="activeTab !== 'PRODUCT'" class="ml-btn ml-btn--primary mat-lib__wide" :data-testid="'material-upload-btn'" @click="openUpload(activeTab)">
          <span class="ml-icon">＋</span>{{ activeTab === 'MODEL' ? '上传模特' : activeTab === 'BGM' ? '上传 BGM' : '上传模板' }}
        </button>
        <button v-else class="ml-btn ml-btn--outline mat-lib__wide" data-testid="material-product-upload-btn" @click="openUpload('PRODUCT')">
          <span class="ml-icon">＋</span>导入商品图
        </button>
      </div>
    </header>

    <div class="mat-lib__tabs" role="tablist" aria-label="素材类型">
      <button v-for="tab in TABS" :key="tab.value" role="tab" class="mat-lib__tab" :class="{ 'mat-lib__tab--active': activeTab === tab.value }" :aria-selected="activeTab === tab.value" :data-testid="`material-tab-${tab.value}`" @click="switchTab(tab.value)">{{ tab.label }}</button>
    </div>

    <div class="mat-lib__filters">
      <select v-model="authFilter" class="ml-control mat-lib__select" aria-label="授权筛选" data-testid="material-auth-filter" @change="loadFirstPage()">
        <option v-for="option in AUTH_OPTIONS" :key="option.value" :value="option.value">{{ option.label }}</option>
      </select>
      <div class="mat-lib__tag-disabled" aria-disabled="true" title="本期未开放">选择标签(本期未开放)</div>
      <div class="mat-lib__search-box">
        <input v-model="searchInput" class="ml-control mat-lib__search" :placeholder="PLACEHOLDERS[activeTab]" aria-label="搜索素材" autocomplete="off" data-testid="material-search" @keydown.enter="applyQuery">
        <button v-if="searchInput" class="mat-lib__search-clear" aria-label="清空搜索" data-testid="material-clear-search" @click="searchInput = ''">×</button>
      </div>
      <button class="ml-btn ml-btn--outline mat-lib__filter-btn" data-testid="material-clear" @click="searchInput = ''; keyword = ''; authFilter = 'ALL'; loadFirstPage()">清除</button>
      <button class="ml-btn ml-btn--primary mat-lib__filter-btn" data-testid="material-query" @click="applyQuery">查询</button>
    </div>

    <div v-if="loading" class="mat-lib__grid" data-testid="material-loading">
      <div v-for="n in 5" :key="n" class="mat-lib__skeleton" :aria-hidden="true">
        <div class="mat-lib__skeleton-media ml-skeleton" /><div class="mat-lib__skeleton-line ml-skeleton" /><div class="mat-lib__skeleton-line mat-lib__skeleton-line--short ml-skeleton" />
      </div>
    </div>
    <div v-else-if="initialError" class="mat-lib__empty" data-testid="material-error">
      <div class="mat-lib__empty-img ml-empty-icon">!</div><p class="mat-lib__empty-text">素材加载失败，请稍后重试</p>
      <button class="ml-btn ml-btn--outline" data-testid="material-retry" @click="loadFirstPage">点击重试</button>
    </div>
    <div v-else-if="items.length" class="mat-lib__grid" data-testid="material-card-grid">
      <article v-for="item in items" :key="`${item.libraryType}-${item.materialId}`" class="mat-card" role="button" tabindex="0" :data-testid="`material-card-${item.libraryType.toLowerCase()}-${item.materialId}`" @click="openDetail(item)" @keydown.enter="openDetail(item)">
        <div class="mat-card__media" :class="{ 'mat-card__media--model': item.libraryType === 'MODEL', 'mat-card__media--bgm': item.libraryType === 'BGM' }">
          <template v-if="item.libraryType === 'BGM'">
            <div class="mat-card__music-art" aria-hidden="true"><span>♪</span><i /><i /><i /><i /><i /></div>
            <button type="button" class="mat-card__play" :aria-label="`播放 ${item.materialName}`" :data-testid="`material-bgm-play-${item.materialId}`" @click="toggleCardAudio(item, $event)">▶</button>
            <audio :src="item.materialUrl" :aria-label="item.materialName" preload="none" @click.stop></audio>
            <span class="mat-card__duration">{{ item.modelExtra?.duration || '—' }}</span>
          </template>
          <img v-else-if="item.materialUrl" :src="item.materialUrl" :alt="item.materialName" class="mat-card__img" loading="lazy">
          <div v-else class="mat-card__media-empty"><span class="ml-empty-icon">▧</span><span class="mat-card__media-empty-text">暂无图片</span></div>
        </div>
        <div class="mat-card__info">
          <div class="mat-card__row"><span class="mat-card__name" :title="item.materialName">{{ item.materialName }}</span><span class="mat-auth" :class="`mat-auth--${item.authStatus.toLowerCase()}`" data-testid="material-auth-tag">{{ AUTH_LABELS[item.authStatus] }}</span></div>
          <div v-if="item.libraryType === 'PRODUCT'" class="mat-card__meta"><span class="mat-card__meta-group"><span class="mat-card__meta-label">货号</span><span class="mat-card__meta-value">{{ text(item.goodsNo) }}</span></span><i class="mat-card__sep" /><span class="mat-card__meta-group"><span class="mat-card__meta-label">品类</span><span class="mat-card__meta-value">{{ text(item.categoryName) }}</span></span></div>
          <div v-else-if="item.libraryType === 'MODEL'" class="mat-card__model">
            <div class="mat-card__meta"><span class="mat-card__meta-value">{{ item.modelType === 2 ? 'AI 模特' : '真人模特' }}</span><i class="mat-card__sep" /><span class="mat-card__meta-value">{{ dimensionText(item) }}</span><i class="mat-card__sep" /><span class="mat-card__meta-group"><span class="mat-card__meta-label">真人校验</span><span class="mat-card__cert">{{ certText(item.certStatus) }}</span></span></div>
            <span class="mat-card__store"><span class="mat-card__store-label">归属店铺</span><span class="mat-card__store-value">{{ text(item.shopNames) }}</span></span>
          </div>
          <div v-else-if="item.libraryType === 'BGM'" class="mat-card__meta mat-card__meta--plain"><span class="mat-card__meta-value">{{ item.modelExtra?.mood || '—' }}</span><i class="mat-card__sep" /><span class="mat-card__meta-value">{{ item.modelExtra?.bpm || '—' }}</span><i class="mat-card__sep" /><span class="mat-card__meta-value">{{ item.fileSizeText }}</span></div>
          <div v-else class="mat-card__meta mat-card__meta--plain"><span class="mat-card__meta-value">{{ sourceText(item) }}</span><i class="mat-card__sep" /><span class="mat-card__meta-value">{{ dimensionText(item) }}</span></div>
        </div>
      </article>
    </div>
    <div v-else class="mat-lib__empty" data-testid="material-empty"><div class="mat-lib__empty-img ml-empty-icon">▧</div><p class="mat-lib__empty-text">{{ hasFilters ? '未找到相关素材' : EMPTY_COPY[activeTab] }}</p></div>

    <div v-if="!loading && !initialError && (hasMore || loadMoreError)" ref="loadMoreRef" class="mat-lib__load-more" data-testid="material-load-more">
      <template v-if="loadingMore"><span class="ml-spinner" />加载中…</template>
      <button v-else-if="loadMoreError" class="mat-lib__retry" data-testid="material-load-more-retry" @click="loadMore">加载失败，点击重试</button>
      <span v-else>向下滚动加载更多</span>
    </div>

    <!-- Detail -->
    <Teleport to="body">
      <div v-if="detailOpen" class="ml-overlay" @mousedown.self="closeDetail" @keydown.esc="closeDetail">
        <aside class="mat-detail" role="dialog" aria-modal="true" aria-label="素材详情" data-testid="material-detail-drawer">
          <header class="mat-detail__head"><span class="mat-detail__title">{{ detail?.materialName || '素材详情' }}</span><button class="ml-icon-btn" aria-label="关闭" data-testid="material-detail-close" @click="closeDetail">×</button></header>
          <div v-if="detail" class="ml-scroll mat-detail__body">
            <div class="mat-detail__inner">
              <div class="mat-detail__media">
                <template v-if="detail.libraryType === 'BGM'">
                  <div class="mat-detail__audio" data-testid="material-detail-audio">
                    <span class="mat-detail__audio-mark" aria-hidden="true">♪</span>
                    <audio ref="detailAudio" :src="detail.materialUrl" :aria-label="detail.materialName" controls preload="metadata"></audio>
                    <p>{{ detail.modelExtra?.mood }} · {{ detail.modelExtra?.bpm }} · {{ detail.modelExtra?.duration }}</p>
                  </div>
                </template>
                <button v-else class="mat-detail__preview" aria-label="查看大图" data-testid="material-detail-preview" @click="openPreview(null)">
                  <img v-if="detail.materialUrl" :src="detail.materialUrl" :alt="detail.materialName" class="mat-detail__preview-img"><span v-else class="ml-detail-empty"><span class="ml-empty-icon">▧</span>暂无图片</span>
                </button>
                <section v-if="detail.libraryType !== 'BGM'" class="mat-detail__source" data-testid="material-detail-source"><h3 class="mat-detail__source-title">源数据</h3><div v-if="detail.sourceImageUrlList.length" class="mat-detail__thumbs" data-testid="material-detail-source-strip"><button v-for="(source, index) in detail.sourceImageUrlList" :key="`${source.url}-${index}`" class="mat-detail__thumb" :aria-label="`查看源数据第 ${index + 1} 张`" @click="openPreview(index)"><img :src="source.url" alt="" loading="lazy"></button></div><p v-else class="mat-detail__placeholder">暂无源数据</p></section>
              </div>
              <section class="mat-detail__section" data-testid="material-detail-basic"><h3 class="mat-detail__section-title">基础信息</h3><div class="mat-detail__grid"><div v-for="[label, value] in basicFields" :key="label" class="mat-detail__field"><span class="mat-detail__label">{{ label }}</span><span class="mat-detail__value">{{ text(value) }}</span></div></div></section>
              <section class="mat-detail__section" data-testid="material-detail-attr"><h3 class="mat-detail__section-title">{{ attrTitle }}</h3><div class="mat-detail__grid"><div v-for="[label, value] in attrFields" :key="label" class="mat-detail__field"><span class="mat-detail__label">{{ label }}</span><span class="mat-detail__value" :class="{ 'mat-detail__value--single': label === '素材描述' }">{{ text(value) }}</span></div></div></section>
              <section v-if="detail.libraryType !== 'PRODUCT'" class="mat-detail__section" data-testid="material-detail-tags"><div class="mat-detail__section-head"><h3 class="mat-detail__section-title">标签</h3><span class="mat-detail__tag-disabled">本期未开放</span></div></section>
              <section class="mat-detail__section" data-testid="material-detail-auth"><h3 class="mat-detail__section-title">授权状态</h3><div class="mat-detail__grid"><div class="mat-detail__field"><span class="mat-detail__label">状态</span><span class="mat-detail__value"><span class="mat-auth" :class="`mat-auth--${detail.authStatus.toLowerCase()}`">{{ AUTH_LABELS[detail.authStatus] }}</span></span></div><div v-if="detail.libraryType === 'MODEL'" class="mat-detail__field"><span class="mat-detail__label">说明</span><span class="mat-detail__value">{{ text(authNote) }}</span></div></div><p v-if="detail.libraryType === 'MODEL' && detail.shopNames" class="mat-detail__auth-note">注：{{ detail.shopNames }}的店长与店员均可引用。</p></section>
            </div>
          </div>
          <footer v-if="detail" class="mat-detail__foot">
            <label v-if="detail.canEnable" class="mat-detail__switch"><input v-model="detail.enabled" type="checkbox" role="switch" :disabled="detailBusy" data-testid="material-detail-enabled-switch" @change="toggleEnabled(detail.enabled)"><span>{{ detail.enabled ? '已启用' : '未启用' }}</span></label>
            <div class="mat-detail__actions">
              <button v-if="detail.libraryType === 'MODEL'" class="ml-btn ml-btn--outline" data-testid="material-detail-certify" :disabled="certifying || detail.certStatus === 'Processing'" @click="certify">{{ certifyText(detail.certStatus) }}</button>
              <button v-if="detail.canEdit && detail.libraryType !== 'PRODUCT'" class="ml-btn ml-btn--outline" data-testid="material-detail-edit" @click="openEdit">编辑</button>
              <button class="ml-btn ml-btn--primary" data-testid="material-detail-download" @click="downloadMaterial">下载</button>
            </div>
          </footer>
        </aside>
      </div>
    </Teleport>

    <!-- Upload -->
    <Teleport to="body">
      <div v-if="uploadOpen" class="ml-overlay ml-overlay--center" @mousedown.self="uploadOpen = false">
        <section class="mat-dlg" role="dialog" aria-modal="true" aria-label="上传" data-testid="material-upload-dialog">
          <header class="mat-dlg__head"><h2 class="mat-dlg__title">上传</h2><button class="ml-icon-btn" aria-label="关闭" @click="uploadOpen = false">×</button></header>
          <div class="ml-scroll mat-dlg__body"><div class="mat-dlg__inner">
            <div class="mat-field"><span class="mat-field__label">{{ uploadType === 'BGM' ? '上传音频' : '上传图片' }} <i class="ml-required">*</i></span><div class="mat-upload"><div class="mat-drop" :class="{ 'mat-drop--filled': activeUploadImage, 'mat-drop--error': formErrors.materialUrl }" data-testid="material-upload-dropzone" @dragover.prevent @drop.prevent="onFileDrop"><img v-if="activeUploadImage && uploadType !== 'BGM'" :src="activeUploadImage" alt="上传预览" class="mat-drop__preview"><span v-else-if="uploadType === 'BGM' && activeUploadImage" class="mat-drop__music">♪</span><template v-else><span class="mat-drop__plus">＋</span><span class="mat-drop__title">点击上传</span></template><input type="file" class="mat-drop__input" :accept="uploadType === 'BGM' ? '.mp3,.wav,.m4a,.aac,.ogg' : '.jpg,.jpeg,.png'" :aria-label="uploadType === 'BGM' ? '上传音频' : '上传图片'" data-testid="material-upload-file" @change="onFileChange"></div><span class="mat-drop__hint">{{ uploadType === 'BGM' ? '支持MP3/WAV/M4A/AAC/OGG' : '支持JPG/PNG' }}<br>≤ {{ uploadType === 'BGM' ? '20' : '10' }}MB</span></div><p v-if="formErrors.materialUrl" class="mat-field__error" role="alert">{{ formErrors.materialUrl }}</p></div>

            <template v-if="uploadType === 'MODEL'">
              <div class="mat-field"><label class="mat-field__label">标签</label><select class="ml-control" aria-label="标签" data-testid="material-model-tags" disabled><option>本期未开放</option></select></div>
              <div class="mat-field"><span class="mat-field__label">是否可商用 <i class="ml-required">*</i></span><div class="ml-radios" role="radiogroup" aria-label="是否可商用"><label><input v-model.number="modelForm.commercialFlag" type="radio" :value="1">可商用</label><label><input v-model.number="modelForm.commercialFlag" type="radio" :value="0">不可商用</label></div></div>
              <div v-if="modelForm.commercialFlag === 1" class="mat-field"><span class="mat-field__label">授权时长 <i class="ml-required">*</i></span><div class="ml-radios" role="radiogroup" aria-label="授权时长"><label><input v-model.number="modelForm.licenseDuration" type="radio" :value="1">永久授权</label><label><input v-model.number="modelForm.licenseDuration" type="radio" :value="2">限时授权</label></div></div>
              <div v-if="modelForm.commercialFlag === 1 && modelForm.licenseDuration === 2" class="mat-field"><label class="mat-field__label">内容授权到期日 <i class="ml-required">*</i></label><input v-model="modelForm.licenseExpireDate" class="ml-control" type="date" aria-label="内容授权到期日"></div>
              <div class="mat-field"><span class="mat-field__label">可见保护期 <i class="ml-required">*</i></span><select v-model="modelForm.visibleDuration" class="ml-control" aria-label="可见保护期"><option value="NONE">无保护</option><option value="D3">3 天</option><option value="D7">7 天</option><option value="D15">15 天</option><option value="FOREVER">永久保护</option></select></div>
              <div class="mat-grid">
                <div class="mat-field"><label class="mat-field__label">模特名 <i class="ml-required">*</i></label><input v-model="modelForm.modelName" class="ml-control" maxlength="20" placeholder="请输入模特名" aria-label="模特名" data-testid="material-model-name"><p v-if="formErrors.modelName" class="mat-field__error" role="alert">{{ formErrors.modelName }}</p></div>
                <div class="mat-field"><label class="mat-field__label">模特类型 <i class="ml-required">*</i></label><select v-model.number="modelForm.modelType" class="ml-control" aria-label="模特类型" data-testid="material-model-type"><option :value="1">真人模特</option><option :value="2">AI 模特</option></select></div>
                <div class="mat-field"><label class="mat-field__label">肖像授权类型 <i v-if="modelForm.modelType === 1" class="ml-required">*</i></label><select v-model.number="modelForm.portraitLicenseType" class="ml-control" aria-label="肖像授权类型" :disabled="modelForm.modelType === 2"><option :value="1">限时商用</option><option :value="2">永久买断</option></select></div>
                <div v-if="modelForm.modelType === 2" class="mat-field"><span class="mat-field__label">肖像授权</span><div class="mat-readonly-box" aria-disabled="true">AI 模特无需登记肖像授权</div></div>
                <div v-if="modelForm.modelType === 1" class="mat-field"><label class="mat-field__label">肖像授权到期日 <i v-if="modelForm.portraitLicenseType === 1" class="ml-required">*</i></label><input v-model="modelForm.portraitExpireDate" class="ml-control" type="date" aria-label="肖像授权到期日" :placeholder="modelForm.portraitLicenseType === 1 ? '请选择日期' : '永久买断，无需填写'"><p v-if="formErrors.portraitExpireDate" class="mat-field__error" role="alert">{{ formErrors.portraitExpireDate }}</p></div>
                <div class="mat-field"><label class="mat-field__label">性别 <i class="ml-required">*</i></label><select v-model="modelForm.gender" class="ml-control" aria-label="性别"><option>女</option><option>男</option></select></div>
                <div class="mat-field"><label class="mat-field__label">体型 <i class="ml-required">*</i></label><select v-model="modelForm.bodyType" class="ml-control" aria-label="体型"><option>标准</option><option>苗条</option><option>健壮</option></select></div>
                <div class="mat-field"><label class="mat-field__label">适用年龄段 <i class="ml-required">*</i></label><select v-model="modelForm.ageRange" class="ml-control" aria-label="适用年龄段"><option>18-25</option><option>26-35</option><option>36-45</option></select></div>
                <div class="mat-field"><label class="mat-field__label">适用性别 <i class="ml-required">*</i></label><select v-model="modelForm.applicableGender" class="ml-control" aria-label="适用性别"><option>女装</option><option>男装</option><option>中性通用</option></select></div>
                <div class="mat-field"><label class="mat-field__label">用工性质 <i v-if="modelForm.modelType === 1" class="ml-required">*</i></label><select v-model="modelForm.employmentType" class="ml-control" aria-label="用工性质" :disabled="modelForm.modelType === 2"><option value="PART_TIME">兼职</option><option value="FULL_TIME">全职</option></select><div v-if="modelForm.modelType === 2" class="mat-readonly-box">不适用（AI 模特）</div></div>
                <div class="mat-field"><span class="mat-field__label">真人校验</span><div class="mat-readonly-box" aria-disabled="true" title="上传后自动送检真人校验，未通过不可保存入库">上传后自动送检真人校验，未通过不可保存入库</div></div>
                <div class="mat-field"><label class="mat-field__label">能力标签</label><select v-model="modelForm.abilityTags" class="ml-control" multiple aria-label="能力标签"><option v-for="option in tagOptions.abilityTags" :key="option" :value="option">{{ option }}</option></select></div>
                <div class="mat-field"><label class="mat-field__label">风格标签</label><select v-model="modelForm.styleTags" class="ml-control" multiple aria-label="风格标签"><option v-for="option in tagOptions.styleTags" :key="option" :value="option">{{ option }}</option></select></div>
                <div class="mat-field"><label class="mat-field__label">适用品类</label><select v-model="modelForm.applicableCategories" class="ml-control" multiple aria-label="适用品类"><option v-for="option in tagOptions.applicableCategories" :key="option" :value="option">{{ option }}</option></select></div>
              </div>
              <div class="mat-field"><label class="mat-field__label">素材描述</label><textarea v-model="modelForm.description" class="ml-control mat-textarea" maxlength="300" rows="3" placeholder="请输入素材描述：画面内容/适用场景/拍摄或生成要点" aria-label="素材描述" /><p v-if="formErrors.description" class="mat-field__error">{{ formErrors.description }}</p></div>
            </template>

            <template v-else-if="uploadType === 'SCENE'">
              <div class="mat-field"><label class="mat-field__label">素材名 <i class="ml-required">*</i></label><input v-model="sceneForm.templateName" class="ml-control" maxlength="50" placeholder="请输入素材名" aria-label="素材名" data-testid="material-scene-name"><p v-if="formErrors.templateName" class="mat-field__error" role="alert">{{ formErrors.templateName }}</p></div>
              <div class="mat-field"><span class="mat-field__label">是否可商用 <i class="ml-required">*</i></span><div class="ml-radios" role="radiogroup" aria-label="是否可商用"><label><input v-model.number="sceneForm.commercialFlag" type="radio" :value="1">可商用</label><label><input v-model.number="sceneForm.commercialFlag" type="radio" :value="0">不可商用</label></div></div>
              <div v-if="sceneForm.commercialFlag === 1" class="mat-field"><span class="mat-field__label">授权时长 <i class="ml-required">*</i></span><div class="ml-radios" role="radiogroup" aria-label="授权时长"><label><input v-model.number="sceneForm.licenseDuration" type="radio" :value="1">永久授权</label><label><input v-model.number="sceneForm.licenseDuration" type="radio" :value="2">限时授权</label></div></div>
              <div v-if="sceneForm.commercialFlag === 1 && sceneForm.licenseDuration === 2" class="mat-field"><label class="mat-field__label">内容授权到期日 <i class="ml-required">*</i></label><input v-model="sceneForm.licenseExpireDate" class="ml-control" type="date" aria-label="内容授权到期日"><p v-if="formErrors.licenseExpireDate" class="mat-field__error" role="alert">{{ formErrors.licenseExpireDate }}</p></div>
              <div class="mat-field"><label class="mat-field__label">可见保护期 <i class="ml-required">*</i></label><select v-model="sceneForm.visibleDuration" class="ml-control" aria-label="可见保护期"><option value="NONE">无保护</option><option value="D3">3 天</option><option value="D7">7 天</option><option value="D15">15 天</option><option value="FOREVER">永久保护</option></select></div>
              <div class="mat-field"><label class="mat-field__label">素材描述</label><textarea v-model="sceneForm.description" class="ml-control mat-textarea" maxlength="300" rows="3" placeholder="请输入素材描述：画面内容/适用场景/拍摄或生成要点" aria-label="素材描述" /><p v-if="formErrors.description" class="mat-field__error">{{ formErrors.description }}</p></div>
            </template>

            <template v-else-if="uploadType === 'BGM'">
              <div class="mat-grid">
                <div class="mat-field"><label class="mat-field__label">音乐名称 <i class="ml-required">*</i></label><input v-model="bgmForm.musicName" class="ml-control" maxlength="50" aria-label="音乐名称" data-testid="material-bgm-name"><p v-if="formErrors.musicName" class="mat-field__error" role="alert">{{ formErrors.musicName }}</p></div>
                <div class="mat-field"><label class="mat-field__label">风格</label><select v-model="bgmForm.mood" class="ml-control" aria-label="音乐风格"><option>轻快</option><option>温暖</option><option>简约</option><option>活力</option><option>慵懒</option><option>大气</option></select></div>
                <div class="mat-field"><label class="mat-field__label">时长（秒） <i class="ml-required">*</i></label><input v-model="bgmForm.duration" class="ml-control" type="number" min="1" aria-label="音乐时长"><p v-if="formErrors.duration" class="mat-field__error" role="alert">{{ formErrors.duration }}</p></div>
                <div class="mat-field"><label class="mat-field__label">BPM <i class="ml-required">*</i></label><input v-model="bgmForm.bpm" class="ml-control" type="number" min="1" aria-label="音乐 BPM"><p v-if="formErrors.bpm" class="mat-field__error" role="alert">{{ formErrors.bpm }}</p></div>
              </div>
              <div class="mat-field"><label class="mat-field__label">适用品类</label><select v-model="bgmForm.applicableCategories" class="ml-control" multiple aria-label="音乐适用品类"><option v-for="option in tagOptions.applicableCategories" :key="option" :value="option">{{ option }}</option></select></div>
              <div class="mat-field"><span class="mat-field__label">是否可商用</span><div class="ml-radios" role="radiogroup" aria-label="音乐是否可商用"><label><input v-model.number="bgmForm.commercialFlag" type="radio" :value="1">可商用</label><label><input v-model.number="bgmForm.commercialFlag" type="radio" :value="0">不可商用</label></div></div>
              <div class="mat-field"><label class="mat-field__label">素材描述</label><textarea v-model="bgmForm.description" class="ml-control mat-textarea" maxlength="300" rows="3" aria-label="音乐素材描述" /></div>
            </template>

            <template v-else>
              <div class="mat-grid"><div class="mat-field"><label class="mat-field__label">素材名 <i class="ml-required">*</i></label><input v-model="productForm.productName" class="ml-control" maxlength="50" aria-label="素材名" data-testid="material-product-name"></div><div class="mat-field"><label class="mat-field__label">货号 <i class="ml-required">*</i></label><input v-model="productForm.goodsNo" class="ml-control" maxlength="30" aria-label="货号" data-testid="material-product-goods-no"></div></div>
              <div class="mat-field"><label class="mat-field__label">品类</label><select v-model="productForm.categoryName" class="ml-control" aria-label="品类"><option>女装 / 衬衫</option><option>女装 / 针织</option><option>男装 / 夹克</option><option>女装 / 裤装</option></select></div>
              <div class="mat-field"><label class="mat-field__label">素材描述</label><textarea v-model="productForm.description" class="ml-control mat-textarea" maxlength="300" rows="3" aria-label="素材描述" /></div>
            </template>
          </div></div>
          <footer class="mat-dlg__foot"><button class="ml-btn ml-btn--outline" @click="uploadOpen = false">取消</button><button class="ml-btn ml-btn--primary" :disabled="uploadBusy" data-testid="material-upload-submit" @click="submitUpload">确定</button></footer>
        </section>
      </div>
    </Teleport>

    <!-- Edit -->
    <Teleport to="body">
      <div v-if="editOpen && editing" class="ml-overlay" @mousedown.self="editOpen = false">
        <aside class="mat-edit" role="dialog" aria-modal="true" aria-label="编辑信息" data-testid="material-edit-drawer">
          <header class="mat-edit__head"><span class="mat-edit__title">编辑信息</span><button class="ml-icon-btn" aria-label="关闭" @click="editOpen = false">×</button></header>
          <div class="ml-scroll mat-edit__body"><div class="mat-edit__inner">
            <div class="mat-edit__media"><div class="mat-edit__preview" data-testid="material-edit-preview"><img v-if="activeEditImage && editing.libraryType !== 'BGM'" :src="activeEditImage" :alt="editing.materialName"><audio v-else-if="editing.libraryType === 'BGM'" :src="editing.materialUrl" :aria-label="editing.materialName" controls></audio></div><section v-if="editing.libraryType !== 'BGM'" class="mat-edit__source" data-testid="material-edit-source"><h3 class="mat-edit__source-title">源数据</h3><div class="mat-detail__thumbs"><div v-for="(source, index) in editing.sourceImageUrlList" :key="index" class="mat-detail__thumb"><img :src="source.url" alt=""></div></div></section></div>
            <section class="mat-edit__section" data-testid="material-edit-basic"><h3 class="mat-edit__section-title">基础信息</h3><div class="mat-edit__grid"><div class="mat-edit__field"><span class="mat-detail__label">归属文件夹</span><span class="mat-readonly-box">素材库 / {{ editing.libraryType === 'MODEL' ? '模特库' : editing.libraryType === 'BGM' ? 'BGM' : '场景模板' }}</span></div><div class="mat-edit__field"><span class="mat-detail__label">格式/大小</span><span class="mat-readonly-box">{{ editing.fileSizeText }}</span></div><div class="mat-edit__field"><span class="mat-detail__label">尺寸</span><span class="mat-readonly-box">{{ dimensionText(editing) }}</span></div><div class="mat-edit__field"><span class="mat-detail__label">创建人</span><span class="mat-readonly-box">{{ editing.createUserName }}</span></div></div></section>
            <section v-if="editing.libraryType === 'MODEL'" class="mat-edit__section" data-testid="material-edit-model"><h3 class="mat-edit__section-title">模特库属性</h3><div class="mat-edit__grid">
              <div class="mat-edit__field"><label class="mat-field__label">模特名 <i class="ml-required">*</i></label><input v-model="modelForm.modelName" class="ml-control" maxlength="20" aria-label="模特名"><p v-if="formErrors.modelName" class="mat-field__error">{{ formErrors.modelName }}</p></div>
              <div class="mat-edit__field"><label class="mat-field__label">模特类型 <i class="ml-required">*</i></label><select v-model.number="modelForm.modelType" class="ml-control" aria-label="模特类型"><option :value="1">真人模特</option><option :value="2">AI 模特</option></select></div>
              <div class="mat-edit__field"><span class="mat-field__label">真人校验</span><div class="mat-readonly-box">{{ certText(editing.certStatus) }}</div></div>
              <div class="mat-edit__field"><label class="mat-field__label">模特性别</label><select v-model="modelForm.gender" class="ml-control" aria-label="模特性别"><option>女</option><option>男</option></select></div>
              <div class="mat-edit__field"><label class="mat-field__label">体型</label><select v-model="modelForm.bodyType" class="ml-control" aria-label="体型"><option>标准</option><option>苗条</option><option>健壮</option></select></div>
              <div class="mat-edit__field"><label class="mat-field__label">适用年龄段</label><select v-model="modelForm.ageRange" class="ml-control" aria-label="适用年龄段"><option>18-25</option><option>26-35</option><option>36-45</option></select></div>
              <div class="mat-edit__field"><label class="mat-field__label">适用性别</label><select v-model="modelForm.applicableGender" class="ml-control" aria-label="适用性别"><option>女装</option><option>男装</option><option>中性通用</option></select></div>
              <div class="mat-edit__field"><label class="mat-field__label">能力标签</label><select v-model="modelForm.abilityTags" class="ml-control" multiple aria-label="能力标签"><option v-for="option in tagOptions.abilityTags" :key="option" :value="option">{{ option }}</option></select></div>
              <div class="mat-edit__field"><label class="mat-field__label">风格标签</label><select v-model="modelForm.styleTags" class="ml-control" multiple aria-label="风格标签"><option v-for="option in tagOptions.styleTags" :key="option" :value="option">{{ option }}</option></select></div>
              <div class="mat-edit__field"><label class="mat-field__label">适用品类</label><select v-model="modelForm.applicableCategories" class="ml-control" multiple aria-label="适用品类"><option v-for="option in tagOptions.applicableCategories" :key="option" :value="option">{{ option }}</option></select></div>
              <div class="mat-edit__field"><label class="mat-field__label">用工性质</label><select v-model="modelForm.employmentType" class="ml-control" aria-label="用工性质" :disabled="modelForm.modelType === 2"><option value="PART_TIME">兼职</option><option value="FULL_TIME">全职</option></select></div>
              <div class="mat-edit__field mat-edit__field--full"><label class="mat-field__label">素材描述</label><textarea v-model="modelForm.description" class="ml-control mat-textarea" maxlength="300" rows="5" aria-label="素材描述" /><p v-if="formErrors.description" class="mat-field__error">{{ formErrors.description }}</p></div>
            </div></section>
            <section v-else-if="editing.libraryType === 'BGM'" class="mat-edit__section" data-testid="material-edit-bgm"><h3 class="mat-edit__section-title">BGM 属性</h3><div class="mat-edit__grid">
              <div class="mat-edit__field mat-edit__field--full"><label class="mat-field__label">音乐名称 <i class="ml-required">*</i></label><input v-model="bgmForm.musicName" class="ml-control" maxlength="50" aria-label="音乐名称"><p v-if="formErrors.musicName" class="mat-field__error">{{ formErrors.musicName }}</p></div>
              <div class="mat-edit__field"><label class="mat-field__label">风格</label><select v-model="bgmForm.mood" class="ml-control" aria-label="音乐风格"><option>轻快</option><option>温暖</option><option>简约</option><option>活力</option><option>慵懒</option><option>大气</option></select></div>
              <div class="mat-edit__field"><label class="mat-field__label">时长（秒）</label><input v-model="bgmForm.duration" class="ml-control" type="number" min="1" aria-label="音乐时长"><p v-if="formErrors.duration" class="mat-field__error">{{ formErrors.duration }}</p></div>
              <div class="mat-edit__field"><label class="mat-field__label">BPM</label><input v-model="bgmForm.bpm" class="ml-control" type="number" min="1" aria-label="音乐 BPM"><p v-if="formErrors.bpm" class="mat-field__error">{{ formErrors.bpm }}</p></div>
              <div class="mat-edit__field mat-edit__field--full"><label class="mat-field__label">适用品类</label><select v-model="bgmForm.applicableCategories" class="ml-control" multiple aria-label="音乐适用品类"><option v-for="option in tagOptions.applicableCategories" :key="option" :value="option">{{ option }}</option></select></div>
              <div class="mat-edit__field mat-edit__field--full"><label class="mat-field__label">是否可商用</label><div class="ml-radios" role="radiogroup" aria-label="音乐是否可商用"><label><input v-model.number="bgmForm.commercialFlag" type="radio" :value="1">可商用</label><label><input v-model.number="bgmForm.commercialFlag" type="radio" :value="0">不可商用</label></div></div>
              <div class="mat-edit__field mat-edit__field--full"><label class="mat-field__label">素材描述</label><textarea v-model="bgmForm.description" class="ml-control mat-textarea" maxlength="300" rows="5" aria-label="音乐素材描述" /></div>
            </div></section>
            <section v-else class="mat-edit__section" data-testid="material-edit-scene"><h3 class="mat-edit__section-title">场景模板属性</h3><div class="mat-edit__grid">
              <div class="mat-edit__field mat-edit__field--full"><label class="mat-field__label">是否可商用</label><div class="ml-radios" role="radiogroup" aria-label="是否可商用"><label><input v-model.number="sceneForm.commercialFlag" type="radio" :value="1">可商用</label><label><input v-model.number="sceneForm.commercialFlag" type="radio" :value="0">不可商用</label></div></div>
              <div v-if="sceneForm.commercialFlag === 1" class="mat-edit__field"><label class="mat-field__label">授权时长</label><div class="ml-radios" role="radiogroup" aria-label="授权时长"><label><input v-model.number="sceneForm.licenseDuration" type="radio" :value="1">永久授权</label><label><input v-model.number="sceneForm.licenseDuration" type="radio" :value="2">限时授权</label></div></div>
              <div v-if="sceneForm.commercialFlag === 1 && sceneForm.licenseDuration === 2" class="mat-edit__field"><label class="mat-field__label">内容授权到期日</label><input v-model="sceneForm.licenseExpireDate" class="ml-control" type="date" aria-label="内容授权到期日"><p v-if="formErrors.licenseExpireDate" class="mat-field__error">{{ formErrors.licenseExpireDate }}</p></div>
              <div class="mat-edit__field mat-edit__field--full"><label class="mat-field__label">可见保护期</label><select v-model="sceneForm.visibleDuration" class="ml-control" aria-label="可见保护期"><option value="NONE">无保护</option><option value="D3">3 天</option><option value="D7">7 天</option><option value="D15">15 天</option><option value="FOREVER">永久保护</option></select></div>
              <div class="mat-edit__field mat-edit__field--full"><label class="mat-field__label">素材描述</label><textarea v-model="sceneForm.description" class="ml-control mat-textarea" maxlength="300" rows="5" aria-label="素材描述" /><p v-if="formErrors.description" class="mat-field__error">{{ formErrors.description }}</p></div>
            </div></section>
            <section v-if="editing.libraryType === 'MODEL'" class="mat-edit__section" data-testid="material-edit-tags"><div class="mat-detail__section-head"><h3 class="mat-detail__section-title">标签</h3><span class="mat-detail__tag-disabled">本期未开放</span></div></section>
            <section v-if="editing.libraryType === 'MODEL'" class="mat-edit__section" data-testid="material-edit-auth"><h3 class="mat-detail__section-title">授权状态</h3><div class="mat-edit__grid"><div class="mat-edit__field"><label class="mat-field__label">授权状态</label><select class="ml-control" aria-label="授权状态" disabled><option>{{ AUTH_LABELS[modelForm.authStatus] }}</option></select></div><div class="mat-edit__field"><span class="mat-field__label">授权时长</span><div class="mat-readonly-box">{{ modelForm.licenseDuration === 1 ? '永久授权' : '限时授权' }}</div></div><div v-if="modelForm.licenseDuration === 2" class="mat-edit__field"><label class="mat-field__label">内容授权到期日</label><input v-model="modelForm.licenseExpireDate" class="ml-control" type="date" aria-label="内容授权到期日"><p v-if="formErrors.licenseExpireDate" class="mat-field__error">{{ formErrors.licenseExpireDate }}</p></div></div></section>
          </div></div>
          <footer class="mat-edit__foot"><button class="ml-btn ml-btn--outline" @click="editOpen = false">取消</button><button class="ml-btn ml-btn--primary" :disabled="editBusy" data-testid="material-edit-submit" @click="submitEdit">保存</button></footer>
        </aside>
      </div>
    </Teleport>

    <!-- Image viewer -->
    <Teleport to="body">
      <div v-if="viewerOpen" class="mat-viewer" role="dialog" aria-modal="true" aria-label="素材大图预览" data-testid="material-image-viewer">
        <div ref="viewerStage" class="mat-viewer__stage" @click.self="viewerOpen = false"><img :src="viewerImages[viewerIndex]" :alt="detail?.materialName || '素材大图'" class="mat-viewer__image" :style="{ transform: `scale(${viewerZoom}) rotate(${viewerRotation}deg)` }" draggable="false"></div>
        <button class="mat-viewer__nav mat-viewer__nav--prev" :disabled="viewerIndex === 0" aria-label="上一张" data-testid="material-viewer-prev" @click="movePreview(-1)">‹</button>
        <button class="mat-viewer__nav mat-viewer__nav--next" :disabled="viewerIndex >= viewerImages.length - 1" aria-label="下一张" data-testid="material-viewer-next" @click="movePreview(1)">›</button>
        <span class="mat-viewer__counter" data-testid="material-viewer-counter">{{ viewerIndex + 1 }} / {{ viewerImages.length }}</span>
        <button class="mat-viewer__close" aria-label="关闭预览" data-testid="material-viewer-close" @click="viewerOpen = false">×</button>
        <div class="mat-viewer__toolbar" role="toolbar" aria-label="图片预览操作">
          <button title="缩小" aria-label="缩小" data-testid="material-viewer-zoom-out" :disabled="viewerZoom <= 0.2" @click="zoom(-0.25)">−</button>
          <button title="放大" aria-label="放大" data-testid="material-viewer-zoom-in" :disabled="viewerZoom >= 5" @click="zoom(0.25)">＋</button>
          <button title="左旋转" aria-label="左旋转" data-testid="material-viewer-rotate-left" @click="rotate(-1)">↶</button>
          <button title="右旋转" aria-label="右旋转" data-testid="material-viewer-rotate-right" @click="rotate(1)">↷</button>
          <button title="全屏" aria-label="全屏" data-testid="material-viewer-fullscreen" @click="fullscreen">⛶</button>
          <button title="下载" aria-label="下载" data-testid="material-viewer-download" @click="viewerImages[viewerIndex] && downloadUrl(viewerImages[viewerIndex]!, `${detail?.materialName || '素材'}.png`)">↓</button>
        </div>
      </div>
    </Teleport>

    <!-- Store management stays local to this page -->
    <Teleport to="body">
      <div v-if="storeManageOpen" class="ml-overlay ml-overlay--center" @mousedown.self="storeManageOpen = false">
        <section class="ml-store-dialog" role="dialog" aria-modal="true" aria-label="店铺管理" data-testid="material-store-dialog"><header class="mat-dlg__head"><h2 class="mat-dlg__title">店铺管理</h2><button class="ml-icon-btn" aria-label="关闭" @click="storeManageOpen = false">×</button></header><div class="ml-scroll mat-dlg__body"><div class="ml-store-row"><div><strong>杭州天马旗舰店</strong><p>店长 2 人 · 店员 6 人 · 已授权模特 26 个</p></div><span class="mat-auth mat-auth--success">授权生效中</span></div><div class="ml-store-row"><div><strong>天马济南店</strong><p>店长 1 人 · 店员 4 人 · 已授权模特 15 个</p></div><span class="mat-auth mat-auth--muted">授权待生效</span></div></div><footer class="mat-dlg__foot"><button class="ml-btn ml-btn--primary" @click="storeManageOpen = false">完成</button></footer></section>
      </div>
    </Teleport>

    <Transition name="ml-toast"><div v-if="notice" class="ml-toast" role="status">{{ notice }}</div></Transition>
  </div>
</template>

<style scoped>
.mat-lib {
  --figma-font-body-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  --figma-color-bg-page: #fff; --figma-color-bg-light: #f7f7f9; --figma-color-text-primary: #111;
  --figma-color-text-secondary: #666; --figma-color-text-muted: #999; --figma-color-text-placeholder: #bbb;
  --figma-color-border: #eaeaea; --figma-color-border-search: #eaeaea; --figma-color-divider: #eaeaea;
  --figma-color-primary: #111; --figma-color-disabled: #bbb; --figma-color-icon-hover: #f2f2f4;
  --figma-radius-base: 6px; --figma-radius-sm: 4px; --figma-radius-md: 8px; --figma-radius-card: 12px;
  --figma-radius-input: 8px; --figma-radius-full: 999px;
  --figma-space-1: 4px; --figma-space-2: 8px; --figma-space-3: 12px; --figma-space-4: 16px;
  --figma-space-5: 20px; --figma-space-6: 24px; --figma-material-tab-line-width: 24px;
  --figma-font-label-size: 14px; --figma-font-label-line: 22px; --figma-font-body-size: 14px;
  --figma-font-caption-size: 12px; --figma-font-caption-line: 20px;
  --figma-color-task-status-success-bg: #eaf8ef; --figma-color-task-status-success-text: #16854a;
  --figma-color-task-status-info-bg: #edf4ff; --figma-color-task-status-info-text: #3769c4;
  --figma-color-task-status-danger-bg: #fff0f0; --figma-color-task-status-danger-text: #d94848;
  --figma-color-task-status-muted-bg: #f2f3f5; --figma-color-task-status-muted-text: #888;
  --figma-color-limit-warn: #e34d59; --figma-color-border-upload: #ccc; --figma-color-veil: #000c;
  display: flex; flex-direction: column; gap: 16px; height: 100%; margin-right: 2px; padding: 16px 30px; overflow-y: auto; background: var(--figma-color-bg-page); color: var(--figma-color-text-primary); font-family: var(--figma-font-body-family); box-sizing: border-box;
}
.mat-lib *, :deep(.mat-lib *) { box-sizing: border-box; }
.mat-lib button, .mat-lib input, .mat-lib select, .mat-lib textarea { font: inherit; }
.mat-lib__header { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-shrink: 0; height: 32px; }
.mat-lib__title { overflow: hidden; font-size: 16px; font-weight: 600; line-height: 22px; text-overflow: ellipsis; white-space: nowrap; }
.mat-lib__actions { display: flex; align-items: center; gap: 12px; flex-shrink: 0; }
.ml-btn { display: inline-flex; align-items: center; justify-content: center; gap: 4px; height: 32px; padding: 0 16px; border: 1px solid transparent; border-radius: var(--figma-radius-base); background: transparent; font-size: 14px; line-height: 22px; color: var(--figma-color-text-primary); cursor: pointer; white-space: nowrap; }
.ml-btn--outline { border-color: #dedee2; background: #fff; }
.ml-btn--primary { border-color: #111; background: #111; color: #fff; }
.ml-btn:hover:not(:disabled) { opacity: .82; }
.ml-btn:disabled { cursor: not-allowed; opacity: .45; }
.mat-lib__wide { width: 112px; padding: 0; font-size: 14px; }
.ml-icon { font-size: 16px; line-height: 1; }
.mat-lib__tabs { display: flex; align-items: center; gap: 20px; flex-shrink: 0; }
.mat-lib__tab { display: inline-flex; flex-direction: column; align-items: center; gap: 8px; height: 32px; padding: 0; border: none; background: transparent; font-size: 14px; line-height: 22px; color: #888; cursor: pointer; }
.mat-lib__tab::after { content: ""; width: 24px; height: 2px; background: transparent; }
.mat-lib__tab--active { font-weight: 500; color: #111; }
.mat-lib__tab--active::after { background: #111; }
.mat-lib__filters { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; flex-shrink: 0; }
.ml-control { width: 100%; height: 32px; padding: 5px 12px; border: 1px solid var(--figma-color-border-search); border-radius: var(--figma-radius-base); outline: none; background: #fff; font-size: 14px; line-height: 20px; color: #111; box-shadow: none; }
.ml-control:focus { border-color: #666; }
.ml-control:disabled { background: #f7f7f9; color: #bbb; cursor: not-allowed; }
.ml-control::placeholder { color: #bbb; }
.mat-lib__select { width: 240px; }
.mat-lib__tag-disabled { display: inline-flex; align-items: center; width: 240px; height: 32px; padding: 5px 12px; border: 1px solid var(--figma-color-border-search); border-radius: 6px; background: #f7f7f9; font-size: 14px; line-height: 22px; color: #bbb; cursor: not-allowed; user-select: none; }
.mat-lib__search-box { position: relative; width: 240px; }
.mat-lib__search { padding-right: 32px; }
.mat-lib__search-clear { position: absolute; top: 50%; right: 8px; translate: 0 -50%; display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; padding: 0; border: none; background: transparent; color: #999; cursor: pointer; }
.mat-lib__filter-btn { width: 60px; padding: 0; }
.mat-lib__grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 24px; flex-shrink: 0; }
@media (max-width: 1709px) { .mat-lib__grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
@media (max-width: 1179px) { .mat-lib__grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 899px) { .mat-lib__grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 629px) { .mat-lib__grid { grid-template-columns: minmax(0, 1fr); } .mat-lib { padding: 16px; } }
.mat-card { position: relative; display: flex; flex-direction: column; width: 100%; min-width: 0; border-radius: 10px; cursor: pointer; outline: none; }
.mat-card:focus-visible { box-shadow: 0 0 0 2px #111; }
@media (hover: hover) { .mat-card:hover { z-index: 1; isolation: isolate; } .mat-card:hover::before { content: ""; position: absolute; inset: -12px; z-index: -1; border-radius: 8px; background: #fff; box-shadow: 0 8px 24px #00000012; pointer-events: none; } }
.mat-card__media { position: relative; width: 100%; aspect-ratio: 1; flex-shrink: 0; border-radius: 12px; overflow: hidden; background: #f7f7f9; }
.mat-card__media--model { background: #fff; }
.mat-card__media--bgm { display: grid; place-items: center; background: linear-gradient(145deg, #edf1ff, #f7f4ff 55%, #eef8f5); }
.mat-card__media--bgm audio { display: none; }
.mat-card__music-art { position: relative; display: grid; place-items: center; width: 96px; height: 96px; border: 1px solid #ffffffb3; border-radius: 24px; background: #ffffff9c; color: #5168a8; box-shadow: 0 12px 30px #53659b1a; }
.mat-card__music-art span { font-size: 38px; line-height: 1; }
.mat-card__music-art i { position: absolute; width: 5px; border-radius: 999px; background: #8294c9; animation: ml-wave 1.1s ease-in-out infinite alternate; }
.mat-card__music-art i:nth-of-type(1) { left: 12px; bottom: 18px; height: 16px; }
.mat-card__music-art i:nth-of-type(2) { left: 22px; bottom: 24px; height: 28px; animation-delay: -.3s; }
.mat-card__music-art i:nth-of-type(3) { right: 22px; top: 18px; height: 22px; animation-delay: -.6s; }
.mat-card__music-art i:nth-of-type(4) { right: 12px; top: 28px; height: 32px; animation-delay: -.2s; }
.mat-card__music-art i:nth-of-type(5) { left: 50%; bottom: 8px; height: 10px; animation-delay: -.8s; }
@keyframes ml-wave { to { transform: scaleY(.55); opacity: .55; } }
.mat-card__play { position: absolute; left: 50%; top: 50%; translate: -50% -50%; display: grid; place-items: center; width: 48px; height: 48px; padding: 0; border: 1px solid #fff; border-radius: 50%; background: #111c; color: #fff; font-size: 16px; cursor: pointer; opacity: 0; transition: opacity .15s; }
.mat-card:hover .mat-card__play, .mat-card:focus-within .mat-card__play { opacity: 1; }
.mat-card__duration { position: absolute; right: 10px; bottom: 10px; padding: 1px 6px; border-radius: 4px; background: #1119; color: #fff; font-size: 11px; }
.mat-card__img { display: block; width: 100%; height: 100%; object-fit: cover; }
.mat-card__media--model .mat-card__img { object-fit: contain; }
.mat-card__media-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; width: 100%; height: 100%; }
.mat-card__media-empty-text { font-size: 14px; line-height: 22px; color: #999; }
.mat-card__info { display: flex; flex-direction: column; gap: 4px; padding: 8px 0; }
.mat-card__row { display: flex; align-items: center; gap: 4px; height: 22px; min-width: 0; }
.mat-card__name { min-width: 0; overflow: hidden; font-size: 14px; font-weight: 500; line-height: 22px; color: #111; text-overflow: ellipsis; white-space: nowrap; }
.mat-auth { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; height: 16px; padding: 2px 4px; border-radius: 4px; font-size: 10px; font-weight: 500; line-height: 12px; white-space: nowrap; }
.mat-auth--success { background: #eaf8ef; color: #16854a; } .mat-auth--info { background: #edf4ff; color: #3769c4; } .mat-auth--danger { background: #fff0f0; color: #d94848; } .mat-auth--muted { background: #f2f3f5; color: #888; }
.mat-auth--pending { background: #f2f3f5; color: #888; } .mat-auth--permanent { background: #edf4ff; color: #3769c4; } .mat-auth--expired { background: #fff0f0; color: #d94848; } .mat-auth--needless { background: #f2f3f5; color: #888; }
.mat-card__meta { display: flex; align-items: center; gap: 12px; min-width: 0; min-height: 20px; }
.mat-card__meta-group { display: inline-flex; align-items: center; gap: 4px; min-width: 0; }
.mat-card__meta-label { flex-shrink: 0; overflow: hidden; font-size: 11px; line-height: 20px; color: #999; white-space: nowrap; text-overflow: ellipsis; }
.mat-card__meta-value { flex: 0 1 auto; min-width: 0; overflow: hidden; font-size: 11px; line-height: 20px; color: #666; text-overflow: ellipsis; white-space: nowrap; }
.mat-card__model .mat-card__meta-value, .mat-card__meta--plain .mat-card__meta-value { color: #999; }
.mat-card__sep { width: 1px; height: 12px; flex-shrink: 0; background: #eaeaea; }
.mat-card__cert { font-size: 11px; line-height: 20px; color: #666; white-space: nowrap; }
.mat-card__model { display: flex; flex-direction: column; gap: 12px; }
.mat-card__store { display: inline-flex; align-items: center; gap: 4px; align-self: flex-start; max-width: 100%; height: 20px; padding: 4px; border-radius: 4px; background: #f2f3f5; }
.mat-card__store-label, .mat-card__store-value { font-size: 10px; line-height: 12px; white-space: nowrap; }
.mat-card__store-label { color: #999; } .mat-card__store-value { overflow: hidden; color: #666; text-overflow: ellipsis; }
.ml-skeleton { background: linear-gradient(90deg, #f2f2f4 25%, #fafafa 50%, #f2f2f4 75%); background-size: 200% 100%; animation: ml-shimmer 1.4s infinite; }
.mat-lib__skeleton { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.mat-lib__skeleton-media { width: 100%; aspect-ratio: 1; border-radius: 12px; } .mat-lib__skeleton-line { width: 100%; height: 20px; } .mat-lib__skeleton-line--short { width: 60%; }
@keyframes ml-shimmer { to { background-position: -200% 0; } }
.mat-lib__empty { display: flex; flex: 1; flex-direction: column; align-items: center; justify-content: center; gap: 4px; min-height: 320px; }
.mat-lib__empty-img { width: 80px; height: 80px; }
.ml-empty-icon { display: inline-flex; align-items: center; justify-content: center; width: 80px; height: 80px; color: #bbb; font-size: 46px; }
.mat-lib__empty-text { margin: 0; font-size: 14px; line-height: 22px; color: #999; }
.mat-lib__load-more { display: flex; align-items: center; justify-content: center; gap: 8px; padding-top: 8px; font-size: 12px; line-height: 20px; color: #999; }
.mat-lib__retry { padding: 0; border: none; background: transparent; font-size: 12px; color: #3769c4; cursor: pointer; }
.ml-spinner { width: 14px; height: 14px; border: 1.5px solid #ddd; border-top-color: #111; border-radius: 50%; animation: ml-spin .7s linear infinite; }
@keyframes ml-spin { to { transform: rotate(360deg); } }
.ml-overlay { position: fixed; inset: 0; z-index: 2000; display: flex; justify-content: flex-end; background: #0003; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; color: #111; }
.ml-overlay--center { align-items: center; justify-content: center; }
.mat-detail, .mat-edit { display: flex; flex-direction: column; width: min(640px, 100vw); max-width: min(640px, 100vw); height: 100%; padding: 0; overflow: hidden; border: none; background: #fff; box-shadow: -16px 1px 32px -16px #0000001f; }
.mat-detail__head, .mat-edit__head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-shrink: 0; height: 64px; padding: 0 16px 0 20px; background: #fff; }
.mat-detail__title, .mat-edit__title { min-width: 0; overflow: hidden; font-size: 16px; font-weight: 500; line-height: 24px; text-overflow: ellipsis; white-space: nowrap; }
.ml-icon-btn { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; flex-shrink: 0; padding: 0; border: none; border-radius: 6px; background: transparent; font-size: 22px; color: #666; cursor: pointer; }
.ml-icon-btn:hover { background: #f2f2f4; }
.ml-scroll { flex: 1; min-height: 0; overflow-y: auto; }
.mat-detail__inner, .mat-edit__inner { display: flex; flex-direction: column; gap: 32px; padding: 8px 24px 24px; }
.mat-detail__media, .mat-edit__media { display: flex; flex-direction: column; gap: 20px; }
.mat-detail__preview, .mat-edit__preview { display: flex; flex-direction: column; align-items: center; justify-content: center; width: 100%; aspect-ratio: 1; max-width: min(100%, 592px, calc(100vh - 538px)); margin-inline: auto; padding: 0; overflow: hidden; border: none; border-radius: 12px; background: #f7f7f9; cursor: zoom-in; }
.mat-detail__preview-img, .mat-edit__preview img { width: 100%; height: 100%; object-fit: contain; }
.mat-detail__audio { display: flex; flex-direction: column; align-items: center; gap: 16px; padding: 36px 24px; border-radius: 12px; background: linear-gradient(145deg, #edf1ff, #f8f6ff); }
.mat-detail__audio-mark { display: grid; place-items: center; width: 64px; height: 64px; border-radius: 18px; background: #fff; color: #5168a8; font-size: 30px; box-shadow: 0 8px 24px #53659b14; }
.mat-detail__audio audio { width: min(100%, 440px); }
.mat-detail__audio p { margin: 0; color: #666; font-size: 12px; }
.mat-edit__preview audio { width: min(100%, 440px); }
.mat-drop__music { color: #5168a8; font-size: 30px; }
@media (hover: none) { .mat-card__play { opacity: 1; } }
.ml-detail-empty { display: flex; flex-direction: column; align-items: center; font-size: 28px; line-height: 44px; color: #999; }
.mat-detail__source, .mat-edit__source { display: flex; flex-direction: column; gap: 2px; }
.mat-detail__source-title, .mat-edit__source-title { margin: 0; font-size: 12px; font-weight: 400; line-height: 20px; color: #999; }
.mat-detail__thumbs { display: flex; align-items: center; gap: 8px; padding: 12px; overflow-x: auto; border-radius: 12px; background: #f7f7f9; scrollbar-width: none; }
.mat-detail__thumb { width: 84px; height: 84px; flex-shrink: 0; padding: 0; overflow: hidden; border: none; border-radius: 6px; background: #fff; cursor: zoom-in; }
.mat-detail__thumb img { display: block; width: 100%; height: 100%; object-fit: contain; }
.mat-detail__placeholder { margin: 0; font-size: 12px; line-height: 20px; color: #999; }
.mat-detail__section, .mat-edit__section { display: flex; flex-direction: column; gap: 8px; }
.mat-detail__section-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.mat-detail__section-title { margin: 0; font-size: 16px; font-weight: 500; line-height: 24px; }
.mat-detail__tag-disabled { display: inline-flex; align-items: center; height: 16px; padding: 2px 4px; border-radius: 4px; background: #f2f3f5; font-size: 10px; font-weight: 500; line-height: 12px; color: #888; white-space: nowrap; }
.mat-detail__grid, .mat-edit__grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.mat-detail__field, .mat-edit__field { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.mat-edit__field { gap: 8px; }
.mat-edit__field--full { grid-column: 1 / -1; }
.mat-detail__label { font-size: 12px; line-height: 20px; color: #999; }
.mat-detail__value { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; min-width: 0; font-size: 14px; line-height: 22px; word-break: break-all; }
.mat-detail__value--single { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mat-detail__auth-note { grid-column: 1 / -1; margin: 0; font-size: 12px; line-height: 20px; color: #999; }
.mat-detail__foot, .mat-edit__foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-shrink: 0; height: 64px; padding: 0 24px; background: #fff; }
.mat-detail__switch { display: inline-flex; align-items: center; gap: 8px; font-size: 14px; cursor: pointer; }
.mat-detail__switch input { appearance: none; position: relative; width: 32px; height: 18px; margin: 0; border-radius: 999px; background: #ccc; cursor: pointer; transition: background .2s; }
.mat-detail__switch input:checked { background: #111; } .mat-detail__switch input::after { content: ""; position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: #fff; transition: transform .2s; } .mat-detail__switch input:checked::after { transform: translateX(14px); }
.mat-detail__actions { display: flex; align-items: center; gap: 12px; margin-left: auto; }
.mat-dlg { display: flex; flex-direction: column; width: min(740px, calc(100vw - 32px)); max-width: min(740px, calc(100vw - 32px)); height: min(806px, calc(100vh - 48px)); max-height: calc(100vh - 48px); overflow: hidden; border: none; border-radius: 12px; background: #fff; }
.mat-dlg__head { display: flex; align-items: center; justify-content: space-between; flex-shrink: 0; height: 61px; padding: 0 20px; border-bottom: 1px solid #eaeaea; }
.mat-dlg__title { margin: 0; font-size: 18px; font-weight: 500; line-height: 26px; }
.mat-dlg__inner { display: flex; flex-direction: column; gap: 20px; padding: 24px 32px; }
.mat-dlg__foot { display: flex; align-items: center; justify-content: flex-end; gap: 12px; flex-shrink: 0; height: 64px; padding: 0 20px; border-top: 1px solid #eaeaea; }
.mat-dlg__btn { min-width: 60px; padding: 0 12px; }
.mat-field { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.mat-field__label { display: inline-flex; align-items: center; gap: 2px; font-size: 14px; line-height: 22px; }
.ml-required { font-style: normal; color: #e34d59; }
.mat-field__error { margin: 0; font-size: 12px; line-height: 20px; color: #e34d59; }
.mat-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 16px; row-gap: 20px; }
.mat-upload { display: flex; align-items: center; gap: 12px; }
.mat-drop { position: relative; display: flex; flex-shrink: 0; flex-direction: column; align-items: center; justify-content: center; gap: 4px; width: 80px; height: 80px; padding: 0; overflow: hidden; border: 1px dashed #ccc; border-radius: 6px; background: #fff; }
.mat-drop--error { border-color: #e34d59; } .mat-drop--filled { padding: 0; }
.mat-drop__plus { font-size: 20px; line-height: 20px; color: #666; } .mat-drop__title { font-size: 12px; line-height: 20px; color: #999; }
.mat-drop__hint { width: 97px; font-size: 12px; line-height: 20px; color: #999; }
.mat-drop__preview { width: 100%; height: 100%; object-fit: cover; }
.mat-drop__input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.ml-radios { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; min-height: 32px; }
.ml-radios label { display: inline-flex; align-items: center; gap: 8px; font-size: 14px; line-height: 22px; cursor: pointer; }
.ml-radios input { margin: 0; accent-color: #111; }
.mat-readonly-box { display: flex; align-items: center; height: 32px; padding: 5px 12px; overflow: hidden; border: 1px solid #eaeaea; border-radius: 6px; background: #f7f7f9; font-size: 14px; line-height: 22px; color: #bbb; text-overflow: ellipsis; white-space: nowrap; }
.mat-textarea { height: 120px; min-height: 120px; padding: 12px 16px; resize: none; }
.mat-edit__foot { justify-content: flex-end; }
.mat-viewer { position: fixed; inset: 0; z-index: 2200; display: flex; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif; }
.mat-viewer__stage { flex: 1; display: flex; align-items: center; justify-content: center; overflow: hidden; background: #000c; }
.mat-viewer__image { max-width: 90%; max-height: 90%; object-fit: contain; user-select: none; transition: transform .15s ease; }
.mat-viewer__nav, .mat-viewer__close, .mat-viewer__toolbar button { display: inline-flex; align-items: center; justify-content: center; padding: 0; border: none; border-radius: 6px; background: transparent; color: #fff; cursor: pointer; }
.mat-viewer__nav { position: absolute; top: 50%; translate: 0 -50%; width: 40px; height: 40px; background: #11111173; font-size: 30px; }
.mat-viewer__nav--prev { left: 16px; } .mat-viewer__nav--next { right: 16px; }
.mat-viewer__nav:disabled { opacity: .3; cursor: not-allowed; }
.mat-viewer__counter { position: absolute; top: 16px; left: 50%; translate: -50% 0; padding: 2px 10px; border-radius: 8px; background: #1111118c; color: #fff; font-size: 12px; line-height: 20px; }
.mat-viewer__close { position: absolute; top: 20px; right: 20px; width: 36px; height: 36px; background: #11111173; font-size: 26px; }
.mat-viewer__toolbar { position: absolute; bottom: 20px; left: 50%; translate: -50% 0; display: flex; align-items: center; gap: 4px; padding: 4px 8px; border-radius: 8px; background: #111111c7; }
.mat-viewer__toolbar button { width: 32px; height: 32px; font-size: 19px; }
.mat-viewer__toolbar button:disabled { opacity: .4; cursor: not-allowed; }
.ml-store-dialog { width: min(560px, calc(100vw - 32px)); overflow: hidden; border-radius: 12px; background: #fff; }
.ml-store-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 16px 0; border-bottom: 1px solid #eee; }
.ml-store-row p { margin: 4px 0 0; font-size: 12px; color: #999; }
.ml-toast { position: fixed; top: 24px; left: 50%; z-index: 3000; translate: -50% 0; padding: 8px 16px; border-radius: 6px; background: #111; color: #fff; font-size: 14px; box-shadow: 0 4px 16px #0002; }
.ml-toast-enter-active, .ml-toast-leave-active { transition: opacity .2s, transform .2s; }
.ml-toast-enter-from, .ml-toast-leave-to { opacity: 0; transform: translateY(-8px); }
@media (max-width: 629px) { .mat-detail__grid, .mat-edit__grid, .mat-grid { grid-template-columns: minmax(0, 1fr); } .mat-dlg__inner { padding: 24px 16px; } .mat-lib__filters > *, .mat-lib__select, .mat-lib__tag-disabled, .mat-lib__search-box { width: 100%; } }
</style>
