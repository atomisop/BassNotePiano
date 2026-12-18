// These tests write and delete real rows. Refuse to run against anything but a database on this machine.
const url = process.env.DATABASE_URL ?? "";
const host = (() => {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
})();
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) {
  throw new Error(`Refusing to run database tests: DATABASE_URL points at "${host || "nothing"}", not a local database.`);
}
process.env.RESEND_API_KEY = "";
// A developer's .env (which Prisma loads) may hold a real captcha key; then every sign-up test would be refused for a missing token.
process.env.TURNSTILE_SECRET_KEY = "";
// App links are built from NEXTAUTH_URL (getAppUrl). CI sets it for this run; without it a link reads "undefined/..." and every notice
// loses the page its button opens, so give a bare local `npm run test:db` the same value CI uses.
process.env.NEXTAUTH_URL ||= "http://localhost:3000";
