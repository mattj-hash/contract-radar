import type { NextConfig } from "next";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/*": ["./data/checkbook-snapshot.json.gz", "./data/procurement-radar.json.gz"],
  },
  turbopack: {
    root: projectRoot,
  },
};

export default nextConfig;
