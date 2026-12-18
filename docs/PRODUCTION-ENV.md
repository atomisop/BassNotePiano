# Production environment variables

Where: Netlify > the site > Site configuration > Environment variables. `.env.example` has the full notes for each one.
Never put a real value in a committed file: Netlify's secrets scan fails the build when it finds one.

## Before you change anything

- **The site is live, so most of these are probably already set. Fill only what is missing.**
- **Set once, never change** (a new value breaks live data):
  - `NEXTAUTH_SECRET`: everyone is signed out.
  - `ADMIN_TOTP_ENCRYPTION_KEY`: admin two-step secrets can no longer be read.
  - `BACKUP_ENCRYPTION_KEY`: old backups can no longer be restored.
  - `PAYMENT_INBOX_TOKEN`, `PAYMENT_EMAIL_SECRET`: the Gmail forwarding address and the Gmail script stop matching.
  - `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`: every phone loses its reminders until it subscribes again.
- **Scope `DATABASE_URL` and `DIRECT_URL` to the Production context only.** Use separate credentials for staging.
  The [build script](../scripts/migrate-on-build.cjs) skips migrations on Netlify pull request previews and preview servers.
  [Build contexts](https://docs.netlify.com/build/configure-builds/environment-variables/) identify these builds.
  A preview can still run server code, so keep production credentials out of previews.
- `NEXT_PUBLIC_*` values are baked in at build time: give them the Builds scope and redeploy after changing one.

Make a random secret (Git Bash or any shell with OpenSSL):

```
openssl rand -base64 32
```

## Required

| Variable | Value |
|---|---|
| `DATABASE_URL` | Neon pooled connection string, with `&pgbouncer=true` |
| `DIRECT_URL` | Neon direct connection string (migrations) |
| `NEXTAUTH_URL` | `https://bassnotepiano.com` (no trailing slash) |
| `NEXTAUTH_SECRET` | random, `openssl rand -base64 32` |
| `NEXT_PUBLIC_SITE_URL` | `https://bassnotepiano.com` |
| `ZELLE_HANDLE` | the studio's real Zelle email or phone |
| `RESEND_API_KEY` | resend.com API key (domain verified) |
| `EMAIL_FROM` | `Bass Note Piano <noreply@bassnotepiano.com>` |
| `EMAIL_REPLY_TO` | `music@bassnotepiano.com` |
| `MAILING_ADDRESS` | the studio's postal address (email footer) |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile widget for the domain |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL` | Cloudflare R2 |
| `BACKUP_ENCRYPTION_KEY` | random, `openssl rand -base64 32` (keep a copy outside Netlify) |
| `GOOGLE_AI_API_KEY` | Google AI Studio key (Atom) |
| `DISCORD_BOT_TOKEN`, `DISCORD_CLIENT_SECRET` | Discord developer portal |
| `ADMIN_TOTP_ENCRYPTION_KEY` | random, `openssl rand -base64 32` |

## Needed for payments and the inbox

| Variable | Value |
|---|---|
| `MAILGUN_SIGNING_KEY` | Mailgun > Webhooks signing key (music@ inbox and payment emails) |
| `PAYMENT_INBOX_TOKEN` | 24+ random hex: `openssl rand -hex 16` (docs/PAYMENT-EMAIL-FORWARDING.md) |
| `PAYMENT_EMAIL_SECRET` | 24+ random characters, same value in the Gmail script |

## Recommended

| Variable | Value |
|---|---|
| `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` | GlitchTip project DSN (same value in both) |
| `HEALTHCHECK_PING_URL` | healthchecks.io check, period 1 hour, grace 1 hour |
| `RESEND_WEBHOOK_SECRET` | `whsec_...` for `https://bassnotepiano.com/api/webhooks/resend` |
| `R2_BACKUP_BUCKET_NAME` | a private bucket for backups |
| `R2_PRIVATE_BUCKET_NAME` | a private bucket for lesson files (docs/PRIVATE-LESSON-FILES.md) |
| `TURNSTILE_HOSTNAMES` | `bassnotepiano.com,www.bassnotepiano.com` |

## Optional

`OWNER_EMAIL`, `PERSONAL_EMAIL_FROM`, `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` (docs/GOOGLE-SIGNIN.md),
`VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` (`npx web-push generate-vapid-keys`),
`UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`, `PLIVO_AUTH_ID` / `PLIVO_AUTH_TOKEN` / `PLIVO_VERIFY_APP_UUID` (paid texts).

## Local preview and HTTPS

Keep the two site addresses on HTTPS in a hosted build. The [Next.js headers](https://nextjs.org/docs/app/api-reference/config/next-config-js/headers) in `next.config.mjs` include [upgrade-insecure-requests](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/upgrade-insecure-requests) for production. WebKit tried to load scripts and styles over HTTPS on an HTTP preview. To reproduce a local preview, set both `NEXTAUTH_URL` and `NEXT_PUBLIC_SITE_URL` to the same loopback HTTP origin before building. Only that local build can omit the upgrade. Netlify and Vercel builds keep it. See `tests/previewHeaders.test.ts`.

## Never in production

`APP_ENV`, `NEXT_PUBLIC_APP_ENV` (staging mode stops email to everyone), `STAGING_EMAIL_ALLOWLIST`, `STAGING_SMOKE_TOKEN`,
`STAGING_SEED_PASSWORD`, `STAGING_STUDENT_EMAIL`, `I_AM_SEEDING_STAGING`, `E2E_*`, `SMOKE_*`.

Already set by `netlify.toml`, do not add: `NODE_VERSION`, `NODE_OPTIONS`, `SECRETS_SCAN_OMIT_KEYS`.

## After saving

Trigger a deploy (Deploys > Trigger deploy > Deploy site), then check the deploy log's `prisma migrate deploy` output,
sign in once, and look at Admin > Setup > System for any stopped job.
