<script setup lang="ts">
/**
 * 字体包文件清单 —— 「一个字体包 = 一个文件夹」的可视化承载。
 *
 * 上传方式已从 zip 改为选择文件夹（input webkitdirectory），包内层级由 FontFileVariant.relativePath 表达；
 * 本组件把这批相对路径还原成可浏览的目录树：
 * - 文件区：当前层级的子目录（可点击进入）与字体文件（标注格式、大小、主文件）；
 * - 面包屑：位于文件清单下方，点击任一段可回到该层级 / 过滤该层文件；
 * 字体上传弹窗与详情抽屉共用同一份口径（同一组件、同一 relativePath），避免两处层级表达分叉。
 *
 * 独立 SFC 的另一个理由：AssetLibrary.vue 的 <style> 被 VideoGenerationView.spec.ts 以 ?raw 锁定，
 * 新增样式放在这里就不触碰那份 CSS 契约。
 */
import { computed, ref, watch } from 'vue'
import { ChevronRight, FileText, FolderClosed } from 'lucide-vue-next'
import type { FontFileVariant } from '@/types/content-asset'

const props = withDefaults(defineProps<{
  /** 字体包内全部文件（relativePath 表达包内层级，缺省回落 fileName） */
  variants: FontFileVariant[]
  /** 主文件路径（ttf>otf>woff>woff2 挑首），用于在清单里标注「主文件」 */
  primaryPath?: string
  /** 区块标题 */
  title?: string
  /** 空态文案 */
  emptyText?: string
}>(), {
  primaryPath: '',
  title: '字体包文件清单',
  emptyText: '未识别到 ttf/otf/woff/woff2 字体文件',
})

interface TreeNode {
  label: string
  path: string
  dirs: TreeNode[]
  files: FontFileVariant[]
}

function pathOf(variant: FontFileVariant): string {
  return variant.relativePath ?? variant.fileName
}

/** 由相对路径列表还原目录树；所有路径共享同一顶层文件夹时，该文件夹即字体包根节点。 */
const tree = computed<TreeNode>(() => {
  const root: TreeNode = { label: '字体包', path: '', dirs: [], files: [] }
  for (const variant of props.variants) {
    const segments = pathOf(variant).split('/').filter(Boolean)
    let node = root
    for (const segment of segments.slice(0, -1)) {
      const nextPath = node.path ? `${node.path}/${segment}` : segment
      let child = node.dirs.find((item) => item.label === segment)
      if (!child) {
        child = { label: segment, path: nextPath, dirs: [], files: [] }
        node.dirs.push(child)
      }
      node = child
    }
    node.files.push(variant)
  }
  // 单一顶层文件夹（webkitRelativePath 首段就是用户选的文件夹名）时以它作为包根，避免出现「字体包 / xxx / …」的多余层级
  if (root.dirs.length === 1 && root.files.length === 0) return root.dirs[0]!
  return root
})

/** 面包屑路径：数组末位即当前层级。 */
const trail = ref<TreeNode[]>([])

watch(tree, (node) => { trail.value = [node] }, { immediate: true })

const currentNode = computed<TreeNode>(() => trail.value[trail.value.length - 1] ?? tree.value)
const currentDirs = computed(() => currentNode.value.dirs)
const currentFiles = computed(() => currentNode.value.files)

/** 面包屑展示段：首段即字体包名，其余逐段展示子目录。 */
const crumbs = computed(() => trail.value.map((node, index) => ({ label: node.label, index })))

function countFiles(node: TreeNode): number {
  return node.files.length + node.dirs.reduce((sum, child) => sum + countFiles(child), 0)
}

const totalFileCount = computed(() => countFiles(tree.value))

function enterDir(dir: TreeNode) {
  trail.value = [...trail.value, dir]
}

function goToCrumb(index: number) {
  trail.value = trail.value.slice(0, index + 1)
}

function isPrimary(variant: FontFileVariant): boolean {
  if (!props.primaryPath) return false
  return pathOf(variant) === props.primaryPath
}

defineExpose({ totalFileCount })
</script>

<template>
  <div class="fp-block" data-testid="font-package-files">
    <div class="fp-head">
      <h4>{{ title }}</h4>
      <small>共 {{ totalFileCount }} 个字体文件</small>
    </div>

    <div v-if="variants.length === 0" class="fp-empty">{{ emptyText }}</div>
    <template v-else>
      <ul class="fp-list">
        <li v-for="dir in currentDirs" :key="dir.path" class="fp-row fp-row--dir">
          <button type="button" data-testid="font-package-dir" @click="enterDir(dir)">
            <FolderClosed :size="15" />
            <span class="fp-name">{{ dir.label }}/</span>
            <span class="fp-count">{{ countFiles(dir) }} 个文件</span>
            <ChevronRight :size="14" class="fp-enter" />
          </button>
        </li>
        <li v-for="variant in currentFiles" :key="pathOf(variant)" class="fp-row fp-row--file">
          <FileText :size="15" />
          <span class="fp-name" :title="pathOf(variant)">{{ variant.fileName }}</span>
          <span class="fp-format">{{ variant.format.toUpperCase() }}</span>
          <span class="fp-size">{{ variant.size || '—' }}</span>
          <span v-if="isPrimary(variant)" class="fp-primary" data-testid="font-package-primary">主文件</span>
        </li>
      </ul>

      <!-- 面包屑位于清单下方：点击任一段回到该层级 -->
      <nav class="fp-crumb" aria-label="字体包层级" data-testid="font-package-breadcrumb">
        <template v-for="(item, index) in crumbs" :key="`${item.label}-${index}`">
          <ChevronRight v-if="index > 0" :size="12" class="fp-crumb-sep" aria-hidden="true" />
          <button
            type="button"
            class="fp-crumb-item"
            :class="{ 'is-current': index === crumbs.length - 1 }"
            :disabled="index === crumbs.length - 1"
            data-testid="font-package-crumb"
            @click="goToCrumb(item.index)"
          >{{ item.label }}</button>
        </template>
      </nav>
    </template>
  </div>
</template>

<style scoped>
.fp-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
  border: 1px solid #f1f1f1;
  border-radius: 12px;
  background: #fbfbfb;
  padding: 14px 16px;
}
.fp-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.fp-head h4 { margin: 0; color: #111; font-size: 14px; font-weight: 600; line-height: 1.4; }
.fp-head small { color: #999; font-size: 12px; }
.fp-empty { color: #999; font-size: 12px; }
.fp-list { display: flex; max-height: 220px; flex-direction: column; gap: 4px; margin: 0; padding: 0; list-style: none; overflow: auto; }
.fp-row { display: flex; align-items: center; gap: 8px; border-radius: 8px; padding: 6px 8px; color: #111; font-size: 12px; }
.fp-row--file { display: grid; grid-template-columns: 18px minmax(0, 1fr) auto auto auto; }
.fp-row--dir { padding: 0; }
.fp-row--dir > button {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 8px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  padding: 6px 8px;
  color: #111;
  font: inherit;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}
.fp-row--dir > button:hover { background: #f1f1f1; }
.fp-row--dir > button:focus-visible { outline: 2px solid #111; outline-offset: 2px; }
.fp-name { min-width: 0; overflow: hidden; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.fp-count { color: #999; font-size: 11px; }
.fp-enter { margin-left: auto; color: #999; }
.fp-format { border-radius: 4px; background: #f1f2f4; padding: 1px 6px; color: #60646b; font-size: 10px; }
.fp-size { color: #999; font-size: 11px; }
.fp-primary { border-radius: 4px; background: #eef8f1; padding: 1px 6px; color: #2d7c4b; font-size: 10px; }
.fp-crumb { display: flex; align-items: center; flex-wrap: wrap; gap: 2px; border-top: 1px dashed #e5e5e5; padding-top: 8px; }
.fp-crumb-item {
  border: 0;
  border-radius: 6px;
  background: transparent;
  padding: 2px 7px;
  color: #60646b;
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}
.fp-crumb-item:hover:not(:disabled) { background: #f1f1f1; color: #111; }
.fp-crumb-item.is-current { color: #111; font-weight: 600; cursor: default; }
.fp-crumb-sep { color: #c9ccd1; }
</style>
