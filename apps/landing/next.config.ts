import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Même adresse, deux formats (src/proxy.ts) : les caches doivent les distinguer.
  headers: async () => [{ source: "/((?!api/|_next/|.*\\..*).*)", headers: [{ key: "Vary", value: "Accept" }] }],
  rewrites: async () => [{ source: "/:path(.*)\\.md", destination: "/md/:path" }],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
