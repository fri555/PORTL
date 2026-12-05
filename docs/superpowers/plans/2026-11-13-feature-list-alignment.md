# Feature List Alignment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Align the review prototype and concise DingTalk PRD with the user's final 16-item M1–M7 feature list.

**Architecture:** Preserve the existing prototype features and change only observable gaps. Shared date logic owns the new yesterday range; SourceChatView owns temporary sidebar-selection suppression; conversationAutomation owns prompt persistence; AgentSettingsView owns the wider card layout. Publish a new concise local PRD and checkpoint-update the authorized DingTalk PRD.

**Tech Stack:** Vue 3, TypeScript, Vitest, Vue Test Utils, Tailwind utility classes, DingTalk DWS CLI.

**Spec:** `docs/superpowers/specs/2026-11-13-feature-list-alignment-design.md`

## Global Constraints

- Follow the final DingTalk feature list and M1–M7 labels; M7 task center is low priority and first-phase scope is product-file downloads.
- Describe only this iteration's new or changed logic in the PRD.
- Preserve the current dirty worktree and existing prototype behavior outside the listed deltas.
- No retry button is added to the global task center.
- Knowledge move permission checks remain fail-closed and require server-side final validation in production.

## Review Focus

- Yesterday must mean the previous local calendar day, not the previous 24 hours.
- Opening a search result must not highlight or reorder the left conversation list; direct sidebar clicks must still highlight.
- Long automation prompts must grow without escaping the configured maximum height and must persist after save.
- Ability-extension cards must remain usable on narrow screens and keep existing skill enable/publish constraints.
- PRD ordering and terminology must match the final source list, including M7's reduced priority and first-phase scope.

---

### Task 1: History search date and selection behavior

**Files:**
- Modify: `frontend-mvp/src/utils/dateRange.ts`
- Modify: `frontend-mvp/src/components/common/DateRangeFilter.vue`
- Modify: `frontend-mvp/src/views/SourceChatView.vue`
- Test: `frontend-mvp/src/views/__tests__/HomeKnowledgeQuery.spec.ts`
- Test: `frontend-mvp/src/views/__tests__/SourceChatFlows.spec.ts`

**Interfaces:**
- Produces: `QuickRange` value `yesterday`; `matchesRange` calendar-day behavior; search-navigation state that passes an empty `activeSessionId` only until the next direct sidebar navigation.

- [ ] Write failing tests for previous-calendar-day matching and search-result navigation without sidebar highlight.
- [ ] Run the focused tests and confirm the expected failures.
- [ ] Add the yesterday quick range and sidebar-selection suppression.
- [ ] Run the focused tests and confirm they pass.

### Task 2: Auto-growing editable automation prompt

**Files:**
- Modify: `frontend-mvp/src/utils/conversationAutomation.ts`
- Modify: `frontend-mvp/src/views/AutomationView.vue`
- Test: `frontend-mvp/src/components/chat/source-clone/__tests__/ConversationAutomation.spec.ts`

**Interfaces:**
- Produces: `updateConversationAutomationInstruction(id, instruction)` and an editor that grows between its minimum and maximum heights.

- [ ] Write failing tests for prompt persistence and height adjustment.
- [ ] Run the focused tests and confirm the expected failures.
- [ ] Implement the minimal persistence and editor behavior.
- [ ] Run the focused tests and confirm they pass.

### Task 3: Wider ability-extension card layout

**Files:**
- Modify: `frontend-mvp/src/components/settings/AgentSettingsView.vue`
- Test: `frontend-mvp/src/__tests__/expert-field-consistency.test.ts`

**Interfaces:**
- Produces: an ability-extension container up to 1100px wide and card grids for tools and skills without changing enable/publish rules.

- [ ] Write a failing rendering test for the wide ability step and skill card grid.
- [ ] Run the focused test and confirm the expected failure.
- [ ] Add the dynamic width and card-grid classes/test identifiers.
- [ ] Run the focused test and confirm it passes.

### Task 4: Concise reordered PRD

**Files:**
- Create: `docs/需求文档/20261113-【PRD】天马智擎本期功能优化V0.6.md`

**Interfaces:**
- Consumes: final feature-list document `ydxXB52LJq7yO92qc2E4BD1MWqjMp697`.
- Produces: M1–M7 incremental PRD with only changed logic, concise UI tables, core new fields, and explicit permission boundaries.

- [ ] Draft the PRD in final M1–M7 order.
- [ ] Run PRD format checks and the Tianma knowledge audit.
- [ ] Fix any internal order, terminology, or rule conflicts.

### Task 5: Verification and DingTalk synchronization

**Files:**
- Generate: `tmp/prd-v06-feature-list-alignment.jsonml`
- Generate: `tmp/prd-v06-feature-list-alignment-readback.jsonml`

**Interfaces:**
- Produces: verified prototype build/tests and an updated authorized PRD at node `7NkDwLng8ZMxdgP2Tp2pym51JKMEvZBY`.

- [ ] Run focused tests, then the full test suite and production build; report pre-existing failures separately.
- [ ] Review the changed screens in the running prototype.
- [ ] Convert and validate the PRD publishing artifact.
- [ ] Create a DingTalk checkpoint, update the PRD, and read it back.
- [ ] Compare local and online content structure before reporting completion.

