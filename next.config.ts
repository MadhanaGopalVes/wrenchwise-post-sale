import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Keep page-data generation stable on constrained Windows and CI runners.
  // The portal is an operations system, so deterministic builds are preferred over build speed.
  experimental: {
    cpus: 1,
  },
};

export default nextConfig;
