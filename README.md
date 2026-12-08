# VCONVENTION

Hotel room booking and management platform. This repository includes the Next.js/PostgreSQL foundation, authentication, hotel-scoped authorization, and working user and access management. Other business modules and their approved Google Stitch screens are not implemented yet.

Prisma is not used. PostgreSQL access goes through Drizzle ORM so the Better Auth adapter, migrations, and application queries share one schema.

## Technology stack

- Next.js 16 App Router, React Server Components, TypeScript
- Tailwind CSS 4
- PostgreSQL 17
- Drizzle ORM and Drizzle Kit
- Better Auth 1.7 with email and password
- Zod 4
- ESLint, Prettier, Vitest

## Prerequisites

- Node.js 24 LTS and npm
- A shared Supabase Postgres project for team development (recommended)

Docker Desktop is optional and only needed for a private local database.

## Local installation

```bash
cd D:\Projects\vconvention
npm install
copy .env.example .env
```

Set a shared `DATABASE_URL` from Supabase (see below), a shared `BETTER_AUTH_SECRET` of at least 32 characters, and `BOOTSTRAP_ADMIN_EMAIL` / `BOOTSTRAP_ADMIN_PASSWORD` in `.env`. The password must be 12 to 128 characters. Do not commit `.env`.

## Shared Supabase database

Use one Supabase project so every teammate reads and writes the same data. Later, swap `DATABASE_URL` to your production server Postgres without changing application code.

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **Connect** and copy the **Session pooler** URI (port `5432`).
3. Replace `[YOUR-DATABASE-PASSWORD]` with the database password. Percent-encode special characters in the password.
4. Put that URI in every teammate's `.env` as `DATABASE_URL`.
5. One person runs migrations and seed against the shared database:

```bash
npm run db:migrate
npm run db:seed
```

Session pooler is preferred for local Windows/macOS development because it supports IPv4. Avoid the Transaction pooler (port `6543`) for Drizzle migrations. The direct `db.*.supabase.co` host is often IPv6-only on the free plan.

Check connectivity without printing credentials:

```bash
npm run db:check
```

Open the Drizzle database browser with `npm run db:studio`.

### Optional local Docker Postgres

If you need an isolated local database instead of Supabase:

```bash
npm run db:up
```

Point `DATABASE_URL` at the local credentials in `docker-compose.yml`, then migrate and seed as usual. Data is stored in the named volume `vconvention_pg_data`. Stop the container with `npm run db:down`. That command does not delete the volume.

## Environment variables

| Variable                   | Scope  | Purpose                                                    |
| -------------------------- | ------ | ---------------------------------------------------------- |
| `DATABASE_URL`             | Server | PostgreSQL connection string                               |
| `BETTER_AUTH_SECRET`       | Server | Session and encryption secret                              |
| `BETTER_AUTH_URL`          | Server | Public application origin, such as `http://localhost:3000` |
| `NEXT_PUBLIC_APP_NAME`     | Public | Application name                                           |
| `BOOTSTRAP_ADMIN_EMAIL`    | Server | Development Super Admin email                              |
| `BOOTSTRAP_ADMIN_PASSWORD` | Server | Development Super Admin password                           |

Only `NEXT_PUBLIC_APP_NAME` is exposed to the browser.

## Database migrations and seed

Drizzle uses the TypeScript schema directly, so there is no separate database client generation step. `db:generate` writes SQL migrations from `src/lib/db/schema.ts`.

```bash
npm run db:generate
npm run db:migrate
npm run db:seed
```

Seeding is refused when `NODE_ENV=production`. A repeated seed does not create duplicate hotels, roles, permissions, or the Super Admin account.

The seed creates:

- Sample hotel `VCH-DEMO`
- System roles: Super Admin, Booking Manager, Service Manager, and Accounts User
- Permission rows for view, create, update, delete, approve, and export on the foundation resources
- One development Super Admin, using Better Auth password hashing

Custom roles are supported by the `roles.kind` column and can be added when the roles module is built. They are not seeded.

The Better Auth tables in `src/lib/db/auth-schema.ts` were generated with the Better Auth CLI and then given a status check constraint and a unique account identity index. Regenerate that file only if the auth configuration changes, then reapply those constraints.

## Development server

```bash
npm run dev
```

Production:

```bash
npm run build
npm start
```

Other checks:

```bash
npm test
npm run typecheck
npm run lint
npm run format:check
```

With the dev server running, `npm run verify:http` checks health, login, logout, and hotel scoping. It reads the administrator password from `.env` and does not print it.

## Authentication

Email and password sign-in is enabled. Public self-registration is disabled. Staff accounts are created by the Super Admin module later; the development seed is the only bootstrap path.

Sessions last eight hours, use HTTP-only `SameSite=Lax` cookies, and use the secure cookie flag in production. Inactive, invited, or suspended accounts cannot start a session. Server components and API handlers call Better Auth `getSession`; the proxy only redirects when the session cookie is missing.

Temporary pages:

- `/` redirects to `/dashboard` or `/login`
- `/login` is a minimal sign-in form
- `/dashboard` shows the signed-in name, role, and a logout action

The approved Stitch login screen replaces this page later.

### Initial administrator

1. Set `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` in `.env`.
2. Run `npm run db:seed` while `NODE_ENV` is not `production`.
3. Sign in at `http://localhost:3000/login`.

The seed uses Better Auth's password hasher and internal account API. It does not write the password to logs or audit metadata. If the email already exists, the password is left unchanged and the global Super Admin assignment is added only when it is missing.

## API endpoints

| Method     | Path                            | Access                                                                                                       |
| ---------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| GET, POST  | `/api/auth/*`                   | Better Auth handler                                                                                          |
| GET        | `/api/health`                   | Public. Reports application and database status without connection details                                   |
| GET        | `/api/me`                       | Signed-in active user. Returns profile, roles, and permission keys                                           |
| GET        | `/api/hotels`                   | Signed-in active user. Optional `status=active` or `status=inactive`. Returns only hotels that user may view |
| GET, POST  | `/api/users`                    | Global `users.view` or `users.create`; lists users or creates an invitation                                  |
| GET, PATCH | `/api/users/:userId`            | Global `users.view` or `users.update`; reads or updates user profile, role, hotel scope, and status          |
| POST       | `/api/users/:userId/invitation` | Global `users.update`; rotates a pending invitation link                                                     |
| GET, POST  | `/api/roles`                    | Global `roles.view` or `roles.create`; lists roles or creates a custom role                                  |
| PATCH      | `/api/roles/:roleId`            | Global `roles.update`; edits or deactivates custom roles                                                     |
| GET        | `/api/permissions`              | Global `roles.view`; returns the permission catalog                                                          |
| POST       | `/api/invitations/accept`       | Public one-time invitation acceptance; sets the user's password                                              |

Authorization is enforced in the hotel service. A Super Admin assignment with no hotel id can view every hotel. Any other assignment can view only its own hotel, and only when that role includes `hotels.view`.

Non-production payment test APIs are available at `POST /api/test/payments`,
`GET /api/test/payments/:paymentId`, and `POST /api/test/payments/:paymentId/refund`. They require
authentication and hotel-scoped payment permissions and keep transient in-memory state; they never
contact a payment provider.

User and role management screens are available at `/dashboard/all-users` and `/dashboard/roles-permissions`. Only users with the corresponding global permission can load the management data. Staff invitations create a seven-day, one-use setup link; copy and share it with the invitee manually. Its token is carried in the URL fragment (not sent to the server in the page request), stored as a SHA-256 digest, and never written to audit logs. Pending invitations can be resent, which invalidates the previous link. Until an invitee sets a password, their account remains `invited` and cannot sign in or be activated by an administrator. Suspending an account revokes its active sessions. System roles cannot be edited, custom roles cannot be deactivated while assigned, and the final active Super Admin cannot be suspended or reassigned.

## Folder structure

```text
src/
  app/
    (auth)/login/          sign-in page
    (auth)/accept-invitation/ one-time account setup
    (admin)/dashboard/     protected placeholder
    api/auth, health, me, hotels, users, roles, permissions, invitations
  components/ui/           reserved for future Stitch components
  config/env.ts            server environment validation
  lib/auth, db, permissions, validations, utils
  server/services          auth bootstrap, access, hotels, audit
  server/repositories
  types
drizzle/                   generated SQL migrations
public/images, public/icons
```

Business rules stay in `src/server` and `src/lib`. User and access management uses the approved Stitch screens; other pages remain placeholders until their modules are implemented.

## Payment documentation

See [EDC and Payment Dashboard - End-to-End](/D:/vconvention/docs/EDC-PAYMENT-DASHBOARD-END-TO-END.md)
for the current payment status, target architecture, required provider details, database plan,
mock test API usage, API design, security requirements, and implementation stages.

## Google Stitch

Tailwind is installed and global CSS only imports Tailwind. No component library, color system, or application shell has been added. `.cursor/mcp.json` is present for the local Stitch connection and is gitignored because it contains a credential. Do not commit that file or change its credentials.

The next step is to import the approved Stitch screens and implement the dashboard and shared layout from those designs.
