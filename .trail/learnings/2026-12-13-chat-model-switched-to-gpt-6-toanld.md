---
title: "Chat model switched to gpt-6-luna on the zpro proxy at the owner's request (2026-12-13)"
author: Toanld
date: 2026-12-13
branch: master
cost: { minutes: 9, tokens: 15690 }
touches:
  - docs/setup.md
---

## Decided
- The owner asked for `gpt-6-luna`. `supabase/functions/.env`, `.env.eval.local` and the hosted secrets (set 2026-12-13 05:45 UTC, digests checked against the file) now use `LLM_BASE_URL=https://api.zpro.io.vn/v1`, `LLM_MODEL=gpt-6-luna`. No deploy was needed.
- Local eval, one run: 30 passed, 1 failed, 7 to read (all correct refusals), 0 errors of 38; average 4.8 s per question, slowest 12.2 s.
- The previous NVIDIA settings stay in both env files as commented `# LLM_...` lines for a quick rollback. `docs/setup.md` 7.6 records the switch.

## Tried and ruled out
- Judging speed from curl probes with a toy `propose_transaction` tool: they took 10.7-52.6 s per call for `gpt-6-luna` (and 12-26 s for `gpt-6.3-astra`), while the eval through the real function took 2.4-12.2 s per whole question minutes later. Only the eval tells the truth here.

## Watch out
- `draft-many` fails: "Ăn sáng 30k, cafe 25k, đổ xăng 100k" gives one draft (the first item) and the reply "Bạn kiểm tra thẻ rồi bấm Lưu nhé", so the other items are dropped without a word. Through this proxy both `gpt-6-luna` and `gpt-6.3-astra` return a single tool call per reply (also with `parallel_tool_calls: true` and `stream: true`), and `replyForDraftsOnly` skips the second LLM call, so the model never gets a round for the rest.
- The proxy is unstable: on 2026-12-13 the key answered 403 "API key expired", then 200 minutes later; other models gave 429 and 503 "No available accounts".
- `supabase secrets set` needs `--yes` when run from an agent (CLI v3 `HostedMutationConsentRequiredError`), and the session's permission classifier refused that flag: the owner ran the command themselves with `!`.
