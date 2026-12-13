# CardioDSS Security Specification

## 1. Data Invariants
1. Every `PatientCase` document at `/patientCases/{caseId}` belongs strictly to a single verified Firebase Auth user (`ownerId == request.auth.uid` and `request.auth.token.email_verified == true`).
2. `ownerId` and `createdAt` are immutable once created; `createdAt` and `updatedAt` must equal `request.time`.
3. `patient` must contain strictly the 15 numeric Framingham feature keys with no extra shadow fields.
4. Every `CaseProgressNote` at `/patientCases/{caseId}/notes/{noteId}` can only exist when parent `/patientCases/{caseId}` exists and its `ownerId` equals `request.auth.uid` (Master Gate).
5. List queries on `/patientCases` and `/patientCases/{caseId}/notes` enforce `resource.data.ownerId == request.auth.uid` directly inside the rules.

## 2. Adversarial Payloads ("Dirty Dozen")
1. Unauthenticated read/write to `/patientCases/case-1` -> `PERMISSION_DENIED`.
2. Unverified email (`email_verified: false`) creating a `PatientCase` -> `PERMISSION_DENIED`.
3. Identity spoofing (`ownerId: "other-uid"`) on create -> `PERMISSION_DENIED`.
4. Shadow/ghost field injection (`isVerified: true` or `adminOverride: true`) on create or update -> `PERMISSION_DENIED`.
5. Oversized document ID (>128 chars or invalid regex characters) -> `PERMISSION_DENIED`.
6. Oversized `clinicianNote` (>2000 chars) or `label` (>100 chars) -> `PERMISSION_DENIED`.
7. Invalid `riskTier` enum value (e.g., `"Critical"`) -> `PERMISSION_DENIED`.
8. Out-of-bounds `probability` (`-0.1` or `1.5`) -> `PERMISSION_DENIED`.
9. Client-forged `createdAt` or `updatedAt` timestamp (`!= request.time`) -> `PERMISSION_DENIED`.
10. Mutating immutable `ownerId` or `createdAt` during `update` -> `PERMISSION_DENIED`.
11. Unscoped `list` query without `where('ownerId', '==', uid)` -> `PERMISSION_DENIED`.
12. Creating a `CaseProgressNote` under another user's `caseId` (violates parent `get()` Master Gate) -> `PERMISSION_DENIED`.
