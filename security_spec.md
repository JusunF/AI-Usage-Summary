# TokenLedger Security Specification

## Data Invariants
1. Every document under `/users/{userId}/usageEntries/{entryId}`, `/users/{userId}/providerConfigs/{providerId}`, and `/users/{userId}/settings/{settingId}` belongs strictly to `userId` (`ownerId == userId == request.auth.uid`).
2. Writes require an authenticated user with a verified email (`request.auth.token.email_verified == true`).
3. Every `create` checks exact required and allowed keys (`hasAll` + `hasOnly`), strict types, numeric bounds, regex patterns, string `.size()` caps, and `createdAt == request.time` / `updatedAt == request.time`.
4. Every `update` validates the full incoming document via `isValid*()`, enforces `ownerId` immutability (and `createdAt` immutability where present), restricts changed fields via `affectedKeys().hasOnly(...)`, and requires `updatedAt == request.time`.
5. `allow list` enforces `isOwner(userId) && resource.data.ownerId == request.auth.uid` so queries are enforced server-side.
6. Document IDs are validated on single-document operations (`get`, `create`, `update`, `delete`) via `isValidId()`.
7. All other paths default to deny (`allow read, write: if false`).

## Dirty Dozen Adversarial Payloads (All Must Fail with PERMISSION_DENIED)
1. Unauthenticated read/write to `/users/u1/usageEntries/e1`.
2. Verified user `u2` reading or listing `/users/u1/usageEntries`.
3. User `u1` with `email_verified: false` creating `/users/u1/usageEntries/e1`.
4. Identity spoofing: `u1` creating `/users/u1/usageEntries/e1` with `ownerId: "u2"`.
5. Shadow field injection: `u1` creating `/users/u1/usageEntries/e1` with extra field `isAdmin: true`.
6. Invalid provider enum: `providerId: "unknown_llm"`.
7. Negative cost or token poisoning: `costUsd: -50` or `inputTokens: -1`.
8. Oversized note / model string: `notes` > 280 chars or `model` > 80 chars.
9. ID poisoning: `entryId` containing invalid characters or length > 128 chars.
10. Timestamp spoofing: `createdAt` set to a client date rather than `request.time`.
11. Immutable field tampering: updating `ownerId` or `createdAt` on an existing entry.
12. Value poisoning on update: updating `costUsd` to `"free"` (string instead of number) or setting `overallMonthlyBudgetUsd` to `0`.
