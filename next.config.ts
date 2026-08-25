import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "production.nuitee.flights" },
      { protocol: "https", hostname: "static.cupid.travel" },
    ],
  },
  webpack(config) {
    // cloudflare:workers is only available in the Workers runtime.
    // Stub it for the Next.js/webpack build so the import does not fail.
    config.resolve = config.resolve ?? {};
    config.resolve.fallback = {
      ...(config.resolve.fallback ?? {}),
    };
    config.plugins = config.plugins ?? [];
    // Treat the scheme as an empty module during build.
    config.module = config.module ?? {};
    config.module.rules = config.module.rules ?? [];
    config.module.rules.push({
      test: /^cloudflare:/,
      use: "null-loader",
    });
    return config;
  },
};

export default nextConfig;
