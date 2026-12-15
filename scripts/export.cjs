const { spawnSync } = require("node:child_process");
const { writeFileSync } = require("node:fs");

const pages = process.argv.includes("--pages");
if (
  process.argv.includes("--demo") ||
  process.env.EXPO_PUBLIC_DEMO_MODE === "true"
) {
  console.error(
    "Demo builds have been retired. Configure email authentication and the API.",
  );
  process.exit(1);
}
const result = spawnSync(
  process.execPath,
  [require.resolve("expo/bin/cli"), "export", "--platform", "web"],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      BETWEENUS_PAGES_EXPORT: pages ? "1" : "0",

      ...(pages ? { EXPO_NO_DOTENV: "1" } : {}),
    },
  },
);
if (pages && result.status === 0) writeFileSync("dist/.nojekyll", "");
process.exit(result.status ?? 1);
