---
title: "Text boxes in a BottomSheet must be uncontrolled (TextField): Portal delivers value one render late"
author: Toanld
date: 2026-12-09
branch: master
cost: { minutes: 34, tokens: 331415 }
touches:
  - CLAUDE.md
  - docs/setup.md
  - src/components/categories/category-sheet.tsx
  - src/components/entry/note-sheet.tsx
  - src/components/ui/bottom-sheet.tsx
  - supabase/functions/chat/eval/run.ts
  - supabase/functions/chat/llm.ts
  - src/components/entry/__tests__/note-sheet.test.tsx
  - src/components/ui/__tests__/portal.test.tsx
  - src/components/ui/__tests__/text-field.test.tsx
---

## Decided
- Owner report (2026-12-09, release APK): in the "Mô tả" note sheet and the "Tên mục" category sheet, after typing, moving the caret to the start of the text made typing go wrong, and the sheets felt not smooth. The chat composer was not affected.
- Root cause, from the sources: `Portal` (src/components/ui/portal.tsx) renders its children from the host's state, so a child that updates its own state in the same event gets the parent's new props one render later (proved in src/components/ui/__tests__/portal.test.tsx). RN's `TextInput` keeps `lastNativeText` in its own state; its layout effect sees `lastNativeText !== props.value`, reads that as "JS rejected the keystroke" and sends `setTextAndSelection` with the old text, then again with the new text one render later. Android (`ReactEditText.maybeSetText` -> `Editable.replace(0, length)`) keeps the caret only proportionally, so with the caret at the start it lands before the typed letter; at the end of the text nothing visible happens, which is why plain typing looked fine.
- Fix: `TextField` (src/components/ui/text-field.tsx) is uncontrolled: `initialValue` is read once at mount, no `value` prop exists in its type, the parent listens to `onChangeText` and resets the box with a new `key` each time the sheet opens. NoteSheet and CategorySheet use it.
- `BottomSheet` no longer uses `KeyboardAvoidingView`: Android keyboard events carry `duration: 0` (ReactRootView.java), so KAV changed padding with no animation and re-rendered the sheet mid-slide. The sheet now listens to the keyboard itself and lifts with a `keyboardLift` shared value (`withTiming`, 250 ms) and calls `Keyboard.dismiss()` when it starts closing.

## Tried and ruled out
- "A controlled TextInput always breaks the caret on Android": wrong. A same-text echo is harmless; `SpannableStringBuilder.replace` keeps a caret at the start, inside and at the end when the text is identical. The damage needs a stale value, which only the Portal produces. The chat Composer (not in a Portal) stays controlled.
- Reproducing on the Android emulator: the owner's machine (14 GB RAM) ran out of memory and had to be restarted. Do not start the emulator; ask the owner what they see on the phone.
- Jest cannot load react-native-reanimated/worklets here (no jest setup for them), so tests that import `Button` or `BottomSheet` must mock them (see src/components/entry/__tests__/note-sheet.test.tsx).

## Watch out
- Not yet confirmed on the phone: both the caret fix and the new keyboard lift were verified by reading sources and unit tests only. The owner needs a new APK (`npm run build:apk`) or Expo Go to check.
- Any other stateful child inside a `BottomSheet` also sees one render of stale props; it only hurts components that act on props in an effect, like a controlled TextInput.
