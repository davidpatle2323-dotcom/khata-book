# Digital Khata Book (Udhar / Jama Ledger)

Production-ready, mobile-first **Digital Khata Book PWA** built with **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS**, **PostgreSQL + Prisma ORM**, **Zod**, **decimal.js**, and **jsPDF**.

## Key Features
- Multi-Khata (multi-business) support with owner & staff role isolation.
- Customer & Supplier directory with server-computed exact balances (`You'll Get` / `You'll Give` / `Settled`), search, filters, and sorting.
- **You Gave ₹** (Udhar) & **You Got ₹** (Jama) entries with payment mode (`Cash`, `UPI`, `Bank`, `Other`), bill number, receipt attachment validation (MIME + magic bytes, max 2 MB), soft-delete, and immutable **Audit Trail**.
- Offline-first optimistic queue in IndexedDB for entries recorded without connectivity.
- Daily & Monthly **Cashbook** summary + payment-mode breakdown + date-range **Reports** with CSV export.
- One-click **WhatsApp Reminder** (`wa.me`) with optional **UPI payment link** (`upi://pay?...`).
- Downloadable **PDF Account Statement** with running balance per row.
- English / Hinglish (Hindi) toggle.

See [DEPLOYMENT.md](./DEPLOYMENT.md) for setup, migration, seeding, and Vercel + Neon/Supabase deployment steps.
