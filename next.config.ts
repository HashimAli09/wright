import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Disable ESLint during builds; run `npm run lint` separately
  eslint: { ignoreDuringBuilds: true },
  /* config options here */
  webpack(config) {
    config.module.rules.push({
      test: /\.ya?ml$/,
      use: 'yaml-loader',
    });
    return config;
  },
};

export default nextConfig;
