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
      // Short, so an edited page shows soon. Where rules overlap, the last one wins.
      {
        source: "/-/explainer/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=300" }],
      },
      { source: "/-/explainer/assets/:path*", headers: [cacheControl] },
      { source: "/-/explainer/media/:path*", headers: [cacheControl] },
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
