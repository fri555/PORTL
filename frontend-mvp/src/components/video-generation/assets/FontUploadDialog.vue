<script setup lang="ts">
/**
 * 字体上传弹窗 —— 挂在素材库「字体库」页签的上传入口之后。
 *
 * 上传方式：取消 zip，改为选择文件夹（<input webkitdirectory multiple>）。一个字体包 = 一个文件夹，
 * 包内多格式与子目录层级由 File.webkitRelativePath 记录，弹窗内展示具体文件清单、清单下方用面包屑显示层级；
 * 包内全部字体文件连同相对路径落进 IndexedDB，整包下载时按原层级打包 zip。
 *
 * 表单字段（对齐线上表单图：必填红星、单选横排、取消/确定）：
 * 字体名称（取自上传文件夹名，只读展示、不可手填）、上传目录*（线上先按分类建好目录，上传时选择对应目录、
 * 分类从所选目录自动派生：categoryTop = 中文字体 / 英文字体，categorySub 仅中文字体有值，取两类捆绑标签'黑体 / 创意体'或'宋体 / 楷体 / 行书 / 手写体'，英文字体无二级）、
 * 是否可商用*（radio，默认「可商用」）、授权时长*（radio，默认「永久授权」，选「限时授权」出现日期时间范围）、
 * 素材描述*（必填）。
 * 本期不做目录新建/管理（目录仍在原内容中心统一管理）。不做文件大小与数量限制（仅扩展名白名单），不做标签；提交后走内容中心既有审核队列。
 */
import { computed, nextTick, onBeforeUnmount, reactive, ref, shallowRef, watch } from 'vue'
import { Calendar, FolderSearch, FolderUp, Loader2, Trash2, X } from 'lucide-vue-next'
import type { FontAuthType, FontFileVariant, FontTopCategory, FontUploadPayload } from '@/types/content-asset'
import { FONT_AUTH_TYPES } from '@/types/content-asset'
import { useFontLibrary, type FontPackageFile } from '@/composables/useFontLibrary'
import FontPackageFiles from './FontPackageFiles.vue'

const props = defineProps<{ open: boolean }>()

const emit = defineEmits<{
  close: []
  submit: [payload: FontUploadPayload]
}>()

// saveUploadedFont 把整包落进 IndexedDB，top/subCategories 驱动两级分类；字体名称直接取文件夹名，不再解析字族。
const { saveUploadedFont, topCategories, subCategories } = useFontLibrary()

/** 字体文件扩展名白名单：不做大小与数量限制，只按扩展名识别包内字体文件。 */
const FONT_EXT_FORMAT: Record<string, FontFileVariant['format']> = {
  ttf: 'ttf',
  otf: 'otf',
  woff: 'woff',
  woff2: 'woff2',
}
/** 主文件挑选优先级：ttf > otf > woff > woff2，越靠前越利于 opentype 解析与 FontFace 预览。 */
const PRIMARY_ORDER: FontFileVariant['format'][] = ['ttf', 'otf', 'woff', 'woff2']

// 分类由所选「上传目录」自动派生：先按分类建好目录，上传时选目录、不单独手选分类。
const form = reactive({
  uploadDir: '',
  commercial: '是' as '是' | '否',
  authType: '永久授权' as FontAuthType,
  authStart: '',
  authEnd: '',
  description: '',
})

/** 包内单个字体文件：原始 File + 包内相对路径 + 已推导的变体元信息。用 shallowRef 避免深度 Proxy 包裹导致 IndexedDB 序列化失败。 */
interface PickedFontFile {
  file: File
  relativePath: string
  variant: FontFileVariant
}

/** 字体包内全部字体文件，已按主文件优先级排序，首项即主文件。 */
const packageFiles = shallowRef<PickedFontFile[]>([])
/** 文件夹内被忽略的非字体文件数量（LICENSE/README/图片等），仅提示不阻断。 */
const skippedCount = ref(0)
/** 字体包文件夹名（webkitRelativePath 首段），同时即字体条目名称。 */
const folderName = ref('')
const parsing = ref(false)
const submitting = ref(false)
const error = ref('')
const isDragging = ref(false)

const dialogRef = ref<HTMLElement | null>(null)
let previousFocus: HTMLElement | null = null

const hasFiles = computed(() => packageFiles.value.length > 0)
const primaryFile = computed(() => packageFiles.value[0] ?? null)
const variants = computed<FontFileVariant[]>(() => packageFiles.value.map((item) => item.variant))
const primaryPath = computed(() => primaryFile.value?.relativePath ?? '')
const totalBytes = computed(() => packageFiles.value.reduce((sum, item) => sum + item.file.size, 0))
const fileSizeText = computed(() => (totalBytes.value ? `${Math.max(0.01, totalBytes.value / 1024 / 1024).toFixed(2)} MB` : '待识别'))
/** 字体名称 = 文件夹名（只读展示，与提交载荷同源）。 */
const displayName = computed(() => truncateFolderName(folderName.value))

/**
 * 上传目录选项：由既有分类口径（topCategories + subCategories，与 FONT_SUB_CATEGORIES_MAP 同源）派生，保证上传后能被工具栏级联筛选正确命中。
 * 展示层级用「›」分隔，避免与子分类捆绑名里的 " / " 混淆；无子分类的大类（英文字体）只到一级。
 */
interface UploadDirOption {
  value: string
  label: string
  top: FontTopCategory
  sub: string
}
const uploadDirOptions: UploadDirOption[] = (() => {
  const options: UploadDirOption[] = []
  for (const top of topCategories as FontTopCategory[]) {
    const subs = subCategories(top)
    if (subs.length === 0) {
      options.push({ value: top, label: top, top, sub: '' })
      continue
    }
    for (const sub of subs) options.push({ value: `${top} › ${sub}`, label: `${top} › ${sub}`, top, sub })
  }
  return options
})()
/** 当前选中的上传目录（未选为 null），分类即从它派生。 */
const selectedDir = computed<UploadDirOption | null>(
  () => uploadDirOptions.find((option) => option.value === form.uploadDir) ?? null,
)
/** 限时授权才出现日期时间范围选择器。 */
const showAuthRange = computed(() => form.authType === '限时授权')

function resetForm() {
  Object.assign(form, {
    uploadDir: '',
    commercial: '是',
    authType: '永久授权',
    authStart: '',
    authEnd: '',
    description: '',
  })
  packageFiles.value = []
  skippedCount.value = 0
  folderName.value = ''
  parsing.value = false
  submitting.value = false
  error.value = ''
  isDragging.value = false
}

/** 字体名称即文件夹名：按 Unicode 码点截断 50 字符，避免超长目录名撑爆卡片。 */
function truncateFolderName(name: string) {
  return Array.from(name.trim()).slice(0, 50).join('')
}

function formatOf(fileName: string): FontFileVariant['format'] | null {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? ''
  return FONT_EXT_FORMAT[ext] ?? null
}

function formatSize(bytes: number) {
  return `${Math.max(0.01, bytes / 1024 / 1024).toFixed(2)} MB`
}

/**
 * 接收文件夹选择结果：先判定是否为文件夹结构（webkitRelativePath 含层级），单个散落字体文件不予受理；
 * 取文件夹名作为字体条目名，按扩展名白名单筛出包内字体文件、记录相对路径、按主文件优先级排序。
 * 非字体文件只计数不阻断（不做大小与数量限制）。
 */
async function acceptFolderFiles(files: File[]) {
  if (files.length === 0) return
  error.value = ''
  // 只接受文件夹：所有文件的 webkitRelativePath 均无 "/" 时，说明选中的是散落文件而非文件夹结构。
  const paths = files.map((file) => file.webkitRelativePath || '')
  const root = (paths.find((path) => path.includes('/')) ?? '').split('/')[0]
  if (!root) {
    packageFiles.value = []
    skippedCount.value = 0
    folderName.value = ''
    error.value = '请上传字体文件夹（文件夹内含字体文件）'
    return
  }
  parsing.value = true
  try {
    const picked: PickedFontFile[] = []
    let skipped = 0
    for (const file of files) {
      const relativePath = file.webkitRelativePath || file.name
      const format = formatOf(file.name)
      if (!format) {
        skipped += 1
        continue
      }
      picked.push({
        file,
        relativePath,
        variant: { format, fileName: file.name, relativePath, size: formatSize(file.size), url: '' },
      })
    }

    // 一个文件夹 = 一个字体条目，名称固定取文件夹名
    folderName.value = root

    if (picked.length === 0) {
      packageFiles.value = []
      skippedCount.value = skipped
      error.value = '所选文件夹内未找到 ttf、otf、woff、woff2 字体文件，请确认字体包结构'
      return
    }

    // 主文件优先（ttf>otf>woff>woff2），同格式按路径排序保证结果稳定
    const ranked = [...picked].sort((a, b) => {
      const byFormat = PRIMARY_ORDER.indexOf(a.variant.format) - PRIMARY_ORDER.indexOf(b.variant.format)
      return byFormat !== 0 ? byFormat : a.relativePath.localeCompare(b.relativePath)
    })

    packageFiles.value = ranked
    skippedCount.value = skipped
  } finally {
    parsing.value = false
  }
}

function onFolderChange(event: Event) {
  const input = event.target as HTMLInputElement
  void acceptFolderFiles(Array.from(input.files ?? []))
  input.value = ''
}

/** 拖拽入口：优先按目录项递归展开（拖整个文件夹），浏览器不支持 entry API 时回落普通文件列表。 */
async function onFolderDrop(event: DragEvent) {
  event.preventDefault()
  isDragging.value = false
  const transfer = event.dataTransfer
  if (!transfer) return
  const items = Array.from(transfer.items ?? []).filter((item) => item.kind === 'file')
  const entries = items
    .map((item) => (typeof item.webkitGetAsEntry === 'function' ? (item.webkitGetAsEntry() as unknown as FsEntry | null) : null))
    .filter((entry): entry is FsEntry => !!entry)

  if (entries.length > 0) {
    const files: File[] = []
    for (const entry of entries) files.push(...(await collectEntryFiles(entry, '')))
    await acceptFolderFiles(files)
    return
  }
  await acceptFolderFiles(Array.from(transfer.files))
}

/** 拖拽目录项的最小结构描述：DOM lib 未稳定提供 FileSystemEntry 系列类型，这里按用到的成员声明。 */
interface FsEntry {
  name: string
  isDirectory: boolean
  isFile: boolean
  file?: (success: (file: File) => void, failure?: (e: unknown) => void) => void
  createReader?: () => { readEntries: (success: (entries: FsEntry[]) => void, failure?: (e: unknown) => void) => void }
}

function entryToFile(entry: FsEntry): Promise<File | null> {
  return new Promise((resolve) => {
    if (!entry.isFile || !entry.file) {
      resolve(null)
      return
    }
    entry.file((file) => resolve(file), () => resolve(null))
  })
}

/** readEntries 单次最多返回一批（通常 100 项），需循环读到空数组为止。 */
function readDirEntries(entry: FsEntry): Promise<FsEntry[]> {
  const reader = entry.createReader?.()
  if (!reader) return Promise.resolve([])
  return new Promise((resolve) => {
    const all: FsEntry[] = []
    const step = () => reader.readEntries(
      (batch) => {
        if (batch.length === 0) {
          resolve(all)
          return
        }
        all.push(...batch)
        step()
      },
      () => resolve(all),
    )
    step()
  })
}

/** 递归展开目录，并给每个文件补上以顶层文件夹名为起点的 webkitRelativePath，与文件夹选择链路同口径。 */
async function collectEntryFiles(entry: FsEntry, prefix: string): Promise<File[]> {
  const currentPath = prefix ? `${prefix}/${entry.name}` : entry.name
  if (entry.isFile) {
    const file = await entryToFile(entry)
    if (!file) return []
    try {
      Object.defineProperty(file, 'webkitRelativePath', { value: currentPath })
    } catch {
      /* 个别浏览器该属性只读，忽略即可 */
    }
    return [file]
  }
  if (entry.isDirectory) {
    const children = await readDirEntries(entry)
    const files: File[] = []
    for (const child of children) files.push(...(await collectEntryFiles(child, currentPath)))
    return files
  }
  return []
}

function removePackage() {
  packageFiles.value = []
  skippedCount.value = 0
  folderName.value = ''
  error.value = ''
}

/**
 * 参照日期沿用仓库 mock 时间线，与父级 AssetLibrary 推导一致；接入后端后改读服务端时钟。
 * 永久授权直接返回「永久授权」，限时授权按结束日判定生效中 / 即将到期 / 已过期。
 */
function deriveAuthStatus(): string {
  if (form.authType === '永久授权') return '永久授权'
  const today = '2026-11-15'
  if (!form.authEnd) return '授权生效中'
  if (form.authEnd < today) return '授权已过期'
  const soon = new Date(`${today}T00:00:00`)
  soon.setDate(soon.getDate() + 30)
  if (new Date(`${form.authEnd}T00:00:00`) <= soon) return '即将到期'
  return '授权生效中'
}

async function handleSubmit() {
  if (!hasFiles.value) {
    error.value = '请选择字体文件夹上传'
    return
  }
  if (parsing.value) {
    error.value = '字体包尚未解析完成，请稍候再提交'
    return
  }
  if (!folderName.value) {
    error.value = '请上传字体文件夹（文件夹内含字体文件）'
    return
  }
  if (!form.uploadDir) {
    error.value = '请选择上传目录'
    return
  }
  if (showAuthRange.value && (!form.authStart || !form.authEnd)) {
    error.value = '限时授权需填写授权开始与结束日期'
    return
  }
  if (showAuthRange.value && form.authStart > form.authEnd) {
    error.value = '授权结束日期需晚于开始日期'
    return
  }
  if (!form.description.trim()) {
    error.value = '请填写素材描述'
    return
  }

  const primary = primaryFile.value!
  const dir = selectedDir.value!
  // 分类从所选上传目录自动派生：中文字体取子分类，英文字体无子分类取大类本身
  const category = dir.sub || dir.top
  const authorizationPeriod = showAuthRange.value
    ? { start: form.authStart, end: form.authEnd }
    : undefined
  const restFiles: FontPackageFile[] = packageFiles.value
    .slice(1)
    .map((item) => ({ file: item.file, relativePath: item.relativePath }))

  submitting.value = true
  error.value = ''
  let savedId: string | undefined
  try {
    // 真实落库：主文件 ArrayBuffer + 包内其余文件 + 元信息进 IndexedDB，返回的 id 回传供父级并入网格。
    const asset = await saveUploadedFont(primary.file, {
      name: displayName.value,
      category,
      categoryTop: dir.top,
      categorySub: dir.sub || undefined,
      fontFile: primary.variant.fileName,
      size: fileSizeText.value,
      authorizationStatus: deriveAuthStatus(),
      authType: form.authType,
      commercialUse: form.commercial,
      authorizationPeriod,
      authorizationDoc: '未关联',
      description: form.description.trim(),
      folder: folderName.value || undefined,
      variants: variants.value,
      fontPackage: folderName.value || primary.variant.fileName,
    }, restFiles)
    savedId = asset.id
  } catch (e: unknown) {
    // 落库失败时记录真实异常，交由父级用兜底 id 入队（不阻断回显）。
    console.error('[FontUploadDialog] 字体落库失败', e)
    savedId = undefined
  } finally {
    submitting.value = false
  }

  const payload: FontUploadPayload = {
    id: savedId,
    name: displayName.value,
    category,
    uploadDir: form.uploadDir,
    categoryTop: dir.top,
    categorySub: dir.sub || undefined,
    folder: folderName.value,
    fileName: primary.variant.fileName,
    fileSize: fileSizeText.value,
    commercialUse: form.commercial,
    authType: form.authType,
    authorizationStart: showAuthRange.value ? form.authStart : undefined,
    authorizationEnd: showAuthRange.value ? form.authEnd : undefined,
    description: form.description.trim(),
    variants: variants.value,
    fontPackage: folderName.value || primary.variant.fileName,
  }
  emit('submit', payload)
}

// 分类从所选上传目录派生（selectedDir 是 computed），切换目录即同步更新，无需额外 watch 重置子分类。

// 切回永久授权时清掉日期，避免残留区间被误当授权期限提交。
watch(() => form.authType, (value) => {
  if (value === '永久授权') {
    form.authStart = ''
    form.authEnd = ''
  }
})

// ─── 开关同步：打开时聚焦首个文本框、绑定 keydown；关闭时移除监听并归还焦点 ───
watch(
  () => props.open,
  async (value) => {
    if (value) {
      resetForm()
      previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
      window.addEventListener('keydown', keydown)
      await nextTick()
      dialogRef.value?.focus()
    } else {
      window.removeEventListener('keydown', keydown)
      previousFocus?.focus()
      previousFocus = null
    }
  },
  { immediate: true },
)

function handleOverlayClick(event: MouseEvent) {
  if (event.target !== event.currentTarget) return
  emit('close')
}

// ─── 键盘：Escape 关闭 + Tab 焦点陷阱 ───
function keydown(event: KeyboardEvent) {
  if (!props.open) return
  if (event.key === 'Escape') {
    event.preventDefault()
    emit('close')
    return
  }
  if (event.key !== 'Tab' || !dialogRef.value) return
  const focusables = Array.from(
    dialogRef.value.querySelectorAll<HTMLElement>(
      'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]',
    ),
  ).filter((el) => el.tabIndex >= 0 && !el.hasAttribute('aria-hidden'))
  if (!focusables.length) return
  const first = focusables[0]
  const last = focusables[focusables.length - 1]
  const active = document.activeElement
  if (event.shiftKey && (active === first || active === dialogRef.value)) {
    event.preventDefault()
    last?.focus()
  } else if (!event.shiftKey && active === last) {
    event.preventDefault()
    first?.focus()
  }
}

onBeforeUnmount(() => {
  window.removeEventListener('keydown', keydown)
  if (props.open) previousFocus?.focus()
})
</script>

<template>
  <div v-if="open" class="font-upload-mask" @click.self="handleOverlayClick">
    <section
      ref="dialogRef"
      class="fu-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="font-upload-title"
      data-testid="font-upload-dialog"
      tabindex="-1"
    >
      <header class="fu-header">
        <div class="fu-heading">
          <h2 id="font-upload-title">上传字体</h2>
          <span class="fu-review">提交后进入审核队列</span>
        </div>
        <button type="button" class="fu-close" aria-label="关闭上传弹窗" @click="emit('close')">
          <X :size="20" />
        </button>
      </header>

      <div class="fu-body">
        <!-- 上传区：选择字体文件夹（一个字体包=一个文件夹），点击或拖拽均可 -->
        <label
          class="fu-drop"
          :class="{ 'is-dragging': isDragging, 'has-file': hasFiles }"
          @dragover.prevent="isDragging = true"
          @dragenter.prevent="isDragging = true"
          @dragleave.prevent="isDragging = false"
          @drop="onFolderDrop"
        >
          <input
            type="file"
            class="fu-drop-input"
            data-testid="font-upload-folder"
            webkitdirectory=""
            multiple
            @change="onFolderChange"
          />
          <FolderUp :size="22" class="fu-drop-icon" />
          <strong>点击上传字体文件夹</strong>
          <span>支持 ttf、otf、woff、woff2，一个字体包=一个文件夹（保留包内层级），不设大小与数量限制</span>
        </label>

        <!-- 文件预览区：空态引导 / 已选回显（解析中转圈） -->
        <div class="fu-preview" data-testid="font-upload-preview">
          <template v-if="hasFiles || parsing">
            <span class="fu-preview-icon">
              <Loader2 v-if="parsing" :size="22" class="fu-spin" />
              <FolderUp v-else :size="22" />
            </span>
            <span class="fu-preview-meta">
              <strong :title="folderName">{{ folderName || '字体文件夹' }}</strong>
              <small v-if="parsing">正在解析字体包…</small>
              <small v-else>
                {{ variants.length }} 个字体文件 · {{ fileSizeText }} · 已就绪，可提交审核
                <em v-if="skippedCount">（已忽略 {{ skippedCount }} 个非字体文件）</em>
              </small>
            </span>
            <button type="button" class="fu-preview-remove" aria-label="移除字体文件夹" @click="removePackage">
              <Trash2 :size="15" />
            </button>
          </template>
          <template v-else>
            <span class="fu-preview-icon fu-preview-icon--empty"><FolderSearch :size="24" /></span>
            <span class="fu-preview-meta">
              <strong>暂无本地文件</strong>
              <small>请在上方点击或拖拽字体文件夹</small>
            </span>
          </template>
        </div>

        <!-- 包内文件清单 + 层级面包屑（与详情抽屉共用 FontPackageFiles，testid 统一为 font-package-files） -->
        <FontPackageFiles
          v-if="!parsing && hasFiles"
          :variants="variants"
          :primary-path="primaryPath"
        />

        <!-- 表单字段 -->
        <div class="fu-form">
          <!-- 字体名称：来自所选文件夹，只读展示，不可手填（一个文件夹=一个字体条目） -->
          <div v-if="hasFiles" class="fu-field fu-field--full" data-testid="font-upload-name-display">
            <span class="fu-label">字体名称（来自文件夹）</span>
            <p class="fu-readonly-name" :title="displayName">{{ displayName }}</p>
          </div>

          <div class="fu-field">
            <span class="fu-label">上传目录 <b>*</b></span>
            <div class="fu-select">
              <select v-model="form.uploadDir" data-testid="font-upload-dir" aria-label="上传目录">
                <option value="" disabled>请选择上传目录</option>
                <option v-for="option in uploadDirOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
              </select>
            </div>
          </div>

          <div class="fu-field fu-field--full">
            <span class="fu-label">是否可商用 <b>*</b></span>
            <div class="fu-radios" role="radiogroup" aria-label="是否可商用" data-testid="font-upload-commercial">
              <label class="fu-radio">
                <input v-model="form.commercial" type="radio" name="fu-commercial" value="是" />
                <span>可商用</span>
              </label>
              <label class="fu-radio">
                <input v-model="form.commercial" type="radio" name="fu-commercial" value="否" />
                <span>不可商用</span>
              </label>
            </div>
          </div>

          <div class="fu-field">
            <span class="fu-label">授权时长 <b>*</b></span>
            <div class="fu-radios" role="radiogroup" aria-label="授权时长" data-testid="font-upload-auth-type">
              <label v-for="opt in FONT_AUTH_TYPES" :key="opt" class="fu-radio">
                <input v-model="form.authType" type="radio" name="fu-auth-type" :value="opt" />
                <span>{{ opt }}</span>
              </label>
            </div>
          </div>

          <div v-if="showAuthRange" class="fu-field fu-field--full" data-testid="font-upload-auth-range">
            <span class="fu-label">授权期限 <b>*</b></span>
            <div class="fu-range">
              <span class="fu-range-icon"><Calendar :size="15" /></span>
              <input v-model="form.authStart" type="date" data-testid="font-upload-auth-start" aria-label="授权开始日期" />
              <span class="fu-range-sep" aria-hidden="true">—</span>
              <input v-model="form.authEnd" type="date" data-testid="font-upload-auth-end" aria-label="授权结束日期" />
            </div>
          </div>

          <label class="fu-field fu-field--full">
            <span class="fu-label">素材描述 <b>*</b></span>
            <textarea
              v-model="form.description"
              rows="3"
              maxlength="300"
              data-testid="font-upload-description"
              placeholder="请输入素材描述：字体风格、适用场景或授权要点"
            />
          </label>
        </div>

        <p v-if="error" class="fu-error" role="alert">{{ error }}</p>
      </div>

      <footer class="fu-footer">
        <button type="button" class="fu-btn fu-btn--plain" @click="emit('close')">取消</button>
        <button
          type="button"
          class="fu-btn fu-btn--primary"
          data-testid="font-upload-submit"
          :disabled="parsing || submitting"
          @click="handleSubmit"
        >
          {{ submitting ? '提交中…' : parsing ? '解析中…' : '确定' }}
        </button>
      </footer>
    </section>
  </div>
</template>

<style scoped>
/* 线上 aiwork 设计 Token：近黑主色 #111，中性灰阶，蓝色不参与主色。圆角阶梯 24/12/8。 */
.font-upload-mask {
  --fu-accent: #111;
  --fu-accent-strong: #000;
  --fu-accent-ring: rgba(17, 17, 17, 0.1);
  --fu-border: #e5e5e5;
  --fu-border-strong: #dfe2e6;
  --fu-border-card: #f1f1f1;
  --fu-surface: #fbfbfb;
  --fu-surface-muted: #f5f5f5;
  --fu-text: #111;
  --fu-text-muted: #737373;
  --fu-text-subtle: #999;
  --fu-danger: #e7000b;
  --fu-radius: 12px;
  --fu-radius-sm: 8px;
  --fu-radius-modal: 24px;
  position: fixed;
  inset: 0;
  z-index: 90;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(0, 0, 0, 0.45);
  box-sizing: border-box;
}

.fu-dialog {
  display: flex;
  flex-direction: column;
  width: min(740px, calc(100vw - 40px));
  max-height: calc(100dvh - 48px);
  border-radius: var(--fu-radius-modal);
  background: #fff;
  color: var(--fu-text);
  font-size: 14px;
  line-height: 1.5;
  box-shadow: 0 24px 60px -20px rgba(0, 0, 0, 0.25), 0 8px 20px -8px rgba(0, 0, 0, 0.12);
  overflow: hidden;
  outline: none;
  animation: fu-rise 240ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
@keyframes fu-rise {
  from { opacity: 0; transform: translateY(12px) scale(0.98); }
  to   { opacity: 1; transform: none; }
}

/* Header */
.fu-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: 68px;
  flex-shrink: 0;
  padding: 0 24px;
  border-bottom: 1px solid var(--fu-border);
}
.fu-heading { display: flex; align-items: center; gap: 10px; }
.fu-heading h2 { margin: 0; font-size: 16px; font-weight: 600; letter-spacing: -0.01em; }
.fu-review {
  border-radius: 4px;
  background: var(--fu-surface-muted);
  padding: 2px 8px;
  color: var(--fu-text-muted);
  font-size: 12px;
  white-space: nowrap;
}
.fu-close {
  display: grid;
  width: 34px;
  height: 34px;
  place-items: center;
  border: 0;
  border-radius: var(--fu-radius-sm);
  background: transparent;
  color: var(--fu-text-muted);
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}
.fu-close:hover { background: var(--fu-surface-muted); color: var(--fu-text); }
.fu-close:focus-visible { outline: 2px solid var(--fu-accent); outline-offset: 2px; }

/* Body */
.fu-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 20px 24px 8px;
}

/* Dropzone */
.fu-drop {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 36px 20px;
  border: 1px dashed var(--fu-border-strong);
  border-radius: var(--fu-radius);
  background: var(--fu-surface);
  text-align: center;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease;
}
.fu-drop:hover { border-color: #c9ccd1; background: #f7f7f9; }
.fu-drop.is-dragging { border-color: var(--fu-accent); background: var(--fu-surface-muted); }
.fu-drop.has-file { border-style: solid; border-color: var(--fu-border-card); }
.fu-drop-input { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
.fu-drop-icon { color: var(--fu-text-muted); }
.fu-drop strong { font-size: 14px; font-weight: 500; color: var(--fu-text); }
.fu-drop span { max-width: 460px; color: var(--fu-text-subtle); font-size: 12px; }

/* File preview */
.fu-preview {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
  border: 1px solid var(--fu-border-card);
  border-radius: var(--fu-radius);
  background: #fff;
}
.fu-preview-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  border-radius: var(--fu-radius-sm);
  background: var(--fu-surface-muted);
  color: var(--fu-text-muted);
}
.fu-preview-icon--empty { color: var(--fu-text-subtle); }
.fu-preview-meta { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 2px; }
.fu-preview-meta strong {
  overflow: hidden;
  font-size: 14px;
  font-weight: 500;
  color: var(--fu-text);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.fu-preview-meta small { color: var(--fu-text-subtle); font-size: 12px; }
.fu-preview-meta em { color: var(--fu-text-subtle); font-size: 12px; font-style: normal; }
.fu-preview-remove {
  display: grid;
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  place-items: center;
  border: 1px solid var(--fu-border-strong);
  border-radius: var(--fu-radius-sm);
  background: var(--fu-surface);
  color: var(--fu-text-muted);
  cursor: pointer;
  transition: border-color 120ms ease, color 120ms ease, background-color 120ms ease;
}
.fu-preview-remove:hover { border-color: #d4d4d4; background: var(--fu-surface-muted); color: var(--fu-danger); }
.fu-preview-remove:focus-visible { outline: 2px solid var(--fu-accent); outline-offset: 2px; }

/* 解析中转圈 */
.fu-spin { animation: fu-rotate 900ms linear infinite; }
@keyframes fu-rotate { to { transform: rotate(360deg); } }

/* Form */
.fu-form {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px 18px;
}
.fu-field { display: flex; min-width: 0; flex-direction: column; gap: 7px; }
.fu-field--full { grid-column: 1 / -1; }
.fu-field--note { justify-content: flex-end; margin: 0; color: var(--fu-text-subtle); font-size: 12px; }
.fu-label { color: var(--fu-text); font-size: 14px; }
.fu-label b { color: var(--fu-danger); font-weight: 400; }
.fu-hint { color: var(--fu-text-subtle); font-size: 12px; font-style: normal; }
/* 只读字体名称（来自文件夹）：灰底非输入态，视觉上与可编辑字段区分 */
.fu-readonly-name {
  margin: 0;
  box-sizing: border-box;
  min-height: 32px;
  display: flex;
  align-items: center;
  padding: 4px 12px;
  border: 1px solid var(--fu-border-card);
  border-radius: var(--fu-radius-sm);
  background: var(--fu-surface-muted);
  color: var(--fu-text);
  font-size: 14px;
  font-weight: 500;
  overflow-wrap: anywhere;
}
.fu-field input[type="text"],
.fu-field textarea,
.fu-select select,
.fu-range input[type="date"] {
  width: 100%;
  box-sizing: border-box;
  height: 32px;
  border: 1px solid var(--fu-border-strong);
  border-radius: var(--fu-radius-sm);
  background: #fff;
  padding: 0 12px;
  font: inherit;
  font-size: 14px;
  color: var(--fu-text);
  outline: 0;
  transition: border-color 120ms ease, box-shadow 120ms ease;
}
.fu-field textarea { height: auto; resize: vertical; padding: 9px 12px; }
.fu-field input::placeholder,
.fu-field textarea::placeholder { color: var(--fu-text-subtle); }
.fu-field input[type="text"]:focus,
.fu-field textarea:focus,
.fu-select select:focus,
.fu-range input[type="date"]:focus {
  border-color: var(--fu-accent);
  box-shadow: 0 0 0 2px var(--fu-accent-ring);
}

.fu-select { position: relative; }
.fu-select select { appearance: none; -webkit-appearance: none; padding-right: 32px; cursor: pointer; }
.fu-select select:invalid,
.fu-select select[value=""] { color: var(--fu-text-subtle); }
.fu-select select:disabled { cursor: not-allowed; opacity: 0.6; }
.fu-select::after {
  content: "";
  position: absolute;
  top: 50%;
  right: 12px;
  width: 8px;
  height: 8px;
  border-right: 1.5px solid var(--fu-text-muted);
  border-bottom: 1.5px solid var(--fu-text-muted);
  transform: translateY(-70%) rotate(45deg);
  pointer-events: none;
}

/* Radio 横排（对齐线上表单图：圆点选中态） */
.fu-radios { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 22px; min-height: 32px; }
.fu-radio { display: inline-flex; align-items: center; gap: 7px; color: var(--fu-text); font-size: 14px; cursor: pointer; }
.fu-radio input[type="radio"] {
  appearance: none;
  -webkit-appearance: none;
  width: 16px;
  height: 16px;
  flex-shrink: 0;
  margin: 0;
  border: 1px solid #c9ccd1;
  border-radius: 50%;
  background: #fff;
  cursor: pointer;
  transition: border-color 120ms ease, background 120ms ease;
}
.fu-radio:hover input[type="radio"] { border-color: var(--fu-accent); }
.fu-radio input[type="radio"]:checked {
  border-color: var(--fu-accent);
  background: radial-gradient(circle at center, var(--fu-accent) 0 4.5px, #fff 4.5px 100%);
}
.fu-radio input[type="radio"]:focus-visible { outline: 2px solid var(--fu-accent); outline-offset: 2px; }

/* Date range */
.fu-range {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.fu-range-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  border: 1px solid var(--fu-border-card);
  border-radius: var(--fu-radius-sm);
  background: var(--fu-surface-muted);
  color: var(--fu-text-muted);
}
.fu-range input[type="date"] { width: auto; flex: 1; min-width: 130px; }
.fu-range-sep { color: var(--fu-text-subtle); }

/* Error */
.fu-error { margin: 0; color: var(--fu-danger); font-size: 12px; }

/* Footer */
.fu-footer {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  flex-shrink: 0;
  border-top: 1px solid var(--fu-border);
  padding: 16px 24px;
}
.fu-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 32px;
  min-width: 76px;
  padding: 0 16px;
  border-radius: var(--fu-radius-sm);
  font: inherit;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease, transform 80ms ease;
}
.fu-btn--plain { border: 1px solid var(--fu-border-strong); background: var(--fu-surface); color: var(--fu-text); }
.fu-btn--plain:hover { border-color: #d4d4d4; background: var(--fu-surface-muted); }
.fu-btn--primary { border: 1px solid transparent; background: var(--fu-accent); color: #fff; }
.fu-btn--primary:hover { background: var(--fu-accent-strong); }
.fu-btn--primary:active { transform: translateY(1px); }
.fu-btn--primary:disabled { background: #e5e5e5; color: #999; cursor: not-allowed; transform: none; }
.fu-btn:focus-visible { outline: 2px solid var(--fu-accent); outline-offset: 2px; }

@media (max-width: 560px) {
  .fu-form { grid-template-columns: 1fr; }
  .fu-field--full,
  .fu-field--note { grid-column: auto; }
  .font-upload-mask { padding: 12px; }
  .fu-dialog { border-radius: 16px; }
}

@media (prefers-reduced-motion: reduce) {
  .fu-dialog { animation: none; }
  .fu-btn--primary:active { transform: none; }
  .fu-spin { animation-duration: 1.6s; }
}
</style>
