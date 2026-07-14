import type { NextConfig } from "next";

/**
 * Deliberately almost empty. An example should not need config to be interesting.
 * `turbopack.root` just pins the workspace root to this folder, so Next doesn't go hunting for
 * a lockfile in a parent directory.
 */
const nextConfig: NextConfig = {
  turbopack: { root: import.meta.dirname },
};

export default nextConfig;
