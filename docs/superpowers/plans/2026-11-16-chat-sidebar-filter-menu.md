# Chat Sidebar Filter Menu Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the two persistent sidebar selects with one icon button and functional two-level filter menus.

**Architecture:** Keep the existing `modeFilter`, `timeFilter`, custom range, and computed filtering logic in `SourceChatSidebar.vue`. Replace only the filter controls with local menu state and accessible buttons; cover the behavior through the existing routed chat integration test.

**Tech Stack:** Vue 3, TypeScript, lucide-vue-next, Vitest, Vue Test Utils

**Spec:** `docs/superpowers/specs/2026-11-16-chat-sidebar-filter-menu-design.md`

## Global Constraints

- Preserve all existing filtering values and custom date behavior.
- Use the existing Lucide icon library.
- Do not change adjacent sidebar sections or routes.

## Review Focus

- Outside clicks close both menu levels without triggering a session action.
- Selecting a mode immediately changes visible sessions.
- Selecting a time range retains the existing range logic.
- Custom range still exposes the start/end inputs.
- The active icon state accurately reflects either filter being non-default.

---

### Task 1: Filter menu interaction

**Files:**
- Modify: `frontend-mvp/src/views/__tests__/SourceChatFlows.spec.ts`
- Modify: `frontend-mvp/src/components/chat/source-clone/SourceChatSidebar.vue`

**Interfaces:**
- Consumes: existing `modeFilter`, `timeFilter`, `filteredSessions`, and custom range state.
- Produces: `button[aria-label="筛选会话"]`, menu labels `会话筛选`, `选择会话模式`, and `选择时间范围`.

- [x] **Step 1: Write failing integration tests**

Assert that the icon opens the first-level menu, the mode submenu switches to 智能问数, the active state updates, and the time submenu opens the existing custom range controls.

- [x] **Step 2: Run the focused test and verify RED**

Run: `npm test -- src/views/__tests__/SourceChatFlows.spec.ts`

- [x] **Step 3: Implement the two-level filter menu**

Add local open/submenu state, accessible selection helpers, Lucide icons, the replacement template, and scoped positioning/active styles.

- [x] **Step 4: Run focused tests and production build**

Run: `npm test -- src/views/__tests__/SourceChatFlows.spec.ts`

Run: `npm run build`

- [x] **Step 5: Verify the rendered interaction**

At the existing local prototype URL, open both submenu branches, switch values, inspect responsive placement, and confirm no console errors.

