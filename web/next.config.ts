import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: process.env.VERCEL === "1" ? undefined : "standalone",
  serverExternalPackages: ["@node-rs/argon2", "@react-pdf/renderer", "@react-pdf/font", "pdfkit"],
  outputFileTracingIncludes: {
    "/api/reports/**": [
      "./node_modules/pdfkit/js/standard-fonts/**",
      "./node_modules/pdfkit/js/data/**",
    ],
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
