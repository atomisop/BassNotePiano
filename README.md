# Bass Note Piano

Work from the folder that contains this file, `package.json`, `src` and `prisma`. This is the Next.js app for piano, guitar and bass lessons. The student experience, teacher dashboard and public site share one project.

For a fresh clone, start with [Set up another checkout](#set-up-another-checkout). For deployment, see [Releases](docs/RELEASES.md) and [Production configuration](docs/PRODUCTION-ENV.md).

## Start on the prepared Windows PC

In PowerShell, run this from the project root.

```powershell
.\.codex\ui.ps1
```

Open [the local app](http://localhost:3000) or [sign in](http://localhost:3000/login). The local student and admin accounts are in `.auth/logins.txt`. Run `.\.codex\ui.ps1 stop` to stop this preview and its local PostgreSQL instance. The launcher and test credentials are machine-specific.

The launcher serves the last production build from `.next` by default. For hot reloading, stop it and run `.\.codex\ui.ps1 start -Mode dev`. Development uses `.next-dev`. Use Node 24 for both. Stop the preview before replacing its active build.

```powershell
fnm exec --using=24 npm.cmd run build
```

**Database behavior matters.** If the shell or hosting service exports `DATABASE_URL`, the build runs `prisma migrate deploy` first, except on Netlify deploy previews and preview servers. A URL stored only in the local `.env` file does not trigger that step. Check both database URLs before running migrations.

## Try the school

- [Play the first phrase](http://localhost:3000/#try-it) on piano, guitar or bass. Choose **Play by ear** in the phrase menu to listen and answer without highlighted notes. Try the [duet](http://localhost:3000/?lesson=duet#try-it) or [compare plans](http://localhost:3000/pricing) without signing in.
- As a student, open [Practice](http://localhost:3000/practice), [Piano](http://localhost:3000/practice/piano), [Tizita duet](http://localhost:3000/practice?duet=PIANO), [Assignments](http://localhost:3000/practice/assignments) and [Practice history](http://localhost:3000/streak).
- On the signed-in duet page, open **Sheet music and audio**. In the production preview, a compatible browser can save one public exercise offline. See [the offline storage notes](docs/TEACHING.md#play-a-duet).
- As the teacher, open [Lesson files](http://localhost:3000/admin/lessons), [Assignments](http://localhost:3000/admin/lessons?section=assignments) and [Studio settings](http://localhost:3000/admin/settings).
- See the [teacher guide](docs/TEACHING.md) and [school comparison](docs/MUSIC-SCHOOLS.md) for the weekly workflow and priorities.

The [public practice recordings](public/audio/tizita) contain only the original six-bar exercise. The player loads these short MP3s on demand if the browser lacks Web Audio. For each key, keep the three guide tracks and the two accompaniments together. They were exported from the student player at 72 BPM. Keep all course files outside `public`.

## Find the code

| Area | Start here |
| --- | --- |
| Product and design | [Product](PRODUCT.md), [design](DESIGN.md), [engineering notes](CLAUDE.md) |
| Public site and sign-in | [Marketing](src/app/(marketing)), [authentication](src/app/(auth)) |
| Student experience | [Dashboard](src/app/(dashboard)/dashboard), [roadmap](src/app/(dashboard)/roadmap), [course player](src/app/(dashboard)/scales), [practice](src/app/(dashboard)/practice) |
| Teacher tools | [Admin](src/app/(dashboard)/admin), [shared admin components](src/components/admin) |
| Curriculum and access | [Scale definitions](src/lib/curriculum.ts), [lesson content](src/lib/courseContent.ts), [access rules](src/lib/access.ts) |
| Data and server work | [Schema](prisma/schema.prisma), [migrations](prisma/migrations), [API routes](src/app/api), [scheduled jobs](netlify/functions) |
| Media | [Brand](public/brand), [marketing](public/marketing), [private lesson storage](docs/PRIVATE-LESSON-FILES.md) |
| Verification | [Unit and database tests](tests), [browser tests](e2e), [CI](.github/workflows/ci.yml) |

## Set up another checkout

Use Node 24, npm, Git and a local PostgreSQL database. Git Bash is required for the release script tests on Windows. Set `GIT_BASH` to its executable path if Git is installed outside the standard location.

1. Copy `.env.example` to `.env`. Point `DATABASE_URL` and `DIRECT_URL` at the same empty local database. Set a new local `NEXTAUTH_SECRET` and use `http://localhost:3000` as `NEXTAUTH_URL`. Leave external service keys empty for local work.
2. Run `npm ci` to install the locked dependencies and generate the Prisma client.
3. Run `npx prisma migrate deploy`, then `npm run prisma:seed`. The seed populates scale groups. It does not create accounts or copy private files.
4. Run `npm run dev -- --hostname 127.0.0.1`. To serve a compiled build instead, run `npm run build` and `npm start -- --hostname 127.0.0.1` with port 3000 free.

## Check changes

| Command | Purpose |
| --- | --- |
| `npm run typecheck` and `npm run lint` | Check types and source conventions |
| `npm test` | Run unit tests |
| `npm run test:db` | Run tests that create and delete rows. Export both database URLs for a separate, migrated local test database. |
| `npm run e2e` | Test with Chromium. Set `E2E_DATABASE_URL` to the same disposable database the test server uses. |
| `npm run rework:verify` and `npm run glass:verify` | Check archived review evidence against Git history |
| `node scripts/audit-check.mjs` | Check production dependencies against the project's advisory policy |

## Private lesson copies and recovery

On the prepared PC, the local worksheets are in `.local/lesson-pdfs/`. The optional `npm run lessons:local` command checks all 13 files against the original lesson migration, then adds missing records for the local admin. It stops on conflicting lesson positions. The app still checks access and stamps the signed-in user's copy on every page.

For another preview, set `BNP_LOCAL_LESSON_DIR` in `.env.local` to the private worksheet directory. This requires a loopback site, a loopback PostgreSQL database whose name ends in `_test`, the seeded scales and an admin. Keep worksheets outside `public/`.

With the prepared local settings, teacher uploads are stored separately in `.local/lesson-uploads/`. Keep both folders with the local database when making a backup. Local references point to this PC. Never publish this database as a live school. Live uploads use private object storage. See [Private lesson files](docs/PRIVATE-LESSON-FILES.md).

The local `_archive/README.md` indexes the Mac original, earlier PC changes and design references. The archive contains private configuration. Keep `_archive/`, `.local/`, `.auth/` and real environment files private. Preserve them before using any cleanup command that removes ignored files.
