# Deployment & DevOps Guide — Digital Khata Book

## 1. Local Setup

```bash
# 1. Install dependencies
npm install

# 2. Create environment file
cp .env.example .env

# 3. Generate a strong JWT_SECRET (minimum 32 chars)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 4. Run database migration (first time: use --create-only to append prisma/constraints.sql)
npx prisma migrate dev --create-only --name init
# Append the contents of prisma/constraints.sql to the generated migration.sql, then apply:
npx prisma migrate dev

# 5. Seed demo Indian shopkeeper data
npm run db:seed

# 6. Start dev server
npm run dev
```

Demo credentials after seeding:
- **Email:** `owner@guptakirana.in`
- **Password:** `Khata@2026`

---

## 2. Production Database (Neon or Supabase PostgreSQL)

1. Create a PostgreSQL database in **Neon** or **Supabase** (region: Mumbai `ap-south-1` for lowest latency in India).
2. Copy **two** connection strings:
   - `DATABASE_URL`: **Pooled** connection string (append `&pgbouncer=true&connection_limit=1` for serverless).
   - `DIRECT_URL`: **Direct** (non-pooled) connection string used by `prisma migrate deploy`.
3. Deploy schema migrations from CI or your local terminal:
   ```bash
   npx prisma migrate deploy
   ```
4. Verify `CHECK` constraints (`users_email_or_phone_required` and `transactions_amount_positive`) from `prisma/constraints.sql` are present in the migration history.

---

## 3. Production Hosting on Vercel

1. Push the repository to GitHub/GitLab and import it into **Vercel**.
2. Framework preset is auto-detected as **Next.js** (with `vercel.json` pinned to region `bom1` — Mumbai).
3. Configure Environment Variables in **Vercel Project Settings -> Environment Variables**:
   - `DATABASE_URL`
   - `DIRECT_URL`
   - `JWT_SECRET` (new cryptographically random 64-char hex string)
   - `JWT_EXPIRES_IN=7d`
   - `SESSION_COOKIE_NAME=khata_session`
   - `BCRYPT_SALT_ROUNDS=12`
   - `NEXT_PUBLIC_APP_URL=https://your-domain.vercel.app`
   - `NEXT_PUBLIC_APP_NAME=Khata Book`
   - `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` *(strongly recommended for distributed rate limiting)*
   - `BLOB_READ_WRITE_TOKEN` *(required if storing receipt uploads on Vercel Blob instead of local disk)*
4. Deploy. `vercel.json` runs `prisma generate && next build`.
5. Note on Receipt Uploads: Serverless filesystems are ephemeral in production. Before enabling bill photo uploads for live users, wire `src/app/api/uploads/receipt/route.ts` to Vercel Blob (`@vercel/blob`), Cloudflare R2, or Supabase Storage using the pre-validated buffer.

---

## 4. Health Check & Security Checklist

- [x] `GET /api/health` verifies live PostgreSQL connectivity (`SELECT 1`) and returns `200` / `503`.
- [x] Exact `Decimal(14, 2)` in PostgreSQL + `decimal.js` in Node.js — zero `Float` math.
- [x] Composite FK `(partyId, businessId)` prevents cross-tenant references at the DB level.
- [x] Every business-scoped API calls `requireBusinessAccess(userId, businessId)` for IDOR protection.
- [x] Passwords hashed with `bcryptjs` cost factor 12.
- [x] Session tokens stored in `HttpOnly`, `Secure` (prod), `SameSite=Lax` cookies.
- [x] Zod validates all bodies, params, IDs, amounts (strict positive, <= 2 decimals), and URLs.
- [x] Soft deletes (`isDeleted: true`) + append-only `AuditLog` wrapped in `prisma.$transaction`.
- [x] CSV export neutralizes spreadsheet formula injection (`=`, `+`, `-`, `@`).
- [x] CSP nonce, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `HSTS`.
- [x] Structured JSON logger redacts secrets, passwords, cookies, and tokens automatically.
- [x] Rate limiting on auth, upload, and export endpoints (Upstash Redis + bounded in-memory fallback).
