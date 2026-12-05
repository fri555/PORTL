# Asset Library Feedback Refinement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 完成资产库卡片、列表和上传弹窗的两轮未完成评审批注。

**Architecture:** 在现有 `AssetLibrary.vue` 中调整展示字段、表单状态与提交校验，继续复用 `ContentAsset` 数据结构。通过 `VideoGenerationView.spec.ts` 从用户可见行为验证字段顺序、默认值、必填校验和上传结果。

**Tech Stack:** Vue 3、TypeScript、Vitest、Vue Test Utils

**Spec:** `docs/superpowers/specs/2026-11-17-asset-library-feedback-refinement-design.md`

## Global Constraints

- 不改变资产库整体视觉体系、路由、搜索筛选和目录/标签流程。
- 素材描述去掉“选填”仅改变文案，不新增必填校验。
- 不提交 Git commit，除非用户明确要求。

## Review Focus

- 未填写关联货号时必须阻止提交，并给出可理解的错误提示。
- 打开上传弹窗时授权时长和可见范围必须使用确认的默认值。
- 重复打开上传弹窗时表单默认值必须被正确重置。
- 列表字段必须严格保持 10 列顺序，行数据与表头对应。
- 卡片不应再通过其他容器泄露素材描述文本。

---

### Task 1: 锁定展示与表单行为

**Files:**
- Modify: `frontend-mvp/src/views/__tests__/VideoGenerationView.spec.ts`
- Test: `frontend-mvp/src/views/__tests__/VideoGenerationView.spec.ts`

**Interfaces:**
- Consumes: `/video-gen/asset-library` 页面及 `AssetLibrary.vue` 的可访问标签、测试标识。
- Produces: 卡片、列表和上传表单的回归测试。

- [x] **Step 1: 写入失败测试**
  - 断言卡片不包含素材描述。
  - 断言列表表头为确认的 10 个字段。
  - 断言授权时长默认“永久有效”、可见范围默认“永久可见”。
  - 断言关联货号必填及指定 placeholder。
  - 断言素材描述标签不含“选填”。
- [x] **Step 2: 运行目标测试并确认因缺少新行为而失败**
  - Run: `pnpm vitest run src/views/__tests__/VideoGenerationView.spec.ts`
  - Expected: FAIL，失败点对应旧表头、旧卡片摘要或旧表单口径。

### Task 2: 最小实现评审批注

**Files:**
- Modify: `frontend-mvp/src/components/video-generation/assets/AssetLibrary.vue`
- Test: `frontend-mvp/src/views/__tests__/VideoGenerationView.spec.ts`

**Interfaces:**
- Consumes: `ContentAsset` 的现有列表字段和详情字段。
- Produces: 新的 10 列列表、精简卡片、更新后的上传表单与校验。

- [x] **Step 1: 更新展示与表单状态**
  - 删除卡片摘要节点和未使用的摘要函数/样式。
  - 用 10 列表头和对应行单元格替换旧列表。
  - 将表单字段更新为授权时长、可见范围和新默认值。
- [x] **Step 2: 更新提交校验与上传详情**
  - 将关联货号纳入必填校验。
  - 上传详情写入“授权时长”和“可见范围”，不再写入“引用素材”“可见保护期”。
- [x] **Step 3: 运行目标测试并确认通过**
  - Run: `pnpm vitest run src/views/__tests__/VideoGenerationView.spec.ts`
  - Expected: PASS。

### Task 3: 回归与浏览器验收

**Files:**
- Verify: `frontend-mvp/src/components/video-generation/assets/AssetLibrary.vue`
- Verify: `frontend-mvp/src/views/__tests__/VideoGenerationView.spec.ts`

**Interfaces:**
- Consumes: 完成后的资产库页面。
- Produces: 测试、类型、构建与浏览器检查证据。

- [x] **Step 1: 运行完整测试、类型检查和构建**
- [x] **Step 2: 在浏览器逐项检查卡片、列表与上传弹窗**
- [x] **Step 3: 运行 `git diff --check` 并汇总实际结果**
