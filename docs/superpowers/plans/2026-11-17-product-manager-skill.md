# Product Manager Skill Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 创建并验证一个“通用产品管理核心 + 天马智擎适配层”的端到端产品经理技能。

**Architecture:** 使用精简 `SKILL.md` 作为阶段路由器，把证据对齐、交付物契约、原型闭环和天马项目规则放入按需加载的参考文件。技能只编排现有专项技能并维护需求追踪和门禁，不复制它们的完整流程。

**Tech Stack:** Markdown、YAML、PowerShell、现有 Skill Creator 校验脚本、Codex 子代理行为测试

**Spec:** `docs/superpowers/specs/2026-11-17-product-manager-skill-design.md`

## Global Constraints

- 新技能创建在 `skills/product-manager/`，不修改已有技能。
- 不修改当前 PRD、原型或产品代码。
- 不把网络资料直接复制进技能；仅吸收经过验证的工作模式。
- 不把未知角色、权限、接口、数字或技术方案写成确认事实。
- 不执行钉钉覆盖、部署、发送或其他外部写入。
- 工作区已有大量用户改动，验证仅作用于新技能目录和隔离的测试场景。

## Review Focus

- 稀疏输入时是否仍会虚构完整 PRD 所需的细节。
- 历史 PRD、原型、代码和最新决定冲突时是否保留来源与适用范围。
- 原型是否同时对齐现有视觉、业务规则和可测试交互，而不是只画正常状态。
- 子技能路由是否最小充分，是否存在递归、重复或一次加载全部技能的问题。
- 发布、生产代码修改和外部写入是否都保留明确授权门禁。

---

### Task 1: 固化基线失败与技能接口

**Files:**
- Create: `docs/superpowers/specs/2026-11-17-product-manager-skill-design.md`
- Create: `docs/superpowers/plans/2026-11-17-product-manager-skill.md`

**Interfaces:**
- Consumes: 三个无总编排技能的压力场景输出、现有技能契约和仓库资料。
- Produces: 选定架构、门禁、证据优先级和可验证行为。

- [x] **Step 1: 运行无新技能的三个基线场景**
- [x] **Step 2: 记录真实失败与已有能力中表现良好的部分**
- [x] **Step 3: 写入设计规格和实施计划**

### Task 2: 创建技能入口与界面元数据

**Files:**
- Create: `skills/product-manager/SKILL.md`
- Create: `skills/product-manager/agents/openai.yaml`

**Interfaces:**
- Consumes: 设计规格中的阶段路由和门禁。
- Produces: 可被自动发现的 `product-manager` 技能入口及一致的 UI 描述。

- [x] **Step 1: 编写只描述触发条件的技能 description**
- [x] **Step 2: 编写精简阶段路由、核心原则和参考文件入口**
- [x] **Step 3: 创建与技能描述一致的 `agents/openai.yaml`**

### Task 3: 编写端到端工作流和证据追踪契约

**Files:**
- Create: `skills/product-manager/references/workflow.md`
- Create: `skills/product-manager/references/evidence-alignment.md`
- Create: `skills/product-manager/references/deliverables.md`
- Create: `skills/product-manager/references/field-definition.md`

**Interfaces:**
- Consumes: 已选方案、PRD 写作契约、机会树、红队和研发计划技能。
- Produces: 阶段输入输出、最小产物选择、来源优先级、追踪 ID 和变更账本规范。

- [x] **Step 1: 定义请求分型、成熟度和阶段转换**
- [x] **Step 2: 定义事实、决定、假设、建议和冲突的证据模型**
- [x] **Step 3: 定义需求—历史—原型—测试的追踪与交付物契约**
- [x] **Step 4: 定义页面字段、业务数据字段和用户操作的最小契约**

### Task 4: 编写原型闭环与天马适配层

**Files:**
- Create: `skills/product-manager/references/prototype-workflow.md`
- Create: `skills/product-manager/references/tianma-adapter.md`

**Interfaces:**
- Consumes: 当前 Vue/HTML 原型实践、项目 `CONTEXT.md`、历史 PRD 知识库和现有测试模式。
- Produces: 可点击原型的设计、实现、状态覆盖和视觉验证流程，以及天马项目的资料发现和冲突核验规则。

- [x] **Step 1: 定义有/无视觉目标时的原型路由**
- [x] **Step 2: 定义交互状态、契约测试、视觉 QA 和 PRD 回写要求**
- [x] **Step 3: 定义天马智擎资料定位、在线核验、术语和授权边界**

### Task 5: 结构校验与行为复测

**Files:**
- Verify: `skills/product-manager/`
- Modify if needed: `skills/product-manager/SKILL.md`
- Modify if needed: `skills/product-manager/references/*.md`

**Interfaces:**
- Consumes: 完成后的新技能和三个原始压力场景。
- Produces: 验证通过的技能、行为对照和已知限制。

- [x] **Step 1: 运行 Skill Creator 的 `quick_validate.py`**
- [x] **Step 2: 使用新技能复跑稀疏需求、来源冲突、范围压力和字段契约场景**
- [x] **Step 3: 比较基线，修正新出现的绕过理由或遗漏**
- [x] **Step 4: 检查链接、目录、词数、git diff 和未触碰的用户改动**

