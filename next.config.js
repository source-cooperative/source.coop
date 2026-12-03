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
    // Neither the manifest nor the files in public/favicon are content-hashed,
    // so Vercel serves them `max-age=0, must-revalidate` and the browser
    // re-validates them after every re-rendered <head>. A day of freshness plus
    // a week of stale-while-revalidate keeps an icon swap from lingering.
    const cacheControl = {
      key: "Cache-Control",
      value: "public, max-age=86400, stale-while-revalidate=604800",
    };
    const rules = [
      { source: "/manifest.webmanifest", headers: [cacheControl] },
      { source: "/favicon/:path*", headers: [cacheControl] },
    ];
    if (process.env.STAGE === "prod") {
      return rules;
    }
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow",
          },
        ],
      },
      ...rules,
    ];
  },
};

export default nextConfig;
