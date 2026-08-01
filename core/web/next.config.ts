import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import path from "node:path";
import { fileURLToPath } from "node:url";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// Turbopack walks up to infer the monorepo root from lockfiles; with Bun workspaces
// that can resolve incorrectly and fail with "Next.js package not found".
const monorepoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
);

const nextConfig: NextConfig = {
  turbopack: {
    root: monorepoRoot,
  },
  async headers() {
    return [
      {
        source: "/v1/outfits/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/profile",
        destination: "/account",
        permanent: true,
      },
      {
        source: "/account/characters",
        destination: "/account",
        permanent: true,
      },
      {
        source: "/bosses",
        destination: "/worlds?tab=bosses",
        permanent: true,
      },
      {
        source: "/bosses/:world",
        destination: "/worlds/:world?tab=bosses",
        permanent: true,
      },
      {
        source: "/mini-world-changes",
        destination: "/worlds?tab=mwc",
        permanent: true,
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "static.tibia.com",
        pathname: "/images/**",
      },
    ],
  },
};

export default withNextIntl(nextConfig);
