# Figma 全站样式对齐记录（2026-12-05）

## 范围

四个重点模块（天马智擎 / 知识中心 / 内容中心 / 设置）+ 其余页面（自动化 / 数据中心 / 任务文件 / 专家广场）+ 设置 insights 样式。

工作台页面见 `figma-workbench-system-entry-alignment.md`（上一轮已完成）。

## 设计基准

Figma 数据源 `QikoVw7ORpNM94sMgRpaCH`（761 画板，四大模块齐全），本地基准图 `.backups/2026-12-05-figma-workbench-align/figma-design-2979-18398.png`，工作台 DSL `dsl-figma-baseline.json`。

提取的 Figma 设计语言：
- 页面背景 `#F9FAFB`，白卡圆角 12 / 边框 `#EDEEF1`
- 侧栏选中态 `#EDEEF1`、行高 36、圆角 8
- 主文本 `#111111`、次要 `#666666`、弱化 `#999999`、占位 `#BEBEBE`
- 边框 `#EAEAEA`，悬浮 `#F7F7F9`，圆角 4/8/12/16

服务端转码本轮不可用（"等待转码槽位超过 60 秒"），故基于已取回的工作台基准做 Token 级对齐。

## 改动内容

### 1. Token 层（`production-shell.css`）
补齐 Figma 语义变量：`--figma-font-family`（PingFang SC 优先）、状态色（danger `#d92d20` / success `#0f9d58`）、悬浮色 `#f7f7f9`、控件高度 36/32。此前 `--figma-*` 缺少字体族与状态色，导致各页面硬编码。

### 2. 结构色与圆角（11 个 view / 组件 style 块）
- 字体族：散落的 `system-ui, -apple-system, ...` 长串 → `var(--figma-font-family)`，10 处
- 主文本：`#171717 / #14161a / #1f2329` → `#111111`，共 28 处
- 边框：`#e5e5e7 / #e6e8eb / #dfe2e6` → `#eaeaea`
- 圆角：`border-radius: 7px` → `8px`，34 处

涉及文件：SourceChatView、KnowledgeBaseView、VideoGenerationView、SettingsUsageView、SourceChatHome/Detail/Sidebar、KnowledgeSidebar/Table/Dialogs、SettingsSidebar、AutomationView、DashboardView、TaskFilesView、AgentSquareView。

### 3. 设置页 Tailwind 任意值（`SettingsManagementView.vue` / `AgentSettingsView.vue`）
43 处灰阶收敛：`border-[#e5e5e7]` → `border-[#eaeaea]`、`bg-[#f8f8f9]/[#fafafa]/[#f6f6f7]` → `bg-[#f9fafb]`、`bg-[#171717]` → `bg-[#111]`。黑底主按钮与品牌蓝保留。

### 4. 设置 insights 外链 CSS（3 个文件）
zinc 灰阶 → Figma 灰阶，141 处：`#18181b/#27272a` → `#111111`、`#71717a/#52525b` → `#666666`、`#a1a1aa` → `#999999`、`#dedfe2/#ececef` → `#eaeaea`、`#2563eb` → `#0066ff`。状态色（warning/danger soft）保留。

## 保留的评审新功能和用户需求

- 评审功能（`src/components/video-generation/review/`、`useAdoptionReview.ts`、`adoption-review.ts`、`server/adoption-reviews.ts`）整块未触碰。
- 52 个未提交的 M 文件（项目文件夹、产物多标签、案例库、BGM 库、提示词装配、内容中心新模块等）只改了 CSS 色值/字体/圆角，所有功能逻辑、template 结构、文案、数据均保留。
- 本轮只改样式表现层，未改任何 script / 测试断言。

## 验证

- 改动模块单测：143/143 通过（8 个测试文件）
- 工作台单测：17/17 通过
- typecheck：12 个错误均在既存评审功能文件（dingtalk-tree-picker / CaseTemplateDialogs / DingTalkDocumentImport），与本次改动无关
- 1920×1080 截图对比：四个模块像素差异 0.6%~3.4%，全部集中在文本/边框/字体渲染区域，布局未变化
- 差异图：`tmp/diff-settings.png`

## 备份

`D:/工作/portal/.backups/2026-12-05-figma-fullsite-align/`（15 个文件：改动前的 view / 组件 / 样式 / main.ts）
