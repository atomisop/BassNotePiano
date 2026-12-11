# Plan: Next.js 16 and Prisma 7 (not started)

Written 2026-12-11. Nothing has been upgraded. Today the app runs Next.js 15.5, React 19, Prisma 5.19, NextAuth 4 and ESLint 8.
Do the two upgrades as two separate pull requests, Prisma first, each with the full gates (type check, lint, `npm test`,
`npm run test:db`, `npm run build`) and a Netlify preview checked by hand before merging. Merging to `main` deploys (see
CLAUDE.md "Releases"), so merge each on a quiet day.

## 1. Prisma 5 to 7 (two steps: 5 to 6, then 6 to 7)

- **6 first.** Read the 6.0 upgrade notes. Known points for this repo: `Buffer` fields become `Uint8Array` (check the
  backup job and any `Bytes` column), and implicit many-to-many tables get a primary key (one generated migration; verify
  it on a throwaway Postgres with `prisma migrate diff`, as CLAUDE.md "Migrations" says, never by hand guess).
- **Then 7.** The generator becomes `prisma-client` with an explicit `output` path, so every `@prisma/client` import moves
  to the generated path; the client needs a driver adapter (`@prisma/adapter-pg` or `@prisma/adapter-neon`) passed in
  `src/lib/prisma.ts`; the `prisma` block in `package.json` (seed) moves to `prisma.config.ts`; and `.env` is no longer
  loaded automatically by the CLI. Check `DIRECT_URL` still reaches `migrate deploy` in the Netlify build.
- `@next-auth/prisma-adapter` is set in `auth.ts` (`adapter: PrismaAdapter(prisma)`; Google sign-in goes through it even
  though sessions are JWT). Confirm it works with the new client before merging, by signing in with Google on the preview.
- Tests to lean on: all of `tests/db/` (money, booking, access, backups). Run `scripts/restore-backup.mjs` against a
  backup made by the new client once.

## 2. Next.js 15.5 to 16

- `next lint` is removed: switch the `lint` script and the pre-push hook to the ESLint CLI with a flat config
  (`eslint.config.mjs`, ESLint 9, `eslint-config-next` 16). This is the biggest mechanical change.
- `middleware.ts` is renamed `proxy.ts` (same behaviour; keep the CSP report-only header and the tagged-link check).
- Request APIs (`cookies()`, `headers()`, `params`, `searchParams`) are async only; 15.5 already warns, so fix any warning
  first. About 15 files call `cookies()` or `headers()`.
- Turbopack is the default for `next build`: run a full build and compare the Netlify function sizes and the Node heap
  (CLAUDE.md "Netlify builds need a bigger Node heap").
- Recheck `experimental.staleTimes` (CLAUDE.md says `dynamic = 0`; the config currently says 30, settle which is meant),
  the `Speculation-Rules` header and `onRequestError` in `src/instrumentation.ts` with `@sentry/nextjs`.
- NextAuth 4 must still work on 16; if it does not, that blocks this step (Auth.js 5 is a separate project).

## Order and exit

1. Prisma 6, merge. 2. Prisma 7, merge. 3. Next 16 with the ESLint move, merge. Each step is done when every gate passes,
the preview signs in (password, code and Google), books and cancels a class, and a test bank email settles a payment on
staging (`npm run smoke`).
