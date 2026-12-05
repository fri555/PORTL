# Asset Library Detail Parity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make all five asset-library detail drawers expose the complete reference-prototype content structure and representative fields.

**Architecture:** Keep `ContentAsset.detailSections` as the rendering contract. Build category-specific detail-section factories in the mock module so the Vue component remains a generic renderer, then strengthen the existing view integration tests around section order and category-specific fields.

**Tech Stack:** Vue 3, TypeScript, Vitest, Vue Test Utils

**Spec:** `docs/superpowers/specs/2026-11-17-asset-library-detail-parity-design.md` and `docs/superpowers/specs/2026-11-17-asset-library-detail-fields.md`

## Global Constraints

- The reference source is `prototype/内容中心原型-仅资产库 (2).html`.
- Section order is generation source when applicable, related content, basic information, category properties, tags, authorization status.
- Related fields must not be duplicated in category properties.
- Preserve field-source labels and current drawer behavior.
- Every implemented field must map to the field dictionary's type, length, default, required status, and source constraint.

## Review Focus

- A non-AIGC item must not render an empty generation-source section.
- A category with no related object must still render a meaningful related-content state.
- Long transcript and prompt values must remain readable and preserve line breaks.
- Switching among all five tabs must open a category-correct detail drawer.
- Upload-created items must remain renderable even when they only contain upload information.

---

### Task 1: Lock detail parity with integration tests

**Files:**
- Modify: `frontend-mvp/src/views/__tests__/VideoGenerationView.spec.ts`

**Interfaces:**
- Consumes: rendered `ContentAsset.detailSections`
- Produces: assertions for complete section ordering and representative category fields

- [x] **Step 1: Add failing assertions for the default mirror-library asset**

  Assert the first mirror detail contains `关联内容`, `基础信息`, `镜头库属性`, `标签`, `授权状态`, plus `实现方式`, `口播文案（说话人·分段时间轴）`, `字幕文案（画面内嵌）`, `可复用标记`, and related script/material/video fields.

- [x] **Step 2: Add failing assertions for script, live clip, and image details**

  Switch tabs, open the first card, and assert each detail uses the shared structure plus its reference-specific representative fields.

- [x] **Step 3: Run the focused test and confirm it fails because sections/fields are missing**

  Run: `.\\node_modules\\.bin\\vitest.CMD run src/views/__tests__/VideoGenerationView.spec.ts`

### Task 2: Build complete category detail data

**Files:**
- Modify: `frontend-mvp/src/mock/content-assets.ts`

**Interfaces:**
- Consumes: `AssetDetailField`, `ContentAsset`
- Produces: category-specific `detailSections` arrays with the shared section contract

- [x] **Step 1: Add shared basic, tag, and authorization section helpers**

  Helpers accept explicit asset metadata and return `AssetDetailSection[]` data without changing the component contract. Field values and sources must follow the field dictionary.

- [x] **Step 2: Replace mirror details with full reference-aligned sections**

  Move script/material/video relationships into `关联内容`, add full basic information, and add all visible mirror attributes.

- [x] **Step 3: Replace script, live clip, and image supporting details**

  Populate their shared sections and full category properties using values from the reference HTML.

- [x] **Step 4: Keep video details compatible and normalize shared labels**

  Preserve existing video detail richness while ensuring shared ordering and naming remain consistent.

- [x] **Step 5: Run the focused test and confirm it passes**

  Run: `.\\node_modules\\.bin\\vitest.CMD run src/views/__tests__/VideoGenerationView.spec.ts`

### Task 3: Refine drawer readability and verify

**Files:**
- Modify: `frontend-mvp/src/components/video-generation/assets/AssetLibrary.vue`
- Test: `frontend-mvp/src/views/__tests__/VideoGenerationView.spec.ts`

**Interfaces:**
- Consumes: complete `detailSections`
- Produces: readable empty relations and long category-specific content

- [x] **Step 1: Add the minimum rendering treatment required by the new data**

  Preserve line breaks, distinguish empty relationships, and keep related content visually grouped without category-specific branches.

- [x] **Step 2: Run focused tests, typecheck, and production build**

  Run focused Vitest, `vue-tsc --noEmit`, and Vite build.

- [x] **Step 3: Run the full Vitest suite and report unrelated existing failures by scope**

- [x] **Step 4: Inspect all five detail drawers in the browser against the reference structure**

