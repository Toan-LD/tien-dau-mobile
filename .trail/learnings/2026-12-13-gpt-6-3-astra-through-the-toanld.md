---
title: "gpt-6.3-astra through the zpro proxy: probes and a partial eval disagree (2026-12-13), not switched"
author: Toanld
date: 2026-12-13
branch: master
cost: { minutes: 2, tokens: 16622 }
---

## Decided
- Not switched; the owner stopped the test. `supabase/functions/.env`, `.env.eval.local` and the hosted secrets still point at NVIDIA `nvidia/nemotron-3-ultra-550b-a55b`.
- Local eval with `gpt-6.3-astra` on `https://api.zpro.io.vn/v1` (OpenAI- and Anthropic-compatible reseller proxy) was stopped after 6 of 38 questions: all 6 passed (read questions only: month, week, yesterday, category totals), 6.4-8.2 s per question.

## Tried and ruled out
- `reasoning_effort` (`low`, `minimal`, `none`) is accepted but changed nothing in 9 curl probes: 10-27 reasoning tokens and the same latency either way.

## Watch out
- Curl probes with a toy prompt and one `propose_transaction` tool took 12.6-26.6 s per call (9 calls), far slower than the 6-8 s per whole question the eval saw minutes later with the real prompt. Do not judge this proxy's speed from a handful of probes; run the eval.
- In those 9 probes "ăn sáng 30k, cà phê 25k" returned one tool call (the first item) every time, also with `parallel_tool_calls: true` and `stream: true`. The eval never reached the `draft-*` questions, so multi-item entry through the real prompt is unverified: check those first.
- The proxy is unstable: within the same hour the key answered 403 "API key expired", then 200; `claude-sonnet-4-6` gave 429 and `gemini-3.1-pro` gave 503 "No available accounts".
- A separate git-ignored env file (`supabase/functions/.env.eval.<name>.local`, matched by `supabase/.gitignore`) lets an eval use another provider without touching `.env.eval.local`.
