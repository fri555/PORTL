# Audio Video Merge Prototype Implementation Plan

> **For Codex:** Execute this plan inline with TDD. Preserve unrelated workspace changes and do not commit mixed user work.

**Goal:** Add a complete audio/video merge prototype to the existing `frontend-mvp` capability workflow and narrow the PRD to this release's deltas.

**Architecture:** Register a new `audio-video-merge` operator in the shared capability model. Add focused configuration and result components while reusing the existing task list, processing state, task persistence, routing, and breadcrumb shell. Update the PRD and publish the verified delta document to the existing DingTalk node.

**Tech Stack:** Vue 3, TypeScript, Vue Router, Vitest, Vue Test Utils, DingTalk DWS.

**Spec:** `docs/superpowers/specs/2026-11-15-audio-video-merge-prototype-design.md`

---

### Task 1: Add the operator flow under test

**Files:**
- Modify: `frontend-mvp/src/views/__tests__/VideoGenerationView.spec.ts`
- Modify: `frontend-mvp/src/types/video-generation.ts`
- Modify: `frontend-mvp/src/mock/video-generation.ts`
- Modify: `frontend-mvp/src/views/VideoGenerationView.vue`
- Create: `frontend-mvp/src/components/video-generation/audio-video-merge/AudioVideoMergeConfig.vue`
- Create: `frontend-mvp/src/components/video-generation/audio-video-merge/AudioVideoMergeResult.vue`

1. Add a failing integration test for card → task list → config → validation → processing → result.
2. Run the focused test and confirm it fails because the operator does not exist.
3. Implement the operator, configuration UI, validation, demo asset selection, ordering, and result UI.
4. Run the focused test, typecheck, and relevant suite.

### Task 2: Narrow and synchronize the PRD

**Files:**
- Modify: `docs/需求文档/20261113-【PRD】内容中心优化1124（V0.3）-天马智擎项目.md`

1. Remove repeated historical field/process descriptions from M1.
2. Keep only new/changed asset library fields, behavior, AI recognition, review handoff, and minimal compatibility rules.
3. Keep M2 and M3 complete because they are new capabilities; add the audio/video merge prototype route and review coverage.
4. Validate PRD structure, convert to JSONML, publish to the existing DingTalk node, and read back the result.

## Review Focus

- The new operator must be reachable from the existing capability square and use shared task persistence.
- Validation must reject missing task name, missing video, missing audio, and out-of-range speed ratios.
- The PRD must not re-document unchanged historical content-center behavior.
