import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    setupFiles: ["./tools/test/load-env.ts"],
    // Database tests each create their own database; keep them from racing on setup.
    fileParallelism: false,
  },
});
