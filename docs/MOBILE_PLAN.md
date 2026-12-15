# Ledgr Mobile Plan (Phase 10+)

Ledgr is designed so a future React Native (Expo) mobile app (`apps/mobile`) plugs directly into the existing Supabase backend, Express API, and `@ledgr/shared` workspace package without duplicating business logic.

## 1. Shared Code Reuse

The `@ledgr/shared` package contains zero browser or Node-only dependencies and compiles cleanly for React Native Metro/Hermes:

- **Constants & Routes:** `API_ROUTES`, `ACCOUNT_KINDS`, `TXN_DIRECTIONS`, `ROLE_CAPABILITIES`, `PARTY_KINDS`, `BUSINESS_TIMEZONE` (`Asia/Kolkata`).
- **Money Utilities:** `parseRupeesToPaise`, `formatPaiseInput`, `addPaise`, `paiseToRupees` (all ledger math stays integer `paise`).
- **Validation Schemas:** All Zod schemas (`CreateTransactionSchema`, `CreateTransferSchema`, `CreatePartySchema`, `RecordCreditGivenSchema`, `RecordPartySettlementSchema`).
- **Permissions:** `hasCapability(role, capability)` guarantees identical RBAC rules across web, API, and mobile.
- **Database Types:** Generated `Database` types in `packages/shared/src/database.types.ts` work identically with `@supabase/supabase-js` on React Native (`AsyncStorage` or `expo-secure-store` auth adapter).

## 2. Mobile-Specific Stack

- **Framework:** Expo (SDK matching React 19) + Expo Router for deep links (including `/accept-invite` universal links).
- **Auth & Session Security:** `expo-secure-store` for persisting Supabase refresh tokens + optional `expo-local-authentication` (Face ID / fingerprint unlock on resume).
- **Offline-First Ledger Queue:**
  - Persist pending Quick-Add transactions in SQLite / MMKV keyed by a client-generated UUID (`id`).
  - Show a clear offline indicator banner and pending badge count.
  - Replay queued inserts idempotently when connectivity returns; surface closed-day or staff-backdate conflicts clearly so the user can pick an open date or void.
- **Native Capabilities:**
  - Native WhatsApp share sheet (`Share.share` / deep link) for party udhar summaries.
  - Native file download + preview (`expo-file-system` + `expo-sharing`) for PDF/Excel exports from `apps/api`.
  - Push notifications (Expo Notifications + Supabase Edge/API triggers) for daily closing reminders.

## 3. PWA Bridge Already Live in `apps/web`

Before `apps/mobile` is built, field staff can install the web app directly to Android/iOS home screens:

- `apps/web/public/manifest.webmanifest` enables standalone home-screen install.
- `apps/web/public/sw.js` caches the app shell for instant cold opens on flaky shop connections.
- `apps/web/src/lib/offline-queue.ts` queues Quick-Add transactions locally with a client-generated UUID and auto-syncs on reconnect.
