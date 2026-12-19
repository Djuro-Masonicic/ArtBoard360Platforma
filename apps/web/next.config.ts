import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [{ source: "/artboard/umjetnik/:path*", destination: "/umjetnik/:path*" }];
  },
};

export default nextConfig;
