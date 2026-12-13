---
title: Chat answers get a Gợi ý block and a bundled get_spending_review tool; model gpt-6.1-terra (2026-12-13)
author: Toanld
date: 2026-12-13
branch: master
cost: { minutes: 18, tokens: 136631 }
touches:
  - CLAUDE.md
  - docs/setup.md
  - docs/superpowers/specs/2026-11-06-chatbot-phase1-design.md
  - supabase/functions/_shared/periods.test.ts
  - supabase/functions/_shared/periods.ts
  - supabase/functions/_shared/report.test.ts
  - supabase/functions/_shared/report.ts
  - supabase/functions/chat/app-guide.ts
  - supabase/functions/chat/eval/questions.test.ts
  - supabase/functions/chat/eval/questions.ts
---

## Decided
- The owner found answers "like one rigid paragraph" and wanted advice drawn from the transaction history. Changed server side only (no app change, no APK rebuild): the bubble already shows line breaks and "- " lines.
- chat/system-prompt.ts: scope gains "nhận xét và gợi ý về chi tiêu"; new section "Nhận xét và gợi ý"; "Cách trả lời" now asks for a first-line answer, "- " lines, then "Gợi ý:" with 2-3 concrete lines after spending answers. Entry, guide and refusal answers stay 1-2 sentences. Investment, loan and insurance advice is still refused.
- New tool `get_spending_review(period)` (chat/tools.ts, `spendingReview` in _shared/report.ts): totals, comparison with the same period before, top 5 expense categories, 5 largest expenses in one result. The server picks the earlier period with `comparablePeriodBefore` (_shared/periods.ts): month to date against the same days of the month before, whole month against the whole month before, year to date against the same span a year earlier, up to 7 days shifted back 7 days, anything else the equal-length span right before.
- `max_tokens` raised from 600 to 1000 (`MAX_ANSWER_TOKENS` in chat/llm.ts).
- Model: `gpt-6.1-terra` on zpro in `.env` and `.env.eval.local`. Eval, two runs of 40 questions: 31 passed both times, 7 correct refusals, average 5.8 and 7.1 s per question, one 504 at 30 s in the second run.

## Tried and ruled out
- `gpt-6-terra`: 404 "not supported by any configured account" on zpro; the list only has `gpt-5.6-terra` and `gpt-6.1-terra`.
- Asking the model to gather several tools in one round for richer advice: zpro returns one tool call per reply for `gpt-6-luna`, `gpt-6.1-terra` and `gpt-6.2-sol` even when told to call three, so every extra tool is an extra LLM round. Hence the bundled tool.
- `gpt-6.2-sol`: its advice read best in a side-by-side probe but one answer call took about 11 s, too close to the 30 s budget for questions that need two calls.
- Advice from totals alone (prompt change without the review tool): generic lines such as "Ăn uống chiếm 28% tổng chi" repeated as advice.

## Watch out
- `draft-many` still fails for the same single-tool-call reason: "Ăn sáng 30k, cafe 25k, đổ xăng 100k" yields one card and the other items vanish silently, because `replyForDraftsOnly` skips the second LLM call. Not fixed here.
- First run: "Khoản lớn nhất tuần này là gì?" returned the salary and advice about a payslip. Fixed with two prompt lines (unqualified "khoản lớn nhất" means an expense; no Gợi ý for income-only questions).
- "Tháng này chi nhiều hơn tháng trước không?" still goes through `compare_periods` with the whole previous month (the eval expects that total), so a month in progress looks like a big drop; the model adds a caveat by itself.
- Editing files under supabase/functions while `functions serve` runs reloads the function mid-eval; edit before starting a run.
