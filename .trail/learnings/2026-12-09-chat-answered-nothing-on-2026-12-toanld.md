---
title: "Chat answered nothing on 2026-12-09: the NVIDIA Mistral model became too slow; switched to Nemotron 3 Ultra"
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
- Symptom: every chat question failed in the app. Cause: `mistralai/mistral-large-4-1t-a52b` on NVIDIA now thinks before every answer (`reasoning_content`, about 80 tokens) and takes 5-56 s per call (it took 2-6 s on 2026-11-06). The function allows 30 s per question and most questions need two calls, so the local eval gave 504 on 5 of 5 questions.
- New model: `nvidia/nemotron-3-ultra-550b-a55b`. Single calls with the real prompt and tools: p50 3.5 s, p95 8.5 s, max 9 s over 32 calls. Local eval: 29-30 of 38 passed, 7 refusals all fine, about 1 timeout per run, average 4.7-6.8 s per question. Card corrections ("không, 35k") used `replaces=1`.
- `chat/llm.ts` now sets the OpenAI SDK `timeout` to 15 s per attempt and `maxRetries` to 1 (the SDK default was 10 minutes and 2 retries, so a stalled call simply ate the whole 30 s). Tests in chat/llm.test.ts use an injected `fetch`.
- `eval/run.ts` prints seconds per question and the average and slowest per run; use it to spot a slow model.
- `supabase/functions/.env` and `.env.eval.local` have the new LLM_MODEL. The hosted project still needs `secrets set --env-file supabase/functions/.env` and `functions deploy chat --use-api`.

## Tried and ruled out
- Turning the Mistral model's reasoning off: `reasoning_effort: "none"` returns 400, `chat_template_kwargs` with `enable_thinking: false` or `thinking: false` is accepted but the model still reasons.
- Other models on 2026-12-09 (same tool-call probe): stepfun-ai/step-5-preview 25-39 s; moonshotai/kimi-k3.1-pro 503 "Overloaded" then 24 s; nvidia/nemotron-3.5-lightning 3-4 s but 300-400 reasoning tokens per call; nvidia/nemotron-3.5-bolt-e4b 0.7 s but a very small model, not evaluated; google/gemma-3-12b-it 404 for this account. NVIDIA's model list changes: only 32 models were listed.

## Watch out
- With Nemotron 3 Ultra, "ăn sáng 30" (no unit) produced a 30.000 đ card instead of a question in 2 of 3 runs: the model added the unit itself before calling the tool, so `parseAmount` never saw the ambiguous "30". One extra line in chat/system-prompt.ts (pass a bare number as typed, never add "k", "nghìn" or "000") fixed it: 2 of 2 runs asked "30.000 đ hay 30 đ?".
- Running the eval several times back to back (about 5 runs plus probes within an hour) hit NVIDIA's rate limit: 429 "Too Many Requests", which the function reports as 500 in under a second. Wait a few minutes between runs; normal use (50 questions a day) is far below it.
- The Supabase CLI was not logged in on 2026-12-09 (`AccessTokenRequiredError`), so nothing could be pushed to the hosted project from the session; the owner has to run `npx supabase login` first.
- NVIDIA still stalls on single calls now and then (one 504 in 38 questions even with the retry).
