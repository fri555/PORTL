# 首页与知识中心日期查询 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. 延续当前工作区的原型增量修改，不提交、不推送。

**Goal:** 补齐首页会话搜索和知识中心列表的日期筛选，并交付基础增删改查核查结果。

**Architecture:** 复用既有 dateRange 口径和蓝白列表样式，用公共 DateRangeFilter 承接快捷范围、自定义日期校验及清空。筛选在各自真实列表集合上与关键词、分类组合；保留原查询入口和权限判断。

**Tech Stack:** Vue 3、TypeScript、Vitest、Vue Test Utils。

**Spec:** 用户本轮要求「集中在天马智擎首页还有知识中心，看下基础的增删改查逻辑是否完善；查询日期筛选需要补上」。现有 V0.5 PRD 格式和前文精简要求继续适用。

## Global Constraints

- 首页按消息时间；知识库按创建时间，文件按首次上传时间。时间口径已作为推荐发出，用户有新回复时优先采用。
- 沿用今日、近一周、近一月、更早、自定义起止日期。自定义两端均包含；无效或未填完整不得当成已应用。
- 仅补日期查询及直接影响它的数据、空态。其它 CRUD 问题先列事实与建议，不把核查请求扩大成未经确认的全面重构。
- PRD 界面只写新增交互，数据只写核心筛选字段；同步原 V0.5 钉钉文档。
- 沿用当前字体、蓝色 #1677ff、正文 #303846、次级 #707c8e、边框 #dce2ea、白色 #ffffff；筛选条左对齐，结果数右对齐，无新增装饰。

## Review Focus

- 自定义结束当天的晚间消息不遗漏。
- 未填完整、开始晚于结束和不存在的日期不能应用。
- 日期筛选必须涵盖历史区间，不能先截断最近消息再筛选。
- 文件编辑不得把首次上传时间改成编辑时间；新建、上传记录必须有可筛选的完整时间。
- 筛选不改变批量选择对象集合，空结果可以清空条件恢复。

### Task 1: 公共日期筛选与首页搜索

**Files:** 新建 `frontend-mvp/src/components/common/DateRangeFilter.vue`；修改 `ConversationSearchDialog.vue`；新增 `frontend-mvp/src/views/__tests__/HomeKnowledgeQuery.spec.ts`。

**Interfaces:** DateRangeFilter props 为 modelValue: QuickRange、range: CustomRange、label: string；emit update:modelValue、update:range。自定义点击应用后才更新条件。

- [x] 写失败测试并运行：消息日期与关键词组合、结束日包含、历史日期可查、无效区间不能应用、清空恢复。
- [x] 实现公共控件，搜索记录提供完整 timestamp；日期筛选后再分页。
- [x] 运行相关测试确认通过。

### Task 2: 知识中心列表

**Files:** 修改 `KnowledgeBaseView.vue`、`KnowledgeTable.vue`、`types/knowledge-source.ts`、`mock/knowledge-source.ts`；扩展上述测试。

**Interfaces:** SourceKnowledgeNode 新增可选 uploadedAt，旧记录回退 updatedAt；新增、上传记录填入完整时间，编辑只更新 updatedAt。filteredNodes 不改变 currentNodes 的原始树。

- [x] 写失败测试并运行：知识库创建时间、文件上传时间组合筛选，当前层级空结果提示，编辑不影响上传日期。
- [x] 增加列表筛选条；切换空间或目录时重置当前层级条件，保留原侧栏树搜索。
- [x] 运行相关测试、构建和全量回归；与上一轮失败基线对比。

### Task 3: 核查与文档

- [x] 整理源码证据，区分已实现、逻辑缺口、业务待确认，不把原型缺口表述成线上事实。
- [x] 在 V0.5 的 M5 中补充日期查询的新增交互和核心字段，生成 JsonML 并同步钉钉后回读。
- [x] 按执行技能进行一次独立只读审查，必要修正先补失败测试。

## 进度与核查记录

- Task 1/2：初始日期测试 9/9 RED（缺少日期入口及真实日历校验），实现后 9/9 GREEN；补充已应用范围提示测试 RED→GREEN，目前 `HomeKnowledgeQuery.spec.ts` 12/12 通过。类型检查与 `npm run build` 通过；全量回归运行中。
- 核查结果保存于 `docs/需求文档/20261113-天马智擎首页与知识中心基础操作核查.md`。M5 已按原章节增补日期查询，未为核查建议擅自扩充主 PRD。
- Ruling: 当前脏工作区保留原有变更，不创建提交；审查包明确列出本轮文件并对照 HEAD 的可归属改动 — 避免夹带用户已有工作 — 代价是本轮交付以工作区文件及验证日志定位，不以独立提交定位。
- 独立只读审查：`home_knowledge_final_review`，无 Critical/Minor，2 项 Important：全部时间未包含历史集合、未应用草稿切层级后控件未重置。`home-knowledge-query-history-red.log` 已复现两项（另含旧集成测试对应断言），现已按完整集合后分页与外部范围重置同步选择修正。
- Final: fixed 全部时间查询全集及未应用草稿切层级重置 — 对应 2 个新测试与既有搜索集成测试 RED→GREEN；`home-knowledge-query-targeted-final.log` 24/24 通过（13 个无关用例未选中）；最终构建含 vue-tsc 通过。无延期 Minor。
- Task 1/2: complete（未提交）；最终全量 `vitest run --maxWorkers=2 --minWorkers=1 --reporter=json --outputFile=../tmp/home-knowledge-query-full-final-20261113.json` 共 1043 项，935 通过、108 失败，并有 `v13-business-catalog.test.ts` 空测试集。与上一轮 1024 项基线逐断言名称比较，新增失败 0、原失败消失 0，空测试集相同；本轮 14 个查询测试及 9 个同步契约测试在全量中均通过。全量仍非绿色，未执行合并、推送或分支集成。
- Task 3: 钉钉目标 `7NkDwLng8ZMxdgP2Tp2pym51JKMEvZBY` 已保存覆盖前版本 20；携带 revision 20 写入后回读 revision 22。正文与本地源稿一致，目录 1、模块 7、表格 47、流程图 12，自动编号及单元格换行结构校验通过。
- Task 3: complete；全篇资料 audit 已运行，机器启发式结果不能等同语义冲突结论。本次按功能范围核对并在线验证知识中心原文，未发现需要覆盖用户新决定的历史规则；知识库全量覆盖仍未知。未清理计划或历史工作区文件，交付证据保留。
- Final: Ruling: 首页改名、删除持久化与搜索存储联动只交付核查结论 — 本轮明确实施日期查询，其余请求为核查 — 代价是这些已有原型缺口仍需单独修复。
- Final: Ruling: 其它入口同名、提交权限和上传冲突不在日期补丁中重构 — 保留已有业务边界并交付具体证据 — 代价是这些入口当前仍不能视为完整闭环。
- Final: Ruling: 生产接口、真实历史首次时间、全量 PRD 覆盖不作完成承诺 — 当前只验证原型，知识库同步存在失败 — 代价是生产联调及历史数据核验仍需后续完成。
- Final: Ruling: 视觉和原生日期控件暂以组件验证代替页面实测 — 浏览器 localhost 访问此前被审批拒绝，未获新授权 — 代价是无法声明浏览器视觉验收通过。

- 源码已确认：首页 `SourceChatView.saveRename` 只关闭弹窗；删除演示会话只在 sidebar.removedIds 中记忆，重入可能恢复；搜索使用独立示例集合，未联动新建/改名/删除。
- 知识中心 `query` 没有列表输入入口且未作用于 currentNodes；根列表空结果无提示；创建/重命名只校验非空，知识库和文件夹缺同级同名校验。文档已有单独同名校验。
- 保留既有行为：知识中心单项和批量删除确认、权限判断、被智能体引用时阻止删除、跨位置批量选择和部分失败回执。
- 浏览器访问沿用前轮被拒绝的状态，未取得 localhost:5176 访问授权，不绕过；本轮先做源码与组件验证。
