# Cireng Primadona POS — Firestore Security Specification

## 1. Data Invariants
1. **Authenticated & Verified Identity Only**: Every read and write operation requires `request.auth != null` and `request.auth.token.email_verified == true`. Unauthenticated requests or unverified tokens are always denied.
2. **Strict Tenant / Owner Isolation**: Users can only read or mutate documents under `/users/{userId}` where `userId == request.auth.uid` and `ownerId == request.auth.uid`.
3. **Master Gate Integrity**: Subcollections (`/store`, `/products`, `/cashiers`, `/transactions`) require the parent `/users/{userId}` account document to exist (`exists(/databases/$(database)/documents/users/$(userId))`) for single-document reads and writes.
4. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` cannot be modified after creation (`incoming().ownerId == existing().ownerId` and `incoming().createdAt == existing().createdAt`). Creation timestamps must equal `request.time`, and update timestamps must equal `request.time`.
5. **Immutable Sales Ledger & Terminal Status**: `PosTransaction` documents represent completed financial sales (`status in ['Sukses', 'Selesai']`) and do not allow updates after creation (`allow update: if false`).
6. **Bounded Payloads & Strict Keys**: Every collection validates required/allowed keys via `hasAll()` + `hasOnly()`, path ID syntax via `isValidId()`, string sizes, numeric lower bounds (`>= 0`), and array length (`1 <= items.size() <= 50`).
7. **No Blanket Collection Reads / No PII Leakage**: `/users/{userId}` disallows `list`; subcollection `allow list` queries strictly evaluate `resource.data.ownerId == request.auth.uid`.

## 2. The "Dirty Dozen" Attack Payloads (All Expected: `PERMISSION_DENIED`)
1. **Unauthenticated Read**: `GET /users/uid_alice/products/prod_1` with `auth = null`.
2. **Unverified Email Write**: `CREATE /users/uid_alice` with `auth = { uid: 'uid_alice', token: { email_verified: false } }`.
3. **Cross-Tenant Read**: `GET /users/uid_alice/transactions/trx_1` as `uid_bob`.
4. **Cross-Tenant Ownership Spoof**: `CREATE /users/uid_bob/products/prod_1` with `ownerId: 'uid_alice'` as `uid_bob`.
5. **Shadow / Ghost Field Injection**: `CREATE /users/uid_alice/products/prod_1` containing valid fields plus `isAdmin: true`.
6. **Orphaned Subcollection Write**: `CREATE /users/uid_alice/products/prod_1` when `/users/uid_alice` parent document does not exist.
7. **Path ID Poisoning**: `CREATE /users/uid_alice/products/../../admin` or a 300-character invalid ID string.
8. **Client-Forged Timestamp**: `CREATE /users/uid_alice/products/prod_1` with `createdAt` set to a past ISO string or timestamp instead of `request.time`.
9. **Immutable Owner Tampering**: `UPDATE /users/uid_alice/products/prod_1` attempting to change `ownerId` or `createdAt`.
10. **Ledger Tampering (Terminal State Mutation)**: `UPDATE /users/uid_alice/transactions/trx_1` attempting to alter `total` or `status`.
11. **Unbounded Array / Denial-of-Wallet**: `CREATE /users/uid_alice/transactions/trx_1` with `items` containing 51 elements or an empty `[]` array.
12. **Blanket List Without Owner Filter**: `LIST /users/uid_alice/products` executed by `uid_bob` or without matching `resource.data.ownerId == request.auth.uid`.
