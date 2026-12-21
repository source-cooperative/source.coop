/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  trailingSlash: false,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*",
        port: "",
        pathname: "/**",
      },
    ],
    domains: ["localhost"],
  },
  env: {
    STORAGE_ENDPOINT: process.env.STORAGE_ENDPOINT,
    AWS_REGION: process.env.AWS_REGION,
  },
  logging: {
    fetches: {
      fullUrl: true,
    },
  },
  experimental: {
    // Next 15 defaults staleTimes.dynamic to 0, so every click on a prefetched
    // link to a dynamic page (the settings tabs) refetches its RSC payload.
    // Server actions that call revalidatePath and router.refresh() purge this
    // cache, so a user's own edits show at once; only other users', other
    // tabs' and API changes wait for the TTL. static stays at its 300s default.
    staleTimes: { dynamic: 30, static: 300 },
  },
  transpilePackages: ["jose"],
  serverExternalPackages: ["@duckdb/node-api"],
  async headers() {
    // Not content-hashed, and Vercel's default re-validates them on every render.
    const cacheControl = {
      key: "Cache-Control",
      value: "public, max-age=86400, stale-while-revalidate=604800",
    };
    const rules = [
      { source: "/manifest.webmanifest", headers: [cacheControl] },
      { source: "/favicon.ico", headers: [cacheControl] },
      { source: "/favicon/:path*", headers: [cacheControl] },
    ];
    if (process.env.STAGE === "prod") return rules;
    return [
      {
        source: "/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      ...rules,
    ];
  },
};

export default nextConfig;
