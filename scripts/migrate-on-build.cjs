// Match the deployment contract on Windows and Unix. Only an explicitly
// exported DATABASE_URL triggers migrations. Next loads local .env files later.
// A deploy preview must never change a shared database, even if credentials
// were accidentally made available to the pull request.
function shouldMigrate(env) {
  return Boolean(env.DATABASE_URL) && env.CONTEXT !== "deploy-preview" && env.NETLIFY_PREVIEW_SERVER !== "true";
}

module.exports = { shouldMigrate };

if (require.main === module && shouldMigrate(process.env)) {
  const { execFileSync } = require("node:child_process");
  execFileSync(process.execPath, [require.resolve("prisma"), "migrate", "deploy"], { stdio: "inherit" });
}
