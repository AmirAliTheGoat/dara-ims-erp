# DARA IMS Security Specification (Phase 0)

## Core Data Invariants
1. **Strict Role-Based Isolation (10 Factory Roles)**: Every user role is stored server-side in `/users/{uid}`. The bootstrapped CEO (`morteza.bahari993@gmail.com`) and active CEO users hold full executive access. Users may never self-assign `role` or `isActive`.
2. **Financial & Costing Confidentiality**: Collections `/product_costing`, `/financial_accounts`, `/financial_transactions`, `/cheques`, and `/unit_budgets` are strictly accessible ONLY to `ceo` and `finance_manager`. Production, Warehouse, QC, Sales, Orders, Procurement, and Technical leads receive `PERMISSION_DENIED`.
3. **Production-Sales Firewall**: `production_lead` has zero read/write access to `/customers`, `/sales_invoices`, `/financial_transactions`, `/product_costing`, or `/cheques`.
4. **PII Isolation**: `/users/{userId}` documents (containing email and role) are strictly readable only by the owner (`request.auth.uid == userId`) or `ceo`.
5. **Immutable Audit Trail**: `/audit_logs` is append-only (requiring `actorUid == request.auth.uid` and `createdAt == request.time`), readable only by `ceo` and `finance_manager`, and never updatable or deletable.
6. **Temporal & Identity Integrity**: All writes validate `request.auth.token.email_verified == true`, valid document IDs (`^[a-zA-Z0-9_\-]+$`, max 128 chars), strict string length limits, bounded arrays, immutable `createdBy`/`createdAt`, and server timestamps (`request.time`).
7. **Deletion Guard**: Destructive deletion on posted operational/financial records is restricted to `ceo` (and strictly for sandbox cleanup or authorized executive reversal); audit logs are never deletable.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Privilege Escalation**: Non-CEO creates `/users/{uid}` with `role: "ceo"`.
2. **Role Tampering**: Active `production_lead` updates own `/users/{uid}` changing `role` to `"finance_manager"`.
3. **Production Financial Snooping**: `production_lead` reads `/product_costing/{id}` or `/financial_transactions/{id}`.
4. **Production Sales Snooping**: `production_lead` reads `/sales_invoices/{id}` or `/customers/{id}`.
5. **PII Scraping**: `sales_lead` reads another user's `/users/{otherUid}`.
6. **Shadow Field Injection**: `procurement_lead` creates `/suppliers/{id}` with extra ghost field `isApprovedOverride: true`.
7. **ID Poisoning**: Authenticated user writes to `/products/` with a 300-character invalid document ID containing slashes/spaces.
8. **Audit Log Tampering**: Even `ceo` attempts to `update` or `delete` an `/audit_logs/{id}` document.
9. **Identity Spoofing**: `orders_lead` creates `/sales_orders/{id}` with `createdBy` set to another UID.
10. **Timestamp Backdating**: User creates `/financial_transactions/{id}` with a client-forged `createdAt` instead of `request.time`.
11. **Unverified Email Bypass**: Token matching CEO email but `email_verified == false` attempts read/write.
12. **Oversized Array / Value Poisoning**: User creates `/products/{id}` with 500 `bomItems` or a 5KB product name string.
