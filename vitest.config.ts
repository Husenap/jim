import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "edge-runtime",
    include: [
      "src/convex/**/*.test.ts",
      "src/components/**/*.test.ts",
      "src/utils/**/*.test.ts",
      "e2e/helpers/**/*.test.ts",
    ],
    server: {
      deps: {
        inline: ["convex-test"],
      },
    },
  },
});
