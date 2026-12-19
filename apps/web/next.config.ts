import type { NextConfig } from "next";
import { resolve } from "node:path";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  ...(process.env.ARTBOARD_BUILD_PROFILE === "vps" ? { outputFileTracingRoot: resolve(__dirname, "../..") } : {}),
  async rewrites() {
    return [{ source: "/artboard/umjetnik/:path*", destination: "/umjetnik/:path*" }];
  },
};

export default nextConfig;
