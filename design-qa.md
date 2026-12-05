# Design QA: Chat Sidebar Filter Menu

## Visual Truth

- Source: Browser Comment 1 and its attached Qoder/WorkBuddy reference image in the current task.
- Implementation: local prototype inspected in the in-app browser at `http://127.0.0.1:4176/PORTL/`.
- Viewport: 1280 x 720 CSS pixels, device pixel ratio 1.
- Compared state: chat sidebar expanded; filter trigger open; mode and time submenu branches open; active mode applied; custom range selected.
- Density normalization: comparison focused on the selected sidebar control and its menu hierarchy because the reference and implementation use different application shells and viewport crops.

## Evidence

- Full view: in-app browser capture from the current task shows the filter trigger in the `全部会话` heading without the previous two persistent selects.
- Focused region: in-app browser captures show the primary menu anchored below the icon and the secondary menu opening to the right.
- Interaction evidence: selecting `智能问数` changes the visible conversation count from 13 to 3 and marks the trigger active; selecting `自定义范围` reveals the existing start/end date controls.
- Runtime evidence: browser console returned no errors.

## Findings

- P0: none.
- P1: none.
- P2: none.
- The primary menu remains inside the viewport and the secondary menu is not clipped by the sidebar scroll container.
- Menu hierarchy, icons, labels, chevrons, checked state, hover/expanded treatment, and active blue filter state match the requested interaction pattern.
- The intentionally retained inline date inputs preserve the existing custom-range workflow after the menu closes.

## Comparison History

1. Replaced the two always-visible select controls with one icon trigger.
2. Verified the first-level category menu and right-side mode submenu.
3. Verified the right-side time submenu and custom-range handoff.
4. Rechecked the filtered list, active state, viewport placement, and console.

Final result: passed.
