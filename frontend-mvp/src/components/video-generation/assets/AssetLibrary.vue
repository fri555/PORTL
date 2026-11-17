<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import {
  Check,
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
  Grid2X2,
  Image as ImageIcon,
  List,
  Play,
  Plus,
  Search,
  Star,
  Upload,
  Video,
  X,
} from 'lucide-vue-next'
import { assetCategories, assetDirectories, assetTagGroups, initialContentAssets } from '@/mock/content-assets'
import type { AssetCategory, AssetDetailField, AssetDetailSection, ContentAsset } from '@/types/content-asset'

type ViewMode = 'list' | 'grid'

const assets = ref<ContentAsset[]>(initialContentAssets.map(item => ({ ...item })))
const activeCategory = ref<AssetCategory>('镜头库')
const viewMode = ref<ViewMode>('grid')
const query = ref('')
const authorizationFilter = ref('')
const tagFilter = ref('')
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

const form = reactive({
  file: null as File | null,
  name: '',
  directory: '',
  tags: [] as string[],
  itemCode: '',
  authorizationDuration: '永久有效',
  description: '',
  commercial: '是',
  visibility: '永久可见',
})

const categoryLabel = computed(() => activeCategory.value.replace('库', ''))
const categoryCount = (category: AssetCategory) => assets.value.filter(item => item.category === category).length
const availableTags = computed(() => Array.from(new Set(assets.value.filter(item => item.category === activeCategory.value).flatMap(item => item.tags))))
const visibleAssets = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  return assets.value.filter(item => {
    if (item.category !== activeCategory.value) return false
    if (authorizationFilter.value && item.authorizationStatus !== authorizationFilter.value) return false
    if (tagFilter.value && !item.tags.includes(tagFilter.value)) return false
    if (!keyword) return true
    return [item.name, item.extension, item.brand, item.classification, item.creator, item.tags.join(' '), ...item.detailSections.flatMap(section => section.fields.map(detail => detail.value))].join(' ').toLowerCase().includes(keyword)
  })
})

const listHeadings = ['名称', '类型', '素材星级', '大小', '关联货号', '品牌', '分类', '创建人', '创建时间', '更新时间']
const supportedExtensions = ['MP4', 'AVI', 'MOV', 'WMV', 'FLV']

function detailValue(asset: ContentAsset, label: string) {
  return asset.detailSections.flatMap(section => section.fields).find(detail => detail.label === label)?.value ?? ''
}

function assetDuration(asset: ContentAsset) {
  return detailValue(asset, '实际时长') || detailValue(asset, '时长') || asset.size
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
  Object.assign(form, { file: null, name: '', directory: '', tags: [], itemCode: '', authorizationDuration: '永久有效', description: '', commercial: '是', visibility: '永久可见' })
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
  if (!form.name) form.name = file.name.replace(/\.[^.]+$/, '')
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
  if (!form.file || !form.name.trim() || !form.directory || form.tags.length === 0 || !form.itemCode.trim()) {
    uploadError.value = '请补充文件、名称、上传目录、标签和关联货号'
    return
  }
  const extension = form.file.name.split('.').pop()?.toUpperCase() ?? 'MP4'
  const now = '2026-11-15 18:30:00'
  const size = form.file.size ? `${Math.max(0.01, form.file.size / 1024 / 1024).toFixed(2)} MB` : '待识别'
  const newAsset: ContentAsset = {
    id: `UPLOAD-${Date.now()}`,
    name: form.name.trim(),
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

function assetIcon(asset: ContentAsset) {
  if (asset.category === '图片库') return ImageIcon
  if (asset.category === '脚本库') return FileText
  return Video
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
      <div class="asset-heading-copy">
        <h1 data-testid="asset-library-title">资产库</h1>
        <p>统一管理视频、脚本、镜头、直播切片与图片资产</p>
      </div>
      <span class="context-badge">{{ activeCategory }} · {{ activeCategory === '镜头库' ? 'AI 视频理解' : '资产管理' }}</span>
    </header>

    <div class="asset-tabs" role="tablist" aria-label="资产子库">
      <button
        v-for="category in assetCategories"
        :key="category"
        role="tab"
        :aria-selected="activeCategory === category"
        :class="{ active: activeCategory === category }"
        @click="activeCategory = category; authorizationFilter = ''; tagFilter = ''"
      >
        {{ category }}<span>{{ categoryCount(category) }}</span>
      </button>
    </div>

    <div class="asset-toolbar">
      <label class="search-box"><Search :size="16" /><input v-model="query" aria-label="搜索资产" placeholder="搜索名称、台词/口播、画面、画面文字、提示词" /></label>
      <select v-model="authorizationFilter" aria-label="授权状态">
        <option value="">授权：全部</option>
        <option>授权生效中</option>
        <option>永久授权</option>
        <option>即将到期</option>
        <option>授权已过期</option>
        <option>无需授权</option>
      </select>
      <select v-model="tagFilter" aria-label="标签筛选">
        <option value="">标签：全部</option>
        <option v-for="tag in availableTags" :key="tag" :value="tag">{{ tag }}</option>
      </select>
      <div class="view-switch" aria-label="视图切换">
        <button aria-label="卡片模式" :class="{ active: viewMode === 'grid' }" @click="viewMode = 'grid'"><Grid2X2 :size="16" /></button>
        <button aria-label="列表模式" :class="{ active: viewMode === 'list' }" @click="viewMode = 'list'"><List :size="16" /></button>
      </div>
      <button class="primary-button" data-testid="open-asset-upload" @click="openUpload"><Upload :size="16" />上传{{ categoryLabel }}</button>
    </div>

    <div v-if="statusMessage" class="queue-message" role="status"><Check :size="16" />{{ statusMessage }}</div>

    <div class="result-bar">共 {{ visibleAssets.length }} 项 · {{ activeCategory }}</div>

    <div v-if="viewMode === 'list'" class="asset-table-wrap">
      <div class="asset-table" data-testid="asset-list">
        <div class="asset-table__head">
          <span v-for="heading in listHeadings" :key="heading" data-testid="asset-list-heading">{{ heading }}</span>
        </div>
        <button v-for="asset in visibleAssets" :key="asset.id" class="asset-row" data-testid="asset-row" @click="detailAsset = asset">
          <span class="asset-name"><span class="list-thumb"><component :is="assetIcon(asset)" :size="17" /></span><span><strong>{{ asset.name }}.{{ asset.extension }}</strong><small>{{ asset.id }}</small></span></span>
          <span>{{ asset.type }}</span>
          <span class="rating" :aria-label="`${asset.rating} 星`"><Star v-for="score in 5" :key="score" :size="13" :class="{ filled: score <= asset.rating }" /></span>
          <span>{{ asset.size }}</span>
          <span>{{ detailValue(asset, '关联货号') || '—' }}</span>
          <span>{{ asset.brand }}</span>
          <span>{{ asset.classification }}</span>
          <span>{{ asset.creator }}</span>
          <span>{{ asset.createdAt }}</span>
          <span>{{ asset.updatedAt }}</span>
        </button>
      </div>
    </div>

    <div v-else class="asset-grid" data-testid="asset-grid">
      <button v-for="asset in visibleAssets" :key="asset.id" class="asset-card" data-testid="asset-card" @click="detailAsset = asset">
        <div class="asset-card__preview">
          <img :src="asset.preview" :alt="asset.name" />
          <span class="format-badge">{{ asset.extension }}</span>
          <span class="authorization-badge" :class="`authorization-${asset.authorizationStatus}`">{{ asset.authorizationStatus }}</span>
          <span v-if="asset.type === '镜头' || asset.type === '视频'" class="play-button"><Play :size="15" fill="currentColor" /></span>
        </div>
        <div class="asset-card__body">
          <strong>{{ asset.name }}.{{ asset.extension }}</strong>
          <div class="asset-card__meta"><span>{{ asset.id }} · {{ assetDuration(asset) }}</span><i v-if="asset.auditStatus !== '已通过'" class="status-chip" :class="`audit-${asset.auditStatus}`">{{ asset.auditStatus }}</i></div>
          <div class="asset-card__tags"><span v-for="tag in asset.tags.slice(0, 2)" :key="tag">{{ tag }}</span><span v-if="asset.aiStatus !== '无需识别'" class="ai-tag">AI 视频理解</span></div>
        </div>
      </button>
    </div>

    <div v-if="visibleAssets.length === 0" class="asset-empty">未找到符合条件的资产</div>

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
            <label class="form-field"><span>素材名称 <b>*</b></span><input v-model="form.name" data-testid="asset-name-input" maxlength="50" placeholder="请输入素材名称" /></label>
            <div class="form-field"><span>上传目录 <b>*</b></span><button class="select-field" data-testid="open-directory-picker" @click="openDirectoryPicker"><span>{{ form.directory || '请选择目录' }}</span><ChevronRight :size="16" /></button></div>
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

    <div v-if="detailAsset" class="drawer-layer" @click.self="detailAsset = null">
      <aside class="detail-drawer" role="dialog" :aria-label="detailTitle(detailAsset)" aria-modal="true">
        <header><div><h2>{{ detailAsset.name }}.{{ detailAsset.extension }}</h2><span>{{ detailAsset.id }}</span></div><button aria-label="关闭详情" @click="detailAsset = null"><X :size="20" /></button></header>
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
  </section>
</template>

<style scoped>
.asset-library{display:flex;min-height:0;flex:1;flex-direction:column;color:#171717;background:#fff}.asset-header{display:flex;align-items:flex-start;justify-content:space-between;padding:22px 28px 0;border-bottom:1px solid #eceef1}.asset-header h1{margin:0;font-size:20px;line-height:28px;font-weight:650}.asset-tabs{display:flex;gap:24px;margin-top:18px}.asset-tabs button{position:relative;height:38px;border:0;background:transparent;padding:0 0 12px;color:#7a7d83;font-size:14px;cursor:pointer}.asset-tabs button span{margin-left:5px;color:#a0a3a8;font-size:12px}.asset-tabs button.active{color:#171717;font-weight:600}.asset-tabs button.active::after{content:"";position:absolute;left:0;right:0;bottom:-1px;height:2px;background:#171717}.primary-button,.plain-button{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:36px;border-radius:7px;padding:0 15px;font-size:14px;cursor:pointer}.primary-button{border:1px solid #171717;background:#171717;color:#fff}.primary-button:disabled{opacity:.4;cursor:not-allowed}.plain-button{border:1px solid #dfe1e5;background:#fff;color:#444}.asset-header>.primary-button{margin-top:2px}.asset-toolbar{display:flex;align-items:center;gap:10px;padding:14px 28px}.search-box{display:flex;align-items:center;gap:8px;width:min(380px,42vw);height:36px;border:1px solid #dfe1e5;border-radius:7px;padding:0 11px;color:#989ba1;background:#fff}.search-box:focus-within{border-color:#858990}.search-box input{width:100%;border:0;outline:0;font-size:13px;background:transparent}.asset-toolbar select,.form-field select{height:36px;border:1px solid #dfe1e5;border-radius:7px;background:#fff;padding:0 30px 0 11px;color:#444;font-size:13px}.view-switch{display:flex;margin-left:auto;border:1px solid #dfe1e5;border-radius:7px;padding:2px}.view-switch button{display:grid;width:30px;height:30px;place-items:center;border:0;border-radius:5px;background:transparent;color:#7b7f86;cursor:pointer}.view-switch button.active{background:#eff0f2;color:#171717}.queue-message{display:flex;align-items:center;gap:7px;margin:0 28px 10px;border:1px solid #cfe7d7;border-radius:7px;background:#f4fbf6;padding:9px 12px;color:#287548;font-size:13px}.asset-table-wrap{min-height:0;flex:1;overflow:auto;border-top:1px solid #f0f1f3}.asset-table{min-width:1540px}.asset-table__head,.asset-row{display:grid;grid-template-columns:minmax(260px,1.7fr) 80px 120px 90px 110px 120px 100px 100px 90px 150px 150px;align-items:center;column-gap:14px;padding:0 28px}.asset-table__head{position:sticky;top:0;z-index:1;height:46px;background:#fafbfc;color:#8b8f96;font-size:12px}.asset-row{width:100%;min-height:66px;border:0;border-bottom:1px solid #f0f1f3;background:#fff;color:#555;font-size:13px;text-align:left;cursor:pointer}.asset-row:hover{background:#f8f9fa}.asset-row>span{min-width:0;overflow:hidden;text-overflow:ellipsis}.asset-name{display:flex;align-items:center;gap:11px;color:#2492e8}.asset-name>span{display:flex;min-width:0;flex-direction:column;gap:3px}.asset-name strong{overflow:hidden;color:#2e3033;font-size:13px;font-weight:500;text-overflow:ellipsis;white-space:nowrap}.asset-name small{color:#a1a4aa;font-size:11px}.rating{display:flex;gap:2px;color:#e6e8eb}.rating svg.filled{fill:#ffc442;color:#ffc442}.status-chip{display:inline-flex;height:22px;align-items:center;border-radius:4px;background:#f1f2f4;padding:0 7px;color:#60646b;font-size:11px;font-style:normal;white-space:nowrap}.status-chip.audit-已通过{background:#eef8f1;color:#2d7c4b}.status-chip.audit-审核中{background:#fff6e7;color:#a76700}.status-chip.audit-已驳回{background:#fff0f0;color:#c94747}.status-chip.ai{background:#eef5ff;color:#2d69b8}.asset-grid{display:grid;min-height:0;flex:1;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px;overflow:auto;padding:4px 28px 28px}.asset-card{overflow:hidden;border:1px solid #e8e9eb;border-radius:8px;background:#fff;padding:0;text-align:left;cursor:pointer}.asset-card:hover{border-color:#c9ccd1;box-shadow:0 8px 24px #11111110}.asset-card img{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;background:#f0f1f3}.asset-card__body{padding:12px}.asset-card__body>strong{display:block;overflow:hidden;font-size:14px;font-weight:600;text-overflow:ellipsis;white-space:nowrap}.asset-card__tags{display:flex;gap:5px;margin-top:9px}.asset-card__tags span{border-radius:3px;background:#f1f2f4;padding:3px 6px;color:#686c73;font-size:10px}.asset-card__meta{display:flex;align-items:center;justify-content:space-between;margin-top:12px;color:#94979d;font-size:11px}.asset-empty{display:grid;flex:1;place-items:center;color:#a0a3a8;font-size:13px}.modal-layer,.drawer-layer{position:fixed;inset:0;z-index:80;display:grid;place-items:center;background:#11182066;padding:24px}.modal-layer--nested{z-index:90;background:#11182055}.modal{display:flex;max-height:calc(100dvh - 48px);flex-direction:column;border-radius:8px;background:#fff;box-shadow:0 24px 70px #0003}.modal>header,.detail-drawer>header{display:flex;align-items:center;justify-content:space-between;min-height:68px;border-bottom:1px solid #eceef1;padding:0 24px}.modal h2,.detail-drawer h2{margin:0;font-size:18px;font-weight:650}.modal header button,.detail-drawer header button{display:grid;width:34px;height:34px;place-items:center;border:0;background:transparent;color:#8b8f96;cursor:pointer}.upload-modal{width:min(760px,calc(100vw - 40px))}.upload-modal header>div{display:flex;align-items:center;gap:10px}.review-flow{border-radius:4px;background:#fff5e8;padding:3px 7px;color:#a76600;font-size:11px}.upload-body{overflow:auto;padding:20px 24px}.upload-drop{display:flex;height:98px;align-items:center;justify-content:center;flex-direction:column;gap:4px;border:1px dashed #cfd2d7;border-radius:7px;background:#fafbfc;cursor:pointer}.upload-drop input{position:absolute;width:1px;height:1px;opacity:0}.upload-drop strong{font-size:13px;font-weight:500}.upload-drop span{color:#9a9da3;font-size:11px}.form-grid{display:grid;grid-template-columns:1fr 1fr;gap:15px 18px;margin-top:18px}.form-field{display:flex;min-width:0;flex-direction:column;gap:7px}.form-field--full{grid-column:1/-1}.form-field>span{color:#4c4f54;font-size:12px}.form-field b{color:#d75050}.form-field em{color:#a0a3a8;font-size:11px;font-style:normal}.form-field input,.form-field textarea,.custom-tag-row input{width:100%;box-sizing:border-box;border:1px solid #dfe1e5;border-radius:7px;outline:0;background:#fff;padding:0 11px;font:inherit;font-size:13px}.form-field input{height:36px}.form-field textarea{resize:vertical;padding-top:9px}.form-field input:focus,.form-field textarea:focus,.custom-tag-row input:focus{border-color:#858990}.select-field{display:flex;height:36px;align-items:center;justify-content:space-between;border:1px solid #dfe1e5;border-radius:7px;background:#fff;padding:0 10px;color:#666;cursor:pointer;text-align:left}.select-field span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.form-error{margin:12px 0 0;color:#c94747;font-size:12px}.modal>footer{display:flex;justify-content:flex-end;gap:10px;border-top:1px solid #eceef1;padding:14px 24px}.picker-modal{width:min(520px,calc(100vw - 40px))}.directory-tree{overflow:auto;padding:14px 24px}.directory-group+.directory-group{margin-top:8px}.directory-root{display:flex;height:34px;align-items:center;gap:7px;color:#3d4045;font-size:13px;font-weight:600}.directory-group>button{display:flex;width:100%;height:34px;align-items:center;gap:8px;border:0;border-radius:5px;background:transparent;padding:0 10px 0 28px;color:#666;font-size:13px;cursor:pointer;text-align:left}.directory-group>button:hover,.directory-group>button.selected{background:#f1f2f4;color:#171717}.directory-group>button span{width:10px;height:10px;border-left:1px solid #cfd2d7;border-bottom:1px solid #cfd2d7}.directory-group>button svg{margin-left:auto;color:#ff5a32}.tag-modal{width:min(820px,calc(100vw - 40px))}.tag-search-row{display:flex;gap:14px;padding:18px 24px 10px}.tag-search-row label{display:flex;height:36px;flex:1;align-items:center;gap:8px;border-radius:7px;background:#f3f4f5;padding:0 10px;color:#92959b}.tag-search-row input{width:100%;border:0;outline:0;background:transparent;font-size:13px}.tag-search-row>button{display:flex;align-items:center;gap:6px;border:1px solid #d7d9dd;border-radius:7px;background:#fff;padding:0 12px;font-size:13px;cursor:pointer}.custom-tag-row{display:flex;gap:8px;padding:0 24px 8px}.custom-tag-row input{height:36px}.custom-tag-row button{border:0;border-radius:7px;background:#171717;padding:0 16px;color:#fff;cursor:pointer}.tag-groups{max-height:350px;overflow:auto;padding:8px 24px 4px}.tag-group{display:grid;grid-template-columns:90px 1fr;align-items:start;padding:12px 0}.tag-group>strong{padding-top:7px;font-size:13px}.tag-group>div{display:flex;flex-wrap:wrap;gap:8px}.tag-group button{display:flex;height:32px;align-items:center;gap:4px;border:1px solid transparent;border-radius:6px;background:#f0f1f2;padding:0 11px;color:#444;cursor:pointer}.tag-group button.selected{border-color:#ffb49e;background:#fff2ed;color:#d74924}.tag-selection{display:flex;flex-wrap:wrap;gap:6px;border-top:1px solid #f0f1f3;padding:12px 24px}.tag-selection>span{display:flex;height:26px;align-items:center;gap:4px;border-radius:4px;background:#fff1ec;padding:0 5px 0 8px;color:#bd4526;font-size:11px}.tag-selection button{display:grid;width:18px;height:18px;place-items:center;border:0;background:transparent;color:inherit;cursor:pointer}.drawer-layer{z-index:85;place-items:stretch end;padding:0}.detail-drawer{display:flex;width:min(680px,100vw);height:100%;flex-direction:column;background:#fff;box-shadow:-20px 0 60px #0002}.detail-drawer header{min-height:76px}.detail-drawer header>div>span{color:#9a9da3;font-size:11px}.detail-drawer header h2{margin-top:4px}.detail-summary{display:grid;grid-template-columns:150px 1fr;gap:16px;border-bottom:1px solid #eceef1;padding:18px 24px}.detail-summary img{width:150px;aspect-ratio:16/10;border-radius:6px;object-fit:cover}.detail-summary>div{display:flex;min-width:0;flex-direction:column;gap:9px;color:#70747b;font-size:12px}.detail-summary>div>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.detail-summary>div>div{display:flex;flex-wrap:wrap;gap:5px}.detail-summary i{border-radius:3px;background:#f1f2f4;padding:3px 6px;font-size:10px;font-style:normal}.detail-scroll{overflow:auto;padding:6px 24px 28px}.detail-section h3{margin:20px 0 10px;font-size:14px}.detail-section dl{display:grid;grid-template-columns:1fr 1fr;margin:0;border-top:1px solid #eceef1;border-left:1px solid #eceef1}.detail-section dl>div{min-width:0;border-right:1px solid #eceef1;border-bottom:1px solid #eceef1;padding:10px 12px}.detail-section dt{display:flex;flex-wrap:wrap;align-items:center;gap:4px;color:#73767c;font-size:11px}.detail-section dt small{color:#9b7a40;font-size:10px;font-weight:400}.detail-section dd{margin:7px 0 0;color:#2f3236;font-size:12px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere}@media(max-width:1200px){.asset-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:760px){.asset-header{padding:16px 16px 0}.asset-header>.primary-button{padding:0 10px}.asset-tabs{max-width:calc(100vw - 32px);gap:18px;overflow-x:auto}.asset-tabs button{flex:0 0 auto}.asset-toolbar{padding:12px 16px}.search-box{width:auto;flex:1}.asset-toolbar select{display:none}.asset-grid{grid-template-columns:repeat(2,minmax(0,1fr));padding:4px 16px 20px}.form-grid{grid-template-columns:1fr}.form-field--full{grid-column:auto}.modal-layer{padding:12px}.detail-section dl{grid-template-columns:1fr}.detail-summary{grid-template-columns:100px 1fr}.detail-summary img{width:100px}.tag-group{grid-template-columns:1fr;gap:8px}}
.detail-section dl.relation-list{grid-template-columns:1fr}.detail-section dl.relation-list dd{color:#2563eb}.detail-section dl.timeline-list{grid-template-columns:1fr}.detail-section dl.timeline-list>div{background:#fbfcfd}.detail-tags{display:flex;flex-wrap:wrap;gap:7px;border:1px solid #eceef1;padding:12px}.detail-tags span{border-radius:4px;background:#f1f2f4;padding:5px 8px;color:#555a61;font-size:11px}

/* Restore the established content-center asset library layout. */
.asset-library{background:#fff}
.asset-header{align-items:flex-start;border-bottom:0;padding:18px 24px 0}
.asset-heading-copy h1{font-size:18px;line-height:24px}
.asset-heading-copy p{margin:5px 0 0;color:#999;font-size:12px}
.context-badge{margin-top:2px;border:1px solid #d8eef8;border-radius:4px;background:#f0faff;padding:3px 7px;color:#1687b8;font-size:11px;white-space:nowrap}
.asset-tabs{min-height:42px;margin:10px 24px 0;gap:24px;border-bottom:1px solid #f0f0f0;overflow-x:auto}
.asset-tabs button{height:42px;padding:0 2px;color:#858585;font-size:13px;white-space:nowrap}
.asset-tabs button.active{font-weight:650}
.asset-toolbar{margin:14px 24px 0;padding:0;gap:10px;flex-wrap:nowrap}
.search-box{width:min(360px,32vw);min-width:240px;height:34px;border-color:#dedede;border-radius:6px;padding:0 10px}
.search-box input{font-size:12.5px}
.asset-toolbar select{height:34px;border-color:#dedede;border-radius:6px;font-size:12.5px}
.view-switch{height:34px;margin-left:auto;border-color:#e1e1e1;border-radius:6px;padding:0}
.view-switch button{width:36px;height:32px;border-radius:5px}
.primary-button,.plain-button{height:34px;border-radius:6px;font-size:12.5px}
.result-bar{min-height:34px;padding:10px 24px 8px;color:#9a9a9a;font-size:12px}
.queue-message{margin:10px 24px 0}
.asset-grid{grid-template-columns:repeat(4,minmax(190px,1fr));grid-auto-rows:max-content;align-content:start;gap:18px;padding:0 24px 60px}
.asset-card{overflow:hidden;border-color:#ebebeb;border-radius:7px;box-shadow:none;transition:border-color .16s,box-shadow .16s,transform .16s}
.asset-card:hover{border-color:#d4d4d4;box-shadow:0 8px 22px rgba(22,22,22,.09);transform:translateY(-2px)}
.asset-card__preview{position:relative;overflow:hidden;aspect-ratio:16/10;background:#eef0f2}
.asset-card__preview::after{position:absolute;inset:auto 0 0;height:34%;background:linear-gradient(to top,rgba(0,0,0,.22),transparent);content:"";pointer-events:none}
.asset-card__preview img{display:block;width:100%;height:100%;aspect-ratio:auto;object-fit:cover}
.format-badge,.authorization-badge{position:absolute;z-index:2;top:9px;border-radius:4px;padding:3px 6px;font-size:10px;line-height:14px}
.format-badge{left:9px;background:rgba(20,20,20,.62);color:#fff}
.authorization-badge{right:9px;border:1px solid rgba(255,255,255,.7);background:rgba(255,255,255,.92);color:#666;box-shadow:0 1px 4px rgba(0,0,0,.08)}
.play-button{position:absolute;z-index:2;inset:50% auto auto 50%;display:grid;width:34px;height:34px;place-items:center;border-radius:50%;background:rgba(0,0,0,.42);color:#fff;transform:translate(-50%,-50%);backdrop-filter:blur(4px)}
.asset-card__body{padding:10px 12px 12px}
.asset-card__body>strong{font-size:13px;font-weight:600;color:#242424}
.asset-card__meta{margin-top:5px;color:#999;font-size:11px}
.asset-card__tags{margin-top:7px;gap:5px}
.asset-card__tags span{background:#f3f4f5;color:#727272}
.asset-card__tags .ai-tag{background:#eafaf4;color:#198765}
.status-chip{flex:0 0 auto}
.authorization-chip{display:inline-flex;height:22px;align-items:center;border-radius:4px;background:#f1f2f4;padding:0 7px;color:#60646b;font-size:11px;font-style:normal;white-space:nowrap}
.authorization-授权生效中{color:#2d7c4b!important}
.authorization-永久授权{color:#1475a5!important}
.authorization-即将到期{color:#a76700!important}
.authorization-授权已过期{color:#c94747!important}
.authorization-无需授权{color:#73767c!important}
.asset-table-wrap{border-top:0;padding:0 24px 48px}
.asset-table{min-width:1480px;border:1px solid #e8e8e8;border-radius:7px;overflow:hidden}
.asset-table__head,.asset-row{grid-template-columns:minmax(250px,1.5fr) 80px 130px 100px 150px 110px 120px 100px 150px 150px;padding:0 16px}
.asset-table__head{height:42px;background:#fafafa;color:#8a8a8a}
.asset-row{min-height:60px}
.list-thumb{display:grid!important;width:36px;height:36px;flex:0 0 36px;place-items:center;border-radius:5px;background:#eef5ff;color:#2492e8}
.detail-drawer{width:min(600px,100vw)}

@media (min-width:1500px){.asset-grid{grid-template-columns:repeat(5,minmax(190px,1fr))}}
@media (max-width:1180px){.asset-grid{grid-template-columns:repeat(3,minmax(190px,1fr))}}
@media (max-width:760px){.asset-header{padding:15px 16px 0}.asset-heading-copy p,.context-badge{display:none}.asset-tabs{margin-right:16px;margin-left:16px}.asset-toolbar{margin:12px 16px 0;flex-wrap:wrap}.search-box{order:-1;width:100%;min-width:0}.asset-toolbar select{display:block;flex:1;min-width:0}.view-switch{margin-left:0}.result-bar{padding-right:16px;padding-left:16px}.asset-grid{grid-template-columns:repeat(2,minmax(160px,1fr));gap:12px;padding-right:16px;padding-left:16px}.asset-table-wrap{padding-right:16px;padding-left:16px}}
@media (max-width:520px){.asset-grid{grid-template-columns:1fr}.view-switch{display:none}.asset-toolbar>.primary-button{margin-left:auto}}

/* Detail drawer follows the latest standalone asset prototype. */
.detail-drawer{width:min(520px,100vw);min-height:0}
.detail-drawer>header{min-height:58px;padding:10px 20px}
.detail-drawer>header>div{display:flex;min-width:0;flex:1;align-items:center;gap:10px}
.detail-drawer>header h2{overflow:hidden;flex:1;margin:0;font-size:15px;font-weight:600;text-overflow:ellipsis;white-space:nowrap}
.detail-drawer>header>div>span{flex:0 0 auto;color:#8a8f99;font-size:12px}
.detail-scroll{min-height:0;flex:1;overflow-y:scroll;scrollbar-gutter:stable;scrollbar-width:thin;scrollbar-color:#c7cbd1 transparent;padding:16px 14px 30px 20px}
.detail-scroll::-webkit-scrollbar{width:10px}
.detail-scroll::-webkit-scrollbar-track{background:transparent}
.detail-scroll::-webkit-scrollbar-thumb{border:3px solid transparent;border-radius:999px;background:#c7cbd1;background-clip:content-box}
.detail-scroll::-webkit-scrollbar-thumb:hover{background:#aeb4bc;background-clip:content-box}
.detail-preview{position:relative;display:grid;height:170px;place-items:center;overflow:hidden;margin-bottom:18px;border-radius:8px;background:#f1f3f5}
.detail-preview img{width:100%;height:100%;object-fit:cover}
.detail-play{position:absolute;display:grid;width:42px;height:42px;place-items:center;border-radius:50%;background:#111b;color:#fff}
.detail-section{margin-bottom:18px}
.detail-section h3{margin:0 0 8px;color:#8a8f99;font-size:12.5px;font-weight:500}
.detail-section dl{display:grid;grid-template-columns:116px minmax(0,1fr);gap:8px 12px;margin:0;border:0}
.detail-section dl>div{display:contents}
.detail-section dt{display:block;min-width:0;padding:2px 0;border:0;color:#8a8f99;font-size:12px;line-height:1.45}
.detail-section dt small{display:block;margin-top:2px;color:#9b7a40;font-size:10px}
.detail-section dd{min-width:0;margin:0;padding:2px 0;border:0;color:#1f2329;font-size:13px;line-height:1.65;white-space:pre-wrap;overflow-wrap:anywhere}
.detail-section dl.relation-list{grid-template-columns:116px minmax(0,1fr);gap:9px 12px;border:1px solid #eef0f3;border-radius:8px;background:#fafbfc;padding:12px 14px}
.detail-section dl.relation-list dd{color:#2563eb}
.detail-empty{margin:0;border:1px solid #eef0f3;border-radius:8px;background:#fafbfc;padding:14px;color:#9a9da3;font-size:12px}
.detail-long-value{max-height:132px;overflow-y:auto;border:1px solid #e5e7eb!important;border-radius:6px;background:#f8f9fb;padding:8px 10px!important;color:#374151!important;font-size:12.5px!important}
.detail-tags{display:flex;flex-wrap:wrap;align-items:center;gap:6px;border:0;padding:0}
.detail-tags small{color:#9b7a40;font-size:10px}
.detail-tags span{border-radius:6px;background:#f3f4f6;padding:3px 9px;color:#4b5563;font-size:12px}
.detail-actions{display:flex;justify-content:flex-start;border-top:1px solid #e5e7eb;padding:12px 20px}
.detail-actions .primary-button{flex:1}

@media (max-width:520px){.detail-section dl,.detail-section dl.relation-list{grid-template-columns:100px minmax(0,1fr)}.detail-preview{height:150px}}
</style>
