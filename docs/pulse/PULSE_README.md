# Pulse — Handover Package

Pulse is a multi-tenant team-messaging platform (Slack alternative) with projects/Kanban,
automations, semantic search, and Zoom / Google Meet / Jitsi integrations.

| Part      | Stack                                   | Port |
|-----------|-----------------------------------------|------|
| `backend/`  | Node 20, Express, TypeScript            | 9900 |
| `frontend/` | React, Vite, Tailwind                   | 9901 |
| Database  | PostgreSQL 16 + **pgvector**, pgcrypto, uuid-ossp | 5432 |
| Cache     | Redis                                   | 6379 |
| `database/pulse_db.sql` | Full DB dump (schema + data) | — |
| `docs/`   | Product document, API notes (Swagger at `/api/docs` when running) | — |

## 1. Prerequisites (Ubuntu/Debian example)

```bash
sudo apt install postgresql postgresql-contrib postgresql-16-pgvector redis-server
# Node.js 20+  (https://nodejs.org or nvm)
```
macOS: `brew install postgresql@16 pgvector redis node`.
The `vector` extension is required — the restore fails without pgvector.

## 2. Restore the database

```bash
sudo -u postgres psql <<'SQL'
CREATE USER pulse WITH PASSWORD 'pulse' SUPERUSER;   -- dev only
CREATE DATABASE pulse_db OWNER pulse;
SQL

psql postgresql://pulse:pulse@localhost:5432/pulse_db -f database/pulse_db.sql
```
(SUPERUSER is needed only so the dump can `CREATE EXTENSION`; use a stricter role in production.)

## 3. Configure the backend

```bash
cd backend
cp .env.example .env
# edit .env: set the JWT secrets and SUPER_ADMIN_PASSPHRASE to your own values
npm install
```
`DATABASE_URL` in `.env.example` matches the user/password created above.

## 4. Run

```bash
# terminal 1 — API
cd backend && npm run dev          # http://localhost:9900/health

# terminal 2 — UI
cd frontend && npm install && npm run dev   # http://localhost:9901
```
`./start.sh` starts both in the background (logs in `/tmp/pulse-*.log`).

## 5. Logging in

- App: http://localhost:9901/login
  - Workspace URL: `acme`
  - Email: `john@acme.com` (workspace admin)
  - **Password: not included** (hashes only). Set one:
    ```bash
    cd backend
    node -e "require('bcryptjs').hash('NewPass123!',10).then(h=>console.log(h))"
    psql $DATABASE_URL -c "UPDATE users SET password_hash='<paste hash>' WHERE email='john@acme.com';"
    ```
    (if the project uses `bcrypt` rather than `bcryptjs`, swap the module name — check `backend/package.json`.)
- Super admin: http://localhost:9901/super-admin/login — passphrase is whatever you set as
  `SUPER_ADMIN_PASSPHRASE` in `backend/.env`.

## 6. What was removed from this package

- `.env` (real secrets) — replaced by `.env.example`
- `node_modules/`, `dist/` — run `npm install` / `npm run build`
- In the DB dump: the stored AI provider API key and all refresh tokens were cleared.
  Re-enter the AI key in Super Admin → AI Providers. Everyone must log in again.
- Zoom / Google Meet / email (SMTP) integrations need their credentials re-entered in Super Admin.

## 7. Useful commands

```bash
cd backend && npm run build        # compile TS
cd backend && npm test             # jest
# take a fresh DB backup
pg_dump --no-owner --no-privileges $DATABASE_URL > pulse_db.sql
```

## Troubleshooting

- `extension "vector" is not available` → install pgvector for your Postgres version.
- `ECONNREFUSED` on 6379 → start Redis (`sudo systemctl start redis-server`).
- Port in use → `fuser -k 9900/tcp 9901/tcp`.
