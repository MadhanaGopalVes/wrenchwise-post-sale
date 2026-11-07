import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  async headers() {
    const headers = [
      // Embedded GLB textures are decoded to same-origin blob: image URLs by GLTFLoader.
      // GLTFLoader fetches those in-memory URLs, so both image display and its fetch are scoped
      // to blob:. Scripts, workers, frames, and external network destinations remain restricted.
      { key: "Content-Security-Policy", value: `default-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'; img-src 'self' data: blob: https:; script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"}; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: https://accounts.zoho.com https://accounts.zoho.in; upgrade-insecure-requests` },
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
      { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
      { key: "X-DNS-Prefetch-Control", value: "off" },
    ];
    if (process.env.NODE_ENV === "production") headers.push({ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" });
    return [{ source: "/:path*", headers }];
  },
  // Keep page-data generation stable on constrained Windows and CI runners.
  // The portal is an operations system, so deterministic builds are preferred over build speed.
  experimental: {
    cpus: 1,
  },
};

export default nextConfig;
