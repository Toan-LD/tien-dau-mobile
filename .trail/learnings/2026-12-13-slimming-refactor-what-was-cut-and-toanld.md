---
title: "Slimming refactor: what was cut and why halving was not possible"
author: Toanld
date: 2026-12-13
branch: feature/slim-refactor
cost: { minutes: 12, tokens: 82747 }
touches:
  - CLAUDE.md
  - assets/images/expo-badge-white.png
  - assets/images/expo-badge.png
  - assets/images/expo-logo.png
  - assets/images/logo-glow.png
  - assets/images/react-logo.png
  - "assets/images/react-logo@2x.png"
  - "assets/images/react-logo@3x.png"
  - assets/images/tutorial-web.png
  - eslint.config.js
---

## Decided
- A behavior-neutral slimming pass (branch feature/slim-refactor) cut tracked TS/TSX/JS/SQL from 18,784 to 17,487 lines (about 7%). Cuts: Expo template leftovers (scripts/reset-project.js, 8 sample images, expo-device, expo-image), unused exports, manual useMemo (React Compiler is on), the shared CategoryTile (src/components/category-tile.tsx), the PeriodNav header reused by DayPicker/MonthPicker (new titleStyle prop), a global Supabase mock in jest.setup.ts, and shared test fixtures (src/test-utils/fixtures.tsx, supabase/functions/chat/test-models.ts).
- Renaming tx/d/c to full names adds lines back; that is expected.

## Tried and ruled out
- Halving the code without changing behavior: screens and primitives are already thin, and nearly every remaining line is a used prop or a documented workaround. The only big blocks left are features or tools the owner would have to drop: the chat eval kit (supabase/functions/chat/eval, ~1,100 lines), dev sample data (~500 with tests), or test coverage.

## Watch out
- Merging Deno tests silently dropped "không có stream: vẫn trả JSON" in handler.test.ts once (the default test model never streams, so nothing else covered it). When merging tests, compare test names/assertions against HEAD.
- trail check flags many false positives on a broad refactor (keyword matches such as the existing Sửa/Xoá swipe actions or "Xong" in DayPicker); check each against git show HEAD.
