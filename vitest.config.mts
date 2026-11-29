import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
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
