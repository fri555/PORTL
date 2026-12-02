<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowRight, Network, RotateCcw, Search, Shapes, Trash2 } from 'lucide-vue-next'

type InsightsMode = 'graph' | 'ontology'
interface DemoNode {
  id: string
  name: string
  type: string
  description: string
}
interface DemoRelation {
  id: string
  sourceId: string
  targetId: string
  label: string
}

const props = defineProps<{ mode: InsightsMode }>()

const graphNodes: DemoNode[] = [
  { id: 'graph-kb', name: '集团制度知识库', type: '知识库', description: '集团级制度与流程知识集合' },
  { id: 'graph-folder', name: '人事制度', type: '目录', description: '人事相关制度的本地演示目录' },
  { id: 'graph-doc', name: '考勤管理制度', type: '文档', description: '用于展示文档与目录关系的演示节点' },
  { id: 'graph-team', name: '人力资源中心', type: '组织', description: '知识内容归属的演示组织节点' },
]
const ontologyNodes: DemoNode[] = [
  { id: 'ontology-knowledge', name: '知识库', type: '实体类型', description: '承载知识目录与文档的顶层实体' },
  { id: 'ontology-folder', name: '目录', type: '实体类型', description: '用于组织知识内容的容器' },
  { id: 'ontology-document', name: '文档', type: '实体类型', description: '可被检索与引用的知识内容' },
  { id: 'ontology-department', name: '部门', type: '属性类型', description: '描述知识归属的组织属性' },
]
const graphRelations: DemoRelation[] = [
  { id: 'graph-rel-1', sourceId: 'graph-kb', targetId: 'graph-folder', label: '包含' },
  { id: 'graph-rel-2', sourceId: 'graph-folder', targetId: 'graph-doc', label: '包含' },
  { id: 'graph-rel-3', sourceId: 'graph-doc', targetId: 'graph-team', label: '归属' },
]
const ontologyRelations: DemoRelation[] = [
  { id: 'ontology-rel-1', sourceId: 'ontology-knowledge', targetId: 'ontology-folder', label: '包含' },
  { id: 'ontology-rel-2', sourceId: 'ontology-folder', targetId: 'ontology-document', label: '包含' },
  { id: 'ontology-rel-3', sourceId: 'ontology-document', targetId: 'ontology-department', label: '归属于' },
]

const query = ref('')
const selectedId = ref<string | null>(null)
const hasDemoData = ref(true)
const nodes = computed(() => props.mode === 'graph' ? graphNodes : ontologyNodes)
const relations = computed(() => props.mode === 'graph' ? graphRelations : ontologyRelations)
const title = computed(() => props.mode === 'graph' ? '全局图谱' : '本体管理')
const filteredNodes = computed(() => {
  const keyword = query.value.trim().toLocaleLowerCase()
  return nodes.value.filter(node => !keyword || [node.name, node.type, node.description].some(value => value.toLocaleLowerCase().includes(keyword)))
})
const activeNode = computed(() => filteredNodes.value.find(node => node.id === selectedId.value) ?? filteredNodes.value[0] ?? null)
const activeRelations = computed(() => activeNode.value
  ? relations.value.filter(relation => relation.sourceId === activeNode.value?.id || relation.targetId === activeNode.value?.id)
  : [])
const isEmpty = computed(() => !hasDemoData.value || filteredNodes.value.length === 0)
const emptyTitle = computed(() => !hasDemoData.value ? '暂无演示数据' : '无匹配的演示节点')
const emptyDescription = computed(() => !hasDemoData.value
  ? '可恢复内置的本地演示数据，查看节点与关系结构。'
  : '请调整搜索关键词，或清空搜索查看全部演示节点。')

watch(() => props.mode, () => {
  query.value = ''
  selectedId.value = null
  hasDemoData.value = true
})

function nodeName(id: string) {
  return nodes.value.find(node => node.id === id)?.name ?? id
}

function selectNode(id: string) {
  selectedId.value = id
}

function toggleDemoData() {
  hasDemoData.value = !hasDemoData.value
  if (hasDemoData.value) selectedId.value = null
}
</script>

<template>
  <section class="insights-panel" :data-mode="mode" data-testid="knowledge-insights-panel" :aria-label="title">
    <header class="insights-header">
      <div class="insights-title">
        <span class="insights-title-icon"><Network v-if="mode === 'graph'" :size="20" /><Shapes v-else :size="20" /></span>
        <div><h1>{{ title }}</h1><p>知识结构本地原型</p></div>
      </div>
      <span class="prototype-badge">原型演示</span>
    </header>

    <p class="prototype-note">
      {{ mode === 'graph'
        ? '当前仅展示本地演示数据，未调用线上接口；线上全局图谱页面无访问权限。'
        : '当前仅展示本地本体演示数据，未调用线上接口，不会修改线上本体。' }}
    </p>

    <div class="insights-toolbar">
      <label class="insights-search"><Search :size="15" /><input v-model="query" aria-label="搜索演示节点" placeholder="搜索节点名称或类型" /></label>
      <button type="button" class="demo-data-action" @click="toggleDemoData">
        <Trash2 v-if="hasDemoData" :size="14" /><RotateCcw v-else :size="14" />
        {{ hasDemoData ? '清空演示数据' : '恢复演示数据' }}
      </button>
    </div>

    <div v-if="isEmpty" class="insights-empty" data-testid="knowledge-insights-empty">
      <span class="insights-empty-icon"><Network :size="26" /></span>
      <strong>{{ emptyTitle }}</strong>
      <p>{{ emptyDescription }}</p>
      <button v-if="!hasDemoData" type="button" @click="toggleDemoData">恢复演示数据</button>
      <button v-else type="button" @click="query = ''">清空搜索</button>
    </div>

    <div v-else class="insights-workspace">
      <aside class="node-list" aria-label="演示节点列表">
        <div class="node-list-heading"><strong>节点列表</strong><span>{{ filteredNodes.length }} 个</span></div>
        <button
          v-for="node in filteredNodes"
          :key="node.id"
          type="button"
          class="node-item"
          :class="{ 'node-item--active': activeNode?.id === node.id }"
          :aria-pressed="activeNode?.id === node.id"
          @click="selectNode(node.id)"
        >
          <span class="node-item-icon"><Shapes :size="15" /></span>
          <span><strong>{{ node.name }}</strong><small>{{ node.type }}</small></span>
        </button>
      </aside>

      <section class="relation-panel" aria-label="演示关系列表">
        <div class="relation-heading">
          <div><span>当前节点</span><h2>{{ activeNode?.name }}</h2><p>{{ activeNode?.description }}</p></div>
          <span class="node-type">{{ activeNode?.type }}</span>
        </div>
        <div class="relation-list-heading"><strong>关系</strong><span>{{ activeRelations.length }} 条</span></div>
        <div v-if="activeRelations.length" class="relation-list">
          <article v-for="relation in activeRelations" :key="relation.id" class="relation-card">
            <span class="relation-node">{{ nodeName(relation.sourceId) }}</span>
            <span class="relation-label">{{ relation.label }}<ArrowRight :size="14" /></span>
            <span class="relation-node">{{ nodeName(relation.targetId) }}</span>
          </article>
        </div>
        <p v-else class="relation-empty">当前节点暂无演示关系</p>
      </section>
    </div>
  </section>
</template>

<style scoped>
.insights-panel{box-sizing:border-box;width:100%;min-width:0;min-height:0;flex:1;overflow:auto;padding:22px 0 48px;color:#20242a;font-family:system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif}.insights-header{display:flex;align-items:center;justify-content:space-between;gap:16px}.insights-title{display:flex;align-items:center;gap:12px}.insights-title-icon{display:grid;width:40px;height:40px;place-items:center;border-radius:10px;background:#eef4ff;color:#3567c8}.insights-title h1{margin:0;font-size:18px;font-weight:600}.insights-title p{margin:3px 0 0;color:#8a919b;font-size:11px}.prototype-badge{flex:0 0 auto;padding:3px 8px;border-radius:5px;color:#8a6d3b;background:#fff7e6;font-size:11px}.prototype-note{margin:16px 0 0;padding:10px 12px;border:1px solid #f3e4bf;border-radius:8px;color:#86672f;background:#fffbf2;font-size:12px;line-height:1.7}.insights-toolbar{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-top:20px}.insights-search{display:flex;width:min(340px,100%);height:34px;align-items:center;gap:8px;padding:0 10px;border:1px solid #dcdfe6;border-radius:8px;color:#9199a3;background:#fff}.insights-search:focus-within{border-color:#8eb2f2;box-shadow:0 0 0 2px rgba(37,99,235,.1)}.insights-search input{min-width:0;flex:1;border:0;outline:0;color:#333;background:transparent;font:12px inherit}.demo-data-action{display:inline-flex;flex:0 0 auto;align-items:center;gap:6px;border:0;background:transparent;color:#7b8490;font-size:12px;cursor:pointer}.demo-data-action:hover{color:#c43d48}.insights-workspace{display:grid;grid-template-columns:260px minmax(0,1fr);gap:18px;margin-top:18px}.node-list,.relation-panel{border:1px solid #e7e9ed;border-radius:10px;background:#fff}.node-list{padding:10px}.node-list-heading,.relation-list-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:4px 6px 10px;color:#858d98;font-size:11px}.node-list-heading strong,.relation-list-heading strong{color:#4b5563;font-size:12px;font-weight:500}.node-item{display:flex;width:100%;align-items:center;gap:9px;padding:9px 8px;border:0;border-radius:8px;background:transparent;text-align:left;cursor:pointer}.node-item:hover,.node-item--active{background:#f3f6fb}.node-item-icon{display:grid;width:28px;height:28px;flex:0 0 28px;place-items:center;border-radius:7px;color:#6f7f99;background:#eef1f6}.node-item--active .node-item-icon{color:#3567c8;background:#e5efff}.node-item strong,.node-item small{display:block}.node-item strong{color:#303641;font-size:12px;font-weight:500}.node-item small{margin-top:2px;color:#9aa1aa;font-size:10px}.relation-panel{min-height:320px;padding:18px}.relation-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding-bottom:16px;border-bottom:1px solid #eef0f3}.relation-heading span{color:#9299a3;font-size:11px}.relation-heading h2{margin:5px 0 0;font-size:16px;font-weight:600}.relation-heading p{margin:6px 0 0;color:#7c8490;font-size:12px;line-height:1.6}.relation-heading .node-type{padding:2px 7px;border-radius:5px;color:#58719c;background:#eef4ff}.relation-list-heading{margin-top:16px;padding:0 0 8px}.relation-list{display:flex;flex-direction:column;gap:8px}.relation-card{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:10px;padding:12px;border:1px solid #eceef2;border-radius:8px;background:#fafbfc}.relation-node{overflow:hidden;color:#3d4652;font-size:12px;text-overflow:ellipsis;white-space:nowrap}.relation-node:last-child{text-align:right}.relation-label{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:999px;color:#5c6f8f;background:#edf2fa;font-size:10px;white-space:nowrap}.relation-empty{margin:28px 0;color:#9aa1aa;font-size:12px;text-align:center}.insights-empty{display:flex;min-height:300px;align-items:center;justify-content:center;flex-direction:column;margin-top:18px;border:1px dashed #dfe3e9;border-radius:10px;background:#fafbfc;text-align:center}.insights-empty-icon{display:grid;width:52px;height:52px;place-items:center;border-radius:14px;color:#9aa7ba;background:#eef1f6}.insights-empty strong{margin-top:14px;color:#4b5563;font-size:14px;font-weight:500}.insights-empty p{margin:7px 0 16px;color:#9299a3;font-size:12px}.insights-empty button{padding:6px 12px;border:1px solid #dce1e8;border-radius:7px;color:#4b5563;background:#fff;font-size:12px;cursor:pointer}@media(max-width:760px){.insights-workspace{grid-template-columns:1fr}.node-list{max-height:230px;overflow:auto}.insights-toolbar{align-items:stretch;flex-direction:column}.insights-search{width:100%}.demo-data-action{align-self:flex-end}.relation-card{grid-template-columns:1fr;justify-items:start}.relation-node:last-child{text-align:left}.relation-label{transform:rotate(90deg)}}
</style>
