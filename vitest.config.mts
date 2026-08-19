import { defineConfig } from "vitest/config";
import path from "path";

const root = import.meta.dirname;

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
  resolve: {
    alias: {
      "@": path.resolve(root, "./src"),
      // `server-only` is a build-time marker with no runtime behaviour, and
      // it cannot resolve outside Next's bundler. Stubbing it lets the pure
      // domain logic in src/server/** be unit-tested directly.
      "server-only": path.resolve(root, "./tests/stubs/server-only.ts"),
    },
  },
});
