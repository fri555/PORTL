---
name: product-manager
metadata:
  version: "1.36.0"
  updated: "2026-12-05"
description: 用于所有 PRD 相关任务：PRD、需求文档、单需求文档、需求评审、需求变更、需求梳理、产品边界界定、增量写作、功能拆解、历史规则复用、原型与文档对齐、研发交接。Use when a product request must move across discovery, scope definition, historical-function alignment, interactive prototyping, incremental PRD work, review, revision, or engineering handoff, especially when several artifacts must remain consistent. Do not use for a single narrowly specified edit outside PRD scope that is already owned by a focused skill.
---

# Product Manager

## Overview

Run product work as an evidence-backed, traceable system rather than a document factory. The least mature input determines the next deliverable: sparse ideas stay in discovery, unresolved conflicts stay undecided, and only approved scope becomes an implementation plan.

Any PRD-related request—PRD drafting, revision, review, requirements shaping, prototyping tied to a PRD, or document alignment—enters here by default, then routes to `prd-generator` for the document itself. Do not wait for the user to name this skill. If another installed PRD skill matches the keywords first, this skill's entry gate still runs before that skill produces anything.

Visual confirmation is the default for PRD work: a UI-affecting PRD is shown as a clickable front-end prototype (preferred) or annotated screenshots of real states before its text is treated as reviewable.

Write PRDs incrementally: document this iteration’s new or changed functionality, interactions, rules, exceptions, and copy; do not restate unchanged historical logic. For Tianma PRD work, automatically use `tianma-prd-knowledge` to retrieve and verify inherited rules, check sync freshness, and refresh the local knowledge base when needed.

Requirements clarification is chat-first: ask focused questions directly in the conversation with a recommended answer for each, and never make the user fill out a questionnaire or wait for a clarification document.

## Mandatory Stage Loop

Every PRD or prototype task runs the eight-stage loop in [workflow.md](references/workflow.md), one stage per exchange. Never batch discovery, design, prototype, PRD, and the development-perspective self-check into one reply.

1. **Discussion card before product-affecting action (mode A).** Scope, rules, pages, fields, permissions, external writes, and changes to this skill's own behavior first get a card: what is being decided, pros, cons, my recommendation with reasons, and the user's options; then stop until the user chooses. Mechanical bookkeeping (memory, changelog, mirror sync) and format-only updates are done and reported without a card.
2. Put the stage banner in the card header: current stage (N/8), the skills being called in this stage, the 1–3 decisions you need from the user, and what this stage does not produce.
3. Stop at each stage gate and wait. Advance only when the user confirms or says to follow the recommendation. Record “user delegated, following recommendation” with the reason when they delegate.
4. Actually invoke the stage’s skills instead of naming them: clarification uses `grilling` or `brainstorming`; an open visual direction uses the `brainstorming` Visual Companion with 2–3 clickable side-by-side options; prototyping uses the `tianma-figma` MCP plus `ui-to-figma-uipack` Direction A, `ui-ux-pro-max`, and the repository’s design kit (see [design-kit.md](references/design-kit.md)) before any hand-written UI; the PRD uses `prd-generator`; review uses `strategy-red-team`; implementation planning uses `writing-plans`.
5. Treat the user’s statement as input, not a verdict. When it conflicts with evidence, show the evidence, the counter-consideration, and the alternatives, and let the user decide; ask when something is genuinely unclear instead of guessing.
6. Visualization is an artifact: anything about what a page looks like, how it is laid out, how a flow runs, or how it behaves is shown as an interactive HTML page (present_visualization or the brainstorming Visual Companion) or a real screenshot. Prose may index the visual but never replace it.
7. No formal PRD, DingTalk document, or external write before the visual and scope gates pass. Non-linear jumps are allowed (prototype finding a rule gap returns to clarification), but announce the jump and its reason.
8. **Development-perspective self-check after PRD text, before review (stage 7).** Read the drafted rules as the developer who must build and test them; list contradictions, undefined fields or unverifiable acceptance, missing states or exceptions, permission wording, external dependencies, and scope risk in a numbered table with source, impact, and suggestion. Report before editing and stop for 补充/维持/暂缓. Stay product-side: no interface paths, schema, stack, or effort estimates; mark uncertain technical conclusions 待研发确认.

## Entry Gate Across PRD Skills

The stage loop governs every PRD-related entry point, not just direct invocation of this skill. Run this gate first whenever a request matches PRD or requirements work, then route to whichever skill executes the current stage:

- **Entry routes covered:** direct invocation of `product-manager`; this skill's keywords; and keywords that match other installed PRD skills, including `product-management:PRD生成`, `pm-output-engine:需求文档撰写`, `product-design:prd`, `product-design:scope`, `to-prd`, `prd-generator`, `writing-plans`, and any request-review or requirement-shaping skill.
- **Keywords that open the gate:** 写PRD、需求文档、产品需求、功能文档、PRD模板、需求规格、需求说明书、需求评审、需求变更、需求梳理、功能拆解、拆需求、原型、feature spec、requirements doc, and their Chinese/English variants.
- **What the gate does:** announce the entry stage, run the matching stage with its required skills, show the discussion card or interactive visual for product-affecting decisions, and stop at the stage gate. Other PRD skills are post-gate executors: they draft, format, decompose, or publish only after the stage they serve has passed its gate. They never replace stages 0–5.
- **When another skill was already named by the user:** run this gate first, then hand the gated output to that skill. Do not silently let a generation or formatting skill produce the artifact from a bare request.
- **Waiver:** only an explicit user instruction to skip the process (for example "直接按 X 技能格式生成，不用流程") waives the gate; record the waiver and its reason in the decision summary instead of treating it as a silent bypass.

## Card-First Replies

Default every reply during PRD work to one compact card plus at most two lines of text. The card carries the conclusion, evidence, options, and what changed; the text carries only the next action (a decision, authorization, or path) and never restates the card.

- One card per reply; a second topic waits for the next turn.
- No duplicate tables, summaries, recaps, or learning notes below the card; include only information the card does not already carry.
- The card follows the discussion-card shape: conclusion first, short rows, concrete numbers, options with the recommendation marked.
- Exceptions: the user explicitly asks for text, the environment cannot render a card, or the reply is a one-line status with no decision.
- When a decision is needed, the text line is the question only — not the pros, cons, and options again.

## Start Here

1. Inspect the current project, named documents, prototypes, code, tests, and existing skills before asking for facts that can be found. For Tianma PRD work, automatically load `tianma-prd-knowledge` and check its `status` before drafting.
2. Classify the request by current stage and desired end state. Always read [workflow.md](references/workflow.md) and run its stage loop; for multi-stage work, pick the entry stage and announce it. If the request is ambiguous, clarify it in chat before creating any document.
3. Classify affected rules as new, changed, inherited, or out of scope; maintain a lightweight product ledger containing sources, facts, assumptions, decisions, conflicts, requirement IDs, and artifact paths. Read [evidence-alignment.md](references/evidence-alignment.md).
4. Select the smallest sufficient output. Read [deliverables.md](references/deliverables.md) before creating or handing off artifacts. When writing or revising a PRD, also read [prd-writing-quality.md](references/prd-writing-quality.md). When defining fields or page actions, also read [field-definition.md](references/field-definition.md); when the requirement involves a list, form, or CRUD, read [baseline-completeness.md](references/baseline-completeness.md); for DingTalk delivery, read and copy [dingtalk-prd-template.md](references/dingtalk-prd-template.md). When scoping what product should define, read [product-boundary.md](references/product-boundary.md).
5. When the request will change a page, field, action, state, or interaction, read [prototype-workflow.md](references/prototype-workflow.md) and build the visual confirmation package before finalizing PRD text. Assemble the prototype from the repository’s design kit first—read [design-kit.md](references/design-kit.md); in `frontend-mvp` that means `src/design` components, `tokens.css`, and `ListPage`, with `pnpm lint:design` passing. Hand-written buttons, native selects, one-off dropdown panels, or arbitrary spacing are defects, not style choices. Keep the rendered UI product-clean: only copy a real user would see, with no demo, annotation, placeholder, or explanatory text. Apply `ui-ux-pro-max` for visual quality, interaction states, and accessibility, but let Figma components and tokens win whenever they conflict. If the visual direction is still open, use the `brainstorming` Visual Companion to show 2–3 clickable options first; for Tianma work, read [figma-design-source.md](references/figma-design-source.md), use the tianma-figma MCP when connected, and build with `ui-to-figma-uipack` Direction A.
6. After delivery or user correction, run the learning loop in [self-improvement.md](references/self-improvement.md).

## Route to Focused Skills

Load only the skills needed for the current stage:

| Need | Required routing |
|---|---|
| Ambiguous goal, new behavior, or creative product direction | **REQUIRED SUB-SKILL:** Use `superpowers:brainstorming`; clarify in chat-first grilling rounds (current frontier only, usually 3–5 questions, each with a recommended answer). Use `grilling` for rigorous interrogation, not as a document-based intake. When the direction is visual—a new page, layout, information hierarchy, or several candidate designs—offer its Visual Companion once intent is clear and present 2–3 clickable, side-by-side options in one HTML page for the user to choose before any formal prototype is built. |
| Opportunity discovery or deciding what problem to solve | Use `opportunity-solution-tree`. |
| Tianma PRD writing, revision, review, or historical reuse | **REQUIRED SUB-SKILL:** Use `tianma-prd-knowledge`; check `status`, sync when stale or incomplete, verify reused rules, and audit the draft. Read [tianma-adapter.md](references/tianma-adapter.md). The user does not need to invoke it separately. |
| New visual direction, UX research, audit, or interactive prototype | Use `product-design:index`; for implementation against an existing target, also use `frontend-design`, and use `ui-ux-pro-max` for visual quality, palette, typography, interaction-state, and accessibility guidance. Build against a Figma baseline with `ui-to-figma-uipack` Direction A, and return an approved prototype to Figma with Direction B. Assemble pages from the repository design kit before writing new UI ([design-kit.md](references/design-kit.md)); in `frontend-mvp`, components, tokens, `ListPage`, and `pnpm lint:design` are mandatory. Figma components and tokens always outrank generic design advice. Read [prototype-workflow.md](references/prototype-workflow.md). |
| New, incremental, reviewed, or DingTalk PRD | Use `prd-generator`; preserve its maturity and format rules except where the user-specified single-requirement structure applies. Apply [prd-writing-quality.md](references/prd-writing-quality.md): concise, user-centered, exception-complete, with concrete UI copy, and write only this iteration’s additions or changes while referencing verified inherited rules. Pair every UI-affecting PRD with a clickable prototype or annotated screenshots confirmed by the user before review or finalization. |
| Assumption attack or executive review preparation | Use `strategy-red-team`. |
| Approved specification moving to engineering | **REQUIRED SUB-SKILL:** Use `writing-plans`. |

Do not load every skill merely because the end-to-end workflow lists it.

## Non-Negotiable Product Rules

- Work the eight-stage loop in [workflow.md](references/workflow.md) and stop at its gates: announce the stage, invoke that stage's skills for real, ask when unsure, and never deliver discovery, prototype, and PRD as one finished batch. This holds regardless of which skill triggered the request: other PRD skills execute after their stage gate, never as a shortcut around it.
- After the PRD text is drafted and before review or delivery, run one development-perspective self-check (contradictory rules, undefined or unverifiable fields, missing states/exceptions, permission wording, external dependencies, scope risk). Report findings and ask whether to adjust instead of silently fixing, and never convert it into interface, schema, stack, or effort design.
- Separate sourced facts, user decisions, assumptions, suggestions, and conflicts.
- PRDs are concise but complete: prioritize clear rules, relevant special and exception handling, user-centered ease of use, and concrete user-visible copy. Word count is not a goal. Every list, form, or CRUD requirement must also define exception and empty states, pagination, search, filters, and create/read/update/delete behavior, or state 本期不涉及 with a reason; see [baseline-completeness.md](references/baseline-completeness.md). Write for comprehension: lead with the answer, one change per step, keep screenshots next to the rules they explain, use accurate technical terms with precise definitions, add "common misreading → correct behavior" where needed, and treat "a reviewer can retell the rules" as the readability bar. Keep chat replies equally concise, leading with the conclusion and preferring text-plus-diagram logic (tables, flows, step lists) over long prose; use precise, technical language rather than colloquial plain-speak.
- Clarify requirements in chat by default: ask only decisions whose prerequisites are settled, give one recommended answer per question, wait for the user, then update the in-conversation decision summary. Do not create a questionnaire, clarification document, or design-tree document before asking. Formalize only for handoff, audit, or explicit user request.
- Do not invent roles, permissions, interfaces, fields, thresholds, metrics, dates, algorithms, or technical solutions to make an artifact look complete. Product defines user tasks, business rules, states, permission semantics, exceptions, user-visible copy, and the complete definition of every interface-displayed field (display type, special requirements, defaults, required, online/offline state, upper/lower limits); pixel-level UI details (heights, colors, spacing) and storage design (how data is stored, English names, database field types, table structure) belong to the UI and backend teams.
- Keep interface display fields, business data fields, and user operations in separate contracts. Follow the supplied template and do not expand a page-field request into database or API design without evidence or an explicit request. Product must fully define each interface field: display type, special requirements, defaults, required, and online/offline state; gaps go through chat-first clarification or a marked proposal, not left undefined. Do not write storage design (English field names, database types) or pixel-level UI values; see [product-boundary.md](references/product-boundary.md).
- Default to visual confirmation for UI-affecting PRDs: clickable prototype first, then annotated screenshots of its real states; screenshots stay mandatory even when a prototype exists, and prose-only comes last. Build the prototype from the repository design kit before adding any new UI, and run its style check (for `frontend-mvp`, `pnpm lint:design`) before showing the page; native selects, hand-styled dropdowns, arbitrary spacing, and explanatory microcopy are review-blocking defects. PRDs include interface screenshots; confirm the screenshot scope with the user before capturing, and do not start before confirmation. Prototypes are explanation evidence only: PRDs state target-product requirements and never present local prototype, demo, or mock implementation as requirements. Text-only is acceptable only when the user explicitly requests it or the requirement has no interface; record the gap instead of calling it review-ready.
- Treat prototypes as interface evidence and current code as implementation evidence; neither automatically overrides an approved business rule.
- Keep historical rules unless a scoped decision changes them. A newer document that omits a rule does not silently cancel it.
- Write incremental PRDs: put only current-iteration additions and changes in the body; reference unchanged historical rules through verified sources or requirement IDs instead of copying them. Make every statement locatable for other PMs, managers, and engineers: name actions as `page > area > control text` with the control's real label, keep one name per page/control/field/state, and remove pronouns and vague qualifiers such as 该/此/相关/适当/必要时; state who acts, the trigger, boundary values, and the observable result. For a changed rule, record the old-source reference, new rule, affected scope/version, and migration or acceptance impact. Single-requirement follow-up PRDs use the user-specified minimal structure: a product overview limited to current pain points and the product goal, and functional requirements as sub-points of one or two sentences each; omit version-info, reference-document, communication-requirement, performance, and iteration-plan chapters, and keep exceptions and user-visible copy next to each sub-point. When a single-requirement MD temporarily lacks images, add the screenshots first, then deliver as an image-bearing DingTalk document (a new DingTalk doc is the most convenient, subject to authorization) or DOC so the content can be pasted into DingTalk directly; a DingTalk PRD without embedded screenshots is not complete. DingTalk documents use the current task name verbatim as the document title—no invented prefixes, suffixes, or version strings—and start the body at the 功能需求 section as heading 2. Give each requirement heading 3; when a requirement is split into sub-requirements, keep the parent heading 3 and give sub-requirements heading 4. Stage headings sit one level under their owning requirement: heading 4 when the requirement has no sub-requirements, heading 5 under a sub-requirement; never place stages and sub-requirements at the same level, and when split, put no stages under the parent. Never hand-write heading numbers: leave numbering to DingTalk's outline auto-numbering (list/numPr) so it renumbers after inserts, deletions, and reordering; never use a body-wide `preface` marker to disable it. Follow the fixed per-requirement order: 功能需求描述 (pain points, then capability points) → 页面主流程图 (mermaid `graph LR`; labels only Chinese/letters/digits, no brackets or punctuation) → 界面原型 (caption ≤15 chars naming function-module-interface, screenshot on the next line) → 用户操作 (table 动作/显示/类型/描述; interface name bold in the 动作 cell, no separate 界面 column) → 界面字段 (table 字段名/数据类型/长度/默认值/是否必须/约束条件说明; interface name bold in the 字段名 cell) as two peer sections, never merged → 业务规则和约束条件 (two-column table 规则项/说明 for rules the tables do not cover) → 补充说明 (optional) → 接口说明 (optional; only with user-supplied API docs; never invent interfaces); every stage heading follows the level rule above. Deliver through dingtalk-prd-from-md md2jsonml (#### → h4, ##### → h5; do not paste raw Markdown into the DingTalk editor), then verify the heading levels in the created document. After conversion, drop the outline TOC block with scripts/remove_toc_block.py before pushing: when the highest body heading is heading 2, DingTalk prefixes every outline TOC number with 0 (0.1, 0.1.1), while body heading numbers stay correct (1, 1.1); navigation uses DingTalk's native outline. Create every new DingTalk document in 我的文档 (the My Documents root) by default; never create it inside a knowledge base or wiki space, and pass --folder or --workspace only when the user explicitly names that location. Copy the filled example from references/dingtalk-prd-template.md. Full-format releases and main-document reviews still follow `prd-generator` and the main document template.
- For Tianma PRD work, use `tianma-prd-knowledge` automatically. Check `status` at task start and attempt `sync` when unsynced, incomplete, failed, or when the latest scheduled checkpoint was missed. The knowledge skill owns its existing Tuesday/Friday 10:00 Asia/Shanghai schedule; do not create a duplicate scheduler.
- Give every approved requirement a stable ID and trace it to its source, PRD location, prototype state, and verification when those artifacts exist.
- Update the current source-of-truth artifacts and decision log. Do not create competing “final” copies without a reason.
- Require explicit authorization immediately before online document creation or overwrite, deployment, message sending, production-code mutation outside the request, or other external side effects.

## Gates

Pause for a decision only when proceeding would materially change the product:

- scope freeze before promoting discovery into committed delivery;
- visual direction when no current visual target exists;
- PRD visual confirmation before review, finalization, or external publication when pages, fields, actions, states, or interactions change;
- development-perspective self-check between drafted PRD text and review or delivery: findings reported, each resolved as 补充/维持/暂缓, or explicitly passed;
- conflict resolution when behavior, permission, state, range, or external impact changes;
- external publication or irreversible write.

Continue safe research, comparison, drafting, and prototype inspection while a downstream gate remains open.

## Self-Improvement

After every PRD or product task, and whenever the user corrects an artifact, run the learning loop in [self-improvement.md](references/self-improvement.md):

- capture what the user corrected, where rework happened, and which rule should have fired earlier;
- store user-level preferences in user memory, project facts in the project adapter or project memory, and only validated process improvements in this skill;
- promote a pattern only when it is repeated, stated as a standing preference, or clearly generalizable; keep one-off corrections as notes;
- edit minimally, validate with Skill Creator, keep the repository and global copies in sync, and log every change in [CHANGELOG.md](CHANGELOG.md).

Never weaken the evidence, field-contract, visual-confirmation, or external-write gates through self-learning. Record the learning summary in the ledger or CHANGELOG; surface it in chat only when it changes the user's next decision.

## Definition of Done

The requested stage is complete only when its artifacts agree, material conflicts are resolved or explicitly open, unknowns are not disguised as facts, and the next team can identify what was decided, why, where it appears, and how it will be verified. For UI-affecting work, the prototype and screenshots must show the same pages, fields, defaults, states, and actions described by the PRD. Incremental PRDs contain only current additions or changes and trace inherited rules to verified sources.

