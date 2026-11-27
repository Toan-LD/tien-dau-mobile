---
title: "Auto-record from bank notifications: feasibility (2026-11-07)"
author: Toanld
date: 2026-11-07
branch: master
cost: { minutes: 3, tokens: 38075 }
---

## Decided
Nothing is built yet; the owner only asked whether it is possible. The recommended direction: an external automation sends the notification text to a new Supabase Edge Function, which parses it and saves a pending transaction for the owner to confirm (like the chat DraftCard), not a final one. On Android that is MacroDroid/Tasker; on iPhone it is the iOS 27 Shortcuts trigger "When I receive a notification from [app]" plus "Get Contents of URL". This keeps the app on Expo Go. Auth must be a per-user secret token, not the login JWT (it expires).

## Tried and ruled out
- Reading notifications inside the app: Android needs a native NotificationListenerService, which Expo Go lacks (it would need a development build and would break the "Expo Go only" rule). iOS gives third-party apps no API to read other apps' notifications, iOS 27 included.
- Reading SMS: also native, and many VN banks now send in-app (OTT) alerts instead of SMS.
- Bank-feed services (Casso/SePay): possible webhook source, but they target businesses, support only some banks, and give a third party access to the account.

## Watch out
- iOS 27 Shortcuts notification trigger: not yet checked on a device whether it runs without confirmation, runs while the phone is locked, or whether the title/body filters work (they were broken in beta 1).
- If an LLM parses the notification text, the bank data goes through the LLM proxy; a per-bank regex parser avoids that.
