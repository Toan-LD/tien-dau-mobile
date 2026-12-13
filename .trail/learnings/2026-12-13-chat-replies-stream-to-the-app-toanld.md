---
title: Chat replies stream to the app over server-sent events
author: Toanld
date: 2026-12-13
branch: feature/chat-streaming
cost: { minutes: 37, tokens: 209472 }
touches:
  - CLAUDE.md
  - docs/superpowers/specs/2026-11-06-chatbot-phase1-design.md
  - src/app/(tabs)/ask.tsx
  - src/lib/__tests__/chat-state.test.ts
  - src/lib/__tests__/chat.test.ts
  - src/lib/__tests__/use-chat.test.tsx
  - src/lib/chat-state.ts
  - src/lib/chat.ts
  - src/lib/supabase.ts
  - src/lib/use-chat.tsx
---

## Decided
- The owner asked for streaming on 2026-12-13 after the answers grew longer ("Gợi ý:" block). Request body gets `stream: true`; `chat/handler.ts` then answers `text/event-stream` with `data: {json}` blocks: `delta`, `restart`, `done` (full reply, drafts, remaining), `error`. 401/400/429 stay JSON. Without `stream` the answer is JSON as before, so the eval kit and an APK built before this change keep working, and the app also accepts a JSON answer, so deploy order between app and function does not matter.
- App side uses `fetch` from `expo/fetch` in `src/lib/chat.ts` with the session access token and publishable key set by hand. React Native's global `fetch` (what `supabase.functions.invoke` uses) has no readable `response.body`.
- `done.reply` is authoritative: the app replaces the streamed text with it, so `GIVE_UP_REPLY`, the drafts-only reply and trimming need no special handling in the stream.
- `chat-state.ts` keeps the growing text in an optional `partialReply` beside `messages` (not as a message), and the final assistant message reuses its id so the FlatList bubble is not remounted.
- `chat/llm.ts` stream mode has its own first-output watchdog (15 s, one retry). The OpenAI SDK `timeout` stops counting when response headers arrive, and zpro sends headers and a role chunk at once, then sometimes stays silent.

## Tried and ruled out
- Expecting an aborted OpenAI SDK stream to throw: `for await` over the stream ends quietly on abort. Check `signal.aborted` after the loop.
- SDK helper `chat.completions.stream()` / `finalChatCompletion()`: it adds parsed fields to the message that would be sent back to the provider in the next round; chunks are accumulated by hand instead (name assigned, arguments appended, by `index`).
- Making `partialReply` a required field of `ChatState`: about 20 test literals compare whole states; optional keeps them valid.

## Watch out
- Measured locally with gpt-6.1-terra over zpro, 12 streamed questions: first words after 3-7 s (the tool round comes first and cannot stream), end 0.1-3 s later; one question stalled to 20.7 s and was rescued by the retry; the very first request after starting the function hit the 30 s budget.
- zpro streams `reasoning_content` deltas and a final chunk with empty `choices`; both are skipped.
- Not verified on a phone at the time of writing: only Jest (fake `expo/fetch`) and curl against the local function.
- `toHaveBeenLastCalledWith` on `askChat` needs `expect.any(Function)` for the fourth argument.
