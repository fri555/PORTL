# 会话内自然语言创建自动化 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. 本次在当前会话实现，按执行技能要求使用只读独立审查，不提交 Git。

**Goal:** 用户在首页会话自然语言提出自动化要求，补齐并确认后创建，自动化页统一管理。

**Architecture:** 独立确认卡承接解析、校验、补齐和本地原型保存；复用按用户隔离的 prototypeChatStore，自动化页读取同一任务集合。SourceChatDetail 仅增加自动化消息分支，普通会话与执行中插话沿用原逻辑。

**Tech Stack:** Vue 3、TypeScript、Vue Router、Vitest、Vue Test Utils。

**Spec:** docs/需求文档/20261111-【PRD】天马智擎全局任务中心改造与体验优化V0.5.md 的 M7；用户已选择「自然语言创建并确认」。

## Global Constraints

- 仅实现评审原型，不启动真实调度、不发送通知。
- 创建必须显式确认；缺少内容、名称、执行对象或明确周期时间时不创建。
- 复用当前会话执行对象；按用户隔离持久化，不重复提交同一确认卡。
- PRD 原型说明只写新增交互，数据只保留四项核心配置。
- 不安装依赖、不改动无关文件、不提交或推送。

## Review Focus

- 模糊时间不得猜成默认执行时间。
- 取消、重新进入和重复点击不额外生成任务。
- 周期类型、星期、日期及时间不得解析为另一种计划。
- 会话初始消息与追问都能触发，普通问答不误创建。
- 存储失败时保留配置且不显示创建成功。

### Task 1: 创建确认与共享任务数据

**Files:** Create `frontend-mvp/src/utils/conversationAutomation.ts`、`frontend-mvp/src/components/chat/source-clone/ConversationAutomationCard.vue`、`frontend-mvp/src/components/chat/source-clone/__tests__/ConversationAutomation.spec.ts`。

**Interfaces:** `isAutomationRequest(text: string): boolean`；`parseAutomationSchedule(text: string): string` 返回明确可展示的规则或空；`listConversationAutomations(): ConversationAutomationTask[]`；组件 props 为 request、sessionId、requestKey、subjectId、subjectName，confirm/cancel 结束 pending。

- [x] 写失败测试：自然语言请求只展示草稿，确认后任务写入共享集合；缺失时间阻止创建，补齐后可创建。
- [x] 写失败测试：关闭不创建、重复确认不重复、存储异常不报成功；日/工作日/周/月规则及模糊时间不误解析。
- [x] 运行测试确认缺失功能导致失败。
- [x] 实现共享任务读写、严格时间识别及确认卡；复用既有蓝色按钮、白色内容区、细分割线。
- [x] 运行测试确认通过。

### Task 2: 会话与自动化页面联动

**Files:** Modify `SourceChatDetail.vue`、`AutomationView.vue`；扩展上述测试。

**Interfaces:** 会话按消息键展示确认卡；自动化页读取共享集合，并使用现有运行示例、权限与提醒配置。

- [x] 写失败测试：初始消息及追问触发卡片、缺失信息自然语言补齐、已创建任务在自动化页可定位且可运行示例。
- [x] 实现消息分支与自动化页任务清单，保持原普通会话和示例任务。
- [x] 运行相关测试、类型检查、构建及全量测试，既有失败与上一轮结果比对。
- [ ] 浏览器检查原型布局和创建到管理跳转，恢复原会话页面。自动审批拒绝连接器取得 localhost:5176 的页面访问权限，未绕过；等待用户明确授予该站点访问权限。

### Task 3: PRD 与钉钉同步

- [x] M7 明确自然语言发起、会话内补齐、确认创建，移除入口待确认项。
- [x] 转换 JSONML，校验七模块结构，保存线上版本，使用 revision 保护发布并回读核验。

## 执行记录（2026-11-13）

- 最终确认卡、会话补齐和自动化页联动共 38 项测试，加既有自动化 3 项，共 41 项通过。新增回归覆盖午夜、上午 12 点歧义、多日期不误判、最新卡片重入、失效对象、专家改名、存储失败及手动修正配置保留；均先观察失败再修复。
- 类型检查与生产构建通过；保留项目既有的大文件分包警告。
- 独立审查发现的五项问题及复核两项问题已修复。全量回归为 1024 项中 916 通过、108 既有失败，失败项与先前基线逐项一致，另有既有空测试文件错误。该轮包含新增 35 项测试；之后补充的歧义时间及改名 3 项测试已在最终 41 项相关测试中全部通过。
- 钉钉目标为 `7NkDwLng8ZMxdgP2Tp2pym51JKMEvZBY`。覆盖前保存恢复版本，以 revision 18 提交；回读 revision 20 正文一致，结构为 7 模块、44 表、11 图，无校验错误。
- 原型只本地保存配置，未接入真实模型、任务调度或通知服务。
- 证据：`tmp/conversation-automation-targeted.log`、`tmp/conversation-automation-build.log`、`tmp/conversation-automation-full-20261113.json`、`tmp/prd-v05-confirmed-automation-readback-20261113.jsonml`。
