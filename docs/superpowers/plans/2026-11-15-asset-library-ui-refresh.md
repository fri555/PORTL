# Asset Library Frontend Integration Plan

**Goal:** 将资产库作为 `frontend-mvp` 内容中心的真实页面接入，并完成镜头库评审所需的列表、上传和详情原型。

**Tech Stack:** Vue 3、TypeScript、Vue Router、Vitest、lucide-vue-next

**Spec:** `docs/superpowers/specs/2026-11-15-asset-library-ui-refresh-design.md`

## Tasks

- [x] 在 `VideoGenerationView.vue` 侧边栏增加资产库入口和页面分支。
- [x] 建立资产类型、字段来源和原型数据模型。
- [x] 完成五个子库、默认镜头库、列表/卡片切换、搜索和审核状态筛选。
- [x] 完成视频格式校验、树型目录、分类多选标签、自定义标签和上传表单。
- [x] 上传后新增“审核中”记录并提示进入原内容中心审核队列，不提供审核操作。
- [x] 依据 `proto.html` 重排视频详情，并依据字段说明补齐字段来源和 AI 时间轴内容。
- [x] 添加视图集成、上传、审核队列和详情字段测试。
- [x] 在本地浏览器检查列表、详情、上传、目录树和标签弹窗。
