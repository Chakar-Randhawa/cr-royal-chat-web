import { defineConfig } from "vitest/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": root,
      // `server-only` throws when imported outside a React Server
      // environment; in unit tests we want the real module under test.
      "server-only": path.resolve(root, "lib/__tests__/stubs/server-only.ts"),
    },
  },
  // tsconfig keeps JSX as-is for Next ("preserve"); Vitest needs it compiled. Vite 8 uses oxc.
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    environment: "node",
    include: ["lib/**/*.test.{ts,tsx}", "hooks/**/*.test.ts"],
  },
});
