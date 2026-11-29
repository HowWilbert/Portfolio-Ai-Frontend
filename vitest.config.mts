import { fileURLToPath } from "node:url";

import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  resolve: {
    alias: {
      // The real package throws outside Next.js's server build; in tests the
      // guard isn't needed (server modules run in Node).
      "server-only": fileURLToPath(
        new URL("./src/test/serverOnlyStub.ts", import.meta.url),
      ),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    // Tests must never depend on a developer's .env.local values.
    env: {
      NEXT_PUBLIC_API_BASE_URL: "",
      NEXT_PUBLIC_CANDIDATE_NAME: "",
    },
  },
});
