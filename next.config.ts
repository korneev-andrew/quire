import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import type { NextConfig } from "next";

const workerFrom = "node_modules/pdfjs-dist/build/pdf.worker.min.mjs";
if (existsSync(workerFrom)) {
  mkdirSync("public", { recursive: true });
  copyFileSync(workerFrom, "public/pdf.worker.min.mjs");
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  webpack: (config) => {
    config.resolve.alias.canvas = false;
    return config;
  },
};

export default nextConfig;
