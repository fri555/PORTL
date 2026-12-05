# 元素替换多版本与重试收尾 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 完成元素替换多版本体验：任务名显示 `V1/V2/V3`，列表按版本组折叠，重试生成完成后自动预览新版本，并按明确的 M3 规则自动调整参数且允许撤销。

**Architecture:** 版本号继续作为 `VideoTask.version` 的展示派生值，不写入基础任务名。重试生成沿用现有 localStorage 队列和 `tianma:video-task-completed` 事件，由视图层记录待返回的新版本 ID。参数建议使用纯函数生成一次性的设置快照，配置页应用后保留原值与撤销入口。

**Tech Stack:** Vue 3、TypeScript、Vue Router、Vitest、@vue/test-utils、Playwright CDP。

**Spec:** `docs/superpowers/specs/2026-11-29-element-replace-multiversion-retry-design.md`

## Global Constraints

- 本次仅覆盖 `element-replace`，不外推到其他视频能力。
- 首个版本显示 `V1`，重试依次显示 `V2 / V3 / V4`；`task.name` 始终保存基础名。
- 列表一个大任务一行；结果页右侧版本面板宽度保持 `210px`。
- 自动调整只发生在编辑重试入口，不影响新建任务；同一版本只应用一次规则。
- 用户已选择「自动应用 + 常驻提示」；横幅必须列出原值、新值、原因，并提供「撤销调整」。
- 服务端错误、超时、素材、鉴权、审核问题不自动改参数；不实现质量识别或尚未落地的三参数策略。
- 保留另一会话正在修改的 M1 评价、M3 提示词工程及其他未提交改动；每次编辑前重新读取目标区域。
- 不使用 `it.skip`，不弱化既有断言；Vitest CLI 选项必须放在文件参数之前。
- 不创建 git commit，除非用户后续明确要求。

## Review Focus

- 旧任务没有 `version` / `versionGroup` 时仍按 `V1` 展示，且不能改变存储名。
- 队列中已有其他任务、重试版本处于 `queued` 时，完成后仍应自动打开新版本；用户主动离开后不应被强行拉回。
- 重试版本失败或超时时进入失败态，不能误跳结果页。
- `Parameter.Invalid` 与 `Model.InvalidName` 同时出现时只应用优先级最高的失败规则，避免互相覆盖。
- 自动调整后用户手动改参数再撤销，应恢复到进入配置页时的完整设置快照，而不是仅恢复最后一个字段。

---

### Task 1: 版本号展示与列表折叠契约

**Files:**
- Modify: `frontend-mvp/src/composables/useVideoPrototype.ts`
- Modify: `frontend-mvp/src/composables/__tests__/useVideoPrototype.spec.ts`
- Modify: `frontend-mvp/src/components/video-generation/VideoTaskList.vue`
- Modify: `frontend-mvp/src/components/video-generation/__tests__/VideoTaskList.spec.ts`
- Modify: `frontend-mvp/src/views/VideoGenerationView.vue`
- Modify: `frontend-mvp/src/views/__tests__/VideoGenerationView.spec.ts`

**Interfaces:**
- Produces: `videoTaskDisplayName(task: Pick<VideoTask, 'name' | 'version'>): string`，返回 `${task.name} V${taskVersionNumber(task)}`。

- [ ] **Step 1: 在 `useVideoPrototype.spec.ts` 写展示名失败测试**

```ts
expect(videoTaskDisplayName({ name: '模特替换', version: 2 })).toBe('模特替换 V2')
expect(videoTaskDisplayName({ name: '模特替换' })).toBe('模特替换 V1')
expect(videoTaskDisplayName({ name: '模特替换', version: 4 })).toBe('模特替换 V4')
```

- [ ] **Step 2: 运行单测确认失败**

Run: `cd frontend-mvp && npx vitest run src/composables/__tests__/useVideoPrototype.spec.ts`
Expected: FAIL，`videoTaskDisplayName` 尚不存在。

- [ ] **Step 3: 实现展示名 helper**

在 `useVideoPrototype.ts` 导出 `videoTaskDisplayName`，复用 `taskVersionNumber`；不修改任务对象。

- [ ] **Step 4: 将列表与面包屑接入展示名**

- `VideoTaskList.vue` 仅对 `row.task.operator === 'element-replace'` 使用 `videoTaskDisplayName(row.task)`，其他能力仍显示原任务名。
- `VideoGenerationView.vue` 的元素替换结果/处理/失败态面包屑显示 `videoTaskDisplayName(currentTask)`；重试配置态显示 `initialTaskName V${retryVersion}`。
- 下载文件名、评价快照、存储任务名保持原逻辑。

- [ ] **Step 5: 重写列表多版本测试**

将 `VideoTaskList.spec.ts` 中 obsolete 的 `task-version` 测试替换为以下契约；版本组 fixture 的 `operator` 必须显式设为 `element-replace`，避免走其他能力的原名称分支：

```ts
expect(cards()).toHaveLength(2)
expect(cards()[0]!.get('[data-testid="task-version-count"]').text()).toBe('2 个版本')
expect(cards().map(card => card.get('.task-card__info strong').text())).toEqual(['模特替换 V2', '外套展示 V1'])
await cards()[0]!.get('button[title="删除"]').trigger('click')
expect(wrapper.get('[role="alertdialog"]').text()).toContain('其 2 个版本将一并删除')
await wrapper.get('[data-testid="confirm-delete"]').trigger('click')
expect(wrapper.emitted('removeGroup')).toEqual([[['v2', 'v1']]])
```

增加任一版本为 `queued` / `processing` 时整组删除按钮禁用的测试。

- [ ] **Step 6: 更新视图测试并运行 Task 1 定向回归**

Run: `cd frontend-mvp && npx vitest run src/composables/__tests__/useVideoPrototype.spec.ts src/components/video-generation/__tests__/VideoTaskList.spec.ts src/views/__tests__/VideoGenerationView.spec.ts`
Expected: Task 1 相关断言通过；若仍有 Task 2 的旧重试测试失败，记录并在 Task 2 修复。

### Task 2: 重试生成完成自动返回新版本结果页

**Files:**
- Modify: `frontend-mvp/src/views/VideoGenerationView.vue`
- Modify: `frontend-mvp/src/views/__tests__/VideoGenerationView.spec.ts`

**Interfaces:**
- Consumes: `retrySourceTask`、`nextTaskVersion`、`taskVersionGroup`、`setView`。
- Produces: 组件内 `pendingRetryResultId = ref<string | null>(null)`，仅保存本次重试生成的新版本 ID。

- [ ] **Step 1: 写排队重试自动返回失败测试**

构造同版本组已有 `processing` 任务，使新重试版本入队后保持 `queued`；提交配置后断言路由先进入 `processing`，随后用 `vi.advanceTimersByTime` / 队列完成事件推进到 `completed`，断言：

```ts
expect(router.currentRoute.value.query.view).toBe('result')
expect(router.currentRoute.value.query.id).toBe(newVersionId)
expect(wrapper.get('[data-testid="result-version-badge"]').text()).toBe('V2')
```

同时覆盖用户点击「返回任务列表」后完成任务不自动跳回。

- [ ] **Step 2: 运行测试确认失败**

Run: `cd frontend-mvp && npx vitest run src/views/__tests__/VideoGenerationView.spec.ts -t "retry"`
Expected: FAIL，排队中的重试完成仍停留在列表或处理态。

- [ ] **Step 3: 记录待返回版本并调整提交后的导航**

- 新增 `pendingRetryResultId`。
- `submit` 创建 `task.version` 后设置 `pendingRetryResultId.value = task.id`。
- 重试分支统一 `await setView('processing', task.id)`，无论当前是 `queued` 还是 `processing`；普通新建任务保持原行为。
- 在 `route.fullPath` watcher 中，当用户主动离开 `processing` 且不是系统完成的导航时清空 `pendingRetryResultId`。

- [ ] **Step 4: 监听队列完成与失败**

- 复用现有 `currentTask.status` watcher；当 `pendingRetryResultId === currentTask.id` 且状态为 `completed` 时清空 pending 并 `setView('result', id)`。
- 状态为 `failed` / `timeout` 时清空 pending 并 `setView('status', id)`，展示现有失败页和历史版本入口。
- 完成事件到达时先 `refresh()` 再判断，避免读取旧状态。

- [ ] **Step 5: 删除旧下拉框断言并运行 Task 2 回归**

将视图测试中的 `replacement-version-trigger`、`replacement-version-option`、`task-version` 全部改为 `result-version-badge`、`replacement-version-card`、`replacement-version-count`。

Run: `cd frontend-mvp && npx vitest run src/views/__tests__/VideoGenerationView.spec.ts`
Expected: 全部通过，且普通新建任务行为不变。

### Task 3: 可撤销的 M3 自动参数调整

**Files:**
- Create: `frontend-mvp/src/utils/elementReplacementRetry.ts`
- Create: `frontend-mvp/src/utils/__tests__/elementReplacementRetry.spec.ts`
- Modify: `frontend-mvp/src/types/element-replacement.ts`
- Modify: `frontend-mvp/src/composables/useElementReplacement.ts`
- Modify: `frontend-mvp/src/components/video-generation/element-replace/config/ElementReplacementConfig.vue`
- Modify: `frontend-mvp/src/components/video-generation/element-replace/config/__tests__/ElementReplacementConfig.spec.ts`
- Modify: `frontend-mvp/src/views/VideoGenerationView.vue`

**Interfaces:**
- Produces:
  - `ElementReplacementRetryChange { field: keyof ReplacementSettings; label: string; before: string; after: string }`
  - `ElementReplacementRetryPlan { settings: ReplacementSettings; changes: ElementReplacementRetryChange[]; reason: string }`
  - `planElementReplacementRetry(input: ElementReplacementInput, errorCode?: string): ElementReplacementRetryPlan`
- Config props add: `retryErrorCode?: string`。

- [ ] **Step 1: 写纯函数规则测试**

覆盖以下确定性契约：

```ts
expect(planElementReplacementRetry(personInputWithTwoGroups).settings).toMatchObject({
  model: 'seedance-2.5', ratio: 'adaptive', duration: -1,
})
expect(planElementReplacementRetry(input, 'Parameter.Invalid').settings.resolution).toBe('480p')
expect(planElementReplacementRetry(seedance25Input, 'Parameter.Invalid').settings).toMatchObject({
  ratio: 'adaptive', duration: -1,
})
expect(planElementReplacementRetry(input, 'Model.InvalidName').settings.model).toBe('seedance-2.0-mini')
expect(planElementReplacementRetry(productInputWithTwoGroups).changes).toEqual([])
expect(planElementReplacementRetry(input, 'Generation.Failed').changes).toEqual([])
expect(planElementReplacementRetry(input, 'Timeout').changes).toEqual([])
```

增加 `Model.InvalidName` 优先于多人物规则的测试，确保模型最终为 `seedance-2.0-mini`。

- [ ] **Step 2: 运行规则测试确认失败**

Run: `cd frontend-mvp && npx vitest run src/utils/__tests__/elementReplacementRetry.spec.ts`
Expected: FAIL，模块尚不存在。

- [ ] **Step 3: 实现规则纯函数与 Seedance 2.5 类型支持**

- 在 `ReplacementSettings.model` 增加 `'seedance-2.5'`。
- 在 `replacementModels` / `replacementModelLabels` 增加 `Seedance 2.5`。
- 规则优先级固定为：`Model.InvalidName` → `Parameter.Invalid` → 多人物推荐；一次只应用一类规则。
- `Parameter.Invalid` 将分辨率降至 `480p`；当前为 Seedance 2.5 时同时设置 `ratio='adaptive'`、`duration=-1`。
- 多人物规则仅当 `replacementType='person'`、有效替换组不少于 2 组、模型不是 2.5 时应用。
- 只返回真正发生变化的字段；无变化时 `changes=[]`、`reason=''`。

- [ ] **Step 4: 写配置页自动调整与撤销失败测试**

在 `ElementReplacementConfig.spec.ts` 中断言：

```ts
expect(wrapper.get('[data-testid="retry-adjustment-banner"]').text()).toContain('Seedance 2.5')
expect(wrapper.get('[data-testid="retry-adjustment-banner"]').text()).toContain('多人物场景')
expect(wrapper.get('[aria-label="视频模型"]').element.value).toBe('seedance-2.5')
await wrapper.get('[data-testid="undo-retry-adjustment"]').trigger('click')
expect(wrapper.get('[aria-label="视频模型"]').element.value).toBe('seedance-2.0')
```

增加新建任务不应用规则、服务端错误不应用规则、撤销后恢复全部设置快照的测试。

- [ ] **Step 5: 在配置页应用一次并渲染常驻横幅**

- 初始化时用 `createElementReplacementInput(props.initialData)` 保留 `retryOriginalSettings` 快照。
- 仅当 `props.retryVersion` 存在时调用 `planElementReplacementRetry(input, props.retryErrorCode)`，通过 `Object.assign(input.settings, plan.settings)` 应用一次。
- 在现有 `retry-banner` 后新增 `data-testid="retry-adjustment-banner"`，逐项显示 `label: before → after` 与原因；提供 `data-testid="undo-retry-adjustment"`。
- 撤销时恢复 `retryOriginalSettings`，横幅保留并显示「已撤销自动调整」。
- Seedance 2.5 选中时锁定比例为 `adaptive`；提交时 `duration=-1`，不能被源视频时长覆盖。

- [ ] **Step 6: 从视图传入上一版本失败码并运行 Task 3 回归**

`VideoGenerationView.vue` 给配置组件增加 `:retry-error-code="retrySourceTask?.remoteJob?.error?.code"`。

Run: `cd frontend-mvp && npx vitest run src/utils/__tests__/elementReplacementRetry.spec.ts src/components/video-generation/element-replace/config/__tests__/ElementReplacementConfig.spec.ts`
Expected: 全部通过，且不覆盖另一会话的提示词工程改动。

### Task 4: 版本面板交互与整体验证

**Files:**
- Modify: `frontend-mvp/src/components/video-generation/element-replace/result/__tests__/ElementReplacementResult.spec.ts`
- Modify: `.local/er-m2-e2e.mjs`

**Interfaces:**
- Consumes: 现有 `switchVersion` / `deleteVersion` emits、版本卡片 `data-testid`、队列完成事件。

- [ ] **Step 1: 补齐版本卡片交互测试**

新增以下测试：

- `queued` / `processing` 版本主按钮禁用，不能切换。
- 点击版本卡片 `⋯` 后显示下载与删除；已完成版本下载地址为当前版本结果视频。
- 多版本时删除出现二次确认；单版本不显示删除。
- 点击卡片外部或按 `Escape` 关闭菜单与确认。
- 当前版本删除由视图层切到剩余最新版本；最后版本删除返回列表。

- [ ] **Step 2: 运行结果页定向测试**

Run: `cd frontend-mvp && npx vitest run src/components/video-generation/element-replace/result/__tests__/ElementReplacementResult.spec.ts`
Expected: 全部通过，播放器选择器继续限定 `.comparison-card video`，避免版本缩略图干扰。

- [ ] **Step 3: 重写独立 CDP 端到端脚本**

- 使用新端口 `9341`，启动脚本自有 Chrome profile；连接后先校验 `/json/version` 属于本次实例，再写入 `localhost:5176` 的 `tianma-video-prototype-v1`。
- 不复用、不关闭 `Temp\atlas-e2e` profile；不修改 `tmp/shot-local.mjs`、`tmp/probe-*.mjs`、`tmp/cdp-profile`。
- 验证列表显示 `V1/V2` 且一个大任务一行；结果页可切换版本；重试配置页显示自动调整横幅；撤销恢复参数；再次应用后生成完成自动回到 `V2/V3` 结果页。
- 截图保存到 `.local/er-m2-shots/`，覆盖列表、自动调整横幅、新版本结果页。

- [ ] **Step 4: 运行定向 JSON 测试与基线比对**

Run: `cd frontend-mvp && npx vitest run --reporter=json --outputFile=../.local/er-m2-after.json src/composables/__tests__/useVideoPrototype.spec.ts src/utils/__tests__/elementReplacementRetry.spec.ts src/components/video-generation/__tests__/VideoTaskList.spec.ts src/components/video-generation/element-replace/config/__tests__/ElementReplacementConfig.spec.ts src/components/video-generation/element-replace/result/__tests__/ElementReplacementResult.spec.ts src/views/__tests__/VideoGenerationView.spec.ts`

随后运行 `node .local/er-m2-report.cjs`，并核对 JSON 中 `testResults.length` 等于 6。Expected: 0 failed；若另一会话文件仍有失败，逐项区分本次回归与并发改动，不修改无关断言。

- [ ] **Step 5: 运行类型检查并区分并发错误**

Run: `cd frontend-mvp && npx vue-tsc --noEmit`
Expected: 本次修改无类型错误；若仍出现另一会话的 `AdoptionRating`、`ViralReplicateDemo` 等错误，保留并明确报告，不用无关改动掩盖。

- [ ] **Step 6: 运行端到端验证**

Run: `node .local/er-m2-e2e.mjs`
Expected: 完整重试流程通过，三张关键截图生成，浏览器控制台无本次修改引入的错误。
