<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronRight, Download, Film, RotateCcw, Save, Sparkles, Trash2 } from 'lucide-vue-next'
import { ElMessage } from 'element-plus'
import AdoptionReviewBar from '@/components/video-generation/review/AdoptionReviewBar.vue'
import { demoReplacementVideo } from '@/mock/element-replacement'
import { recordAdoptionBehavior, type AdoptionTarget } from '@/composables/useAdoptionReview'

interface DemoVersion {
  id: string
  label: string
  completedAt: string
  videoUrl: string
  poster: string
  superResolved?: boolean
}
interface DemoShot {
  id: string
  shotNo: number
  duration: number
  prompt: string
  versions: DemoVersion[]
}

const taskId = 'viral-demo-20261126'
const taskName = '夏日连衣裙展示 · 爆款复刻'
const demoVideoUrl = demoReplacementVideo.url
const demoPoster = demoReplacementVideo.poster ?? ''
const shots = ref<DemoShot[]>([
  {
    id: 'shot-1', shotNo: 1, duration: 5, prompt: '模特从门店走出，镜头平稳跟随，自然光',
    versions: [
      { id: 'shot-1-v2', label: 'V2', completedAt: '11-26 15:42', videoUrl: demoVideoUrl, poster: demoPoster },
      { id: 'shot-1-v1', label: 'V1', completedAt: '11-26 15:36', videoUrl: demoVideoUrl, poster: demoPoster },
    ],
  },
  {
    id: 'shot-2', shotNo: 2, duration: 6, prompt: '镜头推近连衣裙面料与裙摆细节，手部轻抚面料',
    versions: [
      { id: 'shot-2-v2', label: 'V2', completedAt: '11-26 15:48', videoUrl: demoVideoUrl, poster: demoPoster },
      { id: 'shot-2-v1', label: 'V1', completedAt: '11-26 15:33', videoUrl: demoVideoUrl, poster: demoPoster, superResolved: true },
    ],
  },
  {
    id: 'shot-3', shotNo: 3, duration: 4, prompt: '模特转身回眸，街景背景虚化，暖色夕阳',
    versions: [
      { id: 'shot-3-v2', label: 'V2', completedAt: '11-26 15:52', videoUrl: demoVideoUrl, poster: demoPoster },
      { id: 'shot-3-v1', label: 'V1', completedAt: '11-26 15:39', videoUrl: demoVideoUrl, poster: demoPoster },
    ],
  },
])
const activeShotId = ref('shot-1')
const selectedVersionByShot = ref<Record<string, string>>({ 'shot-1': 'shot-1-v2', 'shot-2': 'shot-2-v2', 'shot-3': 'shot-3-v2' })
const savedToMaterial = ref<Record<string, boolean>>({})

const selectedShot = computed(() => shots.value.find(shot => shot.id === activeShotId.value) ?? shots.value[0]!)
const selectedVersion = computed(() => selectedShot.value.versions.find(version => version.id === selectedVersionByShot.value[selectedShot.value.id]) ?? selectedShot.value.versions[0]!)

function shotTarget(shot: DemoShot, version: DemoVersion): AdoptionTarget {
  return { capability: 'viral-replicate', taskId, shotId: shot.id, shotNo: shot.shotNo, versionId: version.id, versionLabel: version.label }
}
function snapshotFor(shot: DemoShot, version: DemoVersion): Record<string, unknown> {
  return {
    能力: '爆款复刻', 任务名称: taskName, 分镜: `分镜 ${shot.shotNo}（${shot.id}）`, 版本: `${version.label}（${version.id}）`,
    是否超分版本: version.superResolved ? '是' : '否', 生成模型: 'Seedance 2.0', 分辨率: '1080P', 画面比例: '9:16',
    生成模式: '多图参考', 分镜时长: `${shot.duration} 秒`, 分镜提示词: shot.prompt, 参考源视频: demoReplacementVideo.name,
  }
}
function selectShot(id: string) { activeShotId.value = id }
function selectVersion(id: string) {
  selectedVersionByShot.value = { ...selectedVersionByShot.value, [selectedShot.value.id]: id }
}
function triggerDownload(url: string, name: string) {
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
}
function requestDownload(version: DemoVersion, entry: string) {
  const target = shotTarget(selectedShot.value, version)
  recordAdoptionBehavior({ target, actionType: 'download', entry })
  triggerDownload(version.videoUrl, `${taskName}-分镜${selectedShot.value.shotNo}-${version.label}.mp4`)
}
function removeVersion(version: DemoVersion) {
  const shot = selectedShot.value
  if (shot.versions.length <= 1) { ElMessage.warning('每个分镜至少保留一个版本'); return }
  recordAdoptionBehavior({ target: shotTarget(shot, version), actionType: 'delete_version', entry: '版本记录' })
  shot.versions = shot.versions.filter(item => item.id !== version.id)
  if (selectedVersionByShot.value[shot.id] === version.id) {
    selectedVersionByShot.value = { ...selectedVersionByShot.value, [shot.id]: shot.versions[0]!.id }
  }
  ElMessage.success(`已删除 ${version.label}（原型演示）`)
}
function saveMaterial() {
  savedToMaterial.value = { ...savedToMaterial.value, [selectedVersion.value.id]: true }
  recordAdoptionBehavior({ target: shotTarget(selectedShot.value, selectedVersion.value), actionType: 'save_material', entry: '播放器' })
  ElMessage.success('已存为素材（原型演示）')
}
function regenerate(scope: 'current' | 'all') {
  recordAdoptionBehavior({ target: shotTarget(selectedShot.value, selectedVersion.value), actionType: 'regenerate', entry: scope === 'current' ? '生成当前分镜' : '生成全部分镜' })
  ElMessage.success(scope === 'current' ? '已提交当前分镜重新生成（原型演示）' : '已提交全部分镜重新生成（原型演示）')
}
function recordPlay() {
  recordAdoptionBehavior({ target: shotTarget(selectedShot.value, selectedVersion.value), actionType: 'play', entry: '播放器' })
}
function startRetry() { regenerate('current') }
</script>

<template>
  <section class="viral-demo">
    <header class="viral-demo__bar">
      <div class="viral-demo__crumb">
        <span>爆款复刻</span>
        <ChevronRight :size="12" />
        <strong>{{ taskName }}</strong>
        <span class="viral-demo__tag">原型演示数据</span>
        <span class="viral-demo__status">已完成</span>
      </div>
      <div class="viral-demo__bar-right">
        <span class="viral-demo__meta">3 个分镜 · 共 15 秒</span>
        <button type="button" class="vr-retry" data-testid="vr-retry" @click="startRetry"><RotateCcw :size="13" />编辑重试</button>
      </div>
    </header>

    <div class="viral-demo__layout">
      <aside class="shot-panel" aria-label="分镜列表">
        <header class="shot-panel__head"><strong>分镜</strong><span>{{ shots.length }} 个</span></header>
        <button
          v-for="shot in shots"
          :key="shot.id"
          type="button"
          class="shot-item"
          :class="{ 'shot-item--active': shot.id === activeShotId }"
          data-testid="vr-shot-item"
          @click="selectShot(shot.id)"
        >
          <span class="shot-item__thumb">
            <img :src="shot.versions[0]!.poster" :alt="`分镜 ${shot.shotNo} 预览`" />
            <b>V{{ shot.versions.length }}</b>
          </span>
          <span class="shot-item__meta">
            <strong>分镜 {{ shot.shotNo }}</strong>
            <span>{{ shot.duration }} 秒 · {{ shot.versions.length }} 个版本</span>
          </span>
        </button>
        <p class="shot-panel__note">原型演示：分镜与版本为本地数据</p>
      </aside>

      <div class="viral-demo__content">
        <div class="viral-demo__stage">
          <section class="player-card">
            <header class="player-card__head">
              <div class="player-card__title">
                <strong>生成结果</strong>
                <span class="chip">分镜 {{ selectedShot.shotNo }}</span>
                <span class="chip chip--dark">{{ selectedVersion.label }}</span>
                <span v-if="selectedVersion.superResolved" class="chip chip--green">超分</span>
              </div>
              <button type="button" class="vr-button vr-button--primary" data-testid="vr-player-download" @click="requestDownload(selectedVersion, '播放器')">
                <Download :size="13" />下载视频
              </button>
            </header>
            <div class="player-card__viewport">
              <video :key="selectedVersion.id" :src="selectedVersion.videoUrl" :poster="selectedVersion.poster" controls playsinline preload="metadata" data-testid="vr-player-video" aria-label="分镜结果播放器" @play="recordPlay" />
            </div>
            <AdoptionReviewBar
              capability="viral-replicate"
              :task-id="taskId"
              :shot-id="selectedShot.id"
              :shot-no="selectedShot.shotNo"
              :version-id="selectedVersion.id"
              :version-label="selectedVersion.label"
              :video-url="selectedVersion.videoUrl"
              :config-snapshot="snapshotFor(selectedShot, selectedVersion)"
            />
          </section>

          <aside class="version-panel" aria-label="版本记录">
            <header class="version-panel__head"><strong>版本记录</strong><span>{{ selectedShot.versions.length }} 个</span></header>
            <div
              v-for="version in selectedShot.versions"
              :key="version.id"
              class="version-row"
              :class="{ 'version-row--active': version.id === selectedVersion.id }"
              data-testid="vr-version-item"
            >
              <button type="button" class="version-row__main" @click="selectVersion(version.id)">
                <span class="version-row__line">
                  <strong>{{ version.label }}</strong>
                  <span v-if="version.superResolved" class="chip chip--green">超分</span>
                </span>
                <time>{{ version.completedAt }} · 已完成</time>
              </button>
              <div class="version-row__actions">
                <button type="button" title="下载这个版本" data-testid="vr-version-download" @click="requestDownload(version, '版本记录')"><Download :size="13" /></button>
                <button type="button" title="删除这个版本" data-testid="vr-version-delete" @click="removeVersion(version)"><Trash2 :size="13" /></button>
              </div>
            </div>
            <button type="button" class="version-panel__super" @click="regenerate('current')"><Sparkles :size="13" /> 超分当前版本</button>
          </aside>
        </div>

        <section class="param-card">
          <header><strong>生成参数</strong><span>按当前分镜展示</span></header>
          <dl>
            <div><dt>生成模型</dt><dd>Seedance 2.0</dd></div>
            <div><dt>分辨率</dt><dd>1080P</dd></div>
            <div><dt>画面比例</dt><dd>9:16</dd></div>
            <div><dt>生成模式</dt><dd>多图参考</dd></div>
            <div><dt>分镜时长</dt><dd>{{ selectedShot.duration }} 秒</dd></div>
            <div class="param-card__wide"><dt>分镜提示词</dt><dd>{{ selectedShot.prompt }}</dd></div>
          </dl>
        </section>

        <div class="viral-demo__actions">
          <button type="button" class="vr-button" data-testid="vr-save-material" @click="saveMaterial">
            <Save :size="13" />{{ savedToMaterial[selectedVersion.id] ? '已存为素材' : '存为素材' }}
          </button>
          <div>
            <button type="button" class="vr-button" data-testid="vr-regenerate-current" @click="regenerate('current')"><RotateCcw :size="13" />生成当前分镜</button>
            <button type="button" class="vr-button vr-button--primary" data-testid="vr-regenerate-all" @click="regenerate('all')"><Film :size="13" />生成全部分镜</button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.viral-demo { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.viral-demo__bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; height: 56px; min-height: 56px; padding: 0 24px; border-bottom: 1px solid #eef0f3; }
.viral-demo__crumb { display: flex; align-items: center; gap: 8px; min-width: 0; font-size: 13px; color: #999; }
.viral-demo__crumb strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #111; font-weight: 500; }
.viral-demo__tag { padding: 2px 7px; border-radius: 4px; background: #fff7df; color: #a77b18; font-size: 11px; white-space: nowrap; }
.viral-demo__status { padding: 2px 6px; border-radius: 4px; background: #f2f6ff; color: #1677ff; font-size: 11px; white-space: nowrap; }
.viral-demo__meta { color: #999; font-size: 12px; white-space: nowrap; }
.viral-demo__bar-right { display: flex; align-items: center; gap: 12px; }
.vr-retry { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 14px; border: 1px solid #202020; border-radius: 6px; background: #202020; color: #fff; font-size: 12px; cursor: pointer; white-space: nowrap; }
.vr-retry:hover { background: #333; }
.viral-demo__layout { display: grid; grid-template-columns: 210px minmax(0, 1fr); gap: 16px; flex: 1; min-height: 0; padding: 16px 24px 20px; overflow: auto; }
.shot-panel { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.shot-panel__head { display: flex; align-items: center; justify-content: space-between; font-size: 13px; }
.shot-panel__head span { color: #999; font-size: 12px; }
.shot-item { display: flex; align-items: center; gap: 10px; padding: 8px; border: 1px solid #e6e9ed; border-radius: 10px; background: #fff; text-align: left; cursor: pointer; }
.shot-item:hover { border-color: #cbd2da; }
.shot-item--active { border-color: #202020; box-shadow: 0 0 0 1px #202020; }
.shot-item__thumb { position: relative; flex-shrink: 0; width: 42px; height: 56px; overflow: hidden; border-radius: 6px; background: #111; }
.shot-item__thumb img { display: block; width: 100%; height: 100%; object-fit: cover; }
.shot-item__thumb b { position: absolute; right: 3px; bottom: 3px; padding: 0 4px; border-radius: 3px; background: rgb(0 0 0 / 62%); color: #fff; font-size: 10px; line-height: 15px; font-weight: 400; }
.shot-item__meta { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.shot-item__meta strong { font-size: 13px; color: #111; font-weight: 500; }
.shot-item__meta span { color: #999; font-size: 11px; }
.shot-panel__note { margin: 4px 0 0; font-size: 11px; line-height: 1.5; color: #b0b4ba; }
.viral-demo__content { display: flex; flex-direction: column; gap: 14px; min-width: 0; }
.viral-demo__stage { display: grid; grid-template-columns: minmax(0, 1fr) 220px; gap: 14px; align-items: start; }
.player-card { display: flex; flex-direction: column; gap: 12px; min-width: 0; padding: 14px; border: 1px solid #e6e9ed; border-radius: 12px; background: #fff; }
.player-card__head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.player-card__title { display: flex; align-items: center; gap: 6px; min-width: 0; font-size: 13px; }
.player-card__title strong { font-size: 14px; font-weight: 500; }
.chip { padding: 1px 6px; border-radius: 4px; background: #f1f3f5; color: #666; font-size: 11px; line-height: 18px; white-space: nowrap; }
.chip--dark { background: #171717; color: #fff; }
.chip--green { background: #eaf6ec; color: #229558; }
.player-card__viewport { display: flex; justify-content: center; overflow: hidden; border-radius: 10px; background: #000; }
.player-card__viewport video { display: block; width: 100%; max-width: 380px; aspect-ratio: 3 / 4; object-fit: contain; background: #000; }
.version-panel { display: flex; flex-direction: column; gap: 8px; min-width: 0; padding: 12px; border: 1px solid #e6e9ed; border-radius: 12px; background: #fff; }
.version-panel__head { display: flex; align-items: center; justify-content: space-between; font-size: 13px; }
.version-panel__head span { color: #999; font-size: 12px; }
.version-row { display: flex; align-items: center; gap: 4px; border: 1px solid #e6e9ed; border-radius: 8px; background: #f8f9fb; }
.version-row--active { border-color: #202020; background: #fff; }
.version-row__main { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; padding: 8px 10px; border: 0; background: transparent; text-align: left; cursor: pointer; }
.version-row__line { display: flex; align-items: center; gap: 5px; font-size: 12px; color: #111; }
.version-row__main time { color: #999; font-size: 11px; }
.version-row__actions { display: flex; align-items: center; gap: 2px; padding-right: 4px; }
.version-row__actions button { display: grid; place-items: center; width: 26px; height: 26px; border: 0; border-radius: 6px; background: transparent; color: #8a8f96; cursor: pointer; }
.version-row__actions button:hover { background: #eef1f4; color: #202020; }
.version-panel__super { display: inline-flex; align-items: center; justify-content: center; gap: 5px; height: 30px; border: 1px dashed #d8dce1; border-radius: 8px; background: transparent; color: #666; font-size: 12px; cursor: pointer; }
.version-panel__super:hover { border-color: #b9bfc7; color: #202020; }
.param-card { padding: 14px; border: 1px solid #e6e9ed; border-radius: 12px; background: #fff; }
.param-card header { display: flex; align-items: baseline; gap: 8px; }
.param-card header strong { font-size: 14px; font-weight: 500; }
.param-card header span { color: #999; font-size: 12px; }
.param-card dl { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 20px; margin: 12px 0 0; }
.param-card dl > div { display: flex; flex-direction: column; gap: 2px; min-width: 0; font-size: 12px; }
.param-card dt { color: #999; }
.param-card dd { margin: 0; color: #222; }
.param-card__wide { grid-column: 1 / -1; }
.param-card__wide dd { color: #444; line-height: 1.6; }
.viral-demo__actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-bottom: 4px; }
.viral-demo__actions > div { display: flex; gap: 8px; }
.vr-button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 34px; padding: 0 14px; border: 1px solid #dfe2e6; border-radius: 8px; background: #fff; color: #333; font-size: 12px; cursor: pointer; white-space: nowrap; }
.vr-button:hover { background: #f7f7f8; }
.vr-button--primary { border-color: #202020; background: #202020; color: #fff; }
.vr-button--primary:hover { background: #333; }
@media (max-width: 1080px) {
  .viral-demo__stage { grid-template-columns: minmax(0, 1fr); }
  .version-panel { flex-direction: row; flex-wrap: wrap; align-items: center; }
  .version-panel__head { width: 100%; }
  .version-row { flex: 1 1 180px; }
  .version-panel__super { flex: 1 1 100%; }
  .param-card dl { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 820px) {
  .viral-demo__layout { grid-template-columns: minmax(0, 1fr); }
  .shot-panel { flex-direction: row; flex-wrap: wrap; }
  .shot-panel__head { width: 100%; }
  .shot-item { flex: 1 1 180px; }
  .shot-panel__note { width: 100%; }
  .viral-demo__bar { height: auto; padding: 10px 16px; flex-wrap: wrap; }
  .viral-demo__layout { padding: 12px 16px 16px; }
}
@media (max-width: 560px) {
  .param-card dl { grid-template-columns: minmax(0, 1fr); }
  .viral-demo__actions { flex-direction: column; align-items: stretch; }
  .viral-demo__actions > div { flex-direction: column; }
}
</style>
