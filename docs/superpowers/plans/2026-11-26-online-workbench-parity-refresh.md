# Tianma Online Workbench Parity Refresh Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring the local `/chat` prototype materially closer to the logged-in Tianma Workbench production experience across shell, sidebar, conversation, dialogs, and responsive artifact layouts while preserving every local-only capability and behavior contract.

**Architecture:** Keep the existing Vue 3/Vite application and incrementally refine the current source-clone components. Treat production as the visual and interaction reference, while treating existing routes, events, storage keys, selectors, and local enhancements as immutable compatibility boundaries. Add focused component tests before each behavioral or structural adjustment, then verify with desktop and narrow visual captures.

**Tech Stack:** Vue 3, TypeScript, Vite 5, Vue Router, Pinia, Tailwind CSS, Element Plus, Reka UI, Lucide, Vitest, Vue Test Utils, Playwright/local browser capture.

**Spec:** `docs/superpowers/specs/2026-11-25-online-workbench-parity-refresh-design.md`

## Global Constraints

- Preserve all local-only features, including projects, project files, knowledge references, font management, product-code image workflows, task center, conversation automations, asset detail, media merge, element replacement, and expert marketplace flows.
- Preserve current route paths and query parameters, window event names, storage keys, fixture IDs, `data-testid` attributes, and ARIA contracts unless a test proves an intentional compatible extension.
- Do not introduce a global CSS reset, rewrite the application shell, migrate frameworks, or bulk-format unrelated files.
- The repository contains unrelated user changes. Touch only files named by a task, inspect every diff, and never stage or commit unrelated paths. If commits are made, stage only the task's explicit files.
- Existing full-suite failures are baseline debt. The acceptance bar is: all targeted tests pass, typecheck/build pass, and no new failures appear in directly affected suites.
- Production observation is read-only. Do not change account data, submit forms that create content, or alter online settings.

## Review Focus

1. At narrow widths, the artifact/project pane must never collapse into an unusable vertical sliver; it must remain readable, overlay cleanly, or hide behind an explicit control.
2. Route/query/state behavior and local enhancements must remain intact despite visual simplification.
3. Sidebar density may be reduced visually, but project/session actions, selection, creation dialogs, and contextual menus must still work.
4. Header refinements must preserve task-center access, navigation, avatar/menu behavior, and all existing window events.
5. New component tests and visual captures must demonstrate parity gains without increasing the known baseline failure set.

---

## Task 1: Record the Live Interaction and Visual Contract

**Files:**
- Create: `frontend-mvp/docs/research/aiwork-tianmagroup-com-6133b0f5/2026-11-26-live-parity-matrix.md`
- Modify: `docs/superpowers/plans/2026-11-26-online-workbench-parity-refresh.md`

- [ ] Open the authenticated production `/chat` page and capture the default home state at the available desktop viewport.
- [ ] Inspect header, sidebar, composer, recent/project sections, hover/focus states, and any non-destructive panel toggles.
- [ ] Inspect one existing conversation or safe read-only detail state if available; do not create, send, rename, delete, or publish content.
- [ ] Record exact dimensions, spacing, typography, colors, borders, responsive behavior, and interaction differences in the parity matrix.
- [ ] Rank findings as P0 geometry, P1 hierarchy, or P2 polish and map each item to the owning local component.
- [ ] Update later task notes if production evidence contradicts assumptions in this plan.
- [ ] Commit only the two documentation files if a clean scoped commit is appropriate:

  ```powershell
  git add -- docs/superpowers/plans/2026-11-26-online-workbench-parity-refresh.md frontend-mvp/docs/research/aiwork-tianmagroup-com-6133b0f5/2026-11-26-live-parity-matrix.md
  git commit -m "docs: capture tianma workbench parity contract"
  ```

  Expected: documentation-only commit with no application source changes.

## Task 2: Lock the Responsive Split-Pane Contract with Tests

**Files:**
- Modify: `frontend-mvp/src/views/SourceChatView.vue`
- Modify: `frontend-mvp/src/components/chat/source-clone/SourceChatDetail.vue`
- Modify if evidence requires: `frontend-mvp/src/components/chat/source-clone/ArtifactPanel.vue`
- Test: `frontend-mvp/src/views/__tests__/SourceChatFlows.spec.ts`
- Create: `frontend-mvp/src/views/__tests__/SourceChatResponsiveLayout.spec.ts`

- [ ] Read the current pane sizing logic, close/toggle paths, keyboard/ARIA contracts, and existing layout tests.
- [ ] Write a failing test asserting that a narrow viewport cannot render the artifact pane below its readable minimum width and that the close/toggle control remains reachable.
- [ ] Run the targeted test:

  ```powershell
  npm test -- src/views/__tests__/SourceChatResponsiveLayout.spec.ts src/views/__tests__/SourceChatFlows.spec.ts
  ```

  Expected: FAIL because the current pane can collapse into a sliver or lacks an explicit narrow-mode contract.
- [ ] Implement the smallest responsive geometry change: stable desktop split, minimum readable artifact width, and narrow overlay/drawer behavior or explicit hidden state based on the existing component architecture.
- [ ] Keep conversation scrolling, composer anchoring, artifact tab state, and current window events unchanged.
- [ ] Re-run the targeted test and the nearest existing artifact/chat-detail tests.
- [ ] Run typecheck:

  ```powershell
  npm run typecheck --offline
  ```

  Expected: PASS.
- [ ] Commit only the responsive layout files and tests if a clean scoped commit is appropriate:

  ```powershell
  git add -- frontend-mvp/src/views/SourceChatView.vue frontend-mvp/src/components/chat/source-clone/SourceChatDetail.vue frontend-mvp/src/components/chat/source-clone/ArtifactPanel.vue frontend-mvp/src/views/__tests__/SourceChatResponsiveLayout.spec.ts frontend-mvp/src/views/__tests__/SourceChatFlows.spec.ts
  git commit -m "fix: stabilize chat artifact layout"
  ```

## Task 3: Match Production Sidebar Hierarchy Without Removing Features

**Files:**
- Modify: `frontend-mvp/src/components/chat/source-clone/SourceChatSidebar.vue`
- Modify as evidence requires: `frontend-mvp/src/components/chat/source-clone/ProjectDetailPanel.vue`
- Test: nearest existing sidebar/project tests under `frontend-mvp/src/__tests__/`
- Create if needed: `frontend-mvp/src/__tests__/source-chat-sidebar-parity.test.ts`

- [ ] Inventory every sidebar action, menu item, project/session state, test selector, route transition, and emitted event before editing markup.
- [ ] Write failing tests for preserved actions and the new visual hierarchy: primary new-chat action, compact section labels, selected state, collapsible project/session groups, and contextual action reachability.
- [ ] Run the targeted sidebar tests and confirm the new hierarchy assertion fails while existing functional assertions establish the preservation baseline.
- [ ] Refine spacing, row height, icon weight, label contrast, section separation, overflow behavior, and selected/hover states to match production evidence.
- [ ] Keep all local-only projects, knowledge references, creation dialogs, menus, and session operations available; use progressive disclosure only for presentation.
- [ ] Re-run targeted sidebar/project tests and manually exercise representative actions locally.
- [ ] Commit only sidebar-related files/tests if a clean scoped commit is appropriate:

  ```powershell
  git add -- frontend-mvp/src/components/chat/source-clone/SourceChatSidebar.vue frontend-mvp/src/components/chat/source-clone/ProjectDetailPanel.vue frontend-mvp/src/__tests__/source-chat-sidebar-parity.test.ts
  git commit -m "style: align chat sidebar hierarchy"
  ```

## Task 4: Align the Global Header and Utility Controls

**Files:**
- Modify: `frontend-mvp/src/components/common/AppHeader.vue`
- Test: nearest existing header/navigation tests under `frontend-mvp/src/__tests__/`
- Create if needed: `frontend-mvp/src/__tests__/app-header-parity.test.ts`

- [ ] Record the current logo source, navigation routes, responsive menu, task-center trigger, avatar menu, selectors, and events.
- [ ] Write failing tests for the production-aligned identity structure and retained utility controls.
- [ ] Run the targeted header test and confirm the visual-structure assertion fails.
- [ ] Update header height, brand lockup, spacing, separators, nav emphasis, utility button chrome, and responsive behavior using existing assets where possible.
- [ ] Preserve every navigation route, task-center entry point, avatar/menu behavior, and event payload.
- [ ] Re-run the targeted header/navigation tests.
- [ ] Commit only header-related files/tests if a clean scoped commit is appropriate:

  ```powershell
  git add -- frontend-mvp/src/components/common/AppHeader.vue frontend-mvp/src/__tests__/app-header-parity.test.ts
  git commit -m "style: align workbench header"
  ```

## Task 5: Harmonize Chat Typography, Composer, Home, and Dialog Chrome

**Files:**
- Modify: `frontend-mvp/src/views/SourceChatView.vue`
- Modify: `frontend-mvp/src/components/chat/source-clone/SourceChatHome.vue`
- Modify as evidence requires: `frontend-mvp/src/components/chat/source-clone/QuickPromptPanel.vue`
- Modify dialog-owning chat components identified in Task 1, with `SourceChatSidebar.vue` preferred for locally scoped dialog styling
- Test: nearest home/composer/dialog tests under `frontend-mvp/src/__tests__/`
- Create if needed: `frontend-mvp/src/__tests__/source-chat-home-parity.test.ts`

- [ ] Write failing tests for the observed heading/composer structure and dialog accessibility, keeping current selectors and actions intact.
- [ ] Run the targeted home/composer/dialog tests and confirm the parity assertions fail.
- [ ] Apply the production typography scale, neutral palette, 8px spacing rhythm, card borders/radii, and restrained elevation within the chat shell.
- [ ] Align home hero/empty-state treatment with the current production source of truth while retaining all local prompt shortcuts and user-added entry points.
- [ ] Align composer height, padding, focus border, tool row, send control, and bottom anchoring without changing submission behavior.
- [ ] Refine dialog scrim, width, title rhythm, input spacing, footer alignment, focus-visible behavior, and escape/close behavior.
- [ ] Re-run targeted tests and manually validate keyboard focus and dialog dismissal.
- [ ] Commit only affected home/composer/dialog files/tests if a clean scoped commit is appropriate:

  ```powershell
  git add -- frontend-mvp/src/views/SourceChatView.vue frontend-mvp/src/components/chat/source-clone/SourceChatHome.vue frontend-mvp/src/components/chat/source-clone/QuickPromptPanel.vue frontend-mvp/src/components/chat/source-clone/SourceChatSidebar.vue frontend-mvp/src/__tests__/source-chat-home-parity.test.ts
  git commit -m "style: refine chat home and dialogs"
  ```

## Task 6: Verify Local-Only Capability Preservation

**Files:**
- Modify only if a regression is found: affected files under `frontend-mvp/src/`
- Test: existing suites covering source chat, task center, project files, knowledge references, automation, font/image/media/expert flows
- Create if needed: `frontend-mvp/src/__tests__/source-chat-enhancement-preservation.test.ts`

- [ ] Build a focused preservation test list from the inventory: task-center events, project/session navigation, project files, knowledge references, prompt submission, artifact toggles, and conversation automation state.
- [ ] Add a regression test only where an important behavior is not currently covered.
- [ ] Run the focused suites and compare with the recorded baseline; no affected-suite regression is acceptable.
- [ ] Manually exercise at least one path for each visible local-only entry point touched by the new layout.
- [ ] If a regression is found, write or retain a failing test before applying the smallest compatible fix.
- [ ] Commit only regression fixes/tests if a clean scoped commit is appropriate:

  ```powershell
  git add -- frontend-mvp/src
  git diff --cached --stat
  git commit -m "test: preserve workbench prototype extensions"
  ```

  Expected: before committing, the staged diff contains only explicitly reviewed preservation changes. If it contains unrelated files, unstage them and do not commit.

## Task 7: Visual QA and Final Regression Gate

**Files:**
- Create: `frontend-mvp/design-qa-assets/2026-11-26/` screenshots generated by the local visual workflow
- Modify: `frontend-mvp/design-qa.md`
- Modify: `frontend-mvp/docs/research/aiwork-tianmagroup-com-6133b0f5/2026-11-26-live-parity-matrix.md`

- [ ] Start the local application using the repository's existing command and capture `/chat` at 1440px desktop, 768px tablet, and 390px mobile widths.
- [ ] Capture at minimum: home, sidebar expanded, conversation with artifact pane, narrow artifact state, and one representative dialog.
- [ ] Compare each capture against production references and record residual differences with severity and rationale.
- [ ] Fix any P0 geometry issue or interaction break, adding a targeted regression test first.
- [ ] Run typecheck and production build:

  ```powershell
  npm run typecheck --offline
  npm run build --offline
  ```

  Expected: both PASS. Existing chunk-size warnings may remain, but no new compile or type errors are allowed.
- [ ] Run all directly affected Vitest suites; then run the full suite once and compare its failure count to the baseline of 26 failed files / 110 failed tests / 104 passed files / 1,203 passed tests.
- [ ] Inspect `git diff --check` and the final scoped diff for accidental formatting, selector removal, event renames, or unrelated changes.
- [ ] Update `frontend-mvp/design-qa.md` with the tested routes, viewport matrix, commands, pass/fail outcome, known baseline failures, and remaining low-severity differences.
- [ ] Commit only final QA artifacts/docs and any last scoped fixes if appropriate:

  ```powershell
  git add -- frontend-mvp/design-qa-assets/2026-11-26 frontend-mvp/design-qa.md frontend-mvp/docs/research/aiwork-tianmagroup-com-6133b0f5/2026-11-26-live-parity-matrix.md
  git commit -m "docs: record workbench parity verification"
  ```

