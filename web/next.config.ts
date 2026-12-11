import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: process.env.VERCEL === "1" ? undefined : "standalone",
  serverExternalPackages: ["@node-rs/argon2", "@react-pdf/renderer"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
