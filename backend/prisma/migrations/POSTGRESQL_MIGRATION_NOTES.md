# PostgreSQL production migration — what's different from the SQLite baseline

`00000000000000_init/migration.sql` in this folder is **SQLite-only**
(matches the `sqlite` dev datasource in `schema.prisma`). It was hand-written
and verified by executing it against a real SQLite database (see
`FINAL_AUDIT.md` for the exact commands) — but it was **not** produced or
checked by the Prisma CLI itself, because this environment has no network
access to fetch Prisma's query-engine binary.

## Do not run the SQLite migration.sql against Postgres

Type mappings differ in ways that matter:

| SQLite (this file)      | Postgres (what Prisma generates)     |
|--------------------------|---------------------------------------|
| `TEXT` (for `@id`)       | `TEXT` — same, fine                   |
| `BOOLEAN`                | `BOOLEAN` — same, fine                |
| `DATETIME`               | `TIMESTAMP(3)`                        |
| `INTEGER`                | `INTEGER` — same, fine                |
| No native enum support   | Postgres CAN use native `ENUM` types — this schema deliberately uses plain `String` fields with comment-documented allowed values instead (e.g. `status String // PENDING \| COMPLETED`), specifically so the SAME schema.prisma works unchanged against both SQLite and Postgres without needing an enum migration path. This is a deliberate simplicity trade-off, not an oversight — Postgres enums would give you DB-level validation, at the cost of a migration every time a new status value is needed. |
| `CURRENT_TIMESTAMP` default | `CURRENT_TIMESTAMP` — same, fine   |
| Foreign key syntax        | Materially the same `REFERENCES` syntax, Postgres just formats the generated migration file slightly differently |

## The correct production path

1. In an environment **with network access**, change the datasource in
   `prisma/schema.prisma`:
   ```prisma
   datasource db {
     provider = "postgresql" // was "sqlite"
     url      = env("DATABASE_URL")
   }
   ```
2. Point `DATABASE_URL` at a real (empty) Postgres database.
3. Run:
   ```bash
   npx prisma migrate dev --name init
   ```
   This generates a **real, Postgres-native** migration file from
   scratch — do not try to hand-adapt the SQLite file in
   `00000000000000_init/`; let Prisma generate its own.
4. For subsequent deploys (not local dev), use:
   ```bash
   npx prisma migrate deploy
   ```
   which applies pending migrations without prompting — this is what
   your CI/CD or deployment script should run, not `migrate dev`.
5. Delete or archive `00000000000000_init/` (the SQLite one) once the
   real Postgres migration exists, so nobody accidentally applies the
   wrong one — OR keep both if you intend to keep supporting SQLite for
   local development (Prisma supports per-environment migration
   histories via separate `DATABASE_URL`s, but the migration **files**
   themselves are datasource-specific; don't mix them in one
   `migrations/` folder for two different providers without
   understanding that Prisma's migration history table tracks them as
   one linear sequence per datasource).

## If you're adopting this on an EXISTING database (already has data)

Since this project never had migration history before this pass, if
you already have a live database (SQLite or otherwise) with data in
it, do **not** run `00000000000000_init/migration.sql` against it — it
will fail on `CREATE TABLE` for tables that already exist. Instead:

```bash
npx prisma migrate resolve --applied 00000000000000_init
```

This tells Prisma "treat this migration as already applied" without
re-running its SQL, so its own migration history table matches
reality, and only genuinely new migrations after this point actually
execute.
