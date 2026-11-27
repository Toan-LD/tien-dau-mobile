---
title: "Raised Ghi mới button: every tab screen clears NewEntryButton.raise (keypad 0 key was covered)"
author: Toanld
date: 2026-11-27
branch: master
cost: { minutes: 3, tokens: 95543 }
touches:
  - CLAUDE.md
  - src/app/(tabs)/_layout.tsx
  - src/app/(tabs)/index.tsx
  - src/app/(tabs)/report.tsx
  - src/app/(tabs)/settings.tsx
  - src/app/(tabs)/today.tsx
  - src/components/entry/keypad.tsx
  - src/components/ui/toast.tsx
  - src/constants/theme.ts
---

## Decided
- Owner report (2026-11-27): with the amount keypad open on Ghi mới, the raised plus circle covered the "0" key. Cause: the keypad (and the Lưu button) sat flush on the tab bar and the circle sticks up over the screen above it.
- `NewEntryButton.raise` is now the real overhang (30 px) and the circle in `src/app/(tabs)/_layout.tsx` is `position: "absolute", top: -raise`. Before, it was a -24 margin and the content overflowed the 49 px tab bar by a further ~6 px (depends on the label's line height and font scale), so padding screens by 24 still left an overlap.
- Every tab screen clears it: `index.tsx` pads the whole entry form (keypad, Lưu, category grid), Danh sách has a FlashList footer spacer, Báo cáo and Cài đặt pad the end of their scroll views, the chat composer already did, and toasts sit above the circle (`toast.tsx`, 49 + raise + 8).
- Keypad got a bottom border so the last key row does not look taller than the others above the blank strip.

## Tried and ruled out
- Hiding the tab bar while the keypad is open (like `tabBarHideOnKeyboard`): the layout jumps and the owner could no longer switch tabs with the keypad open. Not built, only considered.
- `contentContainerStyle` padding on FlashList 2.3.2: its source never mentions the prop, so a `ListFooterComponent` spacer is used instead.

## Watch out
- The edit screen (`transaction/[id]/edit`) reuses `EntryForm` without a tab bar, so the clearance belongs to the tab screen, not to `EntryForm`.
- Layout was worked out from the tab bar source (49 px bar, 5 px item padding), not seen on the phone.
