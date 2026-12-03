import path from "node:path";
import type { NextConfig } from "next";

const config: NextConfig = {
  // One image, several entry points: the standalone server is the web entry point.
  output: "standalone",
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
  transpilePackages: [
    "@shipped/auth",
    "@shipped/planning",
    "@shipped/core",
    "@shipped/db",
    "@shipped/email",
    "@shipped/github",
    "@shipped/ui",
  ],
  serverExternalPackages: ["pg"],
  poweredByHeader: false,
};

export default config;
