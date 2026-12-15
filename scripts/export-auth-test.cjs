const { spawnSync } = require("node:child_process");
const result = spawnSync(
  process.execPath,
  [
    require.resolve("expo/bin/cli"),
    "export",
    "--platform",
    "web",
    "--output-dir",
    "dist-auth",
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      EXPO_NO_DOTENV: "1",
      EXPO_PUBLIC_MCP_CLIENT_ID: "33333333-3333-4333-8333-333333333333",
      EXPO_PUBLIC_MCP_REDIRECT_URI: "https://client.invalid/callback",
      EXPO_PUBLIC_SUPABASE_URL: "https://auth-test.supabase.co",
      EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "public-test-key",
      EXPO_PUBLIC_API_URL: "https://api-test.invalid",
    },
  },
);
process.exit(result.status ?? 1);
